import { heard } from './volume.js';
import { busy as popBusy, cardUp, whenQuiet } from './popq.js';
// Kemy's theme song. To swap the song, change THEME_FILE + THEME_TITLE (one place; kemy/index.html reads these too).
// Rules: only ever starts after a user tap, plays LOW (default 20%) through Web Audio so the volume also works on
// iPhone (iOS ignores audio.volume), fades in/out over ~1.5 s, never plays over videos, lives, songs, Movie Maker
// previews or games (kemy:media-play / any other unmuted media stops it), pauses while the tab is hidden.
// The user picks Play / Mute / Off (one-time prompt, floating 🎵 button, Settings > Sound); stored on this device.
export const THEME_FILE = 'kemy-theme.m4a?v=3'; // "Kemy on the Screen" by Keem, Suno remaster, audio extracted unchanged from Keem's video (AAC stream copy, 127.6 s)
export const THEME_TITLE = 'Kemy on the Screen';
export const THEME_ARTIST = 'Keem';
export const THEME_CREDIT = `Theme song: ${THEME_TITLE} by ${THEME_ARTIST} — Lone Keem Studios`;
// Track 3 title — change it here.
export const THEME3_TITLE = 'Time';
export const THEME3_ARTIST = 'Keem';
export const THEME4_TITLE = 'Keep Me Alive';
export const THEME4_ARTIST = 'Keem';
export const THEME5_TITLE = "You're the One";
export const THEME5_ARTIST = 'Keem';
// Keep Building plays first, right before Kemy on the Screen (see ORDER below).
export const KB_TITLE = 'Keep Building';
export const KB_ARTIST = 'Keem';
export const KB_SRC = new URL('../assets/audio/keep-building.mp3?v=1', import.meta.url).href;
// Theme songs 2 and 3 (play right after Kemy on the Screen). Rename them by editing just these two title strings.
export const SONG2_TITLE = 'Kemy Song 2';
export const SONG3_TITLE = 'Kemy Song 3';
export const THEME_SRC = new URL('../assets/audio/' + THEME_FILE, import.meta.url).href;
const PRODUCED = 'Produced by Lone Keem';
// Theme playlist (original song files, unchanged). ORDER[0] (Keep Building, then Kemy on the Screen) is the welcome / hatch start.
// New tracks are appended so saved indexes (kemy-theme-track, kemy-radio-track) stay valid.
export const TRACKS = [
  { title: THEME_TITLE, artist: 'Keem', src: THEME_SRC, dur: 124.8, credit: PRODUCED },
  { title: THEME3_TITLE, artist: THEME3_ARTIST, src: new URL('../assets/audio/kemy-theme3.m4a?v=1', import.meta.url).href, dur: 167.6, credit: PRODUCED },
  { title: THEME4_TITLE, artist: THEME4_ARTIST, src: new URL('../assets/audio/kemy-theme4.m4a?v=1', import.meta.url).href, dur: 186.8, credit: PRODUCED },
  { title: THEME5_TITLE, artist: THEME5_ARTIST, src: new URL('../assets/audio/kemy-theme5.m4a?v=1', import.meta.url).href, dur: 229.2, credit: PRODUCED },
  { title: 'Another Week', artist: 'Lone Keem', src: new URL('../assets/music/another-week.mp3', import.meta.url).href, cover: new URL('../assets/music/another-week-cover.jpg', import.meta.url).href, dur: 129.24, credit: 'Produced by Lone Keem · Made with Suno', lazy: true },
  null, // 5 was Walked Away (removed). The empty slot keeps every later saved index on the same song.
  { title: 'Keep Going', artist: 'Keem', src: new URL('../assets/audio/keep-going.m4a?v=1', import.meta.url).href, dur: 117.2, credit: 'Produced by Lone Keem · Made with Suno' },
  { title: 'Not a Common Person', artist: 'Keem', src: new URL('../assets/audio/not-a-common-person.m4a?v=1', import.meta.url).href, dur: 134.4, credit: 'Produced by Lone Keem · Made with Suno' },
  { title: 'Day Dreaming', artist: 'Keem', src: new URL('../assets/audio/day-dreaming.m4a?v=1', import.meta.url).href, dur: 182.4, credit: 'Produced by Lone Keem · Made with Suno' },
  null, // 9 was Empty Home (removed). Same reason: saved indexes must not slide.
  { title: 'Stand Tall', artist: 'Keem', src: new URL('../assets/audio/stand-tall.m4a?v=1', import.meta.url).href, dur: 129.6, credit: 'Produced by Lone Keem · Made with Suno' },
  { title: 'Stand Up Strong', artist: 'Keem', src: new URL('../assets/audio/stand-up-strong.m4a?v=1', import.meta.url).href, dur: 103.2, credit: 'Produced by Lone Keem · Made with Suno' },
  { title: 'Stand Up', artist: 'Keem', src: new URL('../assets/audio/stand-up.m4a?v=1', import.meta.url).href, dur: 100.4, credit: 'Produced by Lone Keem · Made with Suno' },
  { title: KB_TITLE, artist: KB_ARTIST, src: KB_SRC, dur: 189.6, credit: PRODUCED, lazy: true },
  { title: SONG2_TITLE, artist: 'Keem', src: new URL('../assets/audio/theme-song-2.mp3?v=1', import.meta.url).href, dur: 171.8, credit: PRODUCED, lazy: true, id: 'song2' },
  { title: SONG3_TITLE, artist: 'Keem', src: new URL('../assets/audio/theme-song-3.mp3?v=1', import.meta.url).href, dur: 202.4, credit: PRODUCED, lazy: true, id: 'song3' },
];
// Play order (indexes into TRACKS; saved indexes and house radio picks stay valid): Keep Building first,
// then Kemy on the Screen, theme song 2, theme song 3, then the rest in their usual order (loops back to Keep Building).
// "All songs in order" and the welcome / hatch start follow it.
export const KB_INDEX = TRACKS.findIndex((t) => t && t.src === KB_SRC);
const S2 = TRACKS.findIndex((t) => t && t.id === 'song2'), S3 = TRACKS.findIndex((t) => t && t.id === 'song3');
export const ORDER = [KB_INDEX, 0, S2, S3, ...TRACKS.map((_, i) => i).filter((i) => TRACKS[i] && ![KB_INDEX, 0, S2, S3].includes(i))];
// A saved index that pointed at a removed song (or anything missing) plays the welcome track instead.
export const trackAt = (i) => TRACKS[i] || TRACKS[FIRST] || TRACKS.find(Boolean);
export const FIRST = ORDER[0];
export const PLAYLIST_CREDIT = ORDER.map((i) => TRACKS[i]).map((t) => `${t.title} — ${t.credit}`).join('. ');
const PICK = 'kemy-theme-track'; // 'all' (in order, loops) | 'shuffle' | '0', '1'… (one track, loops)
export function getPick() { const v = ls.get(PICK); return v === 'shuffle' || (v && TRACKS[+v]) ? v : 'all'; }
let cur = FIRST;
export const currentTrack = () => cur;

const MODE = 'kemy-theme-mode', VOLK = 'kemy-theme-vol', OLD = 'kemy-theme-bgm';
export const DEFAULT_VOL = 0.2, FADE = 1.5;
const ls = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* */ } } };
// One-time migration: track 2 was removed from TRACKS, so saved indices shift (1 -> reset, 2+ -> minus 1).
(() => { try { if (localStorage.getItem('kemy-tracks-mig1')) return; for (const k of ['kemy-theme-track', 'kemy-radio-track']) { const v = localStorage.getItem(k); if (v == null || !/^\d+$/.test(v)) continue; const n = +v; if (n === 1) localStorage.removeItem(k); else if (n > 1) localStorage.setItem(k, String(n - 1)); } localStorage.setItem('kemy-tracks-mig1', '1'); } catch { /* */ } })();
// Walked Away (5) and Empty Home (9) were removed. Drop a saved pick that pointed at either so play falls back.
(() => { try { if (localStorage.getItem('kemy-tracks-mig2')) return; for (const k of ['kemy-theme-track', 'kemy-radio-track']) { const v = localStorage.getItem(k); if (v === '5' || v === '9') localStorage.removeItem(k); } localStorage.setItem('kemy-tracks-mig2', '1'); } catch { /* */ } })();
// '' = not asked yet, 'play', 'mute' (paused, tap to resume), 'off' (never starts, button hidden)
export function getMode() { const m = ls.get(MODE); if (m === 'play' || m === 'mute' || m === 'off') return m; if (ls.get(OLD) === '1') return 'play'; return ''; }
export function getVolume() { const v = parseFloat(ls.get(VOLK)); return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : DEFAULT_VOL; }
const emit = () => document.dispatchEvent(new CustomEvent('kemy-theme', { detail: { playing: isPlaying(), mode: getMode() } }));
export function setMode(m, { start = true } = {}) {
  ls.set(MODE, m);
  if (m === 'play') { if (start) play(); } else stop();
  emit(); paintFab();
}
export function setVolume(v) { ls.set(VOLK, String(v)); const out = heard(v); if (gain && actx && el && !el.paused) { const g = gain.gain; g.cancelScheduledValues(actx.currentTime); g.setTargetAtTime(out, actx.currentTime, 0.05); } else if (el && !actx) el.volume = out; }
// legacy API (old Settings checkbox)
export const bgmOn = () => getMode() === 'play';
export const setBgm = (on) => setMode(on ? 'play' : 'mute');

// Calm screens where the theme may play and the floating button shows.
const CALM = /^(#\/(me|home|u\/[^/]+|pals(?:\/(?:gallery|shop))?|settings|notifications))$/i;
const LOUD = /^#\/(watch|feed|post|live|game|games|park|new|explore|series|chat|messages|movie|create|songs|music)/i;
const calmNow = () => CALM.test(location.hash || '') || !!document.querySelector('.welcome-modal, #welcome-title');

let el = null, actx = null, gain = null, analyser = null, stopT = 0, wasPlaying = false, iosVol = false;
export const themeAnalyser = () => analyser;
export const themeEl = () => el;
export function isPlaying() { return !!el && !el.paused && !el.dataset.stopping; }
function otherMediaPlaying() { return [...document.querySelectorAll('video, audio')].some((m) => m !== el && !m.paused && !m.ended && !m.muted && m.volume > 0); }
function ensureEl() {
  if (el) return el;
  el = new Audio(); const t = TRACKS[cur]; el.preload = t.lazy ? 'none' : 'auto'; el.loop = false; el.dataset.kemyTheme = '1'; if (!t.lazy) el.src = t.src;
  el.addEventListener('ended', () => { const pk = getPick(); if (pk !== 'all' && pk !== 'shuffle') { el.currentTime = 0; el.play().catch(() => {}); return; } loadTrack(nextIndex(), { fetch: true }); el.play().catch(() => {}); }); el.setAttribute('playsinline', '');
  try { const AC = window.AudioContext || window.webkitAudioContext; if (AC) { actx = new AC(); gain = actx.createGain(); gain.gain.value = 0; const srcN = actx.createMediaElementSource(el); srcN.connect(gain); gain.connect(actx.destination); analyser = actx.createAnalyser(); analyser.fftSize = 512; analyser.smoothingTimeConstant = 0.5; srcN.connect(analyser); /* analyser is a dead end: it never changes loudness */ } } catch { actx = null; gain = null; }
  el.addEventListener('play', emit); el.addEventListener('pause', () => { emit(); paintFab(); });
  (window.__kemyAud || (window.__kemyAud = new Set())).add(el); el.addEventListener('playing', () => { el.__kbAt = performance.now(); }); // so the Pals can dance to its beat (js/pals/musicbeat.js)
  return el;
}
function ramp(to, sec) {
  if (actx && gain) { const g = gain.gain, t = actx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(to, t + sec); return; }
  // fallback (no Web Audio): element volume
  const a = el, from = a.volume, t0 = performance.now(); clearInterval(a._f);
  a._f = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / (sec * 1000)); a.volume = from + (to - from) * k; if (k >= 1) clearInterval(a._f); }, 40);
}
// Start (or resume) the theme. Call from a tap. fromStart: welcome screen / egg hatch play the song from the top.
export async function play({ fromStart = false, force = false } = {}) {
  if (document.hidden || otherMediaPlaying()) return false;
  if (!force && getMode() !== 'play') return false;
  const a = ensureEl(); clearTimeout(stopT); delete a.dataset.stopping;
  if (fromStart) { if (cur !== FIRST) loadTrack(FIRST); try { a.currentTime = 0; } catch { /* */ } }
  else if (a.ended) { try { a.currentTime = 0; } catch { /* */ } }
  try { if (actx && actx.state !== 'running') await actx.resume(); } catch { /* */ }
  if (!actx) a.volume = 0; else gain.gain.value = Math.min(gain.gain.value, 0.0001);
  const now = TRACKS[cur];
  if (now.lazy) { a.preload = 'none'; if (a.src !== now.src) a.src = now.src; }
  try { await a.play(); } catch { return false; }
  ramp(heard(getVolume()), FADE); emit(); paintFab(); return true;
}
// Fade out and pause (keeps the position so Mute -> Play resumes).
export function stop(sec = FADE) {
  if (!el || el.paused) return; const a = el; a.dataset.stopping = '1'; ramp(0, sec);
  clearTimeout(stopT); stopT = setTimeout(() => { if (a.dataset.stopping) { a.pause(); delete a.dataset.stopping; emit(); paintFab(); } }, sec * 1000 + 60);
  emit(); paintFab();
}
export const silence = () => stop(0.25);
// Welcome screen / egg hatch: play the full song from the start (asks first if never asked).
export function playIntro() { const m = getMode(); if (m === '') { ask(); return Promise.resolve(false); } return m === 'play' ? play({ fromStart: true }) : Promise.resolve(false); }
export const playShort = playIntro;
function nextIndex() { const pk = getPick(); const list = ORDER.filter((i) => TRACKS[i]); if (!list.length) return 0; if (pk === 'shuffle') { if (list.length < 2) return list[0]; let n; do n = list[Math.floor(Math.random() * list.length)]; while (n === cur); return n; } if (pk !== 'all' && TRACKS[+pk]) return +pk; const at = list.indexOf(cur); return list[(at + 1) % list.length]; }
// Lazy tracks (the mp3) stay unfetched until playback. fetch:false only remembers the index.
function loadTrack(i, { fetch } = {}) {
  if (!TRACKS[i]) i = FIRST; cur = i; const t = TRACKS[i]; const doFetch = fetch != null ? fetch : !t.lazy;
  if (el && doFetch) {
    el.preload = t.lazy ? 'none' : 'auto';
    if (!el.getAttribute('src') || el.src !== t.src) { el.src = t.src; if (!t.lazy) el.load(); }
  }
  emit();
}
// Settings: choose the playlist order or one track; starts it if the theme is on.
export function setPick(v) { if (v !== 'all' && v !== 'shuffle' && !TRACKS[+v]) v = 'all'; ls.set(PICK, v); const i = v === 'all' || v === 'shuffle' ? (v === 'shuffle' ? nextIndex() : FIRST) : +v; if (el) { const was = isPlaying(); loadTrack(i, { fetch: was }); if (was) { el.play().catch(() => {}); } } else cur = i; }
export function skip() { if (!el) return; const was = isPlaying(); loadTrack(nextIndex(), { fetch: was }); if (was) el.play().catch(() => {}); }
export function gainInfo() { return { track: cur, title: TRACKS[cur].title, currentTime: el ? el.currentTime : null, webAudio: !!(actx && gain), gain: gain ? gain.gain.value : null, elVolume: el ? el.volume : null, playing: isPlaying(), state: actx ? actx.state : null, mode: getMode(), vol: getVolume(), duration: el ? el.duration : null, src: el ? el.currentSrc : null }; }

// ---- UI: floating button + first-run prompt ----
let fab = null;
function paintFab() {
  if (!fab) return; const m = getMode(); const show = calmNow() && (m === 'play' || m === 'mute');
  fab.hidden = !show; const on = isPlaying();
  fab.textContent = on ? '🎵' : '🔇'; fab.classList.toggle('on', on);
  fab.setAttribute('aria-label', on ? `Kemy's theme is playing. Tap to mute` : `Kemy's theme is muted. Tap to play`); fab.setAttribute('aria-pressed', String(on));
}
export function ask() {
  if (getMode() !== '' || document.getElementById('theme-ask')) return;
  if (popBusy() || cardUp()) { whenQuiet(() => { if (calmNow() && getMode() === '') ask(); }, { key: 'theme-ask', skip: cardUp }); return; } // never on top of a sheet, tour or nudge
  const d = document.createElement('div'); d.id = 'theme-ask'; d.className = 'theme-ask'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Theme song');
  d.innerHTML = `<p><b>Play Kemy’s theme song?</b><small>${THEME_TITLE} · plays softly, stops for videos</small></p><div><button type="button" class="btn btn-sm" data-m="play">🎵 Play</button><button type="button" class="btn btn-sm btn-ghost" data-m="mute">🔇 Mute</button><button type="button" class="btn btn-sm btn-ghost" data-m="off">Turn off</button></div>`;
  d.addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (!b) return; d.remove(); setMode(b.dataset.m, { start: false }); if (b.dataset.m === 'play') play({ fromStart: true }); });
  document.body.appendChild(d);
}
let armed = false;
export function initThemeMusic() {
  if (armed) return; armed = true;
  fab = document.createElement('button'); fab.type = 'button'; fab.className = 'theme-fab'; fab.hidden = true; document.body.appendChild(fab);
  fab.addEventListener('click', (e) => { e.stopPropagation(); if (isPlaying()) setMode('mute'); else { ls.set(MODE, 'play'); play(); } });
  document.addEventListener('play', (e) => { const m = e.target; if (m === el || m.dataset?.kemyTheme) return; if (!m.muted && m.volume > 0) stop(0.25); }, true);
  document.addEventListener('volumechange', (e) => { const m = e.target; if (m !== el && m.tagName && !m.paused && !m.muted && m.volume > 0) stop(0.25); }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { wasPlaying = isPlaying(); if (el) el.pause(); } else if (wasPlaying && getMode() === 'play' && calmNow()) play(); });
  addEventListener('pagehide', () => { if (el) el.pause(); });
  addEventListener('kemy:media-play', (e) => { if (e.detail?.source !== 'kemy-theme') stop(0.25); });
  const route = () => { if (!calmNow() || LOUD.test(location.hash || '')) stop(0.6); paintFab(); const askEl = document.getElementById('theme-ask'); if (!calmNow()) { if (askEl) askEl.remove(); return; } if (getMode() === '') setTimeout(() => { if (calmNow() && getMode() === '') ask(); }, 1200); };
  addEventListener('hashchange', route);
  new MutationObserver(() => paintFab()).observe(document.getElementById('modal-root') || document.body, { childList: true });
  // Browsers need a tap before sound: resume on the first tap on a calm screen when the choice is Play.
  const kick = (e) => { if (e.target.closest?.('.theme-fab, #theme-ask, [data-theme-ctl]')) return; if (getMode() === 'play' && !isPlaying() && calmNow() && !otherMediaPlaying()) play(); };
  document.addEventListener('pointerdown', kick, true); document.addEventListener('keydown', kick, true);
  route();
}
addEventListener('kemy:vol', () => {
  if (!el || el.paused) return;
  const out = heard(getVolume());
  if (gain && actx) { const g = gain.gain; g.cancelScheduledValues(actx.currentTime); g.setTargetAtTime(out, actx.currentTime, 0.05); }
  else el.volume = out;
});
