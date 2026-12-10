// Studio Trivia: a 2-8 player party quiz in a room with a code (or solo vs computer players).
// The room host's client is the quiz master: it picks questions, reads answers when the timer
// ends, scores by speed (500 for right + up to 500 for fast) and advances rounds.
import { shuffle } from './cards.js';
import { isBot, tsMs } from './net.js';
import { normLevel, botPlayer, seatName, triviaRoll, fillToggleHtml, wireFill, fillBots, whenOffer, stopOffer, offerHtml, lastLevel, onlyBots } from './bots.js';
import { syncPlates } from './plates.js';

const ROUNDS = 10, ROUND_S = 15, REVEAL_MS = 4200;
let BANK = null;
async function bank() {
  if (!BANK) BANK = fetch(new URL('./questions.json', import.meta.url)).then((r) => r.json()).then((j) => j.questions);
  return BANK;
}
const order = (seedKey) => shuffle([0, 1, 2, 3], seedKey);
const pickQs = (n) => shuffle([...Array(150).keys()], String(Math.random())).slice(0, n);
const pointsFor = (ms) => 500 + Math.max(0, Math.round(500 * (1 - ms / (ROUND_S * 1000))));

export function createTrivia(ctx) {
  const { S, db, main, esc, $, toast, friendlyError, requireAuth, stale, ui } = ctx;
  const { net } = ui;
  let cssP = null;

  // The game-show look lives in css/trivia.css. It loads only when a quiz opens (not at app start),
  // and the quiz waits for it so the first question never flashes unstyled.
  function loadCss() {
    if (cssP) return cssP;
    cssP = new Promise((res) => {
      if (document.getElementById('trivia-css')) return res();
      const l = document.createElement('link'); l.id = 'trivia-css'; l.rel = 'stylesheet'; l.href = 'css/trivia.css?v=1';
      l.onload = l.onerror = () => res(); setTimeout(res, 2500); document.head.appendChild(l);
    });
    return cssP;
  }
  function frame(title, back) {
    reset();
    ui.shell(esc(title), `<div class="tg-wrap"><div class="tv tg" id="tv"><div class="g-fx"></div><div id="tv-body"></div></div><div class="tg-dock">${ui.emoteBar()}<div class="g-actions" id="g-actions"></div></div></div>`, back);
  }
  const letters = ['A', 'B', 'C', 'D'];
  const CATS = { Movies: ['🎬', 'movies'], Music: ['🎵', 'music'], General: ['🌟', 'general'] };
  const catOf = (c) => CATS[c] || ['❓', 'general'];
  const rankOf = (players, scores, gained = {}) => players.map((p, i) => ({ ...p, i, s: scores[p.uid] || 0, g: gained[p.uid] || 0 })).sort((a, b) => b.s - a.s || a.i - b.i);
  const isMine = (r) => r.uid === ui.myUid() || r.me;
  function scoreList(players, scores, gained = {}) {
    return `<ol class="tg-list">${rankOf(players, scores, gained).map((r, i) => `<li class="${isMine(r) ? 'me' : ''}"><span class="tg-rk r${i}">${i + 1}</span>${ui.chip(r)}<span class="tg-pts"><b>${r.s}</b>${r.g ? `<i>+${r.g}</i>` : ''}</span></li>`).join('')}</ol>`;
  }

  // One run of the quiz on this screen: streak, results so far, the live scoreboard and its timers.
  let quiz = null, run = null;
  function reset() {
    if (run) { clearInterval(run.clockT); clearTimeout(run.flashT); run.tw.forEach((t) => cancelAnimationFrame(t)); }
    run = { streak: 0, best: 0, right: 0, fast: 0, hist: [], settled: -1, tick: '', clockT: 0, flashT: 0, els: {}, shown: {}, tw: new Map() };
    quiz = null;
  }
  const sec = (v) => Math.max(0, Math.ceil((v.deadline - Date.now()) / 1000));
  // Big circular timer: green, then amber, then red with a pulse and a tick in the last 5 seconds.
  function tickClock() {
    clearInterval(run.clockT);
    const step = () => {
      const clock = $('#tv-clock'), tm = $('#tg-timer');
      if (!clock || !clock.isConnected || !quiz || quiz.phase === 'reveal') { clearInterval(run.clockT); return; }
      const v = quiz, left = Math.max(0, v.deadline - Date.now()), s = Math.ceil(left / 1000);
      const label = String(s); if (clock.textContent !== label) clock.textContent = label;
      const st = s <= 5 ? 'low' : s <= 10 ? 'mid' : 'ok';
      if (tm.dataset.t !== st) tm.dataset.t = st;
      const tk = v.round + ':' + s;
      if (s <= 5 && s > 0 && v.picked == null && run.tick !== tk) { run.tick = tk; ui.sfx.play('tick'); }
      if (left <= 0) clearInterval(run.clockT);
    };
    step(); run.clockT = setInterval(step, 200);
  }
  // Scoreboard: avatars with scores that count up, and a short slide when the ranking changes.
  function tween(el, from, to) {
    const old = run.tw.get(el); if (old) cancelAnimationFrame(old);
    const t0 = performance.now(), dur = 650;
    const f = (t) => {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = String(Math.round(from + (to - from) * e));
      if (k < 1 && el.isConnected) run.tw.set(el, requestAnimationFrame(f)); else { el.textContent = String(to); run.tw.delete(el); }
    };
    run.tw.set(el, requestAnimationFrame(f));
  }
  function board(v, reveal) {
    const host = $('#tv-plates'); if (!host) return;
    const rows = rankOf(v.players, v.scores || {}, reveal ? v.gained : {});
    const keyOf = (r) => r.uid || ('p' + r.i);
    if (!host.firstChild || host.dataset.n !== String(rows.length)) {
      host.dataset.n = String(rows.length); run.els = {}; run.shown = {};
      host.innerHTML = rows.map((r) => `<div class="tg-pl" data-u="${esc(keyOf(r))}">${ui.chip(r)}<span class="tg-rkb"></span><b class="tg-ps">0</b><i class="tg-pg"></i></div>`).join('');
      host.querySelectorAll('.tg-pl').forEach((el) => { run.els[el.dataset.u] = el; });
    }
    const first = {};
    for (const r of rows) first[keyOf(r)] = run.els[keyOf(r)].getBoundingClientRect();
    rows.forEach((r, i) => {
      const k = keyOf(r), el = run.els[k], ps = el.querySelector('.tg-ps'), pg = el.querySelector('.tg-pg'), rk = el.querySelector('.tg-rkb');
      el.className = 'tg-pl' + (isMine(r) ? ' me' : '') + (i === 0 && r.s > 0 ? ' lead' : '');
      if (rk.textContent !== String(i + 1)) rk.textContent = String(i + 1);
      const from = run.shown[k] == null ? r.s : run.shown[k];
      if (from !== r.s) tween(ps, from, r.s); else if (ps.textContent !== String(r.s)) ps.textContent = String(r.s);
      run.shown[k] = r.s;
      if (reveal && r.g) { pg.textContent = '+' + r.g; pg.classList.remove('go'); void pg.offsetWidth; pg.classList.add('go'); } else if (!reveal && pg.classList.contains('go')) pg.classList.remove('go');
    });
    rows.forEach((r) => host.appendChild(run.els[keyOf(r)]));
    // FLIP: slide each card from its old spot to the new one (transform only, so it stays smooth)
    for (const r of rows) {
      const el = run.els[keyOf(r)], b = el.getBoundingClientRect(), a = first[keyOf(r)];
      const dx = a.left - b.left, dy = a.top - b.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      el.style.transition = 'none'; el.style.transform = `translate(${dx}px,${dy}px)`;
      requestAnimationFrame(() => requestAnimationFrame(() => { el.style.transition = 'transform .55s cubic-bezier(.2,.9,.3,1.1)'; el.style.transform = ''; }));
    }
  }
  // Between questions: the ranking flashes over the question for a moment.
  function flash(v, qwrap) {
    const play = qwrap.querySelector('.tg-play'); if (!play || play.querySelector('.tg-lb')) return;
    const rows = rankOf(v.players, v.scores || {}, v.gained);
    play.insertAdjacentHTML('beforeend', `<div class="tg-lb${rows.length > 5 ? ' many' : ''}"><div class="tg-lb-h">🏆 Leaderboard</div><ol>${rows.map((r, i) => `<li class="${isMine(r) ? 'me' : ''}" style="--i:${i}"><span class="tg-rk r${i}">${i + 1}</span>${ui.chip(r)}<span class="tg-pts"><b>${r.s}</b>${r.g ? `<i>+${r.g}</i>` : ''}</span></li>`).join('')}</ol></div>`);
  }
  // Runs once per question when the answer is shown: streak, result dots, flying points, banner.
  function settle(v, qwrap) {
    run.settled = v.round;
    const mine = (v.gained && (v.gained[ui.myUid() || 'me'] || v.gained.me)) || 0;
    const ok = v.picked === 0, miss = v.picked == null;
    const had = run.streak;
    run.hist[v.round] = ok ? 'r' : miss ? 'n' : 'w';
    if (ok) { run.streak++; run.right++; run.best = Math.max(run.best, run.streak); if (mine - 500 >= 250) run.fast++; } else run.streak = 0;
    const pip = qwrap.querySelector(`[data-pip="${v.round}"]`); if (pip) pip.className = 'on ' + run.hist[v.round];
    const sk = qwrap.querySelector('#tg-streak');
    if (sk) {
      if (run.streak >= 2) { sk.hidden = false; sk.className = 'tg-streak hot s' + Math.min(run.streak, 5); sk.innerHTML = `<span class="tg-fl">🔥</span><b>${run.streak}</b>`; if (run.streak >= 3) ui.sfx.play('star'); }
      else if (had >= 2) { sk.hidden = false; sk.className = 'tg-streak out'; sk.innerHTML = `<span class="tg-fl">💨</span><b>${had}</b>`; }
    }
    const tm = qwrap.querySelector('#tg-timer'), clock = qwrap.querySelector('#tv-clock');
    if (tm) { tm.dataset.t = ok ? 'right' : miss ? 'none' : 'wrong'; if (clock) clock.textContent = ok ? '✓' : miss ? '⏰' : '✗'; }
    const play = qwrap.querySelector('.tg-play');
    if (play) {
      const bonus = Math.max(0, mine - 500);
      if (ok) play.insertAdjacentHTML('beforeend', `<div class="tg-fly"><b>+${mine}</b><small>${bonus ? `⚡ +${bonus} speed bonus` : 'Correct!'}</small></div>`);
      setTimeout(() => qwrap.querySelector('.tg-fly')?.remove(), 2000);
    }
    const rev = $('#tv-reveal');
    if (rev) {
      const right = esc(v.q.a[0]);
      rev.className = 'tg-rev ' + (ok ? 'ok' : 'no');
      rev.innerHTML = ok ? `<b>🎉 Correct!</b>${run.streak >= 2 ? ` <span>${run.streak} in a row</span>` : ''}` : `<b>${miss ? '⏰ Time’s up' : '😬 Not quite'}</b> <span>— it was ${right}</span>`;
    }
    clearTimeout(run.flashT);
    if (v.round < ROUNDS - 1) run.flashT = setTimeout(() => { if (qwrap.isConnected && quiz === v) flash(v, qwrap); }, 1900);
  }
  // Renders one state of the quiz. The question card is rebuilt when the question changes;
  // the scoreboard stays put and only the numbers and order that moved are updated.
  function paint(v, onPick) {
    const box = $('#tv-body'); if (!box) return;
    if (v.phase !== 'q' && v.phase !== 'reveal') return;
    quiz = v;
    const reveal = v.phase === 'reveal';
    if (!box.querySelector('#tg-stage')) {
      box.innerHTML = `<div id="tg-stage"><div id="tv-qwrap"></div></div><div id="tv-reveal" class="tg-rev" aria-live="polite"></div><div id="tv-plates" class="tg-board"></div>`;
      run.els = {}; run.shown = {};
    }
    const qwrap = box.querySelector('#tv-qwrap');
    const qsig = v.round + '|' + v.q.q;
    if (qwrap.dataset.q !== qsig) {
      clearTimeout(run.flashT);
      const [ic, cat] = catOf(v.q.cat);
      const left = Math.max(0, Math.min(ROUND_S, (v.deadline - Date.now()) / 1000));
      const long = v.q.a.some((t) => t.length > 26);
      qwrap.dataset.q = qsig;
      qwrap.innerHTML = `<div class="tg-head"><div class="tg-cat c-${cat}"><span class="tg-cat-ic" aria-hidden="true">${ic}</span><span class="tg-cat-t"><b>${esc(v.q.cat)}</b><small>Question ${v.round + 1} of ${ROUNDS}</small></span></div>
          <div class="tg-streak" id="tg-streak" hidden></div>
          <div class="tg-timer" id="tg-timer" data-t="ok" style="--d:${ROUND_S}s;--del:-${(ROUND_S - left).toFixed(2)}s"><svg viewBox="0 0 64 64" aria-hidden="true"><circle class="bg" cx="32" cy="32" r="27"/><circle class="ring" cx="32" cy="32" r="27" pathLength="100"/></svg><span class="tg-n" id="tv-clock">${Math.ceil(left)}</span></div></div>
        <div class="tg-pips" aria-hidden="true">${Array.from({ length: ROUNDS }, (_, i) => `<i data-pip="${i}" class="${i < v.round ? 'on ' + (run.hist[i] || 'n') : i === v.round ? 'now' : ''}"></i>`).join('')}</div>
        <div class="tg-play"><div class="tg-qcard"><h2 class="tg-q">${esc(v.q.q)}</h2></div>
        <div class="tg-choices${long ? ' long' : ''}">${v.ord.map((ai, k) => `<button class="tg-c c${k}" style="--k:${k}" data-a="${ai}" data-k="${k}"><span class="tg-l">${letters[k]}</span><span class="tg-t">${esc(v.q.a[ai])}</span></button>`).join('')}</div></div>`;
      qwrap.querySelectorAll('[data-a]').forEach((b) => b.onclick = () => { ui.sfx.play('tap'); onPick(+b.dataset.a); });
      if (run.streak >= 2) { const sk = qwrap.querySelector('#tg-streak'); sk.hidden = false; sk.className = 'tg-streak hot s' + Math.min(run.streak, 5); sk.innerHTML = `<span class="tg-fl">🔥</span><b>${run.streak}</b>`; }
    }
    const locked = v.picked != null || reveal;
    qwrap.querySelectorAll('.tg-c').forEach((b) => {
      const ai = +b.dataset.a, k = +b.dataset.k;
      const isRight = reveal && ai === 0, isPick = v.picked === ai;
      const cls = `tg-c c${k}${isPick ? ' picked' : ''}${isRight ? ' right' : ''}${reveal && isPick && ai !== 0 ? ' wrong' : ''}${locked && !isPick && !isRight ? ' dim' : ''}`;
      if (b.className !== cls) b.className = cls;
      if (b.disabled !== locked) b.disabled = locked;
    });
    const rev = $('#tv-reveal');
    if (reveal) {
      if (run.settled !== v.round) settle(v, qwrap);
    } else if (rev) {
      const ft = v.picked != null ? 'Locked in! Waiting for the others…' : 'Faster right answers score more.';
      if (rev.className !== 'tg-rev hint') rev.className = 'tg-rev hint';
      if (rev.textContent !== ft) rev.textContent = ft;
    }
    board(v, reveal);
    tickClock();
  }
  function podium(rows) {
    return `<div class="tgp">${rows.slice(0, 3).map((r, i) => `<div class="tgp-c p${i}"><span class="tgp-crown" aria-hidden="true">${i === 0 ? '👑' : ''}</span>${ui.chip(r)}<b class="tgp-s">${r.s}</b><div class="tgp-blk"><span>${i + 1}</span></div></div>`).join('')}</div>`;
  }
  function final(players, scores, isMe, buttons) {
    const box = $('#tv-body'); if (!box) return;
    clearInterval(run.clockT); clearTimeout(run.flashT); quiz = null;
    const rows = rankOf(players, scores);
    const top = rows[0]; const tie = rows.length > 1 && rows[1].s === top.s;
    const win = !tie && isMe(top);
    const vsBot = players.filter((p) => !isMe(p)).every((p) => isBot(p.uid) || p.bot);
    const title = tie ? 'Draw at the top!' : win ? 'You win!' : `${top.name} wins`, sub = `${top.s} points`;
    box.innerHTML = `<div class="tg-final"><h2>Final scores</h2>${podium(rows)}${scoreList(players, scores)}</div>`;
    const conf = Array.from({ length: 26 }, (_, i) => `<i style="--x:${(i * 37) % 100}%;--dl:${((i * 53) % 90) / 100}s;--c:${['#ffc83d', '#ff6b8f', '#4db8ff', '#5cf0a8', '#b78cff', '#ff8a2a'][i % 6]};--r:${(i * 47) % 360}deg;--w:${6 + (i % 3) * 3}px"></i>`).join('');
    const mine = rows.find(isMe);
    if (run.right) import('../retention/track.js').then((t) => { t.track('trivia-streak', run.best); t.track('trivia-right', run.right); if (run.fast) t.track('trivia-fast', run.fast); if (run.right >= ROUNDS) t.track('trivia-perfect'); }).catch(() => {});
    ui.resultModal({ title, sub, win, vsBot, buttons, pts: (mine || {}).s, cls: 'tgr-result',
      html: `<div class="tgr"><div class="tgr-conf" aria-hidden="true">${conf}</div><div class="tgr-ttl">${win ? '🏆' : tie ? '🤝' : '🎤'}</div><h2>${esc(title)}</h2><p class="tgr-sub">${esc(sub)}</p>${podium(rows)}<p class="tgr-stats"><span>✅ ${run.right}/${ROUNDS} right</span><span>🔥 Best streak ${run.best}</span></p></div>` });
  }

  // ------------------------------------------------------------ vs computer
  async function local(params) {
    const [qsAll] = await Promise.all([bank(), loadCss()]);
    const lvl = normLevel(params.lvl);
    frame('Studio Trivia', '#/games/trivia');
    ui.wireEmotes(main, '', () => '');
    const players = [{ uid: 'me', name: 'You', me: true, bot: false }, ...Array.from({ length: 3 }, (_, i) => ({ ...botPlayer(i, lvl), me: false }))];
    const scores = Object.fromEntries(players.map((p) => [p.uid, 0]));
    const picks = pickQs(ROUNDS); let round = 0, alive = true;
    S.unsubs.push(() => (alive = false));
    $('#g-actions').innerHTML = `<a class="btn btn-sm btn-ghost" href="#/games/trivia">Leave</a>`;
    const playRound = () => {
      if (!alive) return;
      const qi = picks[round], q = qsAll[qi], ord = order('local:' + qi + ':' + round), start = Date.now();
      const ans = {};
      ui.sfx.play('pop');
      const botTimers = players.filter((p) => p.uid !== 'me').map((p) => {
        const roll = triviaRoll(lvl);
        return setTimeout(() => { ans[p.uid] = { choice: roll.choice, ms: roll.ms }; check(); }, roll.ms);
      });
      let done = false;
      const v = { phase: 'q', round, q, ord, picked: null, deadline: start + ROUND_S * 1000, players, scores, gained: {} };
      const check = () => { if (!done && Object.keys(ans).length === players.length) end(); };
      const end = () => {
        if (done || !alive) return; done = true; botTimers.forEach(clearTimeout); clearTimeout(tm);
        const gained = {};
        for (const [uid, a] of Object.entries(ans)) if (a.choice === 0) { gained[uid] = pointsFor(a.ms); scores[uid] += gained[uid]; }
        Object.assign(v, { phase: 'reveal', gained });
        ui.sfx.play(ans.me && ans.me.choice === 0 ? 'right' : 'wrong');
        paint(v, () => {});
        setTimeout(() => {
          if (!alive) return;
          round++;
          if (round < ROUNDS) playRound();
          else {
            const top = Object.entries(scores).sort((a, b) => b[1] - a[1]);
            ui.addCpuResult('trivia', top[0][0] === 'me' && top[0][1] !== top[1][1] ? 'w' : top[0][1] === scores.me ? 'd' : 'l');
            final(players, scores, (r) => r.uid === 'me', [{ label: 'Play again', onClick: () => local(params) }, { label: 'Back to games', href: '#/games' }]);
          }
        }, REVEAL_MS);
      };
      const tm = setTimeout(end, ROUND_S * 1000);
      paint(v, (choice) => { ans.me = { choice, ms: Date.now() - start }; v.picked = choice; paint(v, () => {}); check(); });
    };
    playRound();
  }

  // ------------------------------------------------------------ online room
  async function online(g0, token) {
    const [qsAll] = await Promise.all([bank(), loadCss()]);
    const gid = g0.id;
    let g = g0, stopHb = null, answers = {}, unsubAns = null, hostTimer = 0, lastKey = '', ended = false, autoStart = 0, botPlan = {}, botTimers = [];
    const phaseLeft = () => {
      const start = tsMs(g.phase === 'q' ? g.roundAt : g.updatedAt) || net.serverNow();
      const total = g.phase === 'q' ? (ROUND_S + 1) * 1000 : REVEAL_MS;
      return start + total - net.serverNow();
    };
    async function hostWrite(expect, patch) {
      const ref = net.fs.doc(db, 'games', gid);
      await net.fs.runTransaction(db, async (tx) => {
        const s = await tx.get(ref);
        if (!s.exists()) { const e = new Error('over'); e.code = 'over'; throw e; }
        const cur = s.data();
        if (expect.status && cur.status !== expect.status) { const e = new Error('stale'); e.code = 'stale'; throw e; }
        if (expect.phase && cur.phase !== expect.phase) { const e = new Error('stale'); e.code = 'stale'; throw e; }
        if (expect.round != null && cur.round !== expect.round) { const e = new Error('stale'); e.code = 'stale'; throw e; }
        tx.update(ref, { ...patch, updatedAt: net.fs.serverTimestamp() });
      });
    }
    const me = () => ui.myUid();
    const isHost = () => g.host === me();
    const member = () => g.players.includes(me());
    frame('Studio Trivia', '#/games');
    const names = (uid) => { const i = g.players.indexOf(uid); return i >= 0 ? g.names[i] : 'A fan'; };
    ui.wireEmotes(main, gid, names);
    const players = () => g.players.map((uid, i) => ({ uid, name: g.names[i], uname: g.unames[i], color: g.colors[i] }));
    S.unsubs.push(() => { clearTimeout(hostTimer); clearTimeout(autoStart); botTimers.forEach(clearTimeout); stopOffer(gid); if (stopHb) stopHb(); if (unsubAns) unsubAns(); });

    function lobby() {
      const box = $('#tv-body'); if (!box) return;
      const ps = players();
      const humans = ps.filter((p) => !isBot(p.uid)).length;
      const offer = isHost() && !g.invitee && humans < 2 && whenOffer(gid, () => render());
      const sig = ps.map((p) => p.uid + ':' + p.name).join('|') + '|' + offer + '|' + g.host + '|' + member() + '|' + fillBots() + '|' + humans;
      if (box.dataset.lsig === sig) {
        clearTimeout(autoStart);
        if (isHost() && g.quick && ps.length >= 2) autoStart = setTimeout(() => start(), 12000);
        return;
      }
      box.dataset.lsig = sig;
      box.innerHTML = `<div class="g-room"><p class="muted small">Room code</p><div class="g-roomcode">${esc(gid)}</div>
        <div class="row" style="justify-content:center;gap:8px;flex-wrap:wrap"><button class="btn btn-sm" data-copy-code="${esc(gid)}">📋 Copy code</button><button class="btn btn-sm btn-ghost" id="tv-copy">Copy invite link</button></div>
        <h3>${ps.length} / 8 players</h3><div class="g-seats">${ps.map((p) => ui.chip(p, p.uid === g.host ? 'host' : '')).join('')}</div>
        ${isHost() ? `${fillToggleHtml()}<button class="btn btn-block" id="tv-start">${humans < 2 && !fillBots() ? 'Waiting for a real player' : 'Start the quiz'}</button>${offer ? offerHtml() : ''}${g.quick && humans >= 2 ? '<p class="muted small center">Quick rooms start on their own in a few seconds.</p>' : ''}`
          : member() ? '<p class="muted center">Waiting for the host to start…</p>'
          : ui.signedIn() ? '<button class="btn btn-block" id="tv-join">Join room</button>' : `<a class="btn btn-block" href="#/login?next=${encodeURIComponent('#/game/' + gid)}">Sign in to join</a>`}</div>`;
      $('#tv-copy').onclick = async () => { try { await navigator.clipboard.writeText(ui.link(gid)); toast('Link copied'); } catch { prompt('Copy this link:', ui.link(gid)); } };
      wireFill(box);
      const st = $('#tv-start'); if (st) st.onclick = () => start(false);
      const by = box.querySelector('[data-bot-yes]'); if (by) by.onclick = () => start(true);
      const jn = $('#tv-join'); if (jn) jn.onclick = async () => { jn.disabled = true; try { await net.join(gid); } catch (e) { toast(friendlyError(e)); jn.disabled = false; } };
      clearTimeout(autoStart);
      if (isHost() && g.quick && ps.length >= 2) autoStart = setTimeout(() => start(), 12000);
    }
    async function start(force) {
      if (!isHost() || g.status !== 'waiting') return;
      clearTimeout(autoStart);
      const players = [...g.players], names = [...g.names], unames = [...g.unames], colors = [...g.colors];
      if (force || fillBots()) while (players.length < 4) { const i = players.length; players.push('cpu' + i); names.push(seatName(i)); unames.push(''); colors.push(''); }
      if (players.length < 2) { toast('Waiting for a real player. You can fill empty seats with bots.'); return; }
      try {
        await hostWrite({ status: 'waiting' }, { status: 'active', players, names, unames, colors, round: 0, phase: 'q', qs: pickQs(ROUNDS), roundAt: net.fs.serverTimestamp(), scores: Object.fromEntries(players.map((u) => [u, 0])), reveal: {} });
        g = { ...g, players, names, unames, colors };
        net.leaveQueue('trivia', '', gid);
      } catch (e) { toast(friendlyError(e)); }
    }
    // Host: watch answers, close the round when everyone answered or time is up.
    function hostLoop() {
      if (!isHost() || g.status !== 'active') { if (unsubAns) { unsubAns(); unsubAns = null; } return; }
      if (!unsubAns) unsubAns = net.fs.onSnapshot(net.fs.collection(db, 'games', gid, 'answers'), (qs) => {
        answers = {}; qs.forEach((d) => (answers[d.id] = d.data())); hostCheck();
      }, () => {});
      hostCheck();
    }
    function planBots() {
      if (!isHost() || g.phase !== 'q' || botPlan[g.round]) return;
      botPlan[g.round] = {};
      for (const u of g.players) if (isBot(u)) {
        const roll = triviaRoll(lastLevel());
        botPlan[g.round][u] = { ...roll, ready: false };
        botTimers.push(setTimeout(() => { if (botPlan[g.round] && botPlan[g.round][u]) botPlan[g.round][u].ready = true; hostCheck(); }, roll.ms));
      }
    }
    function hostCheck() {
      clearTimeout(hostTimer);
      if (!isHost() || g.status !== 'active') return;
      if (g.phase === 'q') {
        planBots();
        const humans = g.players.filter((u) => !isBot(u));
        const got = humans.filter((u) => answers[u] && answers[u].round === g.round).length;
        const roundBots = botPlan[g.round] || {};
        const botsDue = g.players.filter(isBot).every((u) => roundBots[u] && roundBots[u].ready);
        const left = phaseLeft();
        if ((got >= humans.length && botsDue) || left <= 0) closeRound();
        else hostTimer = setTimeout(hostCheck, Math.min(left, 1000));
      } else if (g.phase === 'reveal') {
        const left = phaseLeft();
        hostTimer = setTimeout(nextRound, Math.max(0, left));
      }
    }
    async function closeRound() {
      const scores = { ...(g.scores || {}) }, gained = {};
      const r0 = tsMs(g.roundAt);
      for (const u of g.players) {
        const planned = botPlan[g.round] && botPlan[g.round][u];
        const a = isBot(u) ? (planned || triviaRoll(lastLevel())) : answers[u];
        const choice = a && (a.choice != null ? a.choice : null);
        const onRound = isBot(u) || (answers[u] && answers[u].round === g.round);
        if (onRound && choice === 0) { gained[u] = pointsFor(isBot(u) ? a.ms : Math.max(0, tsMs(a.at) - r0)); scores[u] = (scores[u] || 0) + gained[u]; }
      }
      try { await hostWrite({ phase: 'q', round: g.round }, { phase: 'reveal', scores, reveal: { round: g.round, gained } }); } catch (e) { if (!(e && e.code === 'stale')) console.warn(e); }
    }
    async function nextRound() {
      if (g.phase !== 'reveal') return;
      if (g.round + 1 < ROUNDS) {
        try { await hostWrite({ phase: 'reveal', round: g.round }, { round: g.round + 1, phase: 'q', roundAt: net.fs.serverTimestamp(), reveal: {} }); } catch (e) { if (!(e && e.code === 'stale')) console.warn(e); }
      } else {
        const rows = Object.entries(g.scores || {}).sort((a, b) => b[1] - a[1]);
        const tie = rows.length > 1 && rows[0][1] === rows[1][1];
        try { await hostWrite({ phase: 'reveal', round: g.round }, { status: 'done', winnerUid: tie ? 'draw' : rows[0][0], endReason: tie ? 'draw' : 'win' }); iEnded = true; } catch (e) { if (!(e && e.code === 'stale')) console.warn(e); }
      }
    }
    let iEnded = false;
    async function pick(choice) {
      v.picked = choice; paint(v, () => {});
      try { await net.fs.setDoc(net.fs.doc(db, 'games', gid, 'answers', me()), { round: g.round, choice, at: net.fs.serverTimestamp() }); }
      catch (e) { toast('Too late for that one'); }
    }
    let v = {};
    function render() {
      const acts = $('#g-actions');
      if (!acts) return;
      acts.innerHTML = member() && g.status !== 'done' ? `<a class="btn btn-sm btn-ghost" href="#/games">Leave room</a>` : `<a class="btn btn-sm btn-ghost" href="#/games">Games</a>`;
      if (g.status === 'waiting') { lobby(); return; }
      if (g.status === 'done') {
        if (!ended) {
          ended = true; if (stopHb) { stopHb(); stopHb = null; }
          const botGame = onlyBots(g.players, me());
          if (member() && !botGame) setTimeout(() => net.recordResult(g, iEnded), iEnded ? 0 : 2500);
          if (member() && botGame) ui.addCpuResult('trivia', g.winnerUid === me() ? 'w' : g.winnerUid === 'draw' ? 'd' : 'l');
          final(players(), g.scores || {}, (r) => r.uid === me(), [{ label: 'New room', onClick: async () => { try { location.hash = '#/game/' + await net.createGame('trivia', ''); } catch (e) { toast(friendlyError(e)); } } }, { label: 'Back to games', href: '#/games' }]);
        }
        return;
      }
      const key = g.round + ':' + g.phase;
      if (key !== lastKey) {
        lastKey = key;
        const qi = g.qs[g.round], q = qsAll[qi];
        const prevPick = v.round === g.round ? v.picked : null;
        const start = tsMs(g.roundAt) || net.serverNow();
        v = { phase: g.phase, round: g.round, q, ord: order(gid + ':' + qi), picked: prevPick, deadline: Date.now() + (start + ROUND_S * 1000 - net.serverNow()), players: players(), scores: g.scores || {}, gained: (g.reveal && g.reveal.gained) || {} };
        if (g.phase === 'q') { v.picked = null; ui.sfx.play('pop'); }
        if (g.phase === 'reveal') ui.sfx.play(v.picked === 0 ? 'right' : 'wrong');
        paint(v, member() ? pick : () => {});
      }
      hostLoop();
    }
    const unsub = net.watchGame(gid, (ng) => {
      if (!ng) { main.innerHTML = '<div class="empty">This room is gone. <a href="#/games">Games</a></div>'; return; }
      g = ng;
      if (member() && g.status !== 'done' && !stopHb) stopHb = net.heartbeat(gid);
      // Take over as host if the host's heartbeat went quiet.
      if (member() && !isHost() && g.status !== 'done' && g.hb && g.hb[g.host] && Date.now() - tsMs(g.hb[g.host]) > 40000 && g.players.indexOf(me()) === g.players.findIndex((u) => u !== g.host && (!g.hb[u] || Date.now() - tsMs(g.hb[u]) < 40000))) {
        net.fs.updateDoc(net.fs.doc(db, 'games', gid), { host: me(), [`hb.${me()}`]: net.fs.serverTimestamp() }).catch(() => {});
      }
      if (g.status === 'waiting' && ui.signedIn() && !member() && !g.invitee && g.players.length < 8 && !online.tried) { online.tried = true; net.join(gid).catch(() => {}); }
      render();
    }, (e) => toast(friendlyError(e)));
    online.tried = false;
    S.unsubs.push(unsub);
  }
  return { local, online };
}
