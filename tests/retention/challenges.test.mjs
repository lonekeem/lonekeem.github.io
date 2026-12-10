// Daily + weekly challenge pool: size, tiers, one of each tier per day, no repeated game, sane goals, bump() progress.
import assert from 'node:assert/strict';
import { CHALLENGES, WEEKLY, TIERS, todays, weeklyFor, weekStr, dayStr, bump } from '../../js/retention/state.js';
assert.ok(CHALLENGES.length >= 40, 'pool has 40+ challenges: ' + CHALLENGES.length);
assert.equal(new Set(CHALLENGES.map((c) => c.id)).size, CHALLENGES.length, 'unique ids');
assert.equal(new Set(CHALLENGES.map((c) => c.name)).size, CHALLENGES.length, 'unique names');
for (const t of Object.keys(TIERS)) assert.ok(CHALLENGES.filter((c) => c.tier === t).length >= 12, 'enough ' + t);
for (const c of CHALLENGES) { assert.ok(TIERS[c.tier], c.id); assert.ok(c.goal > 0 && c.text && c.name && c.icon && c.href, c.id); assert.ok(['max', 'sum'].includes(c.mode), c.id); }
assert.ok(TIERS.hard.coins >= TIERS.medium.coins && TIERS.medium.coins >= TIERS.easy.coins && TIERS.hard.dia > TIERS.medium.dia, 'harder pays more');
assert.ok(TIERS.hard.coins <= 25, 'one wallet write stays at or under the 25 Star Coin per-write cap');
for (let i = 0; i < 400; i++) {
  const day = dayStr(new Date(2026, 0, 1 + i, 12)); const t = todays(day);
  assert.deepEqual(t.map((c) => c.tier), ['easy', 'medium', 'hard'], day);
  assert.equal(new Set(t.map((c) => c.g)).size, 3, 'three different games/activities on ' + day);
}
assert.equal(new Set(Array.from({ length: 60 }, (_, i) => todays(dayStr(new Date(2026, 5, 1 + i, 12))).map((c) => c.id)).flat()).size > 30, true, 'good variety over 60 days');
assert.equal(WEEKLY.length >= 8, true); assert.ok(weeklyFor(weekStr()).goal > 0);
// progress: max keeps the best run, sum adds up; finishing returns the challenge once
const d = { ch: { day: dayStr(), prog: {}, claimed: [], bonus: false }, wk: { id: weekStr(), n: 0, claimed: false } };
const c = todays(d.ch.day).find((x) => x.mode === 'max') || todays(d.ch.day)[0];
assert.deepEqual(bump(d, c.ev, 0), []);
const first = bump(d, c.ev, c.goal); assert.ok(first.some((x) => x.id === c.id));
assert.ok(!bump(d, c.ev, c.goal).some((x) => x.id === c.id), 'finishes only once');
const wk = weeklyFor(d.wk.id); const r = bump(d, wk.ev, wk.goal); assert.ok(r.some((x) => x.id === wk.id) && d.wk.n === wk.goal);
console.log('retention challenges ok');
