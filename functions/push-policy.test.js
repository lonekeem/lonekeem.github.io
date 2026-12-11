const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const p = require('./push-policy');

test('a live join is recent and a back-fill is not', () => {
  const now = Date.UTC(2026, 9, 22, 16, 0, 0);
  assert.equal(p.joinIsLive(now - 60 * 1000, now), true);
  assert.equal(p.joinIsLive(now - 14 * 60 * 1000, now), true);
  assert.equal(p.joinIsLive(now - 16 * 60 * 1000, now), false);
  assert.equal(p.joinIsLive(now + 3 * 60 * 1000, now), false);
  assert.equal(p.joinIsLive(now + 30 * 1000, now), true);
  assert.equal(p.joinIsLive(0, now), false);
  assert.equal(p.joinIsLive(null, now), false);
});

test('quiet hours block every type, including turns', () => {
  for (const hour of [21, 23, 0, 7]) {
    const d = p.decideSend({ type: 'turn', hour, day: '2026-10-22', quota: {} });
    assert.equal(d.ok, false);
    assert.equal(d.reason, 'quiet');
    assert.equal(p.decideSend({ type: 'invite', hour, day: '2026-10-22', quota: {} }).reason, 'quiet');
  }
});

test('8am through 8pm is awake', () => {
  for (const hour of [8, 12, 20]) {
    assert.equal(p.decideSend({ type: 'invite', hour, day: '2026-10-22', quota: {} }).ok, true);
  }
});

test('non-game cap is 3 and turns are not counted', () => {
  const full = { day: '2026-10-22', n: 3 };
  assert.equal(p.decideSend({ type: 'house', hour: 12, day: '2026-10-22', quota: full }).reason, 'cap');
  assert.equal(p.decideSend({ type: 'announce', hour: 12, day: '2026-10-22', quota: full }).reason, 'cap');
  assert.equal(p.decideSend({ type: 'daily', hour: 12, day: '2026-10-22', quota: full }).reason, 'cap');
  const turn = p.decideSend({ type: 'turn', hour: 12, day: '2026-10-22', quota: full });
  assert.equal(turn.ok, true);
  assert.equal(turn.game, true);
  const third = p.decideSend({ type: 'invite', hour: 12, day: '2026-10-22', quota: { day: '2026-10-22', n: 2 } });
  assert.equal(third.ok, true);
  assert.equal(third.next.n, 3);
});

test('a new local day resets the cap and daily sends once', () => {
  const next = p.decideSend({ type: 'daily', hour: 9, day: '2026-10-23', quota: { day: '2026-10-22', n: 3, lastDaily: '2026-10-22' } });
  assert.equal(next.ok, true);
  assert.equal(next.next.n, 1);
  assert.equal(next.next.lastDaily, '2026-10-23');
  assert.equal(p.decideSend({ type: 'daily', hour: 10, day: '2026-10-23', quota: next.next }).reason, 'already');
});

test('clock uses the offset and an IANA zone', () => {
  const utc = p.clockFrom('', 0, new Date('2026-10-22T21:30:00Z'));
  assert.equal(utc.hour, 21);
  assert.equal(utc.day, '2026-10-22');
  const east = p.clockFrom('', 300, new Date('2026-10-22T02:30:00Z'));
  assert.equal(east.hour, 21);
  assert.equal(east.day, '2026-10-21');
  const ny = p.clockFrom('America/New_York', 0, new Date('2026-10-22T12:00:00Z'));
  assert.equal(ny.hour, 8);
  assert.equal(ny.day, '2026-10-22');
});

test('turn pings only the human whose turn just started', () => {
  const base = { status: 'active', type: 'chess', players: ['a', 'b'], turn: 0 };
  assert.equal(p.turnRecipient(base, { ...base, turn: 1 }), 'b');
  assert.equal(p.turnRecipient(base, { ...base, hb: { a: 1 } }), '');
  assert.equal(p.turnRecipient({ ...base, status: 'waiting' }, { ...base, status: 'active' }), '');
  assert.equal(p.turnRecipient(base, { ...base, turn: 1, players: ['a', 'cpu1'] }), '');
  const l0 = { status: 'active', type: 'ludo', players: ['a', 'b'], lv: { turn: 0 } };
  const l1 = { status: 'active', type: 'ludo', players: ['a', 'b'], lv: { turn: 1 } };
  assert.equal(p.turnRecipient(l0, l1), 'b');
  const c0 = { status: 'active', type: 'starcards', players: ['a', 'b', 'c'], pv: { turn: 1 } };
  const c1 = { status: 'active', type: 'starcards', players: ['a', 'b', 'c'], pv: { turn: 2 } };
  assert.equal(p.turnRecipient(c0, c1), 'c');
  assert.equal(p.turnMessage({ type: 'pool' }, 'abc').body, 'Your turn in Star Pool!');
});

test('inbox events map to invite and house only', () => {
  assert.equal(p.inboxPush({ type: 'like', fromName: 'A' }), null);
  const g = p.inboxPush({ type: 'game', fromName: 'Ada', postId: 'g1', text: 'Star Pool' });
  assert.equal(g.type, 'invite');
  assert.equal(g.url, 'app.html#/game/g1');
  const pal = p.inboxPush({ type: 'game', fromName: 'Ada', postId: 'p1', text: 'Pal Race (Pal Games)' });
  assert.match(pal.url, /games\/pals/);
  const house = p.inboxPush({ type: 'house', fromName: 'Bea', text: 'rang your doorbell on Kemy Street', postId: 'h02' });
  assert.equal(house.type, 'house');
  assert.match(house.body, /doorbell/);
  assert.equal(house.url, 'app.html#/street');
  const follow = p.inboxPush({ type: 'follow', fromName: 'Cam', fromUsername: 'cam' });
  assert.equal(follow.url, 'app.html#/u/cam');
  const play = p.inboxPush({ type: 'play', fromName: 'Ada', fromUid: 'ada', text: '🧪 @ada is on Kemy (Play app)' });
  assert.equal(play.type, 'play');
  assert.equal(play.url, 'app.html#/members');
  assert.match(play.body, /@ada is on Kemy/);
  assert.equal(p.inboxPush({ type: 'play' }).body.length > 0, true);
});

test('announcements stay on Kemy and strip outside links', () => {
  assert.equal(p.isAdminToken({ email: p.ADMIN_EMAIL, email_verified: true }), true);
  assert.equal(p.isAdminToken({ email: p.ADMIN_EMAIL, email_verified: false }), false);
  assert.equal(p.isAdminToken({ email: 'other@example.com', email_verified: true }), false);
  assert.equal(p.isAdminToken(null), false);
  const ok = p.buildAnnouncement({ title: 'New dances', body: 'Try the new Pal dances today.', url: '#/pals' });
  assert.equal(ok.path, 'app.html#/pals');
  assert.equal(p.hashOnly(ok.path), '#/pals');
  const stripped = p.buildAnnouncement({ title: 'Hi', body: 'See https://evil.example/x now', url: 'app.html#/feed' });
  assert.equal(stripped.body.includes('http'), false);
  assert.equal(p.buildAnnouncement({ title: 'Hi', body: 'Hello friends', url: 'https://evil.example' }).error.includes('Kemy'), true);
  assert.ok(p.buildAnnouncement({ title: 'H', body: 'Hello', url: '#/feed' }).error);
});

test('web push public key is set and rules lock tokens to the owner', () => {
  const root = path.join(__dirname, '..');
  const init = fs.readFileSync(path.join(root, 'js/firebase-init.js'), 'utf8');
  const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const vapid = 'BFJgem6Y2W1JaR-2eBHu0lZbOtP49qgiunK6wxgB1FJsqp0grTN0iTnM_hvp5B2YE0ww_UdXzn_zRxUr9QZ2Svc';
  assert.match(init, new RegExp("VAPID_KEY = '" + vapid + "'"));
  assert.equal(/^[A-Za-z0-9_-]{80,}$/.test(vapid), true);
  assert.equal(init.includes('REPLACE_WITH_WEB_PUSH_VAPID_PUBLIC_KEY'), false);
  assert.equal(init.includes('BEGIN PRIVATE'), false);
  assert.match(init, new RegExp("ADMIN_EMAIL = '" + p.ADMIN_EMAIL.replace('.', '\\.') + "'"));
  assert.match(rules, /match \/fcmTokens\/\{id\}/);
  assert.match(rules, /uid == me\(\)/);
  assert.match(rules, /docId == 'push'/);
  assert.match(rules, /'house'/);
  assert.match(sw, /firebase-messaging-sw\.js/);
  assert.equal(fs.existsSync(path.join(root, 'firebase-messaging-sw.js')), true);
});

// ---------------------------------------------------------------- evening daily reminder
const NY = 'America/New_York';
const at = (iso) => new Date(iso);
const ms = (iso) => Date.parse(iso);
test('daily: sends around 6pm local only, never in the morning', () => {
  const rows = [{ tz: NY, tzOffset: 300, updatedAtMs: ms('2026-12-09T15:00:00Z'), day: '2026-12-09', gift: '2026-12-09', streak: 3 }];
  assert.equal(p.dailyPlan(rows, at('2026-12-10T14:26:00Z')).reason, 'hour'); // 9:26am NY
  const ok = p.dailyPlan(rows, at('2026-12-10T23:26:00Z'));                   // 6:26pm NY
  assert.equal(ok.send, true);
  assert.equal(ok.day, '2026-12-10');
  assert.equal(ok.msg.type, 'daily');
  assert.equal(ok.msg.url, 'app.html#/rewards');
  assert.equal(ok.msg.inbox, false);
  assert.ok(!/https?:|www\./i.test(ok.msg.title + ok.msg.body), 'no links');
});
test('daily: no reminder once they played today', () => {
  const rows = [{ tz: NY, tzOffset: 300, updatedAtMs: ms('2026-12-10T20:00:00Z'), day: '2026-12-10', gift: '', streak: 0 }];
  assert.equal(p.dailyPlan(rows, at('2026-12-10T23:26:00Z')).reason, 'played');
});
test('daily: streak copy uses the count when the streak is about to break', () => {
  const rows = [{ tz: NY, tzOffset: 300, updatedAtMs: ms('2026-12-09T15:00:00Z'), day: '2026-12-09', gift: '2026-12-09', streak: 5 }];
  const r = p.dailyPlan(rows, at('2026-12-10T23:26:00Z'));
  assert.equal(r.kind, 'streak');
  assert.match(r.msg.title + ' ' + r.msg.body, /\b[56]\b/);
  assert.ok(!/\{n/.test(r.msg.title + r.msg.body));
});
test('daily: no streak copy when the streak already broke; rotates gift / challenges', () => {
  const rows = [{ tz: NY, tzOffset: 300, updatedAtMs: ms('2026-12-07T15:00:00Z'), day: '2026-12-07', gift: '2026-12-07', streak: 9 }];
  const a = p.dailyPlan(rows, at('2026-12-10T23:26:00Z'));
  const b = p.dailyPlan(rows, at('2026-12-11T23:26:00Z'));
  assert.ok(['gift', 'chal'].includes(a.kind) && ['gift', 'chal'].includes(b.kind));
  assert.notEqual(a.kind, b.kind);
});
test('daily: players gone more than 30 days get nothing', () => {
  const rows = [{ tz: NY, tzOffset: 300, updatedAtMs: ms('2026-11-01T15:00:00Z'), day: '2026-11-01', gift: '', streak: 0 }];
  assert.equal(p.dailyPlan(rows, at('2026-12-10T23:26:00Z')).reason, 'inactive');
});
test('daily: older tokens without a day use their save time', () => {
  const rows = [{ tz: NY, tzOffset: 300, updatedAtMs: ms('2026-12-08T15:00:00Z') }];
  const r = p.dailyPlan(rows, at('2026-12-10T23:26:00Z'));
  assert.equal(r.send, true);
  assert.notEqual(r.kind, 'streak');
});
test('daily: picks the newest device for the clock and the newest play day', () => {
  const rows = [
    { tz: 'Asia/Tokyo', tzOffset: -540, updatedAtMs: ms('2026-12-01T00:00:00Z'), day: '2026-12-01' },
    { tz: NY, tzOffset: 300, updatedAtMs: ms('2026-12-10T12:00:00Z'), day: '2026-12-10' }
  ];
  assert.equal(p.dailyPlan(rows, at('2026-12-10T23:26:00Z')).reason, 'played');
});
test('daily: old tokens are flagged for cleanup', () => {
  const now = ms('2026-12-10T00:00:00Z');
  assert.equal(p.tokenTooOld(ms('2026-10-01T00:00:00Z'), now), true);
  assert.equal(p.tokenTooOld(ms('2026-11-20T00:00:00Z'), now), false);
  assert.equal(p.tokenTooOld(0, now), false);
});
test('daily: 13+ check matches the rules (month and year, 156 months)', () => {
  const now = at('2026-12-10T00:00:00Z');
  assert.equal(p.knownTeen({ birthY: 2013, birthM: 12 }, now), true);
  assert.equal(p.knownTeen({ birthY: 2014, birthM: 1 }, now), false);
  assert.equal(p.knownTeen({}, now), false);
  assert.equal(p.knownTeen({ birthY: 2000 }, now), false);
});
test('daily: every copy line is short and link-free', () => {
  for (const k of Object.keys(p.DAILY_COPY)) for (const [t, b] of p.DAILY_COPY[k]) {
    assert.ok(t.length <= 40 && b.length <= 90, t);
    assert.ok(!/https?:|www\.|\.com/i.test(t + b), t);
  }
});
