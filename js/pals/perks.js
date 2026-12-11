// Pal perks + tricks. Pure data + localStorage (no Firebase), so the wallet and tests can import it cheaply.
// Pal XP/level already live on the Pal (core.js: 100 XP a level, rules-checked). Caring and playing earn XP;
// levels unlock tricks your Pal can do on its Care stage, and every 5 levels adds +5% to Star Coin rewards (max +20%).
// The boost still obeys every wallet cap (per save and per day), so the economy stays balanced. Written by Lone Keem.
export const TRICKS = [
  { id: 'spin', name: 'Spin', icon: '🌀', lv: 2, ms: 900, sfx: 'trick', fx: 'star' },
  { id: 'hop', name: 'Happy Hop', icon: '🐇', lv: 4, ms: 1100, sfx: 'trick', fx: 'star' },
  { id: 'hearts', name: 'Heart Burst', icon: '💖', lv: 6, ms: 1200, sfx: 'hearts', fx: 'heart' },
  { id: 'flip', name: 'Backflip', icon: '🤸', lv: 9, ms: 1100, sfx: 'trick', fx: 'star' },
  { id: 'sparkle', name: 'Sparkle Dance', icon: '✨', lv: 12, ms: 2200, sfx: 'sparkle', fx: 'star' }
];
export const TRICK = Object.fromEntries(TRICKS.map((t) => [t.id, t]));
export const PERK_STEP = 5, PERK_PCT = 5, PERK_MAX = 20;  // +5% at Lv 5, 10, 15, 20 (max +20%)
export const TRICK_XP = 2, TRICK_XP_GAP = 30000;          // a trick gives 2 XP at most every 30 s (care stays the main way)
export const levelOf = (xp) => Math.min(50, Math.floor(Math.max(0, xp | 0) / 100) + 1); // same as core.js xpToLevel
export const boostPct = (lv) => Math.min(PERK_MAX, Math.floor(Math.max(1, lv | 0) / PERK_STEP) * PERK_PCT);
export const nextBoostLv = (lv) => (boostPct(lv) >= PERK_MAX ? 0 : (Math.floor((lv | 0) / PERK_STEP) + 1) * PERK_STEP);
export const unlockedTricks = (lv) => TRICKS.filter((t) => (lv | 0) >= t.lv);
export const nextTrick = (lv) => TRICKS.find((t) => (lv | 0) < t.lv) || null;
// coins with the boost: base + round(base * pct/100), at least +1 when there is any boost and base >= 5
export function boosted(n, pct) { n = Math.max(0, n | 0); if (!pct || !n) return n; const extra = Math.round(n * pct / 100); return n + (extra || (n >= 5 ? 1 : 0)); }
// tricks/levels newly reached going from level a to level b (for a level-up toast)
export const newlyUnlocked = (a, b) => TRICKS.filter((t) => t.lv > (a | 0) && t.lv <= (b | 0));
// the active Pal's level, remembered per player on this device (the wallet reads it without touching the database)
const KEY = (uid) => 'kemy-pal-perk:' + (uid || '');
export function rememberLevel(uid, lv) { try { if (uid) localStorage.setItem(KEY(uid), String(Math.max(1, Math.min(50, lv | 0)))); } catch { /* */ } }
export function savedLevel(uid) { try { return Math.max(1, Math.min(50, +(localStorage.getItem(KEY(uid)) || 1) || 1)); } catch { return 1; } }
export const coinBoost = (uid) => boostPct(savedLevel(uid));
// Trick pose at time u (0..1 through the trick): offsets for the 2D/3D Pal draw. Pure, so it is testable.
export function trickPose(id, u) {
  u = Math.max(0, Math.min(1, u)); const e = Math.sin(u * Math.PI);
  switch (id) {
    case 'spin': return { rot: 0, y: -8 * e, sx: Math.cos(u * Math.PI * 4), sy: 1 };              // squash around (2 turns)
    case 'hop': { const h = Math.abs(Math.sin(u * Math.PI * 3)); return { rot: 0, y: -26 * h * (1 - u * 0.3), sx: 1 + 0.08 * (1 - h), sy: 1 - 0.08 * (1 - h) }; }
    case 'flip': return { rot: -u * Math.PI * 2, y: -46 * e, sx: 1, sy: 1 };                        // one full backflip in the air
    case 'hearts': return { rot: 0, y: -6 * e, sx: 1 + 0.06 * e, sy: 1 + 0.06 * e };
    case 'sparkle': return { rot: Math.sin(u * Math.PI * 6) * 0.18, y: -10 * Math.abs(Math.sin(u * Math.PI * 4)), sx: 1, sy: 1 };
    default: return { rot: 0, y: 0, sx: 1, sy: 1 };
  }
}
