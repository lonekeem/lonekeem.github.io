// Hill Rush handling (Hill Climb Racing style feel). Headless: node tests/rush/handling.test.mjs
// 1) holding gas on the starter map is not ended by tilt alone  2) a real head hit / roof hit still ends the run
// 3) air control: gas rotates the nose back, brake forward, speed is capped and smooth  4) a car resting tilted without a head/roof hit is not a crash and rocks back.
import assert from 'node:assert/strict';
import * as P from '../../js/vendor/planck-1.4.2.min.mjs';
import { createSim, crashCause, FEEL } from '../../js/rush/sim.js';
import { STAGE, tuned } from '../../js/rush/data.js';

const mk = (stage = 'countryside', vid = 'scout', seed = 777) => { const sim = createSim(P, { stage: STAGE[stage], seed }); const d = tuned(vid, {});
  const car = sim.addCar(d, { x: 4, head: { x: d.seat.x + 0.05, y: d.seat.top + 0.35, r: 0.27 } }); return { sim, car, d }; };
const place = (car, d, x, y, a) => { car.body.setTransform({ x, y }, a); car.body.setLinearVelocity({ x: 0, y: 0 }); car.body.setAngularVelocity(0);
  const c = Math.cos(a), s = Math.sin(a); d.wheels.forEach((w, i) => { const lx = w.x, ly = -w.y; car.wheels[i].setTransform({ x: x + lx * c - ly * s, y: y + lx * s + ly * c }, a); car.wheels[i].setLinearVelocity({ x: 0, y: 0 }); car.wheels[i].setAngularVelocity(0); }); };
const out = []; const t = (name, fn) => { try { fn(); out.push('ok   ' + name); } catch (e) { out.push('FAIL ' + name + '\n     ' + e.message); process.exitCode = 1; } };

t('starter map, gas held: no tilt-only crash and the Scout drives on', () => {
  for (const seed of [1, 2, 3, 777, 4242]) { const { sim, car } = mk('countryside', 'scout', seed); let end = null, tilted = 0;
    for (let i = 0; i < 60 * 30; i++) { car.gas = 1; sim.step(); if (Math.abs(car.body.getAngle()) > 1.0) tilted++; end = crashCause(car); if (end) break; }
    assert.equal(end, null, `seed ${seed} ended by ${end}`); assert.ok(car.body.getPosition().x > 150, `seed ${seed} only reached ${car.body.getPosition().x | 0}m`); }
});

t('a run only ends through head or roof contact (and every crash has one)', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) { const { sim, car } = mk('volcano', 'scout', seed);
    for (let i = 0; i < 60 * 70; i++) { car.gas = 1; sim.step(); const c = crashCause(car); if (c) { assert.ok(car.headHit || car.roofHit); break; }
      if (!car.headHit && !car.roofHit) assert.equal(c, null); } }
});

t('tilted well past upside-down in mid-air is NOT a crash', () => {
  const { sim, car, d } = mk(); place(car, d, 8, 12, 2.4); for (let i = 0; i < 10; i++) { sim.step(); assert.equal(crashCause(car), null); assert.ok(!car.down); }
});

t('real head hit: landing on its head or roof ends the run', () => {
  const { sim, car, d } = mk(); place(car, d, 8, 1.1, 2.6); let c = null; for (let i = 0; i < 120 && !c; i++) { sim.step(); c = crashCause(car); }
  assert.ok(c === 'head' || c === 'roof', 'no crash when landing on the roof/head');
  const b = mk(); place(b.car, b.d, 8, 1.0, 3.14); let h = false; for (let i = 0; i < 120 && !h; i++) { b.sim.step(); h = b.car.headHit; }
  assert.ok(h, 'head sensor did not report a head touch when upside down');
});

t('air control: gas rotates back (nose up), brake rotates forward, smooth + capped, none = no extra spin', () => {
  const run = (g, b, secs = 0.9) => { const { sim, car, d } = mk(); place(car, d, 8, 60, 0); let maxAv = 0; for (let i = 0; i < secs * 60; i++) { car.gas = g; car.brake = b; sim.step(); maxAv = Math.max(maxAv, Math.abs(car.body.getAngularVelocity())); }
    assert.ok(!car.down); return { a: car.body.getAngle(), av: car.body.getAngularVelocity(), maxAv }; };
  const g = run(1, 0), b = run(0, 1), n = run(0, 0);
  assert.ok(g.a > 0.4, 'gas should rotate nose up, got ' + g.a.toFixed(2)); assert.ok(b.a < -0.4, 'brake should rotate nose down, got ' + b.a.toFixed(2));
  assert.ok(Math.abs(n.a) < 0.05, 'no input should not spin, got ' + n.a.toFixed(2));
  assert.ok(g.maxAv <= FEEL.airCap + 0.3 && b.maxAv <= FEEL.airCap + 0.3, 'spin speed not capped: ' + g.maxAv.toFixed(2) + ' / ' + b.maxAv.toFixed(2));
  // responsive: noticeable rotation within a quarter second of pressing
  const q = run(1, 0, 0.25); assert.ok(q.a > 0.05, 'air control should react within 0.25 s, got ' + q.a.toFixed(3));
  // releasing stops the rotation quickly (light angular damping)
  const { sim, car, d } = mk(); place(car, d, 8, 60, 0); for (let i = 0; i < 45; i++) { car.gas = 1; sim.step(); } const av1 = car.body.getAngularVelocity(); for (let i = 0; i < 40; i++) { car.gas = 0; sim.step(); }
  assert.ok(Math.abs(car.body.getAngularVelocity()) < Math.abs(av1) * 0.6, 'spin should damp after release');
});

t('on the ground: gas drives forward with a modest nose lift, brake slows without flipping', () => {
  const { sim, car } = mk(); let maxA = 0; for (let i = 0; i < 60 * 4; i++) { car.gas = 1; sim.step(); maxA = Math.max(maxA, car.body.getAngle()); }
  const v = car.body.getLinearVelocity().x; assert.ok(v > 8, 'speed ' + v.toFixed(1)); assert.ok(maxA < 0.6, 'nose lift ' + maxA.toFixed(2));
  let minA = 0; for (let i = 0; i < 60 * 3; i++) { car.gas = 0; car.brake = 1; sim.step(); minA = Math.min(minA, car.body.getAngle()); }
  assert.ok(car.body.getLinearVelocity().x < v * 0.5, 'brake should slow'); assert.ok(minA > -0.5 && !crashCause(car), 'brake dive ' + minA.toFixed(2));
});

t('resting on its side without a head hit is not a crash and rocks back onto its wheels', () => {
  const { sim, car, d } = mk(); place(car, d, 8, 0.9, 1.3); let crash = null, rec = -1;
  for (let i = 0; i < 60 * 8; i++) { sim.step(); crash = crash || crashCause(car); if (rec < 0 && car.down === 2 && Math.abs(car.body.getAngle()) < 0.5) rec = i / 60; }
  assert.equal(crash, null, 'side rest ended the run'); assert.ok(rec >= 0, 'never got back on its wheels'); assert.ok(Math.abs(car.body.getAngle()) < 0.5, 'angle ' + car.body.getAngle().toFixed(2));
});

console.log(out.join('\n'));
