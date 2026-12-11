// ⭐ Weekly Golden Star hunt + 🛹 Stunt Strip (ramp + 📸 speed trap) for the Kemy world. Loaded a few seconds after the
// world is up (never at startup). Tiny procedural meshes: 1 instanced star mesh (10), 1 instanced glow column, one
// merged ramp, a speed-trap gantry. Per frame it only does a few distance checks. Written by Lone Keem.
import { weekStars, loadHunt, saveHunt, collect, nearest, weekStr, STAR_Y, PICK_R, CAR_PICK_R, STAR_COINS, BONUS_COINS, BONUS_DIA, PER_WEEK,
  RAMP, TRAP, STRIP, rampLift, rampSlope, LAUNCH_MIN, G_AIR, crossesTrap, loadPB, offerPB, launchVy } from './starhunt-data.js';
import { getCfg } from './drivecfg.js'; // already loaded by the world (speed units)

export function attachStarHunt(api, W) {
  const { THREE, scene, P, S } = api; const ground = api.ground; const uid = (S.user && S.user.uid) || '';
  const root = new THREE.Group(); root.name = 'kemy-starhunt'; scene.add(root);
  const juice = (n, o) => import('../juice.js').then((m) => m.play(n, o)).catch(() => {});
  const say = (t) => { try { W.say ? W.say(t) : api.hint && api.hint(t); } catch { /* */ } };
  let wk = weekStr(), hunt = loadHunt(uid, wk), stars = weekStars(wk);
  // ---------------------------------------------------------------- stars (extruded 5-point star, gold, spinning)
  const shape = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.2 : 0.46, a = Math.PI / 2 + i * Math.PI / 5; const x = Math.cos(a) * r, y = Math.sin(a) * r; if (i) shape.lineTo(x, y); else shape.moveTo(x, y); } shape.closePath();
  const starGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1, steps: 1 }); starGeo.center();
  const starMat = new THREE.MeshStandardMaterial({ color: '#ffd23f', emissive: '#ffb000', emissiveIntensity: 0.65, metalness: 0.35, roughness: 0.3 });
  const mesh = new THREE.InstancedMesh(starGeo, starMat, PER_WEEK); mesh.name = 'golden-stars'; mesh.frustumCulled = false; root.add(mesh);
  const beamGeo = new THREE.CylinderGeometry(0.1, 0.32, 9, 8, 1, true); beamGeo.translate(0, 4.5, 0);
  const beamMat = new THREE.MeshBasicMaterial({ color: '#ffe680', transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const beams = new THREE.InstancedMesh(beamGeo, beamMat, PER_WEEK); beams.name = 'golden-star-beams'; beams.frustumCulled = false; beams.renderOrder = 2; root.add(beams);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), zero = new THREE.Vector3(0, 0, 0), eu = new THREE.Euler();
  const baseY = stars.map((s) => ground(s.x, s.z));
  function place(t) {
    for (let i = 0; i < PER_WEEK; i++) { const s = stars[i]; const got = !s || hunt.got.includes(s.id); const y = s ? baseY[i] + STAR_Y + Math.sin(t * 2 + i) * 0.12 : -99;
      eu.set(0, t * 1.8 + i, 0); q.setFromEuler(eu); m4.compose(v3.set(s ? s.x : 0, got ? -99 : y, s ? s.z : 0), q, got ? zero : one); mesh.setMatrixAt(i, m4);
      m4.compose(v3.set(s ? s.x : 0, got ? -99 : baseY[i], s ? s.z : 0), q.identity(), got ? zero : one); beams.setMatrixAt(i, m4); }
    mesh.instanceMatrix.needsUpdate = true; beams.instanceMatrix.needsUpdate = true;
  }
  place(0);
  // ---------------------------------------------------------------- HUD counter (under the minimap) + nearest-star distance
  const hud = W.hud || api.view; const chip = document.createElement('button'); chip.type = 'button'; chip.className = 'ks-gstars'; chip.setAttribute('aria-label', 'Golden Stars this week');
  if (!document.getElementById('ks-gstars-css')) { const st = document.createElement('style'); st.id = 'ks-gstars-css'; st.textContent = `.ks-gstars{position:absolute;left:max(8px,env(safe-area-inset-left));top:calc(max(8px,env(safe-area-inset-top)) + 286px);pointer-events:auto;height:34px;border-radius:999px;border:1px solid rgba(255,211,77,.7);background:rgba(43,29,85,.78);color:#fff;font:800 13px Inter,system-ui,sans-serif;padding:0 10px;display:flex;align-items:center;gap:5px;white-space:nowrap}.ks-gstars b{color:#ffd23f}.ks-gstars small{font-weight:700;opacity:.8}.ks-gstars.done{background:linear-gradient(90deg,#ffb000,#ff5fb0);border-color:#fff}
.ks-stunt{position:absolute;left:50%;top:32%;transform:translate(-50%,0) scale(.9);background:rgba(20,12,45,.86);color:#fff;border:2px solid #ffd23f;border-radius:18px;padding:10px 18px;font:900 18px Inter,system-ui,sans-serif;text-align:center;opacity:0;transition:opacity .25s,transform .25s;pointer-events:none;z-index:8}.ks-stunt.on{opacity:1;transform:translate(-50%,0) scale(1)}.ks-stunt small{display:block;font:800 12px Inter,system-ui,sans-serif;color:#ffd23f;margin-top:2px}
@media (max-height:500px){.ks-gstars{top:calc(max(8px,env(safe-area-inset-top)) + 152px);left:calc(max(8px,env(safe-area-inset-left)) + 172px)}.ks-stunt{top:18%}}`; document.head.appendChild(st); }
  hud.appendChild(chip); const callout = document.createElement('div'); callout.className = 'ks-stunt'; callout.setAttribute('role', 'status'); hud.appendChild(callout);
  const show = (big, small) => { callout.innerHTML = ''; callout.append(big); if (small) { const s = document.createElement('small'); s.textContent = small; callout.append(s); } callout.classList.add('on'); clearTimeout(show.t); show.t = setTimeout(() => callout.classList.remove('on'), 2600); };
  let lastNear = '';
  function paintChip() { const n = hunt.got.length, done = n >= PER_WEEK; chip.classList.toggle('done', done); const nr = done ? null : nearest(hunt, P.x, P.z);
    const near = nr ? (nr.d < 1000 ? Math.round(nr.d) + ' m' : (nr.d / 1000).toFixed(1) + ' km') : ''; const key = n + '|' + near; if (key === lastNear) return; lastNear = key;
    chip.innerHTML = `⭐ <b>${n}/${PER_WEEK}</b>${done ? ' <small>all found!</small>' : near ? ` <small>· ${near}</small>` : ''}`; }
  chip.onclick = () => { const n = hunt.got.length; say(n >= PER_WEEK ? '⭐ You found every Golden Star this week! New ones next Monday.' : `⭐ Golden Stars: ${n}/${PER_WEEK} this week. Follow the gold light beams (dots on your map). +${STAR_COINS} Star Coins each, +${BONUS_COINS} coins and 💎${BONUS_DIA} for all ${PER_WEEK}!`); };
  paintChip();
  // ---------------------------------------------------------------- rewards (existing capped wallets; nothing new in the database)
  let econ = null; const db = api.db;
  async function coins(n) { if (!uid || !db) return 0; try { if (!econ) { const { createEconomy } = await import('../pals/economy.js'); econ = createEconomy(db, uid); } return await econ.earn('park', n); } catch { return 0; } }
  async function bonusDia() { if (!uid || !db) return; try { const st = await import('../retention/state.js'); const d = st.load(uid); d.pend = (d.pend || 0) + BONUS_DIA; st.save(uid, d); const h = await import('../retention/hub.js'); h.deliver({ db }, uid); } catch { /* the Rewards page delivers later */ } }
  function pickup(s) {
    const r = collect(hunt, s.id); if (!r.ok) return; saveHunt(uid, hunt); place(performance.now() / 1000); lastNear = ''; paintChip();
    if (r.all) { juice('allstars'); show(`⭐ All ${PER_WEEK} Golden Stars!`, `+${BONUS_COINS} Star Coins · 💎${BONUS_DIA} bonus`); coins(STAR_COINS).then(() => coins(BONUS_COINS)); bonusDia(); import('../retention/track.js').then((t) => t.confetti(36)).catch(() => {}); }
    else { juice('star', { pitch: 1 + r.count * 0.03 }); show(`⭐ Golden Star ${r.count}/${PER_WEEK}`, `+${STAR_COINS} Star Coins`); coins(STAR_COINS); }
  }
  // ---------------------------------------------------------------- Stunt Strip meshes (Clover Road)
  const gy = ground(RAMP.x0, RAMP.z); const by = gy + 0.035;
  { const L = RAMP.len, T = RAMP.top, B = RAMP.back, Hh = RAMP.h, w = RAMP.w / 2; const prof = [[0, 0.0], [L, Hh], [L + T, Hh], [L + T + B, 0.0]];
    const pos = [], col = [], push = (x, y, z, c) => { pos.push(x, y, z); col.push(c[0], c[1], c[2]); };
    const ORANGE = [1, 0.54, 0.12], DARK = [0.2, 0.18, 0.26], STRIPE = [1, 0.86, 0.2];
    for (let i = 0; i < 3; i++) { const [u0, h0] = prof[i], [u1, h1] = prof[i + 1]; // top surface (two triangles), stripes on the rise
      for (let k = 0; k < 4; k++) { const a = u0 + (u1 - u0) * k / 4, b = u0 + (u1 - u0) * (k + 1) / 4, ha = h0 + (h1 - h0) * k / 4, hb = h0 + (h1 - h0) * (k + 1) / 4; const c = i === 0 && k % 2 ? STRIPE : ORANGE;
        push(a, ha, -w, c); push(a, ha, w, c); push(b, hb, w, c); push(a, ha, -w, c); push(b, hb, w, c); push(b, hb, -w, c); }
      for (const sd of [-w, w]) { push(u0, 0, sd, DARK); push(u1, 0, sd, DARK); push(u1, h1, sd, DARK); push(u0, 0, sd, DARK); push(u1, h1, sd, DARK); push(u0, h0, sd, DARK); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const ramp = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide })); ramp.position.set(RAMP.x0, by, RAMP.z); ramp.castShadow = true; ramp.receiveShadow = true; ramp.name = 'stunt-ramp'; root.add(ramp); }
  const sign = (text, sub, w = 4.2) => { const c = document.createElement('canvas'); c.width = 512; c.height = 160; const x = c.getContext('2d'); x.fillStyle = '#2b1d55'; x.beginPath(); x.roundRect(4, 4, 504, 152, 26); x.fill(); x.strokeStyle = '#ffd23f'; x.lineWidth = 8; x.stroke();
    x.fillStyle = '#fff'; x.font = '900 60px Inter,system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, sub ? 62 : 82); if (sub) { x.fillStyle = '#ffd23f'; x.font = '800 34px Inter,system-ui,sans-serif'; x.fillText(sub, 256, 122); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 160 / 512), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide })); return m; };
  const poleMat = new THREE.MeshStandardMaterial({ color: '#5b5f6e', roughness: 0.6, metalness: 0.4 }); const poleGeo = new THREE.CylinderGeometry(0.12, 0.12, 5.6, 8); poleGeo.translate(0, 2.8, 0);
  const sideZ = STRIP.z + 4 + 1.6; // on the sidewalks (road is 8 m wide), never on asphalt
  { const gt = new THREE.Group(); gt.name = 'speed-trap'; const ty = ground(TRAP.x, TRAP.z);
    for (const zz of [STRIP.z - 4 - 1.6, sideZ]) { const p = new THREE.Mesh(poleGeo, poleMat); p.position.set(TRAP.x, ty, zz); gt.add(p); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 11.6), poleMat); beam.position.set(TRAP.x, ty + 5.5, STRIP.z); gt.add(beam);
    const s1 = sign('📸 SPEED TRAP', 'Floor it!', 4.4); s1.position.set(TRAP.x - 0.2, ty + 4.7, STRIP.z); s1.rotation.y = -Math.PI / 2; gt.add(s1);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 8), new THREE.MeshStandardMaterial({ color: '#f5f5f5', roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -16 })); line.rotation.x = -Math.PI / 2; line.position.set(TRAP.x, ty + 0.03, STRIP.z); gt.add(line);
    root.add(gt); }
  { const s2 = sign('🛹 STUNT RAMP', 'Hit it fast!', 3.6); const p = new THREE.Mesh(poleGeo, poleMat); const sx = RAMP.x0 - 6; p.scale.y = 0.55; p.position.set(sx, ground(sx, sideZ), sideZ); root.add(p); s2.position.set(sx, ground(sx, sideZ) + 3.4, sideZ); s2.rotation.y = -Math.PI / 2; root.add(s2); }
  // traffic cars and the player's car ride up and over the ramp (traffic.js / drive.js read api.carLift)
  api.carLift = (x, z) => rampLift(x, z);
  // ---------------------------------------------------------------- jump + speed trap (player's car only)
  const air = { on: false, t: 0, vy: 0, h0: 0, x0: 0, z0: 0, T: 0 }; let prev = null; const stunt = { lift: 0, pitch: 0 }; api.stunt = stunt;
  const kmh = (ms) => ms * 3.6; const units = () => { try { return getCfg().units === 'mph' ? 'mph' : 'kmh'; } catch { return 'kmh'; } };
  const spd = (ms) => (units() === 'mph' ? Math.round(ms * 2.23694) + ' mph' : Math.round(kmh(ms)) + ' km/h');
  function carUpdate(dt, car) {
    if (!car || car.state !== 'drive') { prev = null; air.on = false; stunt.lift = 0; stunt.pitch = 0; return; }
    const x = car.x, z = car.z; let vx = 0, vz = 0; if (prev && dt > 0) { vx = (x - prev.x) / dt; vz = (z - prev.z) / dt; } const sp = Math.abs(car.speed || Math.hypot(vx, vz));
    if (prev && crossesTrap(prev.x, prev.z, x, z) && Date.now() - (carUpdate.trapAt || 0) > 1500) { carUpdate.trapAt = Date.now(); const pb = offerPB(uid, 'speed', kmh(sp)); juice('trap'); show(`📸 ${spd(sp)}`, pb ? '🏆 New top speed!' : `Best: ${spd(loadPB(uid).speed / 3.6)}`); }
    if (air.on) { air.t += dt; const h = air.h0 + air.vy * air.t - 0.5 * G_AIR * air.t * air.t; stunt.pitch = 0.14 * (1 - 2 * Math.min(1, air.t / air.T));
      if (h <= 0) { air.on = false; stunt.lift = 0; stunt.pitch = 0; const dist = Math.hypot(x - air.x0, z - air.z0); juice('land');
        const pbJ = offerPB(uid, 'jump', dist), pbA = offerPB(uid, 'air', air.t); show(`🛹 ${dist.toFixed(1)} m jump`, `${air.t.toFixed(2)} s air${pbJ ? ' · 🏆 New best jump!' : pbA ? ' · 🏆 Most air!' : ` · Best ${loadPB(uid).jump.toFixed(1)} m`}`); }
      else stunt.lift = h; }
    else { const lift = rampLift(x, z); stunt.lift = lift; stunt.pitch = Math.atan(rampSlope(x, z)) * (vx >= 0 ? 1 : -1) * 0.9;
      if (prev && prev.x < RAMP.lip && x >= RAMP.lip && Math.abs(z - RAMP.z) < RAMP.w / 2 && vx > LAUNCH_MIN) { const vy = launchVy(vx);
        Object.assign(air, { on: true, t: 0, vy, h0: RAMP.h, x0: x, z0: z, T: (vy + Math.sqrt(vy * vy + 2 * G_AIR * RAMP.h)) / G_AIR }); juice('launch'); } }
    prev = { x, z };
  }
  // ---------------------------------------------------------------- map + landmarks
  const prevLm = W.landmarks; W.landmarks = () => (prevLm ? prevLm() : []).concat([{ name: '🛹 Stunt Strip', x: RAMP.x0, z: STRIP.z, gx: TRAP.x - 20, gz: STRIP.z + 2 }]);
  const prevLab = W.mapLabels; W.mapLabels = (g, mx, mz) => { if (prevLab) prevLab(g, mx, mz); g.fillStyle = '#ffd23f'; for (const s of stars) if (!hunt.got.includes(s.id)) { g.beginPath(); g.arc(mx(s.x), mz(s.z), 2.6, 0, 7); g.fill(); }
    g.font = 'bold 9px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText('🛹 Stunts', mx(RAMP.x0), mz(STRIP.z - 6)); };
  // ---------------------------------------------------------------- per frame
  let tAcc = 0, chipAt = 0;
  function update(dt) {
    tAcc += dt; const now = performance.now();
    if (now - chipAt > 500) { chipAt = now; if (weekStr() !== wk) { wk = weekStr(); hunt = loadHunt(uid, wk); stars = weekStars(wk); for (let i = 0; i < stars.length; i++) baseY[i] = ground(stars[i].x, stars[i].z); } paintChip(); }
    let near = false; const car = W.drive && W.drive.mine ? W.drive.mine() : null; const inCar = car && car.state === 'drive'; const px = inCar ? car.x : P.x, pz = inCar ? car.z : P.z;
    for (const s of stars) { if (hunt.got.includes(s.id)) continue; const d = Math.hypot(s.x - px, s.z - pz); if (d < 140) near = true; if (d < (inCar ? CAR_PICK_R : PICK_R)) pickup(s); }
    if (near || tAcc < 0.05) place(tAcc); // spin only while one is close enough to see
    carUpdate(dt, car);
  }
  function destroy() { scene.remove(root); chip.remove(); callout.remove(); starGeo.dispose(); beamGeo.dispose(); starMat.dispose(); beamMat.dispose(); if (api.carLift) api.carLift = null; api.stunt = null; W.landmarks = prevLm; W.mapLabels = prevLab; }
  let dbg = false; try { dbg = localStorage.getItem('kemy-emu') === '1' || localStorage.getItem('kemy-pals-debug') === '1'; } catch { /* */ }
  if (dbg) window.__kgs = { hunt: () => hunt, stars: () => stars, pickup: (i) => stars[i] && pickup(stars[i]), stunt, air, pb: () => loadPB(uid) }; // test hook (read-only state + a pickup helper)
  return { update, destroy };
}
