// Kemy Rewards page (#/rewards): daily gift streak, 3 daily challenges, this week's top players,
// unlockables and friend invites. Loads only on this route. Real Star Coins / Diamonds go through the
// existing server-capped wallets (no new database rules). No outside links anywhere on this page.
// Written by Lone Keem.
import { load, save, dayStr, giftFor, GIFTS, nextStreak, liveStreak, giftReady, todays, chDone, TIERS, CH_BONUS_DIA, weeklyFor, wkDone, WK_COINS, WK_DIA, WK_FB,
  INVITE_DIA, WELCOME_DIA, UNLOCKS, needText, progressOf, met, UID_KEY } from './state.js';
import { track, confetti } from './track.js';
import { doc, getDoc, getDocs, collection, query, where, orderBy, limit } from '../fsq.js';

const INVITE_WINDOW = 14 * 864e5, INVITE_MAX = 20;
// Optional reminders (js/push.js, already loaded for signed-in players): refresh the streak on this
// device's token and maybe offer reminders once. Never throws.
const juice = (n) => import('../juice.js').then((m) => m.play(n)).catch(() => {});
const push = (fn) => import('../push.js').then(fn).catch(() => {});
export function loadCss() {
  if (document.getElementById('rt-css')) return;
  const l = document.createElement('link'); l.id = 'rt-css'; l.rel = 'stylesheet'; l.href = 'css/retention.css?v=2'; document.head.appendChild(l);
}
const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const ms = (t) => (t && t.toMillis ? t.toMillis() : 0);

// ---------------------------------------------------------------- diamond delivery (queued, survives reloads)
// Diamonds are saved one reward at a time (the rules space Diamond rewards 45 s apart), so rewards wait in d.pend.
let delivering = null;
export function deliver(ctx, uid) {
  if (delivering) return delivering;
  delivering = (async () => {
    for (let tries = 0; tries < 4; tries++) {
      const d = load(uid); if (!(d.pend > 0)) return;
      try {
        const { createDiamonds } = await import('../pals/armory.js');
        const w = createDiamonds(ctx.db, uid); const cur = await w.get(true);
        if (cur && cur.admin) { const d2 = load(uid); d2.pend = 0; save(uid, d2); return; } // ∞ wallet: nothing to add
        const got = await w.earnRun(d.pend);
        const d2 = load(uid); d2.pend = Math.max(0, d2.pend - got); save(uid, d2);
        if (!got) return; // today's Diamond cap is full: the rest waits for tomorrow
      } catch (e) { console.warn('rewards diamonds', e && (e.code || e.message)); await new Promise((r) => setTimeout(r, 47000)); }
    }
  })().finally(() => { delivering = null; });
  return delivering;
}
function addPend(uid, n) { const d = load(uid); d.pend = (d.pend || 0) + n; save(uid, d); }
async function coins(ctx, uid, src, n) {
  try { const { createEconomy } = await import('../pals/economy.js'); return await createEconomy(ctx.db, uid).earn(src, n); } catch { return 0; }
}

// ---------------------------------------------------------------- weekly boards (existing scoreboard data)
const BOARDS = [['rush', '🚙 Hill Rush'], ['quest', '🫧 Bubble Quest'], ['trivia', '❓ Studio Trivia']];
async function weekTop(ctx, game) {
  const { weekId } = await import('../leaderboard.js');
  const s = await getDocs(query(collection(ctx.db, 'leaderboard'), where('game', '==', game), where('wk', '==', weekId()), orderBy('wkScore', 'desc'), limit(3)));
  return s.docs.map((x) => x.data()).filter((r) => r.wkScore > 0);
}

// ---------------------------------------------------------------- invites
// Your code is your username. A new player (first 14 days) types it here: that sends you a friend request
// and gives them a welcome gift. When your client sees a friend request from a player who joined at most
// 14 days before sending it, you get the invite reward (once per player, up to 20). 13+ only, like friend requests.
async function checkInvites(ctx, uid) {
  const d = load(uid); if (d.invites >= INVITE_MAX) return 0;
  const s = await getDocs(query(collection(ctx.db, 'friendreq'), where('to', '==', uid), limit(50)));
  let n = 0;
  for (const r of s.docs) {
    const x = r.data(); if (!x.from || d.paid.includes(x.from) || (x.status !== 'pending' && x.status !== 'accepted')) continue;
    try {
      const u = await getDoc(doc(ctx.db, 'users', x.from)); if (!u.exists()) continue;
      const joined = ms(u.data().createdAt), at = ms(x.at);
      if (!joined || !at || at - joined > INVITE_WINDOW || at < joined) continue;
      const d2 = load(uid); if (d2.paid.includes(x.from) || d2.invites >= INVITE_MAX) continue;
      d2.paid.push(x.from); d2.invites += 1; d2.pend = (d2.pend || 0) + INVITE_DIA; save(uid, d2); n++;
    } catch { /* skip this one */ }
  }
  return n;
}

// ---------------------------------------------------------------- page
export async function page(main, ctx) {
  const { S, esc, toast } = ctx; loadCss();
  const uid = S.user && S.user.uid;
  if (!uid || !S.profile) {
    main.innerHTML = `<section class="rt-page"><h1>🎁 Rewards</h1><div class="rt-card"><p>Log in to open a free gift every day, finish daily challenges for bonus stars, and unlock car paints, Pal outfits and house decorations.</p><a class="btn" href="#/login?next=%23%2Frewards">Log in</a></div></section>`;
    return;
  }
  try { localStorage.setItem(UID_KEY, uid); } catch { /* ok */ }
  const kid = ctx.limited ? ctx.limited() : false;
  const created = ms(S.profile.createdAt);
  const render = () => {
    const d = load(uid); const ready = giftReady(d), ns = nextStreak(d), live = liveStreak(d);
    const dayIdx = ready ? Math.min(ns, 7) : Math.min(live || 1, 7);
    const track = GIFTS.map((g, i) => { const n = i + 1, done = ready ? n < dayIdx : n <= dayIdx, now = ready && n === dayIdx;
      return `<li class="${done ? 'done' : ''} ${now ? 'now' : ''}"><small>Day ${n}${n === 7 ? '+' : ''}</small><b>💎${g}</b>${done ? '<i aria-label="opened">✓</i>' : ''}</li>`; }).join('');
    const chs = todays(d.ch.day); const allDone = chs.every((c) => d.ch.claimed.includes(c.id));
    const fmtV = (c, v) => (c.unit === 's' && c.div === 1 ? `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}` : c.div > 1 ? (v / c.div).toFixed(1) : fmt(v));
    const bar = (c, p) => `<span class="rt-bar" role="progressbar" aria-label="${esc(c.name)}" aria-valuemin="0" aria-valuemax="${c.goal}" aria-valuenow="${p}"><s style="width:${Math.round((100 * p) / c.goal)}%"></s></span><small>${fmtV(c, p)} / ${fmtV(c, c.goal)}${c.unit && c.unit !== 's' ? ' ' + c.unit : c.unit === 's' && c.div > 1 ? ' s' : ''}</small>`;
    const rewardTxt = (t) => `⭐${t.coins}${t.dia ? ' +💎' + t.dia : ''}`;
    const chRows = chs.map((c) => { const p = Math.min(d.ch.prog[c.id] || 0, c.goal), done = chDone(d, c), got = d.ch.claimed.includes(c.id), t = TIERS[c.tier];
      return `<li class="rt-ch ${got ? 'got' : done ? 'ready' : ''}" style="--tc:${t.color}"><span class="rt-ic" aria-hidden="true">${c.icon}</span><span class="rt-chm"><span class="rt-tier">${t.name} · ${rewardTxt(t)}</span><b>${esc(c.name)}</b><span class="rt-sub">${esc(c.text)}</span>${bar(c, p)}</span>
        ${got ? '<span class="rt-got">✓ Done</span>' : done ? `<button type="button" class="btn btn-sm rt-claim" data-claim="${c.id}">Claim</button>` : `<a class="btn btn-sm btn-ghost" href="${c.href}">Go</a>`}</li>`; }).join('');
    const wc = weeklyFor(d.wk.id), wp = Math.min(d.wk.n, wc.goal), wdone = wkDone(d);
    const wkRow = `<li class="rt-ch rt-wk ${d.wk.claimed ? 'got' : wdone ? 'ready' : ''}" style="--tc:#ff5fb0"><span class="rt-ic" aria-hidden="true">${wc.icon}</span><span class="rt-chm"><span class="rt-tier">Weekly · ⭐${WK_COINS} +💎${WK_DIA}</span><b>${esc(wc.name)}</b><span class="rt-sub">${esc(wc.text)}</span>${bar(wc, wp)}</span>
        ${d.wk.claimed ? '<span class="rt-got">✓ Done</span>' : wdone ? '<button type="button" class="btn btn-sm rt-claim" data-wclaim="1">Claim</button>' : `<a class="btn btn-sm btn-ghost" href="${wc.href}">Go</a>`}</li>`;
    const unl = UNLOCKS.map((u) => { const ok = met(d, u.need), [a, b] = progressOf(d, u.need);
      const where = u.kind === 'car' ? 'Hill Rush → Garage → Paint' : u.kind === 'outfit' ? 'Pal Shop → Clothes' : 'Your house → Decorate';
      return `<li class="rt-un ${ok ? 'ok' : ''}"><span class="rt-ic" aria-hidden="true">${ok ? u.icon : '🔒'}</span><span><b>${esc(u.name)}</b><small>${ok ? 'Unlocked! Find it in ' + where : esc(needText(u.need)) + ` (${a}/${b})`}</small></span></li>`; }).join('');
    const newbie = created && Date.now() - created < INVITE_WINDOW;
    const inv = kid ? `<div class="rt-card"><h2>💌 Invite friends</h2><p class="muted small">Friend invites open when your account is 13 or older, like friend requests.</p></div>`
      : `<div class="rt-card"><h2>💌 Invite friends</h2><p class="small">Tell a friend your invite code. When they join Kemy and type it in, you get <b>💎${INVITE_DIA}</b> and they get <b>💎${WELCOME_DIA}</b>.</p>
        <div class="rt-code"><span>Your code</span><b id="rt-mycode">${esc(S.profile.username || '')}</b><button type="button" class="btn btn-sm btn-ghost" id="rt-copy">Copy</button></div>
        <p class="small muted">Friends invited: <b>${d.invites}</b>${d.invites >= INVITE_MAX ? ' (max reached)' : ''}</p>
        ${newbie && !d.redeemed ? `<form class="rt-redeem" id="rt-redeem"><label for="rt-code-in" class="small">New here? Type the code a friend gave you:</label><div><input id="rt-code-in" maxlength="21" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="friend’s code"><button class="btn btn-sm" type="submit">Use code</button></div></form>` : ''}
        ${d.redeemed ? `<p class="small muted">You joined with @${esc(d.redeemed)}’s code 💜</p>` : ''}</div>`;
    main.innerHTML = `<section class="rt-page">
      <div class="rt-head"><h1>🎁 Rewards</h1><a class="btn btn-sm btn-ghost" href="#/games">Games</a></div>
      <div class="rt-card rt-gift"><h2>Daily gift <span class="rt-streak">${live ? `🔥 ${live}-day streak` : '🔥 Start your streak'}</span></h2>
        <ol class="rt-days">${track}</ol>
        ${ready ? `<button type="button" class="btn btn-block rt-open" id="rt-open">🎁 Open today’s gift: 💎${giftFor(ns)}</button>` : `<p class="rt-wait">✓ Opened today. Come back tomorrow for 💎${giftFor(live + 1)}!</p>`}
        <p class="small muted">Come back every day to grow your gift. Miss a day and it starts again at Day 1.${d.pend > 0 ? ` <span class="rt-pend">💎${d.pend} on the way to your wallet…</span>` : ''}</p></div>
      <div class="rt-card"><h2>Today’s challenges</h2><ul class="rt-chs">${chRows}</ul>
        <p class="rt-bonus ${allDone ? 'got' : ''}">${d.ch.bonus ? '✓ All 3 done today: bonus 💎' + CH_BONUS_DIA + ' collected!' : `Finish all 3 for a bonus 💎${CH_BONUS_DIA}`}</p>
        <p class="small muted">One easy, one medium and one hard, new every day. Finished so far: <b>${d.chTotal}</b></p></div>
      <div class="rt-card"><h2>🏅 Weekly challenge</h2><ul class="rt-chs">${wkRow}</ul><p class="small muted">Adds up all week and starts fresh every Monday. Harder challenges pay more.</p></div>
      <div class="rt-card"><h2>🏆 This week’s top players</h2><div class="rt-boards">${BOARDS.map(([g, n]) => `<div class="rt-board" data-board="${g}"><h3>${n}</h3><ol><li class="muted small">Loading…</li></ol><a class="small" href="#/scores/${g}?tab=week">Full board ›</a></div>`).join('')}</div>
        <p class="small muted">Boards reset every Monday. Win games this week to climb.</p></div>
      <div class="rt-card"><h2>✨ Unlockables</h2><p class="small muted">Earned by playing: car paints for Hill Rush, Pal outfits and house decorations.</p><ul class="rt-uns">${unl}</ul></div>
      ${inv}
      <p class="rt-foot"><button type="button" class="btn btn-sm btn-ghost" id="rt-tour">Show the Kemy tour again</button></p></section>`;
    wire(); boards();
  };
  const wire = () => {
    const $ = (s) => main.querySelector(s);
    const open = $('#rt-open'); if (open) open.onclick = async () => {
      open.disabled = true; const d = load(uid); if (!giftReady(d)) return render();
      const s = nextStreak(d), g = giftFor(s);
      d.streak = s; d.best = Math.max(d.best, s); d.last = dayStr(); d.gifts += 1; d.pend = (d.pend || 0) + g; save(uid, d);
      toast(`🎁 Day ${s} gift: +💎${g}!`); juice('unlock'); track('gift'); render(); open.disabled = false;
      push((m) => { m.touch(); m.maybeNudge('gift'); });
      coins(ctx, uid, 'daily', 50).then((c) => { if (c) toast(`Daily bonus: +${c} Star Coins ★`); });
      try { localStorage.setItem('kemy-coins-day-' + uid, new Date().toDateString()); } catch { /* ok */ }
      deliver(ctx, uid).then(() => { if (document.body.contains(main.querySelector('.rt-page'))) render(); });
    };
    main.querySelectorAll('[data-claim]').forEach((b) => b.onclick = async () => {
      b.disabled = true; const id = b.dataset.claim; const d = load(uid); const c = todays(d.ch.day).find((x) => x.id === id);
      if (!c || !chDone(d, c) || d.ch.claimed.includes(id)) return render();
      d.ch.claimed.push(id); d.chTotal += 1; save(uid, d); const t = TIERS[c.tier]; confetti(18); juice('coin');
      const got = await coins(ctx, uid, 'win', t.coins);
      if (got) { toast(`${c.name}: +${got} Star Coins ★${t.dia ? ' and +💎' + t.dia : ''}`); if (t.dia) addPend(uid, t.dia); } else { addPend(uid, t.fb); toast(`${c.name}: +💎${t.fb} (today’s Star Coins are maxed)`); }
      track('chal');
      push((m) => m.maybeNudge('chal'));
      const d2 = load(uid); if (!d2.ch.bonus && todays(d2.ch.day).every((x) => d2.ch.claimed.includes(x.id))) { d2.ch.bonus = true; d2.pend = (d2.pend || 0) + CH_BONUS_DIA; save(uid, d2); toast(`All 3 done! Bonus +💎${CH_BONUS_DIA} 🎉`); confetti(32); }
      render(); deliver(ctx, uid).then(() => { if (document.body.contains(main.querySelector('.rt-page'))) render(); });
    });
    const wb = $('[data-wclaim]'); if (wb) wb.onclick = async () => {
      wb.disabled = true; const d = load(uid); if (!wkDone(d) || d.wk.claimed) return render();
      d.wk.claimed = true; d.pend = (d.pend || 0) + WK_DIA; save(uid, d); confetti(40); juice('unlock');
      const got = await coins(ctx, uid, 'win', WK_COINS); if (!got) addPend(uid, WK_FB);
      toast(`Weekly challenge done! +💎${WK_DIA}${got ? ' and +' + got + ' Star Coins ★' : ' and +💎' + WK_FB + ' more'} 🏅`);
      render(); deliver(ctx, uid).then(() => { if (document.body.contains(main.querySelector('.rt-page'))) render(); });
    };
    const cp = $('#rt-copy'); if (cp) cp.onclick = async () => { const t = S.profile.username || ''; try { await navigator.clipboard.writeText(t); toast('Code copied'); } catch { toast('Your code: ' + t); } };
    const f = $('#rt-redeem'); if (f) f.onsubmit = async (e) => {
      e.preventDefault(); const btn = f.querySelector('button'); const raw = f.querySelector('input').value.trim().toLowerCase().replace(/^@/, '');
      if (!/^[a-z0-9_.]{3,20}$/.test(raw)) return toast('That code doesn’t look right. It’s your friend’s username.');
      if (raw === (S.profile.username || '').toLowerCase()) return toast('That’s your own code! Give it to a friend.');
      btn.disabled = true;
      try {
        const u = await getDoc(doc(ctx.db, 'usernames', raw)); const fuid = u.exists() && u.data().uid;
        if (!fuid) { btn.disabled = false; return toast('No player has that code. Check the spelling.'); }
        const p = await getDoc(doc(ctx.db, 'users', fuid)); const name = p.exists() ? p.data().displayName : raw;
        const fr = await import('../friends.js'); await fr.send(fuid, name, raw);
        const r = await getDoc(doc(ctx.db, 'friendreq', uid + '_' + fuid)).catch(() => null);
        const ok = (r && r.exists() && r.data().from === uid) || fr.state(fuid) === 'friends';
        if (!ok) { btn.disabled = false; return; } // friends.js already said why
        const d = load(uid); if (!d.redeemed) { d.redeemed = raw; d.pend = (d.pend || 0) + WELCOME_DIA; save(uid, d); toast(`Welcome gift: +💎${WELCOME_DIA}! Your friend gets a gift too.`); }
        render(); deliver(ctx, uid).then(() => { if (document.body.contains(main.querySelector('.rt-page'))) render(); });
      } catch (er) { btn.disabled = false; toast(ctx.friendlyError ? ctx.friendlyError(er) : 'Couldn’t use that code right now.'); }
    };
    const tr = $('#rt-tour'); if (tr) tr.onclick = () => import('./tour.js').then((m) => m.startTour({ force: true })).catch(() => {});
  };
  const boardCache = boards.cache || (boards.cache = new Map());
  async function boards() {
    for (const [g] of BOARDS) {
      const box = main.querySelector(`[data-board="${g}"] ol`); if (!box) continue;
      const hit = boardCache.get(g); let rows = hit && Date.now() - hit.at < 120000 ? hit.rows : null;
      if (!rows) { try { rows = await weekTop(ctx, g); boardCache.set(g, { at: Date.now(), rows }); } catch { rows = null; } }
      const b2 = main.querySelector(`[data-board="${g}"] ol`); if (!b2) return;
      b2.innerHTML = rows === null ? '<li class="muted small">Couldn’t load right now.</li>' : rows.length ? rows.map((r, i) => `<li class="${r.uid === uid ? 'me' : ''}"><span>${['🥇', '🥈', '🥉'][i]}</span><b>${esc(r.name || 'Player')}</b><em>${fmt(r.wkScore)}${g === 'quest' ? '★' : ' pts'}</em></li>`).join('') : '<li class="muted small">No scores yet this week. Be first!</li>';
    }
  }
  render();
  // background: deliver anything still pending, and look for friends who joined with your code
  deliver(ctx, uid).then(() => { if (main.querySelector('.rt-page')) render(); }).catch(() => {});
  if (!kid) checkInvites(ctx, uid).then((n) => { if (n) { toast(`💌 ${n} friend${n > 1 ? 's' : ''} joined with your code! +💎${n * INVITE_DIA}`); render(); deliver(ctx, uid).then(() => { if (main.querySelector('.rt-page')) render(); }); } }).catch((e) => console.warn('invites', e && (e.code || e.message)));
}
