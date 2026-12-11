// Tiny game-event hook for daily + weekly challenges. Games call track('rush-dist', 812) etc. at the END of a run
// (never per frame). Local only; never throws. A finished challenge shows a small toast and a short confetti
// burst (about 24 bits of paper that clean themselves up after 1.5 s; skipped when the phone asks for less motion).
import { load, save, bump, lastUid, TIERS } from './state.js';
let noteEl = null;
const COLORS = ['#ffd34d', '#ff5fb0', '#4db8ff', '#5cf0a8', '#b78cff', '#ff8a2a'];
let lastC = 0;
export function confetti(n = 24) {
  try {
    if (Date.now() - lastC < 1200) return; lastC = Date.now();
    if (!document.body || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    const box = document.createElement('div'); box.setAttribute('aria-hidden', 'true');
    box.style.cssText = 'position:fixed;left:0;right:0;top:0;height:0;z-index:2147482100;pointer-events:none;overflow:visible';
    const w = Math.min(innerWidth, 520), x0 = innerWidth / 2;
    for (let i = 0; i < n; i++) {
      const p = document.createElement('i'), s = 6 + (i % 3) * 3;
      p.style.cssText = `position:absolute;left:${x0}px;top:${Math.round(innerHeight * 0.18)}px;width:${s}px;height:${s * 1.4}px;border-radius:2px;background:${COLORS[i % 6]}`;
      const dx = (Math.random() - 0.5) * w, dy = 120 + Math.random() * 260, up = 40 + Math.random() * 60;
      if (p.animate) p.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 1 }, { transform: `translate(${dx * 0.5}px,-${up}px) rotate(${(i % 2 ? 1 : -1) * 180}deg)`, opacity: 1, offset: 0.25 }, { transform: `translate(${dx}px,${dy}px) rotate(${(i % 2 ? 1 : -1) * 540}deg)`, opacity: 0 }], { duration: 1100 + (i % 5) * 80, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'forwards' });
      box.appendChild(p);
    }
    document.body.appendChild(box); setTimeout(() => box.remove(), 1700);
  } catch { /* optional */ }
}
function note(text, color) {
  try {
    if (!document.body) return;
    if (!noteEl) { noteEl = document.createElement('div'); noteEl.className = 'rt-note'; noteEl.setAttribute('role', 'status');
      noteEl.style.cssText = 'position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 64px);transform:translateX(-50%);z-index:2147482200;max-width:min(92vw,360px);padding:10px 14px;border-radius:14px;background:#2b1d55;color:#fff;font:600 14px/1.3 system-ui,sans-serif;box-shadow:0 6px 22px rgba(0,0,0,.35);pointer-events:none;transition:opacity .3s;text-align:center'; }
    noteEl.style.borderLeft = noteEl.style.borderRight = '4px solid ' + (color || '#ffd34d');
    noteEl.textContent = text; noteEl.style.opacity = '1'; document.body.appendChild(noteEl);
    clearTimeout(note.t); note.t = setTimeout(() => { if (noteEl) { noteEl.style.opacity = '0'; setTimeout(() => noteEl && noteEl.remove(), 350); } }, 3600);
  } catch { /* optional */ }
}
export function celebrate(c) {
  const wk = c.tier === 'weekly';
  note(wk ? `🏅 Weekly challenge done: ${c.name}! Claim your big reward in 🎁 Rewards.` : `🎉 ${c.name} done! (${(TIERS[c.tier] || {}).name || ''}) Claim your reward in 🎁 Rewards.`, wk ? '#ff5fb0' : (TIERS[c.tier] || {}).color);
  confetti(wk ? 36 : 24);
  import('../juice.js').then((m) => m.play(wk ? 'levelup' : 'challenge')).catch(() => {}); // sound + light buzz (Settings toggles)
}
export function track(ev, v = 1) {
  try {
    const uid = lastUid(); if (!uid) return [];
    const d = load(uid); const done = bump(d, ev, v); save(uid, d);
    if (done.length) celebrate(done[0]);
    return done;
  } catch { return []; }
}
