// Purrvale Action Pack — kid-safe, goofy cartoon action (9+ / E10+).
// 1) Toy Yarn / Water-Balloon Flick  2) Park Boss Showdown (Big Robo-Vac)
// 3) Unlockable Super Cat Moves + Glowing Paw Trails  4) Trampolines, Boost Pads & Rooftop Parkour
// 5) Pet Rescue Squad
// Rules: the player cat NEVER moves on its own. Pads/trampolines only react when the player walks onto them;
// every move/flick fires only from the player's own button tap or key press. No weapons, no scary stuff.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/jsm/libs/meshopt_decoder.module.js';

export function initActionPack(api) {
  const { scene, cat, save, persist, colliders, W } = api;
  const A = {
    built: false, t: 0,
    flicks: [], ammo: 'yarn', targets: [], balloons: [],
    boss: null, bossCd: 0, bell: null, parkT: 0, rings: [], puffs: [],
    cd: { pounce: 0, spin: 0, wave: 0, flick: 0 },
    dash: null, trailOn: save.apTrail !== false, trailStyle: save.apTrailStyle || 0, prints: [], lastPrint: null, printSide: 1,
    tramps: [], boosts: [], decks: [], fish: [], boostT: 0, launch: null,
    squad: false, squadList: [], squadCd: 0, squadScan: 0,
    fx: [],
  };
  const S = save.actionPack = Object.assign({ bossWins: 0, fish: [], targets: 0 }, save.actionPack || {});

  // ------------------------------------------------------------------ helpers
  const sfx = (name) => { try { api.sfx && api.sfx[name] && api.sfx[name](); } catch (e) {} };
  const spark = (x, y, z, e) => { try { api.sparkle(x, y, z, e); } catch (e2) {} };
  const level = () => { try { return api.level(); } catch (e) { return 1; } };
  const playing = () => { try { return api.isPlaying(); } catch (e) { return false; } };
  const outdoors = () => { try { return api.outdoors(); } catch (e) { return false; } };
  const coins = n => { save.coins = (save.coins || 0) + n; persist(); try { api.updateCoins(); } catch (e) {} };
  const xp = n => { save.actXp = (save.actXp || 0) + n; persist(); try { api.updateStatus(); } catch (e) {} };
  const dist = (x0, z0, x1, z1) => Math.hypot(x1 - x0, z1 - z0);
  const fwd = () => [Math.sin(cat.yaw), Math.cos(cat.yaw)];
  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.6, metalness: o.metal ?? 0, emissive: o.emissive || '#000000', emissiveIntensity: o.ei ?? 1, transparent: !!o.transparent, opacity: o.opacity ?? 1 });
  function emojiPlane(e, size, flat = true) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
    g.font = '96px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, 64, 70);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
    if (flat) m.rotation.x = -Math.PI / 2; return m;
  }
  function emojiSprite(e, s) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
    g.font = '96px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, 64, 70);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthTest: false }));
    sp.scale.setScalar(s); return sp;
  }
  function confetti(x, y, z, n = 14) {
    const cols = ['#ff5fa2', '#ffd23f', '#5fc4ff', '#7ee07a', '#c58bff', '#ff9f43'];
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.02), new THREE.MeshBasicMaterial({ color: cols[i % cols.length] }));
      m.position.set(x, y, z); scene.add(m);
      const a = Math.random() * Math.PI * 2, sp = 1.2 + Math.random() * 2.2;
      A.fx.push({ o: m, t: 0, life: 1.1 + Math.random() * 0.5, vx: Math.cos(a) * sp, vy: 2.5 + Math.random() * 2.5, vz: Math.sin(a) * sp, spin: true });
    }
  }
  function burst(x, y, z, color, r = 1.2) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7 }));
    m.position.set(x, y, z); scene.add(m); A.fx.push({ o: m, t: 0, life: 0.4, scaleTo: r / 0.3, fade: true });
  }
  function stepFx(dt) {
    for (let i = A.fx.length - 1; i >= 0; i--) {
      const f = A.fx[i]; f.t += dt; const k = f.t / f.life;
      if (f.vx !== undefined) { f.vy -= 7 * dt; f.o.position.x += f.vx * dt; f.o.position.y += f.vy * dt; f.o.position.z += f.vz * dt; }
      if (f.spin) { f.o.rotation.x += dt * 6; f.o.rotation.y += dt * 4; }
      if (f.scaleTo) f.o.scale.setScalar(1 + (f.scaleTo - 1) * k);
      if (f.fade && f.o.material) f.o.material.opacity = 0.7 * (1 - k);
      if (f.follow) f.o.position.copy(f.follow());
      if (k >= 1) { scene.remove(f.o); A.fx.splice(i, 1); }
    }
  }
  let toastEl = null, toastT = 0;
  function toast(html, secs = 2.2) { if (!toastEl) return; toastEl.innerHTML = html; toastEl.classList.remove('hidden'); toastT = secs; }

  // ------------------------------------------------------------------ UI
  const hud = document.getElementById('hud') || document.body;
  const ui = document.createElement('div'); ui.id = 'apBar'; ui.className = 'apClosed';
  ui.innerHTML =
    '<button id="apToggle" class="apBtn apToggle" aria-label="action moves"><span>⚡</span></button>' +
    '<div id="apMoves">' +
    '<button class="apBtn" id="apFlick" aria-label="flick yarn or water balloon"><span class="apIco">🧶</span><small>Flick</small><i class="apSwap" id="apSwap" aria-label="switch toy">💧</i><b class="apCd"></b></button>' +
    '<button class="apBtn" id="apPounce" aria-label="pounce dash"><span class="apIco">🐾</span><small>Pounce</small><b class="apCd"></b><i class="apLock hidden">Lv1</i></button>' +
    '<button class="apBtn" id="apSpin" aria-label="spin swat"><span class="apIco">🌀</span><small>Spin</small><b class="apCd"></b><i class="apLock">Lv2</i></button>' +
    '<button class="apBtn" id="apWave" aria-label="super purr wave"><span class="apIco">✨</span><small>Wave</small><b class="apCd"></b><i class="apLock">Lv3</i></button>' +
    '<button class="apBtn" id="apTrail" aria-label="glowing paw trail"><span class="apIco">🌈</span><small>Trail</small></button>' +
    '<button class="apBtn" id="apSquad" aria-label="pet rescue squad"><span class="apIco">📣</span><small>Squad</small></button>' +
    '</div>';
  hud.appendChild(ui);
  toastEl = document.createElement('div'); toastEl.id = 'apToast'; toastEl.className = 'hidden'; hud.appendChild(toastEl);
  const bossBar = document.createElement('div'); bossBar.id = 'apBossBar'; bossBar.className = 'hidden';
  bossBar.innerHTML = '<div class="apBossName">👑🤖 Big Robo-Vac</div><div class="apBossTrack"><i id="apBossFill"></i></div>';
  hud.appendChild(bossBar);
  const fishChip = document.createElement('div'); fishChip.id = 'apFishChip'; fishChip.className = 'hidden'; hud.appendChild(fishChip);
  const $ = id => document.getElementById(id);
  const press = (id, fn) => { const b = $(id); if (!b) return; b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); fn(); }); };
  press('apToggle', () => { ui.classList.toggle('apClosed'); ui.classList.toggle('apOpen'); sfx('pop'); });
  press('apFlick', () => flick());
  press('apPounce', () => superMove('pounce'));
  press('apSpin', () => superMove('spin'));
  press('apWave', () => superMove('wave'));
  press('apTrail', () => cycleTrail());
  press('apSquad', () => toggleSquad());
  const swap = $('apSwap');
  swap.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); toggleAmmo(); });
  addEventListener('keydown', e => {
    if (e.repeat || !playing()) return;
    const tag = (e.target && e.target.tagName) || ''; if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.code === 'KeyF') flick();
    else if (e.code === 'KeyG') toggleAmmo();
    else if (e.code === 'KeyZ' || e.code === 'Digit1') superMove('pounce');
    else if (e.code === 'KeyX' || e.code === 'Digit2') superMove('spin');
    else if (e.code === 'KeyC' || e.code === 'Digit3') superMove('wave');
    else if (e.code === 'KeyQ') toggleSquad();
  });
  function toggleAmmo() { A.ammo = A.ammo === 'yarn' ? 'balloon' : 'yarn'; $('apFlick').querySelector('.apIco').textContent = A.ammo === 'yarn' ? '🧶' : '💧'; swap.textContent = A.ammo === 'yarn' ? '💧' : '🧶'; sfx('pop'); toast(A.ammo === 'yarn' ? '🧶 Yarn Ball ready!' : '💧 Water Balloon ready!', 1.4); }
  function refreshUi() {
    const lv = level();
    for (const [id, need, key] of [['apPounce', 1, 'pounce'], ['apSpin', 2, 'spin'], ['apWave', 3, 'wave']]) {
      const b = $(id); if (!b) continue; const locked = lv < need;
      b.classList.toggle('locked', locked); b.querySelector('.apLock').classList.toggle('hidden', !locked);
      const cd = A.cd[key], max = { pounce: 3, spin: 5, wave: 7 }[key];
      const c = b.querySelector('.apCd'); c.style.height = (cd > 0 ? (cd / max) * 100 : 0) + '%';
    }
    const fc = $('apFlick').querySelector('.apCd'); fc.style.height = (A.cd.flick > 0 ? (A.cd.flick / 0.7) * 100 : 0) + '%';
    $('apTrail').classList.toggle('on', A.trailOn);
    $('apSquad').classList.toggle('on', A.squad);
    const show = playing();
    ui.classList.toggle('apHide', !show);
    const n = S.fish.length; fishChip.classList.toggle('hidden', !(show && n > 0)); fishChip.textContent = '🐠 ' + n + '/' + Math.max(n, A.fish.length || 5);
  }

  // ------------------------------------------------------------------ build world props
  function freeSpot(x, z, r = 0.8) {
    if (!api.solidAt(x, z, 0, r)) return true;
    return false;
  }
  function pickSpot(cands, r = 0.9) { for (const [x, z] of cands) if (freeSpot(x, z, r)) return [x, z]; return cands[0]; }

  function makeDeck(x, z, w, d, h, color, label) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, { rough: 0.8 })); body.position.y = h / 2; body.castShadow = body.receiveShadow = true; g.add(body);
    const topM = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.08, d + 0.12), mat('#fff4fb', { rough: 0.7 })); topM.position.y = h + 0.02; g.add(topM);
    // cute railing posts on the back edge
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 8), mat('#ff8fc7')); p.position.set(sx * (w / 2 - 0.1), h + 0.3, sz * (d / 2 - 0.1)); g.add(p); }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.06), mat('#ffd1ea')); rail.position.set(0, h + 0.52, -(d / 2 - 0.1)); g.add(rail);
    if (label) { const s = emojiSprite(label, 0.7); s.position.set(0, h + 1.2, -(d / 2 - 0.1)); g.add(s); }
    scene.add(g);
    colliders.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h: h + 0.06, top: true, kind: 'apDeck' });
    const deck = { x, z, w, d, h: h + 0.06, g }; A.decks.push(deck); return deck;
  }
  function makeTrampoline(x, z, deck) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const frame = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.09, 10, 28), mat('#7b5cff', { rough: 0.4 })); frame.rotation.x = Math.PI / 2; frame.position.y = 0.26; g.add(frame);
    const bed = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.06, 28), mat('#ffd6f2', { emissive: '#ff9ad5', ei: 0.25 })); bed.position.y = 0.26; bed.name = 'bed'; g.add(bed);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.26, 8), mat('#5b3fd6')); leg.position.set(Math.cos(a) * 0.72, 0.13, Math.sin(a) * 0.72); g.add(leg); }
    const ico = emojiPlane('⬆️', 0.6); ico.position.y = 0.3; g.add(ico);
    scene.add(g);
    A.tramps.push({ x, z, g, bed, deck, cool: 0, bounce: 0 });
  }
  function makeBoost(x, z, yaw) {
    const g = new THREE.Group(); g.position.set(x, 0.02, z); g.rotation.y = yaw;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, 1.6), mat('#37d6c3', { emissive: '#1fc7b3', ei: 0.45 })); g.add(pad);
    for (let i = 0; i < 2; i++) { const ch = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.42, 3), new THREE.MeshBasicMaterial({ color: '#fff9b0' })); ch.rotation.x = -Math.PI / 2; ch.rotation.z = Math.PI; ch.position.set(0, 0.05, 0.3 - i * 0.55); g.add(ch); }
    scene.add(g);
    A.boosts.push({ x, z, g, pad, cool: 0 });
  }
  function makeTarget(x, z) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.12, 20), mat('#8d6bff')); base.position.y = 0.06; g.add(base);
    const board = new THREE.Group(); board.position.y = 0.1; g.add(board);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.08, 24), mat('#fff7d6')); disc.rotation.x = Math.PI / 2; disc.position.y = 0.62; board.add(disc);
    const star = emojiSprite('⭐', 0.7); star.position.set(0, 0.62, 0.06); board.add(star);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8), mat('#ffb347')); post.position.y = 0.25; board.add(post);
    scene.add(g);
    A.targets.push({ x, z, y: 0.72, g, board, up: true, respawn: 0 });
  }
  const BALLOON_COLS = ['#ff5f7a', '#ffd23f', '#5fc4ff', '#7ee07a', '#c58bff', '#ff9f43'];
  function makeBalloon(x, z, i) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 14), mat(BALLOON_COLS[i % BALLOON_COLS.length], { rough: 0.35 })); b.position.y = 2.3; b.scale.y = 1.18; g.add(b);
    const knot = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.12, 8), b.material); knot.position.y = 1.78; knot.rotation.x = Math.PI; g.add(knot);
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.75, 4), mat('#ffffff')); str.position.y = 0.88; g.add(str);
    scene.add(g);
    A.balloons.push({ x, z, y: 2.3, g, b, alive: true, respawn: 0, ph: i * 1.3 });
  }
  function makeFish(deck, dx, dz, id) {
    const g = new THREE.Group(); g.position.set(deck.x + dx, deck.h + 0.55, deck.z + dz);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), mat('#ffc928', { metal: 0.55, rough: 0.3, emissive: '#ffb000', ei: 0.35 })); body.scale.set(1.4, 0.8, 0.6); g.add(body);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.3, 4), body.material); tail.rotation.z = Math.PI / 2; tail.position.x = -0.48; g.add(tail);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.03, 8, 24), new THREE.MeshBasicMaterial({ color: '#fff3a0', transparent: true, opacity: 0.8 })); halo.rotation.x = Math.PI / 2; g.add(halo);
    scene.add(g);
    const got = S.fish.includes(id); g.visible = !got;
    A.fish.push({ id, x: g.position.x, z: g.position.z, y: g.position.y, g, got });
  }
  function makeBell(x, z) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.5, 10), mat('#b07cff')); post.position.y = 0.75; g.add(post);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12, 0, Math.PI * 2, 0, Math.PI / 1.6), mat('#ffd23f', { metal: 0.5, rough: 0.3 })); bell.position.y = 1.45; g.add(bell);
    const crown = emojiSprite('👑', 0.55); crown.position.y = 2.05; g.add(crown);
    scene.add(g);
    A.bell = { x, z, g, bell, cool: 0, near: false };
  }

  function build() {
    if (A.built) return; A.built = true;
    // --- parkour decks + trampolines (trampolines sit on the south side; launch carries the cat onto the deck)
    const d1 = makeDeck(-13, -34.2, 3.6, 3.2, 2.0, '#ff9ecb', '🌳');   // park treehouse platform (west)
    const t1 = pickSpot([[-13, -30.4], [-12.4, -30.4], [-13.6, -30.4]]); makeTrampoline(t1[0], t1[1], d1);
    const d2 = makeDeck(13, -33.2, 3.6, 3.2, 2.0, '#8fd3ff', '🏠');    // park rooftop parkour deck (east)
    const t2 = pickSpot([[13, -29.4], [12.4, -29.4], [13.6, -29.4]]); makeTrampoline(t2[0], t2[1], d2);
    const d3 = makeDeck(-4, -50.6, 4.0, 2.8, 2.2, '#c7a6ff', '⭐');    // park north lookout deck
    const t3 = pickSpot([[-4, -47.0], [-3.2, -47.0], [-4.8, -47.0]]); makeTrampoline(t3[0], t3[1], d3);
    const d4 = makeDeck(76, -25.5, 3.8, 3.2, 2.0, '#ffd27a', '🏠');    // town rooftop deck
    const t4 = pickSpot([[76, -21.6], [75, -21.6], [77, -21.6], [76, -20.6]]); makeTrampoline(t4[0], t4[1], d4);
    const d5 = makeDeck(33.5, -35.2, 3.6, 2.6, 2.0, '#9be7a8', '🏡');  // houses-row yard edge deck
    const t5 = pickSpot([[33.5, -31.8], [32.5, -31.8], [34.5, -31.8]]); makeTrampoline(t5[0], t5[1], d5);
    // golden fish on the decks
    makeFish(d1, 0, 0, 'fish_park_w'); makeFish(d2, 0, 0, 'fish_park_e'); makeFish(d3, 0.8, 0, 'fish_park_n');
    makeFish(d4, 0, 0, 'fish_town'); makeFish(d5, 0, 0, 'fish_houses');
    // boost pads
    for (const [x, z, yaw] of [[-8, -24, 0], [9, -24, 0], [0, -18.2, Math.PI / 2], [24, -18.2, Math.PI / 2], [70, -31, 0], [100, -30, Math.PI / 2], [40, -18.2, Math.PI / 2]]) {
      const p = pickSpot([[x, z], [x + 1, z], [x - 1, z], [x, z + 1]], 0.7); makeBoost(p[0], p[1], yaw);
    }
    // pop-up star targets
    for (const [x, z] of [[-14, -26], [-8, -36], [10, -40], [14, -46], [-12, -46], [86, -31], [72, -40], [40, -19]])
      { const p = pickSpot([[x, z], [x + 1.2, z], [x - 1.2, z], [x, z + 1.2]], 0.6); makeTarget(p[0], p[1]); }
    // floating balloons
    [[-10, -30], [-15, -40], [0, -46], [11, -27], [15, -38], [88, -34], [104, -31], [30, -18]].forEach(([x, z], i) => { const p = pickSpot([[x, z], [x + 1, z], [x - 1, z]], 0.5); makeBalloon(p[0], p[1], i); });
    // boss bell
    const bp = pickSpot([[-9, -41], [-10, -42], [-8, -40]], 0.6); makeBell(bp[0], bp[1]);
    // aim preview dots
    A.dots = [];
    for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.07 + i * 0.004, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75 - i * 0.05 })); m.visible = false; scene.add(m); A.dots.push(m); }
    A.reticle = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 8, 24), new THREE.MeshBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0.9 })); A.reticle.rotation.x = Math.PI / 2; A.reticle.visible = false; scene.add(A.reticle);
    refreshUi();
  }

  // ------------------------------------------------------------------ 1) flick
  function canAct() { return playing() && !cat.caught && !cat.ride && !(api.busy && api.busy()); }
  const humanRole = () => { try { return !!(window.__humanRoleOn && window.__humanRoleOn()); } catch (e) { return false; } };
  function flick() {
    if (humanRole()) return false;   // Animal Catcher / Police Officer: no cat Action Pack moves
    if (!canAct() || A.cd.flick > 0) return false;
    A.cd.flick = 0.7;
    const [fx, fz] = fwd();
    const yarn = A.ammo === 'yarn';
    const m = yarn
      ? new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12), mat('#ff6fb5', { rough: 0.9 }))
      : new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12), mat('#4fc3ff', { rough: 0.15, transparent: true, opacity: 0.85 }));
    m.position.set(cat.pos.x + fx * 0.55, cat.pos.y + 0.55, cat.pos.z + fz * 0.55); scene.add(m);
    A.flicks.push({ o: m, kind: A.ammo, x: m.position.x, y: m.position.y, z: m.position.z, vx: fx * 9.5, vz: fz * 9.5, vy: 3.6, t: 0, trail: 0 });
    sfx(yarn ? 'swoosh' : 'pop');
    return true;
  }
  function updatePreview() {
    if (!A.dots) return;
    const show = playing() && canAct() && outdoors() && !humanRole();
    const [fx, fz] = fwd();
    let px = cat.pos.x + fx * 0.55, py = cat.pos.y + 0.55, pz = cat.pos.z + fz * 0.55, vy = 3.6;
    const dt = 0.07; let lx = px, lz = pz;
    for (let i = 0; i < A.dots.length; i++) {
      for (let k = 0; k < 2; k++) { vy -= 9 * dt; px += fx * 9.5 * dt; pz += fz * 9.5 * dt; py += vy * dt; }
      const d = A.dots[i]; d.visible = show && py > 0.05; d.position.set(px, Math.max(py, 0.08), pz);
      if (py <= 0.1) { lx = px; lz = pz; }
    }
    // landing reticle
    let rx = px, rz = pz;
    A.reticle.visible = show; A.reticle.position.set(rx, 0.06 + Math.max(0, api.groundY ? 0 : 0), rz);
    A.reticle.material.color.set(A.ammo === 'yarn' ? '#ff8fc7' : '#7fd8ff');
    A.reticle.rotation.z = A.t * 1.5;
  }
  function catchers() { try { return api.catchers() || []; } catch (e) { return []; } }
  function hitCatcher(c, kind) {
    c.apStun = Math.max(c.apStun || 0, 3.0);
    spark(c.x, 2.0, c.z, kind === 'yarn' ? '🧶' : '💦');
    try { api.bubble && api.bubble(c, '❓', kind === 'yarn' ? 'Tangled!' : 'Splash!'); } catch (e) {}
    sfx(kind === 'yarn' ? 'boing' : 'splash');
    burst(c.x, 1.2, c.z, kind === 'yarn' ? '#ff8fc7' : '#7fd8ff', 1.6);
  }
  function popTarget(tg) {
    tg.up = false; tg.respawn = 6; tg.board.rotation.x = -Math.PI / 2 * 0.0; tg.down = 0.001;
    confetti(tg.x, 0.8, tg.z, 16); spark(tg.x, 1.4, tg.z, '⭐'); sfx('pop');
    coins(10); xp(1); S.targets = (S.targets || 0) + 1; persist();
    toast('⭐ Target popped! +10 🪙');
    squadCelebrate();
  }
  function popBalloon(b) {
    b.alive = false; b.respawn = 7; b.g.visible = false;
    confetti(b.x, b.y, b.z, 16); spark(b.x, b.y, b.z, '🎈'); sfx('pop');
    coins(10); xp(1); S.targets = (S.targets || 0) + 1; persist();
    toast('🎈 Balloon popped! +10 🪙');
  }
  function updateFlicks(dt) {
    for (let i = A.flicks.length - 1; i >= 0; i--) {
      const p = A.flicks[i]; p.t += dt;
      p.vy -= 9 * dt; p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt;
      p.o.position.set(p.x, p.y, p.z); p.o.rotation.x += dt * 8; p.o.rotation.z += dt * 5;
      p.trail -= dt; if (p.trail <= 0) { p.trail = 0.05; const s = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), new THREE.MeshBasicMaterial({ color: p.kind === 'yarn' ? '#ffb3da' : '#bfeaff', transparent: true, opacity: 0.8 })); s.position.set(p.x, p.y, p.z); scene.add(s); A.fx.push({ o: s, t: 0, life: 0.35, fade: true }); }
      let hit = false;
      for (const b of A.balloons) if (b.alive && dist(p.x, p.z, b.x, b.z) < 0.75 && p.y > 0.25 && p.y < b.y + 0.7) { popBalloon(b); hit = true; break; }
      if (!hit) for (const tg of A.targets) if (tg.up && dist(p.x, p.z, tg.x, tg.z) < 0.7 && p.y < 1.5) { popTarget(tg); hit = true; break; }
      if (!hit) for (const c of catchers()) if (c.P && c.P.root && c.P.root.visible && !['flee', 'leave', 'exitCenter'].includes(c.state) && dist(p.x, p.z, c.x, c.z) < 0.85 && p.y < 2.2) { hitCatcher(c, p.kind); hit = true; break; }
      if (!hit && A.boss && A.boss.alive && dist(p.x, p.z, A.boss.x, A.boss.z) < 1.35 && p.y < 2.4) { damageBoss(p.kind === 'yarn' ? 12 : 14, p.kind === 'yarn' ? '🧶' : '💦', p.kind); hit = true; }
      if (!hit && p.y <= 0.08) { hit = true; burst(p.x, 0.2, p.z, p.kind === 'yarn' ? '#ffb3da' : '#7fd8ff', 0.8); if (p.kind === 'balloon') sfx('splash'); else sfx('boing'); }
      if (hit || p.t > 3) { scene.remove(p.o); A.flicks.splice(i, 1); }
    }
    for (const tg of A.targets) {
      if (!tg.up) { tg.respawn -= dt; tg.board.scale.y += (0.08 - tg.board.scale.y) * Math.min(1, dt * 8); if (tg.respawn <= 0) { tg.up = true; sfx('pop'); } }
      else tg.board.scale.y += (1 - tg.board.scale.y) * Math.min(1, dt * 6);
    }
    for (const b of A.balloons) {
      if (!b.alive) { b.respawn -= dt; if (b.respawn <= 0) { b.alive = true; b.g.visible = true; b.g.scale.setScalar(0.1); } continue; }
      b.g.scale.setScalar(Math.min(1, b.g.scale.x + dt * 2));
      b.b.position.y = 2.3 + Math.sin(A.t * 1.6 + b.ph) * 0.12;
    }
  }

  // ------------------------------------------------------------------ 2) boss
  // Meshy 3D Big Robo-Vac (models/robo_vac.glb). The procedural boss below stays as the fallback
  // while the model loads or if it fails to load.
  const ROBO_VAC_WIDTH = 2.8;          // boss size in metres (widest horizontal span, incl. side brushes)
  let roboVacProto = null, roboVacState = 'idle';
  function loadRoboVac() {
    if (roboVacState !== 'idle') return;
    roboVacState = 'loading';
    try {
      const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder);
      L.load(new URL('../models/robo_vac.glb?v=20261218rv', import.meta.url).href, (gltf) => {
        try {
          const model = gltf.scene;
          model.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(model);
          const size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
          const k = ROBO_VAC_WIDTH / Math.max(size.x, size.z, 1e-3);
          // centre horizontally, sit flush on the ground (y = 0); the model already faces +Z (forward)
          model.position.set(model.position.x - ctr.x, model.position.y - box.min.y, model.position.z - ctr.z);
          const fit = new THREE.Group(); fit.add(model); fit.scale.setScalar(k);
          const proto = new THREE.Group(); proto.add(fit);
          proto.userData.height = size.y * k;
          proto.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
          roboVacProto = proto; roboVacState = 'ready';
          if (A.boss) applyMeshyBoss(A.boss);
        } catch (e) { roboVacState = 'error'; console.warn('[actionPack] robo_vac.glb normalize', e); }
      }, undefined, (e) => { roboVacState = 'error'; console.warn('[actionPack] robo_vac.glb failed, keeping procedural boss', e); });
    } catch (e) { roboVacState = 'error'; console.warn('[actionPack] robo_vac loader', e); }
  }
  function applyMeshyBoss(b) {
    if (!roboVacProto || !b || b.meshy) return;
    const m = roboVacProto.clone(true);
    const mats = [];
    m.traverse(o => {
      if (!o.isMesh) return;
      const cl = (mm) => { const c = mm.clone(); if (c.emissive) mats.push(c); return c; };
      o.material = Array.isArray(o.material) ? o.material.map(cl) : cl(o.material);
    });
    // hide the procedural body, keep the boss top hat, crown and glowing shield rings
    for (const ch of b.g.children) if (ch !== b.hat && ch !== b.shield && ch !== b.shield2) ch.visible = false;
    b.g.add(m);
    const h = roboVacProto.userData.height || 1.7;
    b.hat.position.y = Math.max(b.hat.position.y, h + 0.04);
    b.meshy = m; b.meshyMats = mats; b.meshyH = h;
  }
  function makeBossMesh() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.1, 0.7, 28), mat('#6fd3ff', { rough: 0.4 })); body.position.y = 0.5; body.castShadow = true; g.add(body);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.95, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat('#ffd23f', { rough: 0.35 })); dome.position.y = 0.85; g.add(dome);
    const bumper = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.14, 10, 32), mat('#ff6fb5', { rough: 0.5 })); bumper.rotation.x = Math.PI / 2; bumper.position.y = 0.22; g.add(bumper);
    const bump2 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.2), mat('#ffffff')); bump2.position.set(0, 0.22, 1.12); g.add(bump2);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), mat('#ffffff', { rough: 0.2 })); eye.position.set(s * 0.34, 1.2, 0.62); g.add(eye);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), mat('#2b2140')); pupil.position.set(s * 0.34, 1.2, 0.83); g.add(pupil);
    }
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 8, 16, Math.PI), mat('#2b2140')); smile.position.set(0, 1.0, 0.86); smile.rotation.z = Math.PI; g.add(smile);
    const hat = new THREE.Group(); hat.position.y = 1.78;
    const hb = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.36, 16), mat('#8d5bff')); hb.position.y = 0.18; hat.add(hb);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.06, 20), mat('#7a48f0')); hat.add(brim);
    const crown = emojiSprite('👑', 0.5); crown.position.y = 0.62; hat.add(crown);
    g.add(hat);
    const shield = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.05, 8, 40), new THREE.MeshBasicMaterial({ color: '#a6f0ff', transparent: true, opacity: 0.75 })); shield.rotation.x = Math.PI / 2; shield.position.y = 0.12; g.add(shield);
    const shield2 = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.035, 8, 40), new THREE.MeshBasicMaterial({ color: '#ffd6f2', transparent: true, opacity: 0.6 })); shield2.rotation.x = Math.PI / 2; shield2.position.y = 0.08; g.add(shield2);
    return { g, bumper, bump2, hat, shield, shield2, body };
  }
  function spawnBoss() {
    if (A.boss && A.boss.alive) return A.boss;
    if (A.boss) removeBoss();
    const spot = pickSpot([[-9, -45], [-10, -46], [-7, -47], [-11, -44], [0, -49]], 1.4);
    const M = makeBossMesh(); M.g.position.set(spot[0], 0, spot[1]); M.g.scale.setScalar(0.01); scene.add(M.g);
    loadRoboVac();
    A.boss = { ...M, x: spot[0], z: spot[1], hp: 100, max: 100, alive: true, t: 0, atkT: 3.2, hitCd: 0, yaw: 0, spawn: 0.6, helpers: [], helpT: 1.5, vx: 0, vz: 0 };
    applyMeshyBoss(A.boss);
    tbOnSpawn(A.boss);
    bossBar.classList.remove('hidden'); updateBossBar();
    sfx('fanfare'); toast('👑 Boss Showdown! Boop the Big Robo-Vac!', 3);
    confetti(spot[0], 1.5, spot[1], 20);
    return A.boss;
  }
  function removeBoss() { if (A.boss) { scene.remove(A.boss.g); if (A.boss.hat.parent === scene) scene.remove(A.boss.hat); } A.boss = null; bossBar.classList.add('hidden'); for (const r of A.rings) scene.remove(r.o); A.rings.length = 0; }
  function updateBossBar() { const f = document.getElementById('apBossFill'); if (f && A.boss) f.style.width = Math.max(0, A.boss.hp / A.boss.max * 100) + '%'; }
  function damageBoss(n, ico = '✨', kind = 'hit', npc = false) {
    const b = A.boss; if (!b || !b.alive) return;
    if (tbLocalHit(n, ico, kind, npc)) return;   // multiplayer: host applies, followers relay
    b.hp = Math.max(0, b.hp - n); b.hitCd = 0.25; updateBossBar();
    spark(b.x, 2.3, b.z, ico); burst(b.x, 1.0, b.z, '#fff3a0', 1.8); sfx('boing');
    if (tbOnline() && !npc) tbNoteHit(tbPid(), tbName(), n);
    if (tbOnline()) { tbSend('boss_fx', { rid: b.rid || 0, ico, by: tbPid() }); TB.sendAt = 0; }
    if (b.hp <= 0) defeatBoss();
  }
  function defeatBoss() {
    const b = A.boss; if (!b || !b.alive) return; b.alive = false; b.defeatT = 0;
    // hat pops off
    scene.attach(b.hat); b.hatFly = { vy: 5, vx: 1.5, vz: 0.8 };
    confetti(b.x, 1.8, b.z, 40); sfx('fanfare');
    coins(75); xp(3); S.bossWins = (S.bossWins || 0) + 1; persist();
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; spark(b.x + Math.cos(a) * 1.4, 1.2, b.z + Math.sin(a) * 1.4, i % 2 ? '⭐' : '🪙'); }
    toast('🎉 Boss booped! +75 🪙 ⭐ Boss wins: ' + S.bossWins, 3.5);
    squadCelebrate();
    A.bossCd = 75; if (A.bell) A.bell.cool = 20;
    tbOnDefeat(b);
  }
  function updateBoss(dt) {
    if (TB.boopCd > 0) TB.boopCd -= dt;
    if (tbFrame(dt)) return;   // multiplayer follower: render the host's Big Robo-Vac
    if (A.bossCd > 0) A.bossCd -= dt;
    const inPark = W.areaOf(cat.pos.x, cat.pos.z) === 'park';
    // bell trigger: walking up to the bell rings it (player chose to walk there)
    if (A.bell) {
      const bl = A.bell; bl.cool = Math.max(0, bl.cool - dt); bl.g.visible = true;
      bl.bell.rotation.z = Math.sin(A.t * 3) * 0.08;
      const near = dist(cat.pos.x, cat.pos.z, bl.x, bl.z) < 1.5;
      if (near && !bl.near && bl.cool <= 0 && !(A.boss && A.boss.alive)) { spawnBoss(); bl.cool = 4; }
      if (near && !bl.near && A.bossCd > 0 && !(A.boss && A.boss.alive)) toast('🤖 Robo-Vac is recharging… ' + Math.ceil(A.bossCd) + 's', 1.6);
      bl.near = near;
    }
    // periodic showdown while exploring the park
    if (inPark && playing()) { A.parkT += dt; if (A.parkT > 150 && A.bossCd <= 0 && !(A.boss && A.boss.alive)) { A.parkT = 0; spawnBoss(); } } else A.parkT = Math.max(0, A.parkT - dt * 0.5);
    const b = A.boss; if (!b) { bossBar.classList.toggle('hidden', true); return; }
    b.t += dt;
    const dp = dist(cat.pos.x, cat.pos.z, b.x, b.z);
    bossBar.classList.toggle('hidden', !(b.alive && (inPark || dp < 30 || tbOnline())));
    if (!tbOnline()) tbUpdateHud(dt);
    if (b.spawn > 0) { b.spawn -= dt; b.g.scale.setScalar(Math.max(0.01, 1 - b.spawn / 0.6)); }
    b.bumper.rotation.z += dt * 2.5; b.shield.rotation.z += dt * 1.2; b.shield2.rotation.z -= dt * 0.9;
    b.g.position.y = Math.abs(Math.sin(b.t * 4)) * 0.06;
    if (!b.alive) {
      b.defeatT += dt;
      if (b.hatFly) { const h = b.hatFly; h.vy -= 10 * dt; b.hat.position.x += h.vx * dt; b.hat.position.y += h.vy * dt; b.hat.position.z += h.vz * dt; b.hat.rotation.z += dt * 5; if (b.hat.position.y < 0.1) { b.hat.position.y = 0.1; h.vy = 0; h.vx = 0; h.vz = 0; } }
      b.g.rotation.z = Math.sin(b.defeatT * 10) * 0.15 * Math.max(0, 1 - b.defeatT / 2);
      const k = Math.max(0.01, 1 - Math.max(0, b.defeatT - 2.5) / 1.2); b.g.scale.setScalar(k); if (b.hat) b.hat.scale.setScalar(k);
      if (b.defeatT > 3.8) removeBoss();
      return;
    }
    if (b.hitCd > 0) { b.hitCd -= dt; b.body.material.emissive.set('#ffffff'); b.body.material.emissiveIntensity = 0.6; if (b.meshyMats) for (const mm of b.meshyMats) { mm.emissive.set('#ffffff'); mm.emissiveIntensity = 0.45; } }
    else { b.body.material.emissive.set('#000000'); if (b.meshyMats) for (const mm of b.meshyMats) mm.emissive.set('#000000'); }
    // gentle roaming around its arena, drifting toward the player slowly when far
    const home = { x: b.x, z: b.z };
    let tx = b.x + Math.sin(b.t * 0.5) * 0.0, tz = b.z;
    if (inPark && dp > 3.5 && dp < 22) { tx = cat.pos.x; tz = cat.pos.z; }
    else { tx = b.x + Math.cos(b.t * 0.6) * 2; tz = b.z + Math.sin(b.t * 0.6) * 2; }
    const dx = tx - b.x, dz = tz - b.z, dd = Math.hypot(dx, dz);
    if (dd > 0.3 && !(inPark && dp < 3.5 && dp > 0)) {
      const sp = 1.1, nx = b.x + dx / dd * sp * dt, nz = b.z + dz / dd * sp * dt;
      if (freeSpot(nx, nz, 1.1) && W.areaOf(nx, nz) === 'park') { b.x = nx; b.z = nz; }
      b.yaw = Math.atan2(dx, dz);
    }
    if (dp < 22) b.yaw = Math.atan2(cat.pos.x - b.x, cat.pos.z - b.z);
    b.g.position.x = b.x; b.g.position.z = b.z; b.g.rotation.y = b.yaw;
    // attacks: telegraphed glowing push-ring, then a gentle bump
    b.atkT -= dt;
    if (b.atkT <= 0 && inPark && dp < 14) {
      b.atkT = 4.2;
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 40), new THREE.MeshBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(b.x, 0.05, b.z); scene.add(ring);
      A.rings.push({ o: ring, x: b.x, z: b.z, r: 1.0, warn: 0.9, hit: false });
      sfx('pop');
    }
    for (let i = A.rings.length - 1; i >= 0; i--) {
      const r = A.rings[i];
      if (r.warn > 0) { r.warn -= dt; r.o.material.opacity = 0.35 + Math.sin(A.t * 14) * 0.2; if (r.warn <= 0) r.o.material.color.set('#ff9ad5'); continue; }
      r.r += 3.2 * dt; r.o.scale.setScalar(r.r); r.o.material.opacity = Math.max(0, 0.7 - r.r / 9);
      const d = dist(cat.pos.x, cat.pos.z, r.x, r.z);
      if (!r.hit && Math.abs(d - r.r) < 0.45 && cat.pos.y < 1.2) {
        r.hit = true;
        // gentle cartoon bump: small hop + sparkle, never a loss
        if (cat.grounded) { cat.vy = 2.6; cat.grounded = false; }
        spark(cat.pos.x, cat.pos.y + 0.9, cat.pos.z, '💫'); sfx('boing');
      }
      if (r.r > 8) { scene.remove(r.o); A.rings.splice(i, 1); }
    }
    // helpers: sisters + squad pets dart in and bonk the boss
    b.helpT -= dt;
    if (b.helpT <= 0 && inPark) {
      b.helpT = 2.6;
      const mates = sisterNpcs().filter(n => dist(n.pos.x, n.pos.z, b.x, b.z) < 16);
      for (const m of mates) {
        if (m.social || m.hop || m.acHeld) continue;
        m.apHelp = { t: 0, phase: 'go' };
      }
    }
    for (const m of sisterNpcs()) {
      const h = m.apHelp; if (!h) continue;
      if (!b.alive || m.social || m.acHeld) { m.apHelp = null; continue; }
      h.t += dt;
      if (h.phase === 'go') {
        const a = Math.atan2(m.pos.x - b.x, m.pos.z - b.z), gx = b.x + Math.sin(a) * 1.6, gz = b.z + Math.cos(a) * 1.6;
        steer(m, gx, gz, 3.2, dt);
        if (dist(m.pos.x, m.pos.z, b.x, b.z) < 2.0) { h.phase = 'bonk'; h.t = 0; damageBoss(6, '🐾', 'helper', true); spark(m.pos.x, m.pos.y + 1.0, m.pos.z, '💪'); }
        if (h.t > 6) m.apHelp = null;
      } else if (h.t > 0.8) { m.apHelp = null; }
    }
  }


  // ================================================================== 6) MULTIPLAYER TEAM BOSS FIGHTS (Big Robo-Vac)
  // In a multiplayer room ONE host (the shared-world host: lowest active pid, sticky across failover) simulates the
  // Big Robo-Vac and publishes compact snapshots (~7 Hz + instantly on spawn / hit / phase change / defeat).
  // Everyone else renders exactly that boss (smoothly interpolated), so the whole room sees the same Robo-Vac.
  // Non-host hits go to the host as boss_hit { dmg, byPid, byName, kind }; the host applies them and rebroadcasts.
  // Solo "Play Alone" (MP not enabled) never enters this path: the boss behaves exactly as before.
  const TB = {
    seq: 0, sendAt: 0, lastSig: '', wasHost: null, wasOnline: false, snapHost: null, lastSnapAt: 0, lastSnapSeq: -1,
    buf: [], rid: 0, hits: {}, recent: [], comboCd: 0, parts: new Set(), rewarded: new Set(), seenRid: new Set(), wonRid: new Set(),
    reqAt: 0, rallyT: 0, rally: null, boopCd: 0, n: 1, baseMax: 100, contrib: {},
  };
  const TB_SNAP_MS = 140, TB_COMBO_WIN = 3.5, TB_TEAM_COINS = 25;
  const mpRef = () => { try { return api.mp ? api.mp() : null; } catch (e) { return null; } };
  const tbOnline = () => { const M = mpRef(); return !!(M && M.enabled && M.connected); };
  function tbHostId() {
    const M = mpRef(); if (!tbOnline()) return null;
    const ids = M.roomPlayers ? M.roomPlayers() : [M.pid];
    if (TB.snapHost && ids.includes(TB.snapHost)) return TB.snapHost;
    return M.worldHostId ? M.worldHostId() : M.pid;
  }
  const tbIsHost = () => { const h = tbHostId(); const M = mpRef(); return !!h && !!M && h === M.pid; };
  const tbFollower = () => tbOnline() && !tbIsHost();
  function tbPlayers() { const M = mpRef(); if (!tbOnline()) return 1; try { return Math.max(1, (M.roomPlayers ? M.roomPlayers() : [M.pid]).length); } catch (e) { return 1; } }
  const tbR2 = v => Math.round((+v || 0) * 100) / 100;
  function tbSend(ev, p) { const M = mpRef(); try { if (tbOnline() && M.sendWorld) M.sendWorld(ev, p); } catch (e) {} }
  const tbName = () => { try { return (api.myName && api.myName()) || 'Friend'; } catch (e) { return 'Friend'; } };
  const tbPid = () => { const M = mpRef(); return M ? M.pid : 'me'; };
  // team scaling: base HP for 1 player, +40% per extra player, capped at 3x so fights stay punchy
  function tbScaledMax(base, n) { return Math.round(base * Math.min(3, 1 + 0.4 * Math.max(0, n - 1))); }
  function tbScaleForRoom(b) {
    if (!b || !b.alive || !tbOnline()) return;
    const n = tbPlayers(); if (n <= TB.n) return;   // only grows (players leaving never shrinks the fight)
    const newMax = tbScaledMax(b.baseMax || 100, n);
    if (newMax > b.max) { const add = newMax - b.max; b.max = newMax; b.hp = Math.min(b.max, b.hp + add); }
    TB.n = n; updateBossBar();
  }

  // ---- team HUD elements (created once, only shown in multiplayer) ----
  let tbMeta = null, tbRallyBtn = null, tbBoopBtn = null, tbPtr = null, tbBanner = null;
  function tbBuildUi() {
    if (tbMeta) return;
    tbMeta = document.createElement('div'); tbMeta.id = 'apTeamMeta'; tbMeta.className = 'hidden';
    tbMeta.innerHTML = '<span id="apTeamN">👥 1 Player</span><button id="apTeamRally" type="button">📣 Call Team to Park!</button><button id="apTeamBoop" type="button" class="hidden">🐾 Boop Boss!</button>';
    bossBar.appendChild(tbMeta);
    tbRallyBtn = tbMeta.querySelector('#apTeamRally'); tbBoopBtn = tbMeta.querySelector('#apTeamBoop');
    tbRallyBtn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); tbRallyCall(true); });
    tbBoopBtn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); tbHumanBoop('boop'); });
    tbPtr = document.createElement('div'); tbPtr.id = 'apTeamPtr'; tbPtr.className = 'hidden';
    tbPtr.innerHTML = '<span class="apPtrArrow">⬆️</span><span class="apPtrTxt">🤖 Boss at the Park!</span>';
    hud.appendChild(tbPtr);
    tbBanner = document.createElement('div'); tbBanner.id = 'apTeamBanner'; tbBanner.className = 'hidden'; hud.appendChild(tbBanner);
  }
  let tbBannerT = 0;
  function tbShowBanner(html, secs = 4.5) { tbBuildUi(); tbBanner.innerHTML = html; tbBanner.classList.remove('hidden'); tbBannerT = secs; }
  function tbChime() { sfx('clink'); setTimeout(() => sfx('pop'), 90); }

  function tbUpdateHud(dt) {
    tbBuildUi();
    if (tbBannerT > 0) { tbBannerT -= dt; if (tbBannerT <= 0) tbBanner.classList.add('hidden'); }
    const on = tbOnline(), b = A.boss;
    const showTeam = on && !!b && !bossBar.classList.contains('hidden');
    tbMeta.classList.toggle('hidden', !showTeam);
    bossBar.classList.toggle('apTeam', showTeam);
    if (showTeam) {
      const n = tbPlayers();
      const el = tbMeta.querySelector('#apTeamN'); if (el) el.textContent = '👥 ' + n + (n === 1 ? ' Player' : ' Players');
      tbBoopBtn.classList.toggle('hidden', !(humanRole() && b.alive && dist(cat.pos.x, cat.pos.z, b.x, b.z) < 3.4));
    }
    // rally pointer for friends away from the park (visual only — never moves the player)
    if (TB.rallyT > 0) TB.rallyT -= dt;
    const inPark = W.areaOf(cat.pos.x, cat.pos.z) === 'park';
    const showPtr = on && TB.rallyT > 0 && !!b && b.alive && !inPark && playing();
    tbPtr.classList.toggle('hidden', !showPtr);
    if (showPtr) {
      const tx = b.x, tz = b.z;
      const want = Math.atan2(tx - cat.pos.x, tz - cat.pos.z);
      let rel = want - cat.yaw; while (rel > Math.PI) rel -= Math.PI * 2; while (rel < -Math.PI) rel += Math.PI * 2;
      const ar = tbPtr.querySelector('.apPtrArrow'); if (ar) ar.style.transform = 'rotate(' + (-rel) + 'rad)';
      const tx2 = tbPtr.querySelector('.apPtrTxt'); if (tx2) tx2.textContent = '🤖 Boss at the Park! ' + Math.round(dist(cat.pos.x, cat.pos.z, tx, tz)) + ' m';
    }
  }
  function tbRallyCall(manual) {
    if (!tbOnline() || !A.boss || !A.boss.alive) return;
    tbSend('boss_rally', { rid: A.boss.rid || 0, name: tbName(), x: tbR2(A.boss.x), z: tbR2(A.boss.z) });
    tbRallyShow(tbName(), true);
    if (manual) sfx('clink');
  }
  function tbRallyShow(name, mine) {
    TB.rallyT = 25;
    const inPark = W.areaOf(cat.pos.x, cat.pos.z) === 'park';
    if (mine) toast('📣 Team called to the Park!', 2);
    else { toast('📣 ' + name + ' started the Team Boss fight! ' + (inPark ? 'Help boop the Big Robo-Vac!' : 'Head to the Park!'), 3.5); sfx('clink'); }
  }

  // ---- contribution / combo tracking (host) ----
  function tbNoteHit(pid, name, dmg) {
    if (!pid) return;
    TB.parts.add(pid);
    const c = TB.contrib[pid] = TB.contrib[pid] || { name: name || 'Friend', dmg: 0, hits: 0 };
    c.dmg += dmg; c.hits++; if (name) c.name = name;
    const now = performance.now() / 1000;
    TB.recent = TB.recent.filter(h => now - h.t < TB_COMBO_WIN);
    const others = new Set(TB.recent.filter(h => h.pid !== pid).map(h => h.pid));
    TB.recent.push({ pid, t: now });
    if (others.size >= 1 && now > TB.comboCd) {
      TB.comboCd = now + 4;
      const bonus = Math.max(4, Math.round((A.boss ? A.boss.max : 100) * 0.04));
      tbComboShow();
      tbSend('boss_combo', { rid: A.boss ? A.boss.rid : 0 });
      if (A.boss && A.boss.alive) { A.boss.hp = Math.max(0, A.boss.hp - bonus); updateBossBar(); if (A.boss.hp <= 0) defeatBoss(); }
      TB.sendAt = 0;
    }
  }
  function tbComboShow() { tbShowBanner('<b>⚡ TEAM COMBO!</b> +Bonus Damage!', 2.2); tbChime(); }

  // ---- damage entry point used by every local attack ----
  function tbLocalHit(n, ico, kind, npc) {
    if (!tbOnline()) return false;
    const b = A.boss; if (!b || !b.alive) return false;
    if (tbIsHost()) {
      tbApplyDamage(n, ico, npc ? null : tbPid(), npc ? null : tbName(), kind);
    } else {
      // optimistic local feedback; the host applies the real damage and sends back the HP
      b.hitCd = 0.25; spark(b.x, 2.3, b.z, ico); burst(b.x, 1.0, b.z, '#fff3a0', 1.8); sfx('boing');
      tbSend('boss_hit', { rid: b.rid || 0, dmg: n, byName: tbName(), kind: kind || 'hit', ico, npc: npc ? 1 : 0 });
    }
    return true;
  }
  function tbApplyDamage(n, ico, pid, name, kind) {
    const b = A.boss; if (!b || !b.alive) return;
    n = Math.max(0, Math.min(60, +n || 0));
    b.hp = Math.max(0, b.hp - n); b.hitCd = 0.25; updateBossBar();
    spark(b.x, 2.3, b.z, ico); burst(b.x, 1.0, b.z, '#fff3a0', 1.8); sfx('boing');
    if (pid) tbNoteHit(pid, name, n);
    tbSend('boss_fx', { rid: b.rid || 0, ico, by: pid || null });
    if (b.hp <= 0) defeatBoss();
    TB.sendAt = 0;
  }

  // ---- spawn / defeat hooks ----
  function tbOnSpawn(b) {
    if (!tbOnline()) return;
    TB.rid++; b.rid = TB.rid; b.baseMax = 100;
    TB.n = tbPlayers(); b.max = tbScaledMax(100, TB.n); b.hp = b.max;
    TB.parts = new Set(); TB.contrib = {}; TB.recent = [];
    TB.seenRid.add(b.rid);
    updateBossBar();
    TB.sendAt = 0;
    if (tbIsHost()) tbRallyCall(false);
  }
  function tbOnDefeat(b) {
    if (!tbOnline()) return false;
    TB.parts.add(tbPid());
    const names = tbTeamNames();
    TB.wonRid.add(b.rid || 0);
    tbSend('boss_defeat', { rid: b.rid || 0, names, cd: 75 });
    tbTeamVictory(b.rid || 0, names, true);
    TB.sendAt = 0;
    return true;
  }
  function tbTeamNames() {
    const out = [];
    const M = mpRef();
    for (const pid of TB.parts) {
      if (M && pid === M.pid) out.push(tbName());
      else if (TB.contrib[pid]) out.push(TB.contrib[pid].name);
      else { const r = M && M.remotes && M.remotes.get(pid); if (r && r.name) out.push(r.name); }
    }
    return out.slice(0, 6);
  }
  function tbTeamVictory(rid, names, hostSelf = false) {
    if (TB.rewarded.has(rid)) return;
    TB.rewarded.add(rid); if (TB.rewarded.size > 30) TB.rewarded = new Set([...TB.rewarded].slice(-15));
    if (!hostSelf) { coins(75); xp(3); S.bossWins = (S.bossWins || 0) + 1; persist(); }   // same boss reward the host already got locally
    coins(TB_TEAM_COINS);
    const list = (names && names.length) ? '<small>Team helpers: ' + names.map(s => String(s).replace(/[<>&]/g, '')).join(', ') + ' 💖</small>' : '';
    tbShowBanner('<b>🏆 TEAM VICTORY!</b> You beat Big Robo-Vac together!<br>+' + TB_TEAM_COINS + ' 🪙 Team Boss Win!' + (list ? '<br>' + list : ''), 5);
    sfx('fanfare');
    for (let i = 0; i < 8; i++) setTimeout(() => { const b = A.boss; const x = b ? b.x : cat.pos.x, z = b ? b.z : cat.pos.z; confetti(x + (Math.random() - 0.5) * 4, 2 + Math.random() * 2, z + (Math.random() - 0.5) * 4, 12); spark(cat.pos.x + (Math.random() - 0.5) * 3, 1.5 + Math.random(), cat.pos.z + (Math.random() - 0.5) * 3, i % 2 ? '🎆' : '💖'); }, i * 180);
  }

  // ---- snapshots ----
  function tbBuildSnap() {
    const b = A.boss;
    const s = { q: ++TB.seq, h: tbPid(), cd: tbR2(Math.max(0, A.bossCd)), n: tbPlayers(), rid: TB.rid };
    if (b) {
      s.b = [tbR2(b.x), tbR2(b.z), tbR2(b.yaw), tbR2(b.hp), tbR2(b.max), b.alive ? 1 : 0, tbR2(b.spawn || 0), tbR2(b.defeatT || 0), b.rid || 0, b.hitCd > 0 ? 1 : 0];
      s.r = A.rings.map(r => [tbR2(r.x), tbR2(r.z), tbR2(r.r), tbR2(r.warn)]);
    }
    return s;
  }
  function tbHostPublish() {
    const now = performance.now();
    if (now < TB.sendAt) return;
    TB.sendAt = now + TB_SNAP_MS;
    tbSend('boss_snap', { s: tbBuildSnap() });
  }
  function tbMakeRing(x, z) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 40), new THREE.MeshBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.05, z); scene.add(ring);
    return { o: ring, x, z, r: 1.0, warn: 0.9, hit: false };
  }
  function tbSpawnRemote(x, z, rid) {
    if (A.boss) removeBoss();
    const M = makeBossMesh(); M.g.position.set(x, 0, z); M.g.scale.setScalar(0.01); scene.add(M.g);
    loadRoboVac();
    A.boss = { ...M, x, z, hp: 100, max: 100, alive: true, t: 0, atkT: 3.2, hitCd: 0, yaw: 0, spawn: 0.6, helpers: [], helpT: 1.5, vx: 0, vz: 0, rid };
    applyMeshyBoss(A.boss);
    bossBar.classList.remove('hidden'); updateBossBar();
    if (!TB.quietSpawn) { sfx('fanfare'); toast('👑 Team Boss Showdown! Boop the Big Robo-Vac together!', 3); confetti(x, 1.5, z, 20); }
  }
  function tbApplySnapState(s, snap) {
    // create / remove to match the host
    if (!s) { if (A.boss && !A.boss.alive && A.boss.defeatT < 3.8) { /* let local defeat animation finish */ } else if (A.boss) removeBoss(); for (const r of A.rings) scene.remove(r.o); A.rings.length = 0; return; }
    const [x, z, yaw, hp, max, alive, spawn, defeatT, rid, flash] = s;
    if (alive) TB.seenRid.add(rid);
    else if (TB.seenRid.has(rid)) TB.wonRid.add(rid);
    if (!A.boss || (A.boss.rid || 0) !== rid) { TB.quietSpawn = !alive; tbSpawnRemote(x, z, rid); TB.quietSpawn = false; }
    const b = A.boss;
    b.tx = x; b.tz = z; b.tyaw = yaw;
    if (b.snapInit == null || Math.hypot(b.x - x, b.z - z) > 8) { b.x = x; b.z = z; b.yaw = yaw; b.snapInit = 1; }
    b.hp = hp; b.max = max; updateBossBar();
    if (flash) b.hitCd = Math.max(b.hitCd, 0.12);
    if (b.alive && !alive) {
      // host says defeated: play the defeat animation locally (rewards arrive via boss_defeat)
      b.alive = false; b.defeatT = defeatT || 0;
      if (!b.hatFly) { scene.attach(b.hat); b.hatFly = { vy: 5, vx: 1.5, vz: 0.8 }; }
      confetti(b.x, 1.8, b.z, 40);
    }
    if (!alive) b.defeatT = Math.max(b.defeatT || 0, defeatT || 0);
    // rings: mirror host rings by index
    const rr = Array.isArray(snap.r) ? snap.r : [];
    while (A.rings.length > rr.length) { const r = A.rings.pop(); scene.remove(r.o); }
    while (A.rings.length < rr.length) A.rings.push(tbMakeRing(rr[A.rings.length][0], rr[A.rings.length][1]));
    rr.forEach((q, i) => { const r = A.rings[i]; r.x = q[0]; r.z = q[1]; r.r = q[2]; r.warn = q[3]; r.o.position.set(r.x, 0.05, r.z); });
  }
  function tbFollowerTick(dt) {
    if (A.bossCd > 0) A.bossCd -= dt;
    // bell: ask the host to start the fight
    if (A.bell) {
      const bl = A.bell; bl.cool = Math.max(0, bl.cool - dt); bl.g.visible = true;
      bl.bell.rotation.z = Math.sin(A.t * 3) * 0.08;
      const near = dist(cat.pos.x, cat.pos.z, bl.x, bl.z) < 1.5;
      if (near && !bl.near && bl.cool <= 0 && !(A.boss && A.boss.alive)) {
        bl.cool = 4;
        if (A.bossCd > 0.5) toast('🤖 Robo-Vac is recharging… ' + Math.ceil(A.bossCd) + 's', 1.6);
        else tbSend('boss_start', { name: tbName() });
      }
      bl.near = near;
    }
    // late joiner: ask for the current boss state until we hear from the host
    if (!TB.snapHost || performance.now() - TB.lastSnapAt > 3000) {
      const now = performance.now();
      if (now > TB.reqAt) { TB.reqAt = now + 1500; tbSend('boss_req', {}); }
      if (TB.snapHost && performance.now() - TB.lastSnapAt > 6000) TB.snapHost = null;
    }
    const b = A.boss;
    // rings animate + gentle cartoon bump locally (never a loss)
    for (let i = A.rings.length - 1; i >= 0; i--) {
      const r = A.rings[i];
      if (r.warn > 0) { r.o.material.opacity = 0.35 + Math.sin(A.t * 14) * 0.2; continue; }
      r.o.scale.setScalar(Math.max(0.01, r.r)); r.o.material.color.set('#ff9ad5'); r.o.material.opacity = Math.max(0, 0.7 - r.r / 9);
      const d = dist(cat.pos.x, cat.pos.z, r.x, r.z);
      if (!r.hit && Math.abs(d - r.r) < 0.45 && cat.pos.y < 1.2) { r.hit = true; if (cat.grounded) { cat.vy = 2.6; cat.grounded = false; } spark(cat.pos.x, cat.pos.y + 0.9, cat.pos.z, '💫'); sfx('boing'); }
    }
    if (!b) { bossBar.classList.toggle('hidden', true); return; }
    b.t += dt;
    // smooth interpolation toward the latest host state
    const k = Math.min(1, dt * 9);
    if (b.tx != null) { b.x += (b.tx - b.x) * k; b.z += (b.tz - b.z) * k; }
    if (b.tyaw != null) { let d = b.tyaw - b.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; b.yaw += d * Math.min(1, dt * 7); }
    const inPark = W.areaOf(cat.pos.x, cat.pos.z) === 'park';
    const dp = dist(cat.pos.x, cat.pos.z, b.x, b.z);
    bossBar.classList.toggle('hidden', !(b.alive && (inPark || dp < 30 || tbOnline())));
    if (b.spawn > 0) { b.spawn -= dt; b.g.scale.setScalar(Math.max(0.01, 1 - b.spawn / 0.6)); }
    b.bumper.rotation.z += dt * 2.5; b.shield.rotation.z += dt * 1.2; b.shield2.rotation.z -= dt * 0.9;
    b.g.position.y = Math.abs(Math.sin(b.t * 4)) * 0.06;
    if (!b.alive) {
      b.defeatT = (b.defeatT || 0) + dt;
      if (b.hatFly) { const h = b.hatFly; h.vy -= 10 * dt; b.hat.position.x += h.vx * dt; b.hat.position.y += h.vy * dt; b.hat.position.z += h.vz * dt; b.hat.rotation.z += dt * 5; if (b.hat.position.y < 0.1) { b.hat.position.y = 0.1; h.vy = 0; h.vx = 0; h.vz = 0; } }
      b.g.rotation.z = Math.sin(b.defeatT * 10) * 0.15 * Math.max(0, 1 - b.defeatT / 2);
      const kk = Math.max(0.01, 1 - Math.max(0, b.defeatT - 2.5) / 1.2); b.g.scale.setScalar(kk); if (b.hat) b.hat.scale.setScalar(kk);
      return;
    }
    if (b.hitCd > 0) { b.hitCd -= dt; b.body.material.emissive.set('#ffffff'); b.body.material.emissiveIntensity = 0.6; if (b.meshyMats) for (const mm of b.meshyMats) { mm.emissive.set('#ffffff'); mm.emissiveIntensity = 0.45; } }
    else { b.body.material.emissive.set('#000000'); if (b.meshyMats) for (const mm of b.meshyMats) mm.emissive.set('#000000'); }
    b.g.position.x = b.x; b.g.position.z = b.z; b.g.rotation.y = b.yaw;
    // sister helpers on followers still dart in and bonk (their bonk is relayed to the host as damage)
  }

  // follower sister helpers: reuse the same helper logic but route damage to the host
  function tbFollowerHelpers(dt) {
    const b = A.boss; if (!b || !b.alive) return;
    const inPark = W.areaOf(cat.pos.x, cat.pos.z) === 'park';
    b.helpT -= dt;
    if (b.helpT <= 0 && inPark) {
      b.helpT = 2.6;
      for (const m of sisterNpcs().filter(n => dist(n.pos.x, n.pos.z, b.x, b.z) < 16)) { if (m.social || m.hop || m.acHeld) continue; m.apHelp = { t: 0, phase: 'go' }; }
    }
    for (const m of sisterNpcs()) {
      const h = m.apHelp; if (!h) continue;
      if (!b.alive || m.social || m.acHeld) { m.apHelp = null; continue; }
      h.t += dt;
      if (h.phase === 'go') {
        const a = Math.atan2(m.pos.x - b.x, m.pos.z - b.z), gx = b.x + Math.sin(a) * 1.6, gz = b.z + Math.cos(a) * 1.6;
        steer(m, gx, gz, 3.2, dt);
        if (dist(m.pos.x, m.pos.z, b.x, b.z) < 2.0) { h.phase = 'bonk'; h.t = 0; spark(m.pos.x, m.pos.y + 1.0, m.pos.z, '💪'); }
        if (h.t > 6) m.apHelp = null;
      } else if (h.t > 0.8) { m.apHelp = null; }
    }
  }

  // ---- network events ----
  function tbOnEvent(ev, p) {
    if (!p || typeof p !== 'object' || !tbOnline()) return;
    const M = mpRef();
    if (ev === 'boss_snap') {
      const s = p.s; if (!s || typeof s !== 'object') return;
      if (tbIsHost() && TB.wasHost !== false) return;
      const ids = M.roomPlayers ? M.roomPlayers() : [];
      if (TB.snapHost && TB.snapHost !== p.pid && ids.includes(TB.snapHost)) return;
      if (p.pid === TB.snapHost && s.q <= TB.lastSnapSeq) return;
      if (p.pid !== TB.snapHost) TB.lastSnapSeq = -1;
      TB.snapHost = p.pid; TB.lastSnapSeq = s.q; TB.lastSnapAt = performance.now();
      if (Number.isFinite(s.cd)) A.bossCd = s.cd;
      if (Number.isFinite(s.rid)) TB.rid = Math.max(TB.rid, s.rid);
      tbApplySnapState(s.b || null, s);
    } else if (ev === 'boss_hit') {
      if (!tbIsHost()) return;
      const b = A.boss; if (!b || !b.alive) return;
      tbApplyDamage(p.dmg, typeof p.ico === 'string' ? p.ico.slice(0, 4) : '✨', p.npc ? null : p.pid, String(p.byName || 'Friend').slice(0, 18), p.kind);
    } else if (ev === 'boss_fx') {
      const b = A.boss; if (!b) return;
      if (p.by === M.pid) return;
      spark(b.x, 2.3, b.z, typeof p.ico === 'string' ? p.ico.slice(0, 4) : '✨'); b.hitCd = Math.max(b.hitCd, 0.2);
    } else if (ev === 'boss_combo') {
      tbComboShow();
    } else if (ev === 'boss_start') {
      if (!tbIsHost()) return;
      if (!(A.boss && A.boss.alive) && A.bossCd <= 0) spawnBoss();
      TB.sendAt = 0;
    } else if (ev === 'boss_req') {
      if (tbIsHost()) { TB.sendAt = 0; tbSend('boss_snap', { s: tbBuildSnap() }); }
    } else if (ev === 'boss_rally') {
      tbRallyShow(String(p.name || 'A friend').slice(0, 18), false);
    } else if (ev === 'boss_defeat') {
      if (Number.isFinite(p.cd)) A.bossCd = p.cd;
      const rid = p.rid || 0;
      if (TB.seenRid.has(rid) || TB.wonRid.has(rid)) tbTeamVictory(rid, Array.isArray(p.names) ? p.names : []);
    }
  }

  // ---- per-frame driver ----
  function tbFrame(dt) {
    const on = tbOnline();
    if (!on) {
      if (TB.wasOnline) { TB.wasOnline = false; TB.wasHost = null; TB.snapHost = null; TB.rallyT = 0; if (A.boss) { A.boss.tx = null; } }
      tbUpdateHud(dt);
      return false;
    }
    if (!TB.wasOnline) { TB.wasOnline = true; TB.reqAt = 0; }
    const host = tbIsHost();
    if (TB.wasHost === null) TB.wasHost = host;
    if (host && TB.wasHost === false) {
      // failover: keep simulating from exactly what we were rendering (HP, position) — no reset
      TB.snapHost = mpRef().pid; TB.sendAt = 0;
      if (A.boss) { A.boss.tx = null; A.boss.rid = A.boss.rid || ++TB.rid; A.boss.baseMax = A.boss.baseMax || 100; for (const r of A.rings) r.hit = true; }
      tbSend('boss_req', {});
    }
    TB.wasHost = host;
    if (host) { tbScaleForRoom(A.boss); tbHostPublish(); tbUpdateHud(dt); return false; }
    tbFollowerTick(dt);
    tbFollowerHelpers(dt);
    tbUpdateHud(dt);
    return true;
  }

  // ---- playable Catcher (Net) / Police (Arrest) helping boop the boss ----
  function tbHumanBoop(kind) {
    const b = A.boss; if (!b || !b.alive || !tbOnline()) return false;
    if (dist(cat.pos.x, cat.pos.z, b.x, b.z) > 3.6) return false;
    if (TB.boopCd > 0) return false; TB.boopCd = 0.6;
    damageBoss(kind === 'net' ? 10 : 9, kind === 'net' ? '🥅' : '⭐', kind);
    return true;
  }
  document.addEventListener('pointerdown', e => {
    try {
      const t = e.target && e.target.closest && e.target.closest('#pcNet, #polArrest');
      if (!t || !humanRole()) return;
      tbHumanBoop(t.id === 'pcNet' ? 'net' : 'arrest');
    } catch (err) {}
  }, true);

  // ------------------------------------------------------------------ 3) super moves + trails
  const NEED = { pounce: 1, spin: 2, wave: 3 };
  function superMove(kind) {
    if (humanRole()) return false;   // Animal Catcher / Police Officer: no cat Action Pack moves
    if (!canAct()) return false;
    const lv = level();
    if (lv < NEED[kind]) { toast('🔒 ' + ({ spin: 'Spin Swat', wave: 'Super Purr-Wave' }[kind] || 'Move') + ' unlocks at Level ' + NEED[kind] + '! (now Lv ' + lv + ')', 2); sfx('pop'); return false; }
    if (A.cd[kind] > 0) return false;
    if (kind === 'pounce') {
      A.cd.pounce = 3;
      const [fx, fz] = fwd();
      A.dash = { vx: fx * 9.5, vz: fz * 9.5, t: 0.32 };
      if (cat.grounded) { cat.vy = 3.0; cat.grounded = false; }
      sfx('swoosh'); spark(cat.pos.x, cat.pos.y + 0.5, cat.pos.z, '🐾');
    } else if (kind === 'spin') {
      A.cd.spin = 5; A.spinT = 0.5;
      ringFx(cat.pos.x, cat.pos.z, '#ffe066', 2.4);
      areaHit(2.4, 18, '🌀'); sfx('swoosh');
    } else if (kind === 'wave') {
      A.cd.wave = 7;
      rainbowWave(cat.pos.x, cat.pos.z);
      areaHit(4.6, 14, '✨', true); sfx('swoosh');
    }
    return true;
  }
  function ringFx(x, z, color, r) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.0, 36), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, cat.pos.y + 0.08, z); scene.add(m);
    A.fx.push({ o: m, t: 0, life: 0.45, scaleTo: r, fade: true });
  }
  function rainbowWave(x, z) {
    ['#ff9ad5', '#ffd27a', '#fff59a', '#9bf0b0', '#9ad8ff', '#c9a6ff'].forEach((c, i) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.02, 40), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2; m.position.set(x, cat.pos.y + 0.06 + i * 0.03, z); scene.add(m);
      A.fx.push({ o: m, t: -i * 0.04, life: 0.7, scaleTo: 4.6, fade: true });
    });
  }
  function areaHit(r, dmg, ico, pops = false) {
    for (const c of catchers()) if (c.P && c.P.root && c.P.root.visible && !['flee', 'leave', 'exitCenter'].includes(c.state) && dist(cat.pos.x, cat.pos.z, c.x, c.z) < r + 0.4) {
      const a = Math.atan2(c.x - cat.pos.x, c.z - cat.pos.z), nx = c.x + Math.sin(a) * 1.6, nz = c.z + Math.cos(a) * 1.6;
      if (freeSpot(nx, nz, 0.4)) { c.x = nx; c.z = nz; }
      c.apStun = Math.max(c.apStun || 0, 2.5); spark(c.x, 2.0, c.z, ico);
    }
    if (A.boss && A.boss.alive && dist(cat.pos.x, cat.pos.z, A.boss.x, A.boss.z) < r + 1.2) damageBoss(dmg, ico, 'super');
    for (const tg of A.targets) if (tg.up && dist(cat.pos.x, cat.pos.z, tg.x, tg.z) < r) popTarget(tg);
    if (pops) for (const b of A.balloons) if (b.alive && dist(cat.pos.x, cat.pos.z, b.x, b.z) < r) popBalloon(b);
    for (const b of A.balloons) if (!pops && b.alive && dist(cat.pos.x, cat.pos.z, b.x, b.z) < r * 0.6) popBalloon(b);
  }
  function updateDash(dt) {
    // pounce dash: player-triggered forward burst; stops at walls
    if (A.dash) {
      const d = A.dash; d.t -= dt;
      const nx = cat.pos.x + d.vx * dt, nz = cat.pos.z + d.vz * dt;
      if (!api.blocked(nx, cat.pos.z, cat.pos.y)) cat.pos.x = nx;
      if (!api.blocked(cat.pos.x, nz, cat.pos.y)) cat.pos.z = nz;
      if (Math.random() < 0.8) dropPrint(true);
      if (d.t <= 0) A.dash = null;
    }
    if (A.launch) {
      const L = A.launch;
      if (!cat.grounded || L.t < 0.15) {
        const nx = cat.pos.x + L.vx * dt, nz = cat.pos.z + L.vz * dt;
        if (!api.blocked(nx, cat.pos.z, cat.pos.y)) cat.pos.x = nx;
        if (!api.blocked(cat.pos.x, nz, cat.pos.y)) cat.pos.z = nz;
      }
      L.t += dt;
      if ((cat.grounded && L.t > 0.3) || L.t > 2.5) A.launch = null;
    }
    if (A.spinT > 0) { A.spinT -= dt; if (cat.root) cat.root.rotation.y = cat.yaw + (0.5 - Math.max(0, A.spinT)) / 0.5 * Math.PI * 2; }
  }
  const TRAILS = [
    { name: 'Sparkle', cols: ['#fff3a0', '#ffe066'], lv: 1, ico: '✨' },
    { name: 'Rainbow', cols: ['#ff9ad5', '#ffd27a', '#9bf0b0', '#9ad8ff', '#c9a6ff'], lv: 2, ico: '🌈' },
    { name: 'Star', cols: ['#ffd23f', '#fff3a0'], lv: 3, ico: '⭐' },
  ];
  function cycleTrail() {
    if (humanRole()) return false;   // Animal Catcher / Police Officer: no cat Action Pack moves
    const lv = level();
    if (!A.trailOn) { A.trailOn = true; }
    else {
      let next = A.trailStyle + 1;
      if (next >= TRAILS.length || TRAILS[next].lv > lv) { A.trailOn = false; A.trailStyle = 0; }
      else A.trailStyle = next;
    }
    save.apTrail = A.trailOn; save.apTrailStyle = A.trailStyle; persist();
    const lockedNext = TRAILS.find(t => t.lv > lv);
    toast(A.trailOn ? TRAILS[A.trailStyle].ico + ' ' + TRAILS[A.trailStyle].name + ' paw trail ON' + (lockedNext ? ' · ' + lockedNext.name + ' at Lv ' + lockedNext.lv : '') : '🐾 Paw trail OFF', 1.8);
    sfx('pop');
  }
  function dropPrint(force = false) {
    if (!A.trailOn && !force) return;
    const st = TRAILS[Math.min(A.trailStyle, TRAILS.length - 1)];
    const col = st.cols[A.prints.length % st.cols.length];
    const m = emojiPlane(A.trailOn && st.ico === '⭐' ? '⭐' : '🐾', 0.34);
    if (A.trailOn && st.ico === '✨') m.material.color.set(col);
    else if (A.trailOn) m.material.color.set(col);
    A.printSide *= -1;
    const rx = Math.cos(cat.yaw), rz = -Math.sin(cat.yaw);
    m.position.set(cat.pos.x + rx * 0.12 * A.printSide, cat.pos.y + 0.03, cat.pos.z + rz * 0.12 * A.printSide);
    m.rotation.z = -cat.yaw;
    scene.add(m); A.prints.push({ o: m, t: 0 });
    if (A.prints.length > 40) { const p = A.prints.shift(); scene.remove(p.o); }
  }
  function updateTrail(dt) {
    const moving = (cat.actSpeed || 0) > 0.6;
    if (A.trailOn && moving && cat.grounded) {
      if (!A.lastPrint || dist(cat.pos.x, cat.pos.z, A.lastPrint[0], A.lastPrint[1]) > 0.55) { dropPrint(); A.lastPrint = [cat.pos.x, cat.pos.z]; }
    }
    if (A.boostT > 0 && moving && Math.random() < dt * 12) spark(cat.pos.x, cat.pos.y + 0.3, cat.pos.z, '💨');
    for (let i = A.prints.length - 1; i >= 0; i--) { const p = A.prints[i]; p.t += dt; p.o.material.opacity = Math.max(0, 1 - p.t / 2.2); if (p.t > 2.2) { scene.remove(p.o); A.prints.splice(i, 1); } }
  }

  // ------------------------------------------------------------------ 4) trampolines, boosts, fish
  function updatePads(dt) {
    for (const t of A.tramps) {
      t.cool = Math.max(0, t.cool - dt);
      if (t.bounce > 0) { t.bounce -= dt; t.bed.scale.y = 1 + Math.sin(Math.max(0, t.bounce) / 0.35 * Math.PI) * 0.9; }
      const on = t.cool <= 0 && cat.grounded && Math.abs(cat.pos.y) < 0.2 && dist(cat.pos.x, cat.pos.z, t.x, t.z) < 0.8;
      if (on && playing()) {
        t.cool = 1.4; t.bounce = 0.35;
        const d = t.deck;
        // ballistic launch that lands on the deck centre (player chose to step on)
        const vy = 8.6, h = d.h;
        const tLand = (vy + Math.sqrt(Math.max(0, vy * vy - 24 * h))) / 12;
        const dx = d.x - cat.pos.x, dz = d.z - cat.pos.z;
        cat.vy = vy; cat.grounded = false; cat.airT = 0; cat.crouchT = 0;
        A.launch = { vx: dx / tLand, vz: dz / tLand, t: 0 };
        sfx('boing'); spark(t.x, 0.8, t.z, '⬆️');
      }
    }
    for (const b of A.boosts) {
      b.cool = Math.max(0, b.cool - dt);
      b.pad.material.emissiveIntensity = 0.4 + Math.sin(A.t * 5) * 0.2;
      if (b.cool <= 0 && cat.grounded && Math.abs(cat.pos.y) < 0.2 && Math.abs(cat.pos.x - b.x) < 0.75 && Math.abs(cat.pos.z - b.z) < 0.9 && playing()) {
        b.cool = 1.0; A.boostT = 2.5; cat.zoomT = Math.max(cat.zoomT || 0, 2.5);
        sfx('zoom'); spark(b.x, 0.6, b.z, '💨'); toast('💨 Speed zoom!', 1.2);
      }
    }
    if (A.boostT > 0) { A.boostT -= dt; if (A.boostT > 0) cat.zoomT = Math.max(cat.zoomT || 0, 0.2); }
    for (const f of A.fish) {
      if (f.got) continue;
      f.g.rotation.y += dt * 1.8; f.g.position.y = f.y + Math.sin(A.t * 2.5) * 0.08;
      if (dist(cat.pos.x, cat.pos.z, f.x, f.z) < 1.0 && Math.abs(cat.pos.y + 0.4 - f.g.position.y) < 1.1) {
        f.got = true; f.g.visible = false; S.fish.push(f.id); persist();
        coins(25); xp(1); confetti(f.x, f.y, f.z, 18); sfx('coin'); spark(f.x, f.y + 0.4, f.z, '🐠');
        toast('🐠 Hidden Golden Fish! +25 🪙 (' + S.fish.length + '/' + A.fish.length + ')', 2.4);
        if (S.fish.length === A.fish.length) { coins(50); sfx('fanfare'); toast('🏆 All Golden Fish found! +50 🪙', 3); }
      }
    }
  }

  // ------------------------------------------------------------------ 5) pet rescue squad
  function sisterNpcs() { try { return (api.npcs() || []).filter(n => n.model && n.root && n.root.parent === scene && n.id !== api.activeId() && !n.acHeld); } catch (e) { return []; } }
  function extraPets() {
    const out = [];
    for (const key of ['__miso', '__rex']) {
      const p = window[key]; if (!p) continue;
      const root = p.root || p.group || p.obj || (p.isObject3D ? p : null);
      if (root && root.parent) out.push({ key, p, root, pos: p.pos || root.position, get yaw() { return root.rotation.y; }, set yaw(v) { root.rotation.y = v; }, extra: true });
    }
    return out;
  }
  function steer(n, tx, tz, sp, dt) {
    const dx = tx - n.pos.x, dz = tz - n.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.08) return d;
    const want = Math.atan2(dx, dz), step = Math.min(sp * dt, d);
    for (const da of [0, 0.5, -0.5, 1.0, -1.0, 1.6, -1.6, 2.4, -2.4]) {
      const an = want + da, nx = n.pos.x + Math.sin(an) * step, nz = n.pos.z + Math.cos(an) * step;
      if (api.solidAt(nx, nz, n.pos.y || 0, 0.28)) continue;
      n.pos.x = nx; n.pos.z = nz; n.yaw = an; if (n.root) { n.root.position.x = nx; n.root.position.z = nz; n.root.rotation.y = an; }
      return d;
    }
    return d;
  }
  function squadMembers() { return sisterNpcs().concat(extraPets()); }
  function toggleSquad(force) {
    if (humanRole()) return false;   // Animal Catcher / Police Officer: no cat Action Pack moves
    if (!playing()) return;
    A.squad = force !== undefined ? force : !A.squad;
    if (A.squad) {
      const m = squadMembers(); toast('📣 Pet Rescue Squad GO! (' + m.length + ' buddy' + (m.length === 1 ? '' : 'ies').replace('buddies', 'buddies') + ')', 2);
      for (const s of m) spark(s.pos.x, (s.pos.y || 0) + 1.0, s.pos.z, '📣');
    } else { toast('📣 Squad dismissed', 1.4); for (const s of A.squadList) if (s.apSquad) s.apSquad = null; }
    sfx('pop'); refreshUi();
  }
  function squadCelebrate() {
    if (!A.squad) return;
    for (const s of A.squadList) { spark(s.pos.x, (s.pos.y || 0) + 1.0, s.pos.z, '💖'); }
  }
  function updateSquad(dt) {
    if (!A.squad) { A.squadList = []; return; }
    A.squadScan -= dt;
    if (A.squadScan <= 0) { A.squadScan = 0.5; A.squadList = squadMembers(); }
    if (!outdoors()) return;   // indoors the squad waits politely outside
    const [fx, fz] = fwd();
    const members = A.squadList.filter(s => s.pos && (!s.root || s.root.visible !== false));
    // distract: a catcher near the player (or near Animal Control) gets a buddy dashing over to distract it
    A.squadCd -= dt;
    let threat = null, td = 9;
    for (const c of catchers()) if (c.P && c.P.root && c.P.root.visible && !['flee', 'leave', 'exitCenter'].includes(c.state)) { const d = dist(c.x, c.z, cat.pos.x, cat.pos.z); if (d < td) { td = d; threat = c; } }
    members.forEach((s, i) => {
      if (!s.extra && (s.social || s.acHeld || s.apHelp)) return;
      if (s.state && ['carried', 'caged'].includes(s.state)) return;
      const side = i % 2 === 0 ? -1 : 1, row = Math.floor(i / 2) + 1;
      // formation slot behind the player
      const bx = cat.pos.x - fx * (1.6 + row * 0.6) + Math.cos(cat.yaw) * side * (0.9 + row * 0.2);
      const bz = cat.pos.z - fz * (1.6 + row * 0.6) - Math.sin(cat.yaw) * side * (0.9 + row * 0.2);
      const dp = dist(s.pos.x, s.pos.z, cat.pos.x, cat.pos.z);
      if (threat && i === 0 && !(s.apDistract > 0)) {
        s.apDistract = 3.0;
      }
      if (s.apDistract > 0 && threat) {
        s.apDistract -= dt;
        const d = steer(s, threat.x, threat.z, 3.6, dt);
        if (dist(s.pos.x, s.pos.z, threat.x, threat.z) < 1.6) {
          if (!(threat.apDistract > 0)) { threat.apDistract = 3.0; spark(threat.x, 2.3, threat.z, '❓'); try { api.bubble && api.bubble(threat, '❓', 'Huh?'); } catch (e) {} }
        }
        if (s.apDistract <= 0) s.apDistract = -2.5;
        return;
      }
      if (s.apDistract < 0) s.apDistract = Math.min(0, s.apDistract + dt);
      if (dp > 2.0) steer(s, bx, bz, dp > 6 ? 4.2 : 3.0, dt);
    });
  }
  // catcher stun/distract: hold them still briefly (runs after catcher AI)
  function updateCatcherFx(dt) {
    for (const c of catchers()) {
      const stunned = (c.apStun || 0) > 0, distr = (c.apDistract || 0) > 0;
      if (!stunned && !distr) { if (c.apHold) { c.apHold = null; } continue; }
      if (!c.apHold) c.apHold = { x: c.x, z: c.z };
      c.x = c.apHold.x; c.z = c.apHold.z;
      if (c.P && c.P.root) c.P.root.position.set(c.x, c.P.root.position.y, c.z);
      if (stunned) { c.apStun -= dt; c.apFxT = (c.apFxT || 0) - dt; if (c.apFxT <= 0) { c.apFxT = 0.6; spark(c.x, 2.2, c.z, '💫'); } }
      if (distr) { c.apDistract -= dt; c.yaw += dt * 2.5; if (c.P && c.P.root) c.P.root.rotation.y = c.yaw; }
    }
  }

  // celebrate when animals are freed from cages
  let lastCaptives = null;
  function watchRescues() {
    try {
      const n = api.captiveCount ? api.captiveCount() : null; if (n == null) return;
      if (lastCaptives != null && n < lastCaptives) squadCelebrate();
      lastCaptives = n;
    } catch (e) {}
  }

  // ------------------------------------------------------------------ main update
  function update(dt) {
    if (!window.__ready) return;
    if (!A.built) { try { build(); } catch (e) { A.built = true; console.warn('[actionPack] build', e); } }
    A.t += dt;
    for (const k in A.cd) if (A.cd[k] > 0) A.cd[k] = Math.max(0, A.cd[k] - dt);
    if (toastT > 0) { toastT -= dt; if (toastT <= 0 && toastEl) toastEl.classList.add('hidden'); }
    stepFx(dt);
    if (!playing()) { if (A.dots) for (const d of A.dots) d.visible = false; if (A.reticle) A.reticle.visible = false; ui.classList.add('apHide'); return; }
    updateDash(dt);
    updateFlicks(dt);
    updatePreview();
    updatePads(dt);
    updateBoss(dt);
    updateSquad(dt);
    updateCatcherFx(dt);
    updateTrail(dt);
    watchRescues();
    if (cat.root) cat.root.position.copy(cat.pos);
    A.uiT = (A.uiT || 0) - dt; if (A.uiT <= 0) { A.uiT = 0.2; refreshUi(); }
  }
  function onClaw() {
    const b = A.boss; if (!b || !b.alive) return;
    const dx = b.x - cat.pos.x, dz = b.z - cat.pos.z, d = Math.hypot(dx, dz);
    if (d < 2.6) { const [fx, fz] = fwd(); if ((dx * fx + dz * fz) / (d || 1) > -0.2) damageBoss(12, '🐾', 'claw'); }
  }

  window.__actionPack = {
    A, S, flick, toggleAmmo, superMove, toggleSquad, cycleTrail, spawnBoss, damageBoss, defeatBoss, removeBoss, teamBoss: { TB, onEvent: (ev, p) => tbOnEvent(ev, p), online: tbOnline, isHost: tbIsHost, hostId: tbHostId },
    TRAILS, level, build,
    state: () => ({
      ammo: A.ammo, flicks: A.flicks.length, cd: { ...A.cd }, squad: A.squad, squadN: A.squadList.length, trailOn: A.trailOn, trailStyle: A.trailStyle, prints: A.prints.length,
      roboVac: () => ({ state: roboVacState, meshy: !!(A.boss && A.boss.meshy) }),
      boss: A.boss ? { hp: A.boss.hp, alive: A.boss.alive, x: +A.boss.x.toFixed(2), z: +A.boss.z.toFixed(2) } : null, bossWins: S.bossWins || 0,
      tramps: A.tramps.map(t => [+t.x.toFixed(2), +t.z.toFixed(2), +t.deck.x.toFixed(2), +t.deck.z.toFixed(2), +t.deck.h.toFixed(2)]), boosts: A.boosts.map(b => [+b.x.toFixed(2), +b.z.toFixed(2)]), boostT: +A.boostT.toFixed(2),
      targets: A.targets.map(t => [+t.x.toFixed(2), +t.z.toFixed(2), t.up]), balloons: A.balloons.map(b => [+b.x.toFixed(2), +b.z.toFixed(2), b.alive]), bell: A.bell ? [+A.bell.x.toFixed(2), +A.bell.z.toFixed(2)] : null,
      fish: A.fish.map(f => [f.id, +f.x.toFixed(2), +f.z.toFixed(2), f.got]), fishGot: S.fish.length, coins: save.coins || 0, level: level(), launch: !!A.launch,
    }),
  };
  return { update, onClaw, A };
}
