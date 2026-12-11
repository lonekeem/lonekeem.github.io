// First-minute tour for new players: 5 short cards (world, Pal, games, rewards). Skippable, shown once.
// Plain DOM, no images, nothing loads until it is needed. Written by Lone Keem.
import { busy as popBusy } from '../popq.js';
const DONE = 'kemy-tour-v1';
const STEPS = [
  { ic: '👋', t: 'Welcome to Kemy!', b: 'Here’s a 30-second look around. You can skip any time.' },
  { ic: '🌍', t: 'Explore the world', b: 'Walk around Pal Park, visit houses, decorate your own home and hop in a car. Find it in the Play tab.', nav: 'games', go: '#/park', goT: 'Visit the world' },
  { ic: '🐾', t: 'Meet your Pal', b: 'Hatch a Pal, feed it, dress it up and level it up. Your Pal lives in Profile → Pal Box.', nav: 'me', go: '#/pals', goT: 'Open Pal Box' },
  { ic: '🎮', t: 'Play games', b: 'Hill Rush, Bubble Quest, Studio Trivia, Chess, Ludo and more. Play friends or the computer.', nav: 'games', go: '#/games', goT: 'See the games' },
  { ic: '🎁', t: 'Daily rewards', b: 'Open a free gift every day, finish 3 daily challenges and unlock car paints, Pal outfits and decorations.', nav: 'games', go: '#/rewards', goT: 'Open Rewards' }
];
export const tourDone = () => { try { return !!localStorage.getItem(DONE); } catch { return true; } };
const finish = () => { try { localStorage.setItem(DONE, String(Date.now())); } catch { /* ok */ } };
let open = false;
function css() {
  if (document.getElementById('rt-tour-css')) return;
  const s = document.createElement('style'); s.id = 'rt-tour-css';
  s.textContent = `.rt-tour{position:fixed;inset:0;z-index:2147481000;display:flex;align-items:flex-end;justify-content:center;padding:16px 12px calc(var(--bottom-h,64px) + 18px + env(safe-area-inset-bottom,0px));background:rgba(5,2,14,.55)}
.rt-tcard{width:min(420px,100%);background:#1a1030;color:#f4f1fa;border:2px solid #ffd34d;border-radius:20px;padding:16px 16px 12px;box-shadow:0 12px 40px rgba(0,0,0,.5);font-family:system-ui,-apple-system,sans-serif;animation:rtUp .22s ease-out}
@keyframes rtUp{from{transform:translateY(24px);opacity:0}}
.rt-tcard .ic{font-size:40px;line-height:1}.rt-tcard h2{margin:6px 0 4px;font-size:1.25rem;color:#ffd34d}.rt-tcard p{margin:0 0 12px;line-height:1.45;font-size:.98rem}
.rt-tdots{display:flex;gap:6px;margin:0 0 10px}.rt-tdots i{width:8px;height:8px;border-radius:50%;background:#4b3f78}.rt-tdots i.on{background:#ffd34d}
.rt-trow{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.rt-trow button{min-height:44px;border-radius:12px;border:0;padding:8px 14px;font-weight:700;cursor:pointer}
.rt-tnext{background:#ffd34d;color:#241400;flex:1}.rt-tgo{background:#5b21b6;color:#fff}.rt-tskip{background:transparent;color:#c9b8f0;text-decoration:underline}
.bottom-nav a.rt-hi{outline:3px solid #ffd34d;outline-offset:-3px;border-radius:14px;animation:rtPulse 1s ease-in-out infinite alternate}
@keyframes rtPulse{to{outline-color:#ff9cf5}}
@media (orientation:landscape) and (max-height:500px){.rt-tour{align-items:center;padding:10px}.rt-tcard{padding:12px}.rt-tcard .ic{font-size:30px}.rt-tcard p{margin-bottom:8px}}
@media (prefers-reduced-motion:reduce){.rt-tcard,.bottom-nav a.rt-hi{animation:none}}`;
  document.head.appendChild(s);
}
export function startTour({ force = false } = {}) {
  if (open && document.querySelector('.rt-tour')) return false;
  if ((!force && tourDone()) || !document.body) return false;
  open = true; css(); let i = 0;
  const root = document.createElement('div'); root.className = 'rt-tour'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Kemy tour');
  const hi = (nav) => { document.querySelectorAll('.bottom-nav a.rt-hi').forEach((a) => a.classList.remove('rt-hi')); if (nav) document.querySelector(`.bottom-nav a[data-nav="${nav}"]`)?.classList.add('rt-hi'); };
  const close = () => { finish(); hi(''); root.remove(); open = false; removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const paint = () => {
    const s = STEPS[i], last = i === STEPS.length - 1;
    root.innerHTML = `<div class="rt-tcard"><div class="rt-tdots" aria-hidden="true">${STEPS.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div><div class="ic" aria-hidden="true">${s.ic}</div><h2>${s.t}</h2><p>${s.b}</p>
      <div class="rt-trow"><button type="button" class="rt-tnext">${last ? 'Let’s play!' : 'Next'}</button>${s.go && last ? `<button type="button" class="rt-tgo">${s.goT}</button>` : ''}${last ? '' : '<button type="button" class="rt-tskip">Skip tour</button>'}</div></div>`;
    hi(s.nav);
    root.querySelector('.rt-tnext').onclick = () => { if (last) close(); else { i++; paint(); } };
    const go = root.querySelector('.rt-tgo'); if (go) go.onclick = () => { close(); location.hash = s.go; };
    const sk = root.querySelector('.rt-tskip'); if (sk) sk.onclick = close;
    root.querySelector('.rt-tnext').focus({ preventScroll: true });
  };
  document.body.appendChild(root); addEventListener('keydown', onKey); paint();
  return true;
}
// New players only: called a few seconds after sign-in. Waits for a quiet moment (no popup, not in a game).
const GAME = /^#\/(park|street|arcade|game\/|games\/.|live|new|login|signup|onboard)/;
export function maybeTour(S, tries = 0) {
  if (tourDone() || (open && document.querySelector('.rt-tour'))) return;
  const p = S && S.profile; if (!p || p.welcomed === false) { if (tries < 20) setTimeout(() => maybeTour(S, tries + 1), 6000); return; }
  const made = p.createdAt && p.createdAt.toMillis ? p.createdAt.toMillis() : 0;
  if (!made || Date.now() - made > 3 * 864e5) { finish(); return; } // existing players never see it
  const busy = popBusy() || document.querySelector('#modal-root .modal') || GAME.test(location.hash) || document.hidden;
  if (busy) { if (tries < 20) setTimeout(() => maybeTour(S, tries + 1), 5000); return; }
  startTour();
}
