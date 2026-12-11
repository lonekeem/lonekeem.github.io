// Weekly Golden Star hunt + Stunt Strip (ramp + speed trap). Pure data + math (no three.js), shared by the world
// module (starhunt.js) and the tests. Written by Lone Keem.
import { weekStr } from '../retention/state.js';
export { weekStr };
// 28 hand-checked spots on sidewalks across Kemy Street, the Open Plains, Downtown, Clover Fields and the southern
// towns: never on asphalt, never in a house / theater / dealer / station, away from lamp posts and junction corners,
// on flat street-level ground (tools check: tests/world/starhunt.test.mjs, plus a walk-to-each-spot browser check).
export const SPOTS = [{"x":-5.3,"z":123,"r":"a0","area":"🎃 Kemy Street"},{"x":343,"z":360.3,"r":"t2","area":"🛶 Willow Lake"},{"x":325,"z":14.7,"r":"d1","area":"🌾 Clover Fields"},{"x":85.7,"z":420,"r":"pa","area":"🌾 Open Plains"},{"x":234.7,"z":187,"r":"d2","area":"🏙️ Kemy Downtown"},{"x":145,"z":14.7,"r":"d1","area":"🏙️ Kemy Downtown"},{"x":-72,"z":275.3,"r":"pb","area":"🌾 Open Plains"},{"x":85.7,"z":258,"r":"pa","area":"🌾 Open Plains"},{"x":208,"z":349.7,"r":"t2","area":"🛶 Willow Lake"},{"x":234.7,"z":79,"r":"d2","area":"🏙️ Kemy Downtown"},{"x":-8,"z":360.3,"r":"n3","area":"🌾 Open Plains"},{"x":99,"z":139.7,"r":"s2","area":"🎃 Kemy Street"},{"x":234.7,"z":-38,"r":"d2","area":"🏙️ Kemy Downtown"},{"x":307,"z":264.7,"r":"t1","area":"🌵 Sunstone Canyon"},{"x":181,"z":264.7,"r":"t1","area":"❄️ Frostberry Village"},{"x":96.3,"z":339,"r":"pa","area":"🌾 Open Plains"},{"x":-81,"z":94.7,"r":"s1","area":"🎃 Kemy Street"},{"x":9,"z":275.3,"r":"pb","area":"🌾 Open Plains"},{"x":163,"z":94.7,"r":"d4","area":"🏙️ Kemy Downtown"},{"x":271,"z":360.3,"r":"t2","area":"🛶 Willow Lake"},{"x":54,"z":94.7,"r":"s1","area":"🎃 Kemy Street"},{"x":245.3,"z":247,"r":"t3","area":"🌵 Sunstone Canyon"},{"x":262,"z":25.3,"r":"d1","area":"🌾 Clover Fields"},{"x":85.7,"z":195,"r":"pa","area":"🎬 Lone Keem Studio"},{"x":-72,"z":150.3,"r":"s2","area":"🎃 Kemy Street"},{"x":179.7,"z":-29,"r":"d3","area":"🏙️ Kemy Downtown"},{"x":45,"z":150.3,"r":"s2","area":"🎃 Kemy Street"},{"x":245.3,"z":133,"r":"d2","area":"🌾 Clover Fields"}].map((s, i) => ({ id: i, x: s.x, z: s.z, road: s.r }));
export const PER_WEEK = 10, MIN_GAP = 30, STAR_Y = 1.25, PICK_R = 1.9, CAR_PICK_R = 3.2;
export const STAR_COINS = 3, BONUS_COINS = 10, BONUS_DIA = 25;
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// this week's 10 stars: the same for every player (seeded by ISO week), spread at least MIN_GAP metres apart
const memo = new Map();
export function weekStars(wk = weekStr()) {
  if (memo.has(wk)) return memo.get(wk);
  const r = rng(hash('kemy-golden-stars-' + wk)), order = SPOTS.slice();
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const out = [];
  for (const s of order) { if (out.length >= PER_WEEK) break; if (out.every((o) => Math.hypot(o.x - s.x, o.z - s.z) >= MIN_GAP)) out.push(s); }
  for (const s of order) { if (out.length >= PER_WEEK) break; if (!out.includes(s)) out.push(s); }
  const res = out.map((s, k) => ({ ...s, k })); memo.set(wk, res); return res;
}
// progress (per player, this device): { wk, got: [spot ids], bonus }
const KEY = (uid) => 'kemy-gstars:' + (uid || 'guest');
export function loadHunt(uid, wk = weekStr()) {
  let d = null; try { d = JSON.parse(localStorage.getItem(KEY(uid)) || 'null'); } catch { d = null; }
  if (!d || d.wk !== wk || !Array.isArray(d.got)) d = { wk, got: [], bonus: false };
  const ids = new Set(weekStars(wk).map((s) => s.id)); d.got = d.got.filter((id) => ids.has(id)); return d;
}
export function saveHunt(uid, d) { try { localStorage.setItem(KEY(uid), JSON.stringify(d)); } catch { /* private mode */ } }
// collect a star: returns { ok, count, all } (all = this pickup finished the week's set and the bonus is due)
export function collect(d, id) {
  if (d.got.includes(id) || !weekStars(d.wk).some((s) => s.id === id)) return { ok: false, count: d.got.length, all: false };
  d.got.push(id); const all = d.got.length >= PER_WEEK && !d.bonus; if (all) d.bonus = true; return { ok: true, count: d.got.length, all };
}
export function nearest(d, x, z) { let best = null, bd = 1e9; for (const s of weekStars(d.wk)) { if (d.got.includes(s.id)) continue; const dd = Math.hypot(s.x - x, s.z - z); if (dd < bd) { bd = dd; best = s; } } return best ? { s: best, d: bd } : null; }

// ---------------------------------------------------------------- Stunt Strip on Clover Road (d1, z = 20), heading east
// The road runs x 122..362; junctions at x 185 and 240, so the strip uses the clear straight from x 248 to 356.
// Ramp sits in the eastbound lane (lane centre z = 22.1); the speed trap clocks both lanes at x = 268.
export const STRIP = { road: 'd1', z: 20, x0: 248, x1: 356 };
export const RAMP = { x0: 304, z: 22.1, w: 3.4, len: 5.2, h: 0.8, top: 1.0, back: 2.6 };
RAMP.lip = RAMP.x0 + RAMP.len; RAMP.x1 = RAMP.lip + RAMP.top + RAMP.back;
export const TRAP = { x: 268, z: 20, half: 4.6 };
export const LAUNCH_MIN = 8; // m/s (about 29 km/h) to take off from the lip
export const G_AIR = 15;     // a little floatier-than-real gravity feels better
// ramp surface height at (x, z) above the road (0 off the ramp). Same for the player's car and the traffic cars.
export function rampLift(x, z) {
  if (x < RAMP.x0 || x > RAMP.x1 || Math.abs(z - RAMP.z) > RAMP.w / 2) return 0; const u = x - RAMP.x0;
  if (u <= RAMP.len) return RAMP.h * u / RAMP.len; if (u <= RAMP.len + RAMP.top) return RAMP.h; return RAMP.h * (1 - (u - RAMP.len - RAMP.top) / RAMP.back);
}
export const rampSlope = (x, z) => { if (x < RAMP.x0 || x > RAMP.x1 || Math.abs(z - RAMP.z) > RAMP.w / 2) return 0; const u = x - RAMP.x0; return u <= RAMP.len ? RAMP.h / RAMP.len : u <= RAMP.len + RAMP.top ? 0 : -RAMP.h / RAMP.back; };
// a jump from the lip at speed v (m/s): take-off climb, total air time and distance (pure physics, used for the HUD + tests)
export const launchVy = (v) => Math.min(6, Math.max(3.2, v * Math.sin(Math.atan(RAMP.h / RAMP.len)) * 1.9));
export function jumpOf(v) { const vy = launchVy(v); const t = (vy + Math.sqrt(vy * vy + 2 * G_AIR * RAMP.h)) / G_AIR; return { vy, t, dist: v * t }; }
// crossing the speed-trap line between two frames (either direction)
export const crossesTrap = (x0, z0, x1, z1) => (x0 - TRAP.x) * (x1 - TRAP.x) <= 0 && x0 !== x1 && Math.abs((z0 + z1) / 2 - TRAP.z) < TRAP.half;
// personal bests (this device): top speed (km/h), longest jump (m), most air (s)
const BK = (uid) => 'kemy-stunt-pb:' + (uid || 'guest');
export function loadPB(uid) { try { const d = JSON.parse(localStorage.getItem(BK(uid)) || 'null'); if (d && typeof d === 'object') return { speed: +d.speed || 0, jump: +d.jump || 0, air: +d.air || 0 }; } catch { /* */ } return { speed: 0, jump: 0, air: 0 }; }
export function offerPB(uid, k, v) { const d = loadPB(uid); if (!(v > d[k])) return false; d[k] = Math.round(v * 10) / 10; try { localStorage.setItem(BK(uid), JSON.stringify(d)); } catch { /* */ } return true; }
