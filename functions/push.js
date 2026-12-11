// Sends Kemy web pushes. Triggers cover invites, house visits and turns. The evening daily
// reminder is scheduled. Announcements are an admin-only callable gated by ADMIN_EMAIL.
// Tokens live in users/{uid}/fcmTokens. Quota lives in users/{uid}/pushQuota/state (Admin SDK only).
// Written by Lone Keem.
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onDocumentCreated, onDocumentUpdated } = require('firebase-functions/v2/firestore');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const admin = require('firebase-admin');
const policy = require('./push-policy');

const ORIGIN = 'https://lonekeem.github.io/';
const BAD_TOKEN = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token', 'messaging/invalid-argument']);

function db() { return getFirestore(); }

function realTokens(rows) {
  return rows.filter((t) => t.token && !t.local && !String(t.token).startsWith('emu_') && String(t.token).length > 20);
}

async function prefsOf(uid) {
  const s = await db().doc(`users/${uid}/prefs/push`).get();
  return s.exists ? s.data() : null;
}
async function tokensOf(uid) {
  const qs = await db().collection(`users/${uid}/fcmTokens`).get();
  return qs.docs.map((d) => ({ id: d.id, ...d.data() }));
}
function clockOf(tokens, now) {
  let best = null, bestMs = -1;
  for (const t of tokens) {
    const ms = t.updatedAt && typeof t.updatedAt.toMillis === 'function' ? t.updatedAt.toMillis() : 0;
    if (ms >= bestMs) { best = t; bestMs = ms; }
  }
  return policy.clockFrom(best && best.tz, best && typeof best.tzOffset === 'number' ? best.tzOffset : undefined, now);
}

async function reserve(uid, type, clock) {
  const ref = db().doc(`users/${uid}/pushQuota/state`);
  return db().runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const decision = policy.decideSend({ type, hour: clock.hour, day: clock.day, quota: s.exists ? s.data() : {} });
    if (decision.ok && decision.next) tx.set(ref, decision.next, { merge: true });
    return decision;
  });
}
async function refund(uid, type, day) {
  const ref = db().doc(`users/${uid}/pushQuota/state`);
  await db().runTransaction(async (tx) => {
    const s = await tx.get(ref);
    if (!s.exists) return;
    const q = s.data();
    if (q.day !== day) return;
    tx.set(ref, {
      day,
      n: Math.max(0, (Number(q.n) || 0) - 1),
      lastDaily: type === 'daily' && q.lastDaily === day ? '' : (q.lastDaily || '')
    }, { merge: true });
  }).catch((e) => console.error('push refund', e.message));
}

async function deliver(uid, tokens, msg) {
  const real = realTokens(tokens);
  if (!real.length) return { ok: true, local: true, delivered: 0 };
  const link = ORIGIN + msg.url.replace(/^\//, '');
  let res;
  try {
    res = await admin.messaging().sendEachForMulticast({
      tokens: real.map((t) => t.token),
      data: { title: msg.title, body: msg.body, url: msg.url, type: msg.type, tag: msg.tag || msg.type },
      webpush: {
        headers: { Urgency: msg.type === 'turn' ? 'high' : 'normal' },
        fcmOptions: { link },
        notification: {
          title: msg.title,
          body: msg.body,
          icon: ORIGIN + 'icon-192.png',
          badge: ORIGIN + 'favicon-32.png',
          tag: msg.tag || msg.type,
          renotify: msg.type === 'turn'
        }
      }
    });
  } catch (e) {
    console.error('push send', e.message);
    return { ok: false, reason: 'send' };
  }
  await Promise.all(res.responses.map((r, i) => {
    if (r.success) return null;
    const code = r.error && r.error.code;
    if (!BAD_TOKEN.has(code)) return null;
    return db().doc(`users/${uid}/fcmTokens/${real[i].id}`).delete().catch(() => {});
  }));
  const delivered = res.successCount || 0;
  return delivered ? { ok: true, delivered } : { ok: false, reason: 'send' };
}

async function writeInbox(uid, msg) {
  if (!msg.inbox) return;
  await db().collection(`users/${uid}/notifications`).add({
    type: msg.type, fromUid: 'studio', fromName: 'Kemy', fromUsername: 'kemy',
    postId: policy.hashOnly(msg.url), text: policy.clip(msg.body, 140),
    createdAt: FieldValue.serverTimestamp(), read: false
  });
}

// Opt-in, per-type switch, quiet hours and the daily cap all live here.
async function sendToUser(uid, msg) {
  if (!uid || !msg || !msg.type) return { ok: false, reason: 'bad' };
  const pref = await prefsOf(uid);
  if (!pref || pref.enabled !== true || pref[msg.type] === false) return { ok: false, reason: 'off' };
  const tokens = await tokensOf(uid);
  if (!tokens.length) return { ok: false, reason: 'no-token' };
  const clock = clockOf(tokens);
  const decision = await reserve(uid, msg.type, clock);
  if (!decision.ok) return decision;
  const sent = await deliver(uid, tokens, msg);
  if (!sent.ok) {
    if (decision.next) await refund(uid, msg.type, clock.day);
    return sent;
  }
  try { await writeInbox(uid, msg); } catch (e) { console.error('push inbox', e.message); }
  return { ok: true, delivered: sent.delivered || 0, local: !!sent.local };
}

const pushInbox = onDocumentCreated('users/{uid}/notifications/{nid}', async (event) => {
  const n = event.data && event.data.data();
  const msg = policy.inboxPush(n);
  if (!msg) return;
  await sendToUser(event.params.uid, msg);
});

const pushTurn = onDocumentUpdated('games/{gid}', async (event) => {
  const before = event.data.before.data();
  const after = event.data.after.data();
  const uid = policy.turnRecipient(before, after);
  if (!uid) return;
  await sendToUser(uid, policy.turnMessage(after, event.params.gid));
});

// Evening daily reminder (gift ready, streak about to break, or new challenges). Runs hourly and
// sends around 6pm in each player's own time zone, once a day at most, only if they haven't opened
// Kemy that day and played within 30 days. Walks the fcmTokens collection group, so no extra index.
// Under-13, unknown-age and flagged accounts get nothing and their tokens are removed.
const pushDailyReady = onSchedule({ schedule: 'every 60 minutes', timeoutSeconds: 300 }, async () => {
  const now = new Date();
  const qs = await db().collectionGroup('fcmTokens').get();
  const byUid = new Map();
  for (const d of qs.docs) {
    const parent = d.ref.parent && d.ref.parent.parent;
    if (!parent || parent.parent.id !== 'users') continue;
    const row = { id: d.id, ...d.data() };
    row.updatedAtMs = row.updatedAt && typeof row.updatedAt.toMillis === 'function' ? row.updatedAt.toMillis() : 0;
    if (!byUid.has(parent.id)) byUid.set(parent.id, []);
    byUid.get(parent.id).push(row);
  }
  let sent = 0;
  for (const [uid, rows] of byUid) {
    try { if (await dailyFor(uid, rows, now)) sent++; } catch (e) { console.error('daily', uid, e.message); }
  }
  console.log('daily reminders', { players: byUid.size, sent });
});

async function dailyFor(uid, rows, now) {
  const nowMs = now.getTime();
  const old = rows.filter((r) => policy.tokenTooOld(r.updatedAtMs, nowMs));
  if (old.length) await Promise.all(old.map((r) => db().doc(`users/${uid}/fcmTokens/${r.id}`).delete().catch(() => {})));
  const live = rows.filter((r) => !policy.tokenTooOld(r.updatedAtMs, nowMs));
  const plan = policy.dailyPlan(live, now);
  if (!plan.send) return false;
  const pref = await prefsOf(uid);
  if (!pref || pref.enabled !== true || pref.daily === false) return false;
  if (!(await teenOk(uid, now))) {
    await Promise.all(live.map((r) => db().doc(`users/${uid}/fcmTokens/${r.id}`).delete().catch(() => {})));
    return false;
  }
  const decision = await reserve(uid, 'daily', { hour: plan.hour, day: plan.day });
  if (!decision.ok) return false;
  const res = await deliver(uid, live, plan.msg);
  if (!res.ok) { if (decision.next) await refund(uid, 'daily', plan.day); return false; }
  return true;
}
// 13+ birthday on file and no under-13 flag. The admin account always passes.
async function teenOk(uid, now) {
  const [u, flag] = await Promise.all([db().doc(`users/${uid}`).get(), db().doc(`underage/${uid}`).get()]);
  if (flag.exists) return false;
  if (u.exists && policy.knownTeen(u.data(), now)) return true;
  try {
    const au = await admin.auth().getUser(uid);
    return policy.isAdminToken({ email: au.email, email_verified: au.emailVerified });
  } catch { return false; }
}

const sendAnnouncement = onCall({ timeoutSeconds: 120 }, async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  if (!policy.isAdminToken(req.auth.token)) throw new HttpsError('permission-denied', 'Admins only.');
  const built = policy.buildAnnouncement(req.data || {});
  if (built.error) throw new HttpsError('invalid-argument', built.error);
  const qs = await db().collectionGroup('prefs').where('enabled', '==', true).get();
  let sent = 0, skipped = 0;
  for (const doc of qs.docs) {
    const parent = doc.ref.parent && doc.ref.parent.parent;
    const uid = parent && parent.id;
    if (doc.id !== 'push' || doc.get('announce') === false || !uid) { skipped++; continue; }
    try {
      const r = await sendToUser(uid, {
        type: 'announce', title: built.title, body: built.body, url: built.path, tag: 'announce', inbox: true
      });
      if (r.ok) sent++; else skipped++;
    } catch (e) { skipped++; console.error('announce', uid, e.message); }
  }
  return { ok: true, sent, skipped };
});

// Optional admin ping when a member row is created. Back-filled rows have an old createdAt, so they stay quiet.
const pushNewMember = onDocumentCreated('members/{uid}', async (event) => {
  const data = event.data && event.data.data();
  if (!data) return;
  const ms = data.createdAt && typeof data.createdAt.toMillis === 'function' ? data.createdAt.toMillis() : 0;
  if (!policy.joinIsLive(ms, Date.now())) return;
  const cfg = await db().doc('config/adminAlerts').get();
  if (!cfg.exists || cfg.get('joinPush') !== true) return;
  const adminUid = cfg.get('uid');
  if (!adminUid || adminUid === event.params.uid) return;
  const tokens = await tokensOf(adminUid);
  if (!tokens.length) return;
  const clock = clockOf(tokens);
  if (clock.hour >= 21 || clock.hour < 8) return;
  const name = policy.clip(data.displayName || data.username || 'Someone new', 40);
  await deliver(adminUid, tokens, {
    type: 'join', title: 'New member', body: name + ' joined Kemy',
    url: 'app.html#/members', tag: 'join-' + event.params.uid
  });
});

module.exports = { pushInbox, pushTurn, pushDailyReady, sendAnnouncement, pushNewMember };
