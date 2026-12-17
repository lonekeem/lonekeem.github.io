// Cat House (working title) - single-player prototype
// Static files only (GitHub Pages friendly). Three.js r187 vendored in ./vendor.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from '../vendor/jsm/utils/SkeletonUtils.js';

// ---------------------------------------------------------------------------
// Settings / persistence (namespaced so it never collides with other games)
// ---------------------------------------------------------------------------
const SAVE_KEY = 'cathouse_proto_v1';
const defaults = { collar: '#ff4fa3', hat: 'none', fur: 'none', sound: true, voice: true, limit: 0, goals: {} };
let save = { ...defaults };
try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) {}
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }

// ---------------------------------------------------------------------------
// Renderer / scene
// ---------------------------------------------------------------------------
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#bfe3f5');
scene.fog = new THREE.Fog('#bfe3f5', 45, 90);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);

scene.add(new THREE.HemisphereLight('#ffffff', '#d8c8a8', 1.35));
const sun = new THREE.DirectionalLight('#fff4dc', 1.6);
sun.position.set(6, 14, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 50 });
sun.shadow.bias = -0.0008;
scene.add(sun);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // portrait phones: widen view a little
  camera.fov = w < h ? 62 : 50;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------------------
// Asset loading
// ---------------------------------------------------------------------------
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const cache = {};
let loadedCount = 0, totalCount = 0;
function load(url) {
  if (!cache[url]) {
    totalCount++;
    cache[url] = loader.loadAsync(url).then(g => { loadedCount++; setLoad(); return g; });
  }
  return cache[url];
}
function setLoad() { const b = document.querySelector('#loadbar div'); if (b) b.style.width = Math.round(100 * loadedCount / Math.max(1, totalCount)) + '%'; }
const F = n => 'assets/furniture/' + n + '.glb';
const N = n => 'assets/nature/' + n + '.glb';
const D = n => 'assets/food/' + n + '.glb';

// Place a kit model: scale, rotate, then move so its bounding-box center (x,z) is at (x,z) and bottom at y.
async function place(url, x, z, o = {}) {
  const g = await load(url);
  const m = g.scene.clone(true);
  const s = o.s ?? 1;
  m.scale.set(s * (o.sx ?? 1), s * (o.sy ?? 1), s * (o.sz ?? 1));
  m.rotation.y = o.ry ?? 0;
  m.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(m);
  const c = box.getCenter(new THREE.Vector3());
  m.position.x += x - c.x;
  m.position.z += z - c.z;
  m.position.y += (o.y ?? 0) - box.min.y;
  m.traverse(n => { if (n.isMesh) { n.castShadow = o.shadow !== false; n.receiveShadow = true; } });
  if (o.tint) m.traverse(n => { if (n.isMesh) { const mats = Array.isArray(n.material) ? n.material : [n.material]; const out = mats.map(mt => { if (!o.tintMat || mt.name === o.tintMat) { const c = mt.clone(); c.color.set(o.tint); return c; } return mt; }); n.material = Array.isArray(n.material) ? out : out[0]; } });
  (o.parent || scene).add(m);
  m.updateMatrixWorld(true);
  m.userData.box = new THREE.Box3().setFromObject(m);
  return m;
}

// ---------------------------------------------------------------------------
// World layout (units ~ meters). House: x -7..7, z -5..5. Yard: z 5..15.
// ---------------------------------------------------------------------------
const S = 2.0;                      // kit scale
const HX = 7, ZB = -5, ZF = 5, YF = 15, YX = 9;
const colliders = [];               // {x0,x1,z0,z1,h, top?}
function addCol(x, z, hx, hz, h = 1, top = false) { colliders.push({ x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, h, top }); }
function addColBox(b, shrink = 0, top = false) { colliders.push({ x0: b.min.x + shrink, x1: b.max.x - shrink, z0: b.min.z + shrink, z1: b.max.z - shrink, h: b.max.y, top }); }

const walls = { back: [], front: [], left: [], right: [] };
const interact = {};                // named points of interest

function canvasTexture(draw, w = 256, h = 256) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const woodTex = canvasTexture((g, w, h) => {
  g.fillStyle = '#e8c290'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#e2b985' : '#ecc99a'; g.fillRect(0, i * 32, w, 32); }
  g.strokeStyle = '#d2a46e'; g.lineWidth = 2;
  for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(0, i * 32); g.lineTo(w, i * 32); g.stroke(); }
  for (let i = 0; i < 12; i++) { const x = (i * 97) % w, y = Math.floor(i / 2) * 64 + (i % 2) * 0; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); }
});
woodTex.repeat.set(5, 4);
const grassTex = canvasTexture((g, w, h) => {
  g.fillStyle = '#8fd36b'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 160; i++) { g.fillStyle = i % 2 ? '#84c960' : '#9adc78'; const x = (i * 53) % w, y = (i * 89) % h; g.fillRect(x, y, 6, 10); }
});
grassTex.repeat.set(10, 10);

async function buildWorld() {
  // ground
  const yard = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), new THREE.MeshLambertMaterial({ map: grassTex }));
  yard.rotation.x = -Math.PI / 2; yard.position.set(0, -0.02, 5); yard.receiveShadow = true; scene.add(yard);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, ZF - ZB), new THREE.MeshLambertMaterial({ map: woodTex }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0.0, 0); floor.receiveShadow = true; scene.add(floor);

  const jobs = [];
  const wallSeg = (list, url, x, z, ry) => jobs.push(place(url, x, z, { s: S, ry, shadow: false }).then(m => list.push(m)));
  // back wall (z = ZB), faces +z
  for (let i = 0; i < 7; i++) { const x = -6 + i * 2; wallSeg(walls.back, i === 2 ? F('wallWindow') : F('wall'), x, ZB, 0); }
  // front wall (z = ZF) with doorway in the middle (x -1..1)
  for (let i = 0; i < 7; i++) { const x = -6 + i * 2; if (i === 3) continue; wallSeg(walls.front, i === 5 ? F('wallWindow') : F('wall'), x, ZF, Math.PI); }
  // side walls
  for (let i = 0; i < 5; i++) { const z = -4 + i * 2; wallSeg(walls.left, i === 2 ? F('wallWindow') : F('wall'), -HX, z, Math.PI / 2); wallSeg(walls.right, F('wall'), HX, z, -Math.PI / 2); }
  await Promise.all(jobs);
  // wall colliders + doorway gap
  addCol(0, ZB - 0.1, HX + 0.3, 0.15, 3);
  addCol(-4, ZF + 0.1, 3.05, 0.15, 3); addCol(4, ZF + 0.1, 3.05, 0.15, 3);
  addCol(-HX - 0.1, 0, 0.15, 5.3, 3); addCol(HX + 0.1, 0, 0.15, 5.3, 3);

  // door (pivot on left side of opening)
  const doorG = await load(F('doorway'));
  let doorMesh = null;
  doorG.scene.traverse(n => { if (n.name === 'door') doorMesh = n; });
  const doorPivot = new THREE.Group();
  const dm = (doorMesh || doorG.scene).clone(true);
  dm.scale.setScalar(1.95);
  dm.position.set(0, 0, 0);
  doorPivot.add(dm);
  doorPivot.position.set(-0.86, 0, ZF - 0.02);
  scene.add(doorPivot);
  interact.door = { pivot: doorPivot, open: 0, target: 0, x: 0, z: ZF };
  interact.doorCol = { x0: -1.0, x1: 1.0, z0: ZF - 0.15, z1: ZF + 0.15, h: 2, top: false, door: true };
  colliders.push(interact.doorCol);

  const P = [];
  // ---- living room (left / middle) ----
  // couch against back wall, left side
  P.push(place(F('loungeSofaLong'), -3.6, ZB + 0.75, { s: 3.2, tint: '#3b4a6b', tintMat: 'carpet' }).then(m => { interact.couch = m; addColBox(m.userData.box, 0.05); }));
  P.push(place(F('rugRounded'), -2.6, -0.6, { s: 2.6, shadow: false }));
  P.push(place(F('tableCoffeeGlass'), -2.8, -0.3, { s: 3.0 }).then(m => { interact.coffee = m; addColBox(m.userData.box, 0.0, true); }));
  P.push(place(F('cabinetTelevision'), 1.4, ZB + 0.5, { s: 2.6 }).then(m => { interact.tvStand = m; addColBox(m.userData.box, 0); }));
  P.push(place(F('televisionModern'), 1.4, ZB + 0.45, { s: 2.6 }).then(m => { m.position.y = interact.tvStand ? interact.tvStand.userData.box.max.y : 0.8; }));
  P.push(place(F('lampRoundFloor'), -6.3, ZB + 0.7, { s: 2.4 }).then(m => addColBox(m.userData.box)));
  P.push(place(F('pottedPlant'), 6.3, ZB + 0.7, { s: 2.6 }).then(m => addColBox(m.userData.box)));
  P.push(place(F('bookcaseOpen'), -6.6, 0.8, { s: 2.6, ry: Math.PI / 2 }).then(m => addColBox(m.userData.box)));
  P.push(place(F('cardboardBoxOpen'), -5.6, 3.6, { s: 2.4, ry: 0.4 }).then(m => { interact.box = m; }));
  P.push(place(F('bear'), -5.6, 3.6, { s: 1.6, ry: 0.3 }).then(m => { m.position.y = 0.12; }));
  // cat tree (simple, pastel) near window
  P.push(buildCatTree(5.6, 2.6));
  // ---- kitchen (right side) ----
  for (let i = 0; i < 3; i++) P.push(place(F(['kitchenCabinet', 'kitchenSink', 'kitchenStove'][i]), HX - 0.55, -3.6 + i * 0.9, { s: 2.0, ry: -Math.PI / 2 }).then(m => { if (i === 0) addCol(HX - 0.55, -2.7, 0.5, 1.45, 1); }));
  P.push(place(F('kitchenFridge'), HX - 0.6, 0.2, { s: 2.0, ry: -Math.PI / 2 }).then(m => addColBox(m.userData.box)));
  P.push(place(F('table'), 4.3, -1.8, { s: 2.6 }).then(m => { interact.kitchenTable = m; addColBox(m.userData.box, 0, true); }));
  P.push(place(F('chairCushion'), 3.2, -0.6, { s: 2.4, ry: Math.PI }).then(m => addColBox(m.userData.box, 0, true)));
  P.push(place(F('chairCushion'), 5.4, -0.6, { s: 2.4, ry: Math.PI }).then(m => addColBox(m.userData.box, 0, true)));
  P.push(place(F('rugRound'), 4.3, -1.4, { s: 2.2, shadow: false }));
  // food and water bowls
  P.push(place(D('bowl'), -0.9, ZB + 0.6, { s: 0.8 }));
  P.push(place(D('bowl'), -0.3, ZB + 0.6, { s: 0.8 }));
  await Promise.all(P);

  // hanging plant (Lavender's favorite) near the back-left window, hung from ceiling height
  const hp = new THREE.Group();
  const pot = await place(F('plantSmall2'), 0, 0, { s: 2.2, parent: hp });
  const potMesh = await place(N('pot_large'), 0, 0, { s: 0.9, parent: hp });
  pot.position.y = 0.12;
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.0), new THREE.MeshLambertMaterial({ color: '#b08a5a' }));
  rope.position.y = 0.75; hp.add(rope);
  hp.position.set(-1.6, 1.55, ZB + 0.9);
  scene.add(hp);
  interact.hangingPlant = hp;

  // ---- yard ----
  const Y = [];
  const fence = (x, z, ry) => Y.push(place(N('fence_planks'), x, z, { s: 2.2, ry }));
  for (let x = -YX + 1; x < YX; x += 2) { fence(x, YF, 0); fence(x, ZF, 0); }
  for (let z = ZF + 1; z < YF; z += 2) { fence(-YX, z, Math.PI / 2); fence(YX, z, Math.PI / 2); }
  // fence gap in the front-of-house fence is the door; block the front fence parts except doorway
  addCol(-5, ZF + 0.1, 4.05, 0.15, 1); addCol(5, ZF + 0.1, 4.05, 0.15, 1);
  addCol(0, YF, YX + 0.3, 0.15, 1); addCol(-YX, (ZF + YF) / 2, 0.15, 5.3, 1); addCol(YX, (ZF + YF) / 2, 0.15, 5.3, 1);
  // the front fence pieces overlap the house front wall; fine visually (fence sits just outside)
  Y.push(place(N('tree_default'), -10.6, 12.5, { s: 3.0 }));
  Y.push(place(N('tree_oak'), 10.6, 12.5, { s: 3.0 }));
  Y.push(place(N('tree_pineRoundA'), 10.6, 7.5, { s: 2.4 }));
  Y.push(place(N('plant_bush'), -8.2, 6.0, { s: 2.6 }));
  Y.push(place(N('plant_bush'), 3.8, 14.2, { s: 2.6 }));
  for (const [x, z, f] of [[-4, 7, 'flower_redA'], [-4.6, 7.6, 'flower_yellowA'], [4.5, 6.6, 'flower_purpleA'], [5.2, 7.2, 'flower_redA'], [-7.5, 10, 'flower_yellowA'], [2, 13.8, 'flower_purpleA']])
    Y.push(place(N(f), x, z, { s: 2.2 }));
  Y.push(place(N('rock_smallA'), -2, 13.5, { s: 2 }));
  for (let i = 0; i < 4; i++) Y.push(place(N('path_stone'), 0, 6.2 + i * 1.4, { s: 1.8, shadow: false }));
  await Promise.all(Y);

  // grass patches Luna can nibble (taller grass clumps with a soft ring)
  interact.grass = [];
  for (const [x, z] of [[-3.5, 10.5], [3.2, 10.8], [0.2, 12.8]]) {
    const g = new THREE.Group();
    for (const [dx, dz, r] of [[0, 0, 0], [0.35, 0.2, 1], [-0.3, 0.25, 2], [0.1, -0.35, 1.5]]) {
      const m = await place(N('grass_large'), dx, dz, { s: 2.4, ry: r, parent: g, shadow: false });
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.9, 32), new THREE.MeshBasicMaterial({ color: '#fff3a0', transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; g.add(ring);
    g.position.set(x, 0, z); scene.add(g);
    interact.grass.push({ g, x, z, ring, eaten: 0 });
  }

  // outside of the house: a simple roof-less look is fine since camera is high; add a little porch mat
  await place(F('rugDoormat').catch ? F('rugRectangle') : F('rugRectangle'), 0, ZF + 1.0, { s: 1.0, shadow: false });
}

async function buildCatTree(x, z) {
  const grp = new THREE.Group();
  const pink = new THREE.MeshLambertMaterial({ color: '#f6a6c8' });
  const post = new THREE.MeshLambertMaterial({ color: '#e8d2a8' });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.75, 0.12, 20), pink); base.position.y = 0.06; grp.add(base);
  const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.6, 12), post); p1.position.y = 0.8; grp.add(p1);
  const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.1, 20), pink); mid.position.y = 0.85; grp.add(mid);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.1, 20), pink); top.position.y = 1.62; grp.add(top);
  grp.traverse(n => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });
  grp.position.set(x, 0, z); scene.add(grp);
  addCol(x, z, 0.7, 0.7, 1.7);
  interact.catTree = grp;
}

// ---------------------------------------------------------------------------
// Luna
// ---------------------------------------------------------------------------
const CAT_SCALE = 1.35;
const cat = {
  root: new THREE.Group(), model: null, mixer: null, actions: {}, current: null,
  pos: new THREE.Vector3(-1.5, 0, 1.5), yaw: 0, vy: 0, grounded: true, state: 'idle', stateT: 0,
  speed: 0, zoomT: 0, radius: 0.32,
};
scene.add(cat.root);
const collarGroup = new THREE.Group();
const accessories = { collar: null, crown: null, hat: null };

async function loadLuna() {
  const g = await load('models/luna.glb');
  const m = SkeletonUtils.clone(g.scene);
  m.scale.setScalar(CAT_SCALE);
  m.traverse(n => {
    if (n.isMesh || n.isSkinnedMesh) {
      n.castShadow = true; n.frustumCulled = false;
      n.material = n.material.clone();
      n.material.side = THREE.FrontSide;
      cat.material = n.material;
    }
  });
  cat.model = m;
  cat.root.add(m);
  cat.mixer = new THREE.AnimationMixer(m);
  for (const clip of g.animations) {
    const key = { cat_idle: 'idle', cat_walk: 'walk', cat_run: 'run', leopard_jump_loop: 'jump' }[clip.name] || clip.name;
    cat.actions[key] = cat.mixer.clipAction(clip);
  }
  cat.bones = {};
  m.traverse(n => { if (n.isBone) cat.bones[n.name] = n; });
  playAnim('idle');
  buildAccessories();
  applyLook();
}
function playAnim(name, fade = 0.18) {
  const next = cat.actions[name];
  if (!next || cat.current === next) return;
  next.reset().play();
  if (cat.current) next.crossFadeFrom(cat.current, fade, false);
  cat.current = next;
}

function buildAccessories() {
  // collar: a band around the neck
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.017, 10, 28), new THREE.MeshLambertMaterial({ color: save.collar }));
  band.rotation.x = Math.PI / 2 - 0.25;
  const crown = new THREE.Group();
  const gold = new THREE.MeshLambertMaterial({ color: '#ffd34d' });
  const cb = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.025, 0.012), gold); crown.add(cb);
  for (let i = -1; i <= 1; i++) { const p = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.035, 6), gold); p.position.set(i * 0.026, 0.028, 0); crown.add(p); }
  crown.position.set(0, -0.03, 0.085);
  band.add(crown);
  accessories.collar = band; accessories.crown = crown;
  collarGroup.add(band);
  cat.root.add(collarGroup);

  // hats
  const hats = new THREE.Group();
  const bow = new THREE.Group();
  const bm = new THREE.MeshLambertMaterial({ color: '#ff6fae' });
  for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), bm); l.scale.set(1.2, 0.8, 0.5); l.position.x = s * 0.045; bow.add(l); }
  bow.add(new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), bm));
  bow.name = 'bow'; hats.add(bow);
  const party = new THREE.Group();
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.2, 16), new THREE.MeshLambertMaterial({ color: '#7cc8f0' }));
  cone.position.y = 0.1; party.add(cone);
  const puff = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), new THREE.MeshLambertMaterial({ color: '#fff3a0' })); puff.position.y = 0.21; party.add(puff);
  party.name = 'party'; hats.add(party);
  const flower = new THREE.Group();
  for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), new THREE.MeshLambertMaterial({ color: '#fff7fb' })); const a = i / 6 * Math.PI * 2; p.position.set(Math.cos(a) * 0.04, 0, Math.sin(a) * 0.04); p.scale.y = 0.5; flower.add(p); }
  const fc = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), new THREE.MeshLambertMaterial({ color: '#ffd34d' })); flower.add(fc);
  flower.name = 'flower'; hats.add(flower);
  accessories.hat = hats;
  hats.scale.setScalar(1.7);
  cat.root.add(hats);
}
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _off = new THREE.Vector3();
const HAT_OFFSET = new THREE.Vector3(0, 0.2, 0.0);
function updateAccessories() {
  if (!cat.bones.head_01) return;
  const h1 = cat.bones.head_01, h2 = cat.bones.head_02;
  h1.getWorldPosition(_v); h1.getWorldQuaternion(_q);
  cat.root.worldToLocal(collarGroup.position.copy(_v)); cat.root.getWorldQuaternion(_q2).invert().multiply(_q); collarGroup.quaternion.copy(_q2);
  // neck band sits just behind the head, slightly down
  collarGroup.translateZ(-0.03); collarGroup.translateY(-0.035);
  h2.getWorldPosition(_v); h2.getWorldQuaternion(_q);
  cat.root.worldToLocal(accessories.hat.position.copy(_v)); cat.root.getWorldQuaternion(_q2).invert().multiply(_q); accessories.hat.quaternion.copy(_q2);
  // place relative to the head bone, in cat space (robust to bone axes)
  accessories.hat.position.add(_off.copy(HAT_OFFSET).applyQuaternion(cat.root.quaternion));
  accessories.hat.quaternion.copy(cat.root.quaternion);
}
function applyLook() {
  if (accessories.collar) accessories.collar.material.color.set(save.collar);
  if (accessories.hat) accessories.hat.children.forEach(c => { c.visible = c.name === save.hat; });
  if (cat.material) {
    const tints = { none: '#ffffff', peach: '#ffd2b8', mint: '#c8f5dc', sky: '#c6e2ff', lilac: '#e4d0ff' };
    cat.material.color.set(tints[save.fur] || '#ffffff');
  }
}

// ---------------------------------------------------------------------------
// Toys, treats, cups
// ---------------------------------------------------------------------------
const treats = [];
const cups = [];
const mouse = { obj: null, x: 2, z: 2, tx: 2, tz: 2, caught: 0, respawn: 0 };
const markers = []; // zoomies paw markers
let hearts = [];

async function buildToys() {
  const spots = [[-4.5, 1.8], [-0.5, -2.8], [2.8, 2.8], [5.8, -3.6], [4.6, 1.2], [-3.0, 9.5], [2.5, 8.0], [0, 13.5]];
  for (const [x, z] of spots) {
    const m = await place(D('fish'), x, z, { s: 0.7, y: 0.12 });
    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.32, 24), new THREE.MeshBasicMaterial({ color: '#fff3a0', transparent: true, opacity: 0.55 }));
    glow.rotation.x = -Math.PI / 2; glow.position.set(x, 0.015, z); scene.add(glow);
    treats.push({ m, glow, x, z, taken: false, base: m.position.y });
  }
  // cups: coffee table (2) and kitchen table (2)
  const cupSpots = [];
  if (interact.coffee) { const b = interact.coffee.userData.box; cupSpots.push([b, -0.25, 0.1, 'cup'], [b, 0.3, -0.15, 'mug']); }
  if (interact.kitchenTable) { const b = interact.kitchenTable.userData.box; cupSpots.push([b, -0.4, 0.2, 'mug'], [b, 0.35, -0.2, 'cup']); }
  for (const [b, dx, dz, kind] of cupSpots) {
    const cx = (b.min.x + b.max.x) / 2 + dx, cz = (b.min.z + b.max.z) / 2 + dz;
    const m = await place(D(kind), cx, cz, { s: 0.9, y: b.max.y });
    cups.push({ m, x: cx, z: cz, y: b.max.y, table: b, state: 'up', vx: 0, vy: 0, vz: 0, rv: 0, timer: 0 });
  }
  // toy mouse
  const mg = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), new THREE.MeshLambertMaterial({ color: '#b9b9c6' }));
  body.scale.set(1, 0.8, 1.5); body.position.y = 0.1; mg.add(body);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshLambertMaterial({ color: '#f4b6c8' })); e.position.set(s * 0.06, 0.19, 0.1); mg.add(e); }
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3), new THREE.MeshLambertMaterial({ color: '#e8a0b4' }));
  tail.rotation.x = Math.PI / 2; tail.position.set(0, 0.05, -0.3); mg.add(tail);
  mg.traverse(n => { if (n.isMesh) n.castShadow = true; });
  scene.add(mg); mouse.obj = mg;
  // zoomies markers: loop around the living room
  const loop = [[-5.5, -3.2], [-0.8, -3.6], [2.6, -0.2], [2.2, 3.6], [-2.5, 3.8], [-5.8, 1.2]];
  for (let i = 0; i < loop.length; i++) {
    const [x, z] = loop[i];
    const grp = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.85 });
    const pad = new THREE.Mesh(new THREE.CircleGeometry(0.16, 16), mat); pad.rotation.x = -Math.PI / 2; grp.add(pad);
    for (let k = 0; k < 3; k++) { const t = new THREE.Mesh(new THREE.CircleGeometry(0.06, 10), mat); t.rotation.x = -Math.PI / 2; const a = -0.6 + k * 0.6; t.position.set(Math.sin(a) * 0.24, 0, Math.cos(a) * 0.24); grp.add(t); }
    grp.position.set(x, 0.02, z); grp.visible = false; scene.add(grp);
    markers.push({ grp, x, z, hit: false });
  }
}

function spawnHeart(x, y, z, emoji = '💖') {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d'); g.font = '52px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(emoji, 32, 36);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthTest: false }));
  sp.position.set(x, y, z); sp.scale.setScalar(0.45); scene.add(sp);
  hearts.push({ sp, t: 0 });
}

// ---------------------------------------------------------------------------
// Goals
// ---------------------------------------------------------------------------
const GOALS = [
  { id: 'treats', ico: '🐟', need: 5 },
  { id: 'cups', ico: '🥤', need: 3 },
  { id: 'mouse', ico: '🐭', need: 3 },
  { id: 'couch', ico: '🛋️', need: 1 },
  { id: 'grass', ico: '🌿', need: 1 },
  { id: 'door', ico: '🚪', need: 1 },
  { id: 'zoomies', ico: '💨', need: 6 },
];
const progress = {};
function goalDone(g) { return !!save.goals[g.id]; }
function addProgress(id, n = 1) {
  const g = GOALS.find(x => x.id === id); if (!g || goalDone(g)) return;
  progress[id] = (progress[id] || 0) + n;
  if (progress[id] >= g.need) { save.goals[id] = true; persist(); reward(g); }
  renderGoals();
}
function stars() { return GOALS.filter(goalDone).length; }
function renderGoals() {
  document.getElementById('starCount').textContent = '⭐ ' + stars();
  const el = document.getElementById('goals'); el.innerHTML = '';
  let nextSet = false;
  for (const g of GOALS) {
    const d = document.createElement('div'); d.className = 'goal' + (goalDone(g) ? ' done' : '');
    if (!goalDone(g) && !nextSet) { d.classList.add('next'); nextSet = true; }
    d.textContent = g.ico; d.title = g.id + ' ' + (progress[g.id] || 0) + '/' + g.need;
    el.appendChild(d);
  }
}
let rewardTimer = 0;
function reward(g) {
  const r = document.getElementById('reward');
  document.getElementById('rewardIco').textContent = g.ico;
  r.classList.remove('hidden');
  sfx.fanfare();
  rewardTimer = 2.2;
  const all = stars() === GOALS.length;
  say(all ? "Wow! You got all the stars! You're the best cat ever!" : LINES.reward[Math.floor(Math.random() * LINES.reward.length)]);
  for (let i = 0; i < 6; i++) setTimeout(() => spawnHeart(cat.pos.x + (Math.random() - .5), 1 + Math.random(), cat.pos.z + (Math.random() - .5), '⭐'), i * 120);
}

// ---------------------------------------------------------------------------
// Voice + sound
// ---------------------------------------------------------------------------
const LINES = {
  hello: ["Hi! I'm Luna! Let's play!"],
  meow: ["Meow! Feed me!", "Meow! Pet me, please!", "Meeoow!"],
  doorAsk: ["Meow! Open that door! I have places to be!"],
  doorOpen: ["Yay! The door is open! Let's go outside!"],
  treat: ["Yummy treat! Thank you!", "Ooh, a treat! My favorite!"],
  cup: ["Oops! Down it goes!", "Hehe! Whoops!"],
  mouse: ["Got you, little mouse!", "Pounce! Caught it!"],
  couch: ["Scratch, scratch! I'm decorating the couch!"],
  grass: ["Mmm, grass! Grass is a lifestyle!"],
  zoomStart: ["Zoomies! Follow the paw prints!"],
  jump: ["Boing!"],
  reward: ["Yay! You earned a star!", "Hooray! A shiny star!", "Great job!"],
  soon: ["Coming soon!"],
  outside: ["The yard! I love it outside!"],
};
let captionT = 0;
function say(text, force = false) {
  const cap = document.getElementById('caption');
  cap.textContent = text; cap.classList.remove('hidden'); captionT = 3.0;
  if (!save.voice || !save.sound || !('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.0; u.pitch = 1.45; u.volume = 0.9;
    speechSynthesis.speak(u);
  } catch (e) {}
}
let AC = null;
function ac() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (AC && AC.state === 'suspended') AC.resume(); return AC; }
function tone(freq, dur, type = 'sine', vol = 0.15, slide = 0, delay = 0) {
  if (!save.sound) return;
  const a = ac(); if (!a) return;
  const t0 = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination); o.start(t0); o.stop(t0 + dur + 0.05);
}
const sfx = {
  meow() { tone(620, 0.38, 'triangle', 0.16, 260); tone(880, 0.3, 'sine', 0.05, 200, 0.05); },
  purr() { tone(180, 0.2, 'sine', 0.08); },
  pop() { tone(700, 0.12, 'sine', 0.18, 500); },
  clink() { tone(1400, 0.15, 'triangle', 0.12, -600); tone(500, 0.2, 'sine', 0.1, -200, 0.08); },
  boing() { tone(300, 0.25, 'sine', 0.14, 400); },
  scratch() { for (let i = 0; i < 4; i++) tone(900 + i * 60, 0.06, 'sawtooth', 0.04, -300, i * 0.08); },
  nibble() { for (let i = 0; i < 3; i++) tone(400, 0.07, 'square', 0.04, 0, i * 0.12); },
  door() { tone(500, 0.3, 'sine', 0.1, 200); },
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, 'triangle', 0.14, 0, i * 0.13)); },
  zoom() { tone(400, 0.3, 'sawtooth', 0.05, 600); },
};
function updateMuteBtn() { document.getElementById('btnMute').textContent = save.sound ? '🔊' : '🔇'; }

// ---------------------------------------------------------------------------
// Input: floating joystick on the left, tap-to-move, optional right-side camera drag
// ---------------------------------------------------------------------------
const input = { x: 0, y: 0, keys: {}, mag: 0 };
const joy = document.getElementById('joy'), knob = document.getElementById('knob');
const touchzone = document.getElementById('touchzone');
const tapmark = document.getElementById('tapmark');
let joyId = null, joyCx = 0, joyCy = 0, joyStartT = 0, joyMoved = 0;
let lastJoyTap = 0;
const camCtl = { id: null, x0: 0, y0: 0, lx: 0, moved: 0, t0: 0 };
const JOY_R = 62, DEAD = 0.14;

function placeJoy(cx, cy) {
  const w = joy.offsetWidth || 150;
  joy.style.left = (cx - w / 2) + 'px';
  joy.style.top = (cy - w / 2) + 'px';
}
function restJoy() {
  const w = joy.offsetWidth || 150;
  placeJoy(Math.max(18, 0) + w / 2 + 14, window.innerHeight - w / 2 - 18);
  joy.classList.remove('active');
  knob.style.transform = '';
}
window.addEventListener('resize', () => { if (joyId === null) restJoy(); });
setTimeout(restJoy, 0);

function joyMove(e) {
  let dx = e.clientX - joyCx, dy = e.clientY - joyCy;
  const len = Math.hypot(dx, dy);
  joyMoved = Math.max(joyMoved, len);
  const cl = Math.min(len, JOY_R);
  if (len > 0) { dx = dx / len * cl; dy = dy / len * cl; }
  knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
  let m = cl / JOY_R;
  if (m < DEAD) { input.x = input.y = 0; input.mag = 0; return; }
  m = (m - DEAD) / (1 - DEAD);            // forgiving dead zone
  input.x = dx / cl * m; input.y = dy / cl * m; input.mag = m;
}
function joyRelease() {
  joyId = null; input.x = input.y = 0; input.mag = 0;
  restJoy();
}

touchzone.addEventListener('pointerdown', e => {
  if (!playing) return;
  ac();
  const leftSide = e.clientX < window.innerWidth * 0.5;
  if (leftSide && joyId === null) {
    joyId = e.pointerId; joyCx = e.clientX; joyCy = e.clientY; joyStartT = performance.now(); joyMoved = 0;
    placeJoy(joyCx, joyCy); joy.classList.add('active');
    try { touchzone.setPointerCapture(e.pointerId); } catch (err) {}
    clearTarget();
  } else if (!leftSide && camCtl.id === null) {
    camCtl.id = e.pointerId; camCtl.x0 = camCtl.lx = e.clientX; camCtl.y0 = e.clientY; camCtl.moved = 0; camCtl.t0 = performance.now();
    try { touchzone.setPointerCapture(e.pointerId); } catch (err) {}
  }
});
touchzone.addEventListener('pointermove', e => {
  if (e.pointerId === joyId) joyMove(e);
  else if (e.pointerId === camCtl.id) {
    const dx = e.clientX - camCtl.lx; camCtl.lx = e.clientX;
    camCtl.moved = Math.max(camCtl.moved, Math.hypot(e.clientX - camCtl.x0, e.clientY - camCtl.y0));
    if (camCtl.moved > 12) camOrbit = THREE.MathUtils.clamp(camOrbit - dx * 0.006, -1.1, 1.1);
  }
});
function zoneUp(e) {
  if (e.pointerId === joyId) {
    const quick = performance.now() - joyStartT < 250 && joyMoved < 12;
    joyRelease();
    if (quick) {
      const now = performance.now();
      if (now - lastJoyTap < 350) { startZoomiesBurst(); lastJoyTap = 0; } else lastJoyTap = now;
    }
  } else if (e.pointerId === camCtl.id) {
    camCtl.id = null;
    const quick = performance.now() - camCtl.t0 < 300 && camCtl.moved < 12;
    if (quick && playing) tapMove(e.clientX, e.clientY);
    // ease camera back behind Luna after a manual look
    camOrbitRelease = performance.now();
  }
}
touchzone.addEventListener('pointerup', zoneUp);
touchzone.addEventListener('pointercancel', e => { if (e.pointerId === joyId) joyRelease(); if (e.pointerId === camCtl.id) camCtl.id = null; });

window.addEventListener('keydown', e => {
  input.keys[e.code] = true;
  if (e.repeat) return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.code === 'Space') doAction('jump');
  else if (e.code === 'KeyM') doAction('meow');
  else if (e.code === 'KeyE') doAction('action');
  else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyZ') startZoomiesBurst();
  if (e.code.startsWith('Arrow') || e.code.startsWith('Key')) clearTarget();
});
window.addEventListener('keyup', e => { input.keys[e.code] = false; });

document.querySelectorAll('.act').forEach(b => {
  b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); b.classList.add('pressed'); doAction(b.dataset.act); });
  const up = () => b.classList.remove('pressed');
  b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up); b.addEventListener('pointercancel', up);
});

// tap-to-move target
const moveTarget = { on: false, x: 0, z: 0 };
function clearTarget() { moveTarget.on = false; }
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const tapRay = new THREE.Raycaster();
function tapMove(cx, cy) {
  const ndc = new THREE.Vector2(cx / window.innerWidth * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
  tapRay.setFromCamera(ndc, camera);
  const hit = new THREE.Vector3();
  if (!tapRay.ray.intersectPlane(groundPlane, hit)) return;
  moveTarget.on = true; moveTarget.x = hit.x; moveTarget.z = hit.z;
  tapmark.style.left = cx + 'px'; tapmark.style.top = cy + 'px';
  tapmark.classList.remove('hidden');
  setTimeout(() => tapmark.classList.add('hidden'), 600);
}
let camOrbit = 0, camOrbitRelease = 0;

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------
let playing = false;
const meowTimes = [];
function dist2(ax, az, bx, bz) { return Math.hypot(ax - bx, az - bz); }
function nearDoor() { return dist2(cat.pos.x, cat.pos.z, 0, ZF) < 2.0; }
function nearCouch() { if (!interact.couch) return false; const b = interact.couch.userData.box; const cx = THREE.MathUtils.clamp(cat.pos.x, b.min.x, b.max.x), cz = THREE.MathUtils.clamp(cat.pos.z, b.min.z, b.max.z); return dist2(cat.pos.x, cat.pos.z, cx, cz) < 1.1; }
function nearGrass() { return interact.grass && interact.grass.find(g => dist2(cat.pos.x, cat.pos.z, g.x, g.z) < 1.3); }

function doAction(a) {
  if (!playing) return;
  ac();
  if (a === 'meow') {
    cat.state = 'meow'; cat.stateT = 0.6;
    sfx.meow();
    spawnHeart(cat.pos.x, 1.2, cat.pos.z, '💬');
    if (nearDoor() && interact.door.target === 0) {
      interact.door.target = 1; sfx.door(); say(LINES.doorOpen[0]); addProgress('door');
    } else if (nearDoor()) say(LINES.doorAsk[0]);
    else say(LINES.meow[Math.floor(Math.random() * LINES.meow.length)]);
  } else if (a === 'jump') {
    if (cat.grounded) {
      cat.vy = 5.0; cat.grounded = false; sfx.boing();
      // generous auto-assist: hop toward nearby furniture you can land on
      const f = nearestPlatform();
      if (f && cat.pos.y < f.h - 0.05) {
        cat.assist = { x: f.x, z: f.z, t: 0.7 };
        if (f.h > 0.8) cat.vy = 5.6;
      }
    }
  } else if (a === 'action') {
    doContext();
  } else if (a === 'zoomies') {
    startZoomiesBurst();
  }
}
function startZoomiesBurst() {
  if (!playing) return;
  cat.zoomT = 3.0; sfx.zoom();
  spawnHeart(cat.pos.x, 1.0, cat.pos.z, '💨');
  if (!zoomActive && !save.goals.zoomies) startZoomies();
}
// nearest jumpable furniture top within reach
function nearestPlatform() {
  let best = null, bd = 1.6;
  for (const c of colliders) {
    if (!c.top || c.h < 0.2 || c.h > 1.3) continue;
    const cx = THREE.MathUtils.clamp(cat.pos.x, c.x0, c.x1), cz = THREE.MathUtils.clamp(cat.pos.z, c.z0, c.z1);
    const d = dist2(cat.pos.x, cat.pos.z, cx, cz);
    if (d < bd) { bd = d; best = { x: (c.x0 + c.x1) / 2, z: (c.z0 + c.z1) / 2, h: c.h, d }; }
  }
  if (best && best.d < 0.01) return null; // already on it
  return best;
}
function scratchMarks() {
  const b = interact.couch.userData.box;
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.025, 0.35), new THREE.MeshBasicMaterial({ color: '#8e9bb8' }));
    m.position.set(THREE.MathUtils.clamp(cat.pos.x, b.min.x + 0.2, b.max.x - 0.2) + (i - 1) * 0.08, 0.42, b.max.z + 0.005);
    scene.add(m);
  }
}
function eatGrass(g) {
  cat.state = 'eat'; cat.stateT = 1.4;
  sfx.nibble(); say(LINES.grass[0]);
  g.eaten++;
  spawnHeart(g.x, 0.6, g.z, '🌿');
  addProgress('grass');
}

// One action button that changes picture to do the nearby thing.
let ctxKind = 'pounce', ctxObj = null, lastHintKind = null, hintT = 0;
function nearestOf(list, maxD, filter = () => true) {
  let best = null, bd = maxD;
  for (const o of list) { if (!filter(o)) continue; const d = dist2(cat.pos.x, cat.pos.z, o.x, o.z); if (d < bd) { bd = d; best = o; } }
  return best;
}
function findContext() {
  const gr = nearGrass();
  if (nearDoor() && interact.door.target === 0) return ['door', null];
  if (nearCouch()) return ['couch', null];
  if (gr) return ['grass', gr];
  const cup = cups.find(c => {
    if (c.state !== 'up') return false;
    const b = c.table; const ex = THREE.MathUtils.clamp(cat.pos.x, b.min.x, b.max.x), ez = THREE.MathUtils.clamp(cat.pos.z, b.min.z, b.max.z);
    return dist2(cat.pos.x, cat.pos.z, ex, ez) < 1.2 || (cat.pos.y > b.max.y - 0.2 && dist2(cat.pos.x, cat.pos.z, c.x, c.z) < 1.2);
  });
  if (cup) return ['cup', cup];
  const tr = nearestOf(treats, 1.4, t => !t.taken);
  if (tr) return ['treat', tr];
  if (mouse.obj && mouse.respawn <= 0 && dist2(cat.pos.x, cat.pos.z, mouse.x, mouse.z) < 1.6) return ['mouse', mouse];
  return ['pounce', null];
}
const CTX_ICON = { door: ['🚪', '😺'], couch: ['🛋️', '🐾'], grass: ['🌿', '😋'], cup: ['🥤', '🐾'], treat: ['🐟', '😋'], mouse: ['🐭', '🐆'], pounce: ['🐾', '✨'] };
const glowRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 32), new THREE.MeshBasicMaterial({ color: '#fff27a', transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
glowRing.rotation.x = -Math.PI / 2; glowRing.visible = false; scene.add(glowRing);
const HINT_LINES = { door: "Meow at the door and it will open!", couch: "Scratch, scratch! Try the couch!", grass: "Yummy grass! Want a nibble?", cup: "Can you knock the cup down?", treat: "Ooh, a treat!", mouse: "Look, a toy mouse!" };
function updateContext(dt = 0.016) {
  const [kind, obj] = findContext();
  ctxKind = kind; ctxObj = obj;
  const [ico, fx] = CTX_ICON[kind];
  const btn = document.getElementById('actBtn');
  if (document.getElementById('actIco').textContent !== ico) {
    document.getElementById('actIco').textContent = ico;
    document.getElementById('actFx').textContent = fx;
  }
  btn.classList.toggle('hint', kind !== 'pounce');
  // glowing hint on the nearby object
  let gx = null, gz = 0, gy = 0.03;
  if (kind === 'door') { gx = 0; gz = ZF - 0.9; }
  else if (kind === 'couch') { gx = THREE.MathUtils.clamp(cat.pos.x, interact.couch.userData.box.min.x, interact.couch.userData.box.max.x); gz = interact.couch.userData.box.max.z + 0.5; }
  else if (kind === 'grass') { gx = obj.x; gz = obj.z; }
  else if (kind === 'cup') { gx = obj.x; gz = obj.z; gy = obj.y + 0.02; }
  else if (kind === 'treat') { gx = obj.x; gz = obj.z; }
  else if (kind === 'mouse') { gx = mouse.x; gz = mouse.z; }
  glowRing.visible = gx !== null;
  if (gx !== null) { glowRing.position.set(gx, gy, gz); const s = 1 + Math.sin(performance.now() / 180) * 0.12; glowRing.scale.setScalar(s); }
  // short voice hint when a new thing comes near (not too often)
  hintT -= dt;
  if (kind !== lastHintKind) {
    if (kind !== 'pounce' && hintT <= 0 && captionT <= 0) { say(HINT_LINES[kind]); hintT = 8; }
    lastHintKind = kind;
  }
}
function doContext() {
  const [kind, obj] = findContext();
  if (kind === 'door') { doAction('meow'); return; }
  if (kind === 'couch') { cat.state = 'scratch'; cat.stateT = 0.9; sfx.scratch(); addProgress('couch'); say(LINES.couch[0]); scratchMarks(); return; }
  if (kind === 'grass') { eatGrass(obj); return; }
  if (kind === 'cup') { knockCup(obj); cat.state = 'scratch'; cat.stateT = 0.5; return; }
  if (kind === 'treat') {
    // grab: hop over to the treat (collected automatically on arrival)
    moveTarget.on = true; moveTarget.x = obj.x; moveTarget.z = obj.z;
    cat.state = 'pounce'; cat.stateT = 0.4; sfx.boing();
    return;
  }
  if (kind === 'mouse') {
    cat.state = 'pounce'; cat.stateT = 0.5; cat.vy = 2.6; cat.grounded = false; sfx.boing();
    cat.assist = { x: mouse.x, z: mouse.z, t: 0.5 };
    return;
  }
  // nothing nearby: playful pounce forward
  if (cat.grounded) { cat.state = 'pounce'; cat.stateT = 0.55; cat.vy = 3.0; cat.grounded = false; sfx.boing(); }
}

// zoomies race
let zoomActive = false, zoomIdx = 0;
function startZoomies() {
  zoomActive = true; zoomIdx = 0;
  markers.forEach((m, i) => { m.hit = false; m.grp.visible = true; m.grp.scale.setScalar(i === 0 ? 1.5 : 1); });
  say(LINES.zoomStart[0]);
}
function updateZoomies(dt) {
  if (!zoomActive) return;
  markers.forEach((m, i) => { if (m.grp.visible) m.grp.rotation.y += dt * (i === zoomIdx ? 3 : 0.5); });
  const m = markers[zoomIdx];
  if (m && dist2(cat.pos.x, cat.pos.z, m.x, m.z) < 0.9) {
    m.hit = true; m.grp.visible = false; sfx.pop(); spawnHeart(m.x, 0.6, m.z, '✨');
    zoomIdx++; addProgress('zoomies');
    if (markers[zoomIdx]) markers[zoomIdx].grp.scale.setScalar(1.5);
    if (zoomIdx >= markers.length) { zoomActive = false; }
  }
}

// ---------------------------------------------------------------------------
// Physics / movement
// ---------------------------------------------------------------------------
function keyAxis() {
  let x = 0, y = 0; const k = input.keys;
  if (k.ArrowLeft || k.KeyA) x -= 1; if (k.ArrowRight || k.KeyD) x += 1;
  if (k.ArrowUp || k.KeyW) y -= 1; if (k.ArrowDown || k.KeyS) y += 1;
  return { x, y };
}
function groundHeight(x, z) {
  // tables are jumpable platforms
  let h = 0;
  for (const c of colliders) if (c.top && x > c.x0 - 0.05 && x < c.x1 + 0.05 && z > c.z0 - 0.05 && z < c.z1 + 0.05) h = Math.max(h, c.h);
  return h;
}
function blocked(x, z, y) {
  const r = cat.radius;
  for (const c of colliders) {
    if (c.door && interact.door.open > 0.6) continue;
    if (c.top && y >= c.h - 0.12) continue;       // standing on / jumping onto it
    if (!c.top && y >= c.h) continue;
    if (x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r) return true;
  }
  // outer bounds of yard
  if (z > ZF && (x < -YX + 0.3 || x > YX - 0.3 || z > YF - 0.3)) return true;
  return false;
}

const camOffset = new THREE.Vector3();
let runHeldT = 0;
let lastPx = 0, lastPz = 0;
let stuckT = 0;
let wasOutside = false;
function updateCat(dt) {
  const k = keyAxis();
  let ix = input.x + k.x, iy = input.y + k.y;
  let mag = Math.min(1, Math.hypot(ix, iy));
  // camera-relative direction (camera looks toward -z, plus optional right-side orbit)
  const camDir = new THREE.Vector3(); camera.getWorldDirection(camDir); camDir.y = 0; camDir.normalize();
  const right = new THREE.Vector3(-camDir.z, 0, camDir.x);
  const move = new THREE.Vector3().addScaledVector(right, ix).addScaledVector(camDir, -iy);
  if (move.lengthSq() > 0) move.normalize();

  // tap-to-move: walk to the tapped spot, stop when close or blocked for a while
  if (moveTarget.on && mag < 0.05) {
    const dx = moveTarget.x - cat.pos.x, dz = moveTarget.z - cat.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.3) moveTarget.on = false;
    else { move.set(dx / d, 0, dz / d); mag = d < 1.2 ? 0.6 : 0.8; }
  }

  let speed = 2.3 * mag;
  if (mag > 0.8) speed = 3.6 * mag;          // push far = auto-run
  // long run = zoomies
  if (speed > 3.0) { runHeldT += dt; if (runHeldT > 1.6 && cat.zoomT <= 0) { startZoomiesBurst(); runHeldT = -4; } }
  else runHeldT = Math.max(0, runHeldT - dt * 2);
  if (runHeldT < 0) runHeldT += dt;
  if (cat.zoomT > 0 && mag > 0.05) speed = 5.4;
  if (cat.state === 'pounce') { move.set(Math.sin(cat.yaw), 0, Math.cos(cat.yaw)); speed = 5.0; }
  if (cat.state === 'scratch' || cat.state === 'eat' || cat.state === 'meow') speed *= 0.2;

  // jump assist: glide toward the furniture top while in the air
  if (cat.assist) {
    cat.assist.t -= dt;
    const dx = cat.assist.x - cat.pos.x, dz = cat.assist.z - cat.pos.z, d = Math.hypot(dx, dz);
    if (cat.assist.t <= 0 || (d < 0.15 && cat.grounded)) cat.assist = null;
    else if (d > 0.05) { move.set(dx / d, 0, dz / d); speed = Math.min(3.2, d / Math.max(dt, 0.016)); }
  }

  const nx = cat.pos.x + move.x * speed * dt, nz = cat.pos.z + move.z * speed * dt;
  if (!blocked(nx, cat.pos.z, cat.pos.y)) cat.pos.x = nx;
  if (!blocked(cat.pos.x, nz, cat.pos.y)) cat.pos.z = nz;
  if (move.lengthSq() > 0 && speed > 0.1) {
    const target = Math.atan2(move.x, move.z);
    let d = target - cat.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    cat.yaw += d * Math.min(1, dt * 12);
  }
  cat.speed = speed;
  if (moveTarget.on) { if (Math.hypot(cat.pos.x - lastPx, cat.pos.z - lastPz) < speed * dt * 0.25) stuckT += dt; else stuckT = 0; if (stuckT > 0.7) { moveTarget.on = false; stuckT = 0; } }
  lastPx = cat.pos.x; lastPz = cat.pos.z;

  // vertical
  const gh = groundHeight(cat.pos.x, cat.pos.z);
  cat.vy -= 12 * dt;
  cat.pos.y += cat.vy * dt;
  if (cat.pos.y <= gh) { cat.pos.y = gh; cat.vy = 0; cat.grounded = true; } else cat.grounded = false;

  cat.zoomT = Math.max(0, cat.zoomT - dt);
  if (cat.stateT > 0) { cat.stateT -= dt; if (cat.stateT <= 0) cat.state = 'idle'; }

  cat.root.position.copy(cat.pos);
  cat.root.rotation.y = cat.yaw;

  // animation choice
  let anim = 'idle';
  if (!cat.grounded || cat.state === 'pounce') anim = 'jump';
  else if (speed > 3.3) anim = 'run';
  else if (speed > 0.15) anim = 'walk';
  playAnim(anim);
  if (cat.actions.walk) cat.actions.walk.timeScale = 1.4;
  if (cat.actions.run) cat.actions.run.timeScale = 1.2;
  // cute squash for meow / scratch
  if (cat.model) {
    const t = performance.now() / 1000;
    cat.model.rotation.x = cat.state === 'scratch' ? Math.sin(t * 18) * 0.06 : cat.state === 'eat' ? 0.25 + Math.sin(t * 10) * 0.05 : 0;
    cat.model.position.y = cat.state === 'meow' ? Math.sin(t * 12) * 0.02 : 0;
  }

  const outside = cat.pos.z > ZF + 0.5;
  if (outside && !wasOutside) say(LINES.outside[0]);
  wasOutside = outside;
}

// camera: high third-person, fixed angle, follows Luna; fades walls in front
const camTarget = new THREE.Vector3();
let camOutside = false;
let camYaw = 0;
const raycaster = new THREE.Raycaster();
function updateCamera(dt, snap = false) {
  const portrait = window.innerWidth < window.innerHeight;
  const inside = cat.pos.z < ZF - 0.2;
  let dist = portrait ? 5.6 : 5.0, height = portrait ? 3.9 : 3.3;
  // calm, fixed-angle camera (no spinning), sitting on the door side of Luna
  if (camCtl.id === null && Math.abs(camOrbit) > 0.001 && performance.now() - camOrbitRelease > 1500) camOrbit *= Math.pow(0.25, dt);
  const ox = Math.sin(camOrbit) * dist, oz = Math.cos(camOrbit) * dist;
  let want = new THREE.Vector3(cat.pos.x + ox, cat.pos.y + height, cat.pos.z + oz);
  camOutside = inside && want.z > ZF - 0.3;
  if (inside) want.x = THREE.MathUtils.clamp(want.x, -HX + 0.6, HX - 0.6);
  else want.z = Math.min(want.z, YF - 0.6);
  camOutside = camera.position.z > ZF - 0.05;
  if (snap) camera.position.copy(want); else camera.position.lerp(want, 1 - Math.pow(0.002, dt));
  camTarget.set(cat.pos.x, cat.pos.y + 0.5, cat.pos.z - 0.8);
  camera.lookAt(camTarget);
  // fade walls between camera and cat
  const dir = new THREE.Vector3().subVectors(cat.root.position.clone().add(new THREE.Vector3(0, 0.5, 0)), camera.position);
  const len = dir.length(); dir.normalize();
  raycaster.set(camera.position, dir); raycaster.far = len;
  const hitWalls = new Set(raycaster.intersectObjects([...walls.back, ...walls.front, ...walls.left, ...walls.right], true).map(h => { let o = h.object; while (o.parent && o.parent !== scene) o = o.parent; return o; }));
  for (const side of Object.values(walls)) for (const w of side) fadeObj(w, hitWalls.has(w) || (camOutside && side === walls.front), dt);
  if (interact.door) fadeObj(interact.door.pivot, camOutside && interact.door.open < 0.5, dt);
}
function fadeObj(w, fade, dt) {
  {
    w.traverse(n => {
      if (!n.isMesh) return;
      if (!n.material.transparent) { n.material = n.material.clone(); n.material.transparent = true; }
      const target = fade ? 0.1 : 1;
      n.material.depthWrite = !fade || n.material.opacity > 0.9;
      n.material.opacity += (target - n.material.opacity) * Math.min(1, dt * 8);
    });
  }
}

// ---------------------------------------------------------------------------
// Toys update
// ---------------------------------------------------------------------------
let treatSpin = 0;
let idleMeowT = 14;
function updateToys(dt) {
  treatSpin += dt;
  idleMeowT -= dt;
  if (idleMeowT <= 0) { idleMeowT = 16 + Math.random() * 10; if (playing && cat.speed < 0.1 && captionT <= 0) { sfx.meow(); spawnHeart(cat.pos.x, 1.2, cat.pos.z, '💬'); say(nearDoor() ? LINES.doorAsk[0] : LINES.meow[Math.floor(Math.random() * 2)]); } }
  for (const t of treats) {
    if (t.taken) continue;
    t.m.rotation.y += dt * 1.5;
    t.m.position.y = t.base + Math.sin(treatSpin * 3 + t.x) * 0.06;
    if (dist2(cat.pos.x, cat.pos.z, t.x, t.z) < 0.6 && cat.pos.y < 0.6) {
      t.taken = true; t.m.visible = false; t.glow.visible = false;
      sfx.pop(); spawnHeart(t.x, 0.8, t.z, '💖');
      say(LINES.treat[Math.floor(Math.random() * LINES.treat.length)]);
      addProgress('treats');
      setTimeout(() => { t.taken = false; t.m.visible = true; t.glow.visible = true; }, 25000);
    }
  }
  // cups
  for (const c of cups) {
    if (c.state === 'up') {
      const d = dist2(cat.pos.x, cat.pos.z, c.x, c.z);
      const b = c.table;
      const onTable = cat.pos.y > b.max.y - 0.15 && cat.pos.x > b.min.x - 0.1 && cat.pos.x < b.max.x + 0.1 && cat.pos.z > b.min.z - 0.1 && cat.pos.z < b.max.z + 0.1;
      const pouncing = cat.state === 'pounce' && d < 1.3;
      if ((onTable && d < 0.45) || pouncing) knockCup(c);
    } else if (c.state === 'falling') {
      c.vy -= 9.8 * dt;
      c.m.position.x += c.vx * dt; c.m.position.y += c.vy * dt; c.m.position.z += c.vz * dt;
      c.m.rotation.x += c.rv * dt;
      if (c.m.position.y <= 0.06) { c.m.position.y = 0.06; c.state = 'down'; c.timer = 0; c.m.rotation.x = Math.PI / 2; sfx.clink(); }
    } else if (c.state === 'down') {
      c.timer += dt;
      if (c.timer > 8) { c.state = 'up'; c.m.position.set(c.x, c.y, c.z); c.m.rotation.set(0, 0, 0); }
    }
  }
  // mouse
  if (mouse.obj) {
    if (mouse.respawn > 0) { mouse.respawn -= dt; mouse.obj.visible = mouse.respawn <= 0; }
    else {
      const d = dist2(cat.pos.x, cat.pos.z, mouse.x, mouse.z);
      if (dist2(mouse.x, mouse.z, mouse.tx, mouse.tz) < 0.2) pickMouseTarget(d < 3);
      const flee = d < 3.2;
      const sp = flee ? 2.3 : 0.9;
      const dx = mouse.tx - mouse.x, dz = mouse.tz - mouse.z, l = Math.hypot(dx, dz) || 1;
      const nx = mouse.x + dx / l * sp * dt, nz = mouse.z + dz / l * sp * dt;
      if (!blockedForMouse(nx, nz)) { mouse.x = nx; mouse.z = nz; } else pickMouseTarget(false);
      mouse.obj.position.set(mouse.x, Math.abs(Math.sin(treatSpin * 12)) * 0.04, mouse.z);
      mouse.obj.rotation.y = Math.atan2(dx, dz);
      if (d < 0.55 && cat.pos.y < 0.5) {
        mouse.caught++; sfx.pop(); spawnHeart(mouse.x, 0.6, mouse.z, '🐭');
        say(LINES.mouse[Math.floor(Math.random() * LINES.mouse.length)]);
        addProgress('mouse');
        mouse.obj.visible = false; mouse.respawn = 2.5;
        pickMouseTarget(false); mouse.x = mouse.tx; mouse.z = mouse.tz;
      }
    }
  }
  // hearts
  for (const h of hearts) { h.t += dt; h.sp.position.y += dt * 0.8; h.sp.material.opacity = Math.max(0, 1 - h.t / 1.4); }
  hearts = hearts.filter(h => { if (h.t > 1.4) { scene.remove(h.sp); return false; } return true; });
}
function knockCup(c) {
  c.state = 'falling';
  // push away from the table center toward the nearest edge
  const b = c.table; const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2;
  let dx = c.x - cx, dz = c.z - cz; const l = Math.hypot(dx, dz) || 1;
  if (l < 0.05) { dx = Math.sin(cat.yaw); dz = Math.cos(cat.yaw); }
  c.vx = dx / l * 1.3; c.vz = dz / l * 1.3; c.vy = 1.2; c.rv = 6;
  sfx.pop(); spawnHeart(c.x, c.y + 0.4, c.z, '✨');
  say(LINES.cup[Math.floor(Math.random() * LINES.cup.length)]);
  addProgress('cups');
}
function blockedForMouse(x, z) {
  if (x < -HX + 0.4 || x > HX - 0.4 || z < ZB + 0.4 || z > ZF - 0.4) return true;
  for (const c of colliders) if (!c.top && x > c.x0 - 0.15 && x < c.x1 + 0.15 && z > c.z0 - 0.15 && z < c.z1 + 0.15) return true;
  return false;
}
function pickMouseTarget(flee) {
  for (let i = 0; i < 20; i++) {
    let tx, tz;
    if (flee) { const a = Math.atan2(mouse.x - cat.pos.x, mouse.z - cat.pos.z) + (Math.random() - .5) * 1.6; tx = mouse.x + Math.sin(a) * 3; tz = mouse.z + Math.cos(a) * 3; }
    else { tx = (Math.random() * 2 - 1) * (HX - 1); tz = ZB + 1 + Math.random() * (ZF - ZB - 2); }
    if (!blockedForMouse(tx, tz)) { mouse.tx = tx; mouse.tz = tz; return; }
  }
}

function updateDoor(dt) {
  const d = interact.door; if (!d) return;
  d.open += (d.target - d.open) * Math.min(1, dt * 3);
  d.pivot.rotation.y = -d.open * Math.PI * 0.55;
}

// ---------------------------------------------------------------------------
// Parent controls: time limit
// ---------------------------------------------------------------------------
let playedMs = 0, lastTick = performance.now(), onBreak = false;
function tickPlayTime() {
  const now = performance.now(); const dt = now - lastTick; lastTick = now;
  if (playing && !onBreak && !document.hidden) playedMs += dt;
  if (save.limit > 0 && playedMs > save.limit * 60000 && !onBreak) {
    onBreak = true; playing = false;
    document.getElementById('breakScreen').classList.remove('hidden');
    say('Time for a little break! See you soon!');
  }
}
setInterval(tickPlayTime, 1000);

// parent gate: simple math question for grown-ups
let gateNext = null;
function openGate(next) {
  gateNext = next;
  const a = 3 + Math.floor(Math.random() * 6), b = 2 + Math.floor(Math.random() * 6);
  document.getElementById('gateQ').textContent = a + ' × ' + b + ' = ?';
  const ans = a * b;
  const opts = new Set([ans]); while (opts.size < 3) opts.add(ans + Math.floor(Math.random() * 9) - 4 || ans + 5);
  const arr = [...opts].filter(x => x > 0).sort(() => Math.random() - .5);
  const box = document.getElementById('gateOpts'); box.innerHTML = '';
  for (const o of arr) { const btn = document.createElement('button'); btn.className = 'big'; btn.textContent = o; btn.onclick = () => { document.getElementById('gate').classList.add('hidden'); if (o === ans && gateNext) gateNext(); }; box.appendChild(btn); }
  document.getElementById('gate').classList.remove('hidden');
}
document.getElementById('gateCancel').onclick = () => document.getElementById('gate').classList.add('hidden');
function openParents() {
  const lim = document.getElementById('limitOpts'); lim.innerHTML = '';
  for (const m of [0, 10, 15, 20, 30]) { const b = document.createElement('button'); b.className = 'big' + (save.limit === m ? ' on' : ''); b.textContent = m === 0 ? '∞' : m + 'm'; b.onclick = () => { save.limit = m; playedMs = 0; persist(); openParents(); }; lim.appendChild(b); }
  document.getElementById('playedInfo').textContent = 'Played this session: ' + Math.floor(playedMs / 60000) + ' min';
  document.getElementById('pSound').textContent = save.sound ? '🔊 On' : '🔇 Off';
  document.getElementById('pVoice').style.opacity = save.voice ? 1 : 0.45;
  document.getElementById('parents').classList.remove('hidden');
}
document.getElementById('pSound').onclick = () => { save.sound = !save.sound; persist(); updateMuteBtn(); openParents(); };
document.getElementById('pVoice').onclick = () => { save.voice = !save.voice; persist(); openParents(); };
document.getElementById('pReset').onclick = () => { save.goals = {}; for (const k in progress) delete progress[k]; persist(); renderGoals(); };
document.getElementById('pDone').onclick = () => {
  document.getElementById('parents').classList.add('hidden');
  if (onBreak) { onBreak = false; playedMs = 0; document.getElementById('breakScreen').classList.add('hidden'); playing = true; }
  else if (started) playing = true;
};
document.getElementById('pCredits').onclick = () => document.getElementById('credits').classList.remove('hidden');
document.getElementById('btnParent').onclick = () => { playing = false; openGate(openParents); };
document.getElementById('btnBreakParent').onclick = () => openGate(openParents);
document.getElementById('btnMute').onclick = () => { save.sound = !save.sound; persist(); updateMuteBtn(); if (!save.sound && 'speechSynthesis' in window) speechSynthesis.cancel(); };
document.getElementById('btnCredits').onclick = () => document.getElementById('credits').classList.remove('hidden');
document.getElementById('creditsDone').onclick = () => document.getElementById('credits').classList.add('hidden');

// ---------------------------------------------------------------------------
// Closet
// ---------------------------------------------------------------------------
const COLLAR_COLORS = ['#ff4fa3', '#9b59d0', '#3a3a3a', '#4fa3ff', '#ffd34d', '#5fd38d'];
const HATS = [['none', '🚫'], ['bow', '🎀'], ['party', '🥳'], ['flower', '🌸']];
const FURS = [['none', '#ffffff'], ['peach', '#ffd2b8'], ['mint', '#c8f5dc'], ['sky', '#c6e2ff'], ['lilac', '#e4d0ff']];
let closetReturn = 'start';
function buildCloset() {
  const c = document.getElementById('optCollar'); c.innerHTML = '<span style="font-size:30px">📿</span>';
  for (const col of COLLAR_COLORS) { const b = document.createElement('button'); b.className = 'opt' + (save.collar === col ? ' sel' : ''); b.innerHTML = '<span class="swatch" style="background:' + col + '"></span>'; b.onclick = () => { save.collar = col; persist(); applyLook(); buildCloset(); sfx.pop(); }; c.appendChild(b); }
  const h = document.getElementById('optHat'); h.innerHTML = '';
  for (const [id, ico] of HATS) { const b = document.createElement('button'); b.className = 'opt' + (save.hat === id ? ' sel' : ''); b.textContent = ico; b.onclick = () => { save.hat = id; persist(); applyLook(); buildCloset(); sfx.pop(); }; h.appendChild(b); }
  const f = document.getElementById('optFur'); f.innerHTML = '<span style="font-size:30px">🎨</span>';
  for (const [id, col] of FURS) { const b = document.createElement('button'); b.className = 'opt' + (save.fur === id ? ' sel' : ''); b.innerHTML = '<span class="swatch" style="background:' + col + '"></span>'; b.onclick = () => { save.fur = id; persist(); applyLook(); buildCloset(); sfx.pop(); }; f.appendChild(b); }
}
function openCloset(from) { closetReturn = from; buildCloset(); document.getElementById('closet').classList.remove('hidden'); if (from === 'game') playing = false; }
document.getElementById('btnCloset').onclick = () => openCloset('game');
document.getElementById('btnStartCloset').onclick = () => openCloset('start');
document.getElementById('btnClosetDone').onclick = () => { document.getElementById('closet').classList.add('hidden'); if (closetReturn === 'game') playing = true; };
document.querySelectorAll('.pick.soon').forEach(b => b.onclick = () => say(LINES.soon[0]));

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
let started = false;
document.getElementById('btnPlay').onclick = () => {
  ac();
  document.getElementById('start').classList.add('hidden');
  document.getElementById('hud').classList.remove('hidden');
  started = true; playing = true;
  say(LINES.hello[0]);
};

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------
const clock = new THREE.Clock();
let frames = 0, fpsTime = 0;
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, clock.getDelta());
  if (cat.mixer) cat.mixer.update(dt);
  if (playing) {
    updateCat(dt);
    updateToys(dt);
    updateZoomies(dt);
    updateContext();
  }
  updateDoor(dt);
  updateCamera(dt);
  updateAccessories();
  if (rewardTimer > 0) { rewardTimer -= dt; if (rewardTimer <= 0) document.getElementById('reward').classList.add('hidden'); }
  if (captionT > 0) { captionT -= dt; if (captionT <= 0) document.getElementById('caption').classList.add('hidden'); }
  renderer.render(scene, camera);
  frames++;
}

async function boot() {
  try {
    await Promise.all([buildWorld(), loadLuna()]);
    await buildToys();
    pickMouseTarget(false); mouse.x = mouse.tx; mouse.z = mouse.tz;
    updateCamera(0, true);
    renderGoals(); updateMuteBtn();
    document.getElementById('loading').classList.add('hidden');
    window.__game = { cat, treats, cups, mouse, interact, markers, save, GOALS, progress, scene, camera, renderer, doAction, startZoomies };
    window.__ready = true;
  } catch (e) {
    console.error(e);
    window.__error = String(e && e.stack || e);
    document.querySelector('#loading').insertAdjacentHTML('beforeend', '<p style="color:#933">Oops, something did not load.</p>');
  }
  loop();
}
boot();
