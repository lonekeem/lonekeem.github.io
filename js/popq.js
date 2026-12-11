// One popup at a time. Celebrations, tours and nudges (Pal glow-up, new-player tour, theme-song ask, notification ask)
// wait here until nothing else is on screen (no open sheet/modal, tour, welcome, report or safety card), so they never
// stack over a screen you are using or cover its buttons. Tiny: a 500 ms check runs only while something is waiting.
// Written by Lone Keem.
// Full-screen things: nothing new pops up over these.
const OPEN = '#modal-root .modal-backdrop, .rt-tour, #kw-ov, .kf-sheet, #kh-warn, #kh-care, #kh-report, .kd-plate, #kemy-load, .shp';
// Small bottom cards (theme-song ask, notification ask): they never stack on each other or on a sheet, but a
// celebration may still open over them (its backdrop covers them, nothing is clickable underneath).
const CARDS = '#push-nudge, #theme-ask';
const shown = (sel) => { for (const e of document.querySelectorAll(sel)) if (!e.hidden && e.isConnected) return true; return false; };
export const busy = () => typeof document !== 'undefined' && shown(OPEN);
export const cardUp = () => typeof document !== 'undefined' && shown(CARDS);
const q = []; let t = 0;
// fn runs once things are quiet. skip(): return true to wait longer (e.g. while in a game). Dropped after maxWait.
export function whenQuiet(fn, { maxWait = 5 * 60e3, skip = null, key = '' } = {}) {
  if (key && q.some((j) => j.key === key)) return; q.push({ fn, at: Date.now(), maxWait, skip, key }); pump(400);
}
function pump(ms = 500) { if (!t) t = setTimeout(run, ms); }
function run() {
  t = 0; const now = Date.now(); for (let i = q.length - 1; i >= 0; i--) if (now - q[i].at > q[i].maxWait) q.splice(i, 1);
  if (!q.length) return;
  const j = q[0]; let wait = busy() || document.hidden; try { if (!wait && j.skip) wait = !!j.skip(); } catch { /* */ }
  if (wait) { pump(); return; }
  q.shift(); try { j.fn(); } catch (e) { console.warn('popup failed', e); }
  if (q.length) pump(1200); // give the next one a beat after this one shows
}
export const pending = () => q.length;
