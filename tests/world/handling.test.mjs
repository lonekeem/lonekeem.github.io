// Headless handling run: every car through launch, braking, a sharp turn at speed, hands-off straightening and reverse.
// Run: node tests/world/handling.test.mjs
import { CAR, createVehicle, EASY_TOP } from '../../js/world/cars.js';
import { DEFAULTS, PRESETS, easyOn, kidAge } from '../../js/world/drivecfg.js';
const flat = () => 0; let bad = 0; const H = 1 / 60;
const run = (V, t, inp) => { for (let i = 0; i < t / H; i++) V.update(H, inp); };
for (const id of Object.keys(CAR)) { const c = CAR[id]; const V = createVehicle(c, flat); V.place(0, 0, 0);
  run(V, 1, { thr: 1 }); const v1 = V.vf; run(V, 9, { thr: 1 }); const vTop = V.vf;
  const y0 = V.yaw; run(V, 2, { thr: 1, steer: 1 }); const slip = Math.abs(V.vl), spun = Math.abs(V.r) > 2.2 || Math.abs(V.vl) > Math.abs(V.vf) * 0.5;
  run(V, 1.5, { thr: 0.5 }); const yawRate = Math.abs(V.r), steerLeft = Math.abs(V.steer);
  const vb = V.vf; let tb = 0; while (V.vf > 0.5 && tb < 10) { V.update(H, { brk: 1 }); tb += H; }
  run(V, 2.5, { brk: 1 }); const back = V.vf;
  const ok = !spun && yawRate < 0.08 && steerLeft < 0.01 && back < -0.5 && v1 < 7 && tb < vb / 7;
  if (!ok) bad++; console.log((ok ? 'OK  ' : 'BAD ') + id.padEnd(8), `0-1s ${v1.toFixed(1)}m/s top ${vTop.toFixed(1)} turn-slide ${slip.toFixed(2)} brake ${vb.toFixed(1)}->0 in ${tb.toFixed(2)}s, reverse ${back.toFixed(1)}`); }
console.log(bad ? bad + ' cars failed' : 'all cars handle well (original handling)'); 

// ---- 🧒 Easy Drive: comfortable top speed, gentler steering than the original, no spin-outs, auto-reverse, same car without it unchanged
let ebad = 0; const chk = (ok, msg) => { if (!ok) { ebad++; console.log('BAD  ' + msg); } };
for (const id of Object.keys(CAR)) { const c = CAR[id]; const cap = Math.min(c.top, EASY_TOP);
  const N = createVehicle(c, flat); N.place(0, 0, 0); const E = createVehicle(c, flat); E.easy = true; E.place(0, 0, 0);
  run(N, 10, { thr: 1 }); run(E, 10, { thr: 1 }); const topE = E.vf;
  chk(topE <= cap + 0.5, id + ' easy top speed ' + topE.toFixed(1) + ' > cap ' + cap); chk(topE > Math.min(cap, N.vf) * 0.7, id + ' easy still reaches a fun speed (' + topE.toFixed(1) + ')');
  // same hard turn at the same moderate speed: Easy Drive turns more gently and never fishtails
  const N2 = createVehicle(c, flat), E2 = createVehicle(c, flat); E2.easy = true; for (const V of [N2, E2]) { V.place(0, 0, 0); V.vf = Math.min(cap, 14); }
  let maxR = 0, maxVl = 0, maxRn = 0; for (let i = 0; i < 4 / H; i++) { N2.update(H, { thr: 0.4, steer: 1 }); E2.update(H, { thr: 0.4, steer: 1, hand: 1 }); maxRn = Math.max(maxRn, Math.abs(N2.r)); maxR = Math.max(maxR, Math.abs(E2.r)); maxVl = Math.max(maxVl, Math.abs(E2.vl)); }
  chk(maxR <= maxRn + 1e-6, id + ' easy steering gentler than original (' + maxR.toFixed(2) + ' vs ' + maxRn.toFixed(2) + ')'); chk(maxVl < Math.abs(E2.vf) * 0.25 && maxR < 1.2, id + ' easy no spin-out (slide ' + maxVl.toFixed(2) + ', yaw ' + maxR.toFixed(2) + ')');
  // flick the wheel back and forth at speed: stays stable
  const F = createVehicle(c, flat); F.easy = true; F.place(0, 0, 0); F.vf = Math.min(cap, 16); let worst = 0; for (let i = 0; i < 6 / H; i++) { F.update(H, { thr: 0.6, steer: Math.sin(i / H * 5) > 0 ? 1 : -1 }); worst = Math.max(worst, Math.abs(F.vl)); } chk(worst < 2.5, id + ' easy zig-zag stays planted (slide ' + worst.toFixed(2) + ')');
  // hands off: straightens itself fast
  run(E2, 1.5, { thr: 0.3 }); chk(Math.abs(E2.r) < 0.08 && Math.abs(E2.steer) < 0.01, id + ' easy steering self-centres');
  // auto reverse: stop, keep holding brake -> backs up
  const R = createVehicle(c, flat); R.easy = true; R.place(0, 0, 0); run(R, 3, { thr: 1 }); run(R, 6, { brk: 1 }); chk(R.vf < -0.5, id + ' easy auto-reverse (' + R.vf.toFixed(2) + ')');
  // top-speed cap holds even when pushed (downhill-ish)
  const P = createVehicle(c, flat); P.easy = true; P.place(0, 0, 0); P.vf = c.top; run(P, 3, { thr: 1 }); chk(P.vf <= cap + 0.05, id + ' easy cap holds when pushed (' + P.vf.toFixed(1) + ')'); }
// defaults: kids get Easy Drive on, 13+ get the original driving, own choice always wins
chk(DEFAULTS.easyDrive === null, 'DEFAULTS.easyDrive is automatic (null)');
chk(easyOn({ easyDrive: null }, 9) && easyOn({}, 12) && easyOn({ easyDrive: null }, null) && easyOn({}, undefined), 'kids / no birthday / flagged (age 0) default to Easy Drive');
chk(kidAge(0) && kidAge(12) && !kidAge(13) && !kidAge(40), 'kidAge boundary is 13');
chk(!easyOn({ easyDrive: null }, 13) && !easyOn({}, 30) && !easyOn({}, 99), '13+ and admins default to original driving');
chk(!easyOn({ easyDrive: false }, 8) && easyOn({ easyDrive: true }, 30), 'explicit choice wins for kids and adults');
chk(PRESETS.easy.easyDrive === true && PRESETS.pro.easyDrive === false, 'presets set Easy Drive sensibly');
console.log(ebad ? ebad + ' Easy Drive checks failed' : 'Easy Drive: all checks pass');
process.exit(bad || ebad ? 1 : 0);
