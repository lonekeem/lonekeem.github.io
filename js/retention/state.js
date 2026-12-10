// Kemy Rewards: daily gift streak, daily challenges, unlock progress and invite bookkeeping.
// Pure data + localStorage (per player, this device). No Firebase here, so games can import it cheaply.
// Real currency goes through the server-capped wallets (js/pals/economy.js, js/pals/armory.js) from hub.js only.
// All names and items are original Kemy content. Written by Lone Keem.
const KEY = (uid) => 'kemy-rt:' + (uid || 'guest');
export const UID_KEY = 'kemy-rt-uid';
export const lastUid = () => { try { return localStorage.getItem(UID_KEY) || ''; } catch { return ''; } };
const pad = (n) => String(n).padStart(2, '0');
export const dayStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const yesterdayStr = (d = new Date()) => { const y = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, 12); return dayStr(y); };

// Daily gift (diamonds) by streak day; day 7 and beyond keeps the top gift.
export const GIFTS = [5, 10, 15, 20, 25, 30, 50];
export const giftFor = (streakDay) => GIFTS[Math.max(1, Math.min(GIFTS.length, streakDay | 0)) - 1];
export const CH_COINS = 15, CH_FALLBACK_DIA = 10, CH_BONUS_DIA = 25, INVITE_DIA = 50, WELCOME_DIA = 20;

// ev: the event a game reports. mode 'max' = best single value today, 'sum' = add up.
export const CHALLENGES = [
  { id: 'rush500', ev: 'rush-dist', mode: 'max', goal: 500, icon: '🚙', text: 'Drive 500 m in one Hill Rush run', href: '#/games/rush', unit: 'm' },
  { id: 'rush1200', ev: 'rush-dist', mode: 'max', goal: 1200, icon: '🏔️', text: 'Drive 1,200 m in one Hill Rush run', href: '#/games/rush', unit: 'm' },
  { id: 'flips3', ev: 'rush-flips', mode: 'max', goal: 3, icon: '🤸', text: 'Do 3 flips in one Hill Rush run', href: '#/games/rush' },
  { id: 'trivia5', ev: 'trivia-streak', mode: 'max', goal: 5, icon: '🔥', text: 'Get 5 trivia answers right in a row', href: '#/games/trivia' },
  { id: 'trivia3', ev: 'trivia-streak', mode: 'max', goal: 3, icon: '❓', text: 'Get 3 trivia answers right in a row', href: '#/games/trivia' },
  { id: 'quest2', ev: 'quest-level', mode: 'sum', goal: 2, icon: '🫧', text: 'Clear 2 Bubble Quest levels', href: 'kemy-quest.html' },
  { id: 'quest1', ev: 'quest-level', mode: 'sum', goal: 1, icon: '🫧', text: 'Clear a Bubble Quest level', href: 'kemy-quest.html' },
  { id: 'win1', ev: 'win', mode: 'sum', goal: 1, icon: '🏆', text: 'Win any game', href: '#/games' },
  { id: 'play3', ev: 'game', mode: 'sum', goal: 3, icon: '🎮', text: 'Finish 3 games', href: '#/games' },
  { id: 'care3', ev: 'care', mode: 'sum', goal: 3, icon: '🐾', text: 'Care for your Pal 3 times', href: '#/pals' },
  { id: 'park1', ev: 'park', mode: 'sum', goal: 1, icon: '🌳', text: 'Visit the Kemy world (Pal Park)', href: '#/park' }
];
const CH = Object.fromEntries(CHALLENGES.map((c) => [c.id, c]));
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
// Three challenges a day, same for everyone on that date, never two from the same game.
export function todays(day = dayStr()) {
  const out = [], used = new Set(); let h = hash('kemy' + day);
  for (let i = 0; out.length < 3 && i < 60; i++) { h = Math.imul(h ^ (h >>> 13), 1103515245) + 12345 >>> 0; const c = CHALLENGES[h % CHALLENGES.length]; const g = c.ev.split('-')[0].replace(/^(win|game)$/, 'any'); if (used.has(g)) continue; used.add(g); out.push(c); }
  return out;
}

// Unlockables: earned by playing (best streak, challenges done, friends invited). Kept forever once reached.
// kind car = Hill Rush paint, outfit = Pal Shop item (still costs Star Coins), decor = house piece (free once unlocked).
export const UNLOCKS = [
  { id: 'paint_sunset', kind: 'car', name: 'Sunset Orange paint', icon: '🎨', need: { streak: 2 } },
  { id: 'paint_mint', kind: 'car', name: 'Mint Swirl paint', icon: '🎨', need: { ch: 3 } },
  { id: 'paint_galaxy', kind: 'car', name: 'Galaxy Purple paint', icon: '🎨', need: { ch: 10 } },
  { id: 'paint_gold', kind: 'car', name: 'Golden Glow paint', icon: '🎨', need: { streak: 7 } },
  { id: 'paint_bubble', kind: 'car', name: 'Bubblegum paint', icon: '🎨', need: { inv: 1 } },
  { id: 'rt_streakcap', kind: 'outfit', name: 'Streak Star Cap', icon: '🧢', need: { streak: 3 } },
  { id: 'rt_champscarf', kind: 'outfit', name: 'Challenge Champ Scarf', icon: '🧣', need: { ch: 6 } },
  { id: 'rt_buddycape', kind: 'outfit', name: 'Buddy Cape', icon: '🦸', need: { inv: 1 } },
  { id: 'deco_rt', kind: 'decor', name: 'Challenge Trophy (house)', icon: '🏆', need: { ch: 5 } },
  { id: 'deco_rk', kind: 'decor', name: 'Streak Star Lamp (house)', icon: '🌟', need: { streak: 5 } },
  { id: 'deco_rb', kind: 'decor', name: 'Buddy Beanbag (house)', icon: '🫘', need: { inv: 1 } }
];
export const UNLOCK = Object.fromEntries(UNLOCKS.map((u) => [u.id, u]));
export function needText(need) {
  if (!need) return '';
  if (need.streak) return `Reach a ${need.streak}-day gift streak`;
  if (need.ch) return `Finish ${need.ch} daily challenges`;
  if (need.inv) return `Invite ${need.inv} friend${need.inv > 1 ? 's' : ''} with your code`;
  return '';
}
export function progressOf(d, need) {
  if (!need) return [1, 1];
  if (need.streak) return [Math.min(d.best, need.streak), need.streak];
  if (need.ch) return [Math.min(d.chTotal, need.ch), need.ch];
  if (need.inv) return [Math.min(d.invites, need.inv), need.inv];
  return [0, 1];
}
export const met = (d, need) => { const [a, b] = progressOf(d, need); return a >= b; };

// ---------------------------------------------------------------- storage
const fresh = () => ({ v: 1, streak: 0, best: 0, last: '', gifts: 0, chTotal: 0, ch: { day: '', prog: {}, claimed: [], bonus: false }, invites: 0, paid: [], redeemed: '', pend: 0, tour: 0 });
export function load(uid = lastUid()) {
  let d = null; try { d = JSON.parse(localStorage.getItem(KEY(uid)) || 'null'); } catch { d = null; }
  d = { ...fresh(), ...(d && typeof d === 'object' ? d : {}) };
  if (!d.ch || typeof d.ch !== 'object') d.ch = fresh().ch;
  if (d.ch.day !== dayStr()) d.ch = { day: dayStr(), prog: {}, claimed: [], bonus: false };
  if (!Array.isArray(d.paid)) d.paid = [];
  return d;
}
export function save(uid, d) { try { localStorage.setItem(KEY(uid || lastUid()), JSON.stringify(d)); } catch { /* private mode */ } }
export const giftReady = (d) => d.last !== dayStr();
// streak after claiming today (yesterday claimed = +1, else back to 1)
export const nextStreak = (d) => (d.last === yesterdayStr() ? d.streak + 1 : d.last === dayStr() ? d.streak : 1);
// shown streak: a missed day means the streak is over until the next claim
export const liveStreak = (d) => (d.last === dayStr() || d.last === yesterdayStr() ? d.streak : 0);
// Record a game event. Returns the challenges this event just finished (for a little toast).
export function bump(d, ev, v = 1) {
  v = Number(v) || 0; if (v <= 0) return [];
  const done = [];
  for (const c of todays(d.ch.day)) {
    if (c.ev !== ev) continue; const was = d.ch.prog[c.id] || 0;
    const now = c.mode === 'max' ? Math.max(was, v) : was + v; d.ch.prog[c.id] = Math.min(now, c.goal * 10);
    if (was < c.goal && now >= c.goal) done.push(c);
  }
  return done;
}
export const chDone = (d, c) => (d.ch.prog[c.id] || 0) >= c.goal;
export const chOf = (id) => CH[id];
// Is a Hill Rush paint / outfit / decor unlocked? (uid optional: defaults to the last signed-in player)
export function unlocked(id, uid) { const u = UNLOCK[id]; if (!u) return true; return met(load(uid), u.need); }
