// Tiny game-event hook for daily challenges. Games call track('rush-dist', 812) etc. at the END of a run
// (never per frame). Local only; never throws. A finished challenge shows a small, non-blocking note.
import { load, save, bump, lastUid } from './state.js';
let noteEl = null;
function note(text) {
  try {
    if (!document.body) return;
    if (!noteEl) { noteEl = document.createElement('div'); noteEl.className = 'rt-note'; noteEl.setAttribute('role', 'status');
      noteEl.style.cssText = 'position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 64px);transform:translateX(-50%);z-index:2147482000;max-width:min(92vw,360px);padding:10px 14px;border-radius:14px;background:#2b1d55;color:#fff;font:600 14px/1.3 system-ui,sans-serif;box-shadow:0 6px 22px rgba(0,0,0,.35);pointer-events:none;transition:opacity .3s;text-align:center'; }
    noteEl.textContent = text; noteEl.style.opacity = '1'; document.body.appendChild(noteEl);
    clearTimeout(note.t); note.t = setTimeout(() => { if (noteEl) { noteEl.style.opacity = '0'; setTimeout(() => noteEl && noteEl.remove(), 350); } }, 3200);
  } catch { /* optional */ }
}
export function track(ev, v = 1) {
  try {
    const uid = lastUid(); if (!uid) return [];
    const d = load(uid); const done = bump(d, ev, v); save(uid, d);
    if (done.length) note(`✅ Challenge done: ${done[0].text}! Claim your stars in 🎁 Rewards.`);
    return done;
  } catch { return []; }
}
