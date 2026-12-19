// Purrvale — What's New ✨
// A kid-friendly list of things added to Purrvale, like Kemy's "What's New" page:
//   • a "What's New" button on the title screen and in the Pause menu
//   • a bright unread dot on those buttons until the newest entry has been seen
//   • the list pops up once by itself (on the title screen) when there is a new entry
//   • the last seen entry id is kept on the device in localStorage (key: purrvale_whats_new_seen)
//
// ✏️ To add an update: put a NEW entry at the TOP of PURRVALE_WHATS_NEW with a new, never-used id.
//    The unread dot and the one-time popup come back whenever the top id changes.
// Newest first. Every line below matches a real Purrvale update.
export const PURRVALE_WHATS_NEW = [
  {
    id: 'wn-2026-12-18-smart-catchers',
    date: '2026-12-18',
    type: 'new',
    emoji: '🚓',
    title: 'Smarter Animal Control',
    items: [
      '🚓 Catchers find their way around buildings and obstacles',
      '🧱 Catchers bump into walls instead of walking through them',
      '🚐 The van drives along the road to bring every caught animal to Animal Control',
      '🐾 Animals are solid, so nobody walks through anybody',
      '🐱 No more duplicate cats after a capture, a rescue or going back home',
    ],
  },
  {
    id: 'wn-2026-12-18-cages-animals',
    date: '2026-12-18',
    type: 'new',
    emoji: '🔒',
    title: 'More cages & more animal friends',
    items: [
      '🔒 Animal Control now has 15 separate cages',
      '🏃 Catchers chase every animal, not just the cats',
      '🐶🐱 Kittens, puppies and 5 new animals roam the streets',
    ],
  },
  {
    id: 'wn-2026-12-18-rewards',
    date: '2026-12-18',
    type: 'new',
    emoji: '🎁',
    title: 'New rewards',
    items: [
      '🌱 Eat all the grass to become a Meadow Master',
      '🎉 Earn rewards for playing milestones',
      '📅 Come back every day for 7-day Daily Login rewards',
    ],
  },
  {
    id: 'wn-2026-12-18-fixes',
    date: '2026-12-18',
    type: 'fix',
    emoji: '🛠️',
    title: 'Fixes around town',
    items: [
      '🪜 No more floating on ramps and pillars',
      '🏡 Fixed surprise teleports in the yard',
      '🐱 The catcher Follow button and the Meow / Chat buttons work better',
      '🧹 Bug, lag and glitch cleanup for smoother play',
    ],
  },
  {
    id: 'wn-2026-12-18-sounds-places',
    date: '2026-12-18',
    type: 'new',
    emoji: '🌳',
    title: 'Real sounds & cozy places',
    items: [
      '🐾 Claw plays a real claw swipe',
      '😺 Real cat meows and real cat purrs (and no meows while eating!)',
      '🌳 A giant treehouse inside, with a Cozy Safe-Zone Corner in Cat Town',
      '👋 A realistic park visitor strolls around and waves at cats',
    ],
  },
  {
    id: 'wn-2026-12-18-welcome',
    date: '2026-12-18',
    type: 'new',
    emoji: '✨',
    title: 'Welcome to Purrvale!',
    items: [
      '✨ The game is now called Purrvale, with a new app icon',
      '🌄 Sunny valley pictures on the loading and title screens',
      '📱 Purrvale always plays sideways',
      '🎙️ A friendly welcome voice when you start',
    ],
  },
  {
    id: 'wn-2026-12-17-together',
    date: '2026-12-17',
    type: 'new',
    emoji: '🌍',
    title: 'Play Together & adventures',
    items: [
      '🌍 Kid-safe multiplayer in rooms of up to 30 players, with 1-tap join',
      '🛡️ Clans, and co-op rescues to free friends from cages',
      '🧣 Cute 3D neck scarves',
      '🗺️ A bigger world with streets, the park, town, woods and Cat Town',
      '🌙 Day and night, weather, hide and seek, and calm mode',
    ],
  },
];

const SEEN_KEY = 'purrvale_whats_new_seen';
const TYPES = { new: 'New', fix: 'Bug Fix', soon: 'Coming Soon' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function pretty(date) {
  const [y, m, d] = String(date).split('-').map(Number);
  if (!y || !m || !d) return '';
  try { return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }); } catch (e) { return ''; }
}
const latestId = () => (PURRVALE_WHATS_NEW[0] && PURRVALE_WHATS_NEW[0].id) || '';
function readSeen() { try { return localStorage.getItem(SEEN_KEY) || ''; } catch (e) { return ''; } }
function writeSeen(id) { try { localStorage.setItem(SEEN_KEY, id); } catch (e) { /* private mode */ } }
export function hasUnseen() { const id = latestId(); return !!id && readSeen() !== id; }

const $ = (id) => document.getElementById(id);
const shown = (id) => { const el = $(id); return !!el && !el.classList.contains('hidden') && getComputedStyle(el).display !== 'none'; };

let modal = null, returnTo = null, lastFocus = null, autoTried = false;

function refreshDots() {
  const on = hasUnseen();
  document.querySelectorAll('[data-wn-dot]').forEach((d) => { d.hidden = !on; });
  document.querySelectorAll('[data-wn-open]').forEach((b) => b.classList.toggle('wnUnread', on));
}

function makeButton(id, extraClass) {
  const b = document.createElement('button');
  b.type = 'button';
  b.id = id;
  b.className = 'picBtn wnBtn ' + extraClass;
  b.setAttribute('aria-label', "What's New");
  b.dataset.wnOpen = '1';
  b.dataset.narrate = "What's New";
  b.innerHTML = '<span class="pbIco" aria-hidden="true">✨</span><span class="pbLbl">What\'s New</span><span class="wnDot" data-wn-dot hidden aria-hidden="true"></span>';
  return b;
}

function cardHtml(e) {
  const type = TYPES[e.type] ? e.type : 'new';
  const items = (e.items || []).map((t) => '<li>' + esc(t) + '</li>').join('');
  return '<article class="wnCard" data-wn-id="' + esc(e.id) + '">' +
    '<div class="wnEmoji" aria-hidden="true">' + esc(e.emoji || '✨') + '</div>' +
    '<div class="wnBody">' +
      '<p class="wnMeta"><span class="wnTag wnTag-' + type + '">' + esc(TYPES[type]) + '</span><span class="wnDate">' + esc(pretty(e.date)) + '</span></p>' +
      '<h3>' + esc(e.title) + '</h3>' +
      '<ul>' + items + '</ul>' +
    '</div></article>';
}

function buildModal() {
  if (modal) return modal;
  modal = document.createElement('div');
  modal.id = 'whatsNew';
  modal.className = 'screen hidden';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'wnTitle');
  modal.innerHTML =
    '<div class="card cozyCard wnPanel">' +
      '<div class="wnHead"><h2 id="wnTitle"><span aria-hidden="true">✨</span> What\'s New <span aria-hidden="true">🐾</span></h2>' +
      '<p class="wnLead">See what\'s new in Purrvale! Newest first.</p></div>' +
      '<div class="wnList" id="wnList" tabindex="0">' + (PURRVALE_WHATS_NEW.map(cardHtml).join('') || '<p>Nothing new just yet. Check back soon!</p>') + '</div>' +
      '<div class="wnFoot"><button type="button" id="wnClose" class="wnAwesome" aria-label="Awesome, close">Awesome! 🐾</button></div>' +
    '</div>';
  document.body.appendChild(modal);
  modal.addEventListener('pointerdown', (e) => { if (e.target === modal) closeWhatsNew(); });
  modal.addEventListener('click', (e) => { if (e.target === modal) closeWhatsNew(); });
  $('wnClose').addEventListener('click', () => closeWhatsNew());
  return modal;
}

export function isWhatsNewOpen() { return !!modal && !modal.classList.contains('hidden'); }

export function openWhatsNew(from) {
  buildModal();
  if (isWhatsNewOpen()) return;
  lastFocus = document.activeElement;
  returnTo = null;
  if (from === 'pause' || shown('pauseMenu')) {
    // opened from the Pause menu: keep the game paused and go back to Pause when closed
    $('pauseMenu').classList.add('hidden');
    returnTo = 'pause';
  }
  modal.classList.remove('hidden');
  const list = $('wnList'); if (list) list.scrollTop = 0;
  try { $('wnClose').focus({ preventScroll: true }); } catch (e) {}
}

export function closeWhatsNew() {
  if (!isWhatsNewOpen()) return;
  modal.classList.add('hidden');
  if (latestId()) writeSeen(latestId());
  refreshDots();
  if (returnTo === 'pause' && shown('hud')) $('pauseMenu').classList.remove('hidden');
  returnTo = null;
  try { if (lastFocus && lastFocus.focus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true }); } catch (e) {}
}

// Auto-show once per new entry, only on the title screen, after the studio splash is gone,
// and never on top of the "turn your phone sideways" reminder.
function rotateBlocking() { const ov = $('rotateOverlay'); return !!ov && !ov.classList.contains('hidden'); }
function maybeAutoShow() {
  if (autoTried) return;
  if (!shown('title') || shown('splash') || shown('loading')) return;
  if (rotateBlocking()) return;
  const wel = $('pvAcctModal');
  if (wel && !wel.classList.contains('hidden')) return; // account welcome is open: try again later
  autoTried = true;
  if (hasUnseen()) openWhatsNew('auto');
}

function init() {
  buildModal();
  const titleBtns = document.querySelector('#pvTopRight') || document.querySelector('#title .titleBtns');
  if (titleBtns && !$('btnTitleWhatsNew')) {
    const b = makeButton('btnTitleWhatsNew', 'wnTitleBtn');
    b.addEventListener('click', () => openWhatsNew('title'));
    titleBtns.appendChild(b);
  }
  const grid = document.querySelector('#pauseMenu .menuGrid');
  if (grid && !$('pmWhatsNew')) {
    const b = makeButton('pmWhatsNew', 'wnPauseBtn');
    b.addEventListener('click', () => openWhatsNew('pause'));
    grid.appendChild(b);
  }
  refreshDots();

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isWhatsNewOpen()) { e.preventDefault(); e.stopPropagation(); closeWhatsNew(); }
  }, true);
  // while the list is open, movement / action keys must not reach the game
  window.addEventListener('keydown', (e) => { if (isWhatsNewOpen() && e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation(); }, true);
  window.addEventListener('keyup', (e) => { if (isWhatsNewOpen()) e.stopPropagation(); }, true);

  const watch = ['title', 'splash', 'loading', 'rotateOverlay'].map($).filter(Boolean);
  const mo = new MutationObserver(() => maybeAutoShow());
  watch.forEach((el) => mo.observe(el, { attributes: true, attributeFilter: ['class', 'style'] }));
  window.addEventListener('resize', () => setTimeout(maybeAutoShow, 200));
  window.addEventListener('orientationchange', () => setTimeout(maybeAutoShow, 300));
  const tick = setInterval(() => { maybeAutoShow(); if (autoTried) clearInterval(tick); }, 400);
  maybeAutoShow();

  window.__whatsNew = { open: openWhatsNew, close: closeWhatsNew, isOpen: isWhatsNewOpen, hasUnseen, entries: PURRVALE_WHATS_NEW, seenKey: SEEN_KEY };
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
