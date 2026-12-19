// Purrvale - Playable Animal Catcher mode (GFA-42)
// Pick "Animal Catcher" on the Pick Your Cat screen (Play Alone or Play Together), walk around as the
// Animal Catcher, drive the catcher TRUCK and the Animal Control VAN, scoop NPC cats (and other players in
// multiplayer) with a soft kid-safe butterfly net, load them into the truck/van, drive back to the Animal
// Control Center and put them in a cozy kennel cage (they can still be rescued / wiggle free).
// Sit and interact with things inside the Animal Control Center.
// STRICT: nothing moves unless the player holds the joystick / keys.
import * as THREE from 'three';

export function initPlayableCatcher(G) {
  const { THREE: T3, scene, camera, cat, W, input, keyAxis, chip, spawnHeart, sfx, save, persist } = G;
  const $ = id => document.getElementById(id);

  const PC = {
    on: false, want: false, person: null, net: null, netAttached: false, carrier: null, swingT: 0, swingCd: 0,
    vehicles: {}, driving: null, carry: null,   // carry: { kind:'npc', a } | { kind:'mp', pid, name }
    sitting: null, hq: false, props: [], seats: [], remote: new Map(),
    caughtBy: null, inVeh: null, cagedByCatcher: null, wig: 0, rescuedByFriend: false,
    remoteVan: { by: null, x: 0, z: 0, yaw: 0, tx: 0, tz: 0, tyaw: 0, vx: 0, vz: 0, rxAt: 0, init: false, active: false },
    coinsEarned: 0, delivered: 0, log: [],
  };
  window.__pc = PC;

  // ------------------------------------------------------------------ helpers
  const blockedPt = (x, z, r) => { try { return !!W.blockAt(x, z, 0.2, r); } catch (e) { return false; } };
  const inBldg = (x, z) => { try { return !!W.inBuilding(x, z); } catch (e) { return false; } };
  function freeSpot(x, z, r = 0.4) { return !blockedPt(x, z, r) && !inBldg(x, z); }
  function findFreeNear(x, z, r = 0.45, maxRad = 6) {
    if (freeSpot(x, z, r)) return [x, z];
    for (let rad = 0.6; rad <= maxRad; rad += 0.5) for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2, nx = x + Math.cos(a) * rad, nz = z + Math.sin(a) * rad;
      if (freeSpot(nx, nz, r)) return [nx, nz];
    }
    return null;
  }
  function rawInput() { const k = keyAxis(); return { x: input.x + k.x, y: input.y + k.y }; }
  function inputMag() { const i = rawInput(); return Math.hypot(i.x, i.y); }
  function mpOn() { try { return !!(G.MP && G.MP.enabled && G.MP.connected); } catch (e) { return false; } }
  function sendEv(ev, p) { try { if (mpOn() && G.MP.sendEvent) G.MP.sendEvent(ev, p); } catch (e) {} }
  function sendStateNow() { try { if (mpOn() && G.MP.sendStateNow) G.MP.sendStateNow(); } catch (e) {} }
  function note(s) { PC.log.push(s); if (PC.log.length > 40) PC.log.shift(); }
  function tone(f, d, type, v) { try { G.tone && G.tone(f, d, type || 'sine', v || 0.08); } catch (e) {} }
  function heart(x, y, z, e) { try { spawnHeart(x, y, z, e); } catch (e2) {} }
  function say(s) { try { chip(s); } catch (e) {} }

  // ------------------------------------------------------------------ picker card
  function addPickerCard() {
    const box = $('picker'); if (!box) return;
    let b = box.querySelector('.pick.pcPick');
    if (!b) {
      b = document.createElement('button');
      b.className = 'pick single pcPick'; b.dataset.cat = 'catcher_role'; b.dataset.narrate = 'Animal Catcher';
      b.setAttribute('aria-label', 'Animal Catcher');
      b.innerHTML = '<span class="pcPickIco" aria-hidden="true">🚐<small>🥅</small></span><span class="pname">Animal Catcher</span>';
      b.onclick = () => { try { sfx.pop(); } catch (e) {} setWant(true); };
      box.appendChild(b);
    }
    b.classList.toggle('sel', PC.want);
    if (PC.want) box.querySelectorAll('.pick.sel, .groupCard.sel').forEach(x => { if (x !== b) x.classList.remove('sel'); });
  }
  function setWant(v) {
    // one authoritative role: picking the Catcher turns off Police (and vice versa)
    if (typeof window.__setPlayRole === 'function') { window.__setPlayRole(v ? 'catcher' : 'cat'); PC.want = !!v; }
    else { PC.want = !!v; save.pcRole = PC.want ? 'catcher' : null; try { persist(); } catch (e) {} }
    addPickerCard();
    if (G.started()) applyRole();
  }
  PC.want = (typeof window.__playRole === 'function') ? window.__playRole() === 'catcher' : save.pcRole === 'catcher';
  const _bp = G.getBuildPicker();
  G.setBuildPicker(function () { _bp.apply(this, arguments); addPickerCard(); });
  const _cp = G.getChoosePlayer();
  G.setChoosePlayer(function (id) {
    // picking any animal = play as a pet
    if (typeof window.__setPlayRole === 'function') { window.__setPlayRole('cat'); PC.want = false; }
    else if (PC.want) { PC.want = false; save.pcRole = null; }
    return _cp.apply(this, arguments);
  });
  addPickerCard();
  // Pause menu: no role switching mid-game. Players pick Cat / Catcher / Police only on the Main Menu role picker.
  // Leaving for the Main Menu: let go of any multiplayer pet this catcher holds or carries in a vehicle.
  PC.leaveForMenu = function () {
    try { if (PC.driving) hopOut(); } catch (e) {}
    try { if (PC.carry) releaseCarry('left'); } catch (e) {}
    try {
      for (const V of Object.values(PC.vehicles || {})) {
        for (const it of V.cargo.splice(0)) {
          if (it.kind === 'npc') { try { freeNpc(it.a, V.x, V.z + 2); } catch (e) {} }
          else if (it.kind === 'mp') sendEv('pc_release', { target: it.pid, reason: 'left' });
        }
      }
    } catch (e) {}
    try { sendStateNow(); } catch (e) {}
  };

  // ------------------------------------------------------------------ catcher body (real catcher GLB via makePerson)
  function ensurePerson() {
    if (PC.person) return PC.person;
    const P = G.makePerson('catcher', 0); P.keep = true;
    scene.remove(P.root); cat.root.add(P.root); P.root.position.set(0, 0, 0);
    // kid-safe butterfly / pet net in the right hand
    const net = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.25, 8), new THREE.MeshStandardMaterial({ color: '#f2b34b', roughness: 0.6 }));
    handle.position.y = 0.6; net.add(handle);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.03, 8, 24), new THREE.MeshStandardMaterial({ color: '#ff7ab8', roughness: 0.5 }));
    hoop.position.y = 1.3; hoop.rotation.x = Math.PI / 2; net.add(hoop);
    const bag = new THREE.Mesh(new THREE.SphereGeometry(0.31, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#dff4ff', transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    bag.position.y = 1.3; bag.scale.y = 1.3; net.add(bag);
    net.position.set(0.24, 0.82, 0.16); net.rotation.set(0.35, 0, -0.08);
    P.root.add(net); PC.net = net; PC.netAttached = false;
    PC.person = P; P.root.visible = false;
    return P;
  }
  function attachNetToHand() {
    if (!PC.person || !PC.net || PC.netAttached) return;
    const m = PC.person.model; if (!m) return;
    const hand = m.getObjectByName('mixamorigRightHand');
    if (!hand) return;
    PC.netAttached = true;
    const wScale = new THREE.Vector3(); hand.getWorldScale(wScale);
    const inv = 1 / Math.max(0.001, (wScale.x + wScale.y + wScale.z) / 3);
    PC.net.parent && PC.net.parent.remove(PC.net);
    PC.net.scale.setScalar(inv);
    PC.net.position.set(0, 0.04 * inv, 0.02 * inv);
    PC.net.rotation.set(Math.PI / 2 + 0.2, 0, 0);
    hand.add(PC.net);
  }
  // pet carrier held in the Playable Animal Catcher's hands: pulled in close to the chest so both hands grip its sides
  const PC_CARRY_Y = 0.86, PC_CARRY_Z = 0.34;
  function ensureCarrier() {
    if (!PC.person) ensurePerson();
    if (!PC.carrier && G.makeCarrier) {
      const cr = G.makeCarrier();
      cr.position.set(0, PC_CARRY_Y, PC_CARRY_Z);
      cr.rotation.set(0, Math.PI / 2, 0);
      cr.visible = false;
      PC.person.root.add(cr);
      PC.carrier = cr;
    }
    return PC.carrier;
  }

  // ------------------------------------------------------------------ vehicles
  function buildTruckMesh() {
    const g = new THREE.Group();
    const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.0, 2.6), M('#3f8fe0')); body.position.set(0, 0.95, -1.0); g.add(body);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.28, 2.62), M('#ffffff')); stripe.position.set(0, 1.0, -1.0); g.add(stripe);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.15, 1.6), M('#ffcf3f')); cab.position.set(0, 1.05, 1.25); g.add(cab);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.55, 1.62), new THREE.MeshPhysicalMaterial({ color: '#bfe6ff', roughness: 0.1, transparent: true, opacity: 0.75 })); glass.position.set(0, 1.55, 1.25); g.add(glass);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.12, 1.64), M('#ff9f2e')); roof.position.set(0, 1.86, 1.25); g.add(roof);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.5, 0.7), M('#ffcf3f')); hood.position.set(0, 0.75, 2.35); g.add(hood);
    for (const sx of [-1, 1]) { const hl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), M('#fffbe0', { emissive: '#fff3b0', emissiveIntensity: 0.6 })); hl.position.set(sx * 0.65, 0.8, 2.7); g.add(hl); }
    const light = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.16, 0.26), M('#ff8a3d', { emissive: '#ff8a3d', emissiveIntensity: 0.5 })); light.position.set(0, 1.98, 1.25); g.add(light);
    // cozy carriers in the open bed
    for (const [cx, cz, cc] of [[-0.5, -0.6, '#ff9ec7'], [0.5, -0.6, '#9ad7ff'], [0, -1.7, '#b9f0a5']]) {
      const cr = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.55, 0.7), M(cc)); cr.position.set(cx, 1.72, cz); g.add(cr);
      const dr = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.36, 0.03), M('#6b6b7a')); dr.position.set(cx, 1.7, cz + 0.36); g.add(dr);
    }
    const paw = G.labelSprite ? G.labelSprite('🐾', 128, 128, 'rgba(255,255,255,0.0)') : null; if (paw) { paw.position.set(0, 1.0, -2.32); paw.scale.set(0.6, 0.6, 1); g.add(paw); }
    const wheels = [];
    for (const [sx, sz] of [[-1, -1.5], [1, -1.5], [-1, 1.6], [1, 1.6]]) {
      if (G.makeSpinWheel) {
        const wh = G.makeSpinWheel(0.42, 0.30, sz > 0);
        wh.pivot.position.set(sx * 1.04, 0.42, sz);
        g.add(wh.pivot);
        wheels.push(wh.spin);
      } else {
        const wg = new THREE.Group(); wg.position.set(sx * 1.05, 0.42, sz);
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.32, 18), M('#2e2e36')); wh.rotation.z = Math.PI / 2; wg.add(wh);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.33, 12), M('#4b5260')); hub.rotation.z = Math.PI / 2; wg.add(hub);
        for (let k = 0; k < 5; k++) { const a = (k * Math.PI * 2) / 5; const sp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.055), M('#b8c2d0')); sp.position.set(0, Math.cos(a) * 0.14, Math.sin(a) * 0.14); sp.rotation.x = a; wg.add(sp); }
        g.add(wg); wheels.push(wg);
      }
    }
    g.traverse(n => { if (n.isMesh) { n.castShadow = true; } });
    g.userData.wheels = wheels;
    g.userData.wheelR = 0.42;
    return g;
  }
  function buildVanMesh() {
    const v = new THREE.Group(), ph = new THREE.Group();
    const vb = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.6, 4.2), new THREE.MeshStandardMaterial({ color: '#f4f6f8' })); vb.position.y = 1.15; ph.add(vb);
    v.add(ph);
    try {
      G.actGlb('models/van.glb').then(gl => {
        const vm = gl.scene.clone(true);
        const bb = new THREE.Box3().setFromObject(vm), sz = bb.getSize(new THREE.Vector3()), sc = 4.6 / Math.max(0.01, sz.x, sz.z);
        if (sz.x > sz.z) vm.rotation.y = Math.PI / 2;
        vm.scale.setScalar(sc); vm.updateMatrixWorld(true);
        const b2 = new THREE.Box3().setFromObject(vm);
        vm.position.set(-(b2.min.x + b2.max.x) * 0.5, -b2.min.y, -(b2.min.z + b2.max.z) * 0.5);
        vm.traverse(n => { if (n.isMesh) { n.castShadow = true; n.frustumCulled = false; } });
        v.remove(ph); v.add(vm);
        if (G.attachVanWheels) G.attachVanWheels(v);
      }).catch(() => {});
    } catch (e) {}
    return v;
  }
  function mkVehicle(id, kind, obj, x, z, yaw) {
    const V = { id, kind, obj, x, z, yaw, hw: 1.12, hl: kind === 'van' ? 2.35 : 2.45, cargo: [], label: kind === 'van' ? 'Van' : 'Truck', home: [x, z], remote: false };
    obj.position.set(x, 0, z); obj.rotation.y = yaw; scene.add(obj);
    PC.vehicles[id] = V; return V;
  }
  function ensureVehicles() {
    try { G.makeHideout(); } catch (e) {}
    const H = G.HIDE;
    if (H && H.van && !PC.vehicles.van) {
      const V = { id: 'van', kind: 'van', obj: H.van, x: H.van.position.x, z: H.van.position.z, yaw: H.van.rotation.y, hw: 1.12, hl: 2.35, cargo: [], label: 'Van', home: [H.van.position.x, H.van.position.z], remote: false, solid: H.vanSolid || null };
      PC.vehicles.van = V;
    }
    if (!PC.vehicles.truck) {
      // Park the Catcher Truck right outside Animal Control HQ on North Road (clear of the white van and walls)
      const hx = H ? H.x : 112, hz = H ? (H.z + H.d / 2 + 5.0) : -84;
      const cands = [[hx + 4.8, hz], [hx - 4.8, hz], [hx + 7.5, hz], [hx, hz + 1.2]];
      let spot = [hx + 4.8, hz];
      for (const [cx, cz] of cands) {
        if (!inBldg(cx, cz) && !(PC.vehicles.van && pointInVeh(PC.vehicles.van, cx, cz, 2.2))) { spot = [cx, cz]; break; }
      }
      mkVehicle('truck', 'truck', buildTruckMesh(), spot[0], spot[1], -Math.PI / 2);
    }
  }
  function setVanSolid(V, on) {
    if (!V || !V.solid) return;
    if (!on) { V.solid.h = -5; return; }
    // Keep the van's static collider synced with wherever it is parked (never leave a ghost box at old spot)
    const cs = vehCorners(V, V.x, V.z, V.yaw, 0.05);
    V.solid.x0 = Math.min(...cs.map(p => p[0])); V.solid.x1 = Math.max(...cs.map(p => p[0]));
    V.solid.z0 = Math.min(...cs.map(p => p[1])); V.solid.z1 = Math.max(...cs.map(p => p[1]));
    V.solid.h = G.HIDE.vanSolidH || 2.2;
  }

  function vehCorners(V, x = V.x, z = V.z, yaw = V.yaw, pad = 0) {
    const sy = Math.sin(yaw), cy = Math.cos(yaw), out = [];
    const hw = V.hw + pad, hl = V.hl + pad;
    for (const [lx, lz] of [[-hw, -hl], [hw, -hl], [-hw, hl], [hw, hl], [0, hl], [0, -hl], [-hw, 0], [hw, 0], [0, 0]]) {
      out.push([x + lx * cy + lz * sy, z - lx * sy + lz * cy]);
    }
    return out;
  }
  function vehBlocked(V, x, z, yaw) {
    // Block outer map bounds, ALL solid building/house/HQ/Police Station walls & tall structures, and other vehicles.
    // Ignores tiny curbs, flowers, grass, and bushes so driving stays smooth on roads, parks, and open ground.
    const B = (W.layout && W.layout.BOUNDS) || { x0: -140, x1: 136, z0: -160, z1: 24 };
    if (x < B.x0 + 2.4 || x > B.x1 - 2.4 || z < B.z0 + 2.4 || z > B.z1 - 2.4) return true;
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    const hw = V.hw * 0.96, hl = V.hl * 0.96;
    const polCar = (typeof window !== 'undefined' && window.__pol && window.__pol.car) ? window.__pol.car : null;
    const pts = [
      [-hw, -hl], [hw, -hl], [-hw, hl], [hw, hl],
      [0, hl], [0, -hl], [-hw, 0], [hw, 0],
      [-hw, hl * 0.5], [hw, hl * 0.5], [-hw, -hl * 0.5], [hw, -hl * 0.5],
      [0, 0]
    ];
    for (const [lx, lz] of pts) {
      const px = x + lx * cy + lz * sy, pz = z - lx * sy + lz * cy;
      if (W.wallAt && W.wallAt(px, pz, 0.16, V.solid)) return true;
      if (inBldg(px, pz)) return true;
      if (W.inHome && W.inHome(px, pz)) return true;
      for (const o of Object.values(PC.vehicles)) if (o !== V && pointInVeh(o, px, pz, 0.05)) return true;
      if (polCar) {
        const dx = px - polCar.x, dz = pz - polCar.z, ps = Math.sin(polCar.yaw), pc = Math.cos(polCar.yaw);
        const plx = dx * pc - dz * ps, plz = dx * ps + dz * pc;
        if (Math.abs(plx) < (polCar.hw || 1.05) + 0.05 && Math.abs(plz) < (polCar.hl || 2.2) + 0.05) return true;
      }
    }
    return false;
  }
  function pointInVeh(V, px, pz, pad = 0) {
    const dx = px - V.x, dz = pz - V.z, sy = Math.sin(V.yaw), cy = Math.cos(V.yaw);
    const lx = dx * cy - dz * sy, lz = dx * sy + dz * cy;
    return Math.abs(lx) < V.hw + pad && Math.abs(lz) < V.hl + pad;
  }
  function distToVeh(V, px, pz) {
    const dx = px - V.x, dz = pz - V.z, sy = Math.sin(V.yaw), cy = Math.cos(V.yaw);
    const lx = dx * cy - dz * sy, lz = dx * sy + dz * cy;
    const ox = Math.max(0, Math.abs(lx) - V.hw), oz = Math.max(0, Math.abs(lz) - V.hl);
    return Math.hypot(ox, oz);
  }
  function vehRear(V) { return [V.x - Math.sin(V.yaw) * (V.hl + 0.9), V.z - Math.cos(V.yaw) * (V.hl + 0.9)]; }
  function nearRear(V) { const [rx, rz] = vehRear(V); return Math.hypot(cat.pos.x - rx, cat.pos.z - rz) < 2.2 || distToVeh(V, cat.pos.x, cat.pos.z) < 1.9; }
  function syncVehObj(V) { V.obj.position.set(V.x, V.kind === 'van' ? V.obj.position.y : 0, V.z); V.obj.rotation.y = V.yaw; }

  // ------------------------------------------------------------------ HQ props (Animal Control Center)
  function box(w, h, d, c) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 })); m.castShadow = true; return m; }
  function buildHQ() {
    if (PC.hq) return; PC.hq = true;
    try { G.makeHideout(); } catch (e) {}
    const add = (obj, x, z, ry = 0) => { obj.position.set(x, 0.035, z); obj.rotation.y = ry; scene.add(obj); return obj; };
    // chairs + bench on the front-left waiting area (wide open aisle stays clear in the middle)
    const chair = (x, z, ry) => {
      const g = new THREE.Group();
      const seat = box(0.62, 0.1, 0.6, '#ffb86b'); seat.position.y = 0.46; g.add(seat);
      for (const [sx, sz] of [[-0.25, -0.24], [0.25, -0.24], [-0.25, 0.24], [0.25, 0.24]]) { const l = box(0.07, 0.44, 0.07, '#a0663a'); l.position.set(sx, 0.22, sz); g.add(l); }
      const back = box(0.62, 0.55, 0.08, '#ff9f55'); back.position.set(0, 0.78, -0.27); g.add(back);
      add(g, x, z, ry); PC.seats.push({ x, z, ry, kind: 'chair' });
    };
    chair(107.0, -91.2, Math.PI / 2); chair(107.0, -92.6, Math.PI / 2);
    { // bench
      const g = new THREE.Group();
      const seat = box(2.0, 0.1, 0.6, '#8fd3c7'); seat.position.y = 0.46; g.add(seat);
      for (const sx of [-0.85, 0.85]) { const l = box(0.1, 0.44, 0.5, '#5a8f86'); l.position.set(sx, 0.22, 0); g.add(l); }
      const back = box(2.0, 0.5, 0.08, '#7cc3b6'); back.position.set(0, 0.76, -0.27); g.add(back);
      add(g, 108.3, -90.0, 0); PC.seats.push({ x: 108.3, z: -90.0, ry: 0, kind: 'bench' });
    }
    const prop = (id, ico, name, x, z, obj) => { if (obj) add(obj, x, z, 0); PC.props.push({ id, ico, name, x, z }); };
    // dispatch board on the left wall
    { const g = new THREE.Group(); const b = box(0.12, 1.3, 2.2, '#c99a63'); b.position.y = 1.9; g.add(b); const p = box(0.14, 1.1, 2.0, '#fff6d8'); p.position.y = 1.9; g.add(p);
      for (const [yy, zz, cc] of [[2.1, -0.5, '#ff6b81'], [1.8, 0.2, '#5aa9ff'], [2.0, 0.6, '#7ed957']]) { const pin = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshStandardMaterial({ color: cc })); pin.position.set(0.09, yy, zz); g.add(pin); }
      prop('dispatch', '📻', 'Dispatch board', 105.9, -93.6, g); }
    // desk computer on the reception desk
    { const g = new THREE.Group(); const scr = box(0.7, 0.45, 0.06, '#2f3b52'); scr.position.set(0, 1.25, -0.15); g.add(scr); const glow = box(0.6, 0.35, 0.02, '#8fe3ff'); glow.position.set(0, 1.25, -0.11); g.add(glow); const st = box(0.12, 0.12, 0.1, '#2f3b52'); st.position.set(0, 1.02, -0.15); g.add(st);
      prop('computer', '💻', 'Desk computer', 116.5, -90.6, g); }
    // treat jar on the desk
    { const g = new THREE.Group(); const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.36, 14), new THREE.MeshPhysicalMaterial({ color: '#ffe7a8', transparent: true, opacity: 0.7 })); jar.position.y = 1.18; g.add(jar); const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 14), new THREE.MeshStandardMaterial({ color: '#ff7ab8' })); lid.position.y = 1.39; g.add(lid);
      prop('treats', '🍪', 'Treat jar', 115.6, -91.3, g); }
    // water cooler front-left
    { const g = new THREE.Group(); const base = box(0.45, 0.9, 0.45, '#e8f1fb'); base.position.y = 0.45; g.add(base); const bot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.45, 14), new THREE.MeshPhysicalMaterial({ color: '#8fd0ff', transparent: true, opacity: 0.7 })); bot.position.y = 1.12; g.add(bot);
      prop('cooler', '💧', 'Water cooler', 106.0, -90.0, g); }
    // cozy pet carriers / kennels along the right wall to drop off or pet rescued cats
    for (const [cz, cc] of [[-93.8, '#ffb3d1'], [-95.0, '#a8dcff']]) { const g = new THREE.Group(); const c = box(0.8, 0.65, 0.9, cc); c.position.y = 0.33; g.add(c); const d = box(0.03, 0.42, 0.5, '#5d6270'); d.position.set(-0.41, 0.32, 0); g.add(d);
      prop('carrier', '🧺', 'Cozy pet carrier', 118.1, cz, g); }
    // radio on the desk
    { const g = new THREE.Group(); const r = box(0.36, 0.22, 0.18, '#3b5f8a'); r.position.y = 1.1; g.add(r); const an = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6), new THREE.MeshStandardMaterial({ color: '#222' })); an.position.set(0.12, 1.45, 0); an.rotation.z = -0.3; g.add(an);
      prop('radio', '🎙️', 'Dispatch radio', 117.3, -91.3, g); }
  }

  // ------------------------------------------------------------------ spawn at Animal Control HQ
  // Animal Catchers ALWAYS start right outside Animal Control HQ, next to the van / drop-off bay (never at a cat house).
  function spawnAtHQ(reason) {
    try { G.makeHideout(); } catch (e) {}
    ensureVehicles();
    if (PC.driving) { const V = PC.driving; PC.driving = null; V.driver = null; cat.ride = null; if (V.kind === 'van') setVanSolid(V, true); }
    if (PC.sitting) PC.sitting = null;
    const H = G.HIDE;
    const van = PC.vehicles.van;
    const cands = [[H.x, H.z + H.d / 2 + 3.0], [H.x - 2.6, H.z + H.d / 2 + 3.2], [H.x + 2.6, H.z + H.d / 2 + 3.2], [H.x, H.z + H.d / 2 + 4.6]];
    if (van) cands.push([van.x + 2.4, van.z + 1.0], [van.x - 2.4, van.z + 1.0], [van.x, van.z + 3.6]);
    let spot = null;
    for (const [x, z] of cands) {
      if (!freeSpot(x, z, 0.4)) continue;
      if (Object.values(PC.vehicles).some(V => pointInVeh(V, x, z, 0.4))) continue;
      spot = [x, z]; break;
    }
    if (!spot) spot = findFreeNear(H.x, H.z + H.d / 2 + 3.0, 0.45, 10) || [H.x, H.z + H.d / 2 + 3.0];
    cat.pos.set(spot[0], 0, spot[1]); cat.yaw = Math.PI; cat.vy = 0; cat.grounded = true; cat.speed = 0;
    cat.ride = null; cat.dodge = null;
    if (cat.root) { cat.root.position.copy(cat.pos); cat.root.rotation.y = cat.yaw; }
    try { if (G.updateCamera) G.updateCamera(0, true); } catch (e) {}
    note('spawn HQ ' + (reason || '') + ' @ ' + spot[0].toFixed(1) + ',' + spot[1].toFixed(1));
    return spot;
  }
  PC.spawnAtHQ = spawnAtHQ;

  // ------------------------------------------------------------------ role apply
  function applyRole() {
    if (!G.started()) return;
    if (typeof window.__playRole === 'function') PC.want = window.__playRole() === 'catcher';
    if (PC.want && !PC.on) {
      PC.on = true; ensurePerson(); ensureVehicles(); buildHQ();
      spawnAtHQ('role');
      say('🚐 Animal Catcher! Welcome to Animal Control HQ. Net: 🥅 · Drive: 🚐');
      note('role on');
    } else if (!PC.want && PC.on) {
      if (PC.driving) hopOut();
      if (PC.sitting) standUp();
      PC.on = false; if (PC.carry) releaseCarry('role');
    }
    refreshVisual();
    try { const n = $('spName'); if (n) { if (PC.on) n.textContent = (window.__pvRoleName ? window.__pvRoleName('catcher') : 'Animal Catcher'); else if (n.textContent === 'Animal Catcher') n.textContent = G.catName ? G.catName() : n.textContent; } } catch (e) {}
    if (PC.relabelRole) PC.relabelRole();
  }
  function refreshVisual() {
    const showCatcher = PC.on && !PC.driving;
    const hidePet = PC.on || !!PC.inVeh;
    if (PC.person) PC.person.root.visible = showCatcher;
    if (cat.model) cat.model.visible = !hidePet && !(window.__pol && window.__pol.on);
    // never show the Catcher body while playing as the Police Officer
    if (PC.person && window.__pol && window.__pol.on && !PC.on) PC.person.root.visible = false;
    try { const acc = G.accessories; if (acc) for (const k of Object.keys(acc)) if (acc[k]) acc[k].visible = !hidePet; } catch (e) {}
    try { if (G.collarGroup) G.collarGroup.visible = !hidePet; } catch (e) {}
    const holdingCage = !!(showCatcher && PC.carry);
    if (holdingCage) ensureCarrier();
    if (PC.carrier) PC.carrier.visible = holdingCage;
    if (PC.net) PC.net.visible = showCatcher && !holdingCage;
  }

  // ------------------------------------------------------------------ HUD buttons
  const hud = $('hud');
  const bar = document.createElement('div'); bar.id = 'pcBar'; bar.className = 'hidden';
  hud.appendChild(bar);
  function mkBtn(id, ico, lbl, cls) {
    const b = document.createElement('button'); b.id = id; b.className = 'pcBtn ' + (cls || ''); b.setAttribute('aria-label', lbl);
    b.innerHTML = '<span class="pcIco">' + ico + '</span><span class="pcLbl">' + lbl + '</span>';
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); onBtn(id); });
    bar.appendChild(b); return b;
  }
  const btnNet = mkBtn('pcNet', '🥅', 'Net', 'net');
  const btnVeh = mkBtn('pcVeh', '🚐', 'Enter Van', 'veh');
  const btnLoad = mkBtn('pcLoad', '🧺', 'Load', 'load');
  const btnUnload = mkBtn('pcUnload', '🏠', 'Put in Kennel', 'unload');
  const btnHorn = mkBtn('pcHorn', '📯', 'Honk', 'horn');
  const btnOut = mkBtn('pcOut', '🚶', 'Exit Van', 'out');
  const btnSit = mkBtn('pcSit', '🪑', 'Sit', 'sit');
  const btnUse = mkBtn('pcUse', '✨', 'Use', 'use');
  const btnWig = mkBtn('pcWiggle', '🐾', 'Wiggle!', 'wig hidden');
  hud.appendChild(btnWig);
  btnWig.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); wiggle(); });
  const banner = document.createElement('div'); banner.id = 'pcBanner'; banner.className = 'hidden'; hud.appendChild(banner);

  let ctxAct = null; // current E action
  function onBtn(id) {
    if (id === 'pcNet') swingNet();
    else if (id === 'pcHorn') honk();
    else if (id === 'pcOut') hopOut();
    else if (id === 'pcLoad') doLoad();
    else if (id === 'pcUnload') doUnload();
    else if (id === 'pcSit') { if (PC.sitting) standUp(); else if (ctxAct && ctxAct.sit) sitDown(ctxAct.sit); }
    else if (id === 'pcUse') { if (ctxAct && ctxAct.use) useProp(ctxAct.use); }
    else if (id === 'pcVeh') {
      const V = (ctxAct && ctxAct.veh) || nearestVeh(7.5);
      if (V) {
        if (PC.carry) doLoad(V);
        hopIn(V);
      }
    }
  }

  // ------------------------------------------------------------------ actions
  const _dCam = new THREE.Vector3(), _dRight = new THREE.Vector3(), _dMove = new THREE.Vector3();
  function nearestVeh(maxD = 7.5) {
    let best = null, bd = maxD;
    for (const V of Object.values(PC.vehicles)) { if (V.remoteDriven) continue; const d = distToVeh(V, cat.pos.x, cat.pos.z); if (d < bd) { bd = d; best = V; } }
    return best;
  }
  function hopIn(V) {
    if (!PC.on || PC.driving || !V) return false;
    if (PC.sitting) standUp();
    PC.driving = V; V.driver = 'me';
    if (V.kind === 'van') setVanSolid(V, false);
    cat.ride = { pc: true }; cat.dodge = null;
    cat.pos.set(V.x, 0, V.z); cat.yaw = V.yaw; cat.vy = 0;
    refreshVisual();
    say('🚐 Driving the ' + V.label + '! Push the joystick any direction to drive anywhere!');
    note('hopIn ' + V.id); sendEv('pc_drive', { v: V.id, on: 1 }); sendStateNow();
    return true;
  }
  function hopOut() {
    const V = PC.driving; if (!V) return false;
    PC.driving = null; V.driver = null; cat.ride = null;
    if (V.kind === 'van') setVanSolid(V, true);
    // step out beside the driver's door (left), else any free side
    const sy = Math.sin(V.yaw), cy = Math.cos(V.yaw);
    const cands = [[-(V.hw + 0.9), 0.6], [V.hw + 0.9, 0.6], [-(V.hw + 0.9), -0.8], [V.hw + 0.9, -0.8], [0, -(V.hl + 1.0)], [0, V.hl + 1.0]];
    let spot = null;
    for (const [lx, lz] of cands) { const x = V.x + lx * cy + lz * sy, z = V.z - lx * sy + lz * cy; if (freeSpot(x, z, 0.4) && !pointInVeh(V, x, z, 0.35)) { spot = [x, z]; break; } }
    if (!spot) spot = findFreeNear(V.x, V.z, 0.4, 8) || [V.x, V.z + V.hl + 1];
    cat.pos.set(spot[0], 0, spot[1]); cat.vy = 0; cat.grounded = true;
    refreshVisual();
    say('🚶 Exited the ' + V.label + '!'); note('hopOut ' + V.id); sendEv('pc_drive', { v: V.id, on: 0 }); sendStateNow();
    return true;
  }
  function honk() { if (!PC.driving) return; tone(420, 0.18, 'square', 0.07); setTimeout(() => tone(340, 0.24, 'square', 0.07), 160); const V = PC.driving; heart(V.x, 2.6, V.z, '📯'); heart(V.x + 0.6, 2.9, V.z, '🎵'); sendEv('pc_honk', { v: V.id }); }

  function driveStep(dt) {
    const V = PC.driving;
    const i = rawInput();
    // Easy Kemy-style camera-relative driving: push joystick / WASD in ANY direction and the vehicle
    // smoothly turns that way and drives straight there. Zero drift on release.
    camera.getWorldDirection(_dCam); _dCam.y = 0;
    if (_dCam.lengthSq() < 1e-6) _dCam.set(0, 0, -1); else _dCam.normalize();
    _dRight.set(-_dCam.z, 0, _dCam.x);
    _dMove.set(0, 0, 0).addScaledVector(_dRight, i.x).addScaledVector(_dCam, -i.y);
    let mag = Math.min(1, Math.hypot(i.x, i.y));
    if (window.__drive) { _dMove.set(window.__drive.x, 0, window.__drive.z); mag = 1; }
    let movedDist = 0, steerAng = 0;
    if (mag > 0.10 && _dMove.lengthSq() > 1e-6) {
      _dMove.normalize();
      const wantYaw = Math.atan2(_dMove.x, _dMove.z);
      let dYaw = wantYaw - V.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      steerAng = dYaw * 0.65;
      const newYaw = V.yaw + dYaw * Math.min(1, dt * 9.0);
      const sp = 9.2 * mag;
      const dx = _dMove.x * sp * dt, dz = _dMove.z * sp * dt;
      const ox = V.x, oz = V.z;
      // Smooth wall sliding: try full move, then X-only / Z-only independently so we never snag on walls
      if (!vehBlocked(V, V.x + dx, V.z + dz, newYaw)) { V.x += dx; V.z += dz; V.yaw = newYaw; }
      else {
        let slid = false;
        if (Math.abs(dx) > 1e-4 && !vehBlocked(V, V.x + dx, V.z, newYaw)) { V.x += dx; V.yaw = newYaw; slid = true; }
        if (Math.abs(dz) > 1e-4 && !vehBlocked(V, V.x, V.z + dz, newYaw)) { V.z += dz; V.yaw = newYaw; slid = true; }
        if (!slid && !vehBlocked(V, V.x + dx * 0.4, V.z + dz * 0.4, V.yaw)) { V.x += dx * 0.4; V.z += dz * 0.4; slid = true; }
        if (!slid) {
          if (!vehBlocked(V, V.x, V.z, newYaw)) V.yaw = newYaw;
          if (!PC.bumpT) { PC.bumpT = 0.6; heart(V.x + _dMove.x * 1.8, 1.6, V.z + _dMove.z * 1.8, '🌼'); }
        }
      }
      const mdx = V.x - ox, mdz = V.z - oz;
      const fwd = mdx * Math.sin(V.yaw) + mdz * Math.cos(V.yaw);
      movedDist = Math.abs(fwd) > 1e-4 ? fwd : Math.hypot(mdx, mdz);
      PC.thr = mag;
    } else PC.thr = 0;
    if (PC.bumpT) PC.bumpT -= dt, PC.bumpT <= 0 && (PC.bumpT = 0);
    syncVehObj(V);
    // Spin wheels proportionally to forward/reverse driving distance + subtle front steering
    if (G.spinVehicleWheels) G.spinVehicleWheels(V.obj, movedDist, steerAng, dt);
    else {
      const wl = V.obj.userData && V.obj.userData.wheels;
      if (wl && Math.abs(movedDist) > 1e-4) {
        const spin = movedDist / ((V.obj.userData && V.obj.userData.wheelR) || 0.36);
        for (const w of wl) if (w && w.rotation) w.rotation.x += spin;
      }
    }
    cat.pos.set(V.x, 0, V.z); cat.yaw = V.yaw; cat.vy = 0; cat.grounded = true; cat.speed = 0;
    cat.root.position.copy(cat.pos); cat.root.rotation.y = cat.yaw;
    updateCargoVisuals();
  }

  // ---- net scoop
  function swingNet() {
    if (!PC.on || PC.driving || PC.sitting || PC.caughtBy) return false;
    if (PC.swingCd > 0) return false;
    PC.swingT = 0.38; PC.swingCd = 0.55;
    try { sfx.swoosh(); } catch (e) { tone(700, 0.1, 'sine', 0.05); }
    if (PC.carry) { say('🧺 You are already carrying ' + carryName() + '! Take them to the truck or van.'); return true; }
    // find the nearest pet all around the catcher (kid-friendly 3.6 m radius, no facing requirement,
    // works outdoors AND indoors; includes sisters, roaming pets, Miso and Rex)
    const fx = Math.sin(cat.yaw), fz = Math.cos(cat.yaw);
    let best = null, bd = NET_RANGE, kind = null;
    const prey = G.playableCatcherPrey ? G.playableCatcherPrey() : G.allPreyAnimals();
    for (const a of prey) {
      if (!pcCatchable(a)) continue;
      const d = Math.hypot(a.x - cat.pos.x, a.z - cat.pos.z); if (d > NET_RANGE) continue;
      if (d < bd) { bd = d; best = a; kind = 'npc'; }
    }
    if (mpOn()) for (const r of G.MP.remotes.values()) {
      if (!r.root || !r.root.visible) continue;
      if (r.pc && r.pc.role) continue;           // can't scoop another catcher
      if (r.pc && (r.pc.held || r.pc.caged)) continue;
      if (r.cageIdx >= 0) continue;
      const d = Math.hypot(r.pos.x - cat.pos.x, r.pos.z - cat.pos.z); if (d > NET_RANGE) continue;
      if (d < bd) { bd = d; best = r; kind = 'mp'; }
    }
    heart(cat.pos.x + fx * 1.2, 1.2, cat.pos.z + fz * 1.2, '🫧');
    if (!best) { heart(cat.pos.x + fx * 1.4, 1.0, cat.pos.z + fz * 1.4, '💨'); return true; }
    if (kind === 'npc') {
      best.state = 'pcHeld'; best.by = null; best.pcBy = 'me'; if (best.sister && best.n) best.n.acHeld = true;
      if (best.special) { best.special.hopT = 0; best.special.wait = 1; }
      G.animalVisible(best, true);
      PC.carry = { kind: 'npc', a: best }; refreshVisual();
      heart(best.x, 1.2, best.z, '💖'); heart(best.x + 0.3, 1.5, best.z, '✨'); heart(best.x - 0.3, 1.4, best.z, '🐾');
      say('🥅 Scooped up ' + best.name + '! Take them to the truck or van 🚐');
      note('scoop npc ' + best.key);
    } else {
      PC.carry = { kind: 'mp', pid: best.pid, name: best.name, r: best }; refreshVisual();
      sendEv('pc_catch', { target: best.pid, byName: G.myName() }); sendStateNow();
      heart(best.pos.x, 1.2, best.pos.z, '💖');
      say('🥅 Scooped up ' + best.name + '! Load them into the truck or van 🚐');
      note('scoop mp ' + best.pid);
    }
    try { sfx.pop(); } catch (e) {}
    return true;
  }
  function carryName() { return PC.carry ? (PC.carry.kind === 'npc' ? PC.carry.a.name : PC.carry.name) : ''; }
  function releaseCarry(reason) {
    const c = PC.carry; if (!c) return;
    PC.carry = null; refreshVisual();
    if (c.kind === 'npc') freeNpc(c.a, cat.pos.x + Math.sin(cat.yaw) * 1.2, cat.pos.z + Math.cos(cat.yaw) * 1.2);
    else sendEv('pc_release', { target: c.pid, reason: reason || 'release' });
  }
  function freeNpc(a, x, z) {
    const s = findFreeNear(x, z, 0.35, 4) || [x, z];
    a.state = 'roam'; a.by = null; a.pcBy = null; a.cage = null; a.wait = 1.2; if (a.sister && a.n) a.n.acHeld = false;
    G.setAnimalPos(a, s[0], s[1]); G.animalVisible(a, true);
    heart(s[0], 1.0, s[1], '💖');
  }

  function doLoad(targetV) {
    if (!PC.on || PC.driving) return false;
    const V = targetV || nearestVeh(4.5); if (!V) return false;
    if (!PC.carry) return false;
    const c = PC.carry; PC.carry = null; refreshVisual();
    const item = c.kind === 'npc' ? { kind: 'npc', a: c.a, name: c.a.name } : { kind: 'mp', pid: c.pid, name: c.name };
    item.veh = V.id; V.cargo.push(item);
    if (c.kind === 'npc') { c.a.state = 'pcCargo'; c.a.pcVeh = V.id; G.animalVisible(c.a, false); }
    else {
      const rr = (G.MP && G.MP.remotes) ? G.MP.remotes.get(c.pid) : null;
      if (rr) { rr.pcHiddenInVeh = true; if (rr.root) rr.root.visible = false; if (rr.labelEl) rr.labelEl.style.display = 'none'; }
      sendEv('pc_load', { target: c.pid, v: V.id, owner: 'me' }); sendStateNow();
    }
    heart(V.x, 2.2, V.z, '🧺'); heart(V.x, 2.6, V.z, '💖');
    say('🧺 ' + item.name + ' is cozy in the ' + V.label + '! Drive to the Animal Control Center 🏠');
    note('load ' + item.name + ' -> ' + V.id);
    return true;
  }
  function hqNear(V) {
    const H = G.HIDE; const dz = H.z + H.d / 2; // front wall z = -89
    const nearVeh = Math.hypot(V.x - H.x, V.z - (dz + 5)) < 17;
    return nearVeh;
  }
  function insideHQ() { const H = G.HIDE; return Math.abs(cat.pos.x - H.x) < H.w / 2 && cat.pos.z < H.z + H.d / 2 && cat.pos.z > H.z - H.d / 2; }
  function putInCage(item) {
    const cage = G.freeCage();
    if (!cage) { say('😿 All kennels are full! Rescue some friends first.'); return false; }
    if (item.kind === 'npc') {
      const a = item.a; cage.occupant = a.key; a.cage = cage; a.state = 'caged'; a.by = null; a.pcBy = null; a.pcVeh = null;
      G.setAnimalPos(a, cage.x, cage.z, 0.09); G.animalVisible(a, true);
    } else {
      cage.occupant = 'pc:' + item.pid;
      cage.door.rotation.y = 0; cage.open = 0; cage.opening = false;
      const rr = (G.MP && G.MP.remotes) ? G.MP.remotes.get(item.pid) : null;
      if (rr) {
        rr.pcHiddenInVeh = false;
        rr.cageIdx = cage.i;
        rr.tx = cage.x; rr.ty = 0.06; rr.tz = cage.z;
        rr.pos.set(cage.x, 0.06, cage.z); rr.yaw = 0;
        if (rr.root) { rr.root.visible = true; rr.root.position.copy(rr.pos); rr.root.rotation.y = 0; }
      }
      sendEv('pc_cage', { target: item.pid, cageIdx: cage.i }); sendStateNow();
    }
    PC.delivered++; PC.coinsEarned += 10;
    try { G.worldCoin(10, cage.x, 0.8, cage.z); } catch (e) { save.coins = (save.coins || 0) + 10; }
    heart(cage.x, 1.4, cage.z, '🏠'); heart(cage.x + 0.4, 1.6, cage.z, '⭐');
    say('🏠 ' + item.name + ' is safe and cozy in kennel #' + (cage.i + 1) + '! +10 🪙');
    note('cage ' + item.name + ' #' + cage.i);
    return true;
  }
  function doUnload() {
    // Carrying a caged pet inside HQ -> put straight into an open Animal Control kennel
    if (PC.carry && insideHQ()) {
      const c = PC.carry; const item = c.kind === 'npc' ? { kind: 'npc', a: c.a, name: c.a.name } : { kind: 'mp', pid: c.pid, name: c.name };
      if (putInCage(item)) { PC.carry = null; refreshVisual(); }
      return true;
    }
    // Taking a pet out of the van/truck -> back into the Catcher's hands STILL INSIDE the visible pet carrier cage!
    const V = nearestVeh(6.5); if (!V || !V.cargo.length) return false;
    if (PC.carry) { say('🧺 Put ' + carryName() + ' in a kennel or vehicle first!'); return false; }
    const item = V.cargo.shift();
    if (item.kind === 'npc' && item.a) {
      const a = item.a;
      a.state = 'pcHeld'; a.pcBy = 'me'; a.pcVeh = null;
      if (a.sister && a.n) a.n.acHeld = true;
      G.animalVisible(a, true);
      PC.carry = { kind: 'npc', a };
    } else {
      const r = G.MP && G.MP.remotes ? G.MP.remotes.get(item.pid) : null;
      if (r) { r.pcHiddenInVeh = false; if (r.root) r.root.visible = true; }
      PC.carry = { kind: 'mp', pid: item.pid, name: item.name, r };
      sendEv('pc_catch', { target: item.pid, byName: G.myName() }); sendStateNow();
    }
    refreshVisual();
    heart(cat.pos.x, 1.5, cat.pos.z, '🧺');
    say('🧺 Carrying ' + item.name + ' in the pet carrier! Bring them inside Animal Control HQ to put in a kennel 🏠');
    note('takeOut ' + item.name + ' <- ' + V.id);
    return true;
  }

  // ---- sitting & props
  function worldSeats() {
    const out = PC.seats.slice();
    const add = (s) => { if (!s || !Number.isFinite(s.x) || !Number.isFinite(s.z)) return; if (/box|planter|rock|ledge|tree_|cubby/.test(s.id || '')) return; out.push({ x: s.x, z: s.z, ry: 0, kind: /bed/.test(s.id || '') ? 'bed' : /sofa|couch/.test(s.id || '') ? 'couch' : /bench/.test(s.id || '') ? 'bench' : 'cozy spot', h: s.h || 0, world: true }); };
    try { for (const s of (W.napSpots || [])) add(s); } catch (e) {}
    try { for (const s of (G.napSpots || [])) add(s); } catch (e) {}
    return out;
  }
  function sitDown(s) {
    if (!s || PC.sitting || PC.driving) return;
    PC.sitting = s; cat.ride = { pc: true };
    try { if (G.napOn && G.napOn()) G.stopNap && G.stopNap(); } catch (e) {}
    cat.pos.set(s.x, s.world && s.h > 0.2 ? Math.max(0, s.h - 0.45) : 0, s.z); cat.yaw = s.ry; cat.vy = 0;
    heart(s.x, 1.6, s.z, '🪑'); say('🪑 Sitting on the cozy ' + s.kind + '. Move or tap Stand to get up.');
    note('sit ' + s.kind);
  }
  function standUp() {
    const s = PC.sitting; if (!s) return;
    PC.sitting = null; cat.ride = null;
    const x = s.x + Math.sin(s.ry) * 0.95, z = s.z + Math.cos(s.ry) * 0.95;
    const f = (!blockedPt(x, z, 0.35)) ? [x, z] : findFreeNear(s.x, s.z, 0.35, 3);
    if (f) cat.pos.set(f[0], 0, f[1]); else cat.pos.y = 0;
    note('stand');
  }
  function useProp(p) {
    const H = G.HIDE;
    heart(p.x, 1.8, p.z, p.ico);
    if (p.id === 'dispatch' || p.id === 'radio' || p.id === 'computer') {
      const list = G.allPreyAnimals().filter(a => G.animalCatchable(a)).map(a => ({ a, d: Math.hypot(a.x - cat.pos.x, a.z - cat.pos.z) })).sort((u, v) => u.d - v.d).slice(0, 3);
      const txt = list.length ? list.map(o => o.a.name + ' (' + Math.round(o.d) + ' m)').join(', ') : 'No stray cats right now!';
      say(p.ico + ' Dispatch: stray cats nearby → ' + txt);
    } else if (p.id === 'treats') { say('🍪 Yummy catcher treats! +1 🪙'); try { G.worldCoin(1, p.x, 1.2, p.z); } catch (e) {} }
    else if (p.id === 'cooler') { say('💧 Glug glug! Fresh water. Ahh!'); tone(520, 0.12, 'sine', 0.05); }
    else if (p.id === 'carrier') {
      if (PC.carry) { doUnload(); return; }
      const caged = H.cages.filter(k => G.cageHasAnimal(k));
      say(caged.length ? '🧺 Cozy carriers! ' + caged.length + ' friend' + (caged.length > 1 ? 's' : '') + ' resting in the kennels. Pet them gently 💖' : '🧺 Cozy empty carriers, ready for rescued pets!');
      for (const k of caged.slice(0, 2)) heart(k.x, 1.2, k.z, '💖');
    }
    note('use ' + p.id);
  }

  // ---- break out of a kennel: swing the door, step out in front of it, restore the pet fully ----
  function openKennelDoor(k) {
    if (!k) return;
    try { k.opening = true; setTimeout(() => { try { k.opening = false; } catch (e) {} }, 1400); } catch (e) {}
  }
  function stepOutOfKennel(k) {
    if (!k) return;
    const cands = [[k.x, k.z + 1.3], [k.x + 1.3, k.z], [k.x - 1.3, k.z], [k.x, k.z - 1.3]];
    let sp = null;
    for (const [x, z] of cands) if (freeSpot(x, z, 0.32)) { sp = [x, z]; break; }
    if (!sp) sp = findFreeNear(k.x, k.z + 1.3, 0.35, 6) || [k.x, k.z + 1.3];
    cat.pos.set(sp[0], 0, sp[1]); cat.yaw = 0; cat.vy = 0; cat.grounded = true; cat.speed = 0;
    if (cat.root) { cat.root.position.copy(cat.pos); cat.root.rotation.y = cat.yaw; }
  }
  function restoreMyPetVisible() {
    // never leave the local pet hidden / shrunk after wiggling out of a carrier, vehicle or kennel
    try {
      if (cat.root) { cat.root.visible = true; }
      if (!PC.on) {
        if (cat.model) cat.model.visible = true;
        try { const acc = G.accessories; if (acc) for (const k of Object.keys(acc)) if (acc[k]) acc[k].visible = true; } catch (e) {}
        try { if (G.collarGroup) G.collarGroup.visible = true; } catch (e) {}
      }
    } catch (e) {}
  }

  // ---- enter kennel cage cleanly (never stays at house coords or stale wiggle)
  function enterKennelFromCatcher(k, byPid) {
    if (!k) return;
    if (G.clearClampSides) G.clearClampSides();
    PC.caughtBy = null; PC.inVeh = null;
    PC.selfFreed = null; PC.selfFreedKennel = null; PC.selfFreedHold = false; PC.freedKennel = null;
    k.pcMine = true; k.door.rotation.y = 0; k.open = 0; k.opening = false;
    PC.cagedByCatcher = { cage: k, by: byPid };
    cat.ride = { pc: true };
    const C = G.CATCH;
    C.inCage = k; C.cageT = 0; C.wig = 0;
    cat.caught = true; PC.wig = 0; PC.capSeen = true; PC.capMissT = 0;
    cat.pos.set(k.x, 0.09, k.z); cat.yaw = 0; cat.vy = 0; cat.grounded = true; cat.speed = 0;
    if (cat.root) { cat.root.visible = true; cat.root.position.copy(cat.pos); cat.root.rotation.y = 0; }
    restoreMyPetVisible();
    refreshVisual();
    try { if (G.updateCamera) G.updateCamera(0, true); } catch (e) {}
    sendStateNow();
    if (G.openMathLock) G.openMathLock(k);
    say('🔒 Solve 2 easy math questions to unlock your cage! Or wait for a friend 🔓');
  }
  function breakOutOfKennel(k) {
    const cage = k || (PC.cagedByCatcher && PC.cagedByCatcher.cage);
    const by = (PC.cagedByCatcher && PC.cagedByCatcher.by) || PC.caughtBy || null;
    if (G.clearClampSides) G.clearClampSides();
    if (G.closeMathLock) G.closeMathLock();
    PC.wig = 0;
    PC.selfFreed = by; PC.capSeen = false;
    PC.selfFreedKennel = cage ? cage.i : null; PC.selfFreedHold = false;
    PC.freedKennel = cage ? cage.i : null;
    PC.cagedByCatcher = null; PC.caughtBy = null; PC.inVeh = null; cat.ride = null;
    if (cage) {
      CATCH_clearCage(cage);
      if (cage.occupant && String(cage.occupant).startsWith('pc:')) cage.occupant = null;
      cage.pcMine = false;
      openKennelDoor(cage);
      stepOutOfKennel(cage);
    }
    try { const C = G.CATCH; if (C && !C.held && C.inCage && C.inCage.pcMine) C.inCage = null; if (C && !C.inCage && !C.held) cat.caught = false; } catch (e) {}
    refreshVisual();
    restoreMyPetVisible();
    try { btnWig.querySelector('.pcLbl').textContent = 'Wiggle!'; } catch (e) {}
    sendEv('pc_wiggle', { by, kennel: cage ? cage.i : undefined, name: G.myName() }); sendStateNow();
    try { heart(cat.pos.x, 1.2, cat.pos.z, '💖'); if (G.sfx && G.sfx.fanfare) G.sfx.fanfare(); } catch (e) {}
    say('🎉 You unlocked the cage and got out!');
  }

  // ---- caught player (multiplayer: I got scooped by a catcher player)
  function wiggle() {
    if (!PC.caughtBy || PC.cagedByCatcher) return;
    PC.wig += 1 / 6;
    heart(cat.pos.x, 1.0, cat.pos.z, '🐾'); tone(540 + PC.wig * 300, 0.07, 'triangle', 0.07);
    try { btnWig.querySelector('.pcLbl').textContent = 'Wiggle! ' + Math.min(100, Math.round(PC.wig * 100)) + '%'; } catch (e) {}
    if (PC.wig >= 1) {
      PC.wig = 0;
      const by = PC.caughtBy || (PC.cagedByCatcher && PC.cagedByCatcher.by);
      PC.selfFreed = by || null; PC.capSeen = false;
      PC.selfFreedKennel = PC.cagedByCatcher ? PC.cagedByCatcher.cage.i : null; PC.selfFreedHold = false;
      const wasInVeh = !!PC.inVeh;
      let freedKennel = null;
      if (PC.cagedByCatcher) {
        const k = PC.cagedByCatcher.cage; freedKennel = k; PC.cagedByCatcher = null;
        CATCH_clearCage(k);
        if (k && k.occupant && String(k.occupant).startsWith('pc:')) k.occupant = null;
        if (k) k.pcMine = false;
      }
      PC.caughtBy = null; PC.inVeh = null; cat.ride = null;
      try { const C = G.CATCH; if (C && !C.held && C.inCage && C.inCage.pcMine) { C.inCage = null; } if (C && !C.inCage && !C.held) cat.caught = false; } catch (e) {}
      if (freedKennel) {
        openKennelDoor(freedKennel);
        stepOutOfKennel(freedKennel);
      } else if (wasInVeh) {
        const sp = findFreeNear(cat.pos.x + 2.2, cat.pos.z + 1.4, 0.4, 6);
        if (sp) cat.pos.set(sp[0], 0, sp[1]); else cat.pos.y = 0;
        if (cat.root) cat.root.position.copy(cat.pos);
      } else if (cat.pos.y > 0.3) {
        cat.pos.y = 0; if (cat.root) cat.root.position.copy(cat.pos);
      }
      refreshVisual();
      restoreMyPetVisible();
      try { btnWig.querySelector('.pcLbl').textContent = 'Wiggle!'; } catch (e) {}
      sendEv('pc_wiggle', { by, kennel: freedKennel ? freedKennel.i : undefined, name: G.myName() }); sendStateNow();
      say(freedKennel ? '🎉 You wiggled the kennel open and got out!' : '🎉 You wiggled free!');
    } else say('🐾 Wiggle! ' + Math.round(PC.wig * 100) + '%');
  }
  function CATCH_clearCage(k) { try { const C = G.CATCH; if (C.inCage && (C.inCage.pcMine || (k && C.inCage === k))) { C.inCage.occupant = null; C.inCage.pcMine = false; C.inCage = null; cat.caught = false; } } catch (e) {} }

  // ------------------------------------------------------------------ context (which buttons to show)
  function computeCtx() {
    ctxAct = null;
    if (!PC.on || !G.started() || !G.playing()) return;
    if (PC.driving) { ctxAct = { driving: true }; return; }
    if (PC.sitting) { ctxAct = { seated: true }; return; }
    const act = {};
    const V = nearestVeh(7.5);
    // Enter Van / Enter Truck ALWAYS stays visible within 7.5 m (whether empty, carrying, or loaded!)
    if (V && !insideHQ()) act.veh = V;
    if (PC.carry && insideHQ()) { act.unload = true; act.unloadIco = '🏠'; act.unloadLbl = 'Put in Kennel'; }
    else if (PC.carry && V && distToVeh(V, cat.pos.x, cat.pos.z) < 4.5) { act.load = true; }
    else if (!PC.carry && V && V.cargo.length && distToVeh(V, cat.pos.x, cat.pos.z) < 5.5) { act.unload = true; act.unloadIco = '🧺'; act.unloadLbl = 'Take Out'; }
    let bs = null, bd = 1.7;
    for (const s of worldSeats()) { const d = Math.hypot(cat.pos.x - s.x, cat.pos.z - s.z); if (d < bd) { bd = d; bs = s; } }
    let bp = null; bd = 2.0;
    if (insideHQ()) for (const p of PC.props) { const d = Math.hypot(cat.pos.x - p.x, cat.pos.z - p.z); if (d < bd) { bd = d; bp = p; } }
    if (bs) act.sit = bs;
    if (bp) act.use = bp;
    if (Object.keys(act).length) ctxAct = act;
  }
  function show(b, on) { b.classList.toggle('hidden', !on); }
  function updateHud() {
    const active = PC.on && G.started() && G.playing();
    const caught = !!(PC.caughtBy && !PC.cagedByCatcher);
    btnWig.classList.toggle('hidden', !caught);
    if (!active) { bar.classList.add('hidden'); banner.classList.add('hidden'); return; }
    bar.classList.remove('hidden');
    const c = ctxAct || {};
    show(btnNet, !PC.driving && !PC.sitting);
    show(btnHorn, !!PC.driving);
    show(btnOut, !!PC.driving);
    if (PC.driving) { btnOut.querySelector('.pcLbl').textContent = 'Exit ' + PC.driving.label; }
    show(btnVeh, !!c.veh);
    if (c.veh) { btnVeh.querySelector('.pcIco').textContent = '🚐'; btnVeh.querySelector('.pcLbl').textContent = 'Enter ' + c.veh.label; }
    show(btnLoad, !!c.load);
    show(btnUnload, !!c.unload);
    if (c.unload) { btnUnload.querySelector('.pcIco').textContent = c.unloadIco || '🏠'; btnUnload.querySelector('.pcLbl').textContent = c.unloadLbl || 'Put in Kennel'; }
    show(btnSit, !!(c.sit || c.seated)); btnSit.querySelector('.pcLbl').textContent = c.seated ? 'Stand' : 'Sit';
    show(btnUse, !!c.use); if (c.use) { btnUse.querySelector('.pcIco').textContent = c.use.ico; btnUse.querySelector('.pcLbl').textContent = c.use.name; }
    // banner: cargo status
    let txt = '';
    if (PC.carry) txt = '🧺 Carrying ' + carryName();
    const loaded = Object.values(PC.vehicles).reduce((n, V) => n + V.cargo.length, 0);
    if (loaded) txt += (txt ? ' · ' : '') + '🚐 ' + loaded + ' in vehicle' + (loaded > 1 ? 's' : '') + ' → take to Animal Control';
    banner.textContent = txt; banner.classList.toggle('hidden', !txt);
  }

  // ------------------------------------------------------------------ per-frame
  function pushOutOfVehicles() {
    if (PC.driving) return;
    for (const V of Object.values(PC.vehicles)) {
      if (V.kind === 'van' && V.obj === G.HIDE.van && !(V.solid && V.solid.h < 0) && Math.hypot(V.x - V.home[0], V.z - V.home[1]) < 0.05) continue; // static solid handles it
      if (pointInVeh(V, cat.pos.x, cat.pos.z, 0.3)) {
        // push to nearest side
        const dx = cat.pos.x - V.x, dz = cat.pos.z - V.z, sy = Math.sin(V.yaw), cy = Math.cos(V.yaw);
        let lx = dx * cy - dz * sy, lz = dx * sy + dz * cy;
        const px = V.hw + 0.34 - Math.abs(lx), pz = V.hl + 0.34 - Math.abs(lz);
        if (px < pz) lx = Math.sign(lx || 1) * (V.hw + 0.34); else lz = Math.sign(lz || 1) * (V.hl + 0.34);
        const nx = V.x + lx * cy + lz * sy, nz = V.z - lx * sy + lz * cy;
        if (!blockedPt(nx, nz, 0.3)) { cat.pos.x = nx; cat.pos.z = nz; }
      }
    }
  }
  function updateCargoVisuals() {
    for (const V of Object.values(PC.vehicles)) {
      // small bubble showing how many pets ride in the back
      if (V.cargo.length && !V.bubble) { V.bubble = G.labelSprite ? G.labelSprite('🧺', 128, 128, 'rgba(255,255,255,0.85)') : null; if (V.bubble) { V.bubble.scale.set(0.7, 0.7, 1); scene.add(V.bubble); } }
      if (V.bubble) { V.bubble.visible = V.cargo.length > 0; V.bubble.position.set(V.x, 2.9, V.z); }
    }
  }
  function updateCarry() {
    const c = PC.carry; if (!c) return;
    const fx = Math.sin(cat.yaw), fz = Math.cos(cat.yaw);
    const x = cat.pos.x + fx * 0.46, z = cat.pos.z + fz * 0.46;
    if (c.kind === 'npc') {
      const a = c.a;
      if (a.state !== 'pcHeld') { PC.carry = null; return; }
      G.setAnimalPos(a, x, z, 0.96);
    }
  }
  function lerpAngle(a, b, t) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  }
  function pushVehTarget(st, x, z, yaw, now) {
    if (st.init && st.rxAt) {
      const gap = (now - st.rxAt) / 1000;
      if (gap > 0.025 && gap < 0.6) {
        let vx = (x - st.tx) / gap, vz = (z - st.tz) / gap;
        const sp = Math.hypot(vx, vz);
        if (sp > 11) { vx *= 11 / sp; vz *= 11 / sp; }
        st.vx = vx; st.vz = vz;
      } else { st.vx = 0; st.vz = 0; }
    } else {
      st.x = x; st.z = z; st.yaw = yaw; st.vx = 0; st.vz = 0; st.init = true;
    }
    st.tx = x; st.tz = z; st.tyaw = yaw; st.rxAt = now;
  }
  function stepSmoothVeh(st, obj, dt, now) {
    if (!st.init || !obj) return 0;
    const age = Math.min(0.14, Math.max(0, (now - (st.rxAt || now)) / 1000));
    const gx = st.tx + (st.vx || 0) * age, gz = st.tz + (st.vz || 0) * age;
    const dist = Math.hypot(gx - st.x, gz - st.z);
    const ox = st.x, oz = st.z;
    if (dist > 8) { st.x = gx; st.z = gz; st.yaw = st.tyaw; }
    else {
      const alpha = 1 - Math.exp(-14 * Math.min(0.1, dt));
      st.x += (gx - st.x) * alpha;
      st.z += (gz - st.z) * alpha;
      st.yaw = lerpAngle(st.yaw, st.tyaw, alpha);
    }
    obj.position.x = st.x; obj.position.z = st.z; obj.rotation.y = st.yaw;
    const mdx = st.x - ox, mdz = st.z - oz;
    const moved = Math.hypot(mdx, mdz);
    const fwd = mdx * Math.sin(st.yaw) + mdz * Math.cos(st.yaw);
    const spinDist = Math.abs(fwd) > 1e-4 ? fwd : moved;
    let rda = st.tyaw - st.yaw; while (rda > Math.PI) rda -= Math.PI * 2; while (rda < -Math.PI) rda += Math.PI * 2;
    if (G.spinVehicleWheels) G.spinVehicleWheels(obj, spinDist, moved > 1e-4 ? rda * 0.8 : 0, dt);
    else {
      const wl = obj.userData && obj.userData.wheels;
      if (wl && Math.abs(spinDist) > 1e-4) {
        const spin = spinDist / ((obj.userData && obj.userData.wheelR) || 0.36);
        for (const w of wl) if (w && w.rotation) w.rotation.x += spin;
      }
    }
    return moved;
  }
  let _lastVehStepAt = -1;
  function stepRemoteVehicles(dt) {
    const now = performance.now();
    if (_lastVehStepAt === now) return;
    _lastVehStepAt = now;
    // Smooth remote Catcher Trucks
    for (const [pid, R] of PC.remote) {
      if (R.truck && R.truck.visible && R.truckState && R.truckState.init) {
        stepSmoothVeh(R.truckState, R.truck, dt, now);
      }
    }
    // Smooth shared Animal Control Van when driven or positioned by a remote Catcher
    const rv = PC.remoteVan;
    const localDrivingVan = !!(PC.driving && PC.driving.kind === 'van');
    if (rv && rv.init && !localDrivingVan) {
      if (rv.by && G.MP && !G.MP.remotes.has(rv.by)) { rv.by = null; rv.active = false; }
      if (G.HIDE && G.HIDE.van) {
        stepSmoothVeh(rv, G.HIDE.van, dt, now);
        if (PC.vehicles.van) {
          PC.vehicles.van.x = rv.x; PC.vehicles.van.z = rv.z; PC.vehicles.van.yaw = rv.yaw;
          PC.vehicles.van.remoteDriven = !!rv.active;
          if (rv.active) setVanSolid(PC.vehicles.van, false);
        }
      }
    } else if (PC.vehicles.van && localDrivingVan) {
      PC.vehicles.van.remoteDriven = false;
    }
  }
  function getInVehObj() {
    if (!PC.inVeh) return null;
    if (PC.inVeh.v === 'van') return (G.HIDE && G.HIDE.van) ? G.HIDE.van : null;
    const R = PC.remote.get(PC.inVeh.by);
    return (R && R.truck) ? R.truck : null;
  }
  function updateCaught(dt) {
    // I am a scooped player: stay smoothly locked to the interpolated vehicle or catcher, no auto movement
    if (PC.caughtBy) {
      const r = G.MP && G.MP.remotes.get(PC.caughtBy);
      if (!r) { PC.caughtBy = null; PC.inVeh = null; cat.ride = null; refreshVisual(); return; }
      if (PC.inVeh) {
        const vehObj = getInVehObj();
        const x = vehObj ? vehObj.position.x : r.pos.x;
        const z = vehObj ? vehObj.position.z : r.pos.z;
        const yaw = vehObj ? vehObj.rotation.y : r.yaw;
        cat.pos.set(x, 1.0, z); cat.yaw = yaw; cat.vy = 0;
        cat.root.position.copy(cat.pos); cat.root.rotation.y = yaw;
        if (cat.model && cat.model.visible) refreshVisual();
      } else {
        const x = r.pos.x + Math.sin(r.yaw) * 0.46, z = r.pos.z + Math.cos(r.yaw) * 0.46, y = 0.96;
        cat.pos.set(x, y, z); cat.yaw = r.yaw; cat.vy = 0;
        cat.root.position.copy(cat.pos); cat.root.rotation.y = r.yaw;
      }
    } else if (PC.cagedByCatcher) {
      const k = PC.cagedByCatcher.cage; if (k) { cat.pos.set(k.x, 0.06, k.z); cat.root.position.copy(cat.pos); }
    }
  }

  PC.update = function (dt) {
    if (typeof window.__playRole === 'function' && window.__playRole() !== 'catcher') PC.want = false;
    if (G.started() && PC.want !== PC.on) applyRole();
    if (!PC.on && PC.person && PC.person.root.visible) PC.person.root.visible = false;
    stepRemoteVehicles(dt);
    if (PC.on) {
      ensureVehicles(); if (!PC.hq) buildHQ();
      attachNetToHand();
      if (PC.person && PC.person.mixer) PC.person.mixer.update(dt);
      if (PC.person) {
        const moving = (cat.actSpeed || 0) > 0.25 && !PC.sitting;
        G.personAnim(PC.person, PC.sitting ? 'idle' : PC.carry ? (moving ? 'carry' : 'idle') : moving ? ((cat.actSpeed || 0) > 3 ? 'run' : 'walk') : 'idle');
        PC.person.root.position.y = PC.sitting ? -0.42 : 0;
      }
      const netBaseX = PC.netAttached ? (Math.PI / 2 + 0.2) : 0.35;
      if (PC.swingT > 0) { PC.swingT -= dt; if (PC.net) PC.net.rotation.x = netBaseX + Math.sin((1 - Math.max(0, PC.swingT) / 0.38) * Math.PI) * 1.1; }
      else if (PC.net) PC.net.rotation.x += (netBaseX - PC.net.rotation.x) * Math.min(1, dt * 8);
      PC.swingCd = Math.max(0, PC.swingCd - dt);
      if (PC.sitting && inputMag() > 0.25) standUp();
      pushOutOfVehicles();
      updateCarry(); updateCargoVisuals();
      refreshVisual();
    } else if (PC.inVeh) {
      refreshVisual();
    }
    if (PC.caughtBy || PC.cagedByCatcher) updateCaught(dt);
    computeCtx(); updateHud();
    updateRemotes(dt);
  };

  // ------------------------------------------------------------------ multiplayer
  PC.extraState = function () {
    if (!mpOn()) return {};
    const o = {};
    if (PC.on) {
      o.pcr = 1;
      o.pcd = PC.driving ? PC.driving.id : 0;
      const t = PC.vehicles.truck; if (t) { o.ptx = +t.x.toFixed(2); o.ptz = +t.z.toFixed(2); o.pty = +t.yaw.toFixed(2); }
      const v = PC.vehicles.van; if (v && (Math.hypot(v.x - v.home[0], v.z - v.home[1]) > 0.05 || v.driver)) { o.pvx = +v.x.toFixed(2); o.pvz = +v.z.toFixed(2); o.pvy = +v.yaw.toFixed(2); }
      if (PC.carry) o.pch = PC.carry.kind === 'npc' ? 'n:' + PC.carry.a.key : 'p:' + PC.carry.pid;
      const cargo = [];
      for (const V of Object.values(PC.vehicles)) for (const it of V.cargo) if (it.kind === 'mp') cargo.push({ p: it.pid, v: V.id });
      if (cargo.length) o.pcc = cargo;
      if (PC.sitting) o.pcs = 1;
      // multiplayer pets this catcher put in Animal Control kennels (backup for a missed pc_cage event)
      try { const kn = []; for (const k of (G.HIDE.cages || [])) if (typeof k.occupant === 'string' && k.occupant.startsWith('pc:')) kn.push({ p: k.occupant.slice(3), i: k.i }); if (kn.length) o.pck = kn; } catch (e) {}
    }
    if (PC.caughtBy) o.pcb = PC.caughtBy;
    if (PC.inVeh) o.pcv = PC.inVeh.v;
    return o;
  };
  function remoteTruck(pid) {
    let R = PC.remote.get(pid);
    if (!R) {
      const obj = buildTruckMesh(); scene.add(obj);
      R = { truck: obj, truckState: { x: 0, z: 0, yaw: 0, tx: 0, tz: 0, tyaw: 0, vx: 0, vz: 0, rxAt: 0, init: false }, van: null };
      PC.remote.set(pid, R);
    }
    return R;
  }
  PC.onRemoteState = function (r, p) {
    const now = performance.now();
    const prev = r.pc || {};
    r.pc = {
      role: p.pcr === 1,
      held: p.pch || false,
      caged: false,
      driving: p.pcd || 0,
      cargo: Array.isArray(p.pcc) ? p.pcc : [],
      caughtBy: p.pcb || null,
      inVeh: p.pcv || null,
      kennels: Array.isArray(p.pck) ? p.pck : [],
      vehCargo: prev.vehCargo || false,
    };
    if (p.pcr === 1) {
      const R = remoteTruck(r.pid);
      if (typeof p.ptx === 'number' && typeof p.ptz === 'number') {
        R.truck.visible = true;
        pushVehTarget(R.truckState, p.ptx, p.ptz, p.pty || 0, now);
      }
      if (typeof p.pvx === 'number' && typeof p.pvz === 'number') {
        try { G.makeHideout(); } catch (e) {}
        if (!(PC.driving && PC.driving.kind === 'van')) {
          PC.remoteVan.by = r.pid;
          PC.remoteVan.active = (p.pcd === 'van');
          pushVehTarget(PC.remoteVan, p.pvx, p.pvz, p.pvy || 0, now);
        }
      } else if (PC.remoteVan.by === r.pid) {
        PC.remoteVan.active = (p.pcd === 'van');
      }
      if (!r.catcherModel) {
        const P = G.makePerson('catcher_patrol2', 0); P.keep = true; scene.remove(P.root); r.root.add(P.root); r.catcherModel = P;
      }
    } else if (r.catcherModel) {
      r.catcherModel.root.visible = false;
      const R = PC.remote.get(r.pid); if (R) R.truck.visible = false;
      if (PC.remoteVan.by === r.pid) { PC.remoteVan.by = null; PC.remoteVan.active = false; }
    }
    syncLoadedRemoteVisibility();
  };
  function syncLoadedRemoteVisibility() {
    if (!G.MP || !G.MP.remotes) return;
    const loaded = new Set();
    const carried = new Set();
    if (PC.carry && PC.carry.kind === 'mp') carried.add(PC.carry.pid);
    for (const V of Object.values(PC.vehicles)) for (const it of V.cargo) if (it.kind === 'mp') loaded.add(it.pid);
    for (const r of G.MP.remotes.values()) {
      if (r.pc && Array.isArray(r.pc.cargo)) for (const it of r.pc.cargo) if (it && it.p) loaded.add(it.p);
      if (r.pc && typeof r.pc.held === 'string' && r.pc.held.startsWith('p:')) carried.add(r.pc.held.slice(2));
      if (r.pc && r.pc.inVeh) loaded.add(r.pid);
    }
    for (const r of G.MP.remotes.values()) {
      const hide = loaded.has(r.pid) && !carried.has(r.pid) && !(r.cageIdx >= 0);
      if (hide) {
        r.pcHiddenInVeh = true;
        if (r.root) r.root.visible = false;
        if (r.labelEl) r.labelEl.style.display = 'none';
      } else if (r.pcHiddenInVeh) {
        r.pcHiddenInVeh = false;
        if (r.root) r.root.visible = true;
      }
    }
  }
  // ---- captured pet: follow the catcher's broadcast state too, so a missed / late event never leaves the pet loose ----
  function myKennelFrom(r) {
    const me = G.MP && G.MP.pid; if (!r.pc || !Array.isArray(r.pc.kennels)) return -1;
    for (const k of r.pc.kennels) if (k && k.p === me && Number.isInteger(k.i)) return k.i;
    return -1;
  }
  function remoteHoldsMe(r) { const me = G.MP && G.MP.pid; return !!(r.pc && typeof r.pc.held === 'string' && r.pc.held === 'p:' + me); }
  function remoteCargoMe(r) { const me = G.MP && G.MP.pid; if (!r.pc || !Array.isArray(r.pc.cargo)) return null; for (const it of r.pc.cargo) if (it && it.p === me) return it.v || 'van'; return null; }
  function remoteKnowsMe(r) {
    if (remoteHoldsMe(r)) return true;
    if (remoteCargoMe(r)) return true;
    if (myKennelFrom(r) >= 0) return true;
    if (PC.caughtBy === r.pid && r.pc && typeof r.pc.held === 'string' && r.pc.held.startsWith('n:')) return false;
    return false;
  }
  function freeMe(msg) {
    const k = PC.cagedByCatcher ? PC.cagedByCatcher.cage : null;
    const by = PC.caughtBy || (PC.cagedByCatcher && PC.cagedByCatcher.by) || null;
    if (k) { PC.freedKennel = k.i; if (k.occupant && String(k.occupant).startsWith('pc:')) k.occupant = null; k.pcMine = false; }
    PC.caughtBy = null; PC.inVeh = null; PC.cagedByCatcher = null; PC.wig = 0; PC.capSeen = false; PC.capMissT = 0;
    if (cat.ride && cat.ride.pc) cat.ride = null;
    CATCH_clearCage(k);
    if (G.closeMathLock) G.closeMathLock();
    if (G.clearClampSides) G.clearClampSides();
    if (k) { openKennelDoor(k); stepOutOfKennel(k); sendEv('pc_wiggle', { by, kennel: k.i, name: G.myName() }); }
    refreshVisual(); restoreMyPetVisible(); sendStateNow();
    if (msg) say(msg);
  }
  function syncMyCapture(dt) {
    if (PC.on || !mpOn() || !G.MP.remotes) return;
    // I freed myself (wiggle): ignore that catcher's stale "holding me" broadcast until it stops listing me
    if (PC.selfFreed && !PC.caughtBy && !PC.cagedByCatcher) {
      const fr = G.MP.remotes.get(PC.selfFreed);
      if (fr && (remoteHoldsMe(fr) || remoteCargoMe(fr))) PC.selfFreedHold = true;
      const stillHeld = !!(fr && (remoteHoldsMe(fr) || remoteCargoMe(fr)));
      const stillKennel = !!(fr && PC.selfFreedKennel !== null && PC.selfFreedKennel !== undefined && myKennelFrom(fr) === PC.selfFreedKennel);
      // carrier/vehicle wiggle: done once the catcher stops holding me; kennel wiggle: done once that kennel stops listing me
      if (!fr || ((PC.selfFreedKennel === null || PC.selfFreedKennel === undefined) ? !stillHeld : (!stillKennel && (!PC.selfFreedHold || !stillHeld)))) PC.selfFreed = null;
    }
    const me = G.MP.pid;
    // friend rescue / cage opened elsewhere: the kennel state was cleared -> I am free
    if (PC.cagedByCatcher && (!G.CATCH.inCage || G.CATCH.inCage !== PC.cagedByCatcher.cage)) { PC.freedKennel = PC.cagedByCatcher.cage.i; freeMe('💖 You are free!'); return; }
    let holder = null, holderVeh = null, kennel = null, listedKennel = false;
    for (const r of G.MP.remotes.values()) {
      if (!(r.pc && r.pc.role)) continue;
      const ki = myKennelFrom(r); if (ki >= 0) listedKennel = true;
      const freedHere = PC.selfFreed === r.pid;
      if (!freedHere || (PC.selfFreedKennel !== null && PC.selfFreedKennel !== undefined)) {
        if (!holder && remoteHoldsMe(r)) holder = r;
        if (!holderVeh) { const v = remoteCargoMe(r); if (v) holderVeh = { r, v }; }
      }
      if (!kennel && ki >= 0 && !(freedHere && ki === PC.selfFreedKennel)) kennel = { r, i: ki };
    }
    if (PC.freedKennel !== undefined && PC.freedKennel !== null && !listedKennel) PC.freedKennel = null;
    if (kennel && PC.freedKennel === kennel.i) kennel = null;
    if (kennel && !PC.cagedByCatcher) {
      try { G.makeHideout(); } catch (e) {}
      const k = G.HIDE.cages[kennel.i];
      if (k) enterKennelFromCatcher(k, kennel.r.pid);
      return;
    }
    if (PC.cagedByCatcher) return;
    if (holderVeh) {
      if (PC.caughtBy !== holderVeh.r.pid || !PC.inVeh) {
        PC.caughtBy = holderVeh.r.pid; PC.inVeh = { by: holderVeh.r.pid, v: holderVeh.v }; cat.ride = { pc: true };
        refreshVisual();
      }
      PC.capSeen = true; PC.capMissT = 0; return;
    }
    if (holder) {
      if (PC.caughtBy !== holder.pid || PC.inVeh) {
        if (!PC.caughtBy) PC.wig = 0;
        PC.caughtBy = holder.pid; PC.inVeh = null; cat.ride = { pc: true };
        refreshVisual();
        say('🧺 You are in the catcher\'s pet carrier! Tap 🐾 Wiggle to get free!');
      }
      PC.capSeen = true; PC.capMissT = 0; return;
    }
    if (PC.caughtBy) {
      const by = G.MP.remotes.get(PC.caughtBy);
      if (!by) { freeMe('💖 You are free!'); return; }
      // never saw the catcher's state confirm the hold (e.g. release arrived while state was lost): don't stay stuck forever
      if (!PC.capSeen && PC.capAt && performance.now() - PC.capAt > 3000 && by.pc && !remoteKnowsMe(by)) { freeMe(null); return; }
      if (PC.capSeen && by.pc && by.pc.role !== undefined && !remoteKnowsMe(by)) {
        PC.capMissT = (PC.capMissT || 0) + dt;
        if (PC.capMissT > 0.7) freeMe(null);
      } else PC.capMissT = 0;
    }
  }
  function updateRemotes(dt) {
    if (!G.MP) return;
    syncLoadedRemoteVisibility();
    syncMyCapture(dt);
    for (const r of G.MP.remotes.values()) {
      if (r.catcherModel) {
        const isC = !!(r.pc && r.pc.role) && !r.polRole;
        r.catcherModel.root.visible = isC && !r.pc.driving;
        if (r.model) r.model.visible = !isC;
        if (isC && r.catcherModel.mixer) { r.catcherModel.mixer.update(dt); G.personAnim(r.catcherModel, r.anim === 'walk' || r.anim === 'run' ? 'walk' : 'idle'); }
      }
    }
    for (const [pid, R] of PC.remote) if (!G.MP.remotes.has(pid)) {
      scene.remove(R.truck); PC.remote.delete(pid);
      if (PC.remoteVan.by === pid) { PC.remoteVan.by = null; PC.remoteVan.active = false; }
    }
  }
  PC.onEvent = function (ev, p) {
    if (!p) return;
    const me = G.MP && G.MP.pid;
    if (ev === 'pc_catch' && p.target === me) {
      if (PC.on) return; // catchers can't be scooped
      PC.caughtBy = p.pid; PC.inVeh = null; PC.wig = 0; cat.ride = { pc: true }; PC.capMissT = 0; PC.capAt = performance.now(); PC.selfFreed = null;
      refreshVisual(); sendStateNow();
      say('🥅 ' + (p.byName || 'A catcher') + ' scooped you up! Tap 🐾 Wiggle to get free!');
      note('got caught by ' + p.pid);
    } else if (ev === 'pc_release' && p.target === me) {
      if (PC.caughtBy) { PC.selfFreed = PC.caughtBy; PC.selfFreedKennel = null; PC.selfFreedHold = false; }
      PC.caughtBy = null; PC.inVeh = null; cat.ride = null; PC.capSeen = false;
      refreshVisual(); sendStateNow(); say('💖 You are free!');
    } else if (ev === 'pc_load' && p.target === me) {
      PC.caughtBy = p.pid; PC.inVeh = { by: p.pid, v: p.v || 'van' }; cat.ride = { pc: true };
      refreshVisual(); sendStateNow();
      say('🚐 You are riding in the cozy catcher vehicle! Wiggle to hop out 🐾');
    } else if (ev === 'pc_cage' && p.target === me) {
      if (PC.on) return;
      try { G.makeHideout(); } catch (e) {}
      const k = G.HIDE.cages[p.cageIdx]; if (!k) return;
      enterKennelFromCatcher(k, p.pid);
    } else if (ev === 'pc_wiggle' && PC.carry && PC.carry.kind === 'mp' && PC.carry.pid === p.pid) {
      PC.carry = null; refreshVisual(); syncLoadedRemoteVisibility(); sendStateNow();
      say('🐾 ' + (p.name || 'Your friend') + ' wiggled free!');
    } else if (ev === 'pc_wiggle') {
      let removed = false;
      for (const V of Object.values(PC.vehicles)) { const i = V.cargo.findIndex(c => c.kind === 'mp' && c.pid === p.pid); if (i >= 0) { V.cargo.splice(i, 1); removed = true; say('🐾 ' + (p.name || 'Your friend') + ' wiggled out of the ' + V.label + '!'); } }
      for (const k of G.HIDE.cages) if (k.occupant === 'pc:' + p.pid) { k.occupant = null; openKennelDoor(k); removed = true; }
      const rr = (G.MP && G.MP.remotes) ? G.MP.remotes.get(p.pid) : null;
      if (rr && rr.pcHiddenInVeh) { rr.pcHiddenInVeh = false; if (rr.root) rr.root.visible = true; }
      if (removed) { syncLoadedRemoteVisibility(); }
      sendStateNow();
    } else if (ev === 'pc_rescue' && p.target === me) {
      // a friend bopped the catcher / vehicle: free whoever I hold
      if (PC.carry) { const n = carryName(); releaseCarry('rescued'); say('💖 ' + (p.byName || 'A friend') + ' rescued ' + n + '!'); }
    } else if (ev === 'pc_honk') {
      tone(420, 0.18, 'square', 0.05);
    }
  };
  // friend rescue: a non-catcher player swats (claw) near a remote catcher or their vehicle
  PC.tryFriendRescue = function () {
    if (PC.on || !mpOn()) return false;
    for (const r of G.MP.remotes.values()) {
      if (!(r.pc && r.pc.role)) continue;
      const R = PC.remote.get(r.pid);
      const near = Math.hypot(r.pos.x - cat.pos.x, r.pos.z - cat.pos.z) < 2.6 || (R && Math.hypot(R.truck.position.x - cat.pos.x, R.truck.position.z - cat.pos.z) < 4.0);
      if (near && r.pc.held) { sendEv('pc_rescue', { target: r.pid, byName: G.myName() }); heart(r.pos.x, 2.0, r.pos.z, '💖'); say('💖 Rescue bop!'); return true; }
    }
    return false;
  };

  // ------------------------------------------------------------------ hooks into game functions
  const _uc = G.getUpdateCat();
  G.setUpdateCat(function (dt) {
    stepRemoteVehicles(dt);
    if (PC.on && PC.driving) { driveStep(dt); return; }
    if (PC.on && PC.sitting) { const s = PC.sitting; if (inputMag() > 0.25) { standUp(); } else { cat.pos.x = s.x; cat.pos.z = s.z; cat.speed = 0; cat.root.position.copy(cat.pos); cat.root.rotation.y = s.ry; return; } }
    if (PC.caughtBy || PC.cagedByCatcher) { updateCaught(dt); return; }
    return _uc.apply(this, arguments);
  });

  // keys: F = net, E = context (drive / hop out / load / sit / use), Space = wiggle when caught
  addEventListener('keydown', e => {
    if (e.repeat) return;
    if (PC.caughtBy && !PC.cagedByCatcher) { if (e.code === 'Space' || e.code === 'KeyF') { e.preventDefault(); e.stopImmediatePropagation(); wiggle(); } return; }
    if (PC.cagedByCatcher) return;
    if (!PC.on || !G.started() || !G.playing()) return;
    if (e.code === 'KeyF') { e.preventDefault(); e.stopImmediatePropagation(); swingNet(); return; }
    if (e.code === 'Space' && !PC.driving && !PC.sitting && PC.swingCd <= 0 && hasNetTarget()) { e.preventDefault(); e.stopImmediatePropagation(); swingNet(); return; }
    if (e.code === 'KeyE' || e.code === 'Enter') {
      computeCtx(); const c = ctxAct; if (!c) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (c.driving) hopOut(); else if (c.seated) standUp(); else if (c.load) doLoad(); else if (c.unload) doUnload(); else if (c.veh) hopIn(c.veh); else if (c.sit) sitDown(c.sit); else if (c.use) useProp(c.use);
    }
    if (e.code === 'KeyH' && PC.driving) honk();
  }, true);
  const NET_RANGE = 3.6;
  function pcCatchable(a) {
    if (!a) return false;
    if (a.special) return a.state === 'roam' && !!a.special.root && !!(W.isAway && W.isAway());
    if (a.state === 'caged' || a.state === 'carried' || a.state === 'pcHeld' || a.state === 'pcCargo') return false;
    if (a.sister) { if (!a.n || (a.n.root && a.n.root.visible === false)) return false; }
    else if (a.ag && a.ag.root && a.ag.root.visible === false) return false;   // hidden copy of the animal the player is
    return true;
  }
  function hasNetTarget() {
    const prey = G.playableCatcherPrey ? G.playableCatcherPrey() : G.allPreyAnimals();
    for (const a of prey) if (pcCatchable(a) && Math.hypot(a.x - cat.pos.x, a.z - cat.pos.z) < NET_RANGE) return true;
    if (mpOn()) for (const r of G.MP.remotes.values()) if (!(r.pc && r.pc.role) && Math.hypot(r.pos.x - cat.pos.x, r.pos.z - cat.pos.z) < NET_RANGE) return true;
    return false;
  }
  // claw button while caught = wiggle; non-catcher claw near remote catcher = rescue bop
  const claw = $('clawBtn');
  if (claw) claw.addEventListener('pointerdown', () => { if (PC.caughtBy && !PC.cagedByCatcher) wiggle(); else if (!PC.cagedByCatcher) PC.tryFriendRescue(); }, true);

  // NPC catchers never scoop a player who is an Animal Catcher
  const _catchP = G.getCatchPlayer();
  G.setCatchPlayer(function (c) { if (PC.on) { if (c) { c.state = c.role === 'guard' ? 'guard' : 'leave'; c.t = 3; } return; } return _catchP.apply(this, arguments); });

  // test / debug API
  Object.assign(PC, { setWant, applyRole, hopIn, hopOut, swingNet, doLoad, doUnload, sitDown, standUp, useProp, honk, wiggle, breakOutOfKennel, nearestVeh, distToVeh, vehBlocked, insideHQ, spawnAtHQ, pcCatchable,
    state() {
      return { on: PC.on, want: PC.want, driving: PC.driving ? PC.driving.id : null, sitting: PC.sitting ? PC.sitting.kind : null, carry: PC.carry ? carryName() : null,
        caughtBy: PC.caughtBy, caged: PC.cagedByCatcher ? PC.cagedByCatcher.cage.i : null, delivered: PC.delivered, coinsEarned: PC.coinsEarned,
        vehicles: Object.fromEntries(Object.entries(PC.vehicles).map(([k, V]) => [k, { x: +V.x.toFixed(3), z: +V.z.toFixed(3), yaw: +V.yaw.toFixed(3), cargo: V.cargo.map(c => c.name) }])),
        seats: PC.seats.map(s => [s.x, s.z, s.kind]), props: PC.props.map(p => [p.id, p.x, p.z]), ctx: ctxAct ? Object.keys(ctxAct).filter(k => ctxAct[k]) : null,
        buttons: [...bar.querySelectorAll('button')].filter(b => !b.classList.contains('hidden') && !bar.classList.contains('hidden')).map(b => b.id), log: PC.log.slice(-12) };
    } });
  return PC;
}
