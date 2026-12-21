// Cat House open world: street, park, town, woods + Cat Town (tree house, mansion), obstacle course,
// fish pond, yarn hunt, map travel and a minimap. Big Meshy models stream in when you get close.
// Collision for the big models is a voxel grid built from their triangles at load time, so cats can walk
// on every floor, step up stairs and ramps, and are stopped by walls.

import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { TH, buildGiantTreehouse, updateGiantTreehouse } from './treehouse.js?v=20261218d';
export function createWorld(ctx) {
  const { THREE, scene } = ctx;
  const W = { ready: false, structs: [], coins: [], yarns: [], fish: [], pads: [], hoops: [], movers: [], slides: [], ride: null, course: { on: false, t: 0, best: null }, visited: {}, areaLoads: {} };

  // ------------------------------------------------------------------ layout (meters; -z is "up" on screen)
  // ------------------------------------------------------------------ layout (meters; -z is "up" on screen)
  // About 270 m x 184 m now (was 142 m x 84 m). After the Quiet's first two chapters are a 96 m x 366 m strip.
  const HOME = { x0: -9.6, x1: 9.6, z0: -5.6, z1: 15.6 };
  const BOUNDS = { x0: -140, x1: 136, z0: -160, z1: 24 };
  const ST = { z0: -16, z1: -10 };                 // street (asphalt), sidewalks either side
  const PARK = { x0: -18, x1: 18, z0: -54, z1: -20, cx: 0, cz: -36 };
  const ROW = { x0: 21, x1: 59, z0: -34, z1: -19, cx: 40, cz: -27 };       // houses you can walk into
  const TOWN = { x0: 62, x1: 126, z0: -80, z1: -19, cx: 93, cz: -46 };
  const MEADOW = { x0: -26, x1: 56, z0: -100, z1: -58, cx: 15, cz: -79 };
  const LAKE = { cx: 2, cz: -126, rx: 26, rz: 14 };
  const WOODS = { x0: -138, x1: -26, z0: -158, z1: -19, cx: -82, cz: -88 };
  const CATTOWN = { cx: -100, cz: -112, r: 17 };
  const CAMP = { x: -56, z: -44 };
  const POND = { x: -9, z: -38, r: 4.2 };
  const TOWER = { x: 10, z: -46 };
  const TREEHOUSE = { url: 'assets/world/treehouse.glb', x: CATTOWN.cx - 11, z: CATTOWN.cz - 2, height: 8.4 };
  const MANSION = { url: 'assets/world/mansion.glb', x: CATTOWN.cx + 6.5, z: CATTOWN.cz - 6, height: 14.5 };
  const TOWER_M = { url: 'assets/world/tower.glb', x: TOWER.x, z: TOWER.z, height: 5.6 };
  // dirt trails: [x0, z0, x1, z1, width] (straight runs)
  const TRAILS = [
    [-34, -16, -34, -76, 3.2], [-70, -60, -34, -60, 3.2], [-70, -96, -70, -60, 3.2], [-88, -96, -70, -96, 3.2],
    [-56, -44, -34, -44, 2.6], [-34, -76, 0, -76, 2.8], [0, -54, 0, -110, 2.8], [0, -86, 93, -86, 2.8], [93, -86, 93, -57, 2.8],
  ];
  W.layout = { HOME, BOUNDS, ST, PARK, ROW, TOWN, MEADOW, LAKE, WOODS, CATTOWN, CAMP, POND, TOWER, TREEHOUSE, MANSION, TRAILS };

  W.places = [
    { id: 'home', icon: '🏠', label: 'Home', x: 0, z: 9, area: 'home' },
    { id: 'park', icon: '🌳', label: 'Park', x: -2, z: -23, area: 'park' },
    { id: 'pond', icon: '🎣', label: 'Pond', x: POND.x + 1, z: POND.z + POND.r + 1.6, area: 'park' },
    { id: 'course', icon: '🏁', label: 'Obstacles', x: 3, z: -22.2, area: 'park' },
    { id: 'houses', icon: '🏡', label: 'Houses', x: 33.5, z: -19.8, area: 'houses' },
    { id: 'town', icon: '⛲', label: 'Town', x: TOWN.cx, z: TOWN.cz + 6, area: 'town' },
    { id: 'shops', icon: '🛍️', label: 'Shops', x: TOWN.cx - 7, z: -58.5, area: 'town' },
    { id: 'meadow', icon: '🌼', label: 'Meadow', x: 12, z: -74, area: 'meadow' },
    { id: 'lake', icon: '🏞️', label: 'Lake', x: 0, z: -106, area: 'lake' },
    { id: 'camp', icon: '⛺', label: 'Camp', x: CAMP.x + 3, z: CAMP.z + 4, area: 'woods' },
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
  const ellipses = [];  // the lake: {cx,cz,rx,rz,holes:[rects]}
  function hashHit(x, z, y, r) {
    const i = Math.floor(x / HC), k = Math.floor(z / HC);
    for (let di = -1; di <= 1; di++) for (let dk = -1; dk <= 1; dk++) {
      const L = hash.get(hk(i + di, k + dk)); if (!L) continue;
      for (const c of L) if (!c.vehObb && (c.wall || y < c.h) && x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r) return c;
    }
    for (const c of circles) if (!c.water && y < (c.h ?? 0.5) && Math.hypot(x - c.x, z - c.z) < c.r + r) return c;
    for (const e of ellipses) {
      if (e.water) continue;   // water: cats & catchers can splash/swim in
      const dx = (x - e.cx) / (e.rx + r), dz = (z - e.cz) / (e.rz + r);
      if (dx * dx + dz * dz < 1 && !(e.holes || []).some(h => x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1)) return e;
    }
    return null;
  }


  // ------------------------------------------------------------------ voxel structures
  const VC = 0.1, STEP = 0.38, BODY = 0.56;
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
  // highest walkable surface under (x,z) that is at most "up" above the feet
  // Requires at least 3 open air voxels (0.3 m) above the surface so vertical walls & wooden pillars
  // are never mistaken for floors (fixes mid-air pillar-climbing / floating glitch).
  function vGround(V, x, z, y, up) {
    const i = Math.floor((x - V.x0) / VC), k = Math.floor((z - V.z0) / VC);
    let j = Math.floor((y + up - V.y0) / VC);
    if (j >= V.ny) j = V.ny - 1;
    for (; j >= 0; j--) {
      if (vSolid(V, i, j, k) && !vSolid(V, i, j + 1, k) && !vSolid(V, i, j + 2, k) && !vSolid(V, i, j + 3, k)) {
        return V.y0 + (j + 1) * VC;
      }
    }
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
  // Water zones (pond, lake, town fountain). Returns null on dry land / on the lake dock.
  W.waterAt = function (x, z) {
    if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 0.1) return { kind: 'pond', y: 0.0, surface: 0.3 };
    const dx = (x - LAKE.cx) / (LAKE.rx - 0.3), dz = (z - LAKE.cz) / (LAKE.rz - 0.3);
    if (dx * dx + dz * dz < 1) {
      const dz0 = LAKE.cz + LAKE.rz + 1.5, dz1 = LAKE.cz + 4;
      if (!(x > LAKE.cx - 1.2 && x < LAKE.cx + 1.2 && z > dz1 && z < dz0 + 1)) return { kind: 'lake', y: 0.0, surface: 0.34 };
    }
    if (Math.hypot(x - TOWN.cx, z - TOWN.cz) < 2.35) return { kind: 'fountain', y: 0.6, surface: 0.9 };
    return null;
  };
  W.blockAt = function (x, z, y, r = 0.3) {
    if (x < BOUNDS.x0 + r || x > BOUNDS.x1 - r || z < BOUNDS.z0 + r || z > BOUNDS.z1 - r) return true;
    if (hashHit(x, z, y, r)) return true;
    const s = structAt(x, z);
    if (s && vBand(s.V, x, z, y + STEP + 0.02, y + BODY, r)) return true;
    return false;
  };
  // Solid building walls & tall structures for vehicles (ignores tiny curbs, flowers, bushes, lamp posts)
  W.wallAt = function (x, z, r = 0.18, skip = null) {
    if (x < BOUNDS.x0 + r || x > BOUNDS.x1 - r || z < BOUNDS.z0 + r || z > BOUNDS.z1 - r) return true;
    const i = Math.floor(x / HC), k = Math.floor(z / HC);
    for (let di = -1; di <= 1; di++) for (let dk = -1; dk <= 1; dk++) {
      const L = hash.get(hk(i + di, k + dk)); if (!L) continue;
      for (const c of L) {
        if (c === skip || c.h <= 0) continue;
        const bigTall = c.h >= 2.4 && (c.x1 - c.x0) >= 1.1 && (c.z1 - c.z0) >= 1.1;
        if ((c.wall || bigTall) && x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r) return true;
      }
    }
    const s = structAt(x, z);
    if (s && vBand(s.V, x, z, 0.35, 2.0, r)) return true;
    return false;
  };
  W.addSolid = addSolid;
  W.inHome = (x, z) => x > HOME.x0 && x < HOME.x1 && z > HOME.z0 && z < HOME.z1;
  W.isAway = () => { const c = ctx.getCat(); return !W.inHome(c.pos.x, c.pos.z); };
  W.areaOf = (x, z) => {
    if (W.inHome(x, z)) return 'home';
    if (Math.hypot(x - CATTOWN.cx, z - CATTOWN.cz) < CATTOWN.r + 3) return 'cattown';
    if (((x - LAKE.cx) / (LAKE.rx + 8)) ** 2 + ((z - LAKE.cz) / (LAKE.rz + 8)) ** 2 < 1) return 'lake';
    if (x > WOODS.x0 && x < WOODS.x1 && z > WOODS.z0 && z < WOODS.z1) return 'woods';
    if (x > PARK.x0 - 2 && x < PARK.x1 + 2 && z > PARK.z0 && z < PARK.z1 + 1) return 'park';
    if (x > ROW.x0 && x < ROW.x1 && z > ROW.z0 && z < ROW.z1 + 1) return 'houses';
    if (x > TOWN.x0 - 2 && x < TOWN.x1 && z > TOWN.z0 && z < TOWN.z1 + 1) return 'town';
    if (x > MEADOW.x0 && x < MEADOW.x1 && z > MEADOW.z0 && z < MEADOW.z1) return 'meadow';
    if (z > ST.z0 - 1 && z < ST.z1 + 1) return 'street';
    if ((x >= 122 && x <= 130 && z <= -10 && z >= -88) || (z >= -88 && z <= -80 && x >= 98 && x <= 130)) return 'street';
    return z < -100 ? 'lake' : 'meadow';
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


  // ------------------------------------------------------------------ real materials (CC0 Poly Haven textures, 512px webp, ~770 KB total)
  const texL = new THREE.TextureLoader();
  const TX = {};
  function tx(name, srgb = true) {
    if (TX[name]) return TX[name];
    const t = texL.load('assets/tex/' + name + '.webp'); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return (TX[name] = t);
  }
  const PBR = {};
  // UVs are in meters / tile so one texture can be shared by every size of wall and floor
  function pbr(name, o = {}) {
    const key = name + JSON.stringify(o); if (PBR[key]) return PBR[key];
    const m = new THREE.MeshStandardMaterial({ map: tx(name), normalMap: o.noN ? null : tx(name + '_n', false), color: o.color || '#ffffff', roughness: o.rough ?? 0.9, metalness: 0 });
    if (m.normalMap) m.normalScale.set(o.ns ?? 0.8, o.ns ?? 0.8);
    return (PBR[key] = m);
  }
  function scaleUV(geo, su, sv) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); uv.needsUpdate = true; return geo; }
  function boxGeoUV(sx, sy, sz, tile = 1) {
    const g = new THREE.BoxGeometry(sx, sy, sz); const uv = g.attributes.uv;
    const dims = [[sz, sy], [sz, sy], [sx, sz], [sx, sz], [sx, sy], [sx, sy]];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile); }
    return g;
  }
  function tplane(parent, x, z, w, d, material, tile = 2, y = 0) {
    const m = new THREE.Mesh(scaleUV(new THREE.PlaneGeometry(w, d), w / tile, d / tile), material); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; parent.add(m); return m;
  }
  function tbox(parent, x, y, z, sx, sy, sz, material, tile = 1, shadow = true) {
    const m = new THREE.Mesh(boxGeoUV(sx, sy, sz, tile), material); m.position.set(x, y + sy / 2, z); m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m;
  }
  const M = {
    asphalt: () => pbr('w_asphalt', { color: '#b8b8c0' }), side: () => pbr('w_sidewalk', { color: '#f2eee6' }), plaza: () => pbr('w_plaza', { color: '#f4dcc4' }),
    dirt: () => pbr('w_dirt', { color: '#e8d3a8' }), forest: () => pbr('w_forest', { color: '#cfe0b0' }), brick: () => pbr('w_brick', { color: '#ffe8de' }),
    plaster: c => pbr('w_wallplaster', { color: c || '#ffffff' }), roofClay: () => pbr('w_roofclay', { color: '#ffd0c0' }), roofGrey: c => pbr('w_roofgrey', { color: c || '#c8d4ff' }),
    tiles: () => pbr('w_tiles', { color: '#fff6ea' }), bark: () => pbr('w_bark', { color: '#c9a98a' }),
  };

  // ------------------------------------------------------------------ trees and bushes: bark trunks + soft leaf-card crowns, instanced
  function leafTex(kind) {
    return canvasTex(256, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      const greens = kind === 'pine' ? ['#2f6a40', '#3c7a48', '#4d8c50', '#2a5a38'] : kind === 'bush' ? ['#4f9a3c', '#62ad48', '#77bf55', '#3f8432'] : ['#4f8f3a', '#5fa244', '#73b450', '#3f7a30', '#86c25a', '#9ccf62'];
      let s = kind === 'pine' ? 11 : 5; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
      const n = kind === 'pine' ? 1100 : 620;
      for (let i = 0; i < n; i++) {
        const a = r() * 6.283, d = Math.sqrt(r()) * 0.46; const x = w / 2 + Math.cos(a) * d * w, y = h / 2 + Math.sin(a) * d * h;
        g.fillStyle = greens[Math.floor(r() * greens.length)];
        g.save(); g.translate(x, y); g.rotate(r() * 6.283);
        if (kind === 'pine') g.fillRect(-1.2, -10, 2.6, 20); else { g.beginPath(); g.ellipse(0, 0, 10, 5, 0, 0, 6.283); g.fill(); }
        g.restore();
      }
    });
  }
  const LEAF = {};
  function leafMat(kind) { return LEAF[kind] || (LEAF[kind] = new THREE.MeshStandardMaterial({ map: leafTex(kind), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85 })); }
  function makeCrown(kind, seed) {
    let s = seed; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const cards = [];
    const H = kind === 'pine' ? 7.5 : kind === 'bush' ? 0 : 5.0;
    const N = kind === 'pine' ? 34 : kind === 'bush' ? 12 : 26;
    for (let i = 0; i < N; i++) {
      let px, py, pz, size, cy;
      if (kind === 'pine') { const t = i / N; py = 1.4 + t * (H - 1.6); const rad = (1 - t) * 1.9 + 0.25; const a = r() * 6.283; px = Math.cos(a) * rad * 0.5; pz = Math.sin(a) * rad * 0.5; size = 0.9 + (1 - t) * 2.1; cy = py; }
      else if (kind === 'bush') { const a = r() * 6.283; px = Math.cos(a) * 0.45 * r(); pz = Math.sin(a) * 0.45 * r(); py = 0.45 + r() * 0.35; size = 0.9 + r() * 0.5; cy = 0.35; }
      else { const a = r() * 6.283, b = Math.acos(2 * r() - 1); const rr = 0.55 + r() * 0.55; px = Math.sin(b) * Math.cos(a) * 1.8 * rr; py = H * 0.7 + Math.cos(b) * 1.4 * rr; pz = Math.sin(b) * Math.sin(a) * 1.8 * rr; size = 1.6 + r() * 1.1; cy = H * 0.7; }
      const q = new THREE.PlaneGeometry(size, size);
      q.rotateX((r() - 0.5) * 2.4); q.rotateY(r() * 6.283); q.translate(px, py, pz);
      const pos = q.attributes.position, nor = q.attributes.normal;
      for (let k = 0; k < pos.count; k++) { const nx = pos.getX(k), ny = pos.getY(k) - cy + 0.5, nz = pos.getZ(k); const L = Math.hypot(nx, ny, nz) || 1; nor.setXYZ(k, nx / L, ny / L, nz / L); }
      cards.push(q);
    }
    return mergeGeometries(cards);
  }
  function makeTrunk(kind) {
    const h = kind === 'pine' ? 6.2 : 3.6, r0 = kind === 'pine' ? 0.12 : 0.16, r1 = kind === 'pine' ? 0.26 : 0.3;
    const parts = [scaleUV(new THREE.CylinderGeometry(r0, r1, h, 7, 1, true).translate(0, h / 2, 0), 2, 3)];
    if (kind !== 'pine') for (let i = 0; i < 3; i++) { const b = new THREE.CylinderGeometry(0.05, 0.09, 1.4, 5, 1, true); b.translate(0, 0.7, 0); b.rotateZ(0.8); b.rotateY(i * 2.1); b.translate(0, 2.4 + i * 0.35, 0); parts.push(scaleUV(b, 1, 1)); }
    return mergeGeometries(parts);
  }
  const KINDS = {};
  function kindGeo(kind) {
    if (KINDS[kind]) return KINDS[kind];
    const base = kind.split('_')[0], seed = kind.endsWith('_b') ? 99 : 7;
    return (KINDS[kind] = { crown: makeCrown(base, seed), trunk: base === 'bush' ? null : makeTrunk(base), leaf: leafMat(base) });
  }
  const TINTS = { tree: ['#ffffff', '#e8ffd0', '#fff2c8', '#d8f0c0'], pine: ['#ffffff', '#e0f0e0', '#d0e8d8'], bush: ['#ffffff', '#f0ffd8', '#e0f8d0'] };
  W.bushes = [];
  // list: [{x,z,s,ry}] -> instanced trunks + crowns, split into ~40 m chunks so far ones are culled
  function plantTrees(parentId, kind, list, collide = true) {
    const chunks = new Map();
    for (const t of list) { const k = Math.floor(t.x / 40) + ':' + Math.floor(t.z / 40); if (!chunks.has(k)) chunks.set(k, []); chunks.get(k).push(t); }
    const G = kindGeo(kind), base = kind.split('_')[0];
    const Mx = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
    for (const [k, L] of chunks) {
      const [ci, ck] = k.split(':').map(Number);
      const gid = parentId + '_' + kind + '_' + k;
      const g = groups[gid] || grp(gid, ci * 40 + 20, ck * 40 + 20, 30);
      const crown = new THREE.InstancedMesh(G.crown, G.leaf, L.length);
      const trunk = G.trunk ? new THREE.InstancedMesh(G.trunk, M.bark(), L.length) : null;
      L.forEach((t, i) => {
        const s = t.s ?? 1; Q.setFromAxisAngle(Y, t.ry ?? (t.x * 7.3 + t.z * 3.1)); S.set(s, s, s); P.set(t.x, 0, t.z); Mx.compose(P, Q, S);
        crown.setMatrixAt(i, Mx); if (trunk) trunk.setMatrixAt(i, Mx);
        const tints = TINTS[base]; C.set(tints[Math.abs(Math.floor(t.x * 13 + t.z * 7)) % tints.length]); crown.setColorAt(i, C);
        if (base !== 'bush') (W._mapTrees || (W._mapTrees = [])).push({ x: t.x, z: t.z, s: (t.s ?? 1) * (base === 'pine' ? 0.8 : 1), pine: base === 'pine' });
        if (base === 'bush') W.bushes.push({ im: crown, i, x: t.x, z: t.z, s, ry: t.ry ?? (t.x * 7.3 + t.z * 3.1), wob: 0 });
      });
      for (const im of [crown, trunk]) if (im) { im.computeBoundingSphere(); im.castShadow = true; im.receiveShadow = base !== 'pine'; g.add(im); }
      if (collide && base !== 'bush') for (const t of L) addSolidC(t.x, t.z, 0.28 * (t.s ?? 1), 0.28 * (t.s ?? 1), 5);
      if (base === 'bush') for (const t of L) addSolidC(t.x, t.z, 0.45 * (t.s ?? 1), 0.45 * (t.s ?? 1), 0.6);
    }
  }
  // keep trees off trails, buildings and open spaces
  function nearTrail(x, z, pad = 2.6) { for (const [x0, z0, x1, z1, w] of TRAILS) { const cx = Math.max(Math.min(x0, x1), Math.min(Math.max(x0, x1), x)), cz = Math.max(Math.min(z0, z1), Math.min(Math.max(z0, z1), z)); if (Math.hypot(x - cx, z - cz) < w / 2 + pad) return true; } return false; }

  // ------------------------------------------------------------------ merge static meshes per material (fewer draw calls on phones)
  function mergeStatic(group) {
    group.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
    const buckets = new Map(), victims = [];
    group.traverse(m => {
      if (!m.isMesh || m.isInstancedMesh || Array.isArray(m.material) || m.material.transparent) return;
      for (let p = m; p && p !== group; p = p.parent) if (p.userData.keep) return;
      const key = m.material.uuid + (m.castShadow ? 's' : '');
      if (!buckets.has(key)) buckets.set(key, { mat: m.material, cast: m.castShadow, geos: [] });
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
      if (!g.attributes.uv || !g.attributes.normal) return;
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
      buckets.get(key).geos.push(g); victims.push(m);
    });
    for (const m of victims) m.parent.remove(m);
    for (const b of buckets.values()) { const geo = mergeGeometries(b.geos); if (!geo) continue; const mm = new THREE.Mesh(geo, b.mat); mm.castShadow = b.cast; mm.receiveShadow = true; group.add(mm); }
  }

  // ------------------------------------------------------------------ buildings
  // gable roof prism (ridge along x), tiles on the slopes
  function gableRoof(parent, x, y, z, w, d, rh, material, ry = 0) {
    const sh = new THREE.Shape(); sh.moveTo(-d / 2 - 0.35, 0); sh.lineTo(0, rh); sh.lineTo(d / 2 + 0.35, 0); sh.lineTo(-d / 2 - 0.35, 0);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: w + 0.6, bevelEnabled: false });
    geo.translate(0, 0, -(w + 0.6) / 2); geo.rotateY(Math.PI / 2);
    scaleUV(geo, 0.5, 0.5);
    const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  }
  const glassMat = new THREE.MeshStandardMaterial({ color: '#bfe3ff', roughness: 0.08, metalness: 0.6, envMapIntensity: 1.4 });
  const frameMat = mat('#fffaf2', { rough: 0.6 });
  const doorMat = (c) => mat(c || '#9a5b34', { rough: 0.55 });
  // a window on a wall facing +z (local), with frame, glass, sill and shutters
  function windowOn(parent, x, y, z, w = 1.2, h = 1.1, shutter = null) {
    tbox(parent, x, y - 0.06, z + 0.06, w + 0.24, h + 0.24, 0.08, frameMat, 1, false);
    tbox(parent, x, y, z + 0.1, w, h, 0.04, glassMat, 1, false);
    tbox(parent, x, y + h / 2 - 0.02, z + 0.13, 0.06, h, 0.03, frameMat, 1, false); tbox(parent, x, y + h / 2 - 0.02, z + 0.13, w, 0.06, 0.03, frameMat, 1, false);
    tbox(parent, x, y - 0.16, z + 0.14, w + 0.36, 0.08, 0.22, frameMat, 1, false);
    if (shutter) for (const s of [-1, 1]) tbox(parent, x + s * (w / 2 + 0.3), y - 0.06, z + 0.08, 0.4, h + 0.1, 0.05, mat(shutter), 1, false);
  }
  W.buildings = []; W.mapBuildings = [];

  // ------------------------------------------------------------------ interactables: every prop gets an action for free
  // kinds: 'knock' (small items on shelves/tables fall and bounce), 'roll' (balls, toys), 'hide' (boxes),
  //        'rustle' (bushes), 'door' (shop/house doors), 'bell' (lamps and signs give a little ding)
  W.props = [];
  // night lights: lamp glow and halos, window glow; snow tint for the ground and leaves
  W.lampMats = []; W.halos = [];
  let _halo = null;
  function haloMat() {
    if (_halo) return _halo;
    const t = canvasTex(64, 64, (c, w, h) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,230,160,0.9)'); g.addColorStop(0.35, 'rgba(255,210,120,0.35)'); g.addColorStop(1, 'rgba(255,200,100,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
    return (_halo = new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0 }));
  }
  W.env = { night: 0, snow: 0 };
  W.setEnv = function (night, snow) {
    if (Math.abs(night - W.env.night) > 0.01) {
      W.env.night = night;
      for (const m of W.lampMats) m.emissiveIntensity = 0.5 + night * 2.2;
      haloMat().opacity = Math.max(0, night - 0.2) * 1.1; for (const h of W.halos) h.visible = night > 0.25;
      glassMat.emissive.set('#ffc970'); glassMat.emissiveIntensity = night * 0.85;
    }
    if (Math.abs(snow - W.env.snow) > 0.01) {
      W.env.snow = snow;
      if (!W._snowMats) { W._snowMats = [pbr('grass', { color: '#cfe8a8', ns: 0.6 }), pbr('grass', { color: '#d8f0b0', ns: 0.5 }), M.forest(), M.roofClay(), ...Object.values(LEAF)].map(m => ({ m, base: m.color.clone() })); }
      const white = new THREE.Color('#f3f7ff');
      for (const s of W._snowMats) { const k = snow * (s.m.alphaTest ? 0.5 : 0.85); s.m.color.copy(s.base).lerp(white, k); if (s.m.emissive) s.m.emissive.setRGB(0.82, 0.87, 0.95).multiplyScalar(k * 0.75); }
    }
  };
  const PROP_ICO = { knock: ['🐾', '✨'], roll: ['⚽', '💨'], hide: ['📦', '👀'], rustle: ['🌿', '🍃'], door: ['🚪', '✨'], bell: ['🔔', '✨'] };
  function addProp(obj, kind, o = {}) {
    const p = { obj, kind, x: obj.position.x, y: obj.position.y, z: obj.position.z, vx: 0, vy: 0, vz: 0, r: o.r ?? 0.18, floor: o.floor ?? 0, moving: false, ...o };
    W.props.push(p); return p;
  }
  W.addProp = addProp;
  function nearestProp(a, maxD = 1.3) {
    let best = null, bd = maxD;
    for (const p of W.props) { const d = Math.hypot(a.pos.x - p.x, a.pos.z - p.z) + Math.abs((a.pos.y + 0.3) - p.y) * 0.6; if (d < bd) { bd = d; best = p; } }
    for (const b of W.bushes) { const d = Math.hypot(a.pos.x - b.x, a.pos.z - b.z) - 0.4 * b.s; if (d < bd && a.pos.y < 0.4) { bd = d; best = { kind: 'rustle', bush: b, x: b.x, z: b.z, y: 0.8 }; } }
    return best;
  }
  function kick(p, a, power = 2.6) {
    let dx = p.x - a.pos.x, dz = p.z - a.pos.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    p.mt = 0; p.vx = dx * power; p.vz = dz * power; p.vy = p.kind === 'knock' ? 1.8 : 0.6; p.moving = true; p.spin = (Math.random() - 0.5) * 8;
  }
  W.propAct = function (p, a, hooks) {
    if (p.kind === 'rustle') { p.bush.wob = 1; hooks && hooks.fx && hooks.fx('rustle', p); return; }
    if (p.kind === 'door') { p.b.forceOpen = !p.b.forceOpen; hooks && hooks.fx && hooks.fx('door', p); return; }
    if (p.kind === 'hide') { hooks && hooks.hide && hooks.hide(p); return; }
    if (p.kind === 'bell') { p.wob = 1; hooks && hooks.fx && hooks.fx('bell', p); return; }
    kick(p, a, p.kind === 'roll' ? 4 : 2.4); hooks && hooks.fx && hooks.fx(p.kind, p);
  };
  // claw: bat everything close in front
  W.propClaw = function (a, hooks) {
    let n = 0;
    for (const p of W.props) if ((p.kind === 'knock' || p.kind === 'roll') && Math.hypot(a.pos.x - p.x, a.pos.z - p.z) < 1.2 && Math.abs(a.pos.y + 0.3 - p.y) < 0.9) { kick(p, a, p.kind === 'roll' ? 4.5 : 2.6); n++; }
    for (const b of W.bushes) if (Math.hypot(a.pos.x - b.x, a.pos.z - b.z) < 1.2 + 0.4 * b.s) { b.wob = 1; n++; }
    if (n && hooks && hooks.fx) hooks.fx('claw', null);
    return n;
  };
  const MX = new THREE.Matrix4(), QX = new THREE.Quaternion(), SX = new THREE.Vector3(), PX = new THREE.Vector3(), YX = new THREE.Vector3(0, 1, 0);
  function updateProps(dt, cats, me) {
    for (const p of W.props) {
      if (me && Math.abs(p.x - me.pos.x) + Math.abs(p.z - me.pos.z) > 45) continue;
      if (p.kind === 'knock' || p.kind === 'roll') {
        // cats bump balls and fallen things as they walk
        if (!p.moving && (p.kind === 'roll' || p.y <= p.floor + p.r + 0.02)) for (const a of cats) if (a.pos && Math.hypot(a.pos.x - p.x, a.pos.z - p.z) < 0.42 && Math.abs(a.pos.y - (p.y - p.r)) < 0.4 && (a.speed || 0) > 0.4) kick(p, a, p.kind === 'roll' ? 2.2 : 1.2);
        if (!p.moving) continue;
        p.mt = (p.mt || 0) + dt; if (p.mt > 5) { p.moving = false; p.mt = 0; p.vx = p.vz = p.vy = 0; p.y = (p.shelf ? p.shelf.h : p.floor) + p.r; p.obj.position.set(p.x, p.y - p.r + (p.yOff || 0), p.z); continue; }
        p.vy -= 9 * dt;
        let nx = p.x + p.vx * dt, nz = p.z + p.vz * dt;
        if (hashHit(nx, nz, p.y - p.r + 0.05, p.r)) { if (hashHit(nx, p.z, p.y - p.r + 0.05, p.r)) { p.vx *= -0.5; nx = p.x; } if (hashHit(p.x, nz, p.y - p.r + 0.05, p.r)) { p.vz *= -0.5; nz = p.z; } }
        p.x = nx; p.z = nz; p.y += p.vy * dt;
        // off the shelf? fall to the floor
        if (p.shelf && (p.x < p.shelf.x0 || p.x > p.shelf.x1 || p.z < p.shelf.z0 || p.z > p.shelf.z1)) p.shelf = null;
        const ground = (p.shelf ? p.shelf.h : p.floor) + p.r;
        if (p.y < ground) { p.y = ground; if (Math.abs(p.vy) > 1.2) { p.vy = -p.vy * 0.35; } else p.vy = 0; p.vx *= 0.82; p.vz *= 0.82; }
        if (p.vy === 0 && Math.hypot(p.vx, p.vz) < 0.08) { p.moving = false; p.vx = p.vz = 0; }
        p.obj.position.set(p.x, p.y - p.r + (p.yOff || 0), p.z);
        if (p.kind === 'roll') { p.obj.rotation.x += p.vz * dt / p.r; p.obj.rotation.z -= p.vx * dt / p.r; } else p.obj.rotation.y += (p.spin || 0) * dt;
      } else if (p.kind === 'bell' && p.wob > 0) { p.wob = Math.max(0, p.wob - dt * 1.5); p.obj.rotation.z = Math.sin(p.wob * 20) * 0.08 * p.wob; }
    }
    // bushes wiggle when rustled
    for (const b of W.bushes) if (b.wob > 0) {
      b.wob = Math.max(0, b.wob - dt * 1.4); const k = 1 + Math.sin(b.wob * 30) * 0.08 * b.wob;
      QX.setFromAxisAngle(YX, b.ry + Math.sin(b.wob * 24) * 0.12 * b.wob); SX.set(b.s * k, b.s / k, b.s * k); PX.set(b.x, 0, b.z); MX.compose(PX, QX, SX); b.im.setMatrixAt(b.i, MX); b.im.instanceMatrix.needsUpdate = true;
    }
  }



  // ------------------------------------------------------------------ street chunks (40 m pieces so far ones are culled)
  function stChunk(x) { const i = Math.floor(x / 40), id = 'street_' + i; return groups[id] || grp(id, i * 40 + 20, -6, 34); }
  // facade house (not enterable): plaster or brick walls, tiled gable roof, framed windows, door, step, chimney
  function house(parent, x, z, w, d, h, wall, roof, shop = null, ry = 0) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; parent.add(g);
    const wallM = typeof wall === 'string' ? M.plaster(wall) : wall;
    tbox(g, 0, 0, 0, w, h, d, wallM, 2.2);
    tbox(g, 0, 0, 0, w + 0.12, 0.45, d + 0.12, M.brick(), 1.5);
    gableRoof(g, 0, h, 0, w, d, h * 0.45, typeof roof === 'string' ? M.roofGrey(roof) : roof);
    tbox(g, w * 0.28, h + 0.2, -d * 0.18, 0.6, h * 0.6, 0.6, M.brick(), 1);
    const fz = d / 2;
    if (shop) shopFront(g, 0, fz, w, h, shop);
    else {
      tbox(g, 0, 0, fz + 0.03, 1.1, 2.1, 0.1, doorMat(), 1); tbox(g, 0.36, 1.0, fz + 0.1, 0.08, 0.08, 0.06, mat('#ffd76a'), 1, false);
      tbox(g, 0, 0, fz + 0.5, 1.8, 0.16, 0.9, M.side(), 1);
      for (const wx of [-w / 2 + 1.5, w / 2 - 1.5]) windowOn(g, wx, 1.3, fz, 1.2, 1.1, '#6f8fbf');
      if (h > 4.6) for (const wx of [-w / 2 + 1.5, w / 2 - 1.5]) windowOn(g, wx, h - 1.3, fz, 1.0, 0.9);
    }
    for (const sx of [-1, 1]) { const sg = new THREE.Group(); sg.position.set(sx * w / 2, 0, 0); sg.rotation.y = sx * Math.PI / 2; g.add(sg); windowOn(sg, 0, 1.4, 0, 1.1, 1.0); }
    const sw = Math.abs(Math.sin(ry)) > 0.5;
    addSolidC(x, z, (sw ? d : w) / 2 + 0.1, (sw ? w : d) / 2 + 0.1, h + 2).wall = true;
    W.mapBuildings.push({ x, z, w: sw ? d : w, d: sw ? w : d, roof: typeof roof === 'string' ? roof : '#c86b5a', icon: shop ? shop.icon : null });
    return g;
  }

  function shopFront(g, x, fz, w, h, shop, flat = false) {
    if (!flat) {
    tbox(g, x, 0.3, fz + 0.06, w * 0.7, 1.7, 0.06, glassMat, 1, false);
    tbox(g, x, 2.0, fz + 0.08, w * 0.72, 0.1, 0.1, frameMat, 1, false); tbox(g, x, 0.22, fz + 0.08, w * 0.72, 0.1, 0.12, frameMat, 1, false);
    }
    const aw = canvasTex(256, 64, (c, cw, ch) => { for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#ffffff' : shop.color; c.fillRect(i * 16, 0, 16, ch - 12); } for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#ffffff' : shop.color; c.beginPath(); c.arc(i * 16 + 8, ch - 12, 8, 0, Math.PI); c.fill(); } });
    const a = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.85, 1.3), new THREE.MeshStandardMaterial({ map: aw, side: THREE.DoubleSide, transparent: true, alphaTest: 0.5 }));
    a.position.set(x, 2.55, fz + 0.6); a.rotation.x = -0.9; a.userData.keep = true; g.add(a);
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.9), new THREE.MeshStandardMaterial({ map: canvasTex(320, 100, (c, cw, ch) => { c.fillStyle = '#fffaf0'; c.beginPath(); c.roundRect(4, 4, cw - 8, ch - 8, 24); c.fill(); c.lineWidth = 7; c.strokeStyle = shop.color; c.stroke(); c.font = '62px serif'; c.textBaseline = 'middle'; c.fillText(shop.icon, 18, ch / 2 + 4); c.fillStyle = '#5a3b1a'; c.font = 'bold 44px sans-serif'; c.fillText(shop.label, 96, ch / 2 + 3); }), transparent: true }));
    sg.position.set(x, h - 0.75, fz + 0.09); sg.userData.keep = true; g.add(sg);
    for (const s of [-1, 1]) { tbox(g, x + s * (w / 2 - 0.5), 0, fz + 0.5, 0.8, 0.45, 0.5, M.brick(), 1); }
  }
  // enterable building (door faces +z). Walls fade on the camera side while a cat is inside; the roof hides.
  function building(parent, o) {
    const { x, z, w, d, h } = o, T = 0.22, doorW = 2.3, doorH = 2.5;   // wide, easy doorway for little cats
    const g = new THREE.Group(); parent.add(g);
    const sides = {}; for (const s of ['back', 'left', 'right', 'front']) { sides[s] = new THREE.Group(); sides[s].userData.keep = true; g.add(sides[s]); }
    const roofG = new THREE.Group(); roofG.userData.keep = true; g.add(roofG);
    const sideMats = s => [o.wall.clone(), mat(o.inner || '#fff4e6', { rough: 0.95 }).clone()];
    const SM = {}; for (const s of Object.keys(sides)) SM[s] = sideMats(s);
    tplane(g, x, z, w - 2 * T, d - 2 * T, o.floor, 1.6, 0.035);
    tbox(g, x, -0.28, z, w + 0.12, 0.3, d + 0.12, M.brick(), 1.5);
    for (const s of [-1, 1]) tbox(g, x + s * (w / 2 + 0.03), 0, z, 0.08, 0.3, d + 0.12, M.brick(), 1.5);
    tbox(g, x, 0, z - d / 2 - 0.03, w + 0.12, 0.3, 0.08, M.brick(), 1.5);
    // back + sides
    tbox(sides.back, x, 0, z - d / 2 + T / 2, w, h, T, SM.back[0], 2.2); tbox(sides.back, x, 0.3, z - d / 2 + T + 0.01, w - 2 * T, h - 0.32, 0.02, SM.back[1], 2, false);
    tbox(sides.left, x - w / 2 + T / 2, 0, z, T, h, d, SM.left[0], 2.2); tbox(sides.left, x - w / 2 + T + 0.01, 0.3, z, 0.02, h - 0.32, d - 2 * T, SM.left[1], 2, false);
    tbox(sides.right, x + w / 2 - T / 2, 0, z, T, h, d, SM.right[0], 2.2); tbox(sides.right, x + w / 2 - T - 0.01, 0.3, z, 0.02, h - 0.32, d - 2 * T, SM.right[1], 2, false);
    addSolid(x - w / 2, x + w / 2, z - d / 2, z - d / 2 + T, h + 2).wall = true;
    addSolid(x - w / 2, x - w / 2 + T, z - d / 2, z + d / 2, h + 2).wall = true; addSolid(x + w / 2 - T, x + w / 2, z - d / 2, z + d / 2, h + 2).wall = true;
    // front wall with a wide door gap
    const sw = (w - doorW) / 2, fz = z + d / 2 - T / 2;
    for (const s of [-1, 1]) {
      const cx = x + s * (doorW / 2 + sw / 2);
      tbox(sides.front, cx, 0, fz, sw, h, T, SM.front[0], 2.2); tbox(sides.front, cx, 0.3, fz - T / 2 - 0.01, sw - 0.02, h - 0.32, 0.02, SM.front[1], 2, false);
      addSolid(Math.min(x + s * doorW / 2, x + s * w / 2), Math.max(x + s * doorW / 2, x + s * w / 2), z + d / 2 - T, z + d / 2, h + 2).wall = true;
    }
    tbox(sides.front, x, doorH, fz, doorW, h - doorH, T, SM.front[0], 2.2);
    if (o.shop) {
      for (const s of [-1, 1]) { const cx = x + s * (doorW / 2 + sw / 2); tbox(sides.front, cx, 0.5, fz + T / 2 + 0.01, sw - 0.8, 1.6, 0.04, glassMat, 1, false); tbox(sides.front, cx, 0.42, fz + T / 2 + 0.04, sw - 0.6, 0.1, 0.16, frameMat, 1, false); }
      shopFront(sides.front, x, fz + T / 2, w, h, o.shop, true);
    } else for (const s of [-1, 1]) windowOn(sides.front, x + s * (doorW / 2 + sw / 2), 1.3, fz + T / 2 - 0.05, 1.3, 1.1, o.shutter || '#6f8fbf');
    for (const s of [-1, 1]) { const sg = new THREE.Group(); sg.position.set(x + s * w / 2, 0, z); sg.rotation.y = s * Math.PI / 2; sides[s < 0 ? 'left' : 'right'].add(sg); windowOn(sg, 0, 1.4, 0, 1.3, 1.0); }
    // the door swings out when a cat comes close (it never blocks the way)
    const pivot = new THREE.Group(); pivot.position.set(x - doorW / 2 + 0.03, 0, z + d / 2 + 0.02); pivot.userData.keep = true; g.add(pivot);
    // door leaf: painted panels in a frame, with a brass knob, on both faces
    const lw = doorW - 0.1, lh = doorH - 0.05, dc = o.shop ? (o.shop.color || '#c98a4a') : (o.door || '#8a5a2b');
    const leaf = new THREE.Group(); leaf.position.set(lw / 2 + 0.02, 0, 0.05); pivot.add(leaf);
    const dm = mat(dc, { rough: 0.55 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(lw, lh, 0.08), dm); body.position.y = lh / 2; body.castShadow = true; leaf.add(body);
    const pm = mat(dc, { rough: 0.5 }); pm.color.offsetHSL(0, 0, 0.1);
    for (const face of [-1, 1]) {
      for (const [py, ph] of [[lh * 0.7, lh * 0.38], [lh * 0.27, lh * 0.32]]) {
        const pn = new THREE.Mesh(new THREE.BoxGeometry(lw - 0.36, ph, 0.025), pm); pn.position.set(0, py, face * 0.045); leaf.add(pn);
        const inset = new THREE.Mesh(new THREE.BoxGeometry(lw - 0.52, ph - 0.14, 0.012), dm); inset.position.set(0, py, face * 0.055); leaf.add(inset);
      }
      const kb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 9), mat('#ffd76a', { metal: 0.6, rough: 0.3 })); kb.position.set(lw / 2 - 0.22, 1.05, face * 0.08); leaf.add(kb);
      if (o.shop) { const win = new THREE.Mesh(new THREE.BoxGeometry(lw - 0.5, lh * 0.3, 0.02), new THREE.MeshPhysicalMaterial({ color: '#bfe6ff', roughness: 0.1, transparent: true, opacity: 0.55 })); win.position.set(0, lh * 0.72, face * 0.06); leaf.add(win); }
    }
    // door frame: jambs and a lintel in warm trim
    const fm = mat('#fff4e0', { rough: 0.6 });
    for (const sx of [-1, 1]) tbox(g, x + sx * (doorW / 2 + 0.07), 0, z + d / 2 + 0.02, 0.14, doorH + 0.14, 0.3, fm, 1, false);
    tbox(g, x, doorH, z + d / 2 + 0.02, doorW + 0.28, 0.16, 0.3, fm, 1, false);
    tbox(g, x, 0, z + d / 2 + 0.5, doorW + 0.8, 0.04, 0.8, M.side(), 1, false);
    gableRoof(roofG, x, h, z, w, d, h * 0.42, o.roof);
    const b = { x0: x - w / 2 + T, x1: x + w / 2 - T, z0: z - d / 2 + T, z1: z + d / 2 - T, door: { x, z: z + d / 2 }, sides, SM, roofG, pivot, open: 0, label: o.label, fade: { back: 1, left: 1, right: 1, front: 1 } };
    W.buildings.push(b);
    W.mapBuildings.push({ x, z, w, d, roof: o.roofColor || '#c86b5a', enter: true, icon: o.shop ? o.shop.icon : '🏡' });
    return { g, b, R: { x0: x - w / 2 + T + 0.15, x1: x + w / 2 - T - 0.15, z0: z - d / 2 + T + 0.15, z1: z + d / 2 - T - 0.15 } };
  }
  W.inBuilding = (x, z) => W.buildings.find(b => x > b.x0 - 0.2 && x < b.x1 + 0.2 && z > b.z0 - 0.2 && z < b.z1 + 0.25) || null;

  // ------------------------------------------------------------------ furniture (cats can jump on all of it)
  const C = () => ctx.colliders;
  const topC = (x0, x1, z0, z1, h, kind = 'furn') => { const c = { x0, x1, z0, z1, h, top: true, kind }; C().push(c); return c; };
  W.napSpots = [];
  const nap = (id, x, z, h, r = 0.9) => W.napSpots.push({ id, x, z, h, r });
  const woodM = () => pbr('wood', { color: '#e8c9a8' }), plankM = () => pbr('planks', { color: '#f0d8bc' });
  function sofa(g, x, z, w, col, ry = 0) {      // faces +z (ry = PI faces -z)
    const f = ry ? -1 : 1, fab = mat(col, { rough: 1 });
    tbox(g, x, 0, z, w, 0.45, 0.9, fab, 1); tbox(g, x, 0, z - f * 0.38, w, 0.95, 0.2, fab, 1);
    for (const s of [-1, 1]) tbox(g, x + s * (w / 2 - 0.1), 0, z, 0.2, 0.62, 0.9, fab, 1);
    for (const s of [-0.25, 0.25]) tbox(g, x + s * w, 0.45, z + f * 0.05, w * 0.42, 0.12, 0.6, mat('#fff6ee'), 1, false);
    topC(x - w / 2, x + w / 2, z - 0.45, z + 0.45, 0.5, 'sofa'); topC(x - w / 2, x + w / 2, z - f * 0.48 - 0.1, z - f * 0.48 + 0.1, 0.95, 'sofaBack');
    nap('sofa' + x, x, z + f * 0.1, 0.5, 0.9);
  }
  function table(g, x, z, w, d, h, round = false) {
    if (round) { const t = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, 0.06, 24), woodM()); t.position.set(x, h - 0.03, z); t.castShadow = true; g.add(t); tbox(g, x, 0, z, 0.12, h - 0.06, 0.12, woodM(), 1); }
    else { tbox(g, x, h - 0.06, z, w, 0.06, d, woodM(), 1); for (const sx of [-1, 1]) for (const sz of [-1, 1]) tbox(g, x + sx * (w / 2 - 0.08), 0, z + sz * (d / 2 - 0.08), 0.08, h - 0.06, 0.08, woodM(), 1); }
    topC(x - w / 2, x + w / 2, z - d / 2, z + d / 2, h, 'table');
    return { x0: x - w / 2 + 0.05, x1: x + w / 2 - 0.05, z0: z - d / 2 + 0.05, z1: z + d / 2 - 0.05, h };
  }
  // step shelves against a wall: 3 tiers like stairs, great for climbing. side: 'back' (wall at -z), 'left', 'right'
  function stepShelf(g, x, z, len, side, col = '#f2e2c8') {
    const tiers = [[0.5, 0.95], [1.0, 0.65], [1.5, 0.35]], out = [], wm = mat(col, { rough: 0.8 });
    for (const [h, dep] of tiers) {
      let x0, x1, z0, z1;
      if (side === 'back') { x0 = x - len / 2; x1 = x + len / 2; z0 = z; z1 = z + dep; }
      else if (side === 'left') { z0 = z - len / 2; z1 = z + len / 2; x0 = x; x1 = x + dep; }
      else { z0 = z - len / 2; z1 = z + len / 2; x1 = x; x0 = x - dep; }
      tbox(g, (x0 + x1) / 2, 0, (z0 + z1) / 2, x1 - x0, h, z1 - z0, wm, 1);
      tbox(g, (x0 + x1) / 2, h, (z0 + z1) / 2, x1 - x0 + 0.04, 0.04, z1 - z0 + 0.04, woodM(), 1, false);
      topC(x0, x1, z0, z1, h + 0.04, 'shelf');
      out.push({ x0: x0 + 0.08, x1: x1 - 0.08, z0: z0 + 0.06, z1: z1 - 0.06, h: h + 0.04 });
    }
    // the top tier is a comfy nap ledge
    const t = out[2]; nap('ledge' + x + z, (t.x0 + t.x1) / 2, (t.z0 + t.z1) / 2, t.h, 0.7);
    return out;
  }
  function bed(g, x, z, col) {     // headboard at -z
    tbox(g, x, 0, z, 1.7, 0.38, 2.2, woodM(), 1); tbox(g, x, 0.38, z + 0.1, 1.6, 0.18, 2.0, mat(col, { rough: 1 }), 1);
    tbox(g, x, 0, z - 1.1, 1.7, 1.0, 0.12, woodM(), 1); tbox(g, x, 0.56, z - 0.75, 1.2, 0.14, 0.4, mat('#ffffff'), 1, false);
    topC(x - 0.85, x + 0.85, z - 1.05, z + 1.1, 0.56, 'bed'); topC(x - 0.85, x + 0.85, z - 1.16, z - 1.04, 1.0, 'headboard');
    nap('bed' + x, x, z + 0.2, 0.56, 1.0);
  }
  function rug(g, x, z, w, d, col, round = false) {
    const geo = round ? new THREE.CircleGeometry(w / 2, 32) : new THREE.PlaneGeometry(w, d);
    const m = new THREE.Mesh(geo, mat(col, { rough: 1 })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.02, z); m.receiveShadow = true; g.add(m);
  }
  function plant(g, x, z) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.4, 14), mat('#d77a4a')); pot.position.set(x, 0.2, z); pot.castShadow = true; g.add(pot);
    const b = new THREE.Mesh(kindGeo('bush').crown, leafMat('bush')); b.scale.setScalar(0.55); b.position.set(x, 0.2, z); g.add(b);
    addSolidC(x, z, 0.2, 0.2, 0.4);
  }
  function floorLamp(g, x, z) {
    const lg = new THREE.Group(); lg.position.set(x, 0, z); lg.userData.keep = true; g.add(lg);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 8), mat('#5a5a66')); pole.position.y = 0.75; lg.add(pole);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 0.32, 16, 1, true), new THREE.MeshStandardMaterial({ color: '#fff2d0', emissive: '#ffd890', emissiveIntensity: 0.6, side: THREE.DoubleSide })); shade.position.y = 1.55; lg.add(shade);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.05, 14), mat('#5a5a66')); base.position.y = 0.025; lg.add(base);
    addSolidC(x, z, 0.08, 0.08, 1.7);
    addProp(lg, 'bell', { r: 0.3, y: 1.0 });
  }
  // cardboard box to hide in (open top, low walls you can hop over)
  function hideBox(g, x, z, s = 1) {
    const bx = new THREE.Group(); bx.position.set(x, 0, z); bx.userData.keep = true; g.add(bx);
    const cm = mat('#c9925a', { rough: 1 }), hw = 0.45 * s, hh = 0.42 * s;
    for (const [cx, cz, sx, sz] of [[0, -hw, hw * 2, 0.04], [0, hw, hw * 2, 0.04], [-hw, 0, 0.04, hw * 2], [hw, 0, 0.04, hw * 2]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, hh, sz), cm); m.position.set(cx, hh / 2, cz); m.castShadow = true; bx.add(m); }
    const fl = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.02, hw * 2), cm); fl.position.y = 0.01; bx.add(fl);
    for (const s2 of [-1, 1]) { const flap = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.02, hw * 0.9), cm); flap.position.set(0, hh, s2 * (hw + hw * 0.38)); flap.rotation.x = s2 * 0.5; bx.add(flap); }
    topC(x - hw, x + hw, z - hw, z + hw, hh, 'hideBox');   // solid box: no hollow inside to get trapped in
    addProp(bx, 'hide', { r: hw, y: 0.3 });
    nap('box' + x + z, x, z, 0.02, 0.4);
  }
  // little things that can be knocked off (they bounce, they never break)
  const ITEM = {
    mug: () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.12, 12), mat(['#ff9ac8', '#7ad3ff', '#ffcf5a'][Math.floor(rnd() * 3)])); return [m, 0.06]; },
    book: () => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.16), mat(['#c85a5a', '#5a7fc8', '#5aa86b', '#a85a96'][Math.floor(rnd() * 4)])); return [m, 0.03]; },
    can: () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 12), mat(['#4fa8e8', '#ff8a5a', '#9be37a'][Math.floor(rnd() * 3)], { rough: 0.4 })); return [m, 0.05]; },
    fish: () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), mat('#ff9a3c')); m.scale.set(1, 0.6, 2.2); return [m, 0.045]; },
    cupcake: () => { const gg = new THREE.Group(); const a = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.07, 12), mat('#f2a93b')); a.position.y = 0.035; const b = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 8), mat(['#ff9ac8', '#fff6ee', '#c9a3ff'][Math.floor(rnd() * 3)])); b.position.y = 0.08; gg.add(a, b); return [gg, 0.0]; },
    bread: () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), mat('#d99a50')); m.scale.set(1.8, 0.8, 1); return [m, 0.065]; },
    yarnball: () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), new THREE.MeshStandardMaterial({ map: yarnTex, color: ['#ffffff', '#c8f0ff', '#fff2a8', '#d8ffd0'][Math.floor(rnd() * 4)], roughness: 0.9 })); return [m, 0.1]; },
    block: () => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), mat(['#ff5f7a', '#ffd23f', '#5fc4ff', '#7ee07a'][Math.floor(rnd() * 4)], { rough: 0.5 })); return [m, 0.07]; },
    teddy: () => { const gg = new THREE.Group(); const c = mat('#c98a5a'); const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), c); b.position.y = 0.09; const h = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 8), c); h.position.y = 0.21; gg.add(b, h); for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), c); e.position.set(s * 0.05, 0.27, 0); gg.add(e); } return [gg, 0.0]; },
    flowers: () => { const gg = new THREE.Group(); const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.12, 10), mat('#7ad3ff')); p.position.y = 0.06; gg.add(p); for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), mat(['#ff7aa8', '#ffd23f', '#ffffff'][i])); f.position.set((i - 1) * 0.04, 0.17, 0); gg.add(f); } return [gg, 0.0]; },
  };
  function items(g, shelf, kinds, n) {
    const rollers = { yarnball: 1 };
    for (let i = 0; i < n; i++) {
      const k = kinds[i % kinds.length]; const [m, yo] = ITEM[k]();
      const x = shelf.x0 + (i + 0.5) / n * (shelf.x1 - shelf.x0), z = shelf.z0 + (0.3 + rnd() * 0.4) * (shelf.z1 - shelf.z0);
      const r = 0.08; m.position.set(x, shelf.h + yo - (k === 'cupcake' || k === 'teddy' || k === 'flowers' ? 0 : 0) , z); m.rotation.y = rnd() * 6; m.castShadow = true; m.userData.keep = true; g.add(m);
      addProp(m, rollers[k] ? 'roll' : 'knock', { r, y: shelf.h + r, yOff: yo, shelf: { ...shelf }, floor: 0, base: yo });
    }
  }
  function ball(g, x, z, col = '#ff5f7a', r = 0.16) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.MeshStandardMaterial({ map: canvasTex(64, 32, (c, w, h) => { c.fillStyle = col; c.fillRect(0, 0, w, h); c.fillStyle = '#ffffff'; c.fillRect(0, h / 2 - 3, w, 6); c.fillRect(w / 2 - 3, 0, 6, h); }), roughness: 0.45 }));
    m.position.set(x, r, z); m.castShadow = true; m.userData.keep = true; g.add(m);
    addProp(m, 'roll', { r, y: r, floor: 0, yOff: r });
  }
  function counter(g, x, z, w, col) {
    tbox(g, x, 0, z, w, 0.95, 0.7, mat(col, { rough: 0.7 }), 1); tbox(g, x, 0.95, z, w + 0.1, 0.05, 0.8, woodM(), 1);
    tbox(g, x + w / 2 - 0.4, 1.0, z, 0.36, 0.22, 0.3, mat('#5a5a66', { rough: 0.5 }), 1, false);
    topC(x - w / 2, x + w / 2, z - 0.4, z + 0.4, 1.0, 'counter');
    return { x0: x - w / 2 + 0.1, x1: x + w / 2 - 0.6, z0: z - 0.3, z1: z + 0.3, h: 1.0 };
  }

  // a home inside: living room at the front, bed at the back, shelves to climb, toys and a box
  function furnishHome(g, R, v) {
    const cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2;
    const cols = [['#8fb8e8', '#ffd2b8', '#f6b0c8'], ['#9be3a0', '#ffe39a', '#c9a3ff'], ['#f6a08a', '#c6e2ff', '#ffe0a0']][v % 3];
    rug(g, cx, cz + 0.8, 3.2, 2.2, cols[1]);
    sofa(g, cx - 1.2, R.z0 + 1.0 + 2.6, 2.2, cols[0], 0);
    const t = table(g, cx - 1.2, cz + 1.9, 1.1, 0.6, 0.45);
    items(g, t, ['mug', 'book', 'flowers'], 3);
    bed(g, R.x1 - 1.1, R.z0 + 1.25, cols[2]);
    const sh = stepShelf(g, R.x0, cz - 0.4, 2.4, 'left', '#fff2de');
    items(g, sh[0], ['book', 'teddy'], 3); items(g, sh[1], ['mug', 'book'], 2); items(g, sh[2], ['flowers'], 1);
    const kt = table(g, R.x1 - 1.0, R.z1 - 1.0, 1.0, 1.0, 0.75, true);
    items(g, kt, ['mug', 'cupcake'], 2);
    floorLamp(g, R.x0 + 0.4, R.z1 - 0.5);
    plant(g, R.x1 - 0.35, cz + 0.2);
    hideBox(g, R.x1 - 0.75, R.z0 + 0.75);   // back corner, away from the door
    ball(g, cx + 0.6, cz + 1.2, ['#ff5f7a', '#5fc4ff', '#ffd23f'][v % 3]);
  }
  const SHOP_STOCK = { fish: ['can', 'fish', 'can'], yarn: ['yarnball'], bakery: ['cupcake', 'bread'], toys: ['teddy', 'block', 'block'] };
  function furnishShop(g, R, kind, col) {
    const cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2, stock = SHOP_STOCK[kind];
    const back = stepShelf(g, cx, R.z0, R.x1 - R.x0 - 2.4, 'back', '#fff6ea');
    back.forEach((s, i) => items(g, s, stock, 5 - i));
    const left = stepShelf(g, R.x0, cz + 0.6, 3.4, 'left', '#fff6ea'); left.forEach((s, i) => items(g, s, stock, 3 - Math.min(i, 1)));
    const right = stepShelf(g, R.x1, cz + 0.6, 3.4, 'right', '#fff6ea'); right.forEach((s, i) => items(g, s, stock, 3 - Math.min(i, 1)));
    const cn = counter(g, cx + 1.2, cz + 0.6, 2.6, col); items(g, cn, stock, 3);
    const t = table(g, cx - 1.6, cz + 0.9, 1.2, 0.8, 0.7); items(g, t, stock, 3);
    hideBox(g, R.x0 + 0.75, R.z0 + 0.8, 1.05);   // back corner, well away from the door
    if (kind === 'toys' || kind === 'yarn') { ball(g, cx + 0.4, R.z1 - 1.5, '#5fc4ff'); ball(g, cx - 1.0, R.z1 - 1.6, '#ffd23f', 0.13); }
    plant(g, R.x0 + 0.35, R.z1 - 0.35); plant(g, R.x1 - 0.35, R.z1 - 0.35);
  }

  // ------------------------------------------------------------------ outdoor props
  W.lampPosts = [];
  function lampPost(parent, x, z) {
    W.lampPosts.push({ x, z });
    const lg = new THREE.Group(); lg.position.set(x, 0, z); lg.userData.keep = true; parent.add(lg);
    const dark = mat('#3d4350', { rough: 0.5 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.4, 10), dark); pole.position.y = 1.7; pole.castShadow = true; lg.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.6), dark); arm.position.set(0, 3.35, 0.25); lg.add(arm);
    const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.34, 6), new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffe08a', emissiveIntensity: 0.8, roughness: 0.3 })); cage.position.set(0, 3.15, 0.5); lg.add(cage);
    W.lampMats.push(cage.material); { const hs = new THREE.Sprite(haloMat()); hs.scale.setScalar(2.4); hs.position.set(0, 3.15, 0.5); hs.visible = false; lg.add(hs); W.halos.push(hs); }
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.18, 6), dark); cap.position.set(0, 3.41, 0.5); lg.add(cap);
    // a round planter at the foot: cats can hop up on it
    const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, 0.5, 16), M.brick()); pl.position.y = 0.25; pl.castShadow = true; lg.add(pl);
    const soil = new THREE.Mesh(new THREE.CircleGeometry(0.46, 16), mat('#5a4030')); soil.rotation.x = -Math.PI / 2; soil.position.y = 0.505; lg.add(soil);
    for (let i = 0; i < 5; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), mat(['#ff7aa8', '#ffd23f', '#ffffff', '#c9a3ff', '#ff9a3c'][i])); const a = i * 1.3; f.position.set(Math.cos(a) * 0.32, 0.58, Math.sin(a) * 0.32); lg.add(f); }
    topC(x - 0.45, x + 0.45, z - 0.45, z + 0.45, 0.5, 'planter'); addSolidC(x, z, 0.08, 0.08, 3.6);
    addProp(lg, 'bell', { r: 0.5, y: 0.8 });
    nap('planter' + x + z, x, z, 0.5, 0.5);
  }
  function benchP(parent, x, z, ry) { bench(parent, x, z, ry); nap('bench' + x + z, x, z, 0.52, 0.7); }
  function flowerBed(parent, x, z, w, d) {
    tbox(parent, x, 0, z, w, 0.3, d, M.brick(), 1);
    const soil = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.16, d - 0.16), mat('#5a4030')); soil.rotation.x = -Math.PI / 2; soil.position.set(x, 0.305, z); parent.add(soil);
    const cols = ['#ff7aa8', '#ffd23f', '#ffffff', '#c9a3ff', '#ff9a3c'];
    const n = Math.round(w * d * 6), geo = new THREE.SphereGeometry(0.06, 6, 5), im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.8 }), n), Mm = new THREE.Matrix4(), Cc = new THREE.Color();
    for (let i = 0; i < n; i++) { Mm.makeTranslation(x - w / 2 + 0.15 + rnd() * (w - 0.3), 0.38 + rnd() * 0.08, z - d / 2 + 0.15 + rnd() * (d - 0.3)); im.setMatrixAt(i, Mm); im.setColorAt(i, Cc.set(cols[i % 5])); }
    parent.add(im);
    topC(x - w / 2, x + w / 2, z - d / 2, z + d / 2, 0.3, 'planter');
  }
  function fence(parent, x0, z0, x1, z1, col = '#fffaf2') {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 0.5)), fm = mat(col, { rough: 0.7 });
    const g = new THREE.Group(); parent.add(g);
    for (let i = 0; i <= n; i++) { const t = i / n; tbox(g, x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t, 0.08, 0.8, 0.08, fm, 1); }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(L, 0.06, 0.04), fm); rail.position.set((x0 + x1) / 2, 0.6, (z0 + z1) / 2); rail.rotation.y = -Math.atan2(z1 - z0, x1 - x0); g.add(rail);
    const r2 = rail.clone(); r2.position.y = 0.3; g.add(r2);
    addSolid(Math.min(x0, x1) - 0.06, Math.max(x0, x1) + 0.06, Math.min(z0, z1) - 0.06, Math.max(z0, z1) + 0.06, 0.8);
  }


  // ------------------------------------------------------------------ build the light parts (fast, at start)
  W.build = async function () {
    // big ground: textured grass everywhere, forest floor in the woods
    const g0 = grp('ground', 0, -60, 400);
    tplane(g0, (BOUNDS.x0 + BOUNDS.x1) / 2, (BOUNDS.z0 + BOUNDS.z1) / 2, BOUNDS.x1 - BOUNDS.x0 + 60, BOUNDS.z1 - BOUNDS.z0 + 60, pbr('grass', { color: '#cfe8a8', ns: 0.6 }), 3, -0.06);
    const forestMat = M.forest(); forestMat.polygonOffset = true; forestMat.polygonOffsetFactor = -1; forestMat.polygonOffsetUnits = -1;
    tplane(g0, (WOODS.x0 + WOODS.x1) / 2, (WOODS.z0 + WOODS.z1) / 2, WOODS.x1 - WOODS.x0, WOODS.z1 - WOODS.z0, forestMat, 4, -0.04);
    for (const om of [M.dirt(), M.plaza(), M.asphalt()]) { om.polygonOffset = true; om.polygonOffsetFactor = -1; om.polygonOffsetUnits = -2; }
    // invisible walls at the edge of the world (trees line it so it looks natural)
    addSolid(BOUNDS.x0 - 2, BOUNDS.x1 + 2, BOUNDS.z0 - 2, BOUNDS.z0, 99); addSolid(BOUNDS.x0 - 2, BOUNDS.x1 + 2, BOUNDS.z1, BOUNDS.z1 + 2, 99);
    addSolid(BOUNDS.x0 - 2, BOUNDS.x0, BOUNDS.z0, BOUNDS.z1, 99); addSolid(BOUNDS.x1, BOUNDS.x1 + 2, BOUNDS.z0, BOUNDS.z1, 99);
    // the long street: asphalt with lane marks, curbs, sidewalks, lamps
    for (let x = BOUNDS.x0; x < BOUNDS.x1; x += 40) {
      const x1 = Math.min(BOUNDS.x1, x + 40), cx = (x + x1) / 2, L = x1 - x, gs = stChunk(cx);
      tplane(gs, cx, (ST.z0 + ST.z1) / 2, L, ST.z1 - ST.z0, M.asphalt(), 3, -0.008);
      for (let lx = x + 1; lx < x1; lx += 4) plane(gs, lx + 1, (ST.z0 + ST.z1) / 2, 2, 0.16, mat('#f7f1c9'), 0.004);
      // south sidewalk + curb (continuous)
      { const sz = ST.z1 + 0.9; tbox(gs, cx, -0.02, sz, L, 0.1, 1.8, M.side(), 1.2, false); tbox(gs, cx, -0.02, sz - 0.95, L, 0.14, 0.12, mat('#d8d4cc'), 1, false); }
      // north sidewalk + curb (leave a clean T-intersection gap at x = 122.6..129.4 for Animal Control Ave)
      {
        const sz = ST.z0 - 0.9, segs = [];
        if (x1 <= 122.6 || x >= 129.4) segs.push([x, x1]);
        else { if (x < 122.6) segs.push([x, 122.6]); if (x1 > 129.4) segs.push([129.4, x1]); }
        for (const [a, b] of segs) {
          const scx = (a + b) / 2, sL = b - a;
          if (sL > 0.2) { tbox(gs, scx, -0.02, sz, sL, 0.1, 1.8, M.side(), 1.2, false); tbox(gs, scx, -0.02, sz + 0.95, sL, 0.14, 0.12, mat('#d8d4cc'), 1, false); }
        }
      }
    }
    for (let x = BOUNDS.x0 + 10; x <= BOUNDS.x1 - 6; x += 16) { lampPost(stChunk(x), x, ST.z1 + 1.2); }
    for (let x = BOUNDS.x0 + 18; x <= BOUNDS.x1 - 6; x += 16) { if ([0, 27, 40, 53, 93, 126].every(v => Math.abs(x - v) > 5)) lampPost(stChunk(x), x, ST.z0 - 1.2); }
    // paths from the side gates of the yard to the street, crosswalks
    const gh = stChunk(0);
    for (const sx of [-1, 1]) { tplane(gh, sx * 11, 1, 2.2, 22, M.dirt(), 2, -0.014); tplane(gh, sx * 10, 10, 2.4, 2.2, M.dirt(), 2, -0.014); }
    for (const cxw of [-1, 40, 93]) for (let i = 0; i < 6; i++) plane(stChunk(cxw), cxw - 2.5 + i * 1.0, (ST.z0 + ST.z1) / 2, 0.55, ST.z1 - ST.z0 - 0.4, mat('#ffffff'), 0.004);
    // neighbour houses on our side of the street (front doors face the street)
    const cols = [['#f6d6c8', '#c86b5a'], ['#d8e8f6', '#5a7fc8'], ['#fff0c4', '#b88a3a'], ['#e4f6d8', '#5aa86b'], ['#f6e0f0', '#a85a96'], ['#ffe6d0', '#8a5a2b']];
    let ci = 0;
    for (const x of [-24, -38, -52, -66, -80, -94, -108, -122, 24, 38, 52, 66, 80, 94, 108, 122]) { const [c, r] = cols[ci++ % cols.length]; const gx = stChunk(x); house(gx, x, 2, 8, 7, 4.2 + (ci % 3) * 0.5, ci % 4 === 1 ? M.brick() : c, r, null, Math.PI); fence(gx, x - 5, -2.2, x - 1.2, -2.2); fence(gx, x + 1.2, -2.2, x + 5, -2.2); plantTrees('st', 'bush', [{ x: x - 3, z: -1.4, s: 0.8 }, { x: x + 3, z: -1.4, s: 0.8 }]); }
    // street trees along the far sidewalk
    const st = []; for (let x = BOUNDS.x0 + 18; x < BOUNDS.x1 - 4; x += 16) if (Math.abs(x + 8) > 6 && Math.abs(x + 8 - 93) > 6 && Math.abs(x + 8 - 40) > 6 && Math.abs(x + 8 - 126) > 6) st.push({ x: x + 8, z: ST.z0 - 1.4, s: 0.8 });
    plantTrees('st', 'tree', st);
    signPost(gh, -10.6, 12.2, '🗺️', 'Explore', 0);
    signPost(gh, 10.6, 12.2, '🗺️', 'Explore', 0);

    buildPark(); buildRow(); { const ck = buildCottage(); startHouse('cottage', 'Cottage', '🌻', ck, ck.b, '#b88a3a'); } buildTown(); buildAnimalControl(); buildMeadow(); buildLake(); await buildWoods(); buildCamp(); buildCatTownLight(); buildTrails();
    for (const id of Object.keys(groups)) if (/^(street_|row|town|ac_road|meadow|lake|camp)/.test(id)) mergeStatic(groups[id]);
    W.mapCanvas();
    W.ready = true;
  };
  function buildTrails() {
    const g = grp('trails', -40, -80, 120);
    for (const [x0, z0, x1, z1, w] of TRAILS) {
      const horiz = Math.abs(x1 - x0) > Math.abs(z1 - z0);
      const L = Math.hypot(x1 - x0, z1 - z0) + w;
      tplane(g, (x0 + x1) / 2, (z0 + z1) / 2, horiz ? L : w, horiz ? w : L, M.dirt(), 2.5, -0.014);
    }
    // little signposts at the trail crossings
    signPost(g, -31.6, -18.6, '🐾', 'Cat Town', 0.3, '#ffe9b8');
    signPost(g, -36.4, -46.6, '⛺', 'Camp', 0, '#ffe9b8');
    signPost(g, -31.6, -62.6, '🌲', 'Woods', 0, '#e6ffd6');
    signPost(g, 2.2, -88.4, '🏞️', 'Lake', 0, '#d6f0ff');
    signPost(g, 90.6, -84, '⛲', 'Town', 0, '#fff0dc');
  }

  // ------------------------------------------------------------------ houses you can walk into (on the other side of the street)
  function buildRow() {
    const g = grp('row', ROW.cx, ROW.cz, 26);
    const H = [
      { x: 27, wall: M.plaster('#ffe0d0'), roof: M.roofClay(), roofColor: '#c86b5a', floor: plankM(), door: '#5a7fc8', shutter: '#5a7fc8', label: 'Pink House' },
      { x: 40, wall: M.brick(), roof: M.roofGrey('#9fb2d8'), roofColor: '#7f94bd', floor: pbr('wood', { color: '#f2dcc0' }), door: '#c85a5a', shutter: '#3d4350', label: 'Brick House' },
      { x: 53, wall: M.plaster('#e0f2dc'), roof: M.roofGrey('#c8e0b0'), roofColor: '#8ab070', floor: M.tiles(), door: '#8a5a2b', shutter: '#5aa86b', label: 'Green House' },
    ];
    H.forEach((o, i) => {
      const r = building(g, { ...o, z: -27, w: 10, d: 8.4, h: 3.6 });
      furnishHome(g, r.R, i);
      startHouse(['pink', 'brick', 'green'][i], o.label, ['🌷', '🧱', '🌿'][i], r, r.b, o.roofColor);
      tplane(g, o.x, -20.2, 1.8, 3.4, M.side(), 1.2, -0.013);
      fence(g, o.x - 5, -19.4, o.x - 1.2, -19.4); fence(g, o.x + 1.2, -19.4, o.x + 5, -19.4);
      plantTrees('row', 'bush', [{ x: o.x - 3.2, z: -21.6, s: 0.9 }, { x: o.x + 3.2, z: -21.6, s: 0.9 }]);
      flowerBed(g, o.x - 3.4, -32.8, 2.4, 0.8);
    });
    plantTrees('row', 'tree', [{ x: 33.5, z: -30, s: 1 }, { x: 46.5, z: -24, s: 0.9 }, { x: 58.5, z: -30, s: 1.05 }, { x: 21, z: -33, s: 0.9 }]);
    signPost(g, 46.6, -18.4, '🏡', 'Houses', 0, '#ffe9b8');
    coin(g, 27, -27, 0.6); coin(g, 40, -27, 0.6); coin(g, 53, -27, 0.6);
  }

  // ------------------------------------------------------------------ realistic animated water (GFA-43 upgrade)
  // One lightweight procedural ShaderMaterial per surface: layered ripple normals, fresnel sky reflection, sun glints,
  // shallow->deep colour with translucency (see the pebble bed / fish below), underwater caustics and soft shoreline foam.
  // Pure math in the fragment shader (no render targets), WebGL1/WebGL2 compatible, mobile friendly.
  const WATER_VERT = `
    varying vec3 vWPos;
    #include <fog_pars_vertex>
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWPos = wp.xyz;
      vec4 mvPosition = viewMatrix * wp;
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`;
  const WATER_FRAG = `
    uniform float uTime, uNight, uRadius, uRadiusZ, uFoamW, uCaustic, uAlpha;
    uniform vec4 uDock;   // dock rectangle (x0, x1, z0, z1) for foam around the dock; x0 > x1 = none
    uniform vec3 uSunDir, uSunColor, uSky, uShallow, uDeep, uCenter;
    varying vec3 vWPos;
    #include <fog_pars_fragment>
    // cheap hash noise for foam breakup
    float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vnoise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    // layered directional sine waves -> slope (analytic derivative) of the surface height
    vec2 waveSlope(vec2 p, float t) {
      vec2 s = vec2(0.0);
      vec2 d1 = normalize(vec2(1.0, 0.6)), d2 = normalize(vec2(-0.5, 1.0)), d3 = normalize(vec2(0.8, -0.7)), d4 = normalize(vec2(-0.9, -0.4));
      s += d1 * cos(dot(d1, p) * 2.1 + t * 1.3) * 0.070;
      s += d2 * cos(dot(d2, p) * 3.3 - t * 1.7) * 0.050;
      s += d3 * cos(dot(d3, p) * 5.2 + t * 2.3) * 0.030;
      s += d4 * cos(dot(d4, p) * 8.1 - t * 2.9) * 0.018;
      // fine ripple detail (dynamic normal perturbation)
      s += vec2(cos(p.x * 11.0 + p.y * 4.0 + t * 3.1), cos(p.y * 12.0 - p.x * 3.0 - t * 2.6)) * 0.012;
      return s;
    }
    float caustic(vec2 p, float t) {
      float a = sin(p.x * 3.1 + t * 0.9) + sin(p.y * 2.7 - t * 0.7) + sin((p.x + p.y) * 2.2 + t * 1.1);
      float b = sin(p.x * 4.3 - p.y * 3.6 - t * 1.3) + sin(p.y * 5.1 + p.x * 1.4 + t * 0.8);
      float c = pow(clamp(1.0 - abs(a) * 0.36, 0.0, 1.0), 6.0) + pow(clamp(1.0 - abs(b) * 0.5, 0.0, 1.0), 8.0);
      return c;
    }
    void main() {
      vec2 p = vWPos.xz;
      float t = uTime;
      vec2 sl = waveSlope(p, t);
      vec3 N = normalize(vec3(-sl.x, 1.0, -sl.y));
      vec3 V = normalize(cameraPosition - vWPos);
      vec3 L = normalize(uSunDir);
      float ndv = clamp(dot(N, V), 0.0, 1.0);
      float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
      fres = clamp(fres * 1.6, 0.0, 0.85);
      // depth: 0 at the rim/shore, 1 in the middle
      vec2 q = p - uCenter.xz;
      float r = length(vec2(q.x / uRadius, q.y / uRadiusZ));
      float depth = smoothstep(1.0, 0.25, r);
      vec3 body = mix(uShallow, uDeep, depth);
      // underwater caustic shimmer on the bed, fades in deeper/with distance look
      float cau = caustic(p * 1.15 + sl * 2.0, t) * uCaustic;
      body += vec3(0.55, 0.85, 0.9) * cau * (0.35 + 0.4 * (1.0 - depth)) * (1.0 - uNight * 0.7);
      // sky reflection (tinted by the current day / sunset / night fog-sky colour)
      vec3 R = reflect(-V, N);
      float skyUp = clamp(R.y, 0.0, 1.0);
      vec3 skyRef = mix(uSky * 0.92, uSky * 1.12 + vec3(0.04), skyUp);
      vec3 col = mix(body, skyRef, fres * 0.55 + 0.06);
      // sun specular sparkles: tight glints + softer sheen
      vec3 H = normalize(L + V);
      float ndh = clamp(dot(N, H), 0.0, 1.0);
      float glint = pow(ndh, 260.0) * 2.2 + pow(ndh, 48.0) * 0.18;
      float sparkleMask = smoothstep(0.35, 0.9, vnoise(p * 6.0 + vec2(t * 0.7, -t * 0.5)));
      col += uSunColor * (glint * (0.55 + 0.9 * sparkleMask)) * (1.0 - uNight * 0.55);
      // moon glints at night (soft, bluish)
      col += vec3(0.55, 0.65, 1.0) * pow(ndh, 90.0) * 0.35 * uNight;
      // shoreline foam: soft frothy ring hugging the edge, gently lapping
      float edge = 1.0 - r;                       // 0 at rim
      float lap = 0.5 + 0.5 * sin(t * 1.6 + r * 9.0 + vnoise(p * 1.5) * 4.0);
      float fw = uFoamW * (0.75 + 0.45 * lap);
      float foam = smoothstep(fw, 0.0, edge);
      float froth = vnoise(p * 7.0 + vec2(t * 0.35, t * 0.25)) * 0.6 + vnoise(p * 17.0 - vec2(t * 0.5, 0.0)) * 0.4;
      foam *= smoothstep(0.25, 0.75, froth + foam * 0.45);
      foam = clamp(foam, 0.0, 1.0) * 0.85;
      if (uDock.x < uDock.y) {
        vec2 d = max(max(vec2(uDock.x, uDock.z) - p, p - vec2(uDock.y, uDock.w)), vec2(0.0));
        float dd = length(d);
        float inside = step(uDock.x, p.x) * step(p.x, uDock.y) * step(uDock.z, p.y) * step(p.y, uDock.w);
        float df = smoothstep(0.55, 0.0, dd) * smoothstep(0.2, 0.7, froth + 0.25) * (1.0 - inside);
        foam = max(foam, df * 0.8);
      }
      col = mix(col, vec3(0.96, 0.99, 1.0), foam);
      // translucency: shallows clearer (see pebbles/fish), deep a bit richer; foam opaque
      float alpha = mix(uAlpha * 0.66, uAlpha, depth);
      alpha = mix(alpha, 0.92, foam);
      alpha = clamp(alpha + fres * 0.15, 0.0, 1.0);
      gl_FragColor = vec4(col, alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`;
  const waterMats = [];
  function waterMaterial(cx, cz, radius, o = {}) {
    const m = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        uTime: { value: 0 }, uNight: { value: 0 }, uRadius: { value: radius }, uRadiusZ: { value: o.radiusZ ?? radius }, uDock: { value: new THREE.Vector4(1, -1, 0, 0) }, uFoamW: { value: o.foamW ?? 0.08 },
        uCaustic: { value: o.caustic ?? 0.5 }, uAlpha: { value: o.alpha ?? 0.72 },
        uSunDir: { value: new THREE.Vector3(6, 14, 8).normalize() },
        uSunColor: { value: new THREE.Color('#fff4dc') }, uSky: { value: new THREE.Color('#bfe3f5') },
        uShallow: { value: new THREE.Color(o.shallow || '#5fd8d2') }, uDeep: { value: new THREE.Color(o.deep || '#1565b8') },
        uCenter: { value: new THREE.Vector3(cx, 0, cz) },
      }]),
      vertexShader: WATER_VERT, fragmentShader: WATER_FRAG, transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
    });
    waterMats.push(m); return m;
  }
  let waterT = 0;
  function updateWaterLook(dt) {
    waterT += dt;
    const night = W.env ? W.env.night : 0;
    for (const m of waterMats) {
      const u = m.uniforms; u.uTime.value = waterT; u.uNight.value = night;
      if (scene.fog) u.uSky.value.copy(scene.fog.color);
    }
    if (W.fountainFx) W.fountainFx(dt, waterT);
  }
  W.waterMats = waterMats;
  // ------------------------------------------------------------------ town: plaza, fountain, 4 shops you can walk into, more shop fronts
  function buildTown() {
    const gt = grp('town', TOWN.cx, TOWN.cz, 40);
    const P = { x0: TOWN.cx - 20, x1: TOWN.cx + 20, z0: -60, z1: -30 };
    tplane(gt, TOWN.cx, (P.z0 + P.z1) / 2, P.x1 - P.x0, P.z1 - P.z0, M.plaza(), 2, -0.014);
    tplane(gt, TOWN.cx, -24.5, 6, 11, M.plaza(), 2, -0.014);
    const shops = [
      { icon: '🐟', label: 'Fish', color: '#4fa8e8', kind: 'fish', wall: M.plaster('#e0f0ff'), roof: M.roofGrey('#9fb2d8'), roofColor: '#7f94bd', floor: M.tiles() },
      { icon: '🧶', label: 'Yarn', color: '#ff7aa8', kind: 'yarn', wall: M.plaster('#ffe4ee'), roof: M.roofClay(), roofColor: '#c86b5a', floor: plankM() },
      { icon: '🧁', label: 'Bakery', color: '#f2a93b', kind: 'bakery', wall: M.brick(), roof: M.roofGrey('#d8c0a0'), roofColor: '#b0906a', floor: M.tiles() },
      { icon: '🧸', label: 'Toys', color: '#9b6bff', kind: 'toys', wall: M.plaster('#efe4ff'), roof: M.roofGrey('#c0a8f0'), roofColor: '#9b84d0', floor: pbr('wood', { color: '#f2dcc0' }) },
    ];
    shops.forEach((s, i) => {
      const x = TOWN.cx - 21 + i * 14;
      const r = building(gt, { x, z: -66, w: 12, d: 10, h: 4.2, wall: s.wall, roof: s.roof, roofColor: s.roofColor, floor: s.floor, inner: '#fffaf0', door: '#ffffff', shop: s, label: s.label });
      furnishShop(gt, r.R, s.kind, s.color);
    });
    // shop fronts around the plaza (not enterable)
    const fronts = [{ icon: '☕', label: 'Cafe', color: '#8a5a2b' }, { icon: '🌸', label: 'Flowers', color: '#5aa86b' }, { icon: '📚', label: 'Books', color: '#c85a5a' }, { icon: '🍦', label: 'Ice Cream', color: '#ff9ac8' }];
    house(gt, TOWN.cx - 26, -50, 8, 7, 4.4, M.plaster('#fff0dc'), M.roofClay(), fronts[0], Math.PI / 2);
    house(gt, TOWN.cx - 26, -39, 8, 7, 4.4, M.brick(), M.roofGrey('#9fb2d8'), fronts[1], Math.PI / 2);
    house(gt, TOWN.cx + 26, -50, 8, 7, 4.4, M.plaster('#ffe4ee'), M.roofGrey('#c8d4ff'), fronts[2], -Math.PI / 2);
    house(gt, TOWN.cx + 26, -39, 8, 7, 4.4, M.plaster('#e4f6d8'), M.roofClay(), fronts[3], -Math.PI / 2);
    for (const x of [TOWN.cx - 16, TOWN.cx - 7, TOWN.cx + 7, TOWN.cx + 16]) { if (Math.abs(x - TOWN.cx) < 5) continue; house(gt, x, -25, 7, 6, 4.0 + (x % 2) * 0.4, ['#fff6d6', '#f6d6c8', '#d8e8f6', '#f6e0f0'][Math.abs(Math.round(x)) % 4], ['#c8963a', '#c86b5a', '#5a7fc8', '#a85a96'][Math.abs(Math.round(x)) % 4], null, Math.PI); }
    // fountain
    const f = new THREE.Group(); f.position.set(TOWN.cx, 0, TOWN.cz); f.userData.keep = true; gt.add(f);
    const stone = pbr('stone', { color: '#f0ece4' });
    const base = new THREE.Mesh(scaleUV(new THREE.CylinderGeometry(2.6, 2.7, 0.6, 32), 6, 0.5), stone); base.position.y = 0.3; base.castShadow = true; base.receiveShadow = true; f.add(base);
    // raised stone basin wall so the fountain holds real water above the old stone top (cats stand on the basin floor at 0.6)
    const ftnWall = new THREE.Mesh(scaleUV(new THREE.CylinderGeometry(2.68, 2.62, 0.42, 40, 1, true), 6, 0.5), stone); ftnWall.position.y = 0.79; ftnWall.castShadow = true; ftnWall.receiveShadow = true; f.add(ftnWall);
    const ftnLip = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.11, 8, 48), stone); ftnLip.rotation.x = -Math.PI / 2; ftnLip.position.y = 1.0; f.add(ftnLip);
    const ftnFloor = new THREE.Mesh(scaleUV(new THREE.CircleGeometry(2.6, 40), 3, 3), pbr('w_tiles', { color: '#bfe3ee' })); ftnFloor.rotation.x = -Math.PI / 2; ftnFloor.position.y = 0.605; ftnFloor.receiveShadow = true; f.add(ftnFloor);
    const water = new THREE.Mesh(new THREE.CircleGeometry(2.58, 48), waterMaterial(TOWN.cx, TOWN.cz, 2.58, { foamW: 0.07, caustic: 0.55, alpha: 0.66, shallow: '#6fe0dc', deep: '#1f78c4' }));
    water.rotation.x = -Math.PI / 2; water.position.y = 0.9; water.renderOrder = 2; f.add(water); W.fountainWater = water;
    // animated translucent spray: jets arcing from the top bowl out into the basin + mist
    const sprayMat = new THREE.MeshStandardMaterial({ color: '#d8f6ff', emissive: '#9fdcff', emissiveIntensity: 0.25, roughness: 0.1, transparent: true, opacity: 0.55, depthWrite: false });
    const jets = [];
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + 0.2;
      const p0 = new THREE.Vector3(Math.cos(a) * 0.22, 2.35, Math.sin(a) * 0.22), p1 = new THREE.Vector3(Math.cos(a) * 0.95, 2.95, Math.sin(a) * 0.95), p2 = new THREE.Vector3(Math.cos(a) * 1.75, 0.92, Math.sin(a) * 1.75);
      const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
      const jm = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.035, 6, false), sprayMat); jm.renderOrder = 3; f.add(jm); jets.push(jm);
    }
    const dropsN = 90, dpos = new Float32Array(dropsN * 3), dseed = [];
    for (let i = 0; i < dropsN; i++) dseed.push({ a: rnd() * 6.28, k: rnd(), sp: 0.7 + rnd() * 0.6, r: 1.4 + rnd() * 0.6 });
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
    const drops = new THREE.Points(dg, new THREE.PointsMaterial({ color: '#eafaff', size: 0.09, transparent: true, opacity: 0.8, depthWrite: false })); drops.frustumCulled = false; drops.renderOrder = 3; f.add(drops);
    const rippleRings = [];
    for (let i = 0; i < 3; i++) { const rr = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 40), new THREE.MeshBasicMaterial({ color: '#f0fcff', transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide })); rr.rotation.x = -Math.PI / 2; rr.position.y = 0.915; rr.renderOrder = 3; f.add(rr); rippleRings.push(rr); }
    const mist = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 8), new THREE.MeshBasicMaterial({ color: '#e8f8ff', transparent: true, opacity: 0.16, depthWrite: false })); mist.position.y = 2.55; f.add(mist);
    W.fountainFx = (dt, t) => {
      const arr = dg.attributes.position.array;
      for (let i = 0; i < dropsN; i++) {
        const d = dseed[i]; const u = (t * d.sp + d.k) % 1;
        // along the jet arc (quadratic bezier), then splash
        const a = d.a, r0 = 0.22, r1 = 0.95, r2 = d.r;
        const rr = (1 - u) * (1 - u) * r0 + 2 * (1 - u) * u * r1 + u * u * r2;
        const yy = (1 - u) * (1 - u) * 2.35 + 2 * (1 - u) * u * 2.95 + u * u * 0.92;
        arr[i * 3] = Math.cos(a) * rr; arr[i * 3 + 1] = yy; arr[i * 3 + 2] = Math.sin(a) * rr;
      }
      dg.attributes.position.needsUpdate = true;
      sprayMat.opacity = 0.5 + Math.sin(t * 5.0) * 0.07;
      rippleRings.forEach((rr, i) => { const u = (t * 0.55 + i / 3) % 1; rr.scale.setScalar(0.3 + u * 1.5); rr.material.opacity = 0.45 * (1 - u); });
      mist.scale.setScalar(1 + Math.sin(t * 1.7) * 0.12);
    };
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 1.6, 14), stone); col.position.y = 1.1; f.add(col);
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.8, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), stone); bowl.rotation.x = Math.PI; bowl.position.y = 2.0; f.add(bowl);
    const cat = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), stone); cat.position.y = 2.2; f.add(cat);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.2, 4), stone); e.position.set(s * 0.15, 2.5, 0); f.add(e); }
    W.fountain = { obj: f, drops: [] };
    C().push({ x0: TOWN.cx - 2.5, x1: TOWN.cx + 2.5, z0: TOWN.cz - 2.5, z1: TOWN.cz + 2.5, h: 0.6, top: true, kind: 'fountain' });
    addSolidC(TOWN.cx, TOWN.cz, 0.4, 0.4, 3);
    for (const [x, z, ry] of [[TOWN.cx - 7, TOWN.cz + 6, Math.PI], [TOWN.cx + 7, TOWN.cz + 6, Math.PI], [TOWN.cx - 7, TOWN.cz - 6, 0], [TOWN.cx + 7, TOWN.cz - 6, 0]]) benchP(gt, x, z, ry);
    for (const [x, z] of [[P.x0 + 2, P.z0 + 2], [P.x1 - 2, P.z0 + 2], [P.x0 + 2, P.z1 - 2], [P.x1 - 2, P.z1 - 2], [TOWN.cx - 12, TOWN.cz], [TOWN.cx + 12, TOWN.cz]]) lampPost(gt, x, z);
    for (const [x, z] of [[TOWN.cx - 10, -36], [TOWN.cx + 10, -36], [TOWN.cx - 10, -56], [TOWN.cx + 10, -56]]) flowerBed(gt, x, z, 3, 1.2);
    plantTrees('town', 'tree', [[-17, -33], [17, -33], [-17, -57.5], [17, -57.5]].map(([dx, z]) => ({ x: TOWN.cx + dx, z, s: 0.85 })));
    plantTrees('town', 'bush', [[-3.5, -59], [3.5, -59], [-10.5, -59], [10.5, -59], [-24.5, -59.4], [24.5, -59.4]].map(([dx, z]) => ({ x: TOWN.cx + dx, z, s: 0.75 })));
    // market stalls with things to knock off
    for (const [x, z, k, c] of [[TOWN.cx - 4, -33.5, 'bread', '#f2a93b'], [TOWN.cx + 4, -33.5, 'flowers', '#5aa86b']]) {
      const t = table(gt, x, z, 2, 0.9, 0.8);
      const aw = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.06, 1.3), new THREE.MeshStandardMaterial({ map: canvasTex(128, 16, (cc, w, h) => { for (let i = 0; i < 8; i++) { cc.fillStyle = i % 2 ? '#ffffff' : c; cc.fillRect(i * 16, 0, 16, h); } }) })); aw.position.set(x, 2.1, z); aw.userData.keep = true; gt.add(aw);
      for (const s of [-1, 1]) tbox(gt, x + s * 1.05, 0, z - 0.4, 0.06, 2.1, 0.06, woodM(), 1);
      items(gt, t, [k], 4);
    }
    ball(gt, TOWN.cx + 4, TOWN.cz + 4, '#ff5f7a', 0.2);
    signPost(gt, TOWN.cx - 4, -19.6, '⛲', 'Town', 0, '#fff0dc');
    coin(gt, TOWN.cx, TOWN.cz + 3.5, 0.5); coin(gt, TOWN.cx - 3, TOWN.cz + 3.5, 0.5); coin(gt, TOWN.cx + 3, TOWN.cz + 3.5, 0.5);
  }

  // ------------------------------------------------------------------ Animal Control Ave, North Road, Drop-Off Bay & Enterable Animal Control Center
  function buildAnimalControl() {
    const gr = grp('ac_road', 118, -55, 72);
    const laneMat = mat('#f7f1c9');
    // separate asphalt materials with polygonOffset so overlapping road layers never z-fight / blink on iPhone
    const acAveMat = M.asphalt().clone(), northMat = M.asphalt().clone();
    acAveMat.polygonOffset = true; acAveMat.polygonOffsetFactor = -1; acAveMat.polygonOffsetUnits = -2;
    northMat.polygonOffset = true; northMat.polygonOffsetFactor = -2; northMat.polygonOffsetUnits = -4;
    const curbMat = mat('#d8d4cc');
    const markMat = mat('#ffffff');
    // Animal Control Ave: x = 123..129 (center 126, width 6m), from Main Street (z = -13) to z = -87
    tplane(gr, 126, -50, 6, 74, acAveMat, 3, -0.004);
    for (let z = -18; z >= -82; z -= 4) plane(gr, 126, z, 0.16, 2, laneMat, 0.008);
    // West sidewalk + curb along Animal Control Ave (z = -80.1..-16.9)
    tbox(gr, 122.1, -0.02, -48.5, 1.8, 0.1, 63.2, M.side(), 1.2, false);
    tbox(gr, 123.05, -0.02, -48.5, 0.12, 0.14, 63.2, curbMat, 1, false);
    // East sidewalk + curb along Animal Control Ave (z = -87.9..-16.9)
    tbox(gr, 129.9, -0.02, -52.4, 1.8, 0.1, 71.0, M.side(), 1.2, false);
    tbox(gr, 128.95, -0.02, -52.4, 0.12, 0.14, 71.0, curbMat, 1, false);
    for (const lz of [-26, -44, -62, -80]) lampPost(gr, 130.2, lz);
    lampPost(gr, 121.8, -75);

    // North East-West Road: z = -87..-81 (center -84, width 6m), from x = 98 to x = 129
    tplane(gr, 113.5, -84, 31, 6, northMat, 3, 0.0);
    for (let x = 104; x <= 122; x += 4) plane(gr, x, -84, 2, 0.16, laneMat, 0.008);
    // South sidewalk + curb along North Road (x = 98..122.5)
    tbox(gr, 110.25, -0.02, -80.1, 24.5, 0.1, 1.8, M.side(), 1.2, false);
    tbox(gr, 110.25, -0.02, -81.05, 24.5, 0.14, 0.12, curbMat, 1, false);
    // North sidewalk + curb split around the drop-off bay apron (x = 105..119)
    tbox(gr, 101.5, -0.02, -87.9, 7.0, 0.1, 1.8, M.side(), 1.2, false);
    tbox(gr, 101.5, -0.02, -86.95, 7.0, 0.14, 0.12, curbMat, 1, false);
    tbox(gr, 124.5, -0.02, -87.9, 11.0, 0.1, 1.8, M.side(), 1.2, false);
    tbox(gr, 124.5, -0.02, -86.95, 11.0, 0.14, 0.12, curbMat, 1, false);
    lampPost(gr, 104.2, -87.8);
    lampPost(gr, 119.8, -87.8);

    // Paved Drop-Off Bay / Driveway Apron right in front of the Animal Control Center (x = 105..119, z = -89..-87)
    tplane(gr, 112, -88.0, 14.0, 2.2, M.side(), 2, 0.004);
    // Painted drop-off bay lines on asphalt in front of the front door (x = 108..116, z = -86.6)
    plane(gr, 112, -86.6, 8.0, 0.14, laneMat, 0.008);
    plane(gr, 108, -85.7, 0.14, 1.9, laneMat, 0.008);
    plane(gr, 116, -85.7, 0.14, 1.9, laneMat, 0.008);
    // Marked asphalt parking spot for the static backup van at (101.5, -84)
    plane(gr, 101.5, -82.5, 5.2, 0.12, markMat, 0.008);
    plane(gr, 101.5, -85.5, 5.2, 0.12, markMat, 0.008);
    plane(gr, 98.9, -84.0, 0.12, 3.0, markMat, 0.008);

    // Enterable Animal Control Center building (w = 14, d = 10, h = 4.2, door facing +z at x = 112, z = -89)
    const gac = grp('ac_center', 112, -98, 40);
    const r = building(gac, {
      x: 112, z: -98, w: 14, d: 18, h: 4.2,
      wall: M.plaster('#e8eef5'), roof: M.roofGrey('#5b7da8'), roofColor: '#5b7da8',
      floor: M.tiles(), inner: '#f7fbff', door: '#4a76a8', shutter: '#5b7da8',
      label: 'Animal Control Center'
    });
    // Exterior "Animal Control Center" sign mounted on the front wall (fades cleanly when inside)
    const signTex = canvasTex(512, 96, (c, w, h) => {
      c.fillStyle = '#3b5f8a'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#ffffff'; c.lineWidth = 6; c.strokeRect(5, 5, w - 10, h - 10);
      c.fillStyle = '#ffffff'; c.font = 'bold 34px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('🐾 ANIMAL CONTROL CENTER', w / 2, h / 2 + 2);
    });
    const signMesh = new THREE.Mesh(new THREE.BoxGeometry(6.6, 1.05, 0.12), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 }));
    signMesh.position.set(112, 3.35, -89 + 0.08);
    r.b.sides.front.add(signMesh);

    // Friendly check-in counter in front-right corner (wide >= 4.5m open center aisle from door z=-89 to kennels z=-97.6)
    const deskX = 116.5, deskZ = -91.3, deskW = 2.6, deskD = 0.85, deskH = 0.98;
    const deskM = mat('#dce6f2', { rough: 0.55 }), topM = mat('#5b7da8', { rough: 0.45 });
    tbox(r.g, deskX, 0, deskZ, deskW, deskH - 0.08, deskD, deskM, 1);
    tbox(r.g, deskX, deskH - 0.08, deskZ, deskW + 0.12, 0.08, deskD + 0.12, topM, 1);
    topC(deskX - deskW / 2, deskX + deskW / 2, deskZ - deskD / 2, deskZ + deskD / 2, deskH, 'acDesk');

    // Store layout + placeholder slots for upcoming Meshy interior props (reception desk, checkup table, supply shelf)
    W.animalControl = {
      b: r.b, R: r.R, g: r.g, x: 112, z: -98, w: 14, d: 18,
      door: { x: 112, z: -89 },
      dropOff: { x: 112, z: -84 },
      vanPark: { x: 101.5, z: -84 },
      guardSpot: { x: 116.2, z: -92.5 },
      propSlots: {
        reception: { x: 116.5, z: -91.3 },
        checkupTable: { x: 106.8, z: -92.2 },
        supplyShelf: { x: 117.6, z: -95.0 },
      },
    };
  }

  // ------------------------------------------------------------------ meadow (flowers, bushes, rocks) and the lake with a dock
  function buildMeadow() {
    const g = grp('meadow', MEADOW.cx, MEADOW.cz, 46);
    const fl = [], bu = [], tr = [];
    for (let i = 0; i < 160; i++) { const x = MEADOW.x0 + rnd() * (MEADOW.x1 - MEADOW.x0), z = MEADOW.z0 + rnd() * (MEADOW.z1 - MEADOW.z0); if (nearTrail(x, z, 1.2) || (Math.abs(x - 40) < 7 && Math.abs(z + 66) < 6.5)) continue; fl.push({ x, z, s: 1 + rnd() * 0.8, ry: rnd() * 6 }); }
    instance(g, ctx.N('flower_purpleB'), fl.slice(0, 55), 2.2, 0); instance(g, ctx.N('flower_yellowB'), fl.slice(55, 110), 2.2, 0); instance(g, ctx.N('flower_redA') , fl.slice(110), 2.2, 0);
    for (let i = 0; i < 26; i++) { const x = MEADOW.x0 + 3 + rnd() * (MEADOW.x1 - MEADOW.x0 - 6), z = MEADOW.z0 + 3 + rnd() * (MEADOW.z1 - MEADOW.z0 - 6); if (nearTrail(x, z, 2) || (Math.abs(x - 40) < 8 && Math.abs(z + 66) < 7)) continue; bu.push({ x, z, s: 0.8 + rnd() * 0.6 }); }
    for (let i = 0; i < 14; i++) { const x = MEADOW.x0 + 3 + rnd() * (MEADOW.x1 - MEADOW.x0 - 6), z = MEADOW.z0 + 3 + rnd() * (MEADOW.z1 - MEADOW.z0 - 6); if (nearTrail(x, z, 3) || (Math.abs(x - 40) < 9 && Math.abs(z + 66) < 8)) continue; tr.push({ x, z, s: 0.9 + rnd() * 0.4 }); }
    plantTrees('meadow', 'bush', bu); plantTrees('meadow', 'tree', tr.slice(0, 7)); plantTrees('meadow', 'tree_b', tr.slice(7));
    // big flat rocks to sun on
    const rock = pbr('stone', { color: '#d8d4cc' });
    for (const [x, z, s] of [[8, -66, 1.2], [30, -80, 1.5], [-14, -92, 1.1], [44, -94, 1.3]]) {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), rock); m.scale.set(s * 1.3, s * 0.45, s); m.position.set(x, s * 0.2, z); m.castShadow = true; m.receiveShadow = true; g.add(m);
      topC(x - s * 0.9, x + s * 0.9, z - s * 0.7, z + s * 0.7, s * 0.55, 'rock'); nap('rock' + x, x, z, s * 0.55, 0.8);
    }
    for (const [x, z] of [[4, -60], [24, -86], [-10, -78]]) benchP(g, x, z, 0);
    for (let i = 0; i < 6; i++) ball(g, 14 + i * 0.5, -72 - (i % 2) * 0.6, ['#ff5f7a', '#5fc4ff', '#ffd23f'][i % 3], 0.2);
    fence(g, MEADOW.x0, MEADOW.z1, -2, MEADOW.z1); fence(g, 2, MEADOW.z1, 18, MEADOW.z1);
    signPost(g, 3.2, -57, '🌼', 'Meadow', 0, '#fff6c8');
    coin(g, 30, -80, 1.4); coin(g, -14, -92, 1.0); coin(g, 44, -94, 1.2);
  }
  function buildLake() {
    const g = grp('lake', LAKE.cx, LAKE.cz, 34);
    const sand = new THREE.Mesh(new THREE.CircleGeometry(1, 48), M.dirt()); sand.scale.set(LAKE.rx + 3, LAKE.rz + 3, 1); sand.rotation.x = -Math.PI / 2; sand.position.set(LAKE.cx, -0.004, LAKE.cz); sand.receiveShadow = true; g.add(sand);
    scaleUV(sand.geometry, 10, 10);
    const lakeBed = new THREE.Mesh(scaleUV(new THREE.CircleGeometry(1, 48), 9, 9), pbr('w_dirt', { color: '#b9b39a' })); lakeBed.scale.set(LAKE.rx, LAKE.rz, 1); lakeBed.rotation.x = -Math.PI / 2; lakeBed.position.set(LAKE.cx, 0.0, LAKE.cz); lakeBed.receiveShadow = true; g.add(lakeBed);
    const water = new THREE.Mesh(new THREE.CircleGeometry(1, 72), waterMaterial(LAKE.cx, LAKE.cz, LAKE.rx, { radiusZ: LAKE.rz, foamW: 0.045, caustic: 0.45, alpha: 0.74, shallow: '#62d2c8', deep: '#12539f' }));
    water.scale.set(LAKE.rx, LAKE.rz, 1); water.rotation.x = -Math.PI / 2; water.position.set(LAKE.cx, 0.34, LAKE.cz); water.renderOrder = 2; water.userData.keep = true; g.add(water); W.lakeWater = water;
    water.material.uniforms.uDock.value.set(LAKE.cx - 1.2, LAKE.cx + 1.2, LAKE.cz + 4, LAKE.cz + LAKE.rz + 1.5);
    // the dock goes out over the water (a hole in the lake's collider lets cats walk on it)
    const dz0 = LAKE.cz + LAKE.rz + 1.5, dz1 = LAKE.cz + 4, dx = LAKE.cx;
    const plank = plankM();
    tbox(g, dx, 0.1, (dz0 + dz1) / 2, 2.4, 0.34, dz0 - dz1, plank, 1);   // deck top 0.44, above the raised lake water (0.34)
    for (let z = dz1 + 0.3; z < dz0; z += 2) for (const s of [-1, 1]) tbox(g, dx + s * 1.1, -0.4, z, 0.16, 0.8, 0.16, woodM(), 1);
    topC(dx - 1.2, dx + 1.2, dz1, dz0, 0.44, 'dock');
    ellipses.push({ water: true, cx: LAKE.cx, cz: LAKE.cz, rx: LAKE.rx - 0.3, rz: LAKE.rz - 0.3, holes: [{ x0: dx - 1.2, x1: dx + 1.2, z0: dz1, z1: dz0 + 1 }] });
    // dock end: things that can roll into... no, they stop at the edge (kid-safe: nothing is lost)
    benchP(g, dx, dz1 + 1.2, Math.PI);
    hideBox(g, dx + 0.6, dz1 + 3.0);
    // lily pads, reeds and rocks around the shore
    for (let i = 0; i < 16; i++) { const a = rnd() * 6.28, rr = 0.5 + rnd() * 0.4; const lily = new THREE.Mesh(new THREE.CircleGeometry(0.5 + rnd() * 0.3, 14, 0.3, Math.PI * 1.8), mat('#5fae55')); lily.rotation.x = -Math.PI / 2; lily.position.set(LAKE.cx + Math.cos(a) * LAKE.rx * rr, 0.355, LAKE.cz + Math.sin(a) * LAKE.rz * rr); g.add(lily); }
    const reeds = []; for (let i = 0; i < 40; i++) { const a = rnd() * 6.28; const x = LAKE.cx + Math.cos(a) * (LAKE.rx + 1), z = LAKE.cz + Math.sin(a) * (LAKE.rz + 1); if (Math.abs(x - dx) < 3 && z > LAKE.cz) continue; reeds.push({ x, z, s: 0.5 + rnd() * 0.3 }); }
    plantTrees('lake', 'bush_b', reeds);
    const tr = []; for (let i = 0; i < 26; i++) { const a = i / 26 * 6.28; const x = LAKE.cx + Math.cos(a) * (LAKE.rx + 7 + rnd() * 6), z = LAKE.cz + Math.sin(a) * (LAKE.rz + 6 + rnd() * 5); if (z > LAKE.cz + LAKE.rz && Math.abs(x - dx) < 6) continue; if (z > BOUNDS.z0 + 2) tr.push({ x, z, s: 0.9 + rnd() * 0.5 }); }
    plantTrees('lake', 'pine', tr.filter((t, i) => i % 2)); plantTrees('lake', 'tree', tr.filter((t, i) => !(i % 2)));
    coin(g, dx, dz1 + 0.6, 0.7);
  }

  // ------------------------------------------------------------------ woods: lots of leafy and pine trees, chunked; logs and mushrooms
  async function buildWoods() {
    const gw = grp('woods', WOODS.cx, WOODS.cz, 90);
    const kinds = { pine: [], pine_b: [], tree: [], tree_b: [] }, K = Object.keys(kinds);
    const clear = (x, z) => Math.hypot(x - CATTOWN.cx, z - CATTOWN.cz) < CATTOWN.r + 3 || Math.hypot(x - CAMP.x, z - CAMP.z) < 8 || nearTrail(x, z, 2.4) || (z > ST.z0 - 4);
    for (let i = 0; i < 620; i++) {
      const x = WOODS.x0 + 1 + rnd() * (WOODS.x1 - WOODS.x0 - 2), z = WOODS.z0 + 1 + rnd() * (WOODS.z1 - WOODS.z0 - 2);
      if (clear(x, z)) continue;
      kinds[K[i % 4]].push({ x, z, s: 0.8 + rnd() * 0.5, ry: rnd() * 6.28 });
    }
    // a soft edge of pines around the whole world
    for (let x = BOUNDS.x0 + 2; x <= BOUNDS.x1 - 2; x += 5) { kinds.pine.push({ x, z: BOUNDS.z0 + 2 + rnd() * 2, s: 1 + rnd() * 0.3 }); }
    for (let z = BOUNDS.z0 + 6; z <= BOUNDS.z1 - 2; z += 5) { kinds.pine_b.push({ x: BOUNDS.x0 + 2 + rnd() * 2, z, s: 1 + rnd() * 0.3 }); if (z < -22 || z > 8) kinds.pine.push({ x: BOUNDS.x1 - 2 - rnd() * 2, z, s: 1 + rnd() * 0.3 }); }
    for (let x = BOUNDS.x0 + 4; x <= BOUNDS.x1 - 4; x += 6) if (Math.abs(x) > 12) kinds.tree.push({ x, z: BOUNDS.z1 - 2, s: 1 });
    for (const k of K) plantTrees('woods', k, kinds[k]);
    W._treePts = K.flatMap(k => kinds[k]);
    const bu = []; for (let i = 0; i < 90; i++) { const x = WOODS.x0 + 2 + rnd() * (WOODS.x1 - WOODS.x0 - 4), z = WOODS.z0 + 2 + rnd() * (WOODS.z1 - WOODS.z0 - 4); if (!clear(x, z)) bu.push({ x, z, s: 0.7 + rnd() * 0.6 }); }
    plantTrees('woods', 'bush', bu);
    const deco = []; for (let i = 0; i < 90; i++) { const x = WOODS.x0 + 2 + rnd() * (WOODS.x1 - WOODS.x0 - 4), z = WOODS.z0 + 2 + rnd() * (WOODS.z1 - WOODS.z0 - 4); if (clear(x, z)) continue; deco.push({ x, z, s: 1 + rnd(), ry: rnd() * 6 }); }
    instance(gw, ctx.N('mushroom_redGroup'), deco.slice(0, 40), 2.0, 0);
    instance(gw, ctx.N('stump_round'), deco.slice(40, 60), 2.2, 0.3);
    instance(gw, ctx.N('log'), deco.slice(60), 2.2, 0);
  }
  function buildCamp() {
    const g = grp('camp', CAMP.x, CAMP.z, 14);
    tplane(g, CAMP.x, CAMP.z, 12, 10, M.dirt(), 2, -0.014);
    ctx.place(ctx.N('campfire_logs'), CAMP.x, CAMP.z, { s: 2.2, parent: g }); addSolidC(CAMP.x, CAMP.z, 0.5, 0.5, 0.6);
    // a little tent you can walk into and nap in
    const tent = new THREE.Mesh(new THREE.ConeGeometry(2.0, 2.2, 4, 1, true), new THREE.MeshStandardMaterial({ color: '#ff9a6b', roughness: 0.9, side: THREE.DoubleSide })); tent.rotation.y = Math.PI / 4; tent.position.set(CAMP.x - 3.6, 1.1, CAMP.z - 2.6); tent.castShadow = true; tent.userData.keep = true; g.add(tent);
    rug(g, CAMP.x - 3.6, CAMP.z - 2.6, 1.6, 1.6, '#ffe0a0', true); nap('tent', CAMP.x - 3.6, CAMP.z - 2.6, 0.02, 0.8);
    for (const [x, z, ry] of [[CAMP.x + 2.2, CAMP.z, Math.PI / 2], [CAMP.x, CAMP.z + 2.2, 0], [CAMP.x - 1.6, CAMP.z + 1.6, 0.8]]) {
      const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.8, 10), M.bark()); lg.rotation.z = Math.PI / 2; lg.rotation.y = ry; lg.position.set(x, 0.28, z); lg.castShadow = true; g.add(lg);
      const hx = Math.abs(Math.cos(ry)) * 0.9 + 0.28, hz = Math.abs(Math.sin(ry)) * 0.9 + 0.28; topC(x - hx, x + hx, z - hz, z + hz, 0.56, 'log'); nap('log' + x, x, z, 0.56, 0.6);
    }
    lampPost(g, CAMP.x + 4.5, CAMP.z - 3);
    hideBox(g, CAMP.x + 3.4, CAMP.z + 3.2);
    coin(g, CAMP.x - 3.6, CAMP.z - 2.6, 0.5);
  }


  // ------------------------------------------------------------------ houses a non-sister animal can start in (many players can share one)
  W.startHouses = [];
  function startHouse(id, label, icon, r, b, roofColor) {
    const R = r.R; const sx = (R.x0 + R.x1) / 2, sz = R.z1 - 1.0;
    const h = { id, label, icon, x: b.door.x, z: b.door.z, spawn: { x: sx, z: sz, yaw: Math.PI }, roof: roofColor, spawnSpread: 0.9 };
    W.startHouses.push(h);
    W.places.push({ id: 'house_' + id, icon, label, x: b.door.x, z: b.door.z + 1.6, area: 'houses', house: true });
    return h;
  }
  // a spot inside a start house for player n (so several players never stack on one spot)
  W.houseSpawn = function (id, n = 0) {
    const h = W.startHouses.find(s => s.id === id) || W.startHouses[0]; if (!h) return null;
    const a = n * 2.399, r = n ? 0.5 + 0.25 * Math.sqrt(n) : 0;
    return { x: h.spawn.x + Math.cos(a) * Math.min(r, 1.4), z: h.spawn.z + Math.sin(a) * Math.min(r, 0.6), yaw: h.spawn.yaw, house: h };
  };
  W.houseThumb = function (id, w = 240, hgt = 180) {
    const h = W.startHouses.find(s => s.id === id); const c = document.createElement('canvas'); c.width = w; c.height = hgt; const g = c.getContext('2d');
    const sky = g.createLinearGradient(0, 0, 0, hgt); sky.addColorStop(0, '#bfe3ff'); sky.addColorStop(1, '#eaf7ff'); g.fillStyle = sky; g.fillRect(0, 0, w, hgt);
    g.fillStyle = '#9fd67a'; g.fillRect(0, hgt * 0.78, w, hgt);
    const wall = { pink: '#ffe0d0', brick: '#d9826a', green: '#e0f2dc', cottage: '#fff0c4' }[id] || '#fff';
    g.fillStyle = wall; g.fillRect(w * 0.22, hgt * 0.42, w * 0.56, hgt * 0.4);
    if (id === 'brick') { g.strokeStyle = '#b8644e'; g.lineWidth = 2; for (let y = hgt * 0.46; y < hgt * 0.82; y += 9) { g.beginPath(); g.moveTo(w * 0.22, y); g.lineTo(w * 0.78, y); g.stroke(); } }
    g.fillStyle = h ? h.roof : '#c86b5a'; g.beginPath(); g.moveTo(w * 0.14, hgt * 0.44); g.lineTo(w * 0.5, hgt * 0.14); g.lineTo(w * 0.86, hgt * 0.44); g.closePath(); g.fill();
    g.fillStyle = '#8a5a2b'; g.fillRect(w * 0.45, hgt * 0.58, w * 0.1, hgt * 0.24); g.fillStyle = '#ffd76a'; g.beginPath(); g.arc(w * 0.53, hgt * 0.71, 3, 0, 7); g.fill();
    g.fillStyle = '#bfe3ff'; g.strokeStyle = '#fff'; g.lineWidth = 4; for (const x of [0.28, 0.62]) { g.fillRect(w * x, hgt * 0.52, w * 0.1, hgt * 0.12); g.strokeRect(w * x, hgt * 0.52, w * 0.1, hgt * 0.12); }
    g.fillStyle = '#5f9a4c'; for (const x of [0.12, 0.88]) { g.beginPath(); g.arc(w * x, hgt * 0.74, hgt * 0.1, 0, 7); g.fill(); }
    return c.toDataURL('image/png');
  };

  // a fourth walk-in house: a cosy cottage at the edge of the meadow
  function buildCottage() {
    const g = grp('cottage', 40, -64, 18);
    const r = building(g, { x: 40, z: -66, w: 9, d: 8, h: 3.4, wall: M.plaster('#fff0c4'), roof: M.roofClay(), roofColor: '#b88a3a', floor: plankM(), door: '#5aa86b', shutter: '#5aa86b', label: 'Cottage' });
    furnishHome(g, r.R, 1);
    tplane(g, 40, -60.2, 1.6, 2.6, M.dirt(), 2, -0.014);
    plantTrees('cottage', 'bush', [{ x: 36.5, z: -61.3, s: 0.8 }, { x: 43.5, z: -61.3, s: 0.8 }]);
    fence(g, 34, -60.6, 39, -60.6); fence(g, 41, -60.6, 46, -60.6);
    return r;
  }

  function buildCatTownLight() {
    // Cat Town sits deep in the woods; everything here is placed relative to its middle
    const OX = CATTOWN.cx + 46, OZ = CATTOWN.cz + 36;
    const g = grp('cattown', CATTOWN.cx, CATTOWN.cz, 22);
    const clearingMat = pbr('grass', { color: '#d8f0b0', ns: 0.5 });
    clearingMat.polygonOffset = true; clearingMat.polygonOffsetFactor = -2; clearingMat.polygonOffsetUnits = -2;
    const clearing = new THREE.Mesh(scaleUV(new THREE.CircleGeometry(CATTOWN.r, 48), 8, 8), clearingMat);
    clearing.rotation.x = -Math.PI / 2; clearing.position.set(CATTOWN.cx, -0.02, CATTOWN.cz); clearing.receiveShadow = true; g.add(clearing);
    for (let i = 0; i < 9; i++) { const x = -36 - i * 1.2 + OX, z = -25 - i * 0.9 + OZ; const s = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), mat('#f3e6cf')); s.rotation.x = -Math.PI / 2; s.position.set(x, -0.005, z); g.add(s); }
    const mats = [['#ff9ac8', -48, -27], ['#7ad3ff', -45.5, -26.5], ['#ffcf5a', -43, -27.2], ['#9be37a', -50, -29], ['#c9a3ff', -41, -28.8]].map(([c, x, z]) => [c, x + OX, z + OZ]);
    for (const [c, x, z] of mats) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.06, 24), mat(c)); m.position.set(x, 0.03, z); m.receiveShadow = true; g.add(m); }
    W.catMats = mats.map(([c, x, z]) => ({ x, z, h: 0.06 }));
    ctx.place(ctx.N('campfire_logs'), -46 + OX, -30.5 + OZ, { s: 2.2, parent: g });
    addSolidC(-46 + OX, -30.5 + OZ, 0.5, 0.5, 0.6);
    for (const [x0, z0] of [[-35, -30], [-52, -26], [-36, -48], [-60, -30]]) { const x = x0 + OX, z = z0 + OZ; box(g, x, 0, z, 0.1, 1.6, 0.1, '#5a3b1a'); const l = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), new THREE.MeshStandardMaterial({ color: '#fff0b0', emissive: '#ffc94a', emissiveIntensity: 0.9 })); l.position.set(x, 1.75, z); g.add(l); addSolidC(x, z, 0.08, 0.08, 2); }
    hideBox(g, -33.5 + OX, -33 + OZ); hideBox(g, -33 + OX, -36.2 + OZ);
    ball(g, -44 + OX, -29 + OZ, '#ff9ac8'); ball(g, -47.5 + OX, -28.2 + OZ, '#7ad3ff', 0.13);
    buildBallPit(g, -30.2 + OX, -34.8 + OZ);
  }


  W.placeYarns = function () {
    yarn(-14, -27.5, 0.52);                  // park bench
    yarn(POND.x - POND.r - 1, POND.z, 0);    // pond side
    yarn(TOWN.cx + 2.6, TOWN.cz + 1.6, 0.6);  // fountain edge
    yarn(TOWN.cx - 21, -68.4, 1.6);          // top shelf in the fish shop
    yarn(53, -29.5, 0.56);                   // on a bed in the green house
    yarn(LAKE.cx, LAKE.cz + 4.6, 0.25);       // end of the dock
    yarn(CAMP.x - 3.6, CAMP.z - 2.6, 0);      // in the tent
    yarn(-118, -140, 0);                      // deep woods
    yarn(-43 + CATTOWN.cx + 46, -27.5 + CATTOWN.cz + 36, 0.06); // cat town mats
    yarn(TREEHOUSE.x + 0.8, TREEHOUSE.z + 1, null);   // inside the tree house (placed on its floor when it loads)
    yarn(MANSION.x - 3, MANSION.z + 1.5, null);      // inside the mansion
  };

  // ------------------------------------------------------------------ illustrated map (drawn once, shared by the Map screen and the minimap)
  const MAPS = 5;   // pixels per meter
  W.mapCanvas = function () {
    if (W._map) return W._map;
    const w = Math.round((BOUNDS.x1 - BOUNDS.x0) * MAPS), h = Math.round((BOUNDS.z1 - BOUNDS.z0) * MAPS);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d');
    const X = x => (x - BOUNDS.x0) * MAPS, Z = z => (z - BOUNDS.z0) * MAPS, S = v => v * MAPS;
    let s = 3; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    // paper-like grass with little strokes
    g.fillStyle = '#bfe39a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(120,180,80,0.25)' : 'rgba(240,255,210,0.3)'; g.fillRect(r() * w, r() * h, 2, 5); }
    const rr = (x0, x1, z0, z1, col, rad = 10) => { g.fillStyle = col; g.beginPath(); g.roundRect(X(x0), Z(z0), S(x1 - x0), S(z1 - z0), rad); g.fill(); };
    // woods floor
    rr(WOODS.x0, WOODS.x1, WOODS.z0, WOODS.z1, '#8cc46a', 40);
    // meadow flowers
    rr(MEADOW.x0, MEADOW.x1, MEADOW.z0, MEADOW.z1, '#c8eba0', 30);
    for (let i = 0; i < 700; i++) { g.fillStyle = ['#ff8ab8', '#ffd84a', '#ffffff', '#c9a3ff'][i % 4]; g.beginPath(); g.arc(X(MEADOW.x0 + r() * (MEADOW.x1 - MEADOW.x0)), Z(MEADOW.z0 + r() * (MEADOW.z1 - MEADOW.z0)), 2.2, 0, 7); g.fill(); }
    // park + hedge
    rr(PARK.x0, PARK.x1, PARK.z0, PARK.z1, '#a4dc78', 18); g.strokeStyle = '#4f8a3c'; g.lineWidth = S(0.8); g.strokeRect(X(PARK.x0), Z(PARK.z0), S(PARK.x1 - PARK.x0), S(PARK.z1 - PARK.z0));
    // trails
    g.strokeStyle = '#e2c995'; g.lineCap = 'round';
    for (const [x0, z0, x1, z1, tw] of TRAILS) { g.lineWidth = S(tw); g.beginPath(); g.moveTo(X(x0), Z(z0)); g.lineTo(X(x1), Z(z1)); g.stroke(); }
    // lake + pond
    const water = (cx, cz, rx, rz) => { g.fillStyle = '#f0dcae'; g.beginPath(); g.ellipse(X(cx), Z(cz), S(rx + 2), S(rz + 2), 0, 0, 7); g.fill(); const wg = g.createRadialGradient(X(cx), Z(cz), 0, X(cx), Z(cz), S(Math.max(rx, rz))); wg.addColorStop(0, '#3d9fd8'); wg.addColorStop(1, '#7cc8f0'); g.fillStyle = wg; g.beginPath(); g.ellipse(X(cx), Z(cz), S(rx), S(rz), 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 3; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(X(cx + (i - 1.5) * rx * 0.3), Z(cz + (i % 2 - 0.5) * rz * 0.6), S(rx * 0.12), S(0.4), 0, 0, 3.14); g.stroke(); } };
    water(LAKE.cx, LAKE.cz, LAKE.rx, LAKE.rz); water(POND.x, POND.z, POND.r, POND.r);
    g.fillStyle = '#b07a48'; g.fillRect(X(LAKE.cx - 1.2), Z(LAKE.cz + 4), S(2.4), S(LAKE.rz - 2.5));
    // street with lane marks and sidewalks
    g.fillStyle = '#eeeae2'; g.fillRect(0, Z(ST.z0 - 1.8), w, S(ST.z1 - ST.z0 + 3.6));
    g.fillStyle = '#6d6f78'; g.fillRect(0, Z(ST.z0), w, S(ST.z1 - ST.z0));
    g.fillStyle = '#f7f1c9'; for (let x = BOUNDS.x0; x < BOUNDS.x1; x += 4) g.fillRect(X(x), Z((ST.z0 + ST.z1) / 2) - 2, S(2), 4);
    // Animal Control Ave (x = 123..129, z = -87..-13), North Road (x = 98..129, z = -87..-81) & Drop-Off Bay
    g.fillStyle = '#eeeae2';
    g.fillRect(X(121.2), Z(-88.8), S(9.6), S(74));
    g.fillRect(X(98), Z(-88.8), S(32.8), S(9.6));
    g.fillRect(X(105), Z(-89.2), S(14), S(2.6));
    g.fillStyle = '#6d6f78';
    g.fillRect(X(123), Z(-87), S(6), S(74));
    g.fillRect(X(98), Z(-87), S(31), S(6));
    g.fillStyle = '#f7f1c9';
    for (let z = -82; z <= -18; z += 4) g.fillRect(X(126) - 2, Z(z), 4, S(2));
    for (let x = 104; x <= 122; x += 4) g.fillRect(X(x), Z(-84) - 2, S(2), 4);
    // town plaza + fountain
    rr(TOWN.cx - 20, TOWN.cx + 20, -60, -19, '#f3dcc0', 14);
    g.fillStyle = '#7cc8f0'; g.beginPath(); g.arc(X(TOWN.cx), Z(TOWN.cz), S(2.6), 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 4; g.stroke();
    // home yard + house
    rr(-9.6, 9.6, -5.6, 15.6, '#a8d878', 14); rr(-7, 7, -5, 5, '#f2d2b0', 6);
    g.fillStyle = '#c86b5a'; g.beginPath(); g.moveTo(X(-7.5), Z(0)); g.lineTo(X(0), Z(-5.5)); g.lineTo(X(7.5), Z(0)); g.lineTo(X(0), Z(5.5)); g.closePath(); g.fill();
    // cat town clearing
    g.fillStyle = '#d8f0b0'; g.beginPath(); g.arc(X(CATTOWN.cx), Z(CATTOWN.cz), S(CATTOWN.r), 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 5; g.setLineDash([10, 8]); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#e2c995'; g.beginPath(); g.arc(X(CAMP.x), Z(CAMP.z), S(5), 0, 7); g.fill();
    // buildings: roofs drawn from above with a soft shadow
    for (const b of W.mapBuildings) {
      g.fillStyle = 'rgba(40,60,30,0.28)'; g.fillRect(X(b.x - b.w / 2) + 5, Z(b.z - b.d / 2) + 6, S(b.w), S(b.d));
      g.fillStyle = b.roof; g.fillRect(X(b.x - b.w / 2), Z(b.z - b.d / 2), S(b.w), S(b.d));
      g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(X(b.x - b.w / 2), Z(b.z - b.d / 2), S(b.w), S(b.d) / 2);
      g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2; g.beginPath(); g.moveTo(X(b.x - b.w / 2), Z(b.z)); g.lineTo(X(b.x + b.w / 2), Z(b.z)); g.stroke();
      if (b.enter) { g.fillStyle = '#fff'; g.fillRect(X(b.x - 0.9), Z(b.z + b.d / 2) - 3, S(1.8), 6); }
    }
    // trees: little round crowns with a highlight
    const tree = (x, z, rad, dark) => { g.fillStyle = 'rgba(30,60,20,0.3)'; g.beginPath(); g.arc(X(x) + 3, Z(z) + 4, S(rad), 0, 7); g.fill(); g.fillStyle = dark ? '#3f7a40' : '#5a9e46'; g.beginPath(); g.arc(X(x), Z(z), S(rad), 0, 7); g.fill(); g.fillStyle = dark ? '#5a9a55' : '#7cc05a'; g.beginPath(); g.arc(X(x) - S(rad) * 0.3, Z(z) - S(rad) * 0.3, S(rad) * 0.5, 0, 7); g.fill(); };
    for (const t of (W._mapTrees || [])) tree(t.x, t.z, 1.6 * (t.s || 1), t.pine);
    W._map = { cv, X, Z, S, w, h };
    return W._map;
  };
  // world (x, z) -> 0..1 on the map picture
  W.mapUV = (x, z) => ({ u: (x - BOUNDS.x0) / (BOUNDS.x1 - BOUNDS.x0), v: (z - BOUNDS.z0) / (BOUNDS.z1 - BOUNDS.z0) });
  W.mapAspect = (BOUNDS.x1 - BOUNDS.x0) / (BOUNDS.z1 - BOUNDS.z0);

  // ------------------------------------------------------------------ minimap: a round window on the same picture
  W.drawMinimap = function (cv, npcs, mpDots) {
    const g = cv.getContext('2d'), w = cv.width, h = cv.height, c = ctx.getCat();
    const R = 30, s = w / (R * 2), mp = W._map;
    g.clearRect(0, 0, w, h);
    g.save(); g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#bfe39a'; g.fillRect(0, 0, w, h);
    if (mp) { const sx = mp.X(c.pos.x - R), sz = mp.Z(c.pos.z - R); g.drawImage(mp.cv, sx, sz, R * 2 * MAPS, R * 2 * MAPS, 0, 0, w, h); }
    const X = x => w / 2 + (x - c.pos.x) * s, Z = z => h / 2 + (z - c.pos.z) * s;
    g.font = '16px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const p of W.places) if (p.id !== 'course' && Math.abs(p.x - c.pos.x) < R && Math.abs(p.z - c.pos.z) < R) g.fillText(p.icon, X(p.x), Z(p.z));
    g.fillStyle = '#ffffff'; g.strokeStyle = '#ff7aa8'; g.lineWidth = 1.5;
    for (const n of npcs) if (n.model) { g.beginPath(); g.arc(X(n.pos.x), Z(n.pos.z), 4, 0, Math.PI * 2); g.fill(); g.stroke(); }
    if (mpDots && mpDots.length) {
      const maxR = w / 2 - 9;
      for (const d of mpDots) {
        let px = X(d.x), pz = Z(d.z);
        const dx = px - w / 2, dz = pz - h / 2, dist = Math.hypot(dx, dz);
        if (dist > maxR) {
          if (!d.clan && !d.caged) continue;
          px = w / 2 + dx / dist * maxR; pz = h / 2 + dz / dist * maxR;
        }
        if (d.caged) {
          const pulse = 6 + Math.sin(performance.now() / 180) * 2.5;
          g.strokeStyle = '#ff3b5c'; g.lineWidth = 2.5; g.beginPath(); g.arc(px, pz, pulse, 0, Math.PI * 2); g.stroke();
          g.fillStyle = '#ff3b5c'; g.beginPath(); g.arc(px, pz, 4.5, 0, Math.PI * 2); g.fill();
        } else if (d.clan) {
          g.fillStyle = d.color || '#ffb800'; g.strokeStyle = '#ffffff'; g.lineWidth = 2;
          g.beginPath(); g.moveTo(px, pz - 6.5); g.lineTo(px + 6.5, pz); g.lineTo(px, pz + 6.5); g.lineTo(px - 6.5, pz); g.closePath(); g.fill(); g.stroke();
        } else {
          g.fillStyle = '#5fc4ff'; g.strokeStyle = '#ffffff'; g.lineWidth = 1.8;
          g.beginPath(); g.arc(px, pz, 4.5, 0, Math.PI * 2); g.fill(); g.stroke();
        }
        if (d.friend && !d.caged) { g.font = '13px serif'; g.fillText('💛', px + 7, pz - 7); g.font = '16px serif'; }
      }
    }
    g.restore();
    g.save(); g.translate(w / 2, h / 2); g.rotate(-c.yaw + Math.PI);
    g.fillStyle = '#ff4fa3'; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, -10); g.lineTo(7, 7); g.lineTo(0, 3); g.lineTo(-7, 7); g.closePath(); g.fill(); g.stroke(); g.restore();
    g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 3, 0, Math.PI * 2); g.stroke();
  };

  // ------------------------------------------------------------------ per-frame extras: doors, see-through walls, props
  const lastPos = new WeakMap();
  function updateExtras(dt, c, hooks) {
    const cam = ctx.camera, actors = [c, ...ctx.getNpcs()].filter(a => a.pos);
    for (const a of actors) { const lp = lastPos.get(a); a._spd = lp ? Math.hypot(a.pos.x - lp.x, a.pos.z - lp.z) / Math.max(dt, 1e-3) : 0; lastPos.set(a, { x: a.pos.x, z: a.pos.z }); }
    for (const b of W.buildings) {
      const near = Math.hypot(c.pos.x - b.door.x, c.pos.z - b.door.z) < 40; if (!near) continue;
      let want = 0; for (const a of actors) if (Math.hypot(a.pos.x - b.door.x, a.pos.z - b.door.z) < 2.6) want = 1;
      if (!want && W.extraDoorActors) for (const a of W.extraDoorActors()) if (Math.hypot(a.x - b.door.x, a.z - b.door.z) < 2.8) { want = 1; break; }
      if (want && b.open < 0.05 && hooks.fx) hooks.fx('door', { x: b.door.x, z: b.door.z, y: 1 });
      if (b.forceOpen) want = 1;
      b.open += (want - b.open) * Math.min(1, dt * 4.5); const e = b.open * b.open * (3 - 2 * b.open); b.pivot.rotation.y = -1.75 * e;
      const inside = c.pos.x > b.x0 - 0.2 && c.pos.x < b.x1 + 0.2 && c.pos.z > b.z0 - 0.2 && c.pos.z < b.z1 + 0.3;
      const tgt = { back: inside && cam && cam.position.z < b.z0 + 0.3, left: inside && cam && cam.position.x < b.x0 + 0.3, right: inside && cam && cam.position.x > b.x1 - 0.3, front: inside && (!cam || cam.position.z > b.z1 - 0.3) };
      b.roofG.visible = !inside;
      for (const s of ['back', 'left', 'right', 'front']) {
        const t = tgt[s] ? 0.12 : 1; if (Math.abs(b.fade[s] - t) < 0.01 && b.fade[s] === t) continue;
        b.fade[s] += (t - b.fade[s]) * Math.min(1, dt * 8); if (Math.abs(b.fade[s] - t) < 0.01) b.fade[s] = t;
        for (const m of b.SM[s]) { const tr = b.fade[s] < 1; if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; } m.opacity = b.fade[s]; m.depthWrite = b.fade[s] > 0.9; }
        if (!b.extras) { b.extras = {}; for (const k of ['back', 'left', 'right', 'front']) { b.extras[k] = []; b.sides[k].traverse(n => { if ((n.isMesh || n.isInstancedMesh) && !b.SM[k].includes(n.material)) b.extras[k].push(n); }); } }
        for (const n of b.extras[s]) n.visible = b.fade[s] > 0.5;
      }
    }
    // props only move near the player
    W._propActors = actors;
    updateProps(dt, actors.filter(a => Math.hypot(a.pos.x - c.pos.x, a.pos.z - c.pos.z) < 30).map(a => ({ pos: a.pos, speed: a._spd })), c);
  }


  // course stars: worth 3 coins, placed on the tricky bits
  const starGeo = (() => { const s = new THREE.Shape(); for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 0.13 : 0.3; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } const g = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false }); g.translate(0, 0, -0.04); return g; })();
  const starMat = new THREE.MeshStandardMaterial({ color: '#fff07a', emissive: '#ffd23f', emissiveIntensity: 0.6, metalness: 0.3, roughness: 0.3 });
  function star(parent, x, z, y) { const m = new THREE.Mesh(starGeo, starMat); m.position.set(x, y, z); parent.add(m); W.coins.push({ x, z, y, obj: m, group: 'course', got: false, value: 3, star: true }); }


  function buildPark() {
    const gp = grp('park', PARK.cx, PARK.cz, 30);
    const path = mat('#e6d3ad');
    plane(gp, -2, -23, 3, 6, path, -0.014);
    plane(gp, 0, -27, 26, 2.4, path, -0.014);
    plane(gp, -9, -31, 2.4, 9, path, -0.014);
    // low hedges around the park (gaps for the paths)
    for (const [x0, x1, z] of [[-18, -4, -19.6], [0.5, 18, -19.6], [-18, -1.5, -54], [1.5, 18, -54]]) { box(gp, (x0 + x1) / 2, 0, z, x1 - x0, 0.7, 0.8, '#5f9a4c'); addSolid(x0, x1, z - 0.4, z + 0.4, 0.7); }
    for (const x of [-18, 18]) { box(gp, x, 0, -37, 0.8, 0.7, 34, '#5f9a4c'); addSolid(x - 0.4, x + 0.4, -54, -20, 0.7); }
    // benches
    for (const [x, z, ry] of [[-14, -27, 0], [14, -27, 0], [-14, -46, Math.PI]]) benchP(gp, x, z, ry);
    // pond
    buildPond(gp);
    // trees around the edge
    const t = []; for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; const x = (i % 2 ? -16 : 16) + (rnd() - 0.5) * 2, z = -22 - i * 2.2; t.push({ x: x, z, s: 0.9 + rnd() * 0.4, ry: rnd() * 6 }); }
    W._parkTrees = t;
    plantTrees('park', 'tree', t);
    // flowers
    const fl = []; for (let i = 0; i < 30; i++) fl.push({ x: -16 + rnd() * 32, z: -21 - rnd() * 4, s: 1 + rnd() * 0.6, ry: rnd() * 6 });
    // tidy-up: nudge any flower that landed on the stone entrance walkway (x -3.5..-0.5) onto the grass beside it
    for (const f of fl) { if (f.x > -3.9 && f.x < -0.1 && f.z > -26.0) f.x = f.x < -2 ? -4.5 : 0.5; }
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
    // pebble / stone bed under the translucent water (visible through the ripples)
    const bed = new THREE.Mesh(scaleUV(new THREE.CircleGeometry(POND.r + 0.05, 40), 3, 3), pbr('w_dirt', { color: '#c8bfa4' }));
    bed.rotation.x = -Math.PI / 2; bed.position.set(POND.x, 0.004, POND.z); bed.receiveShadow = true; parent.add(bed);
    const pebGeo = new THREE.SphereGeometry(1, 8, 6), pebCols = ['#9a948a', '#b7ab97', '#7f8488', '#c9bda5', '#8d7f6c', '#a9a294'];
    const pebbles = new THREE.InstancedMesh(pebGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 }), 70);
    { const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), cc = new THREE.Color();
      for (let i = 0; i < 70; i++) { const a = rnd() * 6.28, rr = Math.sqrt(rnd()) * (POND.r - 0.15), sxy = 0.09 + rnd() * 0.13;
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28);
        mm.compose(new THREE.Vector3(POND.x + Math.cos(a) * rr, 0.01, POND.z + Math.sin(a) * rr), q, new THREE.Vector3(sxy * (0.8 + rnd() * 0.5), sxy * 0.45, sxy));
        pebbles.setMatrixAt(i, mm); pebbles.setColorAt(i, cc.set(pebCols[i % pebCols.length])); }
      pebbles.instanceMatrix.needsUpdate = true; if (pebbles.instanceColor) pebbles.instanceColor.needsUpdate = true; }
    pebbles.receiveShadow = true; parent.add(pebbles);
    const w = new THREE.Mesh(new THREE.CircleGeometry(POND.r + 0.08, 56), waterMaterial(POND.x, POND.z, POND.r + 0.08, { foamW: 0.07, caustic: 0.6, alpha: 0.68, shallow: '#5fdcd4', deep: '#1668b8' }));
    w.rotation.x = -Math.PI / 2; w.position.set(POND.x, 0.3, POND.z); w.renderOrder = 2; parent.add(w); W.pondWater = w;
    // natural stone rim (real stone texture) raised so it holds the deeper water
    const rim = new THREE.Mesh(scaleUV(new THREE.TorusGeometry(POND.r + 0.15, 0.3, 10, 48), 8, 1), pbr('stone', { color: '#d8d2c6', rough: 0.85 })); rim.rotation.x = -Math.PI / 2; rim.position.set(POND.x, 0.1, POND.z); rim.castShadow = true; rim.receiveShadow = true; parent.add(rim);
    const rimStones = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), pbr('stone', { color: '#cfc8ba', rough: 0.9 }), 26);
    { const mm = new THREE.Matrix4(), q = new THREE.Quaternion();
      for (let i = 0; i < 26; i++) { const a = i / 26 * 6.28 + rnd() * 0.1, sxy = 0.2 + rnd() * 0.1;
        q.setFromEuler(new THREE.Euler(rnd(), rnd() * 6.28, rnd()));
        mm.compose(new THREE.Vector3(POND.x + Math.cos(a) * (POND.r + 0.16), 0.2 + rnd() * 0.04, POND.z + Math.sin(a) * (POND.r + 0.16)), q, new THREE.Vector3(sxy * 1.3, sxy * 0.75, sxy));
        rimStones.setMatrixAt(i, mm); } }
    rimStones.castShadow = true; rimStones.receiveShadow = true; parent.add(rimStones);
    circles.push({ x: POND.x, z: POND.z, r: POND.r - 0.1, h: 9, water: true });   // pond water: walkable (splash/swim)
    for (let i = 0; i < 6; i++) {
      const lily = new THREE.Mesh(new THREE.CircleGeometry(0.4 + rnd() * 0.2, 16, 0.3, Math.PI * 1.8), mat('#5fae55'));
      lily.rotation.x = -Math.PI / 2; const a = rnd() * 6.28, rr = rnd() * (POND.r - 1); lily.position.set(POND.x + Math.cos(a) * rr, 0.315, POND.z + Math.sin(a) * rr); parent.add(lily);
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
    // easy mode: wider stepping posts, closer together, smaller height steps
    [[3, -26.0, 0.3], [3.6, -27.0, 0.48], [3, -28.0, 0.66], [2.4, -29.0, 0.5]].forEach(([x, z, h], i) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.66, h, 18), mat(['#ffcf5a', '#7ad3ff', '#ff9ac8', '#9be37a'][i])); m.position.set(x, h / 2, z); m.castShadow = true; m.receiveShadow = true; gc.add(m);
      top(x, z, 0.6, 0.6, h, 'post');
    });
    // balance beam
    box(gc, 3, 0, -32.6, 0.8, 0.5, 4.6, '#b9783e'); top(3, -32.6, 0.4, 2.3, 0.5, 'beam');   // easy mode: wide balance beam
    for (const z of [-30.4, -34.8]) box(gc, 3, 0, z, 1.0, 0.5, 0.3, '#8a5a2b');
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
    const p1 = box(gc, 8.6, 0, -40.4, 2.2, 1.5, 2.2, '#7ad3ff'); top(8.6, -40.4, 1.1, 1.1, 1.5, 'course');   // easy mode: bigger landing
    // moving platform between the high platform and the tower base step
    const mp = box(gc, 6.2, 1.2, -42.4, 2.0, 0.25, 2.0, '#ffcf5a');   // easy mode: bigger moving platform
    const mc = top(6.2, -42.4, 1.0, 1.0, 1.45, 'mover');
    W.movers.push({ obj: mp, col: mc, x: 6.2, z: -42.4, ax: 0, az: 1, amp: 1.2, sp: 0.45, t: 0, dx: 0, dz: 0, hx: 0.7, hz: 0.7, y: 1.2 });
    pad(gc, 6.2, -45.5, null, 8.0);
    // coins along the way
    for (const [x, z, y] of [[3, -26.0, 0.85], [3.6, -27.0, 1.03], [3, -28.0, 1.2], [3, -32, 1.0], [3, -34, 1.0], [3, -37, 0.95], [5.5, -38.2, 0.95], [8.6, -40.4, 2.0], [6.2, -42.4, 1.9]]) coin(gc, x, z, y, 'course');
    for (const [x, z, y] of [[3, -33, 1.35], [7, -38.5, 2.6], [6.2, -45.5, 3.4]]) star(gc, x, z, y);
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
      // giant treehouse: big cozy ground-level interior built in js/treehouse.js (replaces the old small raised tree house)
      try { buildGiantTreehouse({ scene, W, getCat: ctx.getCat, soundOn: ctx.soundOn, camera: ctx.camera }); } catch (e) { console.warn('treehouse build failed', e); }
      if (TH.root && TH.root.parent !== g) g.add(TH.root);   // cull with the rest of Cat Town when far away
      W.treehouseBuilt = true; onProgress && onProgress(0.5);
      const ma = await placeBig(MANSION, g); onProgress && onProgress(0.9);
      placePendingYarns();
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
    // the tower jump pad now throws you up onto the tower's first deck
    const tp = W.pads.find(p => !p.to);
    if (tp) {
      let best = null;
      for (let u = 0.1; u <= 0.9; u += 0.1) for (let v = 0.1; v <= 0.9; v += 0.1) {
        const x = B.min.x + u * W2, z = B.min.z + v * D2;
        for (const h of floorsAt(st.V, x, z)) if (h > 1.2 && h < 3.3 && W.headroom(x, z, h) > 0.8) { const d = Math.hypot(x - tp.x, z - tp.z) + Math.abs(h - 2.6) * 0.5; if (!best || d < best.d) best = { x, z, h, d }; }
      }
      if (best) { tp.to = { x: best.x, z: best.z, h: best.h }; W.towerPadTo = tp.to; }
    }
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
    for (const n of ctx.getNpcs()) {
      if (!n.model || n.acHeld) continue;
      let placed = false;
      const baseA = Math.PI * (0.55 + 0.9 * i++);
      for (let k = 0; k < 10 && !placed; k++) {
        const a = baseA + k * 0.6, r = 1.9 + (k % 2) * 0.5;
        const nx = x + Math.sin(a) * r, nz = z + Math.cos(a) * r, ny = W.groundAt(nx, nz, 0.1);
        if (!W.blockAt(nx, nz, ny, 0.35)) { n.pos.set(nx, ny, nz); placed = true; }
      }
      if (!placed) { const nx = x + Math.sin(baseA) * 1.8, nz = z + Math.cos(baseA) * 1.8; n.pos.set(nx, W.groundAt(nx, nz, 0.1), nz); }
      if (n.root) n.root.position.copy(n.pos);
      n.hop = null; if (n.task) { n.task = null; n.phase = 'think'; n.t = 0.6; }
    }
    W.visited[p.area] = true;
  };

  // ------------------------------------------------------------------ per-frame
  let tvT = 0, cullT = 0;
  W.update = function (dt, hooks) {
    const c = ctx.getCat(); const t = performance.now() / 1000;
    updateWaterLook(dt);
    updateExtras(dt, c, hooks);
    if (W.treehouseBuilt) { try { updateGiantTreehouse(dt, { getCat: ctx.getCat, soundOn: ctx.soundOn, camera: ctx.camera, sparkle: hooks && hooks.sparkle }); } catch (e) { console.warn('treehouse update', e); } }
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
      f.obj.position.set(x, 0.1 + jy * 1.15, z);   // swim above the pebble bed, under the translucent surface
      f.obj.rotation.y = -f.a; f.obj.rotation.x = f.jump > 0 ? -0.6 + (1 - f.jump / 0.9) * 1.2 : 0;
      if (f.jump <= 0 && Math.random() < dt * 0.04) f.jump = 0.9;
    }
    // coins + yarn + hoops spin and collect
    for (const k of W.coins) if (!k.got) {
      k.obj.rotation.y += dt * 3;
      if (Math.hypot(c.pos.x - k.x, c.pos.z - k.z) < 0.65 && Math.abs(c.pos.y + 0.3 - k.y) < 0.8) { k.got = true; k.obj.visible = false; hooks.coin(k.value || 1, k); if (k.star) hooks.sparkle && hooks.sparkle(k.x, k.y + 0.3, k.z, '⭐'); }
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
      p.cool -= dt; p.obj.material.emissiveIntensity = W.calm ? 0.4 : 0.35 + Math.sin(t * 5) * 0.2;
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
    const pr = nearestProp(a, 1.15); if (pr) { const ic = PROP_ICO[pr.kind] || ['✨', '✨']; return { kind: 'prop', ico: ic[0], fx: ic[1], x: pr.x, z: pr.z, y: pr.y ?? 0.5, prop: pr }; }
    return null;
  };
  W.fishAt = function (x, z) {
    let best = null, bd = 1e9;
    for (const f of W.fish) { const d = Math.hypot(f.obj.position.x - x, f.obj.position.z - z); if (d < bd) { bd = d; best = f; } }
    if (best) best.jump = 0.9;
    return best;
  };

  // ------------------------------------------------------------------ minimap
  return W;
}