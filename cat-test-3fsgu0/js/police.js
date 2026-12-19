// Purrvale - Purrvale Pet Police (GFA-46)
// Enterable Purrvale Police Station (full interior + cartoon Time-Out Jail Cell), a drivable Police Car,
// and a Playable Police Officer role that anyone can pick in solo or multiplayer.
// Kid-friendly (9+): shiny gold star badge, blue cap, friendly whistle, flashing cartoon lightbar. No weapons.
// STRICT: nothing moves unless the player holds the joystick / keys (zero idle drift, no auto-walk).
import * as THREE from 'three';

export function initPolice(G) {
  const { scene, camera, cat, W, input, keyAxis, chip, spawnHeart, save, persist } = G;
  const $ = id => document.getElementById(id);
  const V3 = THREE.Vector3;

  // station layout: south side of Main Street, behind the houses at x=80 & x=94 (driveway through the gap at x=87)
  const PS = {
    x: 87, x0: 78.5, x1: 95.5, zN: 9.0, zS: 22.0, h: 4.4, T: 0.26,
    doorHalf: 1.7,          // extra-wide double doors (3.4 m)
    cell: { x0: 89.6, x1: 95.2, z0: 16.6, z1: 21.7, doorX0: 90.0, doorX1: 92.4 },
  };
  PS.zc = (PS.zN + PS.zS) / 2;
  PS.doorZ = PS.zN;
  const PARK = { x: 91.2, z: 6.6 };

  const POL = {
    on: false, want: false, person: null, built: false,
    car: null, driving: false, siren: false, sirenT: 0,
    arrested: null, jailed: [],
    cellOpen: false, cellT: 0,
    doorOpen: 0, sitting: null,
    remote: new Map(), remoteCar: null,
    log: [], net: { seq: 0, last: 0 },
  };
  window.__pol = POL;

  // helpers
  const blockedPt = (x, z, r) => { try { return !!W.blockAt(x, z, 0.2, r); } catch (e) { return false; } };
  const inBldg = (x, z) => { try { return !!W.inBuilding(x, z); } catch (e) { return false; } };
  function inStation(x, z, pad = 0) { return x > PS.x0 - pad && x < PS.x1 + pad && z > PS.zN - pad && z < PS.zS + pad; }
  function inCell(x, z) { const c = PS.cell; return x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1; }
  function rawInput() { const k = keyAxis(); return { x: input.x + k.x, y: input.y + k.y }; }
  function mpOn() { try { return !!(G.MP && G.MP.enabled && G.MP.connected); } catch (e) { return false; } }
  function tone(f, d, type, v, slide, delay) { try { G.tone && G.tone(f, d, type || 'sine', v || 0.06, slide || 0, delay || 0); } catch (e) {} }
  function heart(x, y, z, e) { try { spawnHeart(x, y, z, e); } catch (e2) {} }
  function say(s) { try { chip(s); } catch (e) {} }
  function note(s) { POL.log.push(s); if (POL.log.length > 40) POL.log.shift(); }
  const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.65, ...o });
  function box(w, h, d, c, o) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof c === 'string' ? M(c, o) : c); m.castShadow = true; m.receiveShadow = true; return m; }
  function solid(x0, x1, z0, z1, h = 4) { const c = W.addSolid(x0, x1, z0, z1, h); c.wall = true; return c; }
  function textPlane(draw, cw = 512, ch = 128) {
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; draw(cv.getContext('2d'), cw, ch);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  function starShape(R, r) {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r : R; const x = Math.cos(a) * rr, y = Math.sin(a) * rr; if (i) s.lineTo(x, y); else s.moveTo(x, y); }
    s.closePath(); return s;
  }
  function goldStar(R = 0.5, depth = 0.08) {
    const g = new THREE.ExtrudeGeometry(starShape(R, R * 0.45), { depth, bevelEnabled: false });
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#ffd23f', metalness: 0.75, roughness: 0.25, emissive: '#a8740a', emissiveIntensity: 0.25 }));
    m.castShadow = true; return m;
  }
  function drawStar(c, x, y, R, fill) {
    c.save(); c.translate(x, y); c.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? R * 0.45 : R; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    c.closePath(); c.fillStyle = fill; c.fill(); c.restore();
  }

  // optional Meshy GLB hooks: only fetch when the file really exists (no 404s)
  async function tryGlb(url) {
    try {
      // Meshy models ship in models/; window.__policeGlb can still limit which ones load
      if (Array.isArray(window.__policeGlb) && !POLICE_GLB.has(url)) return null;
      return (await G.actGlb(url)) || null;
    } catch (e) { return null; }
  }
  const POLICE_GLB = new Set((window.__policeGlb || []));
  POL.loadStationGlb = (url = 'models/police_station.glb') => tryGlb(url);
  POL.loadCarGlb = (url = 'models/police_car.glb') => tryGlb(url);

  const station = { root: null, roof: null, walls: {}, doors: [], cellDoor: null, cellCol: null, seats: [], props: [] };
  POL.station = station;
  function buildStation() {
    if (station.root) return;
    const g = new THREE.Group(); g.name = 'policeStation'; scene.add(g); station.root = g;
    const { x0, x1, zN, zS, h, T, x } = PS;
    const w = x1 - x0, d = zS - zN;
    // paved parking pad + driveway through the gap between the houses
    const padMat = new THREE.MeshStandardMaterial({ color: '#8d9099', roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(15.5, 4.3), padMat); pad.rotation.x = -Math.PI / 2; pad.position.set(x + 0.5, 0.012, 6.85); pad.receiveShadow = true; g.add(pad);
    const drive = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 14.6), padMat.clone()); drive.rotation.x = -Math.PI / 2; drive.position.set(x, 0.011, -1.6); drive.receiveShadow = true; g.add(drive);
    const white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    for (const px of [PARK.x - 1.5, PARK.x + 1.5]) { const ln = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 3.6), white); ln.rotation.x = -Math.PI / 2; ln.position.set(px, 0.016, PARK.z + 0.2); g.add(ln); }
    { const ln = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 0.12), white); ln.rotation.x = -Math.PI / 2; ln.position.set(PARK.x, 0.016, PARK.z + 2.0); g.add(ln); }
    const parkLbl = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55), new THREE.MeshStandardMaterial({ map: textPlane((c, cw, ch) => { c.clearRect(0, 0, cw, ch); c.fillStyle = '#ffffff'; c.font = 'bold 70px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('POLICE', cw / 2, ch / 2); }, 512, 128), transparent: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    parkLbl.rotation.x = -Math.PI / 2; parkLbl.position.set(PARK.x, 0.017, PARK.z - 1.2); g.add(parkLbl);

    // bright blue/white tiled floor
    const floorTex = textPlane((c, cw, ch) => {
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { c.fillStyle = (i + j) % 2 ? '#dcecff' : '#ffffff'; c.fillRect(i * cw / 4, j * ch / 4, cw / 4, ch / 4); }
      c.strokeStyle = '#b9d3f2'; c.lineWidth = 3; for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(i * cw / 4, 0); c.lineTo(i * cw / 4, ch); c.stroke(); c.beginPath(); c.moveTo(0, i * ch / 4); c.lineTo(cw, i * ch / 4); c.stroke(); }
    }, 256, 256);
    floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(6, 4.5);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w - 2 * T, d - 2 * T), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.35 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(x, 0.03, PS.zc); floor.receiveShadow = true; g.add(floor);
    const base = box(w + 0.1, 0.3, d + 0.1, '#2b4f8c'); base.position.set(x, -0.26, PS.zc); g.add(base);

    // walls: blue lower band, white upper, navy trim
    const wallBlue = M('#3f7fd6', { roughness: 0.6 }), wallWhite = M('#f4f8ff', { roughness: 0.7 }), trim = M('#1f3f78', { roughness: 0.5 });
    const mkWallGroup = name => { const q = new THREE.Group(); q.name = name; g.add(q); station.walls[name] = q; return q; };
    const wallSeg = (grp, cx, cz, sx, sz) => {
      const lo = box(sx, 1.5, sz, wallBlue); lo.position.set(cx, 0.75, cz); grp.add(lo);
      const hi = box(sx, h - 1.5, sz, wallWhite); hi.position.set(cx, 1.5 + (h - 1.5) / 2, cz); grp.add(hi);
      const tr = box(sx + 0.04, 0.16, sz + 0.04, trim); tr.position.set(cx, 1.5, cz); grp.add(tr);
      const top = box(sx + 0.1, 0.22, sz + 0.1, trim); top.position.set(cx, h + 0.05, cz); grp.add(top);
    };
    const back = mkWallGroup('back'), left = mkWallGroup('left'), right = mkWallGroup('right'), front = mkWallGroup('front');
    wallSeg(back, x, zS - T / 2, w, T);
    wallSeg(left, x0 + T / 2, PS.zc, T, d);
    wallSeg(right, x1 - T / 2, PS.zc, T, d);
    const dh = PS.doorHalf;
    const glassM = () => new THREE.MeshPhysicalMaterial({ color: '#9fd8ff', roughness: 0.05, metalness: 0.1, emissive: '#3a7fbf', emissiveIntensity: 0.15 });
    for (const s of [-1, 1]) {
      const a = s < 0 ? x0 : x + dh, b = s < 0 ? x - dh : x1;
      wallSeg(front, (a + b) / 2, zN + T / 2, b - a, T);
      solid(a, b, zN, zN + T, h + 1);
      const wx = (a + b) / 2;
      const fr = box(2.2, 1.6, 0.08, '#ffffff'); fr.position.set(wx, 2.5, zN - 0.03); front.add(fr);
      const gl = box(1.95, 1.35, 0.1, glassM()); gl.position.set(wx, 2.5, zN - 0.05); front.add(gl);
      const bar2 = box(0.06, 1.35, 0.12, '#ffffff'); bar2.position.set(wx, 2.5, zN - 0.06); front.add(bar2);
    }
    const lintel = box(dh * 2 + 0.1, h - 2.9, T, wallBlue); lintel.position.set(x, 2.9 + (h - 2.9) / 2, zN + T / 2); front.add(lintel);
    solid(x0, x0 + T, zN, zS, h + 1); solid(x1 - T, x1, zN, zS, h + 1); solid(x0, x1, zS - T, zS, h + 1);
    for (const [grp, sx] of [[left, x0 - 0.02], [right, x1 + 0.02]]) for (const wz of [PS.zc - 3.2, PS.zc + 3.2]) {
      const fr = box(0.08, 1.5, 2.0, '#ffffff'); fr.position.set(sx, 2.5, wz); grp.add(fr);
      const gl = box(0.1, 1.25, 1.75, glassM()); gl.position.set(sx, 2.5, wz); grp.add(gl);
    }

    // wide sliding glass double doors (slide apart when anyone comes near; never block)
    const doorMat = new THREE.MeshPhysicalMaterial({ color: '#bfe6ff', roughness: 0.08, transparent: true, opacity: 0.6 });
    for (const s of [-1, 1]) {
      const dg = new THREE.Group();
      const pane = box(dh - 0.04, 2.8, 0.08, doorMat); pane.position.y = 1.4; dg.add(pane);
      const frameT = box(dh, 0.1, 0.12, '#1f3f78'); frameT.position.y = 2.8; dg.add(frameT);
      const frameB = box(dh, 0.12, 0.12, '#1f3f78'); frameB.position.y = 0.06; dg.add(frameB);
      const st = goldStar(0.28, 0.03); st.position.set(0, 1.7, -0.06); st.rotation.y = Math.PI; dg.add(st);
      dg.position.set(x + s * dh / 2, 0, zN - 0.06);
      dg.userData.closedX = x + s * dh / 2; dg.userData.s = s;
      g.add(dg); station.doors.push(dg);
    }
    for (const s of [-1, 1]) { const j = box(0.16, 3.0, 0.4, '#ffffff'); j.position.set(x + s * (dh + 0.08), 1.5, zN); front.add(j); }
    const step = box(dh * 2 + 1.2, 0.05, 1.2, '#e9eef7'); step.position.set(x, 0.0, zN - 0.6); g.add(step);

    // POLICE sign + gold star emblems
    const signTex = textPlane((c, cw, ch) => {
      c.fillStyle = '#1f3f78'; c.fillRect(0, 0, cw, ch);
      c.strokeStyle = '#ffd23f'; c.lineWidth = 10; c.strokeRect(8, 8, cw - 16, ch - 16);
      c.fillStyle = '#ffffff'; c.font = '900 92px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('POLICE', cw / 2 + 40, ch / 2 + 4);
      drawStar(c, 78, ch / 2, 46, '#ffd23f');
    }, 768, 160);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.05, 0.16), [trim, trim, trim, trim, new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 }), trim]);
    sign.position.set(x, 3.6, zN - 0.1); front.add(sign);
    for (const s of [-1, 1]) { const em = goldStar(0.62, 0.1); em.position.set(x + s * 5.6, 3.5, zN - 0.06); em.rotation.y = Math.PI; front.add(em); }
    const subTex = textPlane((c, cw, ch) => { c.fillStyle = '#1f3f78'; c.fillRect(0, 0, cw, ch); c.fillStyle = '#ffffff'; c.font = 'bold 60px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('PURRVALE PET POLICE', cw / 2, ch / 2 + 2); }, 768, 96);
    const sub = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.52), new THREE.MeshStandardMaterial({ map: subTex })); sub.position.set(x, 2.98, zN - 0.19); sub.rotation.y = Math.PI; front.add(sub);

    // flat roof with parapet + rooftop beacon
    const roof = new THREE.Group(); g.add(roof); station.roof = roof;
    const rf = box(w + 0.3, 0.25, d + 0.3, '#2f5596'); rf.position.set(x, h + 0.2, PS.zc); roof.add(rf);
    for (const [px, pz, sx, sz] of [[x, zN, w + 0.4, 0.22], [x, zS, w + 0.4, 0.22], [x0, PS.zc, 0.22, d + 0.4], [x1, PS.zc, 0.22, d + 0.4]]) { const p = box(sx, 0.5, sz, '#f4f8ff'); p.position.set(px, h + 0.5, pz); roof.add(p); }
    const beaconBase = box(1.2, 0.18, 0.5, '#1f3f78'); beaconBase.position.set(x + 0.27, h + 0.4, zN + 1.2); roof.add(beaconBase);
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.5, 16), new THREE.MeshStandardMaterial({ color: '#3f8cff', emissive: '#2f6fff', emissiveIntensity: 0.9, transparent: true, opacity: 0.9 }));
    beacon.position.set(x, h + 0.74, zN + 1.2); roof.add(beacon); station.beacon = beacon;
    const beacon2 = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.5, 16), new THREE.MeshStandardMaterial({ color: '#ff4b5c', emissive: '#ff2f45', emissiveIntensity: 0.0, transparent: true, opacity: 0.9 }));
    beacon2.position.set(x + 0.55, h + 0.74, zN + 1.2); roof.add(beacon2); station.beacon2 = beacon2;

    // warm interior lighting
    const lamp = new THREE.PointLight('#ffe6b8', 30, 24, 1.6); lamp.position.set(x - 2, 3.6, PS.zc - 1); g.add(lamp);
    const lamp2 = new THREE.PointLight('#fff1d6', 18, 14, 1.6); lamp2.position.set(92.3, 3.4, 18.8); g.add(lamp2);
    for (const [lx, lz] of [[x - 3.5, PS.zc - 2], [x + 3.5, PS.zc - 2], [x - 3.5, PS.zc + 3], [x + 3.5, PS.zc + 3]]) {
      const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.08, 18), new THREE.MeshStandardMaterial({ color: '#fff8e0', emissive: '#ffe7b0', emissiveIntensity: 0.9 }));
      pl.position.set(lx, h - 0.08, lz); roof.add(pl);
    }

    // lobby furniture
    const addSeat = (sx, sz, ry, kind) => station.seats.push({ x: sx, z: sz, ry, kind });
    const deskX = 81.6, deskZ = 12.3;
    const desk = box(3.0, 1.0, 0.9, '#f0d9b5'); desk.position.set(deskX, 0.5, deskZ); g.add(desk);
    const deskTop = box(3.2, 0.08, 1.05, '#2b4f8c'); deskTop.position.set(deskX, 1.04, deskZ); g.add(deskTop);
    const deskStar = goldStar(0.3, 0.03); deskStar.position.set(deskX, 0.55, deskZ - 0.47); deskStar.rotation.y = Math.PI; g.add(deskStar);
    solid(deskX - 1.55, deskX + 1.55, deskZ - 0.5, deskZ + 0.5, 1.05);
    const scr = box(0.75, 0.48, 0.06, '#26324a'); scr.position.set(deskX - 0.6, 1.36, deskZ + 0.2); g.add(scr);
    const glow = box(0.65, 0.38, 0.02, new THREE.MeshStandardMaterial({ color: '#8fe3ff', emissive: '#5fc8ff', emissiveIntensity: 0.7 })); glow.position.set(deskX - 0.6, 1.36, deskZ + 0.16); g.add(glow);
    const stand = box(0.1, 0.12, 0.1, '#26324a'); stand.position.set(deskX - 0.6, 1.12, deskZ + 0.2); g.add(stand);
    const radio = box(0.42, 0.24, 0.2, '#1f3f78'); radio.position.set(deskX + 0.8, 1.2, deskZ + 0.1); g.add(radio);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.55, 6), M('#222')); ant.position.set(deskX + 0.92, 1.58, deskZ + 0.1); ant.rotation.z = -0.3; g.add(ant);
    station.props.push({ id: 'computer', ico: '💻', name: 'Police computer', x: deskX - 0.6, z: deskZ - 0.9, msg: '💻 Beep boop! The Pet Police computer says: all pets are safe and happy!' });
    station.props.push({ id: 'radio', ico: '📻', name: 'Police radio', x: deskX + 0.8, z: deskZ - 0.9, msg: '📻 Ksshh! "Calling all Pet Police: snack time at the station!"' });
    const chair = (cx, cz, ry, col = '#3f7fd6') => {
      const q = new THREE.Group();
      const s = box(0.62, 0.1, 0.6, col); s.position.y = 0.46; q.add(s);
      for (const [ax, az] of [[-0.25, -0.24], [0.25, -0.24], [-0.25, 0.24], [0.25, 0.24]]) { const l = box(0.07, 0.44, 0.07, '#d9dde6'); l.position.set(ax, 0.22, az); q.add(l); }
      const bk = box(0.62, 0.55, 0.08, col); bk.position.set(0, 0.78, -0.27); q.add(bk);
      q.position.set(cx, 0.03, cz); q.rotation.y = ry; g.add(q);
    };
    chair(deskX, deskZ + 1.0, Math.PI, '#2b4f8c'); addSeat(deskX, deskZ + 1.0, Math.PI, 'chair');
    solid(deskX - 0.32, deskX + 0.32, deskZ + 0.7, deskZ + 1.3, 0.5);
    // bulletin board on the left wall
    const bb = box(0.1, 1.4, 2.6, '#b68552'); bb.position.set(x0 + T + 0.06, 2.1, 14.6); g.add(bb);
    const bp = box(0.12, 1.2, 2.4, '#fff3cf'); bp.position.set(x0 + T + 0.07, 2.1, 14.6); g.add(bp);
    for (const [yy, zz, cc] of [[2.3, 13.9, '#ff6b81'], [1.9, 14.6, '#5aa9ff'], [2.25, 15.3, '#7ed957'], [1.85, 14.0, '#ffd23f']]) { const pn = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), M(cc)); pn.position.set(x0 + T + 0.15, yy, zz); g.add(pn); }
    station.props.push({ id: 'board', ico: '📌', name: 'Bulletin board', x: x0 + 1.0, z: 14.6, msg: '📌 Lost teddy bear found! Pick it up at the Pet Police desk.' });
    const bench = (bx, bz, ry, len, col = '#5aa9ff') => {
      const q = new THREE.Group();
      const s = box(len, 0.1, 0.62, col); s.position.y = 0.46; q.add(s);
      for (const ax of [-len / 2 + 0.15, len / 2 - 0.15]) { const l = box(0.1, 0.44, 0.52, '#d9dde6'); l.position.set(ax, 0.22, 0); q.add(l); }
      const bk = box(len, 0.5, 0.08, col); bk.position.set(0, 0.76, -0.28); q.add(bk);
      q.position.set(bx, 0.03, bz); q.rotation.y = ry; g.add(q);
    };
    bench(81.3, 17.2, Math.PI / 2, 2.4, '#5aa9ff'); addSeat(81.3, 17.2, Math.PI / 2, 'bench');
    solid(80.95, 81.65, 16.0, 18.4, 0.5);
    chair(84.0, 19.6, Math.PI, '#ffd166'); addSeat(84.0, 19.6, Math.PI, 'chair'); solid(83.68, 84.32, 19.28, 19.92, 0.5);
    chair(85.2, 19.6, Math.PI, '#ffd166'); addSeat(85.2, 19.6, Math.PI, 'chair'); solid(84.88, 85.52, 19.28, 19.92, 0.5);
    // water cooler
    const wc = box(0.46, 0.95, 0.46, '#e8f1fb'); wc.position.set(80.0, 0.48, 20.6); g.add(wc);
    const wb = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.48, 14), new THREE.MeshPhysicalMaterial({ color: '#8fd0ff', transparent: true, opacity: 0.7 })); wb.position.set(80.0, 1.2, 20.6); g.add(wb);
    solid(79.75, 80.25, 20.35, 20.85, 1.2);
    station.props.push({ id: 'cooler', ico: '💧', name: 'Water cooler', x: 80.9, z: 20.6, msg: '💧 Glug glug! Cool, refreshing water!' });
    // donut tray on the desk
    const dt1 = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.3, 0.06, 18), M('#ffffff')); dt1.position.set(82.4, 1.1, deskZ); g.add(dt1);
    for (const [ox, oz, cc] of [[-0.14, 0.05, '#ff9ecb'], [0.14, 0.08, '#c98a4a'], [0.0, -0.15, '#ffd166']]) {
      const dn = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.045, 8, 16), M(cc)); dn.rotation.x = Math.PI / 2; dn.position.set(82.4 + ox, 1.17, deskZ + oz); g.add(dn);
    }
    station.props.push({ id: 'donuts', ico: '🍩', name: 'Donut tray', x: 82.4, z: deskZ - 0.9, msg: '🍩 Yummy sprinkle donuts! Officers love them.' });
    for (const px of [x - dh - 0.9, x + dh + 0.9]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.4, 12), M('#e0855a')); pot.position.set(px, 0.2, zN + 0.9); g.add(pot);
      const bush = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 10), M('#5cb85c')); bush.position.set(px, 0.72, zN + 0.9); g.add(bush);
    }

    // Time-Out Jail Cell (back-right)
    const C = PS.cell;
    const barMat = new THREE.MeshStandardMaterial({ color: '#d5dde8', metalness: 0.85, roughness: 0.22 });
    const cellH = 3.0;
    const barV = (bx, bz) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, cellH, 10), barMat); b.position.set(bx, cellH / 2, bz); b.castShadow = true; g.add(b); };
    for (let bx = C.x0; bx <= C.x1 + 0.01; bx += 0.3) { if (bx > C.doorX0 - 0.05 && bx < C.doorX1 + 0.05) continue; barV(bx, C.z0); }
    for (let bz = C.z0 + 0.3; bz < C.z1 - 0.1; bz += 0.3) barV(C.x0, bz);
    const rail = (cx, cz, sx, sz, y) => { const r = box(sx, 0.1, sz, barMat); r.position.set(cx, y, cz); g.add(r); };
    rail((C.x0 + C.doorX0) / 2, C.z0, C.doorX0 - C.x0, 0.1, cellH); rail((C.doorX1 + C.x1) / 2, C.z0, C.x1 - C.doorX1, 0.1, cellH);
    rail((C.x0 + C.doorX0) / 2, C.z0, C.doorX0 - C.x0, 0.1, 0.08); rail((C.doorX1 + C.x1) / 2, C.z0, C.x1 - C.doorX1, 0.1, 0.08);
    rail(C.x0, (C.z0 + C.z1) / 2, 0.1, C.z1 - C.z0, cellH); rail(C.x0, (C.z0 + C.z1) / 2, 0.1, C.z1 - C.z0, 0.08);
    const cf = new THREE.Mesh(new THREE.PlaneGeometry(C.x1 - C.x0, C.z1 - C.z0), new THREE.MeshStandardMaterial({ color: '#eaf3ff', roughness: 0.5 }));
    cf.rotation.x = -Math.PI / 2; cf.position.set((C.x0 + C.x1) / 2, 0.036, (C.z0 + C.z1) / 2); g.add(cf);
    solid(C.x0 - 0.05, C.doorX0, C.z0 - 0.06, C.z0 + 0.06, cellH);
    solid(C.doorX1, C.x1, C.z0 - 0.06, C.z0 + 0.06, cellH);
    solid(C.x0 - 0.06, C.x0 + 0.06, C.z0, C.z1, cellH);
    station.cellCol = solid(C.doorX0, C.doorX1, C.z0 - 0.06, C.z0 + 0.06, cellH);
    const cd = new THREE.Group();
    const dw = C.doorX1 - C.doorX0;
    for (let i = 0; i <= 7; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, cellH - 0.1, 8), barMat); b.position.set(-dw / 2 + i * dw / 7, cellH / 2, 0); cd.add(b); }
    for (const y of [cellH - 0.05, 0.08]) { const r = box(dw, 0.1, 0.1, barMat); r.position.y = y; cd.add(r); }
    const knob = goldStar(0.16, 0.04); knob.position.set(0, 1.3, -0.08); knob.rotation.y = Math.PI; cd.add(knob);
    cd.position.set((C.doorX0 + C.doorX1) / 2, 0, C.z0 - 0.02); g.add(cd); station.cellDoor = cd;
    bench((C.x0 + C.x1) / 2 - 1.2, C.z1 - 0.55, Math.PI, 1.8, '#8fd3c7'); addSeat((C.x0 + C.x1) / 2 - 1.2, C.z1 - 0.55, Math.PI, 'cell bench');
    const bedG = new THREE.Group();
    const bf = box(1.2, 0.3, 2.0, '#c98a4a'); bf.position.y = 0.15; bedG.add(bf);
    const bm = box(1.1, 0.16, 1.9, '#ffffff'); bm.position.y = 0.38; bedG.add(bm);
    const bl = box(1.12, 0.1, 1.2, '#7fb3ff'); bl.position.set(0, 0.48, 0.35); bedG.add(bl);
    const bpw = box(0.7, 0.12, 0.4, '#fff4d6'); bpw.position.set(0, 0.5, -0.7); bedG.add(bpw);
    bedG.position.set(C.x1 - 0.85, 0.03, C.z0 + 1.5); g.add(bedG);
    addSeat(C.x1 - 0.85, C.z0 + 1.5, 0, 'cell bed');
    const jsTex = textPlane((c, cw, ch) => {
      c.fillStyle = '#ffd23f'; c.fillRect(0, 0, cw, ch);
      c.strokeStyle = '#1f3f78'; c.lineWidth = 10; c.strokeRect(8, 8, cw - 16, ch - 16);
      c.fillStyle = '#1f3f78'; c.font = '900 78px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('TIME-OUT JAIL', cw / 2, ch / 2 + 4);
    }, 768, 140);
    const js = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.78, 0.1), new THREE.MeshStandardMaterial({ map: jsTex, roughness: 0.45 }));
    js.position.set((C.x0 + C.x1) / 2, cellH + 0.55, C.z0 - 0.08); g.add(js);

    try { for (const s of station.seats) if (G.napSpots) G.napSpots.push({ id: 'police_' + s.kind.replace(' ', '_') + '_' + s.x, x: s.x, z: s.z, h: 0.5, r: 1.2 }); } catch (e) {}
    try { if (W.places && !W.places.some(p => p.id === 'police')) W.places.push({ id: 'police', icon: '🚓', label: 'Police Station', x: PS.x, z: 6.2, area: 'town' }); } catch (e) {}
    try { if (W.mapBuildings) { W.mapBuildings.push({ x: PS.x, z: PS.zc, w: PS.x1 - PS.x0, d: PS.zS - PS.zN, roof: '#2f5596', enter: true, icon: '🚓' }); W._map = null; } } catch (e) {}
    POL.built = true;
    note('station built');

    POL.loadStationGlb().then(gl => {
      if (!gl) return;
      // Meshy Police Station: closed exterior shell (front door faces +Z in the model) with a solid front porch/steps.
      // Scale its main body to the station width, turn the front toward the parking pad / Main Street (-Z), ground it
      // at y = 0, and line the OUTER edge of its porch up with the station front wall (zN), so the porch never covers
      // the doorway: players cross the porch edge exactly where they step inside, and the model (riding on
      // station.roof) hides while inside, revealing the unchanged interior, sliding doors and Time-Out Jail Cell.
      const MODEL = { bodyHalfX: 0.9045, porchEdgeZ: 0.7895 };   // world-space units of the shipped GLB
      const m = gl.scene.clone(true); m.name = 'policeStationGlb';
      const wrap = new THREE.Group(); wrap.name = 'policeStationMeshy';
      const sc = (PS.x1 - PS.x0) / (2 * MODEL.bodyHalfX);
      m.rotation.y = Math.PI;            // model front +Z -> world -Z (toward the parking pad)
      m.scale.setScalar(sc);
      m.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(m);
      // after the 180 turn the porch edge is at local z = -porchEdgeZ * sc; put it on the front wall (zN)
      const mz = (PS.zN - PS.zc) + MODEL.porchEdgeZ * sc;
      m.position.set(-(bb.min.x + bb.max.x) * 0.5, -bb.min.y, mz);
      m.traverse(n => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; n.frustumCulled = false; } });
      wrap.add(m); wrap.position.set(PS.x, 0, PS.zc);
      station.roof.add(wrap); station.glb = wrap;
      station.meshy = { scale: sc };
      POL.stationGlbLoaded = true;
      note('meshy station loaded');
    }).catch(() => {});
  }

  // ---------------------------------------------------------------- Police Car
  function buildCarMesh() {
    const g = new THREE.Group();
    const blue = M('#2f6fe0', { roughness: 0.35 }), white = M('#ffffff', { roughness: 0.35 }), dark = M('#22252e', { roughness: 0.8 });
    const glass = new THREE.MeshPhysicalMaterial({ color: '#bfe6ff', roughness: 0.05, transparent: true, opacity: 0.7 });
    const lower = box(2.0, 0.62, 4.3, blue); lower.position.y = 0.66; g.add(lower);
    const stripe = box(2.03, 0.26, 4.32, white); stripe.position.y = 0.78; g.add(stripe);
    const hood = box(1.9, 0.2, 1.25, white); hood.position.set(0, 1.02, 1.5); g.add(hood);
    const trunk = box(1.9, 0.2, 0.95, white); trunk.position.set(0, 1.02, -1.65); g.add(trunk);
    const cabin = box(1.8, 0.72, 2.0, glass); cabin.position.set(0, 1.42, -0.1); g.add(cabin);
    for (const sx of [-0.9, 0.9]) { const pil = box(0.08, 0.74, 2.0, blue); pil.position.set(sx, 1.42, -0.1); g.add(pil); }
    const roof = box(1.86, 0.12, 2.06, white); roof.position.set(0, 1.82, -0.1); g.add(roof);
    for (const zz of [2.2, -2.2]) { const bp = box(2.06, 0.22, 0.18, dark); bp.position.set(0, 0.42, zz); g.add(bp); }
    for (const sx of [-0.66, 0.66]) {
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), new THREE.MeshStandardMaterial({ color: '#fffbe0', emissive: '#fff1a8', emissiveIntensity: 1.0 })); hl.scale.z = 0.45; hl.position.set(sx, 0.78, 2.16); g.add(hl);
      const tl = box(0.34, 0.14, 0.06, new THREE.MeshStandardMaterial({ color: '#ff4b5c', emissive: '#ff2f45', emissiveIntensity: 0.6 })); tl.position.set(sx * 1.1, 0.8, -2.17); g.add(tl);
    }
    for (const sx of [-1, 1]) { const st = goldStar(0.34, 0.03); st.position.set(sx * 1.02, 0.78, 0.1); st.rotation.y = sx * Math.PI / 2; g.add(st); }
    const lb = new THREE.Group(); lb.position.set(0, 1.9, -0.1); lb.userData.keepCar = true; g.add(lb);
    const lbBase = box(1.2, 0.06, 0.36, dark); lbBase.position.y = 0.03; lb.add(lbBase);
    const redM = new THREE.MeshStandardMaterial({ color: '#ff3b4e', emissive: '#ff2038', emissiveIntensity: 0.35, transparent: true, opacity: 0.92 });
    const blueM = new THREE.MeshStandardMaterial({ color: '#3f8cff', emissive: '#1f6fff', emissiveIntensity: 0.35, transparent: true, opacity: 0.92 });
    const lr = box(0.56, 0.2, 0.32, redM); lr.position.set(-0.3, 0.16, 0); lb.add(lr);
    const lblue = box(0.56, 0.2, 0.32, blueM); lblue.position.set(0.3, 0.16, 0); lb.add(lblue);
    g.userData.lights = { red: redM, blue: blueM };
    const wheels = [];
    const rimM = M('#7a8494', { roughness: 0.38, metalness: 0.55 });
    const barM = M('#2d333e', { roughness: 0.55, metalness: 0.35 });
    const spkM = M('#b8c2d0', { roughness: 0.32, metalness: 0.62 });
    const capM = M('#3d4554', { roughness: 0.4, metalness: 0.55 });
    for (const [sx, sz] of [[-1, -1.35], [1, -1.35], [-1, 1.35], [1, 1.35]]) {
      const pivot = new THREE.Group(); pivot.position.set(sx * 1.0, 0.4, sz);
      const wg = new THREE.Group();
      const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.3, 20), dark); wh.rotation.z = Math.PI / 2; wg.add(wh);
      const rimLip = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.304, 18), rimM); rimLip.rotation.z = Math.PI / 2; wg.add(rimLip);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.308, 16), barM); barrel.rotation.z = Math.PI / 2; wg.add(barrel);
      for (let k = 0; k < 5; k++) {
        const a = (k * Math.PI * 2) / 5;
        const sp = new THREE.Mesh(new THREE.BoxGeometry(0.314, 0.21, 0.052), spkM);
        sp.position.set(0, Math.cos(a) * 0.135, Math.sin(a) * 0.135);
        sp.rotation.x = a;
        wg.add(sp);
      }
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.316, 12), capM); cap.rotation.z = Math.PI / 2; wg.add(cap);
      if (sz > 0) wg.userData.steerPivot = pivot;
      pivot.add(wg); g.add(pivot); wheels.push(wg);
    }
    g.userData.wheels = wheels;
    g.traverse(n => { if (n.isMesh) n.castShadow = true; });
    return g;
  }
  function buildCar() {
    if (POL.car) return;
    const obj = buildCarMesh();
    const car = { obj, x: PARK.x, z: PARK.z, yaw: 0, hw: 1.05, hl: 2.2, driver: null, solid: null };
    obj.position.set(car.x, 0, car.z); obj.rotation.y = car.yaw; scene.add(obj);
    car.solid = W.addSolid(car.x - 1.1, car.x + 1.1, car.z - 2.25, car.z + 2.25, 1.8);
    POL.car = car;
    POL.loadCarGlb().then(gl => {
      if (!gl) return;
      // Meshy Police Car: nose points -X in the model, driving forward is +Z -> turn +90 deg about Y.
      // Length matched to the existing 4.4 m Police Car footprint (collisions.js OBB uses hw 1.05 / hl 2.2).
      const vm = gl.scene.clone(true); vm.name = 'policeCarGlb';
      vm.rotation.y = Math.PI / 2;
      vm.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(vm), sz = bb.getSize(new V3());
      const sc = 4.4 / Math.max(0.01, sz.z);
      vm.scale.setScalar(sc); vm.updateMatrixWorld(true);
      const b2 = new THREE.Box3().setFromObject(vm);
      vm.position.set(-(b2.min.x + b2.max.x) * 0.5, -b2.min.y, -(b2.min.z + b2.max.z) * 0.5);
      vm.traverse(n => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; n.frustumCulled = false; } });
      // swap the procedural body + wheels for the Meshy body (its own wheels look clean); keep the flashing lightbar
      for (const ch of obj.children.slice()) if (!ch.userData.keepCar) obj.remove(ch);
      obj.add(vm);
      // keep the flashing red/blue lightbar on top of the Meshy car
      const lb = obj.children.find(ch => ch.userData.keepCar);
      if (lb) {
        // on top of the Meshy car's own lightbar so the red/blue flash stays visible
        const roofY = b2.max.y - b2.min.y - 0.03;
        lb.position.set(0, roofY, -0.09 * sc);
        lb.scale.set(1.2, 1.2, 1.2);
      }
      POL.carGlbLoaded = true;
      POL.carGlbSize = b2.getSize(new V3()).multiplyScalar(1).toArray().map(v => +v.toFixed(3));
    }).catch(() => {});
  }
  function carCorners(car, x = car.x, z = car.z, yaw = car.yaw) {
    const sy = Math.sin(yaw), cy = Math.cos(yaw), out = [];
    for (const [lx, lz] of [[-car.hw, -car.hl], [car.hw, -car.hl], [-car.hw, car.hl], [car.hw, car.hl], [0, car.hl], [0, -car.hl], [-car.hw, 0], [car.hw, 0]])
      out.push([x + lx * cy + lz * sy, z - lx * sy + lz * cy]);
    return out;
  }
  function carBlocked(car, x, z, yaw) {
    for (const [px, pz] of carCorners(car, x, z, yaw)) if (blockedPt(px, pz, 0.1) || inBldg(px, pz)) return true;
    return false;
  }
  function distToCar(px, pz, car = POL.car) {
    if (!car) return 1e9;
    const dx = px - car.x, dz = pz - car.z, sy = Math.sin(car.yaw), cy = Math.cos(car.yaw);
    const lx = dx * cy - dz * sy, lz = dx * sy + dz * cy;
    return Math.hypot(Math.max(0, Math.abs(lx) - car.hw), Math.max(0, Math.abs(lz) - car.hl));
  }
  function pointInCar(car, px, pz, pad = 0) {
    const dx = px - car.x, dz = pz - car.z, sy = Math.sin(car.yaw), cy = Math.cos(car.yaw);
    const lx = dx * cy - dz * sy, lz = dx * sy + dz * cy;
    return Math.abs(lx) < car.hw + pad && Math.abs(lz) < car.hl + pad;
  }
  function syncCarSolid() {
    const car = POL.car; if (!car || !car.solid) return;
    const s = car.solid;
    if (POL.driving) { s.h = -5; return; }
    s.h = 1.8;
    const cs = carCorners(car);
    s.x0 = Math.min(...cs.map(p => p[0])) - 0.05; s.x1 = Math.max(...cs.map(p => p[0])) + 0.05;
    s.z0 = Math.min(...cs.map(p => p[1])) - 0.05; s.z1 = Math.max(...cs.map(p => p[1])) + 0.05;
  }

  // ---------------------------------------------------------------- role picker
  function addPickerCard() {
    const bx = $('picker'); if (!bx) return;
    let b = bx.querySelector('.pick.polPick');
    if (!b) {
      b = document.createElement('button');
      b.className = 'pick single polPick'; b.dataset.cat = 'police_role'; b.dataset.narrate = 'Police Officer';
      b.setAttribute('aria-label', 'Police Officer');
      b.innerHTML = '<span class="polPickIco" aria-hidden="true">👮<small>⭐</small></span><span class="pname">Police Officer</span>';
      b.onclick = () => { try { G.sfx.pop(); } catch (e) {} setWant(true); };
      bx.appendChild(b);
    }
    b.classList.toggle('sel', POL.want);
    if (POL.want) bx.querySelectorAll('.pick.sel, .groupCard.sel').forEach(q => { if (q !== b) q.classList.remove('sel'); });
  }
  function setWant(v) {
    // one authoritative role: picking Police turns off the Animal Catcher (and any animal pick)
    if (typeof window.__setPlayRole === 'function') { window.__setPlayRole(v ? 'police' : 'cat'); POL.want = !!v; }
    else { POL.want = !!v; save.polRole = POL.want ? 'police' : null; try { persist(); } catch (e) {} }
    addPickerCard();
    if (G.started()) applyRole();
  }
  POL.want = (typeof window.__playRole === 'function') ? window.__playRole() === 'police' : save.polRole === 'police';
  {
    const _bp = G.getBuildPicker();
    G.setBuildPicker(function () { const r = _bp.apply(this, arguments); addPickerCard(); return r; });
    const _cp = G.getChoosePlayer();
    G.setChoosePlayer(function (id) {
    if (typeof window.__setPlayRole === 'function') { window.__setPlayRole('cat'); POL.want = false; }
    else if (POL.want) { POL.want = false; save.polRole = null; try { persist(); } catch (e) {} }
    return _cp.apply(this, arguments);
  });
    addPickerCard();
  }
  document.addEventListener('click', e => {
    const b = e.target && e.target.closest && e.target.closest('#picker .pick, #picker .groupCard');
    if (b && !b.classList.contains('polPick') && POL.want && typeof window.__setPlayRole !== 'function') { POL.want = false; save.polRole = null; try { persist(); } catch (e2) {} addPickerCard(); if (G.started()) applyRole(); }
  }, true);

  function ensurePerson() {
    if (POL.person) return POL.person;
    const P = G.makePerson('police_male', 0); P.keep = true;
    scene.remove(P.root); cat.root.add(P.root); P.root.position.set(0, 0, 0);
    POL.person = P; P.root.visible = false;
    return P;
  }
  // Police Officers ALWAYS start right outside the Purrvale Police Station front doors, next to the Police Car.
  function spawnAtStation(reason) {
    buildStation(); buildCar();
    if (POL.driving) { try { hopOut(); } catch (e) { POL.driving = false; } }
    if (POL.sitting) POL.sitting = null;
    const blocked = (x, z) => { try { return !!W.blockAt(x, z, 0.2, 0.4); } catch (e) { return false; } };
    const cands = [[PS.x, PS.zN - 2.6], [PS.x - 2.2, PS.zN - 2.6], [PS.x + 1.6, PS.zN - 3.2], [PARK.x - 2.6, PARK.z], [PS.x, PS.zN - 4.2]];
    let spot = null;
    for (const [x, z] of cands) { if (blocked(x, z)) continue; if (POL.car && Math.hypot(POL.car.x - x, POL.car.z - z) < 2.2) continue; spot = [x, z]; break; }
    if (!spot) spot = [PS.x, PS.zN - 2.6];
    cat.pos.set(spot[0], 0, spot[1]); cat.yaw = 0; cat.vy = 0; cat.grounded = true; cat.speed = 0; cat.ride = null;
    if (cat.root) { cat.root.position.copy(cat.pos); cat.root.rotation.y = cat.yaw; }
    try { if (G.updateCamera) G.updateCamera(0, true); } catch (e) {}
    note('spawn station ' + (reason || ''));
    return spot;
  }
  POL.spawnAtStation = spawnAtStation;
  function applyRole() {
    if (!G.started()) return;
    if (typeof window.__playRole === 'function') POL.want = window.__playRole() === 'police';
    buildStation(); buildCar();
    if (POL.want && !POL.on) {
      POL.on = true; ensurePerson();
      spawnAtStation('role');
      say('👮 You are a Purrvale Pet Police Officer! Drive the Police Car 🚓 and give naughty catchers a friendly Time-Out!');
      note('role on');
    } else if (!POL.want && POL.on) {
      if (POL.driving) hopOut();
      if (POL.sitting) standUp();
      POL.on = false;
      if (cat.model) cat.model.visible = true;
      try { const acc = G.accessories; if (acc) for (const k of Object.keys(acc)) if (acc[k]) acc[k].visible = true; } catch (e) {}
    }
    refreshVisual();
    try { const n = $('spName'); if (n) { if (POL.on) n.textContent = (window.__pvRoleName ? window.__pvRoleName('police') : 'Police Officer'); else if (n.textContent === 'Police Officer') n.textContent = G.catName ? G.catName() : n.textContent; } } catch (e) {}
    sendState(true);
  }
  function refreshVisual() {
    const showP = POL.on && !POL.driving;
    if (POL.person) POL.person.root.visible = showP;
    // never show the Police body while playing as the Animal Catcher
    try { const pc = window.__pc; if (pc && pc.on && !POL.on && pc.person) { /* catcher owns the body */ if (POL.person) POL.person.root.visible = false; } } catch (e) {}
    if (POL.on) {
      if (cat.model && cat.model.visible) cat.model.visible = false;
      try { const acc = G.accessories; if (acc) for (const k of Object.keys(acc)) if (acc[k] && acc[k].visible) acc[k].visible = false; } catch (e) {}
    }
  }

  // ---------------------------------------------------------------- HUD
  const hud = $('hud');
  const bar = document.createElement('div'); bar.id = 'polBar'; hud.appendChild(bar);
  function mkBtn(id, ico, lbl, cls) {
    const b = document.createElement('button'); b.id = id; b.className = 'polBtn ' + (cls || ''); b.setAttribute('aria-label', lbl);
    b.innerHTML = '<span class="polIco">' + ico + '</span><span class="polLbl">' + lbl + '</span>';
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); onBtn(id); });
    bar.appendChild(b); return b;
  }
  const btnArrest = mkBtn('polArrest', '⭐', 'Arrest Catcher!', 'arrest');
  const btnDrive = mkBtn('polDrive', '🚓', 'Drive Police Car', 'drive');
  const btnSiren = mkBtn('polSiren', '🚨', 'Siren / Lights', 'siren');
  const btnJail = mkBtn('polJail', '🔒', 'Put in Jail Cell', 'jail');
  const btnOut = mkBtn('polOut', '🚶', 'Hop Out', 'out');
  const btnCell = mkBtn('polCell', '🚪', 'Open Cell', 'cell');
  const btnSit = mkBtn('polSit', '🪑', 'Sit', 'sit');
  const btnUse = mkBtn('polUse', '✨', 'Use', 'use');
  const banner = document.createElement('div'); banner.id = 'polBanner'; banner.className = 'hidden'; hud.appendChild(banner);
  const arrow = document.createElement('div'); arrow.id = 'polArrow'; arrow.className = 'hidden'; arrow.innerHTML = '<span class="paA">⬆</span><span class="paT">🚓 Police Station</span>'; hud.appendChild(arrow);
  const showEl = (b, on) => b.classList.toggle('hidden', !on);
  let ctx = {};
  function onBtn(id) {
    if (id === 'polArrest') arrestNearest();
    else if (id === 'polDrive') hopIn();
    else if (id === 'polSiren') toggleSiren();
    else if (id === 'polJail') putInJail();
    else if (id === 'polOut') hopOut();
    else if (id === 'polCell') toggleCell();
    else if (id === 'polSit') { if (POL.sitting) standUp(); else if (ctx.seat) sitDown(ctx.seat); }
    else if (id === 'polUse') { if (ctx.prop) useProp(ctx.prop); }
  }

  // ---------------------------------------------------------------- driving
  function hopIn() {
    if (POL.driving || !POL.car) return false;
    const car = POL.car;
    if (car.driver && car.driver !== 'me') { say('🚓 Someone is already driving the Police Car!'); return false; }
    if (POL.sitting) standUp();
    POL.driving = true; car.driver = 'me';
    cat.pos.set(car.x, 0, car.z); cat.yaw = car.yaw; cat.vy = 0; cat.grounded = true;
    syncCarSolid();
    say('🚓 Driving the Police Car! Joystick / WASD to drive · 🚨 siren · 🚶 hop out');
    note('hopIn'); sendState(true);
    return true;
  }
  function hopOut() {
    if (!POL.driving) return false;
    const car = POL.car;
    POL.driving = false; car.driver = null;
    const sy = Math.sin(car.yaw), cy = Math.cos(car.yaw);
    const cands = [[-(car.hw + 0.9), 0.4], [car.hw + 0.9, 0.4], [-(car.hw + 0.9), -0.8], [car.hw + 0.9, -0.8], [0, -(car.hl + 1.0)], [0, car.hl + 1.0]];
    let spot = null;
    for (const [lx, lz] of cands) { const x = car.x + lx * cy + lz * sy, z = car.z - lx * sy + lz * cy; if (!blockedPt(x, z, 0.4) && !pointInCar(car, x, z, 0.35)) { spot = [x, z]; break; } }
    if (!spot) spot = [car.x, car.z + car.hl + 1.2];
    cat.pos.set(spot[0], 0, spot[1]); cat.vy = 0; cat.grounded = true;
    syncCarSolid();
    say('🚶 Hopped out of the Police Car!'); note('hopOut'); sendState(true);
    return true;
  }
  let wheelSpin = 0;
  function driveStep(dt) {
    const car = POL.car;
    const i = rawInput();
    const thr = -i.y, steer = i.x;
    let moved = 0;
    if (Math.abs(thr) > 0.12) {
      const dir = thr > 0 ? 1 : -1;
      const nyaw = car.yaw - steer * 1.9 * dt * dir * Math.min(1, Math.abs(thr) * 1.6 + 0.2);
      const step = dir * 7.5 * Math.min(1, Math.abs(thr)) * dt * (dir < 0 ? 0.6 : 1);
      const nx = car.x + Math.sin(nyaw) * step, nz = car.z + Math.cos(nyaw) * step;
      if (!carBlocked(car, nx, nz, nyaw)) { car.x = nx; car.z = nz; car.yaw = nyaw; moved = step; }
      else if (!carBlocked(car, nx, nz, car.yaw)) { car.x = nx; car.z = nz; moved = step; }
      else if (!carBlocked(car, nx, car.z, car.yaw)) { car.x = nx; moved = step * 0.5; }
      else if (!carBlocked(car, car.x, nz, car.yaw)) { car.z = nz; moved = step * 0.5; }
    }
    wheelSpin += moved / 0.4;
    const wantSteer = Math.abs(thr) > 0.12 ? Math.max(-0.34, Math.min(0.34, -steer * 0.34)) : 0;
    const wl = car.obj.userData.wheels;
    if (wl) for (const w of wl) {
      w.rotation.x = wheelSpin;
      if (w.userData && w.userData.steerPivot) w.userData.steerPivot.rotation.y += (wantSteer - w.userData.steerPivot.rotation.y) * Math.min(1, dt * 10);
    }
    car.obj.position.set(car.x, 0, car.z); car.obj.rotation.y = car.yaw;
    cat.pos.set(car.x, 0, car.z); cat.yaw = car.yaw; cat.vy = 0; cat.grounded = true; cat.speed = 0;
    cat.root.position.copy(cat.pos); cat.root.rotation.y = cat.yaw;
  }
  function toggleSiren() {
    POL.siren = !POL.siren; POL.sirenT = 0;
    if (POL.siren) chirp();
    sendState(true);
  }
  function chirp() { tone(620, 0.32, 'sine', 0.05, 260); tone(880, 0.32, 'sine', 0.05, -260, 0.32); }
  function whistle() { tone(2100, 0.12, 'sine', 0.05, 300); tone(2400, 0.16, 'sine', 0.05, -200, 0.13); }

  // ---------------------------------------------------------------- seats / props
  function nearSeat() {
    let best = null, bd = 1.5;
    for (const s of station.seats) { const d = Math.hypot(s.x - cat.pos.x, s.z - cat.pos.z); if (d < bd) { bd = d; best = s; } }
    return best;
  }
  function nearProp() {
    let best = null, bd = 1.8;
    for (const p of station.props) { const d = Math.hypot(p.x - cat.pos.x, p.z - cat.pos.z); if (d < bd) { bd = d; best = p; } }
    return best;
  }
  function sitDown(s) {
    POL.sitting = s; cat.pos.set(s.x, 0.5, s.z); cat.yaw = s.ry; cat.vy = 0;
    say('🪑 Sitting on the ' + s.kind + '! Move or tap Sit to stand up.');
  }
  function standUp() {
    const s = POL.sitting; POL.sitting = null; if (!s) return;
    const fx = Math.sin(s.ry), fz = Math.cos(s.ry);
    let spot = null;
    for (const [ox, oz] of [[fx * 0.9, fz * 0.9], [-fx * 0.9, -fz * 0.9], [fz * 0.9, -fx * 0.9], [-fz * 0.9, fx * 0.9]]) { const x = s.x + ox, z = s.z + oz; if (!blockedPt(x, z, 0.3)) { spot = [x, z]; break; } }
    if (spot) cat.pos.set(spot[0], 0, spot[1]); else cat.pos.y = 0;
  }
  function useProp(p) { say(p.msg); heart(p.x, 1.6, p.z, p.ico); tone(660, 0.12, 'sine', 0.05, 120); }

  // ---------------------------------------------------------------- arrest & jail
  function catcherId(c) {
    if (c.nid) return c.nid;
    if (!c.polId) c.polId = 'lc' + (POL._seq = (POL._seq || 0) + 1);
    return c.polId;
  }
  function findCatcher(id) { return G.CATCH.list.find(c => c.nid === id || c.polId === id) || null; }
  function setCell(open, quiet) {
    POL.cellOpen = !!open;
    if (station.cellCol) station.cellCol.h = POL.cellOpen ? -5 : 3.0;
    if (!quiet) tone(POL.cellOpen ? 520 : 380, 0.18, 'triangle', 0.05, POL.cellOpen ? 120 : -80);
    if (POL.cellOpen && POL.jailed.length) {
      const list = POL.jailed.slice(); POL.jailed.length = 0;
      for (const j of list) releaseCatcher(j.c, 'door');
      say('🚪 The Time-Out Jail door is open! The catcher is free to go.');
    }
    sendJail();
  }
  function toggleCell() { setCell(!POL.cellOpen); }
  function releaseCatcher(c, why) {
    if (!c) return;
    c.polLock = null; c.polJail = false;
    if (c.polBadge) c.polBadge.visible = false;
    if (c.P && c.P.root) { c.P.root.rotation.z = 0; c.P.root.visible = true; if (c.polBarWas !== undefined && c.bar) c.bar.visible = c.polBarWas; }
    const C = PS.cell;
    let sx = (C.doorX0 + C.doorX1) / 2, sz = C.z0 - 2.0;
    if (why === 'remote-car') { sx = c.x; sz = c.z; }
    if (blockedPt(sx, sz, 0.4)) { sx = PS.x; sz = PS.zc; }
    c.x = sx; c.z = sz; c.state = c.role === 'guard' ? 'guard' : 'sneak'; c.t = 2; c.chaseT = 0; c.prey = null;
    if (c.P && c.P.root) { c.P.root.position.set(c.x, 0, c.z); try { G.personAnim(c.P, 'walk'); } catch (e) {} }
    heart(c.x, 2.3, c.z, '😅');
    note('release ' + why);
  }
  function freeCarried(c) {
    try { if (G.catcherCarryingAnimal && G.catcherCarryingAnimal(c) && G.rescueCarriedAnimal) G.rescueCarriedAnimal(c, true); } catch (e) {}
    try { if (G.CATCH.held === c && G.freeCat) G.freeCat('police'); } catch (e) {}
    try { if (c.prey && c.prey.state === 'carried') { const a = c.prey; a.state = a.sister ? 'roam' : 'happy'; a.by = null; c.prey = null; } } catch (e) {}
  }
  function lockCatcher(c, mode) { c.polLock = mode; c.path = null; c.npcRide = null; }
  function nearCatcher(maxD = 3.2) {
    let best = null, bd = maxD;
    for (const c of G.CATCH.list) {
      if (!c || c.polLock || !c.P || !c.P.root || !c.P.root.visible) continue;
      if (c.state === 'exitCenter') continue;
      const d = Math.hypot(c.x - cat.pos.x, c.z - cat.pos.z);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
  function badgeFor(c) {
    if (c.polBadge) return c.polBadge;
    const sp = G.labelSprite('😵 In Time-Out!', 320, 96, '#fff3bf', '#8a3b00');
    sp.position.y = 2.6; c.P.root.add(sp); c.polBadge = sp; return sp;
  }
  function arrestNearest() {
    const c = ctx.catcher || nearCatcher();
    if (!c) return false;
    freeCarried(c);
    whistle();
    const nearStation = inStation(cat.pos.x, cat.pos.z, 6) || Math.hypot(cat.pos.x - PS.x, cat.pos.z - PS.doorZ) < 9;
    heart(c.x, 2.4, c.z, '😵'); heart(c.x + 0.4, 2.8, c.z, '💫'); heart(c.x - 0.3, 2.7, c.z, '⭐');
    if (!POL.driving && nearStation) {
      jailCatcher(c);
      say('⭐ Busted! The catcher goes to the Time-Out Jail Cell!');
    } else {
      if (POL.arrested && POL.arrested !== c) jailCatcher(POL.arrested);
      POL.arrested = c; lockCatcher(c, 'car');
      say(POL.driving ? '⭐ Busted! Drive to the Police Station Jail!' : '⭐ Busted! The catcher rides in the Police Car. Drive to the Police Station Jail!');
    }
    note('arrest ' + catcherId(c));
    sendJail(); sendState(true);
    return true;
  }
  function jailCatcher(c) {
    if (!c) return;
    if (POL.arrested === c) POL.arrested = null;
    if (POL.jailed.some(j => j.c === c)) return;
    lockCatcher(c, 'jail'); c.polJail = true;
    const C = PS.cell;
    const spots = [[C.x0 + 1.3, C.z0 + 2.4], [C.x0 + 2.6, C.z0 + 3.6], [C.x0 + 1.8, C.z0 + 1.4]];
    const sp = spots[POL.jailed.length % spots.length];
    POL.jailed.push({ c, id: catcherId(c), t: 0, spot: sp });
    c.x = sp[0]; c.z = sp[1];
    if (POL.cellOpen) { POL.cellOpen = false; if (station.cellCol) station.cellCol.h = 3.0; }
    badgeFor(c).visible = true;
    if (c.bar) { c.polBarWas = c.bar.visible; c.bar.visible = false; }
    heart(c.x, 2.4, c.z, '😵');
  }
  function nearStationForJail() {
    const car = POL.car;
    const px = POL.driving && car ? car.x : cat.pos.x, pz = POL.driving && car ? car.z : cat.pos.z;
    return inStation(px, pz, 1.0) || (Math.abs(px - PS.x) < 9 && pz > 2.5 && pz < PS.zN + 1);
  }
  function putInJail() {
    if (!POL.arrested) return false;
    const c = POL.arrested;
    jailCatcher(c);
    say('🚓 The catcher is in the Time-Out Jail Cell! 😵');
    try { G.sfx.fanfare && G.sfx.fanfare(); } catch (e) {}
    sendJail(); sendState(true);
    return true;
  }
  function updateArrested(dt) {
    const t = performance.now() / 1000;
    const car = POL.car;
    if (POL.arrested && car) {
      const c = POL.arrested;
      if (!G.CATCH.list.includes(c)) { POL.arrested = null; }
      else {
        const sy = Math.sin(car.yaw), cy = Math.cos(car.yaw);
        c.x = car.x - sy * 1.1; c.z = car.z - cy * 1.1; c.yaw = car.yaw;
        if (c.P && c.P.root) {
          c.P.root.visible = true; c.P.root.position.set(c.x, 0.55, c.z); c.P.root.rotation.y = c.yaw;
          c.P.root.rotation.z = Math.sin(t * 6) * 0.12;
          try { G.personAnim(c.P, 'idle'); G.personUpdate(c.P, dt, false); } catch (e) {}
        }
        badgeFor(c).visible = true;
        if (c.bar && c.bar.visible) { c.polBarWas = true; c.bar.visible = false; }
      }
    }
    for (const j of POL.jailed.slice()) {
      const c = j.c;
      if (!G.CATCH.list.includes(c)) { POL.jailed.splice(POL.jailed.indexOf(j), 1); continue; }
      j.t += dt;
      const pace = Math.sin(j.t * 0.9) * 0.7;
      c.x = j.spot[0] + pace; c.z = j.spot[1];
      c.yaw = Math.cos(j.t * 0.9) > 0 ? Math.PI / 2 : -Math.PI / 2;
      if (c.P && c.P.root) {
        c.P.root.visible = true; c.P.root.position.set(c.x, 0.03, c.z); c.P.root.rotation.y = c.yaw;
        c.P.root.rotation.z = Math.sin(t * 3) * 0.08;
        try { G.personAnim(c.P, Math.abs(Math.cos(j.t * 0.9)) > 0.3 ? 'walk' : 'idle'); G.personUpdate(c.P, dt, true); } catch (e) {}
      }
      badgeFor(c).visible = true;
      if (j.t > 45) {
        POL.jailed.splice(POL.jailed.indexOf(j), 1);
        if (!POL.cellOpen) { POL.cellOpen = true; if (station.cellCol) station.cellCol.h = -5; }
        releaseCatcher(c, 'timeout');
        say('⏰ Time-out over! The catcher walks out and goes back on patrol.');
        setTimeout(() => { if (POL.cellOpen && !POL.jailed.length) { POL.cellOpen = false; if (station.cellCol) station.cellCol.h = 3.0; sendJail(); } }, 4000);
        sendJail();
      }
    }
  }

  // ---------------------------------------------------------------- station + car visuals
  function updateStation(dt) {
    if (!station.root) return;
    const px = cat.pos.x, pz = cat.pos.z;
    let near = Math.hypot(px - PS.x, pz - PS.doorZ) < 3.4;
    if (!near && POL.car && Math.hypot(POL.car.x - PS.x, POL.car.z - PS.doorZ) < 4.2) near = true;
    POL.doorOpen += ((near ? 1 : 0) - POL.doorOpen) * Math.min(1, dt * 5);
    for (const d of station.doors) d.position.x = d.userData.closedX + d.userData.s * POL.doorOpen * (PS.doorHalf - 0.1);
    const cd = station.cellDoor;
    if (cd) { const want = POL.cellOpen ? 1 : 0; POL.cellT += (want - POL.cellT) * Math.min(1, dt * 5); const C = PS.cell; cd.position.x = (C.doorX0 + C.doorX1) / 2 + POL.cellT * (C.doorX1 - C.doorX0 - 0.05); }
    const inside = inStation(px, pz, -0.1);
    station.roof.visible = !inside;
    // Meshy Police Station shell on show: hide the procedural roof slab, parapet and beacons outside (they would poke
    // through the Meshy roof); the interior view (inside) is unchanged.
    if (station.glb) for (const ch of station.roof.children) if (ch !== station.glb) ch.visible = inside;
    const cp = camera.position;
    station.walls.back.visible = !(inside && cp.z > PS.zS - 0.3);
    station.walls.front.visible = !(inside && cp.z < PS.zN + 0.3);
    station.walls.left.visible = !(inside && cp.x < PS.x0 + 0.3);
    station.walls.right.visible = !(inside && cp.x > PS.x1 - 0.3);
    for (const d of station.doors) d.visible = station.walls.front.visible;
    const t = performance.now() / 1000;
    if (station.beacon) { const ph = Math.floor(t * 2.2) % 2; station.beacon.material.emissiveIntensity = ph ? 1.4 : 0.15; station.beacon2.material.emissiveIntensity = ph ? 0.15 : 1.4; }
  }
  function updateCarLights(dt) {
    const car = POL.car; if (!car) return;
    const L = car.obj.userData.lights;
    const on = POL.siren || (!!POL.remoteSiren && !POL.driving);
    if (L) {
      if (on) { const ph = Math.floor(performance.now() / 180) % 2; L.red.emissiveIntensity = ph ? 2.2 : 0.2; L.blue.emissiveIntensity = ph ? 0.2 : 2.2; }
      else { L.red.emissiveIntensity = 0.35; L.blue.emissiveIntensity = 0.35; }
    }
    if (POL.siren && POL.driving) { POL.sirenT -= dt; if (POL.sirenT <= 0) { POL.sirenT = 1.3; chirp(); } }
    if (!POL.driving) { car.obj.position.set(car.x, 0, car.z); car.obj.rotation.y = car.yaw; }
    syncCarSolid();
  }

  // ---------------------------------------------------------------- HUD update
  function updateHud() {
    const playing = G.started() && G.playing();
    ctx = {};
    if (!playing || !POL.built) { bar.classList.add('hidden'); banner.classList.add('hidden'); arrow.classList.add('hidden'); return; }
    const px = cat.pos.x, pz = cat.pos.z;
    if (POL.driving) {
      ctx.jail = !!POL.arrested && nearStationForJail();
      showEl(btnOut, true); showEl(btnSiren, true); showEl(btnJail, ctx.jail);
      showEl(btnDrive, false); showEl(btnArrest, false); showEl(btnCell, false); showEl(btnSit, false); showEl(btnUse, false);
    } else {
      const dc = distToCar(px, pz);
      ctx.drive = POL.on && dc < 2.8 && !(POL.car.driver && POL.car.driver !== 'me');
      ctx.catcher = POL.on && !POL.sitting ? nearCatcher() : null;
      const C = PS.cell;
      ctx.cell = Math.hypot(px - (C.doorX0 + C.doorX1) / 2, pz - C.z0) < 2.8;
      ctx.jail = POL.on && !!POL.arrested && nearStationForJail();
      ctx.seat = POL.on ? (POL.sitting ? POL.sitting : nearSeat()) : null;
      ctx.prop = POL.sitting ? null : nearProp();
      showEl(btnDrive, ctx.drive && !ctx.jail);
      showEl(btnArrest, !!ctx.catcher);
      showEl(btnCell, ctx.cell);
      btnCell.querySelector('.polLbl').textContent = POL.cellOpen ? 'Close Cell' : 'Open Cell';
      showEl(btnJail, ctx.jail);
      showEl(btnSit, !!ctx.seat); btnSit.querySelector('.polLbl').textContent = POL.sitting ? 'Stand Up' : 'Sit';
      showEl(btnUse, !!ctx.prop);
      showEl(btnOut, false); showEl(btnSiren, false);
    }
    const any = [...bar.children].some(b => !b.classList.contains('hidden'));
    bar.classList.toggle('hidden', !any);
    if (POL.arrested && POL.on) {
      banner.classList.remove('hidden');
      banner.textContent = ctx.jail ? '🚓 You are at the Police Station! Tap "Put in Jail Cell"' : '🚓 Drive to Police Station Jail!';
      updateArrow();
    } else { banner.classList.add('hidden'); arrow.classList.add('hidden'); }
  }
  const _pv = new V3();
  function updateArrow() {
    const tx = PS.x, tz = PS.doorZ - 1.5;
    const dx = tx - cat.pos.x, dz = tz - cat.pos.z;
    if (Math.hypot(dx, dz) < 6) { arrow.classList.add('hidden'); return; }
    _pv.set(tx, 1.0, tz).project(camera);
    arrow.classList.remove('hidden');
    const w = window.innerWidth, h = window.innerHeight;
    let sx = (_pv.x * 0.5 + 0.5) * w, sy = (-_pv.y * 0.5 + 0.5) * h;
    if (_pv.z > 1) { sx = w - sx; sy = h - sy; }
    sx = Math.max(50, Math.min(w - 50, sx)); sy = Math.max(90, Math.min(h - 120, sy));
    arrow.style.left = sx + 'px'; arrow.style.top = sy + 'px';
    const ang = Math.atan2(sx - w / 2, -(sy - h / 2));
    arrow.querySelector('.paA').style.transform = 'rotate(' + ang + 'rad)';
  }

  // ---------------------------------------------------------------- multiplayer sync
  function sendEv(ev, p) { try { if (mpOn() && G.MP.sendWorld) G.MP.sendWorld(ev, p); } catch (e) {} }
  function carState() { const car = POL.car; return car ? [+car.x.toFixed(2), +car.z.toFixed(2), +car.yaw.toFixed(3), car.driver === 'me' ? 1 : 0, POL.siren ? 1 : 0] : null; }
  function sendState(force) {
    if (!mpOn() || !POL.car) return;
    const now = performance.now();
    if (!force && now - POL.net.last < 120) return;
    POL.net.last = now;
    if (POL.on || POL.driving || force) sendEv('pol_state', { r: POL.on ? 'police' : 'pet', d: POL.driving ? 1 : 0, car: carState() });
  }
  function jailPayload() { return { open: POL.cellOpen ? 1 : 0, car: POL.arrested ? catcherId(POL.arrested) : null, jail: POL.jailed.map(j => catcherId(j.c)) }; }
  function sendJail() { if (mpOn()) sendEv('pol_jail', jailPayload()); }
  POL.extraState = () => ({ pol: POL.on ? 1 : 0, pold: POL.driving ? 1 : 0, role: POL.on ? 'police' : undefined });
  POL.onEvent = (ev, p) => {
    if (!p || typeof p !== 'object') return;
    if (ev === 'pol_state') {
      const r = G.MP && G.MP.remotes.get(p.pid); if (r) { r.polRole = p.r === 'police'; r.polDriving = p.d === 1; }
      if (Array.isArray(p.car) && POL.car && !POL.driving) {
        const [x, z, yaw, drv, sir] = p.car;
        if (drv === 1) { POL.car.driver = 'remote'; POL.remoteDriver = p.pid; POL.remoteDriverAt = performance.now(); POL.remoteCar = { x, z, yaw }; POL.remoteSiren = sir === 1; }
        else if (POL.remoteDriver === p.pid) { POL.car.driver = null; POL.remoteDriver = null; POL.remoteCar = { x, z, yaw }; POL.remoteSiren = sir === 1; }
      }
    } else if (ev === 'pol_jail') {
      applyJail(p);
    } else if (ev === 'pol_req') {
      sendJail();
      if (POL.car) sendEv('pol_state', { r: POL.on ? 'police' : 'pet', d: POL.driving ? 1 : 0, car: carState() });
    }
  };
  function applyJail(p) {
    if (typeof p.open === 'number') {
      const open = p.open === 1;
      if (open !== POL.cellOpen) { POL.cellOpen = open; if (station.cellCol) station.cellCol.h = open ? -5 : 3.0; }
    }
    const ids = Array.isArray(p.jail) ? p.jail : [];
    const carId = p.car || null;
    if (carId) {
      const c = findCatcher(carId);
      if (c && POL.arrested !== c) { POL.arrested = c; lockCatcher(c, 'car'); }
    } else if (POL.arrested) {
      const c = POL.arrested;
      POL.arrested = null;
      if (!ids.includes(catcherId(c)) && c.polLock === 'car') releaseCatcher(c, 'remote-car');
    }
    for (const id of ids) {
      const c = findCatcher(id);
      if (c && !POL.jailed.some(j => j.c === c)) { if (POL.arrested === c) POL.arrested = null; jailCatcher(c); }
    }
    for (const j of POL.jailed.slice()) {
      if (!ids.includes(j.id) && !ids.includes(catcherId(j.c))) {
        POL.jailed.splice(POL.jailed.indexOf(j), 1);
        releaseCatcher(j.c, POL.cellOpen ? 'door' : 'timeout');
      }
    }
  }
  function updateRemotes(dt) {
    if (!mpOn() || !G.MP) return;
    const car = POL.car;
    if (car && !POL.driving && POL.remoteCar) {
      const rc = POL.remoteCar, f = Math.min(1, dt * 8);
      const ox = car.x, oz = car.z;
      car.x += (rc.x - car.x) * f; car.z += (rc.z - car.z) * f;
      let da = rc.yaw - car.yaw; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2; car.yaw += da * f;
      const mdx = car.x - ox, mdz = car.z - oz;
      const fwd = mdx * Math.sin(car.yaw) + mdz * Math.cos(car.yaw);
      if (Math.abs(fwd) > 1e-4) wheelSpin += fwd / 0.4;
      const rSteer = Math.abs(fwd) > 1e-4 ? Math.max(-0.34, Math.min(0.34, da * 1.2)) : 0;
      const wl = car.obj && car.obj.userData && car.obj.userData.wheels;
      if (wl) for (const w of wl) {
        w.rotation.x = wheelSpin;
        if (w.userData && w.userData.steerPivot) w.userData.steerPivot.rotation.y += (rSteer - w.userData.steerPivot.rotation.y) * Math.min(1, dt * 10);
      }
    }
    if (car && car.driver === 'remote' && POL.remoteDriverAt && performance.now() - POL.remoteDriverAt > 6000) { car.driver = null; POL.remoteDriver = null; }
    for (const r of G.MP.remotes.values()) {
      const isPol = !!r.polRole;
      if (isPol && !r.polPerson) {
        const P = G.makePerson('police_male', 0); P.keep = true;
        scene.remove(P.root); r.root.add(P.root); P.root.position.set(0, 0, 0);
        r.polPerson = P;
      }
      const spd = Math.hypot(r.vx || 0, r.vz || 0);
      if (r.polPerson) {
        r.polPerson.root.visible = isPol && !r.polDriving;
        try { G.personAnim(r.polPerson, spd > 0.3 ? 'walk' : 'idle'); G.personUpdate(r.polPerson, dt, spd > 0.3); } catch (e) {}
      }
      if (isPol && r.catcherModel && r.catcherModel.root.visible) r.catcherModel.root.visible = false;
      if (r.model) {
        if (isPol) r.model.visible = false;
        else if (r._polHid) r.model.visible = true;
      }
      r._polHid = isPol;
    }
  }

  // Only Police belong at the Police Station: NPC Animal Catchers (not in Time-Out Jail), NPC pets / roaming animals
  // and street folk that end up inside the station or on its front steps are gently moved back outside.
  let keepT = 0;
  function pushOut(o, setPos) {
    const x = o.x !== undefined ? o.x : (o.pos ? o.pos.x : undefined), z = o.z !== undefined ? o.z : (o.pos ? o.pos.z : undefined);
    if (x === undefined || z === undefined) return;
    const inside = x > PS.x0 - 0.6 && x < PS.x1 + 0.6 && z > PS.zN - 2.2 && z < PS.zS + 0.6;
    if (!inside) return;
    const nx = Math.max(PS.x0 - 0.6, Math.min(PS.x1 + 0.6, x)), nz = PS.zN - 3.2;
    setPos(nx, nz);
  }
  function keepStationPoliceOnly() {
    if (!POL.built) return;
    try {
      for (const c of (G.CATCH && G.CATCH.list) || []) {
        if (!c || c.polLock || c.polJail) continue;
        pushOut(c, (x, z) => { c.x = x; c.z = z; if (c.P && c.P.root) c.P.root.position.set(x, 0, z); if (c.state === 'guard') c.state = 'leave'; c.prey = null; });
      }
    } catch (e) {}
    try {
      const lists = [];
      if (Array.isArray(G.npcs)) lists.push(G.npcs);
      if (G.ROAM && Array.isArray(G.ROAM.list)) lists.push(G.ROAM.list);
      for (const L of lists) for (const n of L) {
        if (!n || !n.pos || n.pos.y > 0.6) continue;
        if (n.state === 'pcHeld' || n.state === 'pcCargo' || n.carried || n.caught) continue;
        pushOut(n, (x, z) => { n.pos.x = x; n.pos.z = z; if (n.root) { n.root.position.x = x; n.root.position.z = z; } if (n.tx !== undefined) { n.tx = x; n.tz = z; } });
      }
    } catch (e) {}
  }
  POL.keepStationPoliceOnly = keepStationPoliceOnly;

  // ---------------------------------------------------------------- main update
  let wasStarted = false, reqSent = false;
  POL.update = function (dt) {
    if (!G.started()) return;
    if (!wasStarted) { wasStarted = true; buildStation(); buildCar(); applyRole(); }
    if (typeof window.__playRole === 'function' && window.__playRole() !== 'police') POL.want = false;
    if (POL.want !== POL.on) applyRole();
    if (!POL.on && POL.person && POL.person.root.visible) POL.person.root.visible = false;
    updateStation(dt);
    updateCarLights(dt);
    updateArrested(dt);
    if (POL.sitting) {
      const i = rawInput();
      if (Math.hypot(i.x, i.y) > 0.5) standUp();
      else { const s = POL.sitting; cat.pos.set(s.x, 0.5, s.z); cat.yaw = s.ry; }
    }
    if (POL.on) {
      refreshVisual();
      if (POL.person) {
        const m = Math.hypot(rawInput().x, rawInput().y);
        const moving = !POL.sitting && !POL.driving && m > 0.12;
        try { G.personAnim(POL.person, moving ? (m > 0.85 ? 'run' : 'walk') : 'idle'); G.personUpdate(POL.person, dt, moving); } catch (e) {}
      }
    }
    updateRemotes(dt);
    keepStationPoliceOnly(dt);
    updateHud();
    if (mpOn()) {
      if (!reqSent) { reqSent = true; setTimeout(() => sendEv('pol_req', {}), 1500); }
      if (POL.driving || POL.on) sendState(false);
    } else reqSent = false;
  };

  // driving replaces normal player movement entirely (manual only)
  {
    const _uc = G.getUpdateCat();
    G.setUpdateCat(function (dt) {
      if (POL.driving) { driveStep(dt); return; }
      const r = _uc.apply(this, arguments);
      if (POL.on) refreshVisual();
      return r;
    });
  }
  // NPC catchers never scoop a Police Officer
  {
    const _c = G.getCatchPlayer();
    G.setCatchPlayer(function (c) { if (POL.on) { if (c) { c.state = c.role === 'guard' ? 'guard' : 'leave'; c.t = 3; } return; } return _c.apply(this, arguments); });
  }

  Object.assign(POL, {
    PS, PARK, setWant, applyRole, hopIn, hopOut, toggleSiren, arrestNearest, putInJail, toggleCell, setCell, sitDown, standUp, nearCatcher, catcherId,
    state() {
      const car = POL.car;
      return {
        on: POL.on, want: POL.want, built: POL.built, driving: POL.driving, siren: POL.siren, cellOpen: POL.cellOpen,
        arrested: POL.arrested ? catcherId(POL.arrested) : null,
        jailed: POL.jailed.map(j => ({ id: j.id, x: +j.c.x.toFixed(2), z: +j.c.z.toFixed(2), t: +j.t.toFixed(1) })),
        car: car ? { x: +car.x.toFixed(3), z: +car.z.toFixed(3), yaw: +car.yaw.toFixed(3), driver: car.driver } : null,
        pos: [+cat.pos.x.toFixed(3), +cat.pos.y.toFixed(3), +cat.pos.z.toFixed(3)],
        inside: inStation(cat.pos.x, cat.pos.z), inCell: inCell(cat.pos.x, cat.pos.z),
        sitting: POL.sitting ? POL.sitting.kind : null,
        catchers: G.CATCH.list.map(c => ({ id: catcherId(c), x: +c.x.toFixed(2), z: +c.z.toFixed(2), state: c.state, lock: c.polLock || null })),
        buttons: [...bar.querySelectorAll('button')].filter(b => !b.classList.contains('hidden') && !bar.classList.contains('hidden')).map(b => b.id),
        banner: banner.classList.contains('hidden') ? null : banner.textContent,
        personVisible: !!(POL.person && POL.person.root.visible), log: POL.log.slice(-12),
      };
    },
  });
  return POL;
}
