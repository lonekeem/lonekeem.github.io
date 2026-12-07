// Keyboard, gamepad and touch input -> {left,right,up,down,jump,run,pause}
export function createInput(touchRoot) {
  const keys = new Set(); const touch = { left: false, right: false, down: false, jump: false, run: false, bub: false };
  const st = { script: null, onPause: null, onAny: null, gpPause: false };
  const K = { left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], jump: ['Space', 'KeyZ', 'ArrowUp', 'KeyW', 'KeyK'], run: ['KeyX', 'ShiftLeft', 'ShiftRight', 'KeyJ'], bub: ['KeyC', 'KeyB', 'KeyV'] };
  addEventListener('keydown', (e) => {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.code === 'Escape' || e.code === 'KeyP' || e.code === 'Enter' && st.playing) { st.onPause && st.onPause(); e.preventDefault(); return; }
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && st.playing) e.preventDefault();
    keys.add(e.code); st.onAny && st.onAny();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); for (const k in touch) touch[k] = false; });
  // touch buttons: elements with data-k
  // (a very quick tap is held for ~3 frames so the 60 Hz simulation never misses it)
  if (touchRoot) touchRoot.querySelectorAll('[data-k]').forEach((b) => {
    const k = b.dataset.k; let t0 = 0, tok = 0;
    const down = (e) => { e.preventDefault(); tok++; t0 = performance.now(); touch[k] = true; b.classList.add('on'); if (b.setPointerCapture) try { b.setPointerCapture(e.pointerId); } catch {} st.onAny && st.onAny(); };
    const up = () => { const my = ++tok, wait = 52 - (performance.now() - t0); const off = () => { if (tok === my) { touch[k] = false; b.classList.remove('on'); } }; if (wait > 0) setTimeout(off, wait); else off(); };
    b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  });
  // thumb stick: slide left/right to move, to the edge to run, down to drop through thin platforms. One pointer, so JUMP and BUBBLE work at the same time (multi-touch).
  const stick = touchRoot && touchRoot.querySelector('[data-stick]');
  if (stick) {
    const knob = stick.querySelector('.kq-knob'); let pid = null;
    const clear = () => { pid = null; touch.left = touch.right = touch.down = touch.run = false; stick.classList.remove('on'); if (knob) knob.style.transform = ''; };
    const upd = (e) => {
      const r = stick.getBoundingClientRect(); const rad = r.width / 2; let dx = e.clientX - (r.left + rad), dy = e.clientY - (r.top + r.height / 2); const d = Math.hypot(dx, dy);
      if (d > rad) { dx *= rad / d; dy *= rad / d; }
      touch.left = dx < -rad * 0.2; touch.right = dx > rad * 0.2; touch.run = Math.abs(dx) > rad * 0.62; touch.down = dy > rad * 0.6 && Math.abs(dx) < rad * 0.5;
      if (knob) knob.style.transform = `translate(${dx * 0.62}px,${dy * 0.62}px)`;
    };
    stick.addEventListener('pointerdown', (e) => { e.preventDefault(); pid = e.pointerId; stick.classList.add('on'); try { stick.setPointerCapture(e.pointerId); } catch {} upd(e); st.onAny && st.onAny(); });
    stick.addEventListener('pointermove', (e) => { if (e.pointerId === pid) { e.preventDefault(); upd(e); } });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) stick.addEventListener(ev, (e) => { if (e.pointerId === pid) clear(); });
    stick.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  const any = (arr) => arr.some((c) => keys.has(c));
  st.read = () => {
    if (st.script) return st.script();
    const s = { left: any(K.left) || touch.left, right: any(K.right) || touch.right, up: any(K.up), down: any(K.down) || touch.down, jump: any(K.jump) || touch.jump, run: any(K.run) || touch.run, bub: any(K.bub) || touch.bub };
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const g of pads) { if (!g) continue; const b = (i) => g.buttons[i] && g.buttons[i].pressed; const ax = g.axes[0] || 0, ay = g.axes[1] || 0;
      s.left ||= ax < -0.4 || b(14); s.right ||= ax > 0.4 || b(15); s.down ||= ay > 0.5 || b(13); s.up ||= ay < -0.5 || b(12);
      s.jump ||= b(0) || b(3); s.run ||= b(1) || b(2) || b(7) || b(6); s.bub ||= b(2) || b(5);
      if (b(9) && !st.gpPause) st.onPause && st.onPause(); st.gpPause = b(9);
    }
    return s;
  };
  st.clear = () => { keys.clear(); for (const k in touch) touch[k] = false; };
  return st;
}
