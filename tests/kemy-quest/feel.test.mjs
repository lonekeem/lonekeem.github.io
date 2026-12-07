// Headless "game feel" tests for Kemy's Bubble Quest: jump buffer, coyote time, variable jump, fixed timestep,
// corner correction, bubble float / bounce / trap, soft checkpoints, quick respawn. Run: node tests/kemy-quest/feel.test.mjs
import { parseLevel, newWorld, step, advance, STEP_MS, C, T, snapshot, restore } from '../../js/games/kemy-quest/sim.js';
let fail = 0; const ok = (name, cond, info = '') => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${info ? ' (' + info + ')' : ''}`); if (!cond) fail++; };
const NO = { left: false, right: false, up: false, down: false, jump: false, run: false, bub: false };
const inp = (o = {}) => ({ ...NO, ...o });
// level helper: rows of 15, '#' ground from row 12
const mk = (w, edit, start = [2, 11]) => { const rows = Array.from({ length: 15 }, (_, y) => (y >= 12 ? '#' : '.').repeat(w).split('')); edit && edit(rows); return parseLevel({ id: '1-1', start, ents: [], tiles: rows.map((r) => r.join('')) }); };
const run = (w, L, n, f) => { for (let i = 0; i < n; i++) step(w, L, f(i, w)); return w; };

// 1. variable jump height
{ const L = mk(40); const peak = (hold) => { const w = newWorld(L); let min = 1e9; for (let f = 0; f < 90; f++) { step(w, L, inp({ jump: f < (hold ? 40 : 3) })); min = Math.min(min, w.p.y); } return w.p.y - min; };
  const hi = peak(true), lo = peak(false); ok('variable jump: holding jumps higher than a tap', hi > lo * 1.6 && lo > 8, `hold ${hi.toFixed(0)}px, tap ${lo.toFixed(0)}px`); }
// 2. faster falling than rising
{ const L = mk(40, null, [2, 5]); const w = newWorld(L); let up = 0, down = 0, top = 1e9, y0 = w.p.y;
  run(w, L, 3, () => inp()); // settle? start high above ground: first fall to ground
  const w2 = newWorld(mk(40)); let t = 0, apex = false, ay = 0; let tUp = 0, tDown = 0; const y1 = w2.p.y;
  for (let f = 0; f < 120; f++) { step(w2, mk(40), inp({ jump: f < 40 })); }
  const L2 = mk(40); const w3 = newWorld(L2); let vmin = 0, fup = 0, fdn = 0, phase = 0; step(w3, L2, inp());
  for (let f = 0; f < 120; f++) { step(w3, L2, inp({ jump: f < 40 })); if (w3.p.vy < 0) fup++; else if (!w3.p.ground && w3.p.vy > 0) fdn++; }
  ok('falls faster than it rises (rise frames > fall frames)', fup > fdn && fdn > 5, `up ${fup} f, down ${fdn} f`); }
// 3. acceleration + momentum + turn
{ const L = mk(60); const w = newWorld(L); const v = []; run(w, L, 40, (i) => { v.push(w.p.vx); return inp({ right: true }); });
  const reach = v.findIndex((x) => x >= C.walk - 0.01); ok('accelerates smoothly to walk speed', v[1] > 0 && v[1] < C.walk * 0.3 && reach > 8 && reach < 30, `1st frame ${v[1].toFixed(2)}, max after ${reach} f`);
  const vr = w.p.vx; const after = []; run(w, L, 12, () => { after.push(w.p.vx); return inp(); });
  ok('momentum: keeps sliding briefly after release, then stops', after[0] > vr * 0.7 && after[11] < after[0], `${after[0].toFixed(2)} -> ${after[11].toFixed(2)}`);
  run(w, L, 30, () => inp({ right: true })); let n = 0; while (w.p.vx > 0 && n < 60) { step(w, L, inp({ left: true })); n++; } ok('turning around is quicker than stopping', n <= 12, `${n} f to reverse`); }
// 4. coyote time ~100 ms
{ const L = mk(60, (r) => { for (let y = 12; y < 15; y++) for (let x = 12; x < 60; x++) r[y][x] = '.'; });
  const tryJump = (k) => { const w = newWorld(L); let g = 0; while (w.p.ground !== false || g === 0) { step(w, L, inp({ right: true })); g++; if (g > 300) return null; if (!w.p.ground && g > 5) break; }
    for (let i = 1; i < k; i++) step(w, L, inp({ right: true })); const yv = w.p.vy; step(w, L, inp({ right: true, jump: true })); return w.p.vy < -2; };
  let best = 0; for (let k = 1; k <= 14; k++) if (tryJump(k)) best = k;
  ok('coyote time: can still jump just after leaving a ledge, about 100 ms', best >= 5 && best <= 7 && C.coyote === 7, `${best} frames = ${(best * STEP_MS).toFixed(0)} ms`); ok('...but not much later', !tryJump(14)); }
// 5. jump buffer ~120 ms: a single tap j frames before touching down still makes the jump on landing
{ const L = mk(40, null, [2, 7]); const ref = newWorld(L); let land = 0; for (let f = 1; f < 200; f++) { step(ref, L, inp()); if (ref.p.ground) { land = f; break; } }
  const tryBuf = (j) => { const w = newWorld(L); let jumped = false; for (let f = 1; f <= land + 4; f++) { step(w, L, inp({ jump: f === land - j })); if (f >= land && w.events.includes('jump')) jumped = true; } return jumped; };
  let best = -1; for (let j = 0; j <= 14; j++) if (tryBuf(j)) best = j;
  ok('jump buffer: a tap just before landing still jumps (about 120 ms)', best >= 6 && best <= 8 && C.buffer === 9, `${best} frames = ${(best * STEP_MS).toFixed(0)} ms`); ok('...but not a tap far too early', !tryBuf(14)); }
// 6. air control
{ const L = mk(60); const w = newWorld(L); run(w, L, 3, () => inp({ jump: true })); const v0 = w.p.vx; run(w, L, 10, () => inp({ jump: true, right: true })); ok('air control: can steer while jumping', w.p.vx > v0 + 0.4, `vx ${v0.toFixed(2)} -> ${w.p.vx.toFixed(2)}`); }
// 7. hitbox smaller than the 16x16 sprite cell
{ const w = newWorld(mk(20)); ok('forgiving hitbox: smaller than the sprite tile', w.p.w <= 12 && w.p.h <= 14, `${w.p.w}x${w.p.h} vs ${T}x${T}`); }
// 8. corner correction: jump up into the edge of a ceiling block
{ const mkC = () => mk(40, (r) => { r[8][10] = '#'; r[8][11] = '#'; r[9][10] = '#'; r[9][11] = '#'; }, [8, 11]);
  const L = mkC(); const w = newWorld(L); run(w, L, 3, () => inp()); // stand with right edge 3px under the block at x=160
  w.p.x = 160 - 12 + 3; const x0 = w.p.x; let minY = 1e9, ceil = false; for (let f = 0; f < 50; f++) { step(w, L, inp({ jump: true })); minY = Math.min(minY, w.p.y); }
  const wc = newWorld(L, { classic: true }); wc.p.x = x0; run(wc, L, 3, () => inp()); wc.p.x = x0; let minC = 1e9; for (let f = 0; f < 50; f++) { step(wc, L, inp({ jump: true })); minC = Math.min(minC, wc.p.y); }
  ok('corner correction: slides round a ceiling corner instead of bonking', minY < minC - 6 && w.p.x < x0 - 0.5, `rose ${(12 * T - 14 - minY).toFixed(0)}px vs ${(12 * T - 14 - minC).toFixed(0)}px without`); }
// 9. bubble float
{ const L = mk(80, null, [2, 2]); const fall = (press) => { const w = newWorld(L); let f = 0; while (w.p.vy < 1.2 && f < 100) { step(w, L, inp()); f++; } // in the air, falling
    step(w, L, inp({ jump: false })); const y0 = w.p.y; let ev = 0; for (let i = 0; i < 40; i++) { step(w, L, inp({ jump: press && i >= 0 })); if (w.events.includes('float')) ev++; } return { dy: w.p.y - y0, ev, w }; };
  const a = fall(true), b = fall(false); ok('bubble float: pressing jump in the air glides down slowly', a.ev === 1 && a.dy < b.dy * 0.55, `fell ${a.dy.toFixed(0)}px floating vs ${b.dy.toFixed(0)}px`);
  const w = newWorld(mk(80, null, [2, 1])); run(w, mk(80, null, [2, 1]), 20, () => inp()); // holding jump the whole way does NOT float (keeps the normal feel)
  const L3 = mk(80, null, [2, 9]); const w3 = newWorld(L3); run(w3, L3, 6, () => inp()); step(w3, L3, inp({ jump: true })); let seen = false; for (let i = 0; i < 80; i++) { step(w3, L3, inp({ jump: true })); if (w3.events.includes('float')) seen = true; }
  ok('holding jump from take-off does not float (normal jump feel stays)', !seen);
  { const Lh = mk(80, null, [2, 4]); const wh = newWorld(Lh); wh.p.y = 4 * T; wh.p.vy = 2; let fl = false; step(wh, Lh, inp()); for (let i = 0; i < 3; i++) step(wh, Lh, inp({ jump: i < 2 })); for (let i = 0; i < 30; i++) { step(wh, Lh, inp()); if (wh.p.floating) fl = true; }
    ok('a quick tap in the air (buffered jump) does not float', !fl);
    const wn = newWorld(Lh); wn.p.y = 9 * T; wn.p.vy = 3; let fn = false; for (let i = 0; i < 6; i++) { step(wn, Lh, inp({ jump: true })); if (wn.p.floating) fn = true; } ok('pressing right above the floor stays a normal buffered jump (no float)', !fn); }
  const w4 = newWorld(mk(80, null, [2, 1])); const L4 = mk(80, null, [2, 1]); w4.p.y = -300; w4.p.vy = 2; let ends = 0, frames = 0; for (let i = 0; i < 200; i++) { step(w4, L4, inp({ jump: i > 0 })); if (w4.p.floating) frames++; if (w4.events.includes('floatpop')) ends++; if (w4.p.ground) break; }
  ok('float is limited (pops after about 1.25 s) so it stays fair', frames > 40 && frames <= C.floatMax && ends === 1, `${frames} f floating, ${ends} pop`); }
// 10. bubble bounce + trap + pop
{ const L = mk(80, null, [2, 5]); const w = newWorld(L); run(w, L, 8, () => inp()); const before = w.p.vy; let bounced = 0; for (let i = 0; i < 40; i++) { step(w, L, inp({ bub: i === 0, jump: false })); if (w.events.includes('bbounce')) bounced++; }
  ok('bubble bounce: blow a bubble while falling and bounce off it', bounced >= 1, `${bounced} bounce(s)`); }
{ const L = parseLevel({ id: '1-1', start: [2, 11], ents: [{ t: 'snail', x: 8, y: 11 }], tiles: mk(40).rows }); const w = newWorld(L); w.p.face = 1; run(w, L, 2, () => inp()); step(w, L, inp({ bub: true })); let trapped = false, popped = false; for (let i = 0; i < 200; i++) { step(w, L, inp()); if (w.events.includes('trap')) trapped = true; if (w.events.includes('pop')) popped = true; }
  ok('bubbles trap enemies, and trapped enemies pop', trapped && popped); }
// 11. soft checkpoints + quick respawn
{ const L = mk(160); const w = newWorld(L); const sx = w.p.spawn[0]; let cps = 0; for (let f = 0; f < 700; f++) { step(w, L, inp({ right: f % 100 < 85 })); if (w.events.includes('softcheck')) cps++; }
  ok('soft checkpoints appear on safe ground as you go', cps >= 2 && w.p.spawn[0] > sx + 500, `${cps} auto-checkpoints, spawn x ${sx} -> ${w.p.spawn[0] | 0}`);
  const w2 = newWorld(mk(40, (r) => { for (let x = 12; x < 40; x++) for (let y = 12; y < 15; y++) r[y][x] = '.'; })); const L2 = mk(40, (r) => { for (let x = 12; x < 40; x++) for (let y = 12; y < 15; y++) r[y][x] = '.'; });
  let respawns = 0; for (let f = 0; f < 900 && !w2.over; f++) { step(w2, L2, inp({ right: true })); if (w2.events.includes('respawn')) respawns++; }
  ok('quick respawn: falling in a pit never ends the run, Kemy comes straight back', !w2.over && respawns >= 3 && w2.p.hearts > 0, `${respawns} respawns, hearts ${w2.p.hearts}`);
  const wc = newWorld(L2, { classic: true }); for (let f = 0; f < 900 && !wc.over; f++) step(wc, L2, inp({ right: true })); ok('(classic mode still ends the run: game over)', wc.over === 'dead'); }
// 12. gentler early worlds + resume snapshot
{ const w1 = newWorld(mk(20)); const L8 = mk(20); L8.id = '8-1'; const w8 = newWorld(L8); ok('early worlds have more hearts', w1.p.hearts === 5 && w8.p.hearts === 3, `1-x ${w1.p.hearts}, 8-x ${w8.p.hearts}`);
  const w = newWorld(mk(160)); run(w, mk(160), 500, (i) => inp({ right: true })); const s = JSON.parse(JSON.stringify(snapshot(w))); const w2 = newWorld(mk(160)); restore(w2, s);
  ok('progress snapshot round-trips (checkpoint, hearts, stars, clock)', w2.frame === w.frame && w2.p.spawn[0] === w.p.spawn[0] && w2.p.hearts === w.p.hearts); }
// 13. fixed timestep: same inputs give identical results, and frame rate does not change how many steps run
{ const L = mk(200); const play = () => { const w = newWorld(L); for (let f = 0; f < 600; f++) step(w, L, inp({ right: f % 90 < 70, jump: f % 45 < 20, run: f % 200 > 100 })); return JSON.stringify([w.p.x, w.p.y, w.p.vx, w.p.vy, w.stars, w.frame]); };
  ok('deterministic: identical input gives identical state', play() === play());
  const stepsFor = (hz, secs = 10) => { let acc = 0, n = 0; const dt = 1000 / hz; for (let i = 0; i < hz * secs; i++) { const r = advance(acc, dt); acc = r.acc; n += r.n; } return n; };
  const counts = [30, 60, 90, 120, 144].map((hz) => stepsFor(hz)); ok('fixed timestep: 30/60/90/120/144 Hz screens all run ~600 steps in 10 s', counts.every((n) => Math.abs(n - 600) <= 2), counts.join('/'));
  const r = advance(0, 5000); ok('a long stall (tab in background) is capped, no spiral of death', r.n <= 5, `${r.n} steps`); }
console.log(fail ? `${fail} FAILED` : 'all feel tests passed'); process.exit(fail ? 1 : 0);
