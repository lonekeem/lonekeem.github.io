// Hill Rush Time Trial: personal best + ghost replay. Pure logic + localStorage (per player, per stage, this device).
// A run is sampled every DT seconds as [x, y, angle] (about 8 KB for a sprint), and the ghost is interpolated
// between samples, so it glides smoothly at any frame rate. Written by Lone Keem.
export const DT = 0.12, MAX_SAMPLES = 1400, VER = 1;
const KEY = (uid, stage) => `kemy-rush-ghost:${uid || 'guest'}:${stage}`;
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
// the same hills every time for a stage, so your ghost drives the exact same course
export const trialSeed = (stageId) => hash('kemy-trial-' + stageId) % 1000000000;
const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
export function createRecorder(dt = DT) {
  const s = []; let next = 0;
  return { push(t, x, y, a) { if (t + 1e-9 < next || s.length >= MAX_SAMPLES) return false; s.push([r2(x), r2(y), r3(a)]); next = s.length * dt; return true; },
    data(time) { return { v: VER, dt, t: Math.round(time * 1000) / 1000, s: s.slice() }; }, get n() { return s.length; } };
}
const wrap = (d) => { while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
// ghost pose at run time t (seconds): linear x/y, shortest-way angle; clamps at the ends
export function poseAt(g, t) {
  if (!g || !g.s || !g.s.length) return null; const s = g.s, dt = g.dt || DT; const f = Math.max(0, t) / dt; const i = Math.floor(f);
  if (i >= s.length - 1) { const l = s[s.length - 1]; return { x: l[0], y: l[1], a: l[2], done: true }; }
  const a = s[i], b = s[i + 1], u = f - i; return { x: a[0] + (b[0] - a[0]) * u, y: a[1] + (b[1] - a[1]) * u, a: a[2] + wrap(b[2] - a[2]) * u, done: false };
}
// when did the ghost first reach distance x? (for the live ahead/behind number). Uses the furthest-so-far x, so a
// respawn that steps back a few metres never confuses it. Returns null past the ghost's last sample.
export function timeAtX(g, x) {
  if (!g || !g.s || g.s.length < 2) return null; const s = g.s, dt = g.dt || DT; let best = s[0][0];
  if (x <= best) return 0;
  for (let i = 1; i < s.length; i++) { const nx = Math.max(best, s[i][0]); if (nx >= x) { const u = (x - best) / Math.max(1e-6, nx - best); return (i - 1 + u) * dt; } best = nx; }
  return null;
}
export function valid(g) { return !!(g && g.v === VER && Array.isArray(g.s) && g.s.length >= 2 && g.t > 0 && Number.isFinite(g.t) && g.s.every((p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite))); }
export function loadGhost(uid, stage) { try { const g = JSON.parse(localStorage.getItem(KEY(uid, stage)) || 'null'); return valid(g) ? g : null; } catch { return null; } }
export function bestTime(uid, stage) { const g = loadGhost(uid, stage); return g ? g.t : 0; }
// keep it only when it beats the saved one. Returns { pb, prev } (prev = old best or 0)
export function offerRun(uid, stage, g) {
  const old = loadGhost(uid, stage), prev = old ? old.t : 0; if (!valid(g)) return { pb: false, prev };
  if (prev && g.t >= prev) return { pb: false, prev };
  try { localStorage.setItem(KEY(uid, stage), JSON.stringify(g)); } catch { return { pb: false, prev }; }
  return { pb: true, prev };
}
export const fmtT = (t) => (t > 0 ? t.toFixed(2) + ' s' : '—');
export const fmtD = (d) => (d < 0 ? '−' : '+') + Math.abs(d).toFixed(1);
