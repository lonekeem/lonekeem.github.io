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
export const INVITE_DIA = 50, WELCOME_DIA = 20;

// Reward by tier: Star Coins (the capped "win" wallet, max 25 per write), extra Diamonds, and a Diamond fallback
// when today's Star Coin cap is already used. Hard pays the most.
export const TIERS = {
  easy: { name: 'Easy', coins: 10, dia: 0, fb: 6, color: '#2ec47a' },
  medium: { name: 'Medium', coins: 20, dia: 5, fb: 12, color: '#ffb02e' },
  hard: { name: 'Hard', coins: 25, dia: 15, fb: 25, color: '#ff5fb0' }
};
export const TIER_ORDER = ['easy', 'medium', 'hard'];
export const CH_BONUS_DIA = 30;                  // all three of today's done
export const WK_COINS = 25, WK_DIA = 100, WK_FB = 25; // weekly challenge

// ev: the event a game reports (once, at the end of a run). mode 'max' = best single value today, 'sum' = add up.
// g: the game/activity group, so a day never has two from the same one. div: shown value = value / div.
const C = (id, tier, g, ev, mode, goal, icon, name, text, href, unit, div) => ({ id, tier, g, ev, mode, goal, icon, name, text, href, unit: unit || '', div: div || 1 });
const G = '#/games', RUSH = '#/games/rush', Q = 'kemy-quest.html', W = '#/park', PALS = '#/pals';
export const CHALLENGES = [
  // ---- Hill Rush
  C('rush500', 'easy', 'rush', 'rush-dist', 'max', 500, '🚙', 'Hill Hopper', 'Drive 500 m in one Hill Rush run', RUSH, 'm'),
  C('flip1', 'easy', 'rush', 'rush-flips', 'max', 1, '🤸', 'First Flip', 'Land 1 flip in a Hill Rush run', RUSH),
  C('air15', 'easy', 'rush', 'rush-air', 'max', 15, '🪂', 'Little Air', 'Get 1.5 seconds of airtime in one jump', RUSH, 's', 10),
  C('rushruns3', 'easy', 'rush', 'rush-runs', 'sum', 3, '🔁', 'Three-Run Tune-Up', 'Do 3 Hill Rush runs', RUSH, 'runs'),
  C('rush1200', 'medium', 'rush', 'rush-dist', 'max', 1200, '🏔️', 'Mountain Mover', 'Drive 1,200 m in one Hill Rush run', RUSH, 'm'),
  C('flips3', 'medium', 'rush', 'rush-flips', 'max', 3, '🌀', 'Flip Fever', 'Land 3 flips in one Hill Rush run', RUSH),
  C('air30', 'medium', 'rush', 'rush-air', 'max', 30, '🦅', 'Sky Cruiser', 'Stay in the air for 3 seconds in one jump', RUSH, 's', 10),
  C('clean800', 'medium', 'rush', 'rush-clean', 'max', 800, '🛡️', 'Smooth Operator', 'Drive 800 m without a crash', RUSH, 'm'),
  C('rushstars30', 'medium', 'rush', 'rush-stars', 'sum', 30, '⭐', 'Star Scoop', 'Scoop up 30 stars in Hill Rush today', RUSH, 'stars'),
  C('rushrace', 'medium', 'rush', 'rush-race', 'sum', 1, '🏁', 'Podium Pal', 'Win a Hill Rush race against the bots', RUSH),
  C('rush2000', 'hard', 'rush', 'rush-dist', 'max', 2000, '🌋', 'Summit Sprinter', 'Drive 2,000 m in one Hill Rush run', RUSH, 'm'),
  C('flips6', 'hard', 'rush', 'rush-flips', 'max', 6, '🎡', 'Backflip Boss', 'Land 6 flips in one Hill Rush run', RUSH),
  C('air50', 'hard', 'rush', 'rush-air', 'max', 45, '🚀', 'Cloud Hopper', 'Fly for 4.5 seconds in one jump', RUSH, 's', 10),
  C('clean1500', 'hard', 'rush', 'rush-clean', 'max', 1500, '🧊', 'Untouchable Driver', 'Drive 1,500 m without a crash', RUSH, 'm'),
  // ---- Bubble Quest
  C('quest1', 'easy', 'quest', 'quest-level', 'sum', 1, '🫧', 'Pop Starter', 'Clear a Bubble Quest level', Q, 'levels'),
  C('bounce8', 'easy', 'quest', 'quest-bounce', 'max', 8, '🎈', 'Bouncy Pal', 'Bounce on bubbles 8 times in one level', Q, 'bounces'),
  C('quest2', 'medium', 'quest', 'quest-level', 'sum', 2, '🌊', 'Bubble Double', 'Clear 2 Bubble Quest levels', Q, 'levels'),
  C('bounce20', 'medium', 'quest', 'quest-bounce', 'max', 20, '🦘', 'Trampoline Pro', 'Bounce on bubbles 20 times in one level', Q, 'bounces'),
  C('nodmg1', 'medium', 'quest', 'quest-nodmg', 'sum', 1, '💖', 'Ouch-Free Zone', 'Clear a level without losing a heart', Q, 'levels'),
  C('big3', 'medium', 'quest', 'quest-big', 'sum', 3, '🌟', 'Big Star Hunter', 'Find 3 Big Stars in Bubble Quest', Q, 'big stars'),
  C('quest4', 'hard', 'quest', 'quest-level', 'sum', 4, '🏅', 'Bubble Marathon', 'Clear 4 Bubble Quest levels', Q, 'levels'),
  C('nodmg3', 'hard', 'quest', 'quest-nodmg', 'sum', 3, '🛁', 'Squeaky Clean', 'Clear 3 levels without losing a heart', Q, 'levels'),
  // ---- Studio Trivia
  C('triviaplay', 'easy', 'trivia', 'trivia-play', 'sum', 1, '🎤', 'Quiz Time', 'Finish a Studio Trivia game', G + '/trivia', 'games'),
  C('trivia3', 'easy', 'trivia', 'trivia-streak', 'max', 3, '❓', 'Quiz Warm-Up', 'Get 3 trivia answers right in a row', G + '/trivia'),
  C('trivia5', 'medium', 'trivia', 'trivia-streak', 'max', 5, '🔥', 'Brainy Streak', 'Get 5 trivia answers right in a row', G + '/trivia'),
  C('right6', 'medium', 'trivia', 'trivia-right', 'max', 6, '🧠', 'Six Smarts', 'Get 6 answers right in one trivia game', G + '/trivia'),
  C('fast3', 'medium', 'trivia', 'trivia-fast', 'max', 3, '⚡', 'Lightning Thinker', 'Answer 3 questions fast (speed bonus) in one game', G + '/trivia'),
  C('trivia8', 'hard', 'trivia', 'trivia-streak', 'max', 8, '👑', 'Trivia Titan', 'Get 8 trivia answers right in a row', G + '/trivia'),
  C('perfect', 'hard', 'trivia', 'trivia-perfect', 'sum', 1, '💯', 'Perfect Ten', 'Answer every question right in a trivia game', G + '/trivia'),
  C('fast6', 'hard', 'trivia', 'trivia-fast', 'max', 6, '🏎️', 'Speedy Brain', 'Answer 6 questions fast in one game', G + '/trivia'),
  // ---- Board and table games
  C('chessplay', 'easy', 'chess', 'chess-play', 'sum', 1, '♟️', 'Knight Moves', 'Play a game of Chess', G + '/chess', 'games'),
  C('chesswin', 'medium', 'chess', 'chess-win', 'sum', 1, '♛', 'Check and Mate', 'Win a game of Chess', G + '/chess', 'wins'),
  C('chesswin2', 'hard', 'chess', 'chess-win', 'sum', 2, '🏰', 'Castle Crusher', 'Win 2 games of Chess', G + '/chess', 'wins'),
  C('checkersplay', 'easy', 'checkers', 'checkers-play', 'sum', 1, '🔴', 'Jump Start', 'Play a game of Checkers', G + '/checkers', 'games'),
  C('checkerswin', 'medium', 'checkers', 'checkers-win', 'sum', 1, '👸', 'King Me!', 'Win a game of Checkers', G + '/checkers', 'wins'),
  C('checkerswin2', 'hard', 'checkers', 'checkers-win', 'sum', 2, '👑', 'Crown Collector', 'Win 2 games of Checkers', G + '/checkers', 'wins'),
  C('poolplay', 'easy', 'pool', 'pool-play', 'sum', 1, '🎱', 'Rack ’Em Up', 'Play a game of Star Pool', G + '/pool', 'games'),
  C('poolwin', 'medium', 'pool', 'pool-win', 'sum', 1, '🦈', 'Eight-Ball Hero', 'Win a game of Star Pool', G + '/pool', 'wins'),
  C('poolwin2', 'hard', 'pool', 'pool-win', 'sum', 2, '🏆', 'Pool Shark', 'Win 2 games of Star Pool', G + '/pool', 'wins'),
  C('stardropplay', 'easy', 'stardrop', 'stardrop-play', 'sum', 1, '🌠', 'Drop Zone', 'Play a game of Star Drop', G + '/stardrop', 'games'),
  C('stardropwin', 'medium', 'stardrop', 'stardrop-win', 'sum', 1, '🟡', 'Four in a Row', 'Win a game of Star Drop', G + '/stardrop', 'wins'),
  C('stardropwin2', 'hard', 'stardrop', 'stardrop-win', 'sum', 2, '☄️', 'Star Dropper', 'Win 2 games of Star Drop', G + '/stardrop', 'wins'),
  C('cardswin', 'medium', 'cards', 'starcards-win', 'sum', 1, '🃏', 'Last Star!', 'Win a game of Star Cards', G + '/starcards', 'wins'),
  C('ludowin', 'medium', 'ludo', 'ludo-win', 'sum', 1, '🎲', 'Home Run Hero', 'Win a game of Pal Ludo', G + '/ludo', 'wins'),
  C('klwin', 'medium', 'klgrid', 'klgrid-win', 'sum', 1, '✖️', 'Grid Master', 'Win a game of KL Grid', G + '/klgrid', 'wins'),
  C('palsplay', 'easy', 'palgames', 'pals-play', 'sum', 1, '🎮', 'Pal Playtime', 'Play a Pal mini-game', G, 'games'),
  // ---- Any game
  C('play3', 'easy', 'any', 'game', 'sum', 3, '🕹️', 'Game Night', 'Finish 3 games of any kind', G, 'games'),
  C('win1', 'medium', 'any', 'win', 'sum', 1, '🥇', 'Winner Winner', 'Win any game', G, 'wins'),
  C('game6', 'hard', 'any', 'game', 'sum', 6, '🎪', 'Arcade Marathon', 'Finish 6 games of any kind', G, 'games'),
  C('win3', 'hard', 'any', 'win', 'sum', 3, '🎯', 'Triple Threat', 'Win 3 games of any kind', G, 'wins'),
  // ---- Pals
  C('care3', 'easy', 'pal', 'care', 'sum', 3, '🐾', 'Pal Pamper', 'Care for your Pal 3 times', PALS, 'times'),
  C('outfit1', 'easy', 'outfit', 'outfit', 'sum', 1, '🧢', 'Fashion Show', 'Save a new outfit on your Pal', PALS + '/shop', 'outfits'),
  C('care6', 'medium', 'pal', 'care', 'sum', 6, '🛁', 'Pal Spa Day', 'Care for your Pal 6 times', PALS, 'times'),
  C('outfit3', 'medium', 'outfit', 'outfit', 'sum', 3, '👗', 'Wardrobe Change', 'Save 3 outfit changes on your Pal', PALS + '/shop', 'outfits'),
  C('care10', 'hard', 'pal', 'care', 'sum', 10, '💜', 'Best Pal Parent', 'Care for your Pal 10 times', PALS, 'times'),
  // ---- Kemy world
  C('park1', 'easy', 'world', 'park', 'sum', 1, '🌳', 'World Tourist', 'Visit the Kemy world (Pal Park)', W),
  C('house1', 'easy', 'house', 'house', 'sum', 1, '🚪', 'Knock Knock', 'Walk into a house in the world', W, 'houses'),
  C('chat3', 'easy', 'social', 'chat', 'sum', 3, '💬', 'Say Hi', 'Send 3 chat messages in the world', W, 'messages'),
  C('world5', 'medium', 'world', 'world-sec', 'sum', 300, '🧭', 'Local Explorer', 'Spend 5 minutes exploring the world', W, 's'),
  C('drive2', 'medium', 'drive', 'drive-sec', 'sum', 120, '🚗', 'Road Tripper', 'Drive a car for 2 minutes', W, 's'),
  C('house3', 'medium', 'house', 'house', 'sum', 3, '🏡', 'House Hopper', 'Visit 3 houses in the world', W, 'houses'),
  C('dance3', 'medium', 'social', 'dance', 'sum', 3, '💃', 'Dance Floor Star', 'Start 3 dances in the world', W, 'dances'),
  C('world15', 'hard', 'world', 'world-sec', 'sum', 900, '🗺️', 'World Wanderer', 'Spend 15 minutes exploring the world', W, 's'),
  C('drive10', 'hard', 'drive', 'drive-sec', 'sum', 600, '🛣️', 'Long Haul', 'Drive a car for 10 minutes', W, 's'),
  C('house5', 'hard', 'house', 'house', 'sum', 5, '🏘️', 'Door to Door', 'Visit 5 houses in the world', W, 'houses'),
  C('chat10', 'hard', 'social', 'chat', 'sum', 10, '🗣️', 'Chatterbox', 'Send 10 chat messages in the world', W, 'messages'),
  C('dance8', 'hard', 'social', 'dance', 'sum', 8, '🪩', 'Dance Machine', 'Start 8 dances in the world', W, 'dances'),
  // ---- Check-in
  C('gift1', 'easy', 'gift', 'gift', 'sum', 1, '🎁', 'Daily Opener', 'Open today’s gift', '#/rewards')
];
const CH = Object.fromEntries(CHALLENGES.map((c) => [c.id, c]));
// Weekly challenges: one per Monday-to-Sunday week, same for everyone. They add up over the whole week.
export const WEEKLY = [
  C('w-wins', 'weekly', 'wk', 'win', 'sum', 8, '🏆', 'Weekly Champion', 'Win 8 games this week', G, 'wins'),
  C('w-play', 'weekly', 'wk', 'game', 'sum', 20, '🎡', 'Game Week', 'Finish 20 games this week', G, 'games'),
  C('w-rush', 'weekly', 'wk', 'rush-dist', 'sum', 8000, '🚙', 'Hill Rush Road Trip', 'Drive 8,000 m in Hill Rush this week', RUSH, 'm'),
  C('w-quest', 'weekly', 'wk', 'quest-level', 'sum', 10, '🫧', 'Bubble Week', 'Clear 10 Bubble Quest levels this week', Q, 'levels'),
  C('w-trivia', 'weekly', 'wk', 'trivia-right', 'sum', 40, '🧠', 'Quiz Whiz Week', 'Get 40 trivia answers right this week', G + '/trivia', 'right'),
  C('w-world', 'weekly', 'wk', 'world-sec', 'sum', 2700, '🌍', 'World Wanderer Week', 'Spend 45 minutes in the Kemy world this week', W, 's'),
  C('w-pal', 'weekly', 'wk', 'care', 'sum', 25, '🐾', 'Pal Pal Week', 'Care for your Pal 25 times this week', PALS, 'times'),
  C('w-chal', 'weekly', 'wk', 'chal', 'sum', 10, '🎖️', 'Challenge Champ Week', 'Finish 10 daily challenges this week', '#/rewards', 'done'),
  C('w-gift', 'weekly', 'wk', 'gift', 'sum', 5, '🎀', 'Gift Week', 'Open your daily gift on 5 days this week', '#/rewards', 'days'),
  C('w-house', 'weekly', 'wk', 'house', 'sum', 12, '🏘️', 'House Tour Week', 'Visit 12 houses this week', W, 'houses'),
  C('w-chat', 'weekly', 'wk', 'chat', 'sum', 30, '💬', 'Chat Party Week', 'Send 30 chat messages in the world this week', W, 'messages'),
  C('w-dance', 'weekly', 'wk', 'dance', 'sum', 15, '🪩', 'Dance Party Week', 'Start 15 dances in the world this week', W, 'dances')
];
const WK = Object.fromEntries(WEEKLY.map((c) => [c.id, c]));
export const weekStr = (d = new Date()) => { // ISO week, same as the scoreboards (2026-W50)
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear(), w = Math.ceil(((t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7); return `${y}-W${String(w).padStart(2, '0')}`;
};
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export const weeklyFor = (wk = weekStr()) => WEEKLY[hash('kemy-week' + wk) % WEEKLY.length];
// One easy, one medium and one hard a day, same for everyone on that date, never two from the same game or
// activity, and never the one you had yesterday.
function pick(day, avoid) {
  const out = [], used = new Set(); let h = hash('kemy2' + day);
  for (const tier of ['hard', 'medium', 'easy']) {
    const pool = CHALLENGES.filter((c) => c.tier === tier && !avoid.has(c.id)); let got = null;
    for (let i = 0; i < 80 && !got; i++) { h = Math.imul(h ^ (h >>> 13), 1103515245) + 12345 >>> 0; const c = pool[h % pool.length]; if (!used.has(c.g)) got = c; }
    if (!got) got = pool[0]; used.add(got.g); out.push(got);
  }
  return out.reverse();
}
const memo = {};
export function todays(day = dayStr()) {
  if (memo[day]) return memo[day];
  const p = day.split('-').map(Number); const y = dayStr(new Date(p[0], p[1] - 1, p[2] - 1, 12));
  const yest = new Set(pick(y, new Set()).map((c) => c.id));
  return (memo[day] = pick(day, yest));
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
const fresh = () => ({ v: 1, streak: 0, best: 0, last: '', gifts: 0, chTotal: 0, ch: { day: '', prog: {}, claimed: [], bonus: false }, wk: { id: '', n: 0, claimed: false }, invites: 0, paid: [], redeemed: '', pend: 0, tour: 0 });
export function load(uid = lastUid()) {
  let d = null; try { d = JSON.parse(localStorage.getItem(KEY(uid)) || 'null'); } catch { d = null; }
  d = { ...fresh(), ...(d && typeof d === 'object' ? d : {}) };
  if (!d.ch || typeof d.ch !== 'object') d.ch = fresh().ch;
  if (d.ch.day !== dayStr()) d.ch = { day: dayStr(), prog: {}, claimed: [], bonus: false };
  if (!d.wk || typeof d.wk !== 'object' || d.wk.id !== weekStr()) d.wk = { id: weekStr(), n: 0, claimed: false };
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
  const w = weeklyFor(d.wk.id);
  if (w.ev === ev && d.wk.n < w.goal) { const was = d.wk.n; d.wk.n = Math.min(was + v, w.goal); if (d.wk.n >= w.goal) done.push(w); }
  return done;
}
export const wkDone = (d) => d.wk.n >= weeklyFor(d.wk.id).goal;
export const chDone = (d, c) => (d.ch.prog[c.id] || 0) >= c.goal;
export const chOf = (id) => CH[id] || WK[id];
// Is a Hill Rush paint / outfit / decor unlocked? (uid optional: defaults to the last signed-in player)
export function unlocked(id, uid) { const u = UNLOCK[id]; if (!u) return true; return met(load(uid), u.need); }
