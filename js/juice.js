// Kemy juice: crisp reward sounds + light vibration for stars, challenges, unlocks, Pal tricks, Hill Rush and stunts.
// Zero audio files: every sound is a few Web Audio oscillators (built on the first sound, after a tap). Haptics use
// navigator.vibrate only where it exists (Android Chrome / the Play app); iPhone Safari has no vibrate, so it is skipped.
// Respects: Settings > Sound effects (kemy-sfx-on), the master + effects volume sliders, the games mute button,
// and Settings > Controls > Vibration. Never throws. Written by Lone Keem.
import { masterVol, sfxVol } from './volume.js';

const ON_KEY = 'kemy-sfx-on';
const ls = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
export const soundOn = () => ls(ON_KEY) !== '0' && ls('lks-games-muted') !== '1';
export function setSoundOn(v) { try { localStorage.setItem(ON_KEY, v ? '1' : '0'); } catch { /* private mode */ } }
export function vibeOn() { try { const c = JSON.parse(ls('kemy-controls') || '{}'); return c.haptics !== false; } catch { return true; } }

let ac = null, bus = null;
function ctx() {
  if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return ac; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
  ac = new AC(); bus = ac.createDynamicsCompressor(); bus.threshold.value = -14; bus.ratio.value = 4; bus.connect(ac.destination);
  return ac;
}
// iOS / Chrome only start audio inside a tap: warm the context on the first touch after this module loads (cheap, once)
try { addEventListener('pointerdown', () => { try { if (soundOn()) ctx(); } catch { /* */ } }, { once: true, capture: true, passive: true }); } catch { /* */ }

function tone(c, f, at, dur, { type = 'sine', v = 0.16, f2 = 0, att = 0.008 } = {}) {
  const o = c.createOscillator(), g = c.createGain(), s = c.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f, s); if (f2) o.frequency.exponentialRampToValueAtTime(f2, s + dur);
  g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(v, s + att); g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
  o.connect(g).connect(bus); o.start(s); o.stop(s + dur + 0.03);
}
function noise(c, at, dur, { f = 2000, q = 1, v = 0.12 } = {}) {
  const n = Math.max(1, Math.floor(c.sampleRate * dur)), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain(), s = c.currentTime + at;
  src.buffer = b; bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; g.gain.value = v; src.connect(bp).connect(g).connect(bus); src.start(s);
}
const arp = (c, notes, step, dur, o) => notes.forEach((f, i) => tone(c, f, i * step, dur, o));
// name -> [sound, vibration pattern]
export const SOUNDS = {
  coin: [(c, k) => { tone(c, 1318 * k, 0, 0.07, { type: 'square', v: 0.07 }); tone(c, 1760 * k, 0.06, 0.16, { type: 'square', v: 0.07 }); }, 12],
  star: [(c) => { arp(c, [1047, 1319, 1568, 2093], 0.045, 0.16, { type: 'triangle', v: 0.13 }); tone(c, 4186, 0.18, 0.12, { v: 0.04 }); }, [14, 30, 14]],
  allstars: [(c) => { arp(c, [523, 659, 784, 1047, 1319, 1568, 2093], 0.07, 0.3, { type: 'triangle', v: 0.14 }); noise(c, 0.45, 0.4, { f: 6000, q: 0.7, v: 0.05 }); }, [20, 40, 20, 40, 60]],
  challenge: [(c) => { arp(c, [784, 988, 1175, 1568], 0.08, 0.22, { type: 'triangle', v: 0.14 }); tone(c, 392, 0, 0.35, { v: 0.08 }); }, [18, 40, 28]],
  unlock: [(c) => { tone(c, 300, 0, 0.18, { type: 'sawtooth', v: 0.05, f2: 900 }); arp(c, [880, 1109, 1319, 1760], 0.07, 0.25, { type: 'triangle', v: 0.13 }); }, [25, 30, 50]],
  levelup: [(c) => { arp(c, [523, 659, 784, 1047], 0.09, 0.26, { type: 'triangle', v: 0.15 }); arp(c, [1319, 1568, 2093], 0.09, 0.2, { v: 0.06 }); tone(c, 262, 0.36, 0.5, { v: 0.09 }); }, [30, 40, 30, 40, 70]],
  trick: [(c) => { tone(c, 520, 0, 0.16, { type: 'triangle', v: 0.13, f2: 1040 }); tone(c, 1560, 0.12, 0.12, { v: 0.07 }); }, 16],
  hearts: [(c) => { arp(c, [880, 1175, 880, 1397], 0.09, 0.14, { v: 0.12 }); }, [12, 40, 12]],
  sparkle: [(c) => { for (let i = 0; i < 6; i++) tone(c, 1800 + ((i * 523) % 1400), i * 0.05, 0.1, { v: 0.06 }); noise(c, 0, 0.35, { f: 7000, q: 0.8, v: 0.04 }); }, [10, 30, 10, 30, 10]],
  count: [(c) => tone(c, 660, 0, 0.12, { type: 'square', v: 0.07 }), 20],
  go: [(c) => { tone(c, 1320, 0, 0.32, { type: 'square', v: 0.08 }); tone(c, 660, 0, 0.32, { type: 'triangle', v: 0.08 }); }, 60],
  pb: [(c) => { arp(c, [659, 784, 988, 1319, 1568], 0.075, 0.3, { type: 'triangle', v: 0.15 }); noise(c, 0.3, 0.5, { f: 5000, q: 0.6, v: 0.05 }); }, [30, 50, 30, 50, 90]],
  launch: [(c) => { noise(c, 0, 0.35, { f: 900, q: 0.8, v: 0.14 }); tone(c, 180, 0, 0.4, { type: 'sawtooth', v: 0.05, f2: 520 }); }, 40],
  land: [(c) => { noise(c, 0, 0.18, { f: 300, q: 1, v: 0.2 }); tone(c, 110, 0, 0.15, { v: 0.12, f2: 60 }); }, 50],
  trap: [(c) => { tone(c, 2200, 0, 0.06, { type: 'square', v: 0.06 }); tone(c, 2200, 0.1, 0.06, { type: 'square', v: 0.06 }); noise(c, 0, 0.12, { f: 8000, q: 1.2, v: 0.06 }); }, [15, 50, 15]],
  tap: [(c) => tone(c, 760, 0, 0.05, { type: 'triangle', v: 0.08 }), 8]
};
let lastAt = 0, lastName = '';
// play('star') / play('coin', { pitch: 1.12 }) / play('pb', { haptic: false })
export function play(name, o = {}) {
  const s = SOUNDS[name]; if (!s) return;
  const now = performance.now(); if (name === lastName && now - lastAt < 45) return; lastAt = now; lastName = name; // double-fire guard
  if (o.haptic !== false) vibrate(s[1]);
  if (!soundOn()) return; const vol = masterVol() * sfxVol(); if (vol <= 0.001) return;
  try { const c = ctx(); if (!c) return; bus.threshold.value = -14; const k = o.pitch || 1; const g = c.createGain(); g.gain.value = Math.min(1, vol); // master/effects volume
    const saved = bus; bus = g; g.connect(saved); try { s[0](c, k); } finally { bus = saved; } } catch { /* audio not available */ }
}
export function vibrate(p) {
  try { if (!vibeOn() || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false; if (document.hidden) return false; return navigator.vibrate(p); } catch { return false; }
}
