// Purrvale — Player accounts, custom usernames, cloud saves & Lobby Leaderboard
// Zero-dependency: talks straight to Supabase Auth (GoTrue) + REST with fetch, keeps the
// session in localStorage and refreshes it automatically. Works on iOS Safari & Android WebView.
// Guests are never blocked: "Play as Guest" keeps the normal on-device save.

const SB_URL = 'https://wwdwbnhswynjcxeerdgz.supabase.co';
const SB_KEY = 'sb_publishable_Lr8VClcrLGY57mypsUP09A_Y5YRhOag';
const SAVE_KEY = 'cathouse_proto_v1';
const REWARDS_KEY = 'purrvale_rewards_v1';
const SESSION_KEY = 'purrvale_acct_session_v1';
const GUEST_KEY = 'purrvale_guest_v1';
const PENDING_NAME_KEY = 'purrvale_pending_username_v1';
const PKCE_KEY = 'purrvale_pkce_verifier_v1';
const OWNER_KEY = 'purrvale_save_owner_v1';      // which account the on-device save belongs to
const GUEST_BACKUP_KEY = 'purrvale_guest_backup_v1'; // guest progress kept safe while an account is signed in
const LOCAL_TS_KEY = 'purrvale_local_saved_at_v1';
const SYNC_MS = 4000;
const GUEST_NAME_KEY = 'purrvale_guest_username_v1'; // guest's chosen player username (shown above them in multiplayer)

const ls = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} },
};
const ss = {
  get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} },
  del(k) { try { sessionStorage.removeItem(k); } catch (e) {} },
};
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------------------------------------------------------------- usernames
const BAD_SUBSTR = ['fuck', 'shit', 'bitch', 'asshole', 'cunt', 'whore', 'porn', 'nigg', 'faggot', 'retard', 'penis', 'vagina', 'nazi', 'hitler', 'cocaine', 'pussy'];
const BAD_WORDS = new Set(['dick', 'cock', 'slut', 'sex', 'nude', 'piss', 'boob', 'boobs', 'rape', 'meth', 'bastard', 'fag']);
function cleanUsername(raw) { return String(raw || '').replace(/\s+/g, ' ').trim(); }
function usernameProblem(raw) {
  const n = cleanUsername(raw);
  if (n.length < 2) return 'Make it at least 2 characters long 🐾';
  if (n.length > 20) return 'Make it 20 characters or fewer 🐾';
  if (!/^[A-Za-z0-9 _-]+$/.test(n)) return 'Only letters, numbers, spaces, _ and - please 🐾';
  const norm = (str) => str.toLowerCase().replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's');
  const flat = norm(n).replace(/[^a-z]/g, '');
  if (BAD_SUBSTR.some((w) => flat.includes(w))) return 'Please pick a nicer, friendly name 💛';
  const tokens = n.replace(/([a-z])([A-Z])/g, '$1 $2').split(/[^A-Za-z]+/).map((t) => norm(t)).filter(Boolean);
  if (tokens.some((t) => BAD_WORDS.has(t))) return 'Please pick a nicer, friendly name 💛';
  return '';
}
window.__purrvaleNameOk = (n) => typeof n === 'string' && !usernameProblem(n);

// ---------------------------------------------------------------- guest username
const GUEST_ADJ = ['Sunny', 'Happy', 'Cozy', 'Sparkle', 'Bouncy', 'Snuggly', 'Lucky', 'Cheerful', 'Giggly', 'Fluffy'];
const GUEST_NOUN = ['Paw', 'Kitten', 'Puppy', 'Star', 'Bean', 'Cookie', 'Biscuit', 'Cloud', 'Berry', 'Button'];
function guestUsername() {
  let n = cleanUsername(ls.get(GUEST_NAME_KEY) || '');
  if (!n || usernameProblem(n)) {
    n = GUEST_ADJ[Math.floor(Math.random() * GUEST_ADJ.length)] + GUEST_NOUN[Math.floor(Math.random() * GUEST_NOUN.length)] + (10 + Math.floor(Math.random() * 90));
    ls.set(GUEST_NAME_KEY, n);
  }
  return n;
}
function publishUsername() {
  // Multiplayer nametags always show this player username (account username, or the guest's chosen username)
  window.__purrvaleUsername = (session && profile) ? profile.username : guestUsername();
}

// ---------------------------------------------------------------- session
let session = null; // { access_token, refresh_token, expires_at, user: { id, email } }
let profile = null; // purrvale_profiles row
let cloudState = 'idle'; // idle | syncing | saved | error | guest
let dirty = false;
let syncTimer = null;
let applyingCloud = false;
let booted = false;
let localChangedSinceBoot = false;

function loadSession() {
  try { const s = JSON.parse(ls.get(SESSION_KEY) || 'null'); if (s && s.access_token && s.refresh_token && s.user && s.user.id) session = s; } catch (e) {}
}
function storeSession(s) {
  if (!s || !s.access_token) return;
  const exp = s.expires_at || (Math.floor(Date.now() / 1000) + (s.expires_in || 3600));
  session = { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: exp, user: { id: s.user && s.user.id, email: s.user && s.user.email } };
  ls.set(SESSION_KEY, JSON.stringify(session));
}
function clearSession() { session = null; profile = null; ls.del(SESSION_KEY); }

async function authFetch(path, opts = {}) {
  const headers = Object.assign({ apikey: SB_KEY, 'Content-Type': 'application/json' }, opts.headers || {});
  const res = await fetch(SB_URL + '/auth/v1' + path, Object.assign({}, opts, { headers }));
  let body = null;
  try { body = await res.json(); } catch (e) { body = null; }
  return { ok: res.ok, status: res.status, body };
}

let refreshing = null;
async function refreshSession() {
  if (!session) return false;
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const r = await authFetch('/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: session.refresh_token }) });
      if (r.ok && r.body && r.body.access_token) { storeSession(r.body); return true; }
      if (r.status === 400 || r.status === 401 || r.status === 403) { clearSession(); return false; }
      return false;
    } catch (e) { return false; }
    finally { refreshing = null; }
  })();
  return refreshing;
}
async function ensureFresh() {
  if (!session) return false;
  if ((session.expires_at || 0) * 1000 - Date.now() < 60000) return refreshSession();
  return true;
}

async function rest(path, opts = {}) {
  if (session) await ensureFresh();
  const headers = Object.assign({ apikey: SB_KEY, 'Content-Type': 'application/json' }, opts.headers || {});
  headers.Authorization = 'Bearer ' + (session ? session.access_token : SB_KEY);
  let res = await fetch(SB_URL + '/rest/v1' + path, Object.assign({}, opts, { headers }));
  if (res.status === 401 && session && await refreshSession()) {
    headers.Authorization = 'Bearer ' + session.access_token;
    res = await fetch(SB_URL + '/rest/v1' + path, Object.assign({}, opts, { headers }));
  }
  let body = null;
  try { body = await res.json(); } catch (e) { body = null; }
  return { ok: res.ok, status: res.status, body, headers: res.headers };
}

// ---------------------------------------------------------------- local save helpers
function readJson(key) { try { const v = JSON.parse(ls.get(key) || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } }
function snapshotLocal() { return { v: 1, savedAt: Date.now(), game: readJson(SAVE_KEY) || {}, rewards: readJson(REWARDS_KEY) || null }; }
function snapshotStr(s) { return JSON.stringify({ game: (s && s.game) || {}, rewards: (s && s.rewards) || null }); }
function progressScore(g) { g = g || {}; return (Number(g.coins) || 0) + (Number(g.actXp) || 0) * 10 + Object.keys(g.goals || {}).filter((k) => g.goals[k]).length * 20; }

// When a different account signs in, keep the guest's own progress aside so nothing is lost.
function backupGuestIfNeeded(newUid) {
  const owner = ls.get(OWNER_KEY) || '';
  if (owner && owner !== newUid) return; // belongs to another account; that account's cloud copy is the source of truth
  if (!owner) ls.set(GUEST_BACKUP_KEY, JSON.stringify(snapshotLocal()));
}

function writeLocalFromCloud(data) {
  applyingCloud = true;
  try {
    if (data && data.game && typeof data.game === 'object') ls.set(SAVE_KEY, JSON.stringify(data.game));
    if (data && data.rewards && typeof data.rewards === 'object') ls.set(REWARDS_KEY, JSON.stringify(data.rewards));
  } finally { applyingCloud = false; }
}

// Reload back to the Main Menu so the game reads the restored save (same path Pause → Main Menu uses).
function reloadToMenu() {
  ss.set('purrvale_mainMenu', '1');
  try { location.reload(); } catch (e) { location.href = location.pathname; }
}

// ---------------------------------------------------------------- profiles
async function fetchProfile(uid) {
  const r = await rest('/purrvale_profiles?id=eq.' + encodeURIComponent(uid) + '&select=*');
  return r.ok && Array.isArray(r.body) && r.body[0] ? r.body[0] : null;
}
async function usernameTaken(name, exceptUid) {
  const pat = cleanUsername(name).replace(/[\\%_*]/g, (c) => '\\' + c);
  const r = await rest('/purrvale_profiles?username=ilike.' + encodeURIComponent(pat) + '&select=id');
  if (!r.ok || !Array.isArray(r.body)) return false;
  return r.body.some((row) => row.id !== exceptUid);
}
async function createProfile(username) {
  const uid = session.user.id;
  const st = statsFromSave();
  const row = Object.assign({ id: uid, username: cleanUsername(username) }, st);
  const r = await rest('/purrvale_profiles', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(row) });
  if (r.ok && Array.isArray(r.body) && r.body[0]) { profile = r.body[0]; return { ok: true }; }
  if (r.status === 409) {
    const mine = await fetchProfile(uid);
    if (mine) { profile = mine; return { ok: true }; }
    return { ok: false, msg: 'That username is already taken. Try another one! 🐾' };
  }
  return { ok: false, msg: 'Could not save that username right now. Please try again.' };
}
async function renameProfile(username) {
  const r = await rest('/purrvale_profiles?id=eq.' + encodeURIComponent(session.user.id), { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ username: cleanUsername(username), updated_at: new Date().toISOString() }) });
  if (r.ok && Array.isArray(r.body) && r.body[0]) { profile = r.body[0]; return { ok: true }; }
  if (r.status === 409) return { ok: false, msg: 'That username is already taken. Try another one! 🐾' };
  return { ok: false, msg: 'Could not change your username right now. Please try again.' };
}

// Level / quests mirror game.js playerLevel(): 1 + floor(goals done / 2) + floor(actXp / 3)
function statsFromSave() {
  const g = (window.__game && window.__game.save) || readJson(SAVE_KEY) || {};
  const goals = g.goals || {};
  const quests = Object.keys(goals).filter((k) => goals[k]).length;
  const level = 1 + Math.floor(quests / 2) + Math.floor((Number(g.actXp) || 0) / 3);
  const coins = Math.max(0, Math.floor(Number(g.coins) || 0));
  let role = g.playRole || g.animal || 'luna';
  try { if (window.__pol && window.__pol.on) role = 'police'; else if (window.__pc && window.__pc.want) role = 'catcher'; } catch (e) {}
  role = String(role).slice(0, 24);
  const score = level * 100 + quests * 50 + coins;
  return { avatar_role: role, level, coins, quests_done: quests, score };
}

// ---------------------------------------------------------------- cloud saves
async function fetchCloudSave() {
  const r = await rest('/purrvale_saves?user_id=eq.' + encodeURIComponent(session.user.id) + '&select=save_data,updated_at');
  if (!r.ok) throw new Error('cloud read ' + r.status);
  return Array.isArray(r.body) && r.body[0] ? r.body[0] : null;
}

async function pushCloud(opts = {}) {
  if (!session || !profile) return false;
  const keepalive = !!opts.keepalive;
  const data = snapshotLocal();
  cloudState = 'syncing'; renderBadge();
  try {
    await ensureFresh();
    const headers = { apikey: SB_KEY, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' };
    const now = new Date().toISOString();
    const p1 = fetch(SB_URL + '/rest/v1/purrvale_saves?on_conflict=user_id', { method: 'POST', headers, keepalive, body: JSON.stringify({ user_id: session.user.id, save_data: data, updated_at: now }) });
    const st = statsFromSave();
    const p2 = fetch(SB_URL + '/rest/v1/purrvale_profiles?id=eq.' + encodeURIComponent(session.user.id), { method: 'PATCH', headers, keepalive, body: JSON.stringify(Object.assign({ updated_at: now }, st)) });
    const [r1, r2] = await Promise.all([p1, p2]);
    const ok = r1.ok && r2.ok;
    if (ok) { dirty = false; cloudState = 'saved'; Object.assign(profile, st); }
    else cloudState = 'error';
    renderBadge();
    return ok;
  } catch (e) {
    cloudState = 'error'; renderBadge();
    return false;
  }
}

function scheduleSync() {
  if (!session || !profile) return;
  dirty = true;
  if (cloudState !== 'syncing') { cloudState = 'syncing'; renderBadge(); }
  if (syncTimer) return;
  syncTimer = setTimeout(() => { syncTimer = null; if (dirty) pushCloud(); }, SYNC_MS);
}

// Hook every localStorage write of Purrvale's save keys (game save + rewards) → debounced cloud sync.
(function hookStorage() {
  const orig = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) {
    const out = orig.call(this, k, v);
    try {
      if (this === window.localStorage && (k === SAVE_KEY || k === REWARDS_KEY) && !applyingCloud) {
        orig.call(this, LOCAL_TS_KEY, String(Date.now()));
        localChangedSinceBoot = true;
        if (session && profile) scheduleSync();
        if (k === SAVE_KEY) setTimeout(renderBadge, 0);
      }
    } catch (e) {}
    return out;
  };
})();

// After sign-in / session restore: bring cloud & device saves together.
async function reconcileAfterLogin(opts = {}) {
  const uid = session.user.id;
  let cloud = null;
  try { cloud = await fetchCloudSave(); } catch (e) { cloudState = 'error'; renderBadge(); return; }
  const owner = ls.get(OWNER_KEY) || '';
  const local = snapshotLocal();
  const hasLocal = Object.keys(local.game || {}).length > 0;
  if (!cloud || !cloud.save_data || !cloud.save_data.game || !Object.keys(cloud.save_data.game).length) {
    // brand-new account (or empty cloud): keep what's on this device if it is guest progress or already ours
    ls.set(OWNER_KEY, uid);
    await pushCloud();
    return;
  }
  const cloudData = cloud.save_data;
  const same = snapshotStr(cloudData) === snapshotStr(local);
  ls.set(OWNER_KEY, uid);
  if (same) { cloudState = 'saved'; renderBadge(); return; }
  if (owner === uid) {
    // returning on the same device: whichever copy is newer wins
    const cloudAt = Date.parse(cloud.updated_at || cloudData.savedAt || 0) || 0;
    const localAt = Number(ls.get(LOCAL_TS_KEY) || 0) || 0;
    if (localAt > cloudAt && hasLocal) { await pushCloud(); return; }
  } else if (owner === '' && hasLocal && progressScore(local.game) > progressScore(cloudData.game) && opts.guestMerge) {
    // guest on this device had more progress than the cloud: keep the bigger adventure
    await pushCloud();
    return;
  }
  writeLocalFromCloud(cloudData);
  ls.set(LOCAL_TS_KEY, String(Date.parse(cloud.updated_at) || Date.now()));
  reloadToMenu();
}

// ---------------------------------------------------------------- Google OAuth (PKCE, falls back to hash tokens)
function b64url(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function returnUrl() { return location.origin + location.pathname; }
async function startGoogle() {
  setMsg('Opening Google… 🌈');
  const redirect = returnUrl();
  let url = SB_URL + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(redirect);
  try {
    if (window.crypto && crypto.subtle && crypto.getRandomValues) {
      const arr = new Uint8Array(48); crypto.getRandomValues(arr);
      const verifier = b64url(arr);
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
      const challenge = b64url(new Uint8Array(digest));
      ls.set(PKCE_KEY, verifier);
      url += '&code_challenge=' + challenge + '&code_challenge_method=s256';
    }
  } catch (e) {}
  location.assign(url);
}

function cleanUrl() {
  try { history.replaceState(null, '', location.pathname); } catch (e) {}
}

// Returns true if the URL carried an OAuth response.
async function handleOAuthReturn() {
  const hash = new URLSearchParams((location.hash || '').replace(/^#/, ''));
  const query = new URLSearchParams(location.search || '');
  const err = hash.get('error_description') || query.get('error_description') || hash.get('error') || query.get('error');
  if (err) { cleanUrl(); pendingNotice = 'Google sign-in did not finish. You can try again or play as Guest 🐾'; return false; }
  if (hash.get('access_token') && hash.get('refresh_token')) {
    storeSession({ access_token: hash.get('access_token'), refresh_token: hash.get('refresh_token'), expires_in: Number(hash.get('expires_in')) || 3600 });
    cleanUrl();
    await fillUser();
    return !!session;
  }
  const code = query.get('code');
  if (code) {
    const verifier = ls.get(PKCE_KEY) || '';
    cleanUrl();
    try {
      const r = await authFetch('/token?grant_type=pkce', { method: 'POST', body: JSON.stringify({ auth_code: code, code_verifier: verifier }) });
      ls.del(PKCE_KEY);
      if (r.ok && r.body && r.body.access_token) { storeSession(r.body); return true; }
    } catch (e) {}
    pendingNotice = 'Google sign-in did not finish. You can try again or play as Guest 🐾';
  }
  return false;
}
async function fillUser() {
  if (!session) return;
  try {
    const r = await authFetch('/user', { headers: { Authorization: 'Bearer ' + session.access_token } });
    if (r.ok && r.body && r.body.id) session.user = { id: r.body.id, email: r.body.email };
    ls.set(SESSION_KEY, JSON.stringify(session));
  } catch (e) {}
}

// ---------------------------------------------------------------- email + password
function friendlyAuthError(body, fallback) {
  const m = String((body && (body.msg || body.message || body.error_description || body.error)) || '').toLowerCase();
  const code = String((body && (body.error_code || body.code)) || '').toLowerCase();
  if (code.includes('invalid_credentials') || m.includes('invalid login')) return 'Email or password is not right. Try again! 🐾';
  if (code.includes('email_not_confirmed') || m.includes('not confirmed')) return 'Please ask a grown-up to tap the link in the email first 📬';
  if (code.includes('user_already_exists') || m.includes('already registered')) return 'That email already has an account. Tap Sign In! 🐾';
  if (code.includes('weak_password') || m.includes('password')) return 'Please use a password with at least 6 letters or numbers 🔑';
  if (m.includes('invalid') && m.includes('email')) return 'Please check the email address 📧';
  if (code.includes('rate') || m.includes('rate')) return 'Too many tries. Please wait a minute ⏳';
  return fallback;
}

async function signUp(username, email, password) {
  const r = await authFetch('/signup', { method: 'POST', body: JSON.stringify({ email, password, data: { purrvale_username: cleanUsername(username) } }) });
  if (!r.ok) return { ok: false, msg: friendlyAuthError(r.body, 'Could not create the account. Please try again.') };
  const b = r.body || {};
  if (b.access_token) { storeSession(b); return { ok: true, session: true }; }
  // email confirmation required: no session yet
  if (Array.isArray(b.identities) && b.identities.length === 0) return { ok: false, msg: 'That email already has an account. Tap Sign In! 🐾' };
  ls.set(PENDING_NAME_KEY, JSON.stringify({ email: String(email).toLowerCase(), username: cleanUsername(username) }));
  return { ok: true, session: false };
}

async function signIn(email, password) {
  const r = await authFetch('/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password }) });
  if (!r.ok || !r.body || !r.body.access_token) return { ok: false, msg: friendlyAuthError(r.body, 'Could not sign in. Please try again.') };
  storeSession(r.body);
  return { ok: true };
}

async function signOut() {
  try { if (session && profile) await pushCloud(); } catch (e) {}
  try { if (session) await authFetch('/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + session.access_token } }); } catch (e) {}
  const wasOwner = ls.get(OWNER_KEY) || '';
  clearSession();
  ls.set(GUEST_KEY, '1');
  // give the guest their own progress back
  const backup = readJson(GUEST_BACKUP_KEY);
  if (wasOwner && backup) {
    applyingCloud = true;
    try {
      ls.set(SAVE_KEY, JSON.stringify(backup.game || {}));
      if (backup.rewards) ls.set(REWARDS_KEY, JSON.stringify(backup.rewards)); else ls.del(REWARDS_KEY);
    } finally { applyingCloud = false; }
  }
  ls.del(OWNER_KEY);
  reloadToMenu();
}

// ---------------------------------------------------------------- UI
let pendingNotice = '';
let modalMode = 'welcome'; // welcome | signup | signin | username | account | rename | guestname
let guestNameReturn = 'welcome';

function buildModal() {
  if ($('pvAcctModal')) return;
  const m = document.createElement('div');
  m.id = 'pvAcctModal';
  m.className = 'screen hidden';
  m.setAttribute('role', 'dialog');
  m.setAttribute('aria-modal', 'true');
  m.innerHTML = '<div class="pvAcctCard" id="pvAcctCard"></div>';
  document.body.appendChild(m);
}

function googleBtn() {
  return '<button type="button" class="pvABtn pvGoogle" data-act="google"><span class="pvG" aria-hidden="true">G</span><span>Continue with Google</span></button>';
}

function renderModal() {
  const card = $('pvAcctCard');
  if (!card) return;
  const notice = pendingNotice ? '<p class="pvANotice">' + esc(pendingNotice) + '</p>' : '';
  let h = '';
  if (modalMode === 'welcome') {
    h = '<div class="pvAHead"><span class="pvACats" aria-hidden="true">🐱</span><h2>Welcome to Purrvale!</h2></div>' + notice +
      '<div class="pvAGrid">' +
        '<div class="pvACol">' + googleBtn() +
          '<button type="button" class="pvABtn pvGreen" data-act="mode-signup">✨ Create Account</button>' +
          '<button type="button" class="pvABtn pvBlue" data-act="mode-signin">🔑 Sign In</button></div>' +
        '<div class="pvACol pvASide"><p class="pvATip">Sign in to save your coins, levels and pets in the cloud and show up on the 🏆 Leaderboard!</p>' +
          '<button type="button" class="pvABtn pvGhost" data-act="guest">🐾 Play as Guest</button><small class="pvASmall">Pick a guest username next. Guest progress stays on this device.</small></div>' +
      '</div>';
  } else if (modalMode === 'signup') {
    h = '<div class="pvAHead"><h2>✨ Create Account</h2></div>' + notice +
      '<form class="pvAForm" id="pvSignupForm" autocomplete="on">' +
        '<div class="pvAFields">' +
          '<label>Username<input id="pvSuName" name="username" maxlength="20" autocomplete="nickname" placeholder="Pick a fun name" autocapitalize="off" spellcheck="false"></label>' +
          '<label>Grown-up email<input id="pvSuEmail" name="email" type="email" autocomplete="email" placeholder="email@example.com" autocapitalize="off"></label>' +
          '<label>Password<input id="pvSuPass" name="password" type="password" autocomplete="new-password" placeholder="6+ characters"></label>' +
        '</div>' +
        '<p class="pvAMsg" id="pvAMsg"></p>' +
        '<div class="pvARow">' + googleBtn() + '<button type="button" class="pvABtn pvGhost" data-act="back">↩️ Back</button><button type="submit" class="pvABtn pvGreen">✅ Create</button></div>' +
      '</form>';
  } else if (modalMode === 'signin') {
    h = '<div class="pvAHead"><h2>🔑 Sign In</h2></div>' + notice +
      '<form class="pvAForm" id="pvSigninForm">' +
        '<div class="pvAFields two">' +
          '<label>Email<input id="pvSiEmail" name="email" type="email" autocomplete="email" placeholder="email@example.com" autocapitalize="off"></label>' +
          '<label>Password<input id="pvSiPass" name="password" type="password" autocomplete="current-password" placeholder="password"></label>' +
        '</div>' +
        '<p class="pvAMsg" id="pvAMsg"></p>' +
        '<div class="pvARow">' + googleBtn() + '<button type="button" class="pvABtn pvGhost" data-act="back">↩️ Back</button><button type="submit" class="pvABtn pvBlue">▶️ Sign In</button></div>' +
      '</form>';
  } else if (modalMode === 'username' || modalMode === 'rename') {
    const rename = modalMode === 'rename';
    h = '<div class="pvAHead"><span class="pvACats" aria-hidden="true">🐾</span><h2>' + (rename ? 'Change Username' : 'Create Your Username!') + '</h2></div>' +
      '<p class="pvATip">This is the name friends see above you in Play Together and on the 🏆 Leaderboard.</p>' +
      '<form class="pvAForm" id="pvNameForm">' +
        '<div class="pvAFields one"><label>Username<input id="pvNameInput" maxlength="20" autocomplete="nickname" placeholder="2–20 letters" autocapitalize="off" spellcheck="false" value="' + esc(rename && profile ? profile.username : '') + '"></label></div>' +
        '<p class="pvAMsg" id="pvAMsg"></p>' +
        '<div class="pvARow">' + (rename ? '<button type="button" class="pvABtn pvGhost" data-act="account">↩️ Back</button>' : '') + '<button type="submit" class="pvABtn pvGreen">✅ ' + (rename ? 'Save' : 'Let\'s Go!') + '</button></div>' +
      '</form>';
  } else if (modalMode === 'guestname') {
    h = '<div class="pvAHead"><span class="pvACats" aria-hidden="true">🐾</span><h2>Pick Your Guest Username!</h2></div>' +
      '<p class="pvATip">Other players will see this username above you in Play Together. You can change it anytime from your profile badge.</p>' +
      '<form class="pvAForm" id="pvGuestNameForm">' +
        '<div class="pvAFields one"><label>Guest username<input id="pvGuestNameInput" maxlength="20" autocomplete="nickname" placeholder="2–20 letters" autocapitalize="off" spellcheck="false" value="' + esc(guestUsername()) + '"></label></div>' +
        '<p class="pvAMsg" id="pvAMsg"></p>' +
        '<div class="pvARow">' + (guestNameReturn === 'account' ? '<button type="button" class="pvABtn pvGhost" data-act="account">↩️ Back</button>' : '') + '<button type="submit" class="pvABtn pvGreen">✅ Let\'s Go!</button></div>' +
      '</form>';
  } else if (modalMode === 'account') {
    if (session && profile) {
      const st = statsFromSave();
      h = '<div class="pvAHead"><h2>👤 My Account</h2></div>' + notice +
        '<div class="pvAMe"><img src="' + esc(avatarPic(st.avatar_role)) + '" alt=""><div><b>' + esc(profile.username) + '</b><span>Lv. ' + st.level + ' · 🪙 ' + st.coins + ' · <span id="pvAcctCloud"></span></span></div></div>' +
        '<div class="pvARow wrap">' +
          '<button type="button" class="pvABtn pvBlue" data-act="mode-rename">✏️ Change Username</button>' +
          '<button type="button" class="pvABtn pvGreen" data-act="sync">☁️ Save Now</button>' +
          '<button type="button" class="pvABtn pvGhost" data-act="signout">🚪 Sign Out</button>' +
          '<button type="button" class="pvABtn pvPink" data-act="close">✅ Done</button>' +
        '</div>';
    } else {
      h = '<div class="pvAHead"><h2>🐾 Playing as Guest</h2></div>' + notice +
        '<div class="pvAMe"><img src="assets/pics/luna.webp" alt=""><div><b>' + esc(guestUsername()) + '</b><span>Guest username · 💾 On this device</span></div></div>' +
        '<p class="pvATip">Your game is saved on this device. Sign in to keep it safe in the cloud and join the 🏆 Leaderboard!</p>' +
        '<div class="pvAGrid"><div class="pvACol">' + googleBtn() +
          '<button type="button" class="pvABtn pvGreen" data-act="mode-signup">✨ Create Account</button>' +
          '<button type="button" class="pvABtn pvBlue" data-act="mode-signin">🔑 Sign In</button></div>' +
        '<div class="pvACol pvASide"><button type="button" class="pvABtn pvBlue" data-act="mode-guestname">✏️ Change Guest Username</button><button type="button" class="pvABtn pvPink" data-act="close">✅ Keep Playing as Guest</button></div></div>';
    }
  }
  card.innerHTML = h;
  const cloud = $('pvAcctCloud'); if (cloud) cloud.textContent = cloudLabel();
  const form = card.querySelector('form');
  if (form) form.addEventListener('submit', onSubmit);
}

function setMsg(t, bad) { const m = $('pvAMsg'); if (m) { m.textContent = t || ''; m.classList.toggle('bad', !!bad); } pendingNotice = ''; }

function openModal(mode) {
  buildModal();
  modalMode = mode;
  renderModal();
  $('pvAcctModal').classList.remove('hidden');
  const first = $('pvAcctCard').querySelector('input');
  if (first && matchMedia('(pointer: fine)').matches) { try { first.focus({ preventScroll: true }); } catch (e) {} }
}
function closeModal() { const m = $('pvAcctModal'); if (m) m.classList.add('hidden'); pendingNotice = ''; }
function modalOpen() { const m = $('pvAcctModal'); return !!m && !m.classList.contains('hidden'); }

async function onSubmit(e) {
  e.preventDefault();
  if (modalMode === 'signup') {
    const username = cleanUsername($('pvSuName').value), email = $('pvSuEmail').value.trim(), password = $('pvSuPass').value;
    const p = usernameProblem(username); if (p) return setMsg(p, true);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return setMsg('Please check the grown-up email address 📧', true);
    if (password.length < 6) return setMsg('Please use a password with at least 6 letters or numbers 🔑', true);
    setMsg('Checking username… 🐾');
    if (await usernameTaken(username)) return setMsg('That username is already taken. Try another one! 🐾', true);
    setMsg('Creating your account… ✨');
    const r = await signUp(username, email, password);
    if (!r.ok) return setMsg(r.msg, true);
    if (!r.session) {
      pendingNotice = 'Almost done! Ask a grown-up to tap the link in the email, then come back and Sign In 📬';
      modalMode = 'signin'; renderModal();
      return;
    }
    await afterSignedIn(username, true);
  } else if (modalMode === 'signin') {
    const email = $('pvSiEmail').value.trim(), password = $('pvSiPass').value;
    if (!email || !password) return setMsg('Please type your email and password 🐾', true);
    setMsg('Signing in… 🔑');
    const r = await signIn(email, password);
    if (!r.ok) return setMsg(r.msg, true);
    await afterSignedIn(null, true);
  } else if (modalMode === 'username' || modalMode === 'rename') {
    const username = cleanUsername($('pvNameInput').value);
    const p = usernameProblem(username); if (p) return setMsg(p, true);
    if (profile && cleanUsername(profile.username).toLowerCase() === username.toLowerCase() && modalMode === 'rename') { closeModal(); return; }
    setMsg('Checking username… 🐾');
    if (await usernameTaken(username, session.user.id)) return setMsg('That username is already taken. Try another one! 🐾', true);
    if (modalMode === 'rename') {
      const r = await renameProfile(username);
      if (!r.ok) return setMsg(r.msg, true);
      publishUsername();
      renderBadge(); loadLeaderboard(); closeModal();
      return;
    }
    const r = await createProfile(username);
    if (!r.ok) return setMsg(r.msg, true);
    ls.del(PENDING_NAME_KEY);
    publishUsername();
    renderBadge();
    closeModal();
    await reconcileAfterLogin({ guestMerge: true });
    loadLeaderboard();
  } else if (modalMode === 'guestname') {
    const username = cleanUsername($('pvGuestNameInput').value);
    const p = usernameProblem(username); if (p) return setMsg(p, true);
    ls.set(GUEST_NAME_KEY, username);
    ls.set(GUEST_KEY, '1');
    publishUsername();
    renderBadge();
    closeModal();
  }
}

// Called once we have a session (email sign-in/up or Google).
async function afterSignedIn(wantedName, guestMerge) {
  if (!session.user || !session.user.id) await fillUser();
  if (!session || !session.user.id) { pendingNotice = 'Could not finish signing in. Please try again.'; modalMode = 'welcome'; renderModal(); return; }
  ls.set(GUEST_KEY, '1');
  backupGuestIfNeeded(session.user.id);
  profile = await fetchProfile(session.user.id);
  if (!profile) {
    let want = wantedName;
    if (!want) {
      try { const pend = JSON.parse(ls.get(PENDING_NAME_KEY) || 'null'); if (pend && pend.username && (!session.user.email || pend.email === String(session.user.email).toLowerCase())) want = pend.username; } catch (e) {}
    }
    if (want && !usernameProblem(want) && !(await usernameTaken(want))) {
      const r = await createProfile(want);
      if (!r.ok) want = null;
    } else if (want) want = null;
    if (!profile) {
      pendingNotice = '';
      openModal('username');
      return;
    }
  }
  publishUsername();
  renderBadge();
  closeModal();
  await reconcileAfterLogin({ guestMerge });
  loadLeaderboard();
}

document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('#pvAcctModal [data-act]');
  if (!b) return;
  const act = b.dataset.act;
  pendingNotice = '';
  if (act === 'google') startGoogle();
  else if (act === 'mode-signup') { modalMode = 'signup'; renderModal(); }
  else if (act === 'mode-signin') { modalMode = 'signin'; renderModal(); }
  else if (act === 'mode-rename') { modalMode = 'rename'; renderModal(); }
  else if (act === 'account') { modalMode = 'account'; renderModal(); }
  else if (act === 'back') { modalMode = session && !profile ? 'welcome' : (session ? 'account' : (ls.get(GUEST_KEY) ? 'account' : 'welcome')); renderModal(); }
  else if (act === 'guest') { ls.set(GUEST_KEY, '1'); guestNameReturn = 'welcome'; modalMode = 'guestname'; renderModal(); renderBadge(); loadLeaderboard(); }
  else if (act === 'mode-guestname') { guestNameReturn = 'account'; modalMode = 'guestname'; renderModal(); }
  else if (act === 'close') closeModal();
  else if (act === 'signout') signOut();
  else if (act === 'sync') { pushCloud().then(() => { const c = $('pvAcctCloud'); if (c) c.textContent = cloudLabel(); loadLeaderboard(); }); }
});

// ---------------------------------------------------------------- Main Menu badge + leaderboard
const ROLE_PICS = { luna: 'luna', lexie: 'lexie', lexzie: 'lexie', lavender: 'lavender', ginger: 'ginger', kitten: 'kitten', puppy: 'puppy', shadow: 'shadow', snowy: 'snowy' };
function avatarPic(role) { const k = ROLE_PICS[String(role || '').toLowerCase()]; return 'assets/pics/' + (k || 'luna') + '.webp'; }
function avatarIcon(role) { const r = String(role || '').toLowerCase(); if (r === 'police') return '🚓'; if (r === 'catcher') return '🧤'; return ''; }

function cloudLabel() {
  if (!session) return '💾 On this device';
  if (cloudState === 'syncing') return '☁️ Syncing…';
  if (cloudState === 'error') return '☁️ Offline';
  return '☁️ Saved';
}

function renderBadge() {
  const name = $('pvProfName'), lv = $('pvProfLv'), coins = $('pvProfCoins'), cloud = $('pvProfCloud'), img = $('pvProfImg');
  if (!name) return;
  const st = statsFromSave();
  name.textContent = session && profile ? profile.username : (session ? '…' : guestUsername());
  lv.textContent = String(st.level);
  coins.textContent = '🪙 ' + st.coins;
  cloud.textContent = cloudLabel();
  img.src = avatarPic(st.avatar_role === 'catcher' || st.avatar_role === 'police' ? 'luna' : st.avatar_role);
  const btn = $('pvProfileBtn'); if (btn) btn.classList.toggle('signedIn', !!(session && profile));
}

let lbSort = 'score';
let lbBusy = false;
const LB_COLS = { score: 'score', coins: 'coins', level: 'level' };
function lbValue(row) { return lbSort === 'coins' ? '🪙 ' + (row.coins || 0) : lbSort === 'level' ? 'Lv. ' + (row.level || 1) : '⭐ ' + (row.score || 0); }
function lbOrder() {
  if (lbSort === 'coins') return 'coins.desc,score.desc,level.desc';
  if (lbSort === 'level') return 'level.desc,score.desc,coins.desc';
  return 'score.desc,level.desc,coins.desc';
}
function lbRowHtml(row, rank, me) {
  const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : '#' + rank;
  const ico = avatarIcon(row.avatar_role);
  const pic = ico ? '<span class="pvLBIco">' + ico + '</span>' : '<img class="pvLBPic" src="' + esc(avatarPic(row.avatar_role)) + '" alt="">';
  return '<li class="pvLBRow' + (me ? ' me' : '') + (rank <= 3 ? ' top' + rank : '') + '"><span class="pvLBRank">' + medal + '</span>' + pic +
    '<span class="pvLBName">' + esc(row.username) + '</span><span class="pvLBLv">Lv.' + (row.level || 1) + '</span><span class="pvLBVal">' + lbValue(row) + '</span></li>';
}

async function loadLeaderboard() {
  const list = $('pvLBList'), me = $('pvLBMe');
  if (!list || lbBusy) return;
  lbBusy = true;
  const ref = $('pvLBRefresh'); if (ref) ref.classList.add('spin');
  try {
    const r = await rest('/purrvale_profiles?select=id,username,avatar_role,level,coins,score&order=' + lbOrder() + '&limit=10');
    if (!r.ok || !Array.isArray(r.body)) throw new Error('lb');
    const rows = r.body;
    const myId = session && profile ? session.user.id : null;
    if (!rows.length) list.innerHTML = '<li class="pvLBMsg">No players yet!<br>Be the first on the leaderboard 🌟</li>';
    else list.innerHTML = rows.map((row, i) => lbRowHtml(row, i + 1, row.id === myId)).join('');
    if (me) {
      if (!myId) {
        me.innerHTML = '<button type="button" class="pvLBJoin" id="pvLBJoin">🔑 Sign in to join the leaderboard!</button>';
      } else {
        const idx = rows.findIndex((row) => row.id === myId);
        if (idx >= 0) me.innerHTML = '<div class="pvLBMineNote">🌟 You are #' + (idx + 1) + '! Keep playing!</div>';
        else {
          const col = LB_COLS[lbSort];
          const mineVal = profile[col] || 0;
          const c = await rest('/purrvale_profiles?select=id&' + col + '=gt.' + encodeURIComponent(mineVal), { headers: { Prefer: 'count=exact', Range: '0-0' } });
          let rank = rows.length + 1;
          const cr = c.headers && c.headers.get('content-range');
          if (cr && cr.includes('/')) { const n = parseInt(cr.split('/')[1], 10); if (Number.isFinite(n)) rank = n + 1; }
          me.innerHTML = '<ol class="pvLBList pinned">' + lbRowHtml(profile, rank, true) + '</ol>';
        }
      }
    }
  } catch (e) {
    list.innerHTML = '<li class="pvLBMsg">Leaderboard is napping 😴<br>Tap 🔄 to try again.</li>';
  } finally {
    lbBusy = false;
    if (ref) ref.classList.remove('spin');
  }
}

function wireMenu() {
  const pb = $('pvProfileBtn');
  if (pb) pb.addEventListener('click', () => openModal(session && !profile ? 'username' : 'account'));
  const chars = $('btnTitleChars');
  if (chars) chars.addEventListener('click', () => { const p = $('btnTitlePlay'); if (p) p.click(); });
  const rf = $('pvLBRefresh');
  if (rf) rf.addEventListener('click', () => loadLeaderboard());
  document.querySelectorAll('.pvLBTab').forEach((t) => t.addEventListener('click', () => {
    lbSort = t.dataset.sort || 'score';
    document.querySelectorAll('.pvLBTab').forEach((x) => x.classList.toggle('on', x === t));
    loadLeaderboard();
  }));
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('#pvLBJoin')) openModal('account'); });
  // refresh leaderboard whenever the Main Menu shows up again (Back from picker / lobby)
  const title = $('title');
  if (title) new MutationObserver(() => { if (!title.classList.contains('hidden')) { renderBadge(); loadLeaderboard(); maybeWelcome(); } }).observe(title, { attributes: true, attributeFilter: ['class'] });
}

function titleShown() { const t = $('title'); return !!t && !t.classList.contains('hidden'); }
function splashShown() { const s = $('splash'); return !!s && !s.classList.contains('hidden') && getComputedStyle(s).display !== 'none' && getComputedStyle(s).opacity !== '0'; }
let welcomeTried = false;
function maybeWelcome() {
  if (welcomeTried || session || ls.get(GUEST_KEY)) return;
  if (!titleShown() || splashShown()) return;
  const wn = $('whatsNew');
  welcomeTried = true;
  if (wn && !wn.classList.contains('hidden')) { try { window.__whatsNew && window.__whatsNew.close(); } catch (e) {} }
  openModal('welcome');
}

// ---------------------------------------------------------------- sync triggers
function flushSync(keepalive) {
  if (!session || !profile) return;
  if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; }
  if (dirty || !keepalive) pushCloud({ keepalive });
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSync(true); });
window.addEventListener('pagehide', () => flushSync(true));
document.addEventListener('click', (e) => {
  const t = e.target.closest && e.target.closest('#pmMainMenu, #questPanel');
  if (t && session && profile) setTimeout(() => flushSync(t.id === 'pmMainMenu'), 50);
}, true);
// quest completion: watch the quest counter text change
(function watchQuests() {
  const q = $('qpNum');
  if (!q) return;
  new MutationObserver(() => { if (session && profile) scheduleSync(); }).observe(q, { childList: true, characterData: true, subtree: true });
})();
setInterval(() => { if (session && profile && dirty && !syncTimer) pushCloud(); }, 15000);
setInterval(() => { renderBadge(); }, 5000);

// ---------------------------------------------------------------- boot
async function boot() {
  buildModal();
  wireMenu();
  publishUsername();
  loadSession();
  const cameFromGoogle = await handleOAuthReturn();
  if (session) {
    await ensureFresh();
    if (session && (!session.user || !session.user.id)) await fillUser();
  }
  if (session) {
    ls.set(GUEST_KEY, '1');
    try {
      profile = await fetchProfile(session.user.id);
    } catch (e) { profile = null; }
    if (profile) {
      publishUsername();
      renderBadge();
      backupGuestIfNeeded(session.user.id);
      await reconcileAfterLogin({ guestMerge: cameFromGoogle || false });
    } else {
      renderBadge();
      backupGuestIfNeeded(session.user.id);
      // new Google / confirmed-email user: pick a username first
      let want = null;
      try { const pend = JSON.parse(ls.get(PENDING_NAME_KEY) || 'null'); if (pend && pend.username) want = pend.username; } catch (e) {}
      if (want && !usernameProblem(want) && !(await usernameTaken(want))) { const r = await createProfile(want); if (r.ok) ls.del(PENDING_NAME_KEY); }
      if (profile) { publishUsername(); renderBadge(); await reconcileAfterLogin({ guestMerge: true }); }
      else {
        const show = () => { if (profile) return; if (titleShown() && !splashShown()) openModal('username'); else setTimeout(show, 400); };
        show();
      }
    }
  } else {
    if (pendingNotice) { openModal('welcome'); welcomeTried = true; }
    const tick = setInterval(() => { maybeWelcome(); if (welcomeTried) clearInterval(tick); }, 400);
    maybeWelcome();
  }
  booted = true;
  renderBadge();
  loadLeaderboard();
}

window.__purrvaleAccounts = {
  get session() { return session; }, get profile() { return profile; }, open: openModal, sync: () => pushCloud(), leaderboard: loadLeaderboard, usernameProblem,
};

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
