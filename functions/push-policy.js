// Kid-safe push policy for Kemy. Pure checks (no Firebase) so they can be tested on their own.
// Quiet hours 9pm–8am local, and at most 3 non-game pings a day. Game turns skip the daily cap
// but still wait until morning. Written by Lone Keem.
// ADMIN_EMAIL must match js/firebase-init.js and firestore.rules.
const ADMIN_EMAIL = 'lillykemoy1@gmail.com';
const NON_GAME_CAP = 3;
const GAME_NAMES = {
  stardrop: 'Star Drop', starcards: 'Star Cards', pool: 'Star Pool', chess: 'Chess',
  ludo: 'Ludo', trivia: 'Studio Trivia', klgrid: 'KL Grid', checkers: 'Checkers'
};

function isAdminToken(token) {
  return !!(token && token.email === ADMIN_EMAIL && token.email_verified === true);
}

// tzOffset is Date#getTimezoneOffset (minutes to add to local time to get UTC).
function clockFrom(tz, tzOffset, now = new Date()) {
  if (tz) {
    try {
      const fmt = new Intl.DateTimeFormat('en-US', {
        timeZone: tz, hourCycle: 'h23', hour: '2-digit', year: 'numeric', month: '2-digit', day: '2-digit'
      });
      const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
      let hour = Number(parts.hour);
      if (hour === 24) hour = 0;
      if (Number.isFinite(hour) && parts.year) return { hour, day: `${parts.year}-${parts.month}-${parts.day}` };
    } catch { /* fall through to the offset */ }
  }
  const off = Number.isFinite(tzOffset) ? tzOffset : 0;
  const local = new Date(now.getTime() - off * 60000);
  return { hour: local.getUTCHours(), day: local.toISOString().slice(0, 10) };
}

function decideSend({ type, hour, day, quota }) {
  const q = quota || {};
  if (!(hour >= 0 && hour <= 23) || !day) return { ok: false, reason: 'clock' };
  if (hour >= 21 || hour < 8) return { ok: false, reason: 'quiet' };
  if (type === 'turn') return { ok: true, game: true };
  const same = q.day === day;
  const n = same ? (Number(q.n) || 0) : 0;
  if (type === 'daily' && q.lastDaily === day) return { ok: false, reason: 'already' };
  if (n >= NON_GAME_CAP) return { ok: false, reason: 'cap' };
  return {
    ok: true,
    next: { day, n: n + 1, lastDaily: type === 'daily' ? day : (q.lastDaily || '') }
  };
}

const BOT = /^cpu\d$/;
function turnIndex(g) {
  if (!g || g.status !== 'active') return null;
  if (g.lv && typeof g.lv.turn === 'number') return g.lv.turn;
  if (g.pv && typeof g.pv.turn === 'number') return g.pv.turn;
  if (typeof g.turn === 'number') return g.turn;
  return null;
}
function seatUid(g, i) {
  if (!g || !Array.isArray(g.players) || i == null || i < 0 || i >= g.players.length) return '';
  const u = g.players[i];
  return typeof u === 'string' && u && !BOT.test(u) ? u : '';
}
// Only when a live game's turn actually changes. Heartbeats and the opening move (the host
// is already looking at the board) do not ping anyone.
function turnRecipient(before, after) {
  if (!before || before.status !== 'active') return '';
  const next = turnIndex(after);
  if (next == null) return '';
  if (turnIndex(before) === next) return '';
  return seatUid(after, next);
}

function clip(s, max) {
  return String(s || '').replace(/[\u0000-\u001f]/g, ' ').replace(/https?:\/\/\S+/gi, '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function inboxPush(n) {
  if (!n || typeof n !== 'object') return null;
  const name = clip(n.fromName, 40) || 'A friend';
  if (n.type === 'follow') {
    return { type: 'invite', title: 'New friend', body: `${name} followed you`, url: `app.html#/u/${encodeURIComponent(n.fromUsername || '')}`, tag: 'invite-follow' };
  }
  if (n.type === 'game') {
    const pal = String(n.text || '').includes('Pal Games');
    const id = String(n.postId || '');
    return {
      type: 'invite',
      title: 'Game challenge',
      body: pal ? `${name} challenged you to ${clip(n.text, 60)}` : `${name} invited you to play`,
      url: pal ? `app.html#/games/pals/${encodeURIComponent(id)}` : `app.html#/game/${encodeURIComponent(id)}`,
      tag: 'invite-' + id.slice(0, 40)
    };
  }
  if (n.type === 'play') {
    return {
      type: 'play',
      title: 'Play app',
      body: clip(n.text, 140) || `${name} is on Kemy`,
      url: 'app.html#/members',
      tag: 'play-' + String(n.fromUid || '').slice(0, 40)
    };
  }
  if (n.type === 'house') {
    const ring = /doorbell|rang/i.test(String(n.text || ''));
    return {
      type: 'house',
      title: 'Kemy Street',
      body: ring ? `${name} rang your doorbell` : `${name} visited your home`,
      url: 'app.html#/street',
      tag: 'house-' + String(n.postId || '').slice(0, 20)
    };
  }
  return null;
}

function turnMessage(after, gid) {
  const name = GAME_NAMES[after && after.type] || 'your game';
  const id = String(gid || '');
  return { type: 'turn', title: 'Your turn', body: `Your turn in ${name}!`, url: `app.html#/game/${encodeURIComponent(id)}`, tag: `turn-${id}` };
}

function safePath(input) {
  const s = String(input || '').trim();
  if (/^app\.html#\/[A-Za-z0-9_/?=&%.\-]{0,120}$/.test(s)) return s;
  if (/^#\/[A-Za-z0-9_/?=&%.\-]{0,120}$/.test(s)) return 'app.html' + s;
  return '';
}

function buildAnnouncement(data) {
  const d = data || {};
  const title = clip(d.title, 40);
  const body = clip(d.body, 140);
  const path = safePath(d.url || '#/feed');
  if (title.length < 2) return { error: 'Add a short title.' };
  if (body.length < 2) return { error: 'Add a short message.' };
  if (!path) return { error: 'Use a Kemy link like #/feed.' };
  return { title, body, path };
}

// A live signup, not a back-fill of an older account. createdAt within 15 minutes, plus a little clock skew.
const JOIN_WINDOW_MS = 15 * 60 * 1000;
function joinIsLive(createdAtMs, nowMs) {
  const t = Number(createdAtMs);
  const now = Number(nowMs);
  if (!Number.isFinite(t) || !Number.isFinite(now) || t <= 0) return false;
  return now + 120000 >= t && now - t <= JOIN_WINDOW_MS;
}

function hashOnly(path) {
  const i = String(path || '').indexOf('#');
  return (i >= 0 ? path.slice(i) : '#/feed').slice(0, 100);
}

// ---------------------------------------------------------------- evening daily reminder
// One reminder a day at most, around 6pm in the player's time zone, only if they haven't opened
// Kemy that day. Players gone more than 30 days get nothing. Short copy, no links. Written by Lone Keem.
const EVENING_HOURS = [18, 19];         // the hourly job sends in the first of these it reaches
const INACTIVE_DAYS = 30;
const TOKEN_MAX_AGE_DAYS = 60;          // tokens not refreshed this long are deleted (the app re-saves on open)
const YMD = /^\d{4}-\d{2}-\d{2}$/;
const dayNum = (ymd) => (YMD.test(ymd || '') ? Math.floor(Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10)) / 86400000) : NaN);

const DAILY_COPY = {
  gift: [
    ['🎁 Your daily gift is waiting', 'Open it before the day runs out.'],
    ['🎁 Gift ready!', 'Today’s Kemy gift has your name on it.'],
    ['🎁 Don’t leave it wrapped', 'Your daily gift is ready to open.']
  ],
  streak: [
    ['🔥 {n}-day streak on the line', 'Open today’s gift to keep it going.'],
    ['🔥 Don’t break the streak!', 'You’re on {n} days. One tap keeps it alive.'],
    ['🔥 Day {n1} is waiting', 'Keep your streak: today’s gift is ready.']
  ],
  chal: [
    ['🎯 New challenges are up', 'Three fresh ones today: easy, medium and hard.'],
    ['🎯 Today’s challenges just dropped', 'Finish all 3 for a bonus 💎.'],
    ['🎯 Can you beat today’s hard one?', 'New daily challenges are waiting in Rewards.']
  ]
};

// rows: [{ tz, tzOffset, updatedAtMs, day, gift, streak }] for one player (one row per device).
// Returns { send: false, reason } or { send: true, day, msg }.
function dailyPlan(rows, now = new Date()) {
  const list = (rows || []).filter(Boolean);
  if (!list.length) return { send: false, reason: 'no-token' };
  const nowMs = now.getTime();
  const fresh = list.filter((r) => Number(r.updatedAtMs) > 0 && nowMs - r.updatedAtMs <= INACTIVE_DAYS * 86400000);
  let newest = null;
  for (const r of list) if (!newest || (Number(r.updatedAtMs) || 0) >= (Number(newest.updatedAtMs) || 0)) newest = r;
  const clock = clockFrom(newest.tz, typeof newest.tzOffset === 'number' ? newest.tzOffset : undefined, now);
  if (!EVENING_HOURS.includes(clock.hour)) return { send: false, reason: 'hour' };
  // last play: the newest local date any device saved; older tokens fall back to their save time
  let last = '';
  for (const r of list) {
    let d = YMD.test(r.day || '') ? r.day : '';
    if (!d && Number(r.updatedAtMs) > 0) d = clockFrom(r.tz, typeof r.tzOffset === 'number' ? r.tzOffset : undefined, new Date(r.updatedAtMs)).day;
    if (d > last) last = d;
  }
  const today = dayNum(clock.day);
  if (last === clock.day || dayNum(last) > today) return { send: false, reason: 'played' };
  if (!last || !fresh.length || today - dayNum(last) > INACTIVE_DAYS) return { send: false, reason: 'inactive' };
  // streak: from the device that opened the gift most recently
  let gift = '';
  for (const r of list) if (YMD.test(r.gift || '') && r.gift > gift) gift = r.gift;
  let streak = 0;
  for (const r of list) if (gift && r.gift === gift) streak = Math.max(streak, Math.min(100000, Number(r.streak) | 0));
  const pick = (arr) => arr[((today % arr.length) + arr.length) % arr.length];
  let kind, row;
  if (gift && today - dayNum(gift) === 1 && streak >= 2) {
    kind = 'streak';
    row = pick(DAILY_COPY.streak).map((t) => t.replace('{n1}', String(streak + 1)).replace('{n}', String(streak)));
  } else {
    kind = today % 2 === 0 ? 'gift' : 'chal';
    row = pick(DAILY_COPY[kind]);
  }
  return {
    send: true, day: clock.day, hour: clock.hour, kind,
    msg: { type: 'daily', title: row[0], body: row[1], url: 'app.html#/rewards', tag: 'daily-' + clock.day, inbox: false }
  };
}
function tokenTooOld(updatedAtMs, nowMs) {
  const t = Number(updatedAtMs) || 0;
  return t > 0 && nowMs - t > TOKEN_MAX_AGE_DAYS * 86400000;
}
// Same 13+ test as firestore.rules knownTeen(): month and year saved, at least 156 months old.
function knownTeen(profile, now = new Date()) {
  const y = profile && profile.birthY, m = profile && profile.birthM;
  if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12) return false;
  return (now.getUTCFullYear() - y) * 12 + (now.getUTCMonth() + 1 - m) >= 156;
}

module.exports = {
  ADMIN_EMAIL, NON_GAME_CAP, GAME_NAMES, isAdminToken, clockFrom, decideSend,
  turnRecipient, inboxPush, turnMessage, safePath, buildAnnouncement, hashOnly, clip, joinIsLive,
  DAILY_COPY, EVENING_HOURS, INACTIVE_DAYS, dailyPlan, tokenTooOld, knownTeen
};
