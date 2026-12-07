// Mobile / overlap / touch-control test for Kemy's Bubble Quest. No sign-in, no Firebase writes.
// Usage: NODE_PATH=<dir with playwright> CHROME=/usr/bin/google-chrome node tests/kemy-quest/mobile.mjs [baseUrl] [shotDir]
import { playwright, exe, GL } from '../helpers/emu.mjs';
import { mkdirSync } from 'node:fs';
const { chromium, devices } = playwright();
const base = (process.argv[2] || 'http://localhost:8811/').replace(/\/?$/, '/'); const out = process.argv[3] || '/tmp/kq-mobile'; mkdirSync(out, { recursive: true });
let fail = 0; const ok = (n, c, i = '') => { console.log(`${c ? 'ok  ' : 'FAIL'} ${n}${i ? ' (' + i + ')' : ''}`); if (!c) fail++; };
const browser = await chromium.launch({ executablePath: exe(), args: GL });
const errors = [];
async function open(dev, { land = false, desktop = false } = {}) {
  const d = desktop ? { viewport: { width: 1280, height: 720 } } : devices[dev]; const vp = land && !desktop ? { width: d.viewport.height, height: d.viewport.width } : d.viewport;
  const ctx = await browser.newContext({ ...d, viewport: vp, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { localStorage.setItem('kemy-welcome-seen-v1', '1'); if (!sessionStorage.kqI) { localStorage.setItem('kq-settings', JSON.stringify({ muted: true, music: false })); sessionStorage.kqI = 1; } } catch {} });
  const p = await ctx.newPage(); p.on('console', (m) => { if (m.type() === 'error' && !/firestore|firebase|googleapis|gstatic|ERR_|net::|Failed to load resource/i.test(m.text())) errors.push(m.text()); }); p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto(base + 'kemy-quest.html'); await p.waitForFunction(() => window.__kq && __kq.screen === 'title'); await p.waitForTimeout(900);
  return { ctx, p, vp };
}
// every visible floating bar (music, rotate, emote) must not overlap the main content box
// (the rotate button lives inside the map header bar by design, so elements inside the box are skipped)
const overlaps = (p, sel) => p.evaluate((sel) => {
  const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 4 && r.height > 4 && cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0'; };
  const box = document.querySelector(sel); if (!box) return { err: 'no ' + sel }; const b = box.getBoundingClientRect();
  const hit = []; for (const e of document.querySelectorAll('.gm, .gm-radio, #k-rot, .ge-btn, .kq-back')) { if (!vis(e) || box.contains(e)) continue; const r = e.getBoundingClientRect(); if (r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top) hit.push((e.id || e.className).toString().slice(0, 24)); }
  return { hit };
}, sel);
for (const [dev, land] of [['Pixel 7', false], ['Pixel 7', true], ['iPhone 13', false], ['iPhone SE', false], ['iPad Mini', true]]) {
  const tag = `${dev.replace(/ /g, '')}-${land ? 'land' : 'port'}`; const { ctx, p } = await open(dev, { land });
  const hintTxt = await p.evaluate(() => document.querySelector('.kq-keys')?.textContent || '');
  ok(`${tag}: touch hints on phones (no keyboard keys)`, /Stick/.test(hintTxt) && !/Space|Shift|Esc/.test(hintTxt), hintTxt.slice(0, 40));
  let o = await overlaps(p, '.kq-title'); ok(`${tag}: title screen, no floating button covers the title card`, !o.err && o.hit.length === 0, JSON.stringify(o));
  await p.screenshot({ path: `${out}/${tag}-1-title.png` });
  await p.click('text=Play'); await p.waitForFunction(() => __kq.screen === 'map'); await p.waitForTimeout(500);
  o = await overlaps(p, '.kq-panel'); ok(`${tag}: world map, no overlap`, !o.err && o.hit.length === 0, JSON.stringify(o)); await p.screenshot({ path: `${out}/${tag}-2-map.png` });
  await p.click('[data-play="0"]'); await p.waitForFunction(() => __kq.screen === 'play'); await p.waitForTimeout(1800);
  const bars = await p.evaluate(() => [...document.querySelectorAll('.gm, #k-rot, .ge-btn, .gm-radio')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 2 && getComputedStyle(e).display !== 'none'; }).length);
  ok(`${tag}: in game the music bar and floating buttons are out of the way`, bars === 0, `${bars} visible`);
  const geo = await p.evaluate(() => { const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }; return { st: r('.kq-stick'), j: r('.kq-jmp'), b: r('.kq-bub'), c: r('.kq-canvas'), vw: innerWidth, vh: innerHeight }; });
  const ix = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  ok(`${tag}: stick, JUMP and BUBBLE do not overlap each other and fit the screen`, !ix(geo.st, geo.j) && !ix(geo.st, geo.b) && !ix(geo.j, geo.b) && [geo.st, geo.j, geo.b].every((g) => g[0] >= 0 && g[2] <= geo.vw && g[3] <= geo.vh), JSON.stringify([geo.st, geo.j, geo.b].map((g) => g.map(Math.round))));
  if (!land || dev === 'Pixel 7') await p.screenshot({ path: `${out}/${tag}-3-play.png` });
  await ctx.close();
}
// desktop: keyboard hints only
{ const { ctx, p } = await open(null, { desktop: true }); const t = await p.evaluate(() => document.querySelector('.kq-keys')?.textContent || ''); ok('desktop: keyboard hints (arrows, Space, Shift, Esc), no touch stick', /Space/.test(t) && /Shift/.test(t) && !/Stick/.test(t), t.slice(0, 50));
  await p.screenshot({ path: `${out}/desktop-1-title.png` }); await ctx.close(); }
// real multi-touch on a phone: stick + JUMP + BUBBLE at the same time
{ const { ctx, p, vp } = await open('Pixel 7', { land: true }); await p.click('text=Play'); await p.waitForFunction(() => __kq.screen === 'map'); await p.click('[data-play="0"]'); await p.waitForFunction(() => __kq.screen === 'play'); await p.waitForTimeout(1500);
  const cdp = await ctx.newCDPSession(p); const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  const c = await p.evaluate(() => { const m = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, r: b.width / 2 }; }; return { st: m('.kq-stick'), j: m('.kq-jmp'), b: m('.kq-bub') }; });
  const frames = (n) => p.evaluate((n) => new Promise((res) => { const f0 = __kq.world.frame; const iv = setInterval(() => { if (__kq.world.frame - f0 >= n) { clearInterval(iv); res(); } }, 10); }), n);
  const wst = () => p.evaluate(() => { const w = __kq.world; return { x: w.p.x, y: w.p.y, vx: w.p.vx, vy: w.p.vy, g: w.p.ground, fl: w.p.floating, nb: w.bubbles.length, frame: w.frame }; });
  await p.evaluate(() => { const w = __kq.world; w.ens.forEach((e) => { e.alive = false; }); w.p.x = 20 * 16 + 2; w.p.y = 10 * 16; w.p.vx = w.p.vy = 0; }); await frames(20); // the flat stretch of 1-1 (columns 20-37)
  const s0 = await wst();
  await T('touchStart', [{ x: c.st.x + c.st.r * 0.35, y: c.st.y, id: 1 }]); await frames(30); const s1 = await wst(); ok('touch: sliding the stick right walks Kemy right', s1.x > s0.x + 10 && s1.vx > 0.5, `x ${s0.x | 0} -> ${s1.x | 0}`);
  await T('touchMove', [{ x: c.st.x + c.st.r * 0.9, y: c.st.y, id: 1 }]); await frames(25); const s2 = await wst(); ok('touch: stick to the edge runs (faster than walking)', s2.vx > 1.8, `vx ${s2.vx.toFixed(2)}`);
  await T('touchStart', [{ x: c.st.x + c.st.r * 0.9, y: c.st.y, id: 1 }, { x: c.j.x, y: c.j.y, id: 2 }]);
  const top = await p.evaluate(() => new Promise((res) => { let rose = false; const f0 = __kq.world.frame; const iv = setInterval(() => { const q = __kq.world.p; if (!q.ground && q.vy < -1) rose = true; if (rose || __kq.world.frame - f0 > 60) { clearInterval(iv); res(rose); } }, 1); }));
  ok('touch: JUMP works while the stick is held (multi-touch)', top);
  await T('touchEnd', []); await frames(40); // now drop Kemy from high up and press and hold JUMP in the air
  await p.evaluate(() => { const w = __kq.world; w.p.x = 22 * 16; w.p.y = 16; w.p.vx = 0; w.p.vy = 0; w.p.ground = false; w.p.coyote = 0; }); await frames(4); await T('touchStart', [{ x: c.j.x, y: c.j.y, id: 4 }]);
  const fl = await p.evaluate(() => new Promise((res) => { let seen = false; const f0 = __kq.world.frame; const iv = setInterval(() => { if (__kq.world.p.floating) seen = true; if (seen || __kq.world.frame - f0 > 30) { clearInterval(iv); res(seen); } }, 5); })); ok('touch: pressing and holding JUMP again in the air floats on a bubble', fl);
  await T('touchEnd', []); await frames(30);
  await p.evaluate(() => { const w = __kq.world; w.p.x = 22 * 16; w.p.y = 10 * 16; w.p.vx = w.p.vy = 0; }); await frames(25);
  await T('touchStart', [{ x: c.b.x, y: c.b.y, id: 3 }]); await frames(3); await T('touchEnd', []); await frames(4); const sb = await wst(); ok('touch: BUBBLE blows a bubble', sb.nb >= 1, `${sb.nb} bubble(s)`);
  const idle = await wst(); await frames(60); const idle2 = await wst(); ok('touch: releasing everything stops Kemy (no stuck buttons)', Math.abs(idle2.vx) < 0.2 || idle2.vx === 0, `vx ${idle2.vx.toFixed(2)}`);
  await p.screenshot({ path: `${out}/touch-land-play.png` }); await ctx.close(); }
// keep progress + quick respawn
{ const { ctx, p } = await open('Pixel 7', { land: true }); await p.click('text=Play'); await p.waitForFunction(() => __kq.screen === 'map'); await p.click('[data-play="0"]'); await p.waitForFunction(() => __kq.screen === 'play'); await p.waitForTimeout(500);
  await p.evaluate(() => { const w = __kq.world; w.ens.forEach((e) => { e.alive = false; }); w.p.x = 45 * 16; w.p.y = 10 * 16; w.p.vx = w.p.vy = 0; });
  const cp = await p.evaluate(() => new Promise((res) => { const f0 = __kq.world.frame; const iv = setInterval(() => { if (__kq.world.p.spawn[0] > 400 || __kq.world.frame - f0 > 200) { clearInterval(iv); res(__kq.world.p.spawn[0]); } }, 10); })); ok('an automatic checkpoint is set on safe ground', cp > 400, `spawn x ${cp | 0}`);
  const lost = await p.evaluate(() => new Promise((res) => { const w = __kq.world; let n = 0; const iv = setInterval(() => { if (w.p.y < 300 && n < 8) { w.p.y = 400; n++; } if (n >= 8 && w.p.y < 300 && w.p.inv > 0 || w.frame > 5000) { clearInterval(iv); res({ n, screen: __kq.screen, hearts: w.p.hearts, x: w.p.x }); } }, 6); })); ok('quick respawn: 8 falls in a pit never show a game-over screen', lost.screen === 'play' && lost.hearts > 0 && lost.x > 400, JSON.stringify(lost));
  await p.evaluate(() => { const w = __kq.world; w.p.y = 10 * 16; w.p.vy = 0; }); await p.waitForTimeout(300);
  await p.reload(); await p.waitForFunction(() => window.__kq && ['title', 'resume'].includes(__kq.screen)); // (the page address still names the level, so the game offers to continue straight away)
  ok('keep progress: coming back offers to continue from the checkpoint', await p.evaluate(() => __kq.screen === 'resume')); await p.screenshot({ path: `${out}/resume.png` });
  await p.click('[data-r=go]'); await p.waitForFunction(() => __kq.screen === 'play'); const rs = await p.evaluate(() => ({ x: __kq.world.p.x, f: __kq.world.frame })); ok('...and Continue puts Kemy back at the checkpoint with the clock where it was', rs.x > 380 && rs.f >= 40, JSON.stringify(rs));
  await ctx.close(); }
ok('no console errors on any screen', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close(); console.log(fail ? `${fail} FAILED` : 'all mobile tests passed'); process.exit(fail ? 1 : 0);
