// Purrvale: street lights + indoor ceiling lights + cozy night lights.
// All lights switch on smoothly at dusk/night (driven by the game's day/night factor) and stay off / subtle in daytime.
// Mobile friendly: only a tiny pool of real THREE.PointLights (2 outdoor that hop to the nearest street lamps,
// 2 indoor that follow the player inside a room). Every other lamp glows with emissive bulbs, soft halos,
// soft light cones and warm ground pools. Nothing flickers; everything fades gently. No colliders are added,
// so catcher pathfinding and movement are untouched.
import * as THREE from 'three';

export function createLights(o) {
  const { scene, W } = o;
  const root = new THREE.Group(); root.name = 'purrvaleLights'; scene.add(root);

  // ------------------------------------------------------------------ shared textures / materials
  function radialTex(stops) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [p, col] of stops) gr.addColorStop(p, col);
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  const poolTex = radialTex([[0, 'rgba(255,226,150,0.95)'], [0.35, 'rgba(255,205,110,0.55)'], [0.75, 'rgba(255,190,90,0.14)'], [1, 'rgba(255,180,80,0)']]);
  const haloTex = radialTex([[0, 'rgba(255,240,200,0.95)'], [0.25, 'rgba(255,214,130,0.5)'], [0.6, 'rgba(255,196,100,0.14)'], [1, 'rgba(255,190,90,0)']]);
  const coneTex = (() => {
    const c = document.createElement('canvas'); c.width = 16; c.height = 64; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(255,220,140,0.55)'); gr.addColorStop(1, 'rgba(255,210,120,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 16, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const coneMat = new THREE.MeshBasicMaterial({ map: coneTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const haloMat = new THREE.SpriteMaterial({ map: haloTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#3f6b5a', roughness: 0.45, metalness: 0.35 });      // cute park-green lamp posts
  const ironDark = new THREE.MeshStandardMaterial({ color: '#34594b', roughness: 0.5, metalness: 0.3 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#d9a94e', roughness: 0.35, metalness: 0.55 });
  const glassDay = new THREE.Color('#fff6e0'), glassNight = new THREE.Color('#ffe3a0');
  const streetBulbs = [], indoorBulbs = [], nightBulbs = [];
  const mkBulb = (list, day = '#fff6e0') => { const m = new THREE.MeshStandardMaterial({ color: day, emissive: '#ffc25a', emissiveIntensity: 0, roughness: 0.3 }); list.push(m); return m; };

  const pools = [], cones = [], halos = [];
  // fixtures that can sit between the camera and the cat (camera is on the +z side): fade them softly so the cat is never hidden
  const faders = [];   // { g, x, y, z, f, mats }
  function registerFade(g, x, y, z) {
    const mats = [];
    g.traverse(o => {
      if (!(o.isMesh || o.isSprite)) return;
      const old = o.material; const m = old.clone(); o.material = m;
      // keep the shared day/night bulb updates working on the cloned material
      for (const list of [streetBulbs, indoorBulbs, nightBulbs]) { const i = list.indexOf(old); if (i >= 0) list[i] = m; }
      mats.push({ m, o: m.opacity, t: m.transparent, dw: m.depthWrite });
    });
    faders.push({ g, x, y, z, f: 1, mats });
  }
  function setFade(fd, f) {
    fd.f = f;
    fd.g.visible = f > 0.04;
    for (const q of fd.mats) {
      if (f < 0.999) { q.m.transparent = true; q.m.opacity = q.o * f; q.m.depthWrite = f > 0.6 ? q.dw : false; }
      else { q.m.transparent = q.t; q.m.opacity = q.o; q.m.depthWrite = q.dw; }
    }
  }
  function addPool(x, z, r, y = 0.03) { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 28), poolMat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.renderOrder = 2; root.add(m); pools.push(m); return m; }
  function addHalo(x, y, z, s, indoor = false) { const h = new THREE.Sprite(haloMat); h.scale.setScalar(s); h.position.set(x, y, z); root.add(h); halos.push(h); if (indoor) h.userData.indoor = true; return h; }

  // ------------------------------------------------------------------ cute street lamps
  // recorded positions of every street lamp head (existing world lamp posts + new ones)
  const lamps = [];   // { x, z, hx, hy, hz }
  const newLamps = [];
  function streetLamp(x, z, faceX, faceZ) {
    // faceX/faceZ: direction the curved arm reaches (toward the road / path)
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(faceX, faceZ); root.add(g);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.22, 0.34, 12), ironDark); base.position.y = 0.17; base.castShadow = true; g.add(base);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.025, 6, 14), brassMat); ring.rotation.x = Math.PI / 2; ring.position.y = 0.62; g.add(ring);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 3.2, 10), ironMat); pole.position.y = 1.94; pole.castShadow = true; g.add(pole);
    const collar = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), brassMat); collar.position.y = 3.5; g.add(collar);
    // curved arm reaching out over the road edge
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 3.5, 0), new THREE.Vector3(0, 3.95, 0.25), new THREE.Vector3(0, 3.78, 0.85));
    const arm = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.035, 6), ironMat); g.add(arm);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), brassMat); finial.position.y = 3.72; g.add(finial);
    // lantern: cap + warm glass globe
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.2, 8), ironDark); cap.position.set(0, 3.72, 0.85); g.add(cap);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), brassMat); knob.position.set(0, 3.85, 0.85); g.add(knob);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12), mkBulb(streetBulbs)); globe.scale.y = 1.15; globe.position.set(0, 3.5, 0.85); g.add(globe);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.12, 8), brassMat); tip.rotation.x = Math.PI; tip.position.set(0, 3.26, 0.85); g.add(tip);
    const hx = x + faceX * 0.85 / Math.hypot(faceX, faceZ || 1e-6), hz = z + faceZ * 0.85 / Math.hypot(faceX, faceZ || 1e-6);
    addHalo(hx, 3.5, hz, 1.9);
    addPool(hx, hz, 2.9);
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 2.3, 3.3, 18, 1, true), coneMat); cone.position.set(hx, 1.72, hz); cone.renderOrder = 2; root.add(cone); cones.push(cone);
    const L = { x, z, hx, hy: 3.45, hz, isNew: true }; lamps.push(L); newLamps.push(L);
    registerFade(g, x, 2.0, z);
    return g;
  }

  // New lamps: park paths, the path from the yard to the street, the house front yard, the houses row, town entrance, trails.
  // Placed on grass/verges beside paths, clear of doorways, the yard gates and the Animal Control van lane.
  const NEW = [
    // park paths (path runs x -13..13 at z -27, entrance walk x -2)
    [-5.2, -25.2, 0, -1], [4.8, -25.2, 0, -1], [-11.2, -28.8, 0, 1], [10.5, -28.8, 0, 1],
    [-6.6, -32.5, -1, 0],
    // side paths from the yard gates to the street (paths at x = +-11)
    [-12.9, -2.2, 1, 0], [12.9, -2.2, -1, 0],
    // house front yard, either side of the stepping-stone path
    [-7.6, 9.4, 1, 0], [7.6, 9.4, -1, 0],
    // houses row: in front of the little fences, beside each front walk
    [24.6, -18.3, 0, -1], [37.6, -18.3, 0, -1], [50.6, -18.3, 0, -1],
    // town entrance walk
    [90.2, -22.5, 1, 0], [95.8, -22.5, -1, 0],
    // dirt trail toward Cat Town / camp
    [-31.6, -30, -1, 0], [-36.4, -52, 1, 0],
  ];
  for (const [x, z, fx, fz] of NEW) streetLamp(x, z, fx, fz);

  // Existing world lamp posts (street, town plaza, Animal Control Ave, camp): give them warm ground pools + cones at night.
  for (const p of (W.lampPosts || [])) {
    lamps.push({ x: p.x, z: p.z, hx: p.x, hy: 3.1, hz: p.z + 0.5 });
    addPool(p.x, p.z + 0.5, 3.0);
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 2.3, 3.0, 18, 1, true), coneMat); cone.position.set(p.x, 1.55, p.z + 0.5); cone.renderOrder = 2; root.add(cone); cones.push(cone);
  }

  // real light pool for street lamps: 2 warm point lights that follow the nearest lamps to the player
  const streetPL = [0, 1].map(() => { const l = new THREE.PointLight('#ffc978', 0, 11, 1.5); l.position.set(0, -50, 0); scene.add(l); return l; });
  const streetSlot = [-1, -1];

  // ------------------------------------------------------------------ indoor ceiling lights
  const ceilTrim = new THREE.MeshStandardMaterial({ color: '#e8c27a', roughness: 0.4, metalness: 0.4 });
  const ceilWhite = new THREE.MeshStandardMaterial({ color: '#fffaf0', roughness: 0.6 });
  function ceilingDome(x, y, z, s = 1) {
    const g = new THREE.Group(); g.position.set(x, y, z); root.add(g);
    registerFade(g, x, y - 0.15, z);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.42 * s, 0.46 * s, 0.06, 20), ceilTrim); plate.position.y = 0.03; g.add(plate);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.36 * s, 20, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mkBulb(indoorBulbs, '#fffaf0')); dome.scale.y = 0.75; g.add(dome);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.36 * s, 0.025 * s, 6, 24), ceilTrim); band.rotation.x = Math.PI / 2; g.add(band);
    return g;
  }
  function pendant(x, top, z, drop = 0.55, s = 1) {
    const g = new THREE.Group(); g.position.set(x, top, z); root.add(g);
    registerFade(g, x, top - drop - 0.2, z);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.06, 12), ceilTrim); cap.position.y = -0.03; g.add(cap);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, drop, 6), ceilWhite); cord.position.y = -drop / 2; g.add(cord);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.36 * s, 0.3 * s, 20, 1, true), new THREE.MeshStandardMaterial({ color: '#ffd9a8', roughness: 0.6, side: THREE.DoubleSide })); shade.position.y = -drop - 0.12 * s; g.add(shade);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36 * s, 0.02, 6, 24), ceilTrim); rim.rotation.x = Math.PI / 2; rim.position.y = -drop - 0.27 * s; g.add(rim);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12 * s, 12, 10), mkBulb(indoorBulbs)); bulb.position.y = -drop - 0.24 * s; g.add(bulb);
    return { g, bulbY: top - drop - 0.24 * s };
  }

  // rooms: { x, z, y, r, kind, floor }
  const rooms = [];
  const HOME_TOP = 2.95;   // just above the wall tops of the home (walls ~2.8 m), well above jumping cats
  // home: living room + kitchen
  { const p = pendant(-2.6, HOME_TOP, -0.6, 0.5, 1.1); rooms.push({ x: -2.6, z: -0.6, y: p.bulbY, r: 6.5, kind: 'home', pool: 3.2 }); addPool(-2.6, -0.6, 3.2, 0.02); addHalo(-2.6, p.bulbY, -0.6, 1.6, true); }
  { const p = pendant(4.3, HOME_TOP, -1.6, 0.5, 1.0); rooms.push({ x: 4.3, z: -1.6, y: p.bulbY, r: 5.5, kind: 'home', pool: 2.8 }); addPool(4.3, -1.6, 2.8, 0.02); addHalo(4.3, p.bulbY, -1.6, 1.5, true); }
  ceilingDome(1.2, HOME_TOP - 0.08, 3.0, 0.9); addHalo(1.2, HOME_TOP - 0.2, 3.0, 1.3, true); rooms.push({ x: 1.2, z: 3.0, y: HOME_TOP - 0.2, r: 4.5, kind: 'home' });

  // every enterable building: houses row, cottage, shops, Animal Control
  const bInfo = [];
  for (const b of (W.buildings || [])) {
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, w = b.x1 - b.x0, d = b.z1 - b.z0;
    const ac = W.animalControl && W.animalControl.b === b;
    const label = b.label || '';
    const tall = ac || /Fish|Yarn|Bakery|Toys/.test(label);
    const y = ac ? 3.95 : tall ? 3.9 : 3.25;
    const spots = (d > 12 || w > 11) ? [[cx, cz - d * 0.24], [cx, cz + d * 0.24]] : [[cx, cz - d * 0.05]];
    for (const [x, z] of spots) {
      if (ac) ceilingDome(x, y, z, 1.0); else pendant(x, y + 0.5, z, 0.45, 1.0);
      addHalo(x, y - (ac ? 0.15 : 0.2), z, 1.6, true);
      addPool(x, z, ac ? 4.2 : 3.0, 0.05);
      rooms.push({ x, z, y: y - 0.2, r: Math.max(w, d) * 0.6 + 1.5, kind: ac ? 'ac' : 'building', b });
    }
    bInfo.push({ label, cx, cz, w, d, y });
  }

  // ------------------------------------------------------------------ cozy night lights
  // nightBulbs declared above
  function moonTex() {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.clearRect(0, 0, 128, 128);
    g.fillStyle = '#fff1c4'; g.beginPath(); g.arc(66, 64, 50, 0, 7); g.fill();
    g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(90, 50, 42, 0, 7); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  const moonMap = moonTex();
  // cute crescent-moon night light plugged into the wall, with a tiny sleeping face
  function moonNightLight(x, y, z, ry, s = 1) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); root.add(g);
    const plug = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.06), ceilWhite); plug.position.z = 0.03; g.add(plug);
    const mat = new THREE.MeshStandardMaterial({ map: moonMap, color: '#fff4d0', emissive: '#ffd27a', emissiveIntensity: 0, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.5 });
    nightBulbs.push(mat);
    const moon = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), mat); moon.position.set(-0.03, 0.2, 0.07); g.add(moon);
    const faceMat = new THREE.MeshBasicMaterial({ color: '#8a5a3a' });
    for (const ex of [-0.1, -0.02]) { const eye = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.006, 4, 8, Math.PI), faceMat); eye.rotation.z = Math.PI; eye.position.set(ex, 0.2, 0.075); g.add(eye); }
    addHalo(x, y + 0.2 * s, z, 1.1 * s);
    return g;
  }
  // cat-shaped bedside night light sitting on the floor / a surface
  function catNightLight(x, y, z, ry = 0, s = 1) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); root.add(g);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, 0.06, 18), new THREE.MeshStandardMaterial({ color: '#cdb4f0', roughness: 0.6 })); base.position.y = 0.03; g.add(base);
    const bodyMat = mkBulb(nightBulbs, '#fff0f6');
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12), bodyMat); body.scale.set(1, 0.9, 0.85); body.position.y = 0.22; g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), bodyMat); head.position.y = 0.46; g.add(head);
    for (const sx of [-1, 1]) { const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.11, 4), bodyMat); ear.position.set(sx * 0.09, 0.6, 0); ear.rotation.z = -sx * 0.25; g.add(ear); }
    const fm = new THREE.MeshBasicMaterial({ color: '#6b4a6b' });
    for (const sx of [-1, 1]) { const eye = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 4, 8, Math.PI), fm); eye.rotation.z = Math.PI; eye.position.set(sx * 0.055, 0.47, 0.14); g.add(eye); }
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 5), new THREE.MeshBasicMaterial({ color: '#ff8fb0' })); nose.position.set(0, 0.43, 0.15); g.add(nose);
    addHalo(x, y + 0.36 * s, z, 1.3 * s);
    addPool(x, z + 0.1, 1.3, y + 0.012);
    return g;
  }
  // home: moon night light on the left wall by the bookcase corner + cat night light by the couch
  moonNightLight(-6.86, 0.55, 2.6, Math.PI / 2, 1.1);
  catNightLight(-5.9, 0, -3.2, 0.5, 1.0);
  rooms.push({ x: -5.9, z: -3.2, y: 0.6, r: 3.2, kind: 'night', night: true });

  // start houses / cottage: a cat night light beside the bed (bed sits at back-right of each home)
  for (const h of (W.startHouses || [])) {
    const b = (W.buildings || []).find(bb => Math.abs(bb.door.x - h.x) < 0.5 && Math.abs(bb.door.z - h.z) < 0.5);
    if (!b) continue;
    const x = b.x1 - 2.35, z = b.z0 + 1.0;
    catNightLight(x, 0.04, z, 0.3, 0.95);
    rooms.push({ x, z, y: 0.6, r: 3.0, kind: 'night', night: true });
  }
  // treehouse cozy safe-zone corner: a warm little moon night light on the back wall of the nook
  if (W.layout && W.layout.TREEHOUSE) {
    // nook occupies the back-left corner of the treehouse interior (see treehouse.js buildSafeCorner)
    moonNightLight(-118.9, 1.1, -120.75, 0, 1.6);
  }

  // indoor real lights: 2 warm point lights that glide to the nearest ceiling fixtures of the room the player is in
  const indoorPL = [0, 1].map(() => { const l = new THREE.PointLight('#ffd39a', 0, 13, 1.35); l.position.set(0, -50, 0); scene.add(l); return l; });
  const indoorFill = new THREE.PointLight('#ffe2b8', 0, 16, 1.1); indoorFill.position.set(0, -50, 0); scene.add(indoorFill);

  // ------------------------------------------------------------------ update
  let k = 0;          // smoothed lamp-on amount
  let inK = 0;        // smoothed "player is indoors" amount
  const stats = { lamps: lamps.length, newLamps: newLamps.length, rooms: rooms.length, realLights: 5 };
  const smooth = (a, b, t) => a + (b - a) * t;

  function update(dt, s) {
    const night = s.night || 0, dusk = s.dusk || 0;
    const want = Math.min(1, Math.max(night, dusk * 0.85) * 1.15);
    k = smooth(k, want, Math.min(1, dt * 1.6));
    const px = s.x, pz = s.z;
    const insideHome = !!s.insideHome;
    const bld = s.building || null;
    const inTH = !!s.inTreehouse;
    const indoors = insideHome || !!bld || inTH;
    inK = smooth(inK, indoors ? 1 : 0, Math.min(1, dt * 2.2));

    // bulbs
    for (const m of streetBulbs) { m.emissiveIntensity = k * 2.4; m.color.copy(glassDay).lerp(glassNight, k); }
    for (const m of indoorBulbs) m.emissiveIntensity = k * 2.0;
    for (const m of nightBulbs) m.emissiveIntensity = k * 1.9;
    poolMat.opacity = k * 0.62;
    coneMat.opacity = k * 0.2;
    haloMat.opacity = k * 0.75;

    // street point lights: nearest lamps to the player (outdoors); fade out indoors
    const outK = k * (1 - inK * 0.85);
    if (outK > 0.01) {
      let best = [];
      for (let i = 0; i < lamps.length; i++) { const L = lamps[i]; const d = (L.hx - px) ** 2 + (L.hz - pz) ** 2; best.push([d, i]); }
      best.sort((a, b) => a[0] - b[0]);
      for (let j = 0; j < streetPL.length; j++) {
        const pick = best[j] && best[j][0] < 18 * 18 ? best[j][1] : -1;
        const l = streetPL[j];
        if (pick !== streetSlot[j]) {
          // hop only when the light is dim, to avoid visible pops
          if (l.intensity < 1.5 || streetSlot[j] < 0) { streetSlot[j] = pick; if (pick >= 0) { const L = lamps[pick]; l.position.set(L.hx, L.hy - 0.3, L.hz); } }
          l.userData.dim = true;
        } else l.userData.dim = false;
        const target = (streetSlot[j] >= 0 && !l.userData.dim) ? outK * 26 : 0;
        l.intensity = smooth(l.intensity, target, Math.min(1, dt * 4));
      }
    } else for (const l of streetPL) l.intensity = smooth(l.intensity, 0, Math.min(1, dt * 4));

    // indoor lights: nearest room fixtures
    const indoorTargetBase = indoors ? Math.max(k, 0.0) : 0;
    if (indoors || indoorPL[0].intensity > 0.01 || indoorFill.intensity > 0.01) {
      const cand = rooms.filter(r => !r.night || true).map(r => [(r.x - px) ** 2 + (r.z - pz) ** 2, r]).filter(([d, r]) => d < (r.r + 3) ** 2).sort((a, b) => a[0] - b[0]);
      for (let j = 0; j < indoorPL.length; j++) {
        const r = cand[j] && cand[j][1];
        const l = indoorPL[j];
        if (r && indoors) {
          // glide smoothly toward the fixture
          if (l.position.y < -10) l.position.set(r.x, r.y, r.z);
          l.position.x = smooth(l.position.x, r.x, Math.min(1, dt * 3)); l.position.y = smooth(l.position.y, r.night ? 1.2 : r.y, Math.min(1, dt * 3)); l.position.z = smooth(l.position.z, r.z, Math.min(1, dt * 3));
        }
        const target = r && indoors ? indoorTargetBase * (r.kind === 'ac' ? 34 : 28) * inK : 0;
        l.intensity = smooth(l.intensity, target, Math.min(1, dt * 2.5));
      }
      // gentle warm fill so every corner of the room stays clearly visible at night
      indoorFill.position.set(px, 2.6, pz);
      indoorFill.intensity = smooth(indoorFill.intensity, indoors ? indoorTargetBase * 9 * inK : 0, Math.min(1, dt * 2.5));
    }

    // soft camera fade: a fixture close to the camera and on the camera side of the cat turns see-through
    const cam = o.camera;
    if (cam) {
      const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z;
      for (const fd of faders) {
        const d = Math.hypot(fd.x - cx, fd.y - cy, fd.z - cz);
        const between = fd.z > pz - 0.3 && Math.abs(fd.x - px) < 2.6;
        const tgt = between && d < 3.4 ? Math.max(0.12, THREE.MathUtils.smoothstep(d, 1.2, 3.4)) : 1;
        if (Math.abs(fd.f - tgt) > 0.003) setFade(fd, smooth(fd.f, tgt, Math.min(1, dt * 6)));
      }
      for (const h of halos) if (h.userData.indoor) h.visible = h.position.distanceTo(cam.position) > 2.2;
    }
  }

  return { update, stats, lamps, rooms, root, get on() { return k; }, debug: () => ({ k: +k.toFixed(3), inK: +inK.toFixed(3), street: streetPL.map(l => [+l.intensity.toFixed(2), l.position.toArray().map(v => +v.toFixed(1))]), indoor: indoorPL.map(l => [+l.intensity.toFixed(2), l.position.toArray().map(v => +v.toFixed(1))]), fill: +indoorFill.intensity.toFixed(2), bInfo, faders: faders.length, cam: !!o.camera, fs: faders.filter(f=>f.f<0.999).length }) };
}
