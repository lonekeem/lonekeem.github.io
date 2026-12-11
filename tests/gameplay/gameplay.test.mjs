// Gameplay upgrades: weekly Golden Stars, Stunt Strip, Hill Rush ghosts, Pal perks, juice settings, sw version.
// Run: node tests/gameplay/gameplay.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const mem = new Map(); globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const text = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

// ---------------------------------------------------------------- weekly star seeding
const H = await import('../../js/world/starhunt-data.js');
const L = await import('../../js/world/layout.js');
const { positionBad } = await import('../../js/world/safe-spot.js');
assert.ok(H.SPOTS.length >= 25 && H.SPOTS.length <= 30, 'pool of 25-30 spots');
const lamps = L.streetLamps();
for (const s of H.SPOTS) {
  assert.equal(positionBad(s.x, s.z), false, `spot ${s.id} is not in a house / out of bounds`);
  const rd = L.roadD(s.x, s.z); assert.ok(rd >= 0.5 && rd <= 2.4, `spot ${s.id} is on a sidewalk (road edge distance ${rd.toFixed(2)})`);
  assert.ok(Math.abs(L.worldGround(s.x, s.z, L.FLAT) - L.FLAT) < 0.35, `spot ${s.id} is on flat street ground, not buried in a hill`);
  assert.ok(L.waterD(s.x, s.z) > 3, `spot ${s.id} is dry`);
  assert.ok(lamps.every((l) => Math.hypot(l.x - s.x, l.z - s.z) >= 2), `spot ${s.id} is clear of lamp posts`);
  for (const b of [L.THEATER, L.DEALER.show, L.STATION]) assert.ok(!(s.x > b.x0 - 2 && s.x < b.x1 + 2 && s.z > b.z0 - 2 && s.z < b.z1 + 2), `spot ${s.id} is outside big buildings`);
}
const w1 = H.weekStars('2026-W50'), w1b = H.weekStars('2026-W50'), w2 = H.weekStars('2026-W51');
assert.equal(w1.length, 10); assert.deepEqual(w1.map((s) => s.id), w1b.map((s) => s.id), 'same week -> same stars (everyone)');
assert.equal(new Set(w1.map((s) => s.id)).size, 10, 'no duplicates');
assert.notDeepEqual(w1.map((s) => s.id).sort(), w2.map((s) => s.id).sort(), 'next week moves the stars');
let moved = 0; for (let k = 1; k <= 20; k++) { const a = H.weekStars(`2027-W${String(k).padStart(2, '0')}`); assert.equal(new Set(a.map((s) => s.id)).size, 10);
  for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) assert.ok(Math.hypot(a[i].x - a[j].x, a[i].z - a[j].z) >= H.MIN_GAP, 'stars are spread out'); if (k > 1) moved++; }
assert.equal(H.weekStr(new Date(2026, 11, 11)), '2026-W50');
// progress + completion bonus once
let d = H.loadHunt('u1', '2026-W50'); assert.deepEqual(d.got, []);
const ids = w1.map((s) => s.id); let r;
for (let i = 0; i < 9; i++) { r = H.collect(d, ids[i]); assert.ok(r.ok && !r.all); }
assert.equal(H.collect(d, ids[0]).ok, false, 'a star counts once');
assert.equal(H.collect(d, 9999).ok, false, 'unknown star ignored');
r = H.collect(d, ids[9]); assert.ok(r.ok && r.all && r.count === 10, 'the 10th star pays the bonus');
H.saveHunt('u1', d); assert.equal(H.loadHunt('u1', '2026-W50').got.length, 10); assert.equal(H.loadHunt('u1', '2026-W51').got.length, 0, 'a new week starts fresh');
assert.equal(H.nearest(d, 0, 0), null, 'nothing left to find');

// ---------------------------------------------------------------- stunt strip
const road = L.ALL_ROADS().find((x) => x.id === H.STRIP.road);
assert.ok(road && road.a[1] === H.STRIP.z && road.b[1] === H.STRIP.z, 'strip is on straight Clover Road');
for (const x of [H.RAMP.x0, H.RAMP.x1, H.TRAP.x]) { assert.ok(x > H.STRIP.x0 && x < H.STRIP.x1); assert.ok(L.ALL_ROADS().every((q) => q === road || L.segD(x, H.STRIP.z, q) > q.w / 2 + 6), 'no junction at the ramp / trap'); }
assert.ok(Math.abs(H.RAMP.z - H.STRIP.z) + H.RAMP.w / 2 < road.w / 2, 'ramp stays inside one lane of the road');
assert.equal(H.rampLift(H.RAMP.x0 - 0.1, H.RAMP.z), 0); assert.ok(Math.abs(H.rampLift(H.RAMP.lip, H.RAMP.z) - H.RAMP.h) < 1e-9); assert.equal(H.rampLift(H.RAMP.x1 + 0.1, H.RAMP.z), 0);
assert.equal(H.rampLift(H.RAMP.lip, H.STRIP.z - 2), 0, 'the westbound lane is clear');
assert.ok(H.rampLift(H.RAMP.x0 + H.RAMP.len / 2, H.RAMP.z) > 0 && H.rampLift(H.RAMP.x0 + H.RAMP.len / 2, H.RAMP.z) < H.RAMP.h);
const j1 = H.jumpOf(10), j2 = H.jumpOf(25), j3 = H.jumpOf(60); assert.ok(j2.dist > j1.dist && j2.t > j1.t, 'faster = longer jump');
assert.ok(H.RAMP.lip + j3.dist < H.STRIP.x1 + 10, 'even a very fast jump lands near the end of the strip');
assert.ok(H.crossesTrap(H.TRAP.x - 1, 21, H.TRAP.x + 1, 21) && H.crossesTrap(H.TRAP.x + 1, 18, H.TRAP.x - 1, 18)); assert.ok(!H.crossesTrap(H.TRAP.x - 3, 21, H.TRAP.x - 1, 21)); assert.ok(!H.crossesTrap(H.TRAP.x - 1, 40, H.TRAP.x + 1, 40));
assert.equal(H.offerPB('u1', 'speed', 80), true); assert.equal(H.offerPB('u1', 'speed', 70), false); assert.equal(H.loadPB('u1').speed, 80);

// ---------------------------------------------------------------- Hill Rush ghosts
const G = await import('../../js/rush/ghost.js');
const rec = G.createRecorder(0.1);
for (let t = 0; t <= 2.0001; t += 1 / 60) rec.push(t, 4 + t * 10, 1 + Math.sin(t), t * 0.5);
assert.ok(rec.n >= 20 && rec.n <= 22, 'about one sample per 100 ms (' + rec.n + ')');
const gh = rec.data(2); assert.ok(G.valid(gh));
const mid = G.poseAt(gh, 0.55); assert.ok(Math.abs(mid.x - 9.5) < 0.02, 'linear x between samples'); assert.ok(Math.abs(mid.a - 0.275) < 0.01);
assert.equal(G.poseAt(gh, 99).done, true, 'ghost parks at the finish'); assert.equal(G.poseAt(gh, -1).x, 4);
const wrapG = { v: 1, dt: 1, t: 1, s: [[0, 0, 3.1], [1, 0, -3.1]] }; assert.ok(Math.abs(Math.abs(G.poseAt(wrapG, 0.5).a) - Math.PI) < 0.01, 'angle turns the short way');
assert.ok(Math.abs(G.timeAtX(gh, 9) - 0.5) < 0.02, 'time at a distance'); assert.equal(G.timeAtX(gh, 1e6), null);
const back = { v: 1, dt: 1, t: 4, s: [[0, 0, 0], [10, 0, 0], [5, 0, 0], [20, 0, 0]] }; assert.ok(Math.abs(G.timeAtX(back, 15) - 2.5) < 1e-9, 'a respawn step-back never confuses the delta');
assert.equal(G.bestTime('u1', 'countryside'), 0);
assert.deepEqual(G.offerRun('u1', 'countryside', { ...gh, t: 30 }), { pb: true, prev: 0 });
assert.deepEqual(G.offerRun('u1', 'countryside', { ...gh, t: 31 }), { pb: false, prev: 30 });
assert.deepEqual(G.offerRun('u1', 'countryside', { ...gh, t: 28.5 }), { pb: true, prev: 30 });
assert.equal(G.bestTime('u1', 'countryside'), 28.5); assert.equal(G.bestTime('u1', 'desert'), 0, 'per stage');
assert.equal(G.offerRun('u1', 'countryside', { v: 1, dt: 0.1, t: 1, s: [[1, 2, NaN], [1, 2, 3]] }).pb, false, 'broken runs are never saved');
assert.equal(G.trialSeed('countryside'), G.trialSeed('countryside')); assert.notEqual(G.trialSeed('countryside'), G.trialSeed('desert'));
assert.ok(JSON.stringify(G.loadGhost('u1', 'countryside')).length < 30000, 'ghost stays small');

// ---------------------------------------------------------------- Pal perks
const K = await import('../../js/pals/perks.js');
const { xpToLevel } = { xpToLevel: (xp) => Math.min(50, Math.floor(xp / 100) + 1) };
for (const xp of [0, 99, 100, 450, 1999, 4900]) assert.equal(K.levelOf(xp), xpToLevel(xp), 'same level curve as the Pal store');
assert.deepEqual([1, 4, 5, 9, 10, 15, 19, 20, 35, 50].map(K.boostPct), [0, 0, 5, 5, 10, 15, 15, 20, 20, 20]);
assert.equal(K.nextBoostLv(1), 5); assert.equal(K.nextBoostLv(12), 15); assert.equal(K.nextBoostLv(20), 0);
assert.equal(K.boosted(10, 0), 10); assert.equal(K.boosted(10, 20), 12); assert.equal(K.boosted(5, 5), 6); assert.equal(K.boosted(2, 5), 2); assert.equal(K.boosted(25, 20), 30);
assert.deepEqual(K.unlockedTricks(1), []); assert.deepEqual(K.unlockedTricks(6).map((t) => t.id), ['spin', 'hop', 'hearts']); assert.equal(K.unlockedTricks(50).length, 5);
assert.equal(K.nextTrick(3).id, 'hop'); assert.equal(K.nextTrick(12), null);
assert.deepEqual(K.newlyUnlocked(3, 9).map((t) => t.id), ['hop', 'hearts', 'flip']);
for (const t of K.TRICKS) { const a = K.trickPose(t.id, 0), b = K.trickPose(t.id, 1); assert.ok(Math.abs(a.y) < 1e-9 && Math.abs(b.y) < 1e-6, t.id + ' starts and ends on the ground'); }
assert.ok(Math.abs(K.trickPose('flip', 1).rot + 2 * Math.PI) < 1e-9, 'backflip turns all the way round');
K.rememberLevel('u1', 12); assert.equal(K.coinBoost('u1'), 10); assert.equal(K.coinBoost('nobody'), 0);
// the wallet uses the boost but keeps both caps (per save + per day)
const econ = text('js/pals/economy.js'); assert.match(econ, /boosted\(n, coinBoost\(uid\)\)/); assert.match(econ, /Math\.min\(amt0, EARN\[src\]\[0\], leftToday\(src\)\)/);
// Pal sheet shows level, tricks and the perk
const pals = text('js/pals/index.js'); assert.match(pals, /class="pal-perks"/); assert.match(pals, /data-trick=/); assert.match(pals, /Coin boost/);

// ---------------------------------------------------------------- juice + settings
const J = text('js/juice.js'); assert.match(J, /typeof navigator\.vibrate !== 'function'/, 'vibrate is feature-detected'); assert.doesNotMatch(J, /\.(mp3|wav|ogg)/, 'no audio files');
for (const n of ['coin', 'star', 'allstars', 'challenge', 'unlock', 'levelup', 'trick', 'count', 'go', 'pb', 'launch', 'land', 'trap']) assert.match(J, new RegExp('\\b' + n + ': \\['), 'sound ' + n);
assert.match(text('js/settings-hub.js'), /id="set-sfx"/); assert.match(text('js/settings-hub.js'), /kemy-sfx-on/);
mem.set('kemy-sfx-on', '0'); const juice = await import('../../js/juice.js'); assert.equal(juice.soundOn(), false); mem.set('kemy-sfx-on', '1'); assert.equal(juice.soundOn(), true);
mem.set('kemy-controls', JSON.stringify({ haptics: false })); assert.equal(juice.vibeOn(), false); mem.delete('kemy-controls'); assert.equal(juice.vibeOn(), true);
globalThis.navigator ??= {}; assert.equal(juice.vibrate(20), false, 'no navigator.vibrate (iPhone) -> quietly skipped');
// lazy: nothing new loads at startup
for (const f of ['js/app.js', 'app.html', 'index.html']) { const s = text(f); for (const m of ['juice.js', 'starhunt', 'ghost.js', 'perks.js']) assert.ok(!s.includes(m), `${f} does not load ${m} at startup`); }
assert.match(text('js/world/kemyworld.js'), /setTimeout\(\(\) => \{ if \(gsDead\) return; import\('\.\/starhunt\.js'\)/);
// kid-safe: no outside links in the new code
for (const f of ['js/juice.js', 'js/world/starhunt.js', 'js/world/starhunt-data.js', 'js/rush/ghost.js', 'js/pals/perks.js']) assert.doesNotMatch(text(f), /https?:\/\//, f + ' has no outside links');
assert.match(text('sw.js'), /const CACHE = 'lks-v311'/);
console.log('gameplay tests passed');
