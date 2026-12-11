// Firestore rules tests for push tokens + the evening reminder fields (js/push.js).
// Run: firebase emulators:exec --config firebase.emu.json --only firestore --project demo-sec "node tests/security/push-rules.test.mjs"
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, deleteDoc, getDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
const env = await initializeTestEnvironment({ projectId: 'demo-sec', firestore: { host: '127.0.0.1', port: 8199, rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') } });
let pass = 0, fail = 0; const ok = async (n, p) => { try { await p; pass++; console.log('PASS', n); } catch (e) { fail++; console.log('FAIL', n, e.message.slice(0, 200)); } };
const now = Math.floor(Date.now() / 1000);
const db = (u) => env.authenticatedContext(u, { email: u + '@example.com', email_verified: true, auth_time: now }).firestore();
const prof = (n, extra) => ({ displayName: n, username: n, bio: '', color: '#8a2be2', createdAt: Timestamp.now(), welcomed: true, ...extra });
await env.withSecurityRulesDisabled(async (c) => {
  const f = c.firestore();
  await setDoc(doc(f, 'users', 'ann'), prof('ann', { birthY: 2000, birthM: 1 }));     // 13+
  await setDoc(doc(f, 'users', 'kid'), prof('kid', { birthY: 2018, birthM: 1 }));     // under 13
  await setDoc(doc(f, 'users', 'nob'), prof('nob'));                                  // no birthday
  await setDoc(doc(f, 'users', 'flg'), prof('flg', { birthY: 2000, birthM: 1 }));     // 13+ but flagged
  await setDoc(doc(f, 'underage', 'flg'), { by: 'mod', reason: 'x', at: Timestamp.now() });
  await setDoc(doc(f, 'users/kid/fcmTokens', 'KKKKKKKKKKKKKKKKKKKK'), { token: 'old-kid-token-xxxxxxxx', label: 'x', tz: '', tzOffset: 0, local: false, updatedAt: Timestamp.now() });
});
const D = 'AbCdEfGhIjKlMnOpQrSt';
const tok = (x = {}) => ({ token: 'fcm-token-' + 'x'.repeat(40), label: 'Android · Chrome', tz: 'America/New_York', tzOffset: 300, local: false, updatedAt: serverTimestamp(), ...x });
const A = db('ann');
await ok('13+ saves a plain token (old app shape)', assertSucceeds(setDoc(doc(A, 'users/ann/fcmTokens', D), tok())));
await ok('13+ saves a token with day/gift/streak', assertSucceeds(setDoc(doc(A, 'users/ann/fcmTokens', D), tok({ day: '2026-12-10', gift: '2026-12-10', streak: 4 }))));
await ok('empty gift is fine', assertSucceeds(setDoc(doc(A, 'users/ann/fcmTokens', D), tok({ day: '2026-12-10', gift: '', streak: 0 }))));
await ok('bad day format refused', assertFails(setDoc(doc(A, 'users/ann/fcmTokens', D), tok({ day: 'tomorrow' }))));
await ok('negative streak refused', assertFails(setDoc(doc(A, 'users/ann/fcmTokens', D), tok({ streak: -1 }))));
await ok('huge streak refused', assertFails(setDoc(doc(A, 'users/ann/fcmTokens', D), tok({ streak: 100001 }))));
await ok('string streak refused', assertFails(setDoc(doc(A, 'users/ann/fcmTokens', D), tok({ streak: '4' }))));
await ok('extra fields refused', assertFails(setDoc(doc(A, 'users/ann/fcmTokens', D), tok({ email: 'a@b.c' }))));
await ok('client time refused', assertFails(setDoc(doc(A, 'users/ann/fcmTokens', D), tok({ updatedAt: Timestamp.now() }))));
await ok('another user cannot write my token', assertFails(setDoc(doc(db('nob'), 'users/ann/fcmTokens', 'ZZZZZZZZZZZZZZZZZZZZ'), tok())));
await ok('another user cannot read my token', assertFails(getDoc(doc(db('kid'), 'users/ann/fcmTokens', D))));
await ok('under 13 cannot save a token', assertFails(setDoc(doc(db('kid'), 'users/kid/fcmTokens', D), tok())));
await ok('no birthday cannot save a token', assertFails(setDoc(doc(db('nob'), 'users/nob/fcmTokens', D), tok())));
await ok('flagged account cannot save a token', assertFails(setDoc(doc(db('flg'), 'users/flg/fcmTokens', D), tok())));
await ok('under 13 can still delete an old token', assertSucceeds(deleteDoc(doc(db('kid'), 'users/kid/fcmTokens', 'KKKKKKKKKKKKKKKKKKKK'))));
await ok('owner deletes own token', assertSucceeds(deleteDoc(doc(A, 'users/ann/fcmTokens', D))));
await ok('push prefs still save', assertSucceeds(setDoc(doc(A, 'users/ann/prefs/push'), { enabled: true, invite: true, turn: true, house: true, daily: true, announce: true, updatedAt: serverTimestamp() })));
await ok('quota stays server-only', assertFails(setDoc(doc(A, 'users/ann/pushQuota/state'), { day: '2026-12-10', n: 0, lastDaily: '' })));
console.log(`\n${pass} passed, ${fail} failed`);
await env.cleanup();
process.exit(fail ? 1 : 0);
