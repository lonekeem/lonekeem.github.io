// Cat House open world: street, park, town, woods + Cat Town (tree house, mansion), obstacle course,
// fish pond, yarn hunt, map travel and a minimap. Big Meshy models stream in when you get close.
// Collision for the big models is a voxel grid built from their triangles at load time, so cats can walk
// on every floor, step up stairs and ramps, and are stopped by walls.

export function createWorld(ctx) {
  const { THREE, scene } = ctx;
  const W = { ready: false, structs: [], coins: [], yarns: [], fish: [], pads: [], hoops: [], movers: [], slides: [], ride: null, course: { on: false, t: 0, best: null }, visited: {}, areaLoads: {} };

  // ------------------------------------------------------------------ layout (meters; -z is "up" on screen)
  const HOME = { x0: -9.6, x1: 9.6, z0: -5.6, z1: 15.6 };
  const BOUNDS = { x0: -74, x1: 68, z0: -62, z1: 22 };
  const ST = { z0: -16, z1: -10 };                 // street (asphalt), sidewalks either side
  const PARK = { x0: -18, x1: 18, z0: -54, z1: -20, cx: 0, cz: -36 };
  const TOWN = { x0: 24, x1: 64, z0: -50, z1: -20, cx: 44, cz: -34 };
  const WOODS = { x0: -72, x1: -22, z0: -60, z1: 0, cx: -46, cz: -32 };
  const CATTOWN = { cx: -46, cz: -36, r: 17 };
  const POND = { x: -9, z: -38, r: 4.2 };
  const TOWER = { x: 10, z: -46 };
  const TREEHOUSE = { url: 'assets/world/treehouse.glb', x: -57, z: -38, height: 8.4 };
  const MANSION = { url: 'assets/world/mansion.glb', x: -39.5, z: -42, height: 14.5 };
  const TOWER_M = { url: 'assets/world/tower.glb', x: TOWER.x, z: TOWER.z, height: 5.6 };
  W.layout = { HOME, BOUNDS, ST, PARK, TOWN, WOODS, CATTOWN, POND, TOWER, TREEHOUSE, MANSION };

  W.places = [
    { id: 'home', icon: '🏠', label: 'Home', x: 0, z: 9, area: 'home' },
    { id: 'park', icon: '🌳', label: 'Park', x: -2, z: -23, area: 'park' },
    { id: 'pond', icon: '🎣', label: 'Pond', x: POND.x + 1, z: POND.z + POND.r + 1.6, area: 'park' },
    { id: 'course', icon: '🏁', label: 'Obstacles', x: 3, z: -22.2, area: 'park' },
    { id: 'town', icon: '🏘️', label: 'Town', x: TOWN.cx, z: TOWN.cz + 5, area: 'town' },
    { id: 'cattown', icon: '🐾', label: 'Cat Town', x: CATTOWN.cx + 2, z: CATTOWN.cz + 13, area: 'cattown' },
    { id: 'treehouse', icon: '🛖', label: 'Tree House', x: TREEHOUSE.x, z: TREEHOUSE.z + 5.2, area: 'cattown' },
    { id: 'mansion', icon: '🏰', label: 'Mansion', x: MANSION.x, z: MANSION.z + 7.4, area: 'cattown' },
  ];

  // ------------------------------------------------------------------ static colliders (spatial hash)
  const HC = 4, hash = new Map();
  const hk = (i, k) => i * 100003 + k;
  function addSolid(x0, x1, z0, z1, h = 3) {
    const c = { x0, x1, z0, z1, h };
    for (let i = Math.floor(x0 / HC); i <= Math.floor(x1 / HC); i++) for (let k = Math.floor(z0 / HC); k <= Math.floor(z1 / HC); k++) {
      const key = hk(i, k); if (!hash.has(key)) hash.set(key, []); hash.get(key).push(c);
    }
    return c;
  }
  const addSolidC = (x, z, hx, hz, h = 3) => addSolid(x - hx, x + hx, z - hz, z + hz, h);
  const circles = [];   // pond etc: {x,z,r}
  function hashHit(x, z, y, r) {
    const i = Math.floor(x / HC), k = Math.floor(z / HC);
    for (let di = -1; di <= 1; di++) for (let dk = -1; dk <= 1; dk++) {
      const L = hash.get(hk(i + di, k + dk)); if (!L) continue;
      for (const c of L) if (y < c.h && x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r) return c;
    }
    for (const c of circles) if (y < (c.h ?? 0.5) && Math.hypot(x - c.x, z - c.z) < c.r + r) return c;
    return null;
  }

  // ------------------------------------------------------------------ voxel structures
  const VC = 0.1, STEP = 0.32, BODY = 0.46;
  function voxelize(root) {
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const x0 = box.min.x - VC, y0 = Math.min(0, box.min.y) - VC, z0 = box.min.z - VC;
    const nx = Math.ceil((box.max.x - x0) / VC) + 2, ny = Math.ceil((box.max.y - y0) / VC) + 2, nz = Math.ceil((box.max.z - z0) / VC) + 2;
    const g = new Uint8Array(nx * ny * nz);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    root.traverse(m => {
      if (!m.isMesh) return;
      const pos = m.geometry.attributes.position, idx = m.geometry.index, mw = m.matrixWorld;
      const tri = idx ? idx.count / 3 : pos.count / 3;
      const P = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) { a.fromBufferAttribute(pos, i).applyMatrix4(mw); P[i * 3] = a.x; P[i * 3 + 1] = a.y; P[i * 3 + 2] = a.z; }
      for (let t = 0; t < tri; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        a.set(P[i0 * 3], P[i0 * 3 + 1], P[i0 * 3 + 2]); b.set(P[i1 * 3], P[i1 * 3 + 1], P[i1 * 3 + 2]); c.set(P[i2 * 3], P[i2 * 3 + 1], P[i2 * 3 + 2]);
        const e = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
        const n = Math.max(1, Math.ceil(e / (VC * 0.6)));
        for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) {
          const fu = u / n, fv = v / n, fw = 1 - fu - fv;
          const px = a.x * fw + b.x * fu + c.x * fv, py = a.y * fw + b.y * fu + c.y * fv, pz = a.z * fw + b.z * fu + c.z * fv;
          const i = Math.floor((px - x0) / VC), j = Math.floor((py - y0) / VC), k = Math.floor((pz - z0) / VC);
          if (i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz) g[(j * nz + k) * nx + i] = 1;
        }
      }
    });
    return { g, x0, y0, z0, nx, ny, nz, box };
  }
  function vSolid(V, i, j, k) { return i >= 0 && j >= 0 && k >= 0 && i < V.nx && j < V.ny && k < V.nz && V.g[(j * V.nz + k) * V.nx + i] === 1; }
  function structAt(x, z) {
    for (const s of W.structs) { const B = s.V.box; if (x > B.min.x - 0.6 && x < B.max.x + 0.6 && z > B.min.z - 0.6 && z < B.max.z + 0.6) return s; }
    return null;
  }
  // highest surface under (x,z) that is at most "up" above the feet
  function vGround(V, x, z, y, up) {
    const i = Math.floor((x - V.x0) / VC), k = Math.floor((z - V.z0) / VC);
    let j = Math.floor((y + up - V.y0) / VC);
    if (j >= V.ny) j = V.ny - 1;
    for (; j >= 0; j--) if (vSolid(V, i, j, k)) return V.y0 + (j + 1) * VC;
    return 0;
  }
  function vBand(V, x, z, y0, y1, r) {
    const j0 = Math.floor((y0 - V.y0) / VC), j1 = Math.floor((y1 - V.y0) / VC);
    const rr = r * 0.85;
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
      if (dx * dx + dz * dz > 5) continue;
      const i = Math.floor((x + dx * rr / 2 - V.x0) / VC), k = Math.floor((z + dz * rr / 2 - V.z0) / VC);
      for (let j = Math.max(0, j0); j <= j1; j++) if (vSolid(V, i, j, k)) return true;
    }
    return false;
  }
  W.groundAt = function (x, z, y, airborne = false) {
    const s = structAt(x, z); if (!s) return 0;
    const up = airborne ? 0.04 : STEP;
    let h = 0;
    for (const [dx, dz] of [[0, 0], [0.1, 0], [-0.1, 0], [0, 0.1], [0, -0.1]]) h = Math.max(h, vGround(s.V, x + dx, z + dz, y, up));
    return h;
  };
  W.inStruct = (x, z) => !!structAt(x, z);
  // free space above y at (x,z) (for keeping the camera under the next floor)
  W.headroom = function (x, z, y, max = 6) {
    const s = structAt(x, z); if (!s) return max; const V = s.V;
    const i = Math.floor((x - V.x0) / VC), k = Math.floor((z - V.z0) / VC);
    const j0 = Math.floor((y + 0.6 - V.y0) / VC), j1 = Math.floor((y + max - V.y0) / VC);
    for (let j = j0; j <= j1; j++) if (vSolid(V, i, j, k) || vSolid(V, i + 1, j, k) || vSolid(V, i, j, k + 1)) return V.y0 + j * VC - y;
    return max;
  };
  // how far (0..1) you can go from a to b before hitting a big model (voxel march), for the camera
  W.rayFree = function (ax, ay, az, bx, by, bz) {
    const s = structAt(ax, az); if (!s) return 1; const V = s.V;
    const L = Math.hypot(bx - ax, by - ay, bz - az), n = Math.ceil(L / (VC * 0.8));
    for (let q = 2; q <= n; q++) { const t = q / n; const x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t;
      if (vSolid(V, Math.floor((x - V.x0) / VC), Math.floor((y - V.y0) / VC), Math.floor((z - V.z0) / VC))) return Math.max(Math.min(1, 1.3 / L), (q - 3) / n); }
    return 1;
  };
  W.ceilingAt = function (x, z, y) { const s = structAt(x, z); return !!s && vBand(s.V, x, z, y + 0.36, y + 0.52, 0.12); };
  W.blockAt = function (x, z, y, r = 0.3) {
    if (x < BOUNDS.x0 + r || x > BOUNDS.x1 - r || z < BOUNDS.z0 + r || z > BOUNDS.z1 - r) return true;
    if (hashHit(x, z, y, r)) return true;
    const s = structAt(x, z);
    if (s && vBand(s.V, x, z, y + STEP + 0.02, y + BODY, r)) return true;
    return false;
  };
  W.inHome = (x, z) => x > HOME.x0 && x < HOME.x1 && z > HOME.z0 && z < HOME.z1;
  W.isAway = () => { const c = ctx.getCat(); return !W.inHome(c.pos.x, c.pos.z); };
  W.areaOf = (x, z) => {
    if (W.inHome(x, z)) return 'home';
    if (Math.hypot(x - CATTOWN.cx, z - CATTOWN.cz) < CATTOWN.r + 3) return 'cattown';
    if (x > WOODS.x0 && x < WOODS.x1 && z > WOODS.z0 && z < WOODS.z1) return 'woods';
    if (x > PARK.x0 - 2 && x < PARK.x1 + 2 && z > PARK.z0 && z < PARK.z1 + 1) return 'park';
    if (x > TOWN.x0 - 2 && x < TOWN.x1 && z > TOWN.z0 && z < TOWN.z1 + 1) return 'town';
    if (z > ST.z0 - 1 && z < ST.z1 + 1) return 'street';
    return 'street';
  };

  // ------------------------------------------------------------------ helpers
  const groups = {};
  function grp(id, cx, cz, r) { const g = new THREE.Group(); g.name = 'area_' + id; g.userData = { cx, cz, r }; scene.add(g); groups[id] = g; return g; }
  const matCache = {};
  const mat = (color, o = {}) => { const k = color + JSON.stringify(o); return matCache[k] || (matCache[k] = new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.85, metalness: 0, ...o.extra })); };
  function box(parent, x, y, z, sx, sy, sz, color, o = {}) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), o.material || mat(color));
    m.position.set(x, y + sy / 2, z); m.castShadow = o.shadow !== false; m.receiveShadow = true; parent.add(m); return m;
  }
  function plane(parent, x, z, w, d, material, y = 0) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; parent.add(m); return m;
  }
  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function emojiTex(e, bg = null, size = 128) {
    return canvasTex(size, size, (g, w, h) => {
      if (bg) { g.fillStyle = bg; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 4, 0, Math.PI * 2); g.fill(); g.lineWidth = 8; g.strokeStyle = '#fff'; g.stroke(); }
      g.font = Math.floor(w * 0.6) + 'px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, w / 2, h / 2 + w * 0.04);
    });
  }
  function signPost(parent, x, z, emoji, label, ry = 0, color = '#ffe9b8') {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g);
    box(g, 0, 0, 0, 0.12, 1.6, 0.12, '#8a5a2b');
    const t = canvasTex(256, 128, (c, w, h) => {
      c.fillStyle = color; c.fillRect(0, 0, w, h); c.lineWidth = 10; c.strokeStyle = '#8a5a2b'; c.strokeRect(5, 5, w - 10, h - 10);
      c.font = '64px serif'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(emoji, 14, h / 2 + 4);
      c.fillStyle = '#5a3b1a'; c.font = 'bold 40px sans-serif'; c.fillText(label, 92, h / 2 + 2);
    });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide }));
    s.position.set(0, 1.6, 0.07); g.add(s);
    addSolidC(x, z, 0.12, 0.12, 2);
    return g;
  }

  // instanced kit models (trees in the woods are thousands of triangles, drawn in a handful of calls)
  async function instance(parent, url, list, scale = 3, collide = 0.35) {
    const gltf = await ctx.load(url);
    const src = gltf.scene; src.updateMatrixWorld(true);
    const parts = []; src.traverse(m => { if (m.isMesh) parts.push(m); });
    const bb = new THREE.Box3().setFromObject(src);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    for (const p of parts) {
      const im = new THREE.InstancedMesh(p.geometry, p.material, list.length);
      list.forEach((t, i) => {
        const s = (t.s ?? 1) * scale;
        Q.setFromAxisAngle(Y, t.ry ?? 0); S.set(s, s, s); P.set(t.x, -bb.min.y * s, t.z);
        M.compose(P, Q, S).multiply(p.matrixWorld); im.setMatrixAt(i, M);
      });
      im.castShadow = list.length < 40; im.receiveShadow = false; im.frustumCulled = false;
      parent.add(im);
    }
    if (collide) for (const t of list) addSolidC(t.x, t.z, collide * (t.s ?? 1), collide * (t.s ?? 1), 4);
  }
  const rnd = (() => { let s = 7; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; })();

  // ------------------------------------------------------------------ build the light parts (fast, at start)
  W.build = async function () {
    const TEX = ctx.TEX;
    // big ground
    const g0 = grp('ground', 0, -20, 200);
    const grass = TEX.grass ? TEX.grass.clone() : null; if (grass) { grass.repeat.set(36, 18); grass.needsUpdate = true; }
    plane(g0, -3, -20, 150, 90, new THREE.MeshStandardMaterial({ map: grass, color: '#d8f0b0', roughness: 0.95 }), -0.03);
    const woodsMat = new THREE.MeshStandardMaterial({ map: grass, color: '#7fa86a', roughness: 1 });
    plane(g0, (WOODS.x0 + WOODS.x1) / 2, (WOODS.z0 + WOODS.z1) / 2, WOODS.x1 - WOODS.x0, WOODS.z1 - WOODS.z0, woodsMat, -0.025);
    // street + sidewalks
    const gs = grp('street', 0, (ST.z0 + ST.z1) / 2, 75);
    const asphalt = canvasTex(512, 64, (g, w, h) => { g.fillStyle = '#6d6f78'; g.fillRect(0, 0, w, h); g.fillStyle = '#f7f1c9'; for (let x = 10; x < w; x += 64) g.fillRect(x, h / 2 - 3, 34, 6); });
    asphalt.wrapS = THREE.RepeatWrapping; asphalt.repeat.set(14, 1);
    plane(gs, -3, (ST.z0 + ST.z1) / 2, 142, ST.z1 - ST.z0, new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.9 }), -0.012);
    plane(gs, -3, ST.z1 + 0.7, 142, 1.4, mat('#e7e2d6'), -0.008);
    plane(gs, -3, ST.z0 - 0.7, 142, 1.4, mat('#e7e2d6'), -0.008);
    // path from the side gates of the yard around the house to the street
    const dirt = mat('#d9c29a');
    for (const sx of [-1, 1]) {
      plane(gs, sx * 11, 1, 2.2, 22, dirt, -0.006);
      plane(gs, sx * 10, 10, 2.4, 2.2, dirt, -0.006);
    }
    // crosswalk to the park
    for (let i = 0; i < 6; i++) plane(gs, -2.5 + i * 1.0, (ST.z0 + ST.z1) / 2, 0.55, ST.z1 - ST.z0 - 0.4, mat('#ffffff'), -0.004);
    // a few street lamps (no cars: it is a quiet cat street)
    for (let x = -60; x <= 60; x += 15) { box(gs, x, 0, ST.z1 + 1.1, 0.14, 3.2, 0.14, '#4d5361'); const l = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffe08a', emissiveIntensity: 0.7 })); l.position.set(x, 3.3, ST.z1 + 1.1); gs.add(l); addSolidC(x, ST.z1 + 1.1, 0.1, 0.1, 3); }
    // neighbour houses on our side of the street
    for (const [x, z, col, roof] of [[-24, 2, '#f6d6c8', '#c86b5a'], [24, 2, '#d8e8f6', '#5a7fc8'], [-38, 2, '#fff0c4', '#b88a3a'], [38, 2, '#e4f6d8', '#5aa86b'], [52, 2, '#f6e0f0', '#a85a96']]) house(gs, x, z, 8, 7, 4.2, col, roof, null, Math.PI);
    signPost(gs, -10.6, 12.2, '🗺️', 'Explore', 0);
    signPost(gs, 10.6, 12.2, '🗺️', 'Explore', 0);

    buildPark(); buildTown(); await buildWoods(); buildCatTownLight();
    W.ready = true;
  };

  function house(parent, x, z, w, d, h, wall, roof, shop = null, ry = 0) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g);
    const face = canvasTex(256, 128, (c, cw, ch) => {
      c.fillStyle = wall; c.fillRect(0, 0, cw, ch);
      c.fillStyle = '#ffffff'; c.strokeStyle = '#8a6a4a'; c.lineWidth = 4;
      for (const wx of [30, 186]) { c.fillStyle = '#bfe6ff'; c.fillRect(wx, 30, 40, 36); c.strokeRect(wx, 30, 40, 36); c.beginPath(); c.moveTo(wx + 20, 30); c.lineTo(wx + 20, 66); c.stroke(); }
      c.fillStyle = shop ? '#ffffff' : '#a86a3a'; c.fillRect(108, 52, 40, 76); c.strokeRect(108, 52, 40, 76);
      if (shop) { c.fillStyle = '#bfe6ff'; c.fillRect(112, 58, 32, 40); }
    });
    const side = canvasTex(128, 128, (c, cw, ch) => { c.fillStyle = wall; c.fillRect(0, 0, cw, ch); c.fillStyle = '#bfe6ff'; c.fillRect(44, 34, 40, 36); c.strokeStyle = '#8a6a4a'; c.lineWidth = 4; c.strokeRect(44, 34, 40, 36); });
    const mf = new THREE.MeshStandardMaterial({ map: face, roughness: 0.9 }), ms = new THREE.MeshStandardMaterial({ map: side, roughness: 0.9 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [ms, ms, mat(wall), mat(wall), mf, ms]);
    body.position.y = h / 2; body.castShadow = true; body.receiveShadow = true; g.add(body);
    const rf = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, h * 0.55, 4), mat(roof));
    rf.rotation.y = Math.PI / 4; rf.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d)); rf.position.y = h + h * 0.27; rf.castShadow = true; g.add(rf);
    if (shop) {
      const aw = canvasTex(128, 32, (c, cw, ch) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#ffffff' : shop.color; c.fillRect(i * 16, 0, 16, ch); } });
      const a = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.12, 1.2), new THREE.MeshStandardMaterial({ map: aw })); a.position.set(0, h * 0.62, d / 2 + 0.55); a.rotation.x = 0.25; g.add(a);
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.0), new THREE.MeshStandardMaterial({ map: canvasTex(256, 100, (c, cw, ch) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, cw, ch); c.lineWidth = 8; c.strokeStyle = shop.color; c.strokeRect(4, 4, cw - 8, ch - 8); c.font = '64px serif'; c.textBaseline = 'middle'; c.fillText(shop.icon, 12, ch / 2 + 4); c.fillStyle = '#5a3b1a'; c.font = 'bold 36px sans-serif'; c.fillText(shop.label, 88, ch / 2 + 2); }) }));
      sg.position.set(0, h * 0.86, d / 2 + 0.02); g.add(sg);
    }
    // collider in world space (rotation is 0 or PI here so the box stays axis aligned)
    addSolidC(x, z, w / 2, d / 2, h + 2);
    return g;
  }

  function buildPark() {
    const gp = grp('park', PARK.cx, PARK.cz, 30);
    const path = mat('#e6d3ad');
    plane(gp, -2, -23, 3, 6, path, -0.006);
    plane(gp, 0, -27, 26, 2.4, path, -0.006);
    plane(gp, -9, -31, 2.4, 9, path, -0.006);
    // low hedges around the park (gaps for the paths)
    for (const [x0, x1, z] of [[-18, -4, -19.6], [0.5, 18, -19.6], [-18, 18, -54]]) { box(gp, (x0 + x1) / 2, 0, z, x1 - x0, 0.7, 0.8, '#5f9a4c'); addSolid(x0, x1, z - 0.4, z + 0.4, 0.7); }
    for (const x of [-18, 18]) { box(gp, x, 0, -37, 0.8, 0.7, 34, '#5f9a4c'); addSolid(x - 0.4, x + 0.4, -54, -20, 0.7); }
    // benches
    for (const [x, z, ry] of [[-14, -27, 0], [14, -27, 0], [-14, -46, Math.PI]]) bench(gp, x, z, ry);
    // pond
    buildPond(gp);
    // trees around the edge
    const t = []; for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; const x = (i % 2 ? -16 : 16) + (rnd() - 0.5) * 2, z = -22 - i * 2.2; t.push({ x: x, z, s: 0.9 + rnd() * 0.4, ry: rnd() * 6 }); }
    W._parkTrees = t;
    instance(gp, ctx.N('tree_oak'), t, 3.0, 0.35);
    // flowers
    const fl = []; for (let i = 0; i < 30; i++) fl.push({ x: -16 + rnd() * 32, z: -21 - rnd() * 4, s: 1 + rnd() * 0.6, ry: rnd() * 6 });
    instance(gp, ctx.N('flower_purpleB'), fl.slice(0, 15), 2.2, 0); instance(gp, ctx.N('flower_yellowB'), fl.slice(15), 2.2, 0);
    signPost(gp, -4, -20.6, '🌳', 'Park', 0, '#e6ffd6');
    buildCourse(gp);
  }
  function bench(parent, x, z, ry) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g);
    box(g, 0, 0.42, 0, 1.8, 0.1, 0.55, '#b9783e'); box(g, 0, 0.55, -0.27, 1.8, 0.45, 0.08, '#b9783e');
    for (const sx of [-0.8, 0.8]) box(g, sx, 0, 0, 0.1, 0.42, 0.5, '#4d5361');
    ctx.colliders.push({ x0: x - 0.9, x1: x + 0.9, z0: z - 0.3, z1: z + 0.3, h: 0.52, top: true, kind: 'bench' });
  }

  // ------------------------------------------------------------------ fish pond (boop the jumping fish, kid-safe)
  function buildPond(parent) {
    const w = new THREE.Mesh(new THREE.CircleGeometry(POND.r, 40), new THREE.MeshStandardMaterial({ color: '#4fb3e8', roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.88 }));
    w.rotation.x = -Math.PI / 2; w.position.set(POND.x, 0.02, POND.z); parent.add(w); W.pondWater = w;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(POND.r + 0.15, 0.28, 8, 40), mat('#b8b2a6')); rim.rotation.x = -Math.PI / 2; rim.position.set(POND.x, 0.05, POND.z); parent.add(rim);
    circles.push({ x: POND.x, z: POND.z, r: POND.r - 0.1, h: 9 });
    for (let i = 0; i < 6; i++) {
      const lily = new THREE.Mesh(new THREE.CircleGeometry(0.4 + rnd() * 0.2, 16, 0.3, Math.PI * 1.8), mat('#5fae55'));
      lily.rotation.x = -Math.PI / 2; const a = rnd() * 6.28, rr = rnd() * (POND.r - 1); lily.position.set(POND.x + Math.cos(a) * rr, 0.04, POND.z + Math.sin(a) * rr); parent.add(lily);
    }
    const fishMat = new THREE.MeshStandardMaterial({ color: '#ff9a3c', roughness: 0.5 });
    for (let i = 0; i < 5; i++) {
      const f = new THREE.Group();
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), fishMat); b.scale.set(1, 0.7, 1.8); f.add(b);
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.2, 4), fishMat); t.rotation.x = Math.PI / 2; t.position.z = -0.34; f.add(t);
      parent.add(f);
      W.fish.push({ obj: f, a: rnd() * 6.28, r: 1 + rnd() * (POND.r - 1.8), sp: 0.3 + rnd() * 0.4, jump: 0 });
    }
    signPost(parent, POND.x + POND.r + 1.4, POND.z + 2.4, '🎣', 'Pond', -0.4, '#d6f0ff');
  }

  // ------------------------------------------------------------------ obstacle course (in-game pieces + the climbing tower)
  function buildCourse(parent) {
    const gc = new THREE.Group(); parent.add(gc);
    const C = ctx.colliders;
    const top = (x, z, hx, hz, h, kind = 'course') => { const c = { x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, h, top: true, kind }; C.push(c); return c; };
    // start arch
    arch(gc, 3, -24, '#ff7aa8', '🏁 GO!'); W.course.start = { x: 3, z: -24 };
    // stepping posts
    [[3, -26.4, 0.35], [3.9, -27.6, 0.6], [3, -28.8, 0.85], [2.1, -30.0, 0.6]].forEach(([x, z, h], i) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, h, 18), mat(['#ffcf5a', '#7ad3ff', '#ff9ac8', '#9be37a'][i])); m.position.set(x, h / 2, z); m.castShadow = true; m.receiveShadow = true; gc.add(m);
      top(x, z, 0.4, 0.4, h);
    });
    // balance beam
    box(gc, 3, 0, -33, 0.38, 0.5, 4.2, '#b9783e'); top(3, -33, 0.19, 2.1, 0.5, 'beam');
    for (const z of [-31, -35]) box(gc, 3, 0, z, 0.6, 0.5, 0.3, '#8a5a2b');
    // hoops to jump through
    for (const [x, z] of [[3, -37], [5.5, -38.2]]) {
      const h = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.08, 8, 32), new THREE.MeshStandardMaterial({ color: '#ff5fa2', emissive: '#ff5fa2', emissiveIntensity: 0.25 }));
      h.position.set(x, 0.95, z); h.rotation.y = Math.atan2(1, 0); gc.add(h);
      for (const s of [-1, 1]) box(gc, x + s * 0.85, 0, z, 0.08, 1.7, 0.08, '#ffffff');
      addSolidC(x + 0.85, z, 0.06, 0.06, 2); addSolidC(x - 0.85, z, 0.06, 0.06, 2);
      W.hoops.push({ x, z, y: 0.95, obj: h, got: false });
    }
    // jump pads -> high platforms
    pad(gc, 7, -38.5, { x: 8.6, z: -40.4, h: 1.5 });
    const p1 = box(gc, 8.6, 0, -40.4, 1.6, 1.5, 1.6, '#7ad3ff'); top(8.6, -40.4, 0.8, 0.8, 1.5);
    // moving platform between the high platform and the tower base step
    const mp = box(gc, 6.2, 1.2, -42.4, 1.4, 0.25, 1.4, '#ffcf5a');
    const mc = top(6.2, -42.4, 0.7, 0.7, 1.45, 'mover');
    W.movers.push({ obj: mp, col: mc, x: 6.2, z: -42.4, ax: 0, az: 1, amp: 1.6, sp: 0.7, t: 0, dx: 0, dz: 0, hx: 0.7, hz: 0.7, y: 1.2 });
    pad(gc, 6.2, -45.5, null, 8.0);
    // coins along the way
    for (const [x, z, y] of [[3, -26.4, 0.9], [3.9, -27.6, 1.15], [3, -28.8, 1.4], [3, -32, 1.0], [3, -34, 1.0], [3, -37, 0.95], [5.5, -38.2, 0.95], [8.6, -40.4, 2.0], [6.2, -42.4, 1.9]]) coin(gc, x, z, y, 'course');
    // finish flag at the slide exit is placed when the tower loads
  }
  function arch(parent, x, z, color, text) {
    for (const s of [-1, 1]) { box(parent, x + s * 1.3, 0, z, 0.18, 2.4, 0.18, color); addSolidC(x + s * 1.3, z, 0.1, 0.1, 3); }
    const t = canvasTex(256, 64, (c, w, h) => { c.fillStyle = color; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = 'bold 40px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h / 2 + 2); });
    const b = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.5, 0.18), [mat(color), mat(color), mat(color), mat(color), new THREE.MeshStandardMaterial({ map: t }), new THREE.MeshStandardMaterial({ map: t })]);
    b.position.set(x, 2.45, z); parent.add(b);
  }
  function pad(parent, x, z, to, vy = 7.5) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, 0.08, 24), new THREE.MeshStandardMaterial({ color: '#9b6bff', emissive: '#9b6bff', emissiveIntensity: 0.45 }));
    m.position.set(x, 0.04, z); parent.add(m);
    const ico = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), new THREE.MeshBasicMaterial({ map: emojiTex('🐾'), transparent: true, depthWrite: false }));
    ico.rotation.x = -Math.PI / 2; ico.position.set(x, 0.09, z); parent.add(ico);
    W.pads.push({ x, z, y: 0, to, vy, obj: m, cool: 0 });
  }
  const coinGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.06, 20); coinGeo.rotateX(Math.PI / 2);
  const coinMat = new THREE.MeshStandardMaterial({ color: '#ffd23f', emissive: '#ffb800', emissiveIntensity: 0.35, metalness: 0.4, roughness: 0.35 });
  function coin(parent, x, z, y, group = 'free') {
    const m = new THREE.Mesh(coinGeo, coinMat); m.position.set(x, y, z); parent.add(m);
    W.coins.push({ x, z, y, obj: m, group, got: false });
  }

  // ------------------------------------------------------------------ town
  function buildTown() {
    const gt = grp('town', TOWN.cx, TOWN.cz, 30);
    plane(gt, TOWN.cx, TOWN.cz, 26, 20, new THREE.MeshStandardMaterial({ map: canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#efe2c8'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d8c6a4'; c.lineWidth = 3; for (let i = 0; i < w; i += 32) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); } }), roughness: 0.9 }), -0.006);
    plane(gt, TOWN.cx, -19, 3, 4, mat('#efe2c8'), -0.006);
    const shops = [
      { icon: '🐟', label: 'Fish', color: '#4fa8e8' }, { icon: '🧶', label: 'Yarn', color: '#ff7aa8' }, { icon: '🧁', label: 'Bakery', color: '#f2a93b' },
      { icon: '🧸', label: 'Toys', color: '#9b6bff' }, { icon: '☕', label: 'Cafe', color: '#8a5a2b' }, { icon: '🌸', label: 'Flowers', color: '#5aa86b' },
    ];
    // two rows of shops facing the plaza
    shops.slice(0, 3).forEach((s, i) => house(gt, TOWN.cx - 10 + i * 10, TOWN.cz - 13, 7, 6, 4.4, ['#fff0dc', '#ffe4ee', '#fff6d6'][i], ['#c86b5a', '#a85a96', '#c8963a'][i], s, 0));
    shops.slice(3).forEach((s, i) => house(gt, TOWN.cx + 16, TOWN.cz - 7 + i * 7.5, 6, 6, 4.0, ['#e8f0ff', '#f6ead8', '#e4f6d8'][i], ['#5a7fc8', '#8a5a2b', '#5aa86b'][i], s, -Math.PI / 2 * 0));
    for (const [x, z, col, roof] of [[TOWN.cx - 16, TOWN.cz - 4, '#f6d6c8', '#c86b5a'], [TOWN.cx - 16, TOWN.cz + 5, '#fff0c4', '#b88a3a']]) house(gt, x, z, 6, 6, 4, col, roof, null, 0);
    // fountain
    const f = new THREE.Group(); f.position.set(TOWN.cx, 0, TOWN.cz); gt.add(f);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.3, 0.6, 28), mat('#d8d2c4')); base.position.y = 0.3; f.add(base);
    const water = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 1.95, 0.05, 28), new THREE.MeshStandardMaterial({ color: '#6cc4f0', roughness: 0.1, transparent: true, opacity: 0.9 })); water.position.y = 0.56; f.add(water);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 1.6, 12), mat('#d8d2c4')); col.position.y = 1.1; f.add(col);
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.7, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#d8d2c4')); bowl.rotation.x = Math.PI; bowl.position.y = 1.95; f.add(bowl);
    W.fountain = { obj: f, drops: [] };
    ctx.colliders.push({ x0: TOWN.cx - 2.1, x1: TOWN.cx + 2.1, z0: TOWN.cz - 2.1, z1: TOWN.cz + 2.1, h: 0.6, top: true, kind: 'fountain' });
    addSolidC(TOWN.cx, TOWN.cz, 0.4, 0.4, 3);
    for (const [x, z] of [[TOWN.cx - 6, TOWN.cz + 6], [TOWN.cx + 6, TOWN.cz + 6]]) bench(gt, x, z, Math.PI);
    signPost(gt, TOWN.cx - 4, -20.4, '🏘️', 'Town', 0, '#fff0dc');
    coin(gt, TOWN.cx, TOWN.cz + 3, 0.5); coin(gt, TOWN.cx - 3, TOWN.cz + 3, 0.5); coin(gt, TOWN.cx + 3, TOWN.cz + 3, 0.5);
  }

  // ------------------------------------------------------------------ woods (instanced trees) + Cat Town clearing
  async function buildWoods() {
    const gw = grp('woods', WOODS.cx, WOODS.cz, 40);
    const dirt = mat('#cdb38a');
    plane(gw, -24, -13, 4, 6, dirt, -0.006);
    plane(gw, -30, -22, 3, 18, dirt, -0.006);
    plane(gw, -36, -24, 12, 3, dirt, -0.006);
    const trees = { tree_pineTallA: [], tree_cone_dark: [], tree_fat: [], tree_detailed: [] };
    const keys = Object.keys(trees);
    for (let i = 0; i < 230; i++) {
      const x = WOODS.x0 + 1 + rnd() * (WOODS.x1 - WOODS.x0 - 2), z = WOODS.z0 + 1 + rnd() * (WOODS.z1 - WOODS.z0 - 2);
      if (Math.hypot(x - CATTOWN.cx, z - CATTOWN.cz) < CATTOWN.r + 1.5) continue;
      if (x > -33 && z > -27 && z < -8) continue;                 // keep the path clear
      if (Math.abs(x + 30) < 2.5 && z > -31) continue;
      if (z > ST.z0 - 2.5 && z < ST.z1 + 2.5) continue;
      trees[keys[i % keys.length]].push({ x, z, s: 0.8 + rnd() * 0.5, ry: rnd() * 6.28 });
    }
    // a ring of trees along the far edges of the world (the world feels big, but there is a soft edge)
    for (let x = BOUNDS.x0; x <= BOUNDS.x1; x += 4) { trees.tree_pineTallA.push({ x, z: BOUNDS.z0 + 1, s: 1 }); }
    for (let z = BOUNDS.z0 + 4; z <= BOUNDS.z1; z += 4) { trees.tree_pineTallA.push({ x: BOUNDS.x0 + 1, z, s: 1 }); trees.tree_cone_dark.push({ x: BOUNDS.x1 - 1, z, s: 1 }); }
    await Promise.all(keys.map(k => instance(gw, ctx.N(k), trees[k], k === 'tree_pineTallA' ? 3.2 : 3.6, 0.3)));
    const deco = []; for (let i = 0; i < 40; i++) { const x = WOODS.x0 + 2 + rnd() * 46, z = WOODS.z0 + 2 + rnd() * 56; if (Math.hypot(x - CATTOWN.cx, z - CATTOWN.cz) < CATTOWN.r) continue; deco.push({ x, z, s: 1 + rnd(), ry: rnd() * 6 }); }
    instance(gw, ctx.N('mushroom_redGroup'), deco.slice(0, 20), 2.0, 0);
    instance(gw, ctx.N('stump_round'), deco.slice(20, 30), 2.2, 0.3);
    instance(gw, ctx.N('log'), deco.slice(30), 2.2, 0);
    signPost(gw, -26, -17.5, '🐾', 'Cat Town', 0.5, '#ffe9b8');
    signPost(gw, -31.5, -28.5, '🌲', 'Woods', 0, '#e6ffd6');
  }
  function buildCatTownLight() {
    const g = grp('cattown', CATTOWN.cx, CATTOWN.cz, 22);
    const clearing = new THREE.Mesh(new THREE.CircleGeometry(CATTOWN.r, 48), new THREE.MeshStandardMaterial({ color: '#c8e6a0', roughness: 1 }));
    clearing.rotation.x = -Math.PI / 2; clearing.position.set(CATTOWN.cx, -0.02, CATTOWN.cz); clearing.receiveShadow = true; g.add(clearing);
    // paw-print stepping stones
    for (let i = 0; i < 9; i++) { const x = -36 - i * 1.2, z = -25 - i * 0.9; const s = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), mat('#f3e6cf')); s.rotation.x = -Math.PI / 2; s.position.set(x, -0.005, z); g.add(s); }
    // cat mats, beds and cardboard boxes around a campfire circle (no fire, just cozy logs and lanterns)
    const mats = [['#ff9ac8', -48, -27], ['#7ad3ff', -45.5, -26.5], ['#ffcf5a', -43, -27.2], ['#9be37a', -50, -29], ['#c9a3ff', -41, -28.8]];
    for (const [c, x, z] of mats) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.06, 24), mat(c)); m.position.set(x, 0.03, z); m.receiveShadow = true; g.add(m); }
    W.catMats = mats.map(([c, x, z]) => ({ x, z, h: 0.06 }));
    ctx.place(ctx.N('campfire_logs'), -46, -30.5, { s: 2.2, parent: g });
    addSolidC(-46, -30.5, 0.5, 0.5, 0.6);
    for (const [x, z] of [[-35, -30], [-52, -26], [-36, -48], [-60, -30]]) { box(g, x, 0, z, 0.1, 1.6, 0.1, '#5a3b1a'); const l = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), new THREE.MeshStandardMaterial({ color: '#fff0b0', emissive: '#ffc94a', emissiveIntensity: 0.9 })); l.position.set(x, 1.75, z); g.add(l); addSolidC(x, z, 0.08, 0.08, 2); }
    for (const [x, z, ry] of [[-33.5, -33, 0.4], [-33, -36, -0.2]]) ctx.place(ctx.F('cardboardBoxOpen'), x, z, { s: 1.6, ry, parent: g }).then(m => { const b = m.userData.box; ctx.colliders.push({ x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z, h: b.max.y, top: true, kind: 'box' }); });
    // ball pit + slide tower for the mansion (in-game pieces: the model's own slide and ball pit are not usable)
    buildBallPit(g, -30.2, -34.8);
  }
  function buildBallPit(parent, x, z) {
    const w = 3.4, d = 3.4, h = 0.42;
    const C = ctx.colliders;
    for (const [cx, cz, hx, hz] of [[x, z - d / 2, w / 2 + 0.12, 0.12], [x, z + d / 2, w / 2 + 0.12, 0.12], [x - w / 2, z, 0.12, d / 2], [x + w / 2, z, 0.12, d / 2]]) {
      box(parent, cx, 0, cz, hx * 2, h, hz * 2, '#5fc4ff');
      C.push({ x0: cx - hx, x1: cx + hx, z0: cz - hz, z1: cz + hz, h, top: true, kind: 'pitRim' });
    }
    const n = 260, geo = new THREE.SphereGeometry(0.12, 10, 8);
    const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.4 }), n);
    const cols = ['#ff5f7a', '#ffd23f', '#5fc4ff', '#7ee07a', '#c58bff'].map(c => new THREE.Color(c));
    const balls = [];
    const M = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const b = { x: x - w / 2 + 0.2 + rnd() * (w - 0.4), z: z - d / 2 + 0.2 + rnd() * (d - 0.4), y: 0.1 + rnd() * 0.25, vy: 0 };
      balls.push(b); M.makeTranslation(b.x, b.y, b.z); im.setMatrixAt(i, M); im.setColorAt(i, cols[i % cols.length]);
    }
    im.frustumCulled = false; parent.add(im);
    W.ballPit = { x, z, w, d, im, balls };
    // slide tower: stairs up to a deck, then a curvy slide that lands in the ball pit
    const sx = x + 4.2, sz = z + 0.4;
    for (let i = 0; i < 6; i++) {
      const hh = 0.35 * (i + 1); const zz = sz + 2.2 - i * 0.45;
      box(parent, sx + 0.9, 0, zz, 1.0, hh, 0.45, i % 2 ? '#ffcf5a' : '#ff9ac8');
      C.push({ x0: sx + 0.4, x1: sx + 1.4, z0: zz - 0.22, z1: zz + 0.22, h: hh, top: true, kind: 'stairs' });
    }
    box(parent, sx, 0, sz - 0.4, 1.8, 2.1, 1.6, '#7ad3ff');
    C.push({ x0: sx - 0.9, x1: sx + 0.9, z0: sz - 1.2, z1: sz + 0.4, h: 2.1, top: true, kind: 'deck' });
    const pts = [[sx - 0.6, 2.15, sz - 0.4], [sx - 1.4, 1.9, sz - 0.2], [sx - 2.0, 1.4, sz + 0.6], [sx - 2.6, 0.95, sz + 0.2], [sx - 3.2, 0.55, sz - 0.6], [x + 0.6, 0.3, z]].map(p => new THREE.Vector3(...p));
    addSlide(parent, pts, '#ff7aa8', 'pit');
  }
  // tube-ish open slide along a curve + path-following ride
  function addSlide(parent, pts, color, id) {
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    if (parent) {
      const geo = new THREE.TubeGeometry(curve, 60, 0.42, 10, false);
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.35, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }));
      m.castShadow = true; m.receiveShadow = true; parent.add(m);
      m.position.y = -0.3;
    }
    const s = { id, curve, len: curve.getLength(), start: pts[0], end: pts[pts.length - 1] };
    W.slides.push(s);
    return s;
  }

  // ------------------------------------------------------------------ yarn hunt (8 hidden yarn balls)
  const yarnTex = canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#ff7aa8'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffd1e3'; g.lineWidth = 3; for (let i = -64; i < 128; i += 9) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 40, h); g.stroke(); } });
  function yarn(x, z, y = null) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), new THREE.MeshStandardMaterial({ map: yarnTex, roughness: 0.9 }));
    scene.add(m);
    const o = { x, z, y, obj: m, got: false }; W.yarns.push(o);
    if (y == null) o.pending = true; else m.position.set(x, y + 0.22, z);
    return o;
  }
  W.placeYarns = function () {
    yarn(-14, -27.5, 0.52);                 // park bench
    yarn(POND.x - POND.r - 1, POND.z, 0);   // pond side
    yarn(TOWN.cx + 1.2, TOWN.cz + 1.6, 0.6); // fountain edge
    yarn(TOWN.cx + 12, TOWN.cz + 9, 0);      // town corner
    yarn(-60, -12, 0);                        // deep woods
    yarn(-43, -27.5, 0.06);                   // cat town mats
    yarn(TREEHOUSE.x + 0.8, TREEHOUSE.z + 1, null);   // inside the tree house (placed on its floor when it loads)
    yarn(MANSION.x - 3, MANSION.z + 1.5, null);      // inside the mansion
  };

  // ------------------------------------------------------------------ streamed big models
  async function placeBig(S, parent) {
    const g = await ctx.load(S.url);
    const m = g.scene.clone(true);
    m.updateMatrixWorld(true);
    const b0 = new THREE.Box3().setFromObject(m);
    const s = S.height / (b0.max.y - b0.min.y);
    m.scale.setScalar(s); m.rotation.y = S.ry || 0; m.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(m), c = b.getCenter(new THREE.Vector3());
    m.position.x += S.x - c.x; m.position.z += S.z - c.z; m.position.y -= b.min.y;
    m.traverse(n => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; if (n.material) { n.material.side = THREE.DoubleSide; } } });
    parent.add(m); m.updateMatrixWorld(true);
    const t0 = performance.now();
    const V = voxelize(m);
    const st = { id: S.url, obj: m, V, ms: Math.round(performance.now() - t0) };
    W.structs.push(st);
    return st;
  }
  // surface heights (tops of floors) in a column, bottom to top
  function floorsAt(V, x, z) {
    const i = Math.floor((x - V.x0) / VC), k = Math.floor((z - V.z0) / VC), out = [];
    for (let j = 0; j < V.ny - 1; j++) if (vSolid(V, i, j, k) && !vSolid(V, i, j + 1, k) && !vSolid(V, i, j + 2, k) && !vSolid(V, i, j + 3, k)) out.push(+(V.y0 + (j + 1) * VC).toFixed(2));
    return out;
  }
  W.floorsAt = (x, z) => { const s = structAt(x, z); return s ? floorsAt(s.V, x, z) : []; };
  W.loadArea = function (id, onProgress) {
    if (W.areaLoads[id]) return W.areaLoads[id];
    let p;
    if (id === 'cattown') p = (async () => {
      const g = groups.cattown;
      const th = await placeBig(TREEHOUSE, g); onProgress && onProgress(0.5);
      const ma = await placeBig(MANSION, g); onProgress && onProgress(0.9);
      await furnishTreeHouse(th); placePendingYarns();
      W.cattownLoaded = true;
    })();
    else if (id === 'park') p = (async () => {
      const tw = await placeBig(TOWER_M, groups.park); onProgress && onProgress(0.9);
      setupTowerSlide(tw);
      W.parkLoaded = true;
    })();
    else p = Promise.resolve();
    W.areaLoads[id] = p.catch(e => { console.warn('area load failed', id, e); });
    return W.areaLoads[id];
  };
  function placePendingYarns() {
    for (const y of W.yarns) if (y.pending) {
      const fl = W.floorsAt(y.x, y.z); const h = fl.length > 1 ? fl[1] : (fl[0] || 0);
      y.y = h; y.pending = false; y.obj.position.set(y.x, h + 0.22, y.z);
    }
  }
  // tree house: a big TV and lots of cat mats on the middle floor so everyone can watch
  async function furnishTreeHouse(st) {
    const B = st.V.box, cx = (B.min.x + B.max.x) / 2, cz = (B.min.z + B.max.z) / 2;
    // find the middle floor: the surface closest to 40% of the height, near the centre of the open side
    let best = null;
    for (const dz of [0, 0.6, -0.6, 1.2]) for (const dx of [0, 0.8, -0.8, 1.6, -1.6]) {
      for (const h of floorsAt(st.V, cx + dx, cz + dz)) if (h > 1.5 && h < B.max.y * 0.7) { const sc = Math.abs(h - B.max.y * 0.38); if (!best || sc < best.sc) best = { h, sc, x: cx + dx, z: cz + dz }; }
    }
    if (!best) return;
    W.tvFloor = best.h;
    // back wall on that floor
    let bz = best.z; for (let z = best.z; z > B.min.z; z -= 0.1) { if (vBand(st.V, best.x, z, best.h + 0.4, best.h + 0.9, 0.05)) { bz = z; break; } }
    const tv = await ctx.place(ctx.F('televisionModern'), best.x, bz + 0.45, { s: 3.2, y: best.h, parent: groups.cattown });
    W.tv = tv;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.85), new THREE.MeshBasicMaterial({ map: tvTexture() }));
    const tb = tv.userData.box; scr.position.set(best.x, (tb.min.y + tb.max.y) / 2 + 0.12, tb.max.z + 0.02); groups.cattown.add(scr); W.tvScreen = scr;
    const cols = ['#ff9ac8', '#7ad3ff', '#ffcf5a', '#9be37a', '#c9a3ff', '#ffb36b'];
    W.tvMats = [];
    let i = 0;
    for (const dz of [1.6, 2.6]) for (const dx of [-1.4, -0.45, 0.5, 1.45]) {
      const x = best.x + dx, z = bz + dz; const g = W.groundAt(x, z, best.h + 0.1);
      if (Math.abs(g - best.h) > 0.25) continue;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.42, 0.05, 20), mat(cols[i++ % cols.length])); m.position.set(x, best.h + 0.03, z); groups.cattown.add(m);
      W.tvMats.push({ x, z, h: best.h + 0.05 });
    }
  }
  function tvTexture() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 144; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    W._tv = { c, g: c.getContext('2d'), t, k: 0 };
    drawTv(0); return t;
  }
  function drawTv(time) {
    const T = W._tv; if (!T) return; const g = T.g;
    g.fillStyle = '#9fdcff'; g.fillRect(0, 0, 256, 144); g.fillStyle = '#7ccf6a'; g.fillRect(0, 100, 256, 44);
    g.font = '40px serif'; g.textBaseline = 'middle';
    const x = (time * 60) % 320 - 40; g.fillText('🐭', x, 112); g.fillText('🦋', 256 - ((time * 40) % 300), 40 + Math.sin(time * 3) * 12); g.fillText('☀️', 200, 26);
    T.t.needsUpdate = true;
  }
  // the climbing tower's spiral slide: path points measured on the model (in its own 0..1 frame), snapped to the voxel surface
  function setupTowerSlide(st) {
    const B = st.V.box, W2 = B.max.x - B.min.x, D2 = B.max.z - B.min.z, H2 = B.max.y - B.min.y;
    const P = (u, v, w) => new THREE.Vector3(B.min.x + u * W2, B.min.y + w * H2, B.min.z + v * D2);
    // u: 0 left..1 right, v: 0 back..1 front, w: height
    const raw = [P(0.7, 0.28, 0.74), P(0.86, 0.32, 0.66), P(0.95, 0.55, 0.55), P(0.82, 0.8, 0.45), P(0.62, 0.9, 0.36), P(0.5, 0.75, 0.27), P(0.62, 0.55, 0.2), P(0.82, 0.62, 0.12), P(0.9, 0.86, 0.05), P(0.86, 1.05, 0.0)];
    const pts = raw.map((p, i) => { const g = vGround(st.V, p.x, p.z, p.y + 0.5, 0); const y = i === raw.length - 1 ? 0 : (g > 0.2 && Math.abs(g - p.y) < 0.9 ? g : p.y); return new THREE.Vector3(p.x, y + 0.06, p.z); });
    for (let i = 1; i < pts.length; i++) pts[i].y = Math.min(pts[i].y, pts[i - 1].y - 0.05);
    pts[pts.length - 1].y = 0;
    W.towerSlide = addSlide(null, pts, '#3fd0c0', 'tower');
    // finish flag where the slide ends
    const e = pts[pts.length - 1];
    arch(groups.park, e.x + 0.4, e.z + 1.6, '#5aa86b', '🏆 DONE');
    W.course.finish = { x: e.x + 0.4, z: e.z + 1.6 };
    coin(groups.park, pts[0].x, pts[0].z, pts[0].y + 0.4, 'course');
  }

  // ------------------------------------------------------------------ travel
  W.placeById = id => W.places.find(p => p.id === id);
  W.travel = async function (id, hooks = {}) {
    const p = W.placeById(id); if (!p) return;
    const need = p.area === 'cattown' && !W.cattownLoaded ? 'cattown' : p.area === 'park' && !W.parkLoaded ? 'park' : null;
    if (need) { hooks.loading && hooks.loading(true); await W.loadArea(need, f => hooks.progress && hooks.progress(f)); hooks.loading && hooks.loading(false); }
    const c = ctx.getCat();
    let x = p.x, z = p.z; const y = W.groundAt(x, z, 0.1);
    c.pos.set(x, y, z); c.vy = 0; c.grounded = true; c.yaw = Math.PI;
    let i = 0;
    for (const n of ctx.getNpcs()) { if (!n.model) continue; const a = Math.PI * (0.6 + 0.4 * i++); const nx = x + Math.sin(a) * 1.3, nz = z + Math.cos(a) * 1.3; n.pos.set(nx, W.groundAt(nx, nz, 0.1), nz); n.hop = null; if (n.task) { n.task = null; n.phase = 'think'; n.t = 0.6; } }
    W.visited[p.area] = true;
  };

  // ------------------------------------------------------------------ per-frame
  let tvT = 0, cullT = 0;
  W.update = function (dt, hooks) {
    const c = ctx.getCat(); const t = performance.now() / 1000;
    // stream areas when you walk close
    if (!W.cattownLoaded && Math.hypot(c.pos.x - CATTOWN.cx, c.pos.z - CATTOWN.cz) < 42) W.loadArea('cattown');
    if (!W.parkLoaded && Math.hypot(c.pos.x - TOWER.x, c.pos.z - TOWER.z) < 34) W.loadArea('park');
    // cull far areas
    cullT -= dt;
    if (cullT <= 0) {
      cullT = 0.4;
      const inHouse = ctx.inHouse && ctx.inHouse();
      for (const g of Object.values(groups)) { const u = g.userData; if (u.r >= 150) continue; g.visible = !inHouse && Math.hypot(c.pos.x - u.cx, c.pos.z - u.cz) < u.r + 48; }
      const a = W.areaOf(c.pos.x, c.pos.z); if (a !== W.area) { W.area = a; W.visited[a] = true; hooks.areaChanged && hooks.areaChanged(a); }
    }
    // fish swim, sometimes jump
    for (const f of W.fish) {
      f.a += f.sp * dt; const x = POND.x + Math.cos(f.a) * f.r, z = POND.z + Math.sin(f.a) * f.r;
      if (f.jump > 0) f.jump -= dt;
      const jy = f.jump > 0 ? Math.sin((1 - f.jump / 0.9) * Math.PI) * 1.0 : 0;
      f.obj.position.set(x, -0.02 + jy, z); f.obj.rotation.y = -f.a; f.obj.rotation.x = f.jump > 0 ? -0.6 + (1 - f.jump / 0.9) * 1.2 : 0;
      if (f.jump <= 0 && Math.random() < dt * 0.04) f.jump = 0.9;
    }
    // coins + yarn + hoops spin and collect
    for (const k of W.coins) if (!k.got) {
      k.obj.rotation.y += dt * 3;
      if (Math.hypot(c.pos.x - k.x, c.pos.z - k.z) < 0.65 && Math.abs(c.pos.y + 0.3 - k.y) < 0.8) { k.got = true; k.obj.visible = false; hooks.coin(1, k); }
    }
    for (const y of W.yarns) if (!y.got && !y.pending) {
      y.obj.rotation.y += dt; y.obj.position.y = y.y + 0.22 + Math.sin(t * 2 + y.x) * 0.04;
      if (Math.hypot(c.pos.x - y.x, c.pos.z - y.z) < 0.7 && Math.abs(c.pos.y - y.y) < 0.8) { y.got = true; y.obj.visible = false; hooks.yarn(y); }
    }
    for (const h of W.hoops) {
      h.obj.rotation.z += dt * 0.6;
      if (!h.got && Math.hypot(c.pos.x - h.x, c.pos.z - h.z) < 0.55 && c.pos.y + 0.3 > 0.3 && c.pos.y < 1.5) { h.got = true; hooks.coin(2, h); hooks.sparkle && hooks.sparkle(h.x, h.y, h.z, '✨'); }
    }
    // moving platforms carry whoever stands on them
    for (const m of W.movers) {
      m.t += dt * m.sp; const off = Math.sin(m.t) * m.amp;
      const nx = m.x + m.ax * off, nz = m.z + m.az * off; m.dx = nx - m.obj.position.x; m.dz = nz - m.obj.position.z;
      m.obj.position.x = nx; m.obj.position.z = nz;
      m.col.x0 = nx - m.hx; m.col.x1 = nx + m.hx; m.col.z0 = nz - m.hz; m.col.z1 = nz + m.hz;
      for (const a of [c, ...ctx.getNpcs()]) if (a.pos && Math.abs(a.pos.y - m.col.h) < 0.08 && a.pos.x > m.col.x0 - 0.1 && a.pos.x < m.col.x1 + 0.1 && a.pos.z > m.col.z0 - 0.1 && a.pos.z < m.col.z1 + 0.1) { a.pos.x += m.dx; a.pos.z += m.dz; }
    }
    // jump pads
    for (const p of W.pads) {
      p.cool -= dt; p.obj.material.emissiveIntensity = 0.35 + Math.sin(t * 5) * 0.2;
      if (p.cool <= 0 && c.grounded && c.pos.y < 0.15 && Math.hypot(c.pos.x - p.x, c.pos.z - p.z) < 0.55) { p.cool = 1; hooks.pad(p); }
    }
    // ball pit wiggle around cats
    if (W.ballPit && groups.cattown.visible) {
      const bp = W.ballPit; let any = false; const M = new THREE.Matrix4();
      const who = [c, ...ctx.getNpcs()].filter(a => a.pos && Math.abs(a.pos.x - bp.x) < bp.w / 2 && Math.abs(a.pos.z - bp.z) < bp.d / 2);
      if (who.length) bp.balls.forEach((b, i) => {
        for (const a of who) { const d = Math.hypot(a.pos.x - b.x, a.pos.z - b.z); if (d < 0.5 && b.vy === 0) b.vy = 1.4 + Math.random(); }
        if (b.vy !== 0 || b.y > 0.36) { b.vy -= 9 * dt; b.y += b.vy * dt; if (b.y < 0.12) { b.y = 0.12 + Math.random() * 0.2; b.vy = 0; } M.makeTranslation(b.x, b.y, b.z); bp.im.setMatrixAt(i, M); any = true; }
      });
      if (any) bp.im.instanceMatrix.needsUpdate = true;
    }
    // TV cartoon
    tvT -= dt; if (tvT <= 0 && W._tv && groups.cattown.visible) { tvT = 0.12; drawTv(t); }
    // obstacle course timer
    const C = W.course;
    if (C.start && !C.on && Math.hypot(c.pos.x - C.start.x, c.pos.z - C.start.z) < 1.0) { C.on = true; C.t = 0; for (const k of W.coins) if (k.group === 'course' && k.got) { k.got = false; k.obj.visible = true; } for (const h of W.hoops) h.got = false; hooks.course('start'); }
    if (C.on) { C.t += dt; if (C.finish && Math.hypot(c.pos.x - C.finish.x, c.pos.z - C.finish.z) < 1.2) { C.on = false; C.best = C.best == null ? C.t : Math.min(C.best, C.t); hooks.course('finish', C.t); } if (C.on && (C.t > 300 || W.area !== 'park')) { C.on = false; hooks.course('quit'); } }
  };

  // ------------------------------------------------------------------ slides (player + sisters)
  W.slideNear = function (a) {
    for (const s of W.slides) if (Math.hypot(a.pos.x - s.start.x, a.pos.z - s.start.z) < 0.75 && Math.abs(a.pos.y - (s.start.y - 0.06)) < 0.6) return s;
    return null;
  };
  W.startRide = function (a, s) { a.ride = { s, u: 0, v: 1.2 }; };
  W.updateRide = function (a, dt) {
    const r = a.ride; if (!r) return false;
    const p0 = r.s.curve.getPointAt(Math.min(1, r.u)), tan = r.s.curve.getTangentAt(Math.min(1, r.u));
    r.v = Math.min(6.5, r.v + (-tan.y * 14 - 0.6) * dt);
    r.v = Math.max(1.6, r.v);
    r.u += r.v * dt / r.s.len;
    a.pos.set(p0.x, p0.y - 0.05, p0.z); a.yaw = Math.atan2(tan.x, tan.z);
    if (r.u >= 1) { a.ride = null; const e = r.s.end; a.pos.set(e.x + tan.x * 0.4, Math.max(0, e.y - 0.3) , e.z + tan.z * 0.4); return 'done'; }
    return true;
  };

  // ------------------------------------------------------------------ world context action (pond)
  W.context = function (a) {
    const dp = Math.hypot(a.pos.x - POND.x, a.pos.z - POND.z);
    if (dp < POND.r + 1.6 && a.pos.y < 0.3) return { kind: 'fish', ico: '🐟', fx: '🎣', x: POND.x + (a.pos.x - POND.x) / dp * (POND.r - 0.5), z: POND.z + (a.pos.z - POND.z) / dp * (POND.r - 0.5), y: 0.05 };
    const s = W.slideNear(a); if (s) return { kind: 'slide', ico: '🛝', fx: '💨', x: s.start.x, z: s.start.z, y: s.start.y, slide: s };
    return null;
  };
  W.fishAt = function (x, z) {
    let best = null, bd = 1e9;
    for (const f of W.fish) { const d = Math.hypot(f.obj.position.x - x, f.obj.position.z - z); if (d < bd) { bd = d; best = f; } }
    if (best) best.jump = 0.9;
    return best;
  };

  // ------------------------------------------------------------------ minimap
  W.drawMinimap = function (cv, npcs) {
    const g = cv.getContext('2d'), w = cv.width, h = cv.height, c = ctx.getCat();
    const R = 26, s = w / (R * 2);
    g.clearRect(0, 0, w, h);
    g.save(); g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#cfeaa8'; g.fillRect(0, 0, w, h);
    const X = x => w / 2 + (x - c.pos.x) * s, Z = z => h / 2 + (z - c.pos.z) * s;
    const rect = (x0, x1, z0, z1, col) => { g.fillStyle = col; g.fillRect(X(x0), Z(z0), (x1 - x0) * s, (z1 - z0) * s); };
    rect(WOODS.x0, WOODS.x1, WOODS.z0, WOODS.z1, '#6f9a5c');
    rect(-80, 80, ST.z0, ST.z1, '#8d8f98');
    rect(TOWN.cx - 13, TOWN.cx + 13, TOWN.cz - 10, TOWN.cz + 10, '#efe2c8');
    rect(-7, 7, -5, 5, '#e8c9a0'); rect(-9, 9, 5, 15, '#a8d878');
    g.fillStyle = '#4fb3e8'; g.beginPath(); g.arc(X(POND.x), Z(POND.z), POND.r * s, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#c8e6a0'; g.beginPath(); g.arc(X(CATTOWN.cx), Z(CATTOWN.cz), CATTOWN.r * s, 0, Math.PI * 2); g.fill();
    g.font = '13px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const p of W.places) if (p.id !== 'course') g.fillText(p.icon, X(p.x), Z(p.z));
    g.fillStyle = '#ffffff';
    for (const n of npcs) if (n.model) { g.beginPath(); g.arc(X(n.pos.x), Z(n.pos.z), 3, 0, Math.PI * 2); g.fill(); }
    g.restore();
    // player arrow in the middle
    g.save(); g.translate(w / 2, h / 2); g.rotate(-c.yaw + Math.PI);
    g.fillStyle = '#ff4fa3'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -8); g.lineTo(6, 6); g.lineTo(0, 3); g.lineTo(-6, 6); g.closePath(); g.fill(); g.stroke(); g.restore();
    g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2); g.stroke();
  };
  return W;
}
