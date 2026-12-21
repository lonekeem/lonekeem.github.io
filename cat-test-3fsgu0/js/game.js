// Purrvale - single-player + multiplayer
// Static files only (GitHub Pages friendly). Three.js r187 vendored in ./vendor.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from '../vendor/jsm/utils/SkeletonUtils.js';
import { createWorld } from './world.js?v=20261220fr';
import { createCatcherNav } from './nav.js?v=20261218nd';
import { createLights } from './lights.js?v=20261218nd';
import { TH, inTreehouse, inTreehouseKeepOut, inSafeCorner } from './treehouse.js?v=20261218nd';
import { initRewards, rwEvent, rwGrassEaten, rwTick, rwExtendCloset } from './rewards.js?v=20261218nd';
import { createMultiplayer, CODE_ICONS, CLAN_BADGES, CLAN_NAMES, CLAN_QUESTS } from './mp.js?v=20261220fr';
import { initActionPack } from './action_pack.js?v=20261218nd';
import { createNpcLife } from './npc_life.js?v=20261218gl';
import { initPolice } from './police.js?v=20261218mp';
import { initPlayableCatcher } from './playable_catcher.js?v=20261218ac';
let npcLife = null;
//-----------------------------------------------------
// Settings / persistence (namespaced so it never collides with other games)
// ---------------------------------------------------------------------------
const SAVE_KEY = 'cathouse_proto_v1';
const defaults = { collar: '#ff4fa3', hat: 'none', fur: 'none', sound: true, voice: true, narrator: true, limit: 0, goals: {} };
let save = { ...defaults };
try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) {}
function persist() { try { if (typeof activeId === 'string') { save.looks = save.looks || {}; save.looks[activeId] = { collar: save.collar, hat: save.hat, fur: save.fur }; save.animal = activeId; } } catch (e) {} try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }

// ---------------------------------------------------------------------------
// Renderer / scene
// ---------------------------------------------------------------------------
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const IS_PHONE = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 500;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, IS_PHONE ? 1.25 : 1.75));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#bfe3f5');
scene.fog = new THREE.Fog('#d4e9f2', 38, 105);
const camera = new THREE.PerspectiveCamera(50, 1, 0.15, 200);

scene.add(new THREE.HemisphereLight('#d6ecff', '#7a9a4a', 1.1));
const sun = new THREE.DirectionalLight('#fff1d6', 2.6);
sun.shadow.radius = IS_PHONE ? 1.5 : 3;
sun.position.set(6, 14, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(IS_PHONE ? 512 : 1024, IS_PHONE ? 512 : 1024);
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
// Quality auto-setting: start high on strong devices, drop if frames are slow
// ---------------------------------------------------------------------------
const quality = { level: 'high', samples: [], locked: false };
{
  const mem = navigator.deviceMemory || 4;
  const cores = navigator.hardwareConcurrency || 4;
  const small = Math.min(screen.width, screen.height) < 420;
  if (mem <= 2 || cores <= 2 || (small && window.devicePixelRatio > 2.5)) quality.level = 'low';
}
function applyQuality() {
  const low = quality.level === 'low';
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, low ? 1.0 : IS_PHONE ? 1.25 : 1.75));
  renderer.shadowMap.enabled = !low;
  sun.castShadow = !low;
  if (scene.getObjectByName('blades')) scene.getObjectByName('blades').visible = !low;
  scene.traverse(n => { if (n.isMesh && n.material && !low) {} });
  resize();
}
function watchFps(dt) {
  if (quality.locked || quality.level === 'low') return;
  quality.samples.push(dt);
  if (quality.samples.length >= 120) {
    const avg = quality.samples.reduce((a, b) => a + b, 0) / quality.samples.length;
    quality.samples.length = 0;
    if (avg > 1 / 27) { quality.level = 'low'; applyQuality(); }
  }
}

applyQuality();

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
let loadFrozen = false;
function setLoad() {
  if (loadFrozen) return;
  const pct = Math.round(92 * loadedCount / Math.max(1, totalCount));
  const b = document.querySelector('#loadbar div'); if (b) b.style.width = pct + '%';
  const pw = document.querySelector('#loading .loadPaw'); if (pw) pw.style.left = pct + '%';
  const pc = document.getElementById('loadPct'); if (pc) pc.textContent = pct + '%';
  setLoadStatus(pct);
}
function setLoadStatus(pct) {
  const st = document.getElementById('loadStatus'); if (!st) return;
  st.textContent = pct >= 100 ? 'Welcome to Purrvale! ✨' : pct >= 94 ? 'Waking up the voices… 🎙️' : pct >= 70 ? 'Almost ready! 🌟' : pct >= 35 ? 'Fluffing the cushions… 🧶' : 'Waking up the pets… 🐾';
}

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
// the open world (street, park, town, woods, Cat Town); see js/world.js
const W = createWorld({ THREE, scene, load: u => load(u), place: (...a) => place(...a), N: n => N(n), F: n => F(n), colliders, get TEX() { return TEX; }, getCat: () => cat, getNpcs: () => npcs, get camera() { return camera; }, soundOn: () => save.sound !== false, inHouse: () => cat.pos.z < ZF - 0.2 && cat.pos.z > ZB - 0.5 && Math.abs(cat.pos.x) < HX + 0.5 });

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

// ---------------------------------------------------------------------------
// Realistic CC0 textures (ambientCG) + Poly Haven plants
// ---------------------------------------------------------------------------
const TEX = {};
const texLoader = new THREE.TextureLoader();
async function loadTextures() {
  const defs = { grass: [5, true], grass_n: [5, false], wood: [3.2, true], plaster: [2, true], stone: [1.2, true], planks: [1, true], planks_n: [1, false], rock_n: [1, false] };
  await Promise.all(Object.entries(defs).map(async ([k, [rep, srgb]]) => {
    const t = await texLoader.loadAsync('assets/tex/' + k + '.webp');
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rep, rep);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    TEX[k] = t;
  }));
}
const PLANTS = {};
async function loadPlant(name) {
  if (!PLANTS[name]) PLANTS[name] = load('assets/plants/' + name + '.glb');
  return PLANTS[name];
}
// Poly Haven plant files hold several variants side by side; pull one out, recentre it on the ground.
async function plantVariant(name, idx) {
  const g = await loadPlant(name);
  const src = g.scene.children.filter(c => c.name.startsWith(name));
  const node = (src.length ? src : g.scene.children)[idx % Math.max(1, (src.length || g.scene.children.length))];
  const m = node.clone(true);
  m.position.set(0, 0, 0);
  const wrap = new THREE.Group();
  wrap.add(m);
  wrap.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(wrap);
  const c = b.getCenter(new THREE.Vector3());
  m.position.x -= c.x; m.position.z -= c.z; m.position.y -= b.min.y;
  wrap.traverse(n => { if (n.isMesh) { n.castShadow = false; n.receiveShadow = true; if (n.material) { n.material = n.material.clone(); n.material.side = THREE.DoubleSide; if ('alphaTest' in n.material) { n.material.alphaTest = Math.max(n.material.alphaTest, 0.4); } } } });
  return wrap;
}
async function putPlant(name, idx, x, z, scale, ry = 0) {
  const w = await plantVariant(name, idx);
  w.scale.setScalar(scale);
  w.rotation.y = ry;
  w.position.set(x, 0, z);
  scene.add(w);
  return w;
}

// instanced swaying grass blades in the yard, denser near the house, fewer on low quality
const bladesRef = { mesh: null };
let blades = null, bladeUni = { value: 0 };
function buildGrassBlades() {
  if (quality.level === 'low') return;
  const count = IS_PHONE ? 1400 : 2800;
  // Single tapered triangle per blade (1 tri vs 6 tris) for smooth mobile GPU performance
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    -0.026, 0, 0,
     0.026, 0, 0,
     0.0, 0.135, 0
  ]), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([
    0, 0.85, 0.52,
    0, 0.85, 0.52,
    0, 0.85, 0.52
  ]), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([
    0, 0,
    1, 0,
    0.5, 1
  ]), 2));
  const mat = new THREE.MeshLambertMaterial({ color: '#ffffff', side: THREE.DoubleSide });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = bladeUni;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n      #ifdef USE_INSTANCING\n      float bend = uv.y * uv.y;\n      if (bend > 0.0) {\n        float ph = instanceMatrix[3].x * 1.3 + instanceMatrix[3].z * 0.9;\n        float w = sin(uTime * 1.7 + ph);\n        transformed.x += w * 0.075 * bend;\n        transformed.z += cos(uTime * 1.3 + ph) * 0.035 * bend;\n      }\n      #endif`);
    sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>\n      vColor.rgb *= mix(0.6, 1.15, uv.y);`);
  };
  blades = new THREE.InstancedMesh(geo, mat, count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3(), col = new THREE.Color(), upY = new THREE.Vector3(0, 1, 0);
  let seed = 12345; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const palette = ['#5d8a36', '#688f3a', '#729a40', '#7aa344', '#557f30'];
  let i = 0, guard = 0;
  while (i < count && guard++ < count * 20) {
    const x = -YX + 0.4 + rnd() * (YX * 2 - 0.8);
    const z = ZF + 0.3 + rnd() * (YF - ZF - 0.6);
    // keep the porch and stepping-stone path clear
    if (Math.abs(x) < 1.4 && z < ZF + 1.8) continue;
    if (Math.abs(x) < 0.75 && z > ZF + 1.5 && z < ZF + 6.5) continue;
    pos.set(x, -0.015, z);
    q.setFromAxisAngle(upY, rnd() * Math.PI);
    const h = 0.65 + rnd() * 0.7;
    sc.set(0.85 + rnd() * 0.55, h, 1);
    m.compose(pos, q, sc);
    blades.setMatrixAt(i, m);
    blades.setColorAt(i, col.set(palette[Math.floor(rnd() * palette.length)]));
    i++;
  }
  blades.count = i;
  blades.instanceMatrix.needsUpdate = true;
  if (blades.instanceColor) blades.instanceColor.needsUpdate = true;
  blades.castShadow = false;
  blades.receiveShadow = false;
  blades.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.1, (ZF + YF) / 2), Math.hypot(YX, (YF - ZF) / 2) + 1.5);
  blades.frustumCulled = true;
  blades.name = 'blades'; blades.visible = true; scene.add(blades);
}

// gradient sky with soft clouds, drawn once onto a big dome
let skyDome = null;
function buildSky() {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512;
  const g = cv.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 512);
  grd.addColorStop(0, '#4f9fe0'); grd.addColorStop(0.45, '#8fc6ee'); grd.addColorStop(0.62, '#d6ecf7'); grd.addColorStop(1, '#e8f3e0');
  g.fillStyle = grd; g.fillRect(0, 0, 1024, 512);
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let c = 0; c < 16; c++) {
    const cx = rnd() * 1024, cy = 90 + rnd() * 170, sc = 0.6 + rnd() * 0.9;
    for (let k = 0; k < 9; k++) {
      const x = cx + (rnd() - 0.5) * 150 * sc, y = cy + (rnd() - 0.5) * 30 * sc, r = (22 + rnd() * 30) * sc;
      const cg = g.createRadialGradient(x, y, 0, x, y, r);
      cg.addColorStop(0, 'rgba(255,255,255,0.85)'); cg.addColorStop(0.7, 'rgba(255,255,255,0.35)'); cg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = cg; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(120, 32, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, depthWrite: false }));
  dome.position.set(0, 0, 5); dome.renderOrder = -1; skyDome = dome;
  scene.add(dome);
  scene.background = null;
}

// contact shadow blobs give furniture a soft ambient-occlusion feel without the cost of SSAO
let blobTex = null;
function blobShadow(x, z, w, d, opacity = 0.32) {
  if (!blobTex) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'); const rg = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    rg.addColorStop(0, 'rgba(0,0,0,1)'); rg.addColorStop(0.6, 'rgba(0,0,0,0.55)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 64, 64); blobTex = new THREE.CanvasTexture(cv);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.012, z); m.renderOrder = 1;
  scene.add(m);
}

function retile(mat, tex, rx, ry, normal) {
  const t = tex.clone(); t.needsUpdate = true; t.repeat.set(rx, ry);
  mat.map = t;
  if (normal) { const n = normal.clone(); n.needsUpdate = true; n.repeat.set(rx, ry); mat.normalMap = n; }
}

function dressSurfaces() {
  // painted plaster walls
  for (const side of Object.values(walls)) for (const w of side) w.traverse(n => {
    if (!n.isMesh) return;
    const mats = Array.isArray(n.material) ? n.material : [n.material];
    const out = mats.map(mt => {
      const c = new THREE.MeshStandardMaterial({ color: '#f3ead9', roughness: 0.92, metalness: 0 });
      retile(c, TEX.plaster, 1.2, 1.2);
      return c;
    });
    n.material = Array.isArray(n.material) ? out : out[0];
  });
  // wood plank fence
  scene.traverse(n => {
    if (!n.isMesh) return;
    let o = n; let isFence = false;
    while (o) { if (o.name && o.name.startsWith('fence_planks')) isFence = true; o = o.parent; }
    if (!isFence) return;
    const c = new THREE.MeshStandardMaterial({ color: '#d8a878', roughness: 0.8, metalness: 0 });
    retile(c, TEX.planks, 1.5, 0.6, TEX.planks_n);
    n.material = c;
  });
  // stone stepping path + porch slab outside the front door
  scene.traverse(n => {
    if (!n.isMesh) return;
    let o = n; let isPath = false;
    while (o) { if (o.name && o.name.startsWith('path_stone')) isPath = true; o = o.parent; }
    if (!isPath) return;
    const c = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, metalness: 0 });
    retile(c, TEX.stone, 1, 1, TEX.stone_n);
    n.material = c;
  });
  // soft contact shadows
  const blobs = [[-3.6, ZB + 0.75, 3.2, 1.6], [-2.8, -0.3, 2.2, 1.6], [1.4, ZB + 0.5, 2.2, 1.0], [-6.3, ZB + 0.7, 0.8, 0.8], [6.3, ZB + 0.7, 1.0, 1.0], [-6.6, 0.8, 1.0, 1.8], [5.6, 2.6, 1.8, 1.8], [HX - 0.55, -2.7, 1.2, 3.0], [HX - 0.6, 0.2, 1.3, 1.2], [4.3, -1.8, 2.2, 1.6], [-5.6, 3.6, 1.0, 1.0]];
  for (const [x, z, w, d] of blobs) blobShadow(x, z, w, d, 0.3);
  for (const [x, z] of [[-10.6, 12.5], [10.6, 12.5], [10.6, 7.5]]) blobShadow(x, z, 3, 3, 0.35);
}

// Couch slot: loads the Meshy couch at real-world size (about 2.1 m wide), back against the wall.
const COUCH_SLOT = { url: 'assets/meshy/couch.glb', width: 2.1, ry: 0 };
async function placeCouchSlot(x, z) {
  const g = await load(COUCH_SLOT.url);
  const m = g.scene.clone(true);
  m.updateMatrixWorld(true);
  const b0 = new THREE.Box3().setFromObject(m);
  const size = b0.getSize(new THREE.Vector3());
  const s = COUCH_SLOT.width / size.x;
  m.scale.setScalar(s);
  m.rotation.y = COUCH_SLOT.ry;
  m.updateMatrixWorld(true);
  const b1 = new THREE.Box3().setFromObject(m);
  const c = b1.getCenter(new THREE.Vector3());
  m.position.x += x - c.x; m.position.z += z - c.z; m.position.y += -b1.min.y;
  m.traverse(n => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });
  scene.add(m);
  m.updateMatrixWorld(true);
  m.userData.box = new THREE.Box3().setFromObject(m);
  interact.couch = m;
  const b = m.userData.box;
  // climbable: seat cushions and the back/arm tops
  const seatH = b.min.y + (b.max.y - b.min.y) * 0.47;
  const seat = { x0: b.min.x + 0.22, x1: b.max.x - 0.22, z0: b.min.z + 0.25, z1: b.max.z - 0.05, h: seatH, top: true, kind: 'couchSeat' };
  colliders.push(seat);
  colliders.push({ x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.min.z + 0.3, h: b.max.y, top: true, kind: 'couchBack' });
  colliders.push({ x0: b.min.x, x1: b.min.x + 0.24, z0: b.min.z, z1: b.max.z, h: b.min.y + (b.max.y - b.min.y) * 0.72, top: true, kind: 'couchArm' });
  colliders.push({ x0: b.max.x - 0.24, x1: b.max.x, z0: b.min.z, z1: b.max.z, h: b.min.y + (b.max.y - b.min.y) * 0.72, top: true, kind: 'couchArm' });
  // solid body so Luna can't walk through the couch from the floor
  colliders.push({ x0: b.min.x + 0.02, x1: b.max.x - 0.02, z0: b.min.z + 0.02, z1: b.max.z - 0.02, h: seatH, top: false, kind: 'couchBody' });
  interact.couchSeat = seat;
  return m;
}

// shelf levels inside the open bookcase so Luna can climb shelf by shelf
function addShelves(m) {
  const b = m.userData.box;
  const h = b.max.y - b.min.y;
  interact.shelves = [];
  for (const f of [0.3, 0.58, 0.97]) {
    const c = { x0: b.min.x + 0.04, x1: b.max.x - 0.04, z0: b.min.z + 0.04, z1: b.max.z - 0.04, h: b.min.y + h * f, top: true, kind: 'shelf' };
    colliders.push(c); interact.shelves.push(c);
  }
}
// fence tops are climbable perches
function addFenceTops() {
  const fh = 0.76;
  colliders.push({ x0: -YX - 0.1, x1: YX + 0.1, z0: YF - 0.12, z1: YF + 0.12, h: fh, top: true, kind: 'fence' });
  for (const sx of [-YX, YX]) for (const [z0, z1] of [[ZF, 9], [11, YF]]) colliders.push({ x0: sx - 0.12, x1: sx + 0.12, z0, z1, h: fh, top: true, kind: 'fence' });
}

// natural stepping stones: irregular flat flagstones with a real rock texture, set into the grass
function buildStepStones() {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pts = [[0.05, 6.15, 0.42], [-0.35, 7.05, 0.36], [0.3, 7.85, 0.4], [-0.15, 8.75, 0.38], [0.35, 9.6, 0.34], [-0.25, 10.45, 0.37], [0.15, 11.4, 0.33]];
  for (const [x, z, r] of pts) {
    const g = new THREE.CylinderGeometry(r * 0.9, r, 0.08, 16, 1);
    const pos = g.attributes.position;
    const k1 = rnd() * 6, k2 = rnd() * 6, k3 = rnd() * 6;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i), vz = pos.getZ(i), vy = pos.getY(i);
      const a = Math.atan2(vz, vx);
      const n = 1 + 0.16 * Math.sin(a * 2 + k1) + 0.09 * Math.sin(a * 3 + k2) + 0.05 * Math.sin(a * 5 + k3);
      pos.setX(i, vx * n * 1.15); pos.setZ(i, vz * n * 0.9);
      if (vy > 0) pos.setY(i, vy + 0.012 * Math.sin(vx * 9 + k1) * Math.cos(vz * 7 + k2));   // slightly uneven top
    }
    g.computeVertexNormals();
    const tint = new THREE.Color().setHSL(0.09 + rnd() * 0.05, 0.05 + rnd() * 0.08, 0.78 + rnd() * 0.12);
    const mat = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.92, metalness: 0 });
    if (TEX.stone) mat.map = TEX.stone;
    if (TEX.rock_n) { mat.normalMap = TEX.rock_n; mat.normalScale.set(1.2, 1.2); }
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, 0.0, z); m.rotation.y = rnd() * Math.PI; m.receiveShadow = true; m.castShadow = false;
    m.name = 'stepStone';
    scene.add(m);
  }
}
async function buildWorld() {
  await loadTextures();
  buildSky();
  // ground (trimmed to home yard+house footprint with polygonOffset to eliminate mobile z-fighting & overdraw over world ground)
  const yardMat = new THREE.MeshStandardMaterial({ map: TEX.grass, normalMap: TEX.grass_n, roughness: 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const yard = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), yardMat);
  yard.rotation.x = -Math.PI / 2; yard.position.set(0, -0.02, 4); yard.receiveShadow = true; scene.add(yard);
  const floorMat = new THREE.MeshStandardMaterial({ map: TEX.wood, roughness: 0.55, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, ZF - ZB), floorMat);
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
  const wallFrom = colliders.length;
  addCol(0, ZB - 0.1, HX + 0.3, 0.15, 3);
  addCol(-4, ZF + 0.1, 3.05, 0.15, 3); addCol(4, ZF + 0.1, 3.05, 0.15, 3);
  addCol(-HX - 0.1, 0, 0.15, 5.3, 3); addCol(HX + 0.1, 0, 0.15, 5.3, 3);
  for (let i = wallFrom; i < colliders.length; i++) colliders[i].wall = true;   // outer walls: solid at ANY height (never jump over / through)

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
  // COUCH SLOT: Meshy couch. Swap the file/scale here when a new couch arrives.
  P.push(placeCouchSlot(-3.6, ZB + 0.95));
  P.push(place(F('rugRounded'), -2.6, -0.6, { s: 2.6, shadow: false }));
  P.push(place(F('tableCoffeeGlass'), -2.8, -0.3, { s: 3.0 }).then(m => { interact.coffee = m; addColBox(m.userData.box, 0.0, true); }));
  P.push(place(F('cabinetTelevision'), 1.4, ZB + 0.5, { s: 2.6 }).then(m => { interact.tvStand = m; addColBox(m.userData.box, 0, true); }));
  P.push(place(F('televisionModern'), 1.4, ZB + 0.45, { s: 2.6 }).then(m => { m.position.y = interact.tvStand ? interact.tvStand.userData.box.max.y : 0.8; }));
  P.push(place(F('lampRoundFloor'), -6.3, ZB + 0.7, { s: 2.4 }).then(m => addColBox(m.userData.box)));
  P.push(place(F('pottedPlant'), 6.3, ZB + 0.7, { s: 2.6 }).then(m => { interact.plant = m; addColBox(m.userData.box); }));
  P.push(place(F('bookcaseOpen'), -6.6, 0.8, { s: 2.6, ry: Math.PI / 2 }).then(m => { interact.bookcase = m; addColBox(m.userData.box); colliders[colliders.length - 1].hollow = true; addShelves(m); }));
  P.push(place(F('cardboardBoxOpen'), -5.6, 3.6, { s: 2.4, ry: 0.4 }).then(m => { interact.box = m; addColBox(m.userData.box, 0.05, true); }));
  P.push(place(F('bear'), -5.6, 3.6, { s: 1.6, ry: 0.3 }).then(m => { m.position.y = 0.12; }));
  // cat tree (simple, pastel) near window
  P.push(buildCatTree(CATTREE_SLOT.x, CATTREE_SLOT.z));
  // ---- kitchen (right side) ----
  for (let i = 0; i < 3; i++) P.push(place(F(['kitchenCabinet', 'kitchenSink', 'kitchenStove'][i]), HX - 0.55, -3.6 + i * 0.9, { s: 2.0, ry: -Math.PI / 2 }).then(m => { interact.counters = interact.counters || []; interact.counters.push(m); addColBox(m.userData.box, 0, true); }));
  P.push(place(F('kitchenFridge'), HX - 0.6, 0.2, { s: 2.0, ry: -Math.PI / 2 }).then(m => { interact.fridge = m; addColBox(m.userData.box, 0, true); }));
  P.push(place(F('table'), 4.3, -1.8, { s: 2.6 }).then(m => { interact.kitchenTable = m; addColBox(m.userData.box, 0, true); }));
  P.push(place(F('chairCushion'), 3.2, -0.6, { s: 2.4, ry: Math.PI }).then(m => addColBox(m.userData.box, 0, true)));
  P.push(place(F('chairCushion'), 5.4, -0.6, { s: 2.4, ry: Math.PI }).then(m => addColBox(m.userData.box, 0, true)));
  P.push(place(F('rugRound'), 4.3, -1.4, { s: 2.2, shadow: false }));
  await Promise.all(P);
  // BOWLS SLOT: Meshy food & water bowls on the kitchen floor
  await placeMeshySlot(BOWLS_SLOT);
  // HANGING PLANT SLOT: Meshy hanging plant, hung from the ceiling near the back window (Lavender's favorite)
  await placeHangingPlantSlot();

  // ---- yard ----
  const Y = [];
  const fence = (x, z, ry) => Y.push(place(N('fence_planks'), x, z, { s: 2.2, ry }));
  for (let x = -YX + 1; x < YX; x += 2) { fence(x, YF, 0); }
  // side fences run from the house front corners to the back fence, with side gates of yard only
  for (let x = -YX + 1; x < -HX + 0.5; x += 2) fence(x, ZF, 0);
  for (let x = HX + 1; x < YX; x += 2) fence(x, ZF, 0);
  for (let z = ZF + 1; z < YF; z += 2) { if (z === 10) continue; fence(-YX, z, Math.PI / 2); fence(YX, z, Math.PI / 2); }   // z 9..11: garden gates out to the world
  // fence gap in the front-of-house fence is the door; block the front fence parts except doorway
  addCol((-YX - HX) / 2, ZF + 0.1, (YX - HX) / 2 + 0.1, 0.15, 1); addCol((YX + HX) / 2, ZF + 0.1, (YX - HX) / 2 + 0.1, 0.15, 1);
  addCol(0, YF, YX + 0.3, 0.15, 1); for (const sx of [-YX, YX]) { addCol(sx, 6.85, 0.15, 2.15, 1); addCol(sx, 13.15, 0.15, 2.15, 1); }
  // the front fence pieces overlap the house front wall; fine visually (fence sits just outside)
  Y.push(place(N('tree_default'), -10.6, 12.5, { s: 3.0 }));
  Y.push(place(N('tree_oak'), 10.6, 12.5, { s: 3.0 }));
  Y.push(place(N('tree_pineRoundA'), 10.6, 7.5, { s: 2.4 }));
  await Promise.all(Y); Y.length = 0;
  const PL = [];
  PL.push(putPlant('shrub_02', 1, -8.0, 6.4, 1.1, 0.4));
  PL.push(putPlant('shrub_03', 0, 3.8, 14.2, 2.2, 1.2));
  PL.push(putPlant('shrub_03', 2, -8.1, 13.6, 2.0, 2.0));
  PL.push(putPlant('shrub_02', 3, 8.0, 6.3, 1.0, 3.0));
  const fl = [[-4, 7, 0], [-4.6, 7.6, 1], [-3.6, 7.9, 2], [4.5, 6.6, 3], [5.2, 7.2, 4], [4.8, 7.8, 5], [-7.5, 10, 6], [-7.9, 10.6, 7], [2, 13.8, 1], [2.6, 13.4, 3], [6.8, 11.5, 2], [-2.6, 13.9, 5]];
  fl.forEach(([x, z, i], k) => PL.push(putPlant(k % 3 === 2 ? 'periwinkle_plant' : 'flower_gazania', i, x, z, k % 3 === 2 ? 1.6 : 0.9, k * 0.9)));
  await Promise.all(PL);
  dressSurfaces();
  Y.push(place(N('rock_smallA'), -2, 13.5, { s: 2 }));
  buildStepStones();
  await Promise.all(Y);

  // grass patches Luna can nibble (taller grass clumps with a soft ring)
  interact.grass = [];
  for (const [x, z] of [[-3.5, 10.5], [3.2, 10.8], [0.2, 12.8]]) {
    const g = new THREE.Group();
    for (const [dx, dz, r] of [[0, 0, 0], [0.35, 0.2, 1], [-0.3, 0.25, 2], [0.1, -0.35, 1.5]]) {
      const m = await place(N('grass_large'), dx, dz, { s: 2.4, ry: r, parent: g, shadow: false });
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.9, 24), new THREE.MeshBasicMaterial({ color: '#fff3a0', transparent: true, opacity: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.025; g.add(ring);
    g.position.set(x, 0, z); scene.add(g);
    interact.grass.push({ g, x, z, ring, eaten: 0 });
  }

  // outside of the house: a simple roof-less look is fine since camera is high; add a little porch mat
  // porch: a stone slab right outside the front door, leading onto the stepping-stone path
  const porch = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 1.6), new THREE.MeshStandardMaterial({ map: TEX.stone, roughness: 0.85 }));
  porch.position.set(0, 0.03, ZF + 0.85); porch.receiveShadow = true; scene.add(porch);
  await place(F('rugRectangle'), 0, ZF + 0.8, { s: 1.0, y: 0.062, shadow: false });
  addFenceTops();
  buildGrassBlades();
}


// Meshy slots for the hanging plant and the bowls. Swap url/size here when new models arrive.
const BOWLS_SLOT = { url: 'assets/meshy/bowls.glb', width: 0.95, x: 6.15, z: 1.5, ry: -Math.PI / 2 };
const HANG_SLOT = { url: 'assets/meshy/hanging_plant.glb', height: 1.15, x: -1.9, z: ZB + 0.85, top: 2.75 };
async function placeMeshySlot(S) {
  try {
    const g = await load(S.url);
    const m = g.scene.clone(true);
    m.updateMatrixWorld(true);
    const b0 = new THREE.Box3().setFromObject(m);
    const size = b0.getSize(new THREE.Vector3());
    m.scale.setScalar(S.width / Math.max(size.x, size.z));
    m.rotation.y = S.ry || 0;
    m.updateMatrixWorld(true);
    const b1 = new THREE.Box3().setFromObject(m);
    const c = b1.getCenter(new THREE.Vector3());
    m.position.set(S.x - c.x, -b1.min.y, S.z - c.z);
    m.traverse(n => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; n.material.side = THREE.DoubleSide; } });
    scene.add(m);
    m.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(m);
    colliders.push({ x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z, h: b.max.y, top: false, kind: 'bowls' });
    interact.bowls = m;
    interact.bowlsBox = b;
    return m;
  } catch (e) { console.warn('bowls model failed', e); return null; }
}
async function placeHangingPlantSlot() {
  const hp = new THREE.Group();
  try {
    const g = await load(HANG_SLOT.url);
    const m = g.scene.clone(true);
    m.updateMatrixWorld(true);
    const b0 = new THREE.Box3().setFromObject(m);
    const size = b0.getSize(new THREE.Vector3());
    const sc = HANG_SLOT.height / size.y;
    m.scale.setScalar(sc);
    m.updateMatrixWorld(true);
    const b1 = new THREE.Box3().setFromObject(m);
    const c = b1.getCenter(new THREE.Vector3());
    // top of the hanger reaches the ceiling point
    m.position.set(-c.x, HANG_SLOT.top - b1.max.y, -c.z);
    m.traverse(n => { if (n.isMesh) { n.castShadow = true; n.material.side = THREE.DoubleSide; } });
    hp.add(m);
  } catch (e) {
    console.warn('hanging plant model failed', e);
    const pot = await place(F('plantSmall2'), 0, 0, { s: 2.2, parent: hp });
    pot.position.y = 0.12;
  }
  hp.position.set(HANG_SLOT.x, 0, HANG_SLOT.z);
  scene.add(hp);
  interact.hangingPlant = hp;
}
// CAT TREE SLOT: Meshy cat tree, in the living room by the back window. Swap url/height here for a new model.
const CATTREE_SLOT = { url: 'assets/meshy/cattree.glb', height: 1.65, x: -0.3, z: ZB + 0.62, ry: 0 };
async function buildCatTree(x, z) {
  let grp;
  try {
    const g = await load(CATTREE_SLOT.url);
    grp = g.scene.clone(true);
    grp.updateMatrixWorld(true);
    const b0 = new THREE.Box3().setFromObject(grp);
    const sc = CATTREE_SLOT.height / (b0.max.y - b0.min.y);
    grp.scale.setScalar(sc);
    grp.rotation.y = CATTREE_SLOT.ry;
    grp.updateMatrixWorld(true);
    const b1 = new THREE.Box3().setFromObject(grp);
    const c = b1.getCenter(new THREE.Vector3());
    grp.position.set(x - c.x, -b1.min.y, z - c.z);
    grp.traverse(n => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });
    scene.add(grp);
    interact.catTree = grp;
    // measured platform levels (fraction of height) and footprints (model units, centred)
    const Hh = CATTREE_SLOT.height;
    const L = (lx0, lx1, lz0, lz1, f, kind) => {
      // model is centred; local coords -> world (ry 0 or PI only)
      const flip = Math.abs(Math.sin(CATTREE_SLOT.ry)) < 0.5 && Math.cos(CATTREE_SLOT.ry) < 0;
      const sx = flip ? -1 : 1;
      const ax0 = x + sx * lx0 * sc, ax1 = x + sx * lx1 * sc, az0 = z + sx * lz0 * sc, az1 = z + sx * lz1 * sc;
      const col = { x0: Math.min(ax0, ax1), x1: Math.max(ax0, ax1), z0: Math.min(az0, az1), z1: Math.max(az0, az1), h: f * Hh, top: true, kind };
      colliders.push(col); return col;
    };
    L(-0.37, 0.33, -0.25, 0.27, 0.035, 'treeBase');          // bottom base
    const low = L(-0.36, 0.32, -0.28, 0.27, 0.335, 'treeLow'); // lower platform / cubby roof step
    L(-0.32, 0.32, -0.24, 0.23, 0.54, 'treeCubbyTop');        // top of the cubby
    L(-0.36, 0.05, -0.10, 0.22, 0.70, 'treeSide');            // side perch
    const top = L(-0.18, 0.30, -0.21, 0.26, 0.945, 'treeTop'); // top basket floor
    // solid core (posts + cubby) so Luna walks around it on the floor; platforms stay standable from above
    // (no solid core: the platform tops already stop Luna walking through on the floor, and a core would block assisted jumps onto them)
    interact.catTreeTop = { x: (top.x0 + top.x1) / 2, z: (top.z0 + top.z1) / 2, h: top.h };
    interact.catTreeLow = low;
    interact.catTreePlatforms = colliders.filter(c => (c.kind || '').startsWith('tree') && c.top);
    interact.catTreeCubby = { x, z: z + 0.02, h: 0.335 * Hh, exit: [x, z + 0.75] };
    return grp;
  } catch (e) {
    console.warn('cat tree model failed, using simple tree', e);
  }
  grp = new THREE.Group();
  const pink = new THREE.MeshLambertMaterial({ color: '#f6a6c8' });
  const post = new THREE.MeshLambertMaterial({ color: '#e8d2a8' });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.75, 0.12, 20), pink); base.position.y = 0.06; grp.add(base);
  const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.6, 12), post); p1.position.y = 0.8; grp.add(p1);
  const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.1, 20), pink); mid.position.y = 0.85; grp.add(mid);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.1, 20), pink); top.position.y = 1.62; grp.add(top);
  grp.traverse(n => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });
  grp.position.set(x, 0, z); scene.add(grp);
  addCol(x, z, 0.16, 0.16, 1.6);
  colliders.push({ x0: x - 0.66, x1: x + 0.66, z0: z - 0.66, z1: z + 0.66, h: 0.12, top: true, kind: 'treeBase' });
  colliders.push({ x0: x - 0.55, x1: x + 0.55, z0: z - 0.55, z1: z + 0.55, h: 0.9, top: true, kind: 'treeMid' });
  colliders.push({ x0: x - 0.6, x1: x + 0.6, z0: z - 0.6, z1: z + 0.6, h: 1.67, top: true, kind: 'treeTop' });
  interact.catTree = grp;
  interact.catTreeTop = { x, z, h: 1.67 };
}

// ---------------------------------------------------------------------------
// Luna
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Animals: one data entry per animal. A new animal = a new entry + its GLB.
//   model      GLB path (meshopt + webp, ~1 MB)
//   pic        picker picture (no reading needed)
//   clips      our animation key -> clip name in the GLB (missing clips fall back cleanly)
//   sniff      a sub-range of a clip used as "sniff" (optional)
//   yawFix     turns the model so its nose points +z (measured from the rig)
//   bones      head bones for the collar/hat (optional)
//   scale, speed, jumpReach   size and movement stats
//   voice      TTS pitch/rate, call sound (meow tone; a dog could use a low bark tone), and a
//              slot for real voice clips later: drop MP3s in clipBase and list them in clips
//   weights    how much the roaming AI likes each generic activity (personality)
//   traits     meowEvery (s), talkEvery (s), personalSpace (m, 0 = doesn't mind company)
//   lines      what she says (falls back to the shared LINES)
// ---------------------------------------------------------------------------
const CAT_CLIPS = { idle: 'cat_idle', walk: 'cat_walk', run: 'cat_run', jump: 'leopard_jump_loop', sleep: 'cat_shuijiao', cute: 'cat_sajiao', idle1: 'cat_idle1', idle2: 'cat_idle2' };
const ANIMALS = {
  luna: {
    talks: true,   // only Luna, Lexie and Lavender talk; any new animal defaults to animal sounds
    name: 'Luna', kind: 'cat', model: 'models/luna-sleep.glb', pic: 'assets/pics/luna.webp',
    clips: CAT_CLIPS, sniff: { clip: 'idle1', from: 3.9, to: 5.7 }, yawFix: 0,
    bones: { neck: 'head_01', head: 'head_02' }, crown: true, collar: '#ff4fa3',
    scale: 1.35, speed: 1.0, jumpReach: 1.3,
    voice: { pitch: 1.45, rate: 1.0, meow: { hz: 620, slide: 260, dur: 0.42, vol: 0.16 }, clipBase: 'voice/luna/', clips: {"Slurp, slurp! Yummy water!": "slurp-slurp-yummy-water.mp3", "Shh! I'm hiding in the box!": "shh-i-m-hiding-in-the-box.mp3", "What's inside? Let me peek!": "what-s-inside-let-me-peek.mp3", "Scratch, scratch! I'm decorating the couch!": "scratch-scratch-i-m-decorating-the-couch.mp3", "Oops! Down it goes!": "oops-down-it-goes.mp3", "Hehe! Whoops!": "hehe-whoops.mp3", "Meow! Open that door! I have places to be!": "meow-open-that-door-i-have-places-to-be.mp3", "Yay! The door is open! Let's go outside!": "yay-the-door-is-open-let-s-go-outside.mp3", "Mmm, grass! Grass is a lifestyle!": "mmm-grass-grass-is-a-lifestyle.mp3", "Boing! Swinging plant!": "boing-swinging-plant.mp3", "Hi! I'm Luna! Let's play!": "hi-i-m-luna-let-s-play.mp3", "Meow! Feed me!": "meow-feed-me.mp3", "Meow! Pet me, please!": "meow-pet-me-please.mp3", "Meeoow! Look at me!": "meeoow-look-at-me.mp3", "Got you, little mouse!": "got-you-little-mouse.mp3", "Pounce! Caught it!": "pounce-caught-it.mp3", "Time for a cozy nap.": "time-for-a-cozy-nap.mp3", "Purr... so sleepy.": "purr-so-sleepy.mp3", "The yard! I love it outside!": "the-yard-i-love-it-outside.mp3", "Yay! You earned a star!": "yay-you-earned-a-star.mp3", "Hooray! A shiny star!": "hooray-a-shiny-star.mp3", "Great job!": "great-job.mp3", "Scratchy scratch!": "scratchy-scratch.mp3", "Yummy treat! Thank you!": "yummy-treat-thank-you.mp3", "Ooh, a treat! My favorite!": "ooh-a-treat-my-favorite.mp3", "Look outside! Birds!": "look-outside-birds.mp3", "Yarn ball! Roll, roll!": "yarn-ball-roll-roll.mp3", "Zoomies! Follow the paw prints!": "zoomies-follow-the-paw-prints.mp3", "Meow! Open the door! I have places to be!": "meow-open-the-door-i-have-places-to-be.mp3", "Meooow! Door, please!": "meooow-door-please.mp3", "Hmph! This is MY spot!": "hmph-this-is-my-spot.mp3", "Excuse me! Personal space!": "excuse-me-personal-space.mp3", "Okay, one boop. Just one!": "okay-one-boop-just-one.mp3", "Hmph. Fine. Boop.": "hmph-fine-boop.mp3", "Beauty sleep time.": "beauty-sleep-time.mp3", "Grass is a lifestyle!": "grass-is-a-lifestyle.mp3", "Slurp! Where are my treats?": "slurp-where-are-my-treats.mp3", "Meow! Somebody pet me!": "meow-somebody-pet-me.mp3", "Meow! I'm hungry!": "meow-i-m-hungry.mp3", "Boop your sister!": "boop-your-sister.mp3", "Meow at the door and it will open!": "meow-at-the-door-and-it-will-open.mp3", "Scratch, scratch! Try the couch!": "scratch-scratch-try-the-couch.mp3", "Yummy grass! Want a nibble?": "yummy-grass-want-a-nibble.mp3", "Can you knock the cup down?": "can-you-knock-the-cup-down.mp3", "Ooh, a treat!": "ooh-a-treat.mp3", "Look, a toy mouse!": "look-a-toy-mouse.mp3", "Nap time? Curl up and sleep!": "nap-time-curl-up-and-sleep.mp3", "Knock it down!": "knock-it-down.mp3", "Bat the yarn ball!": "bat-the-yarn-ball.mp3", "Hide in the box!": "hide-in-the-box.mp3", "Bat the swinging plant!": "bat-the-swinging-plant.mp3", "Open it and peek!": "open-it-and-peek.mp3", "Look out the window!": "look-out-the-window.mp3", "Slurp some water!": "slurp-some-water.mp3", "Scratch, scratch!": "scratch-scratch.mp3", "Time for a little break! See you soon!": "time-for-a-little-break-see-you-soon.mp3", "Wow! You got all the stars! You're the best cat ever!": "wow-you-got-all-the-stars-you-re-the-best-cat-ev.mp3", "Hi!": "hi.mp3", "Follow me!": "follow-me.mp3", "Let's play!": "let-s-play.mp3", "Ta-da! Yay!": "ta-da-yay.mp3", "Over here!": "over-here.mp3", "Love you!": "love-you.mp3", "Tag! You're it!": "tag-you-re-it.mp3", "Stop! Stay right there.": "stop-stay-right-there.mp3"}, captions: {"Meow! Open that door! I have places to be!": "Open that door, I have places to be.", "Meow! Feed me!": "Feed me!", "Meow! Pet me, please!": "Pet me.", "Meow! Open the door! I have places to be!": "Open that door, I have places to be."}, meows: ["movie-meow-1.mp3", "movie-meow-2.mp3", "movie-meow-3.mp3"] },
    // needy, vocal diva: doors, treats, grass; keeps apart from her sisters
    weights: { wander: 1, nap: 1.2, climb: 0.6, drink: 1.2, scratch: 1, door: 2.6, outside: 2.4, window: 0.8, plant: 0.2, zoomies: 0.4, social: 0.1, sniff: 1, stretch: 0.6, meowAt: 2.2 },
    traits: { meowEvery: 12, personalSpace: 1.7, talkEvery: 18 },
    lines: {
      hello: ["Hi! I'm Luna! Let's play!"],
      meow: ["Meow! Feed me!", "Meow! Pet me, please!", "Meeoow! Look at me!"],
      doorAsk: ["Meow! Open that door! I have places to be!"],
      npcDoor: ["Meow! Open the door! I have places to be!", "Meooow! Door, please!"],
      npcAvoid: ["Hmph! This is MY spot!", "Excuse me! Personal space!"],
      npcBoop: ["Okay, one boop. Just one!", "Hmph. Fine. Boop."],
      npcNap: ["Beauty sleep time."],
      npcGrass: ["Grass is a lifestyle!"],
      npcDrink: ["Slurp! Where are my treats?"],
      npcMeow: ["Meow! Somebody pet me!", "Meow! I'm hungry!"],
    },
  },
  lexie: {
    talks: true,   // only Luna, Lexie and Lavender talk; any new animal defaults to animal sounds
    name: 'Lexie', kind: 'cat', model: 'models/lexie.glb', pic: 'assets/pics/lexie.webp',
    clips: CAT_CLIPS, sniff: { clip: 'idle1', from: 3.9, to: 5.7 }, yawFix: 0.43,
    bones: { neck: 'head_01', head: 'head_02' }, collar: '#9b59d0',
    scale: 1.3, speed: 0.9, jumpReach: 1.2,
    voice: { pitch: 1.25, rate: 0.88, meow: { hz: 760, slide: 120, dur: 0.22, vol: 0.07 }, clipBase: 'voice/lexie/', clips: {"Slurp, slurp! Yummy water!": "slurp-slurp-yummy-water.mp3", "Shh! I'm hiding in the box!": "shh-i-m-hiding-in-the-box.mp3", "What's inside? Let me peek!": "what-s-inside-let-me-peek.mp3", "Scratch, scratch! I'm decorating the couch!": "scratch-scratch-i-m-decorating-the-couch.mp3", "Oops! Down it goes!": "oops-down-it-goes.mp3", "Hehe! Whoops!": "hehe-whoops.mp3", "Um... the door? Okay...": "um-the-door-okay.mp3", "Yay! The door is open! Let's go outside!": "yay-the-door-is-open-let-s-go-outside.mp3", "Mmm, grass! Grass is a lifestyle!": "mmm-grass-grass-is-a-lifestyle.mp3", "Boing! Swinging plant!": "boing-swinging-plant.mp3", "Hi... I'm Lexie.": "hi-i-m-lexie.mp3", "Mew.": "mew.mp3", "Hi... pet me?": "hi-pet-me.mp3", "Purr...": "purr.mp3", "Got you, little mouse!": "got-you-little-mouse.mp3", "Pounce! Caught it!": "pounce-caught-it.mp3", "So cozy...": "so-cozy.mp3", "Purr... sleepy.": "purr-sleepy.mp3", "Ooh... the yard is so big.": "ooh-the-yard-is-so-big.mp3", "Yay! You earned a star!": "yay-you-earned-a-star.mp3", "Hooray! A shiny star!": "hooray-a-shiny-star.mp3", "Great job!": "great-job.mp3", "Scratchy scratch!": "scratchy-scratch.mp3", "Oh! A treat? Thank you...": "oh-a-treat-thank-you.mp3", "Look outside! Birds!": "look-outside-birds.mp3", "Yarn ball! Roll, roll!": "yarn-ball-roll-roll.mp3", "Zoomies! Follow the paw prints!": "zoomies-follow-the-paw-prints.mp3", "Hehe... boop.": "hehe-boop.mp3", "Purr... I like you.": "purr-i-like-you.mp3", "Mew... you're my friend.": "mew-you-re-my-friend.mp3", "Boop your sister!": "boop-your-sister.mp3", "Meow at the door and it will open!": "meow-at-the-door-and-it-will-open.mp3", "Scratch, scratch! Try the couch!": "scratch-scratch-try-the-couch.mp3", "Yummy grass! Want a nibble?": "yummy-grass-want-a-nibble.mp3", "Can you knock the cup down?": "can-you-knock-the-cup-down.mp3", "Ooh, a treat!": "ooh-a-treat.mp3", "Look, a toy mouse!": "look-a-toy-mouse.mp3", "Nap time? Curl up and sleep!": "nap-time-curl-up-and-sleep.mp3", "Knock it down!": "knock-it-down.mp3", "Bat the yarn ball!": "bat-the-yarn-ball.mp3", "Hide in the box!": "hide-in-the-box.mp3", "Bat the swinging plant!": "bat-the-swinging-plant.mp3", "Open it and peek!": "open-it-and-peek.mp3", "Look out the window!": "look-out-the-window.mp3", "Slurp some water!": "slurp-some-water.mp3", "Scratch, scratch!": "scratch-scratch.mp3", "Time for a little break! See you soon!": "time-for-a-little-break-see-you-soon.mp3", "Wow! You got all the stars! You're the best cat ever!": "wow-you-got-all-the-stars-you-re-the-best-cat-ev.mp3", "Follow me... please?": "follow-me-please.mp3", "Let's play? If you want...": "let-s-play-if-you-want.mp3", "Feed me, please?": "feed-me-please.mp3", "Yay...!": "yay.mp3", "Nap time...": "nap-time.mp3", "Over here...": "over-here.mp3", "Tag... you're it?": "tag-you-re-it.mp3", "Okay... I'll stay here.": "okay-i-ll-stay-here.mp3"} },
    // shy, chill and sweet: naps a lot, rubs her head on legs, rarely meows
    weights: { wander: 0.8, nap: 2.6, climb: 0.3, drink: 1, scratch: 0.8, door: 0, outside: 0, window: 0.6, plant: 0.1, zoomies: 0.1, social: 2.0, sniff: 1.2, stretch: 1, meowAt: 0.1 },
    traits: { meowEvery: 60, personalSpace: 0, talkEvery: 30 },
    lines: {
      hello: ["Hi... I'm Lexie."],
      meow: ["Mew.", "Hi... pet me?", "Purr..."],
      doorAsk: ["Um... the door? Okay..."],
      treat: ["Oh! A treat? Thank you..."],
      nap: ["So cozy...", "Purr... sleepy."],
      outside: ["Ooh... the yard is so big."],
      npcRub: ["Purr... I like you.", "Mew... you're my friend."],
      npcBoop: ["Hehe... boop.", "Purr..."],
      npcNap: ["So cozy..."],
    },
  },
  lavender: {
    talks: true,   // only Luna, Lexie and Lavender talk; any new animal defaults to animal sounds
    name: 'Lavender', kind: 'cat', model: 'models/lavender.glb', pic: 'assets/pics/lavender.webp',
    clips: CAT_CLIPS, sniff: { clip: 'idle1', from: 3.9, to: 5.7 }, yawFix: 0.65,
    bones: { neck: 'neck1', head: 'head' }, collar: '#ffd34d',
    scale: 1.25, speed: 1.15, jumpReach: 1.5,
    voice: { pitch: 1.7, rate: 1.12, meow: { hz: 540, slide: 420, dur: 0.3, vol: 0.14 }, clipBase: 'voice/lavender/', clips: {"Slurp, slurp! Yummy water!": "slurp-slurp-yummy-water.mp3", "Shh! I'm hiding in the box!": "shh-i-m-hiding-in-the-box.mp3", "What's inside? Let me peek!": "what-s-inside-let-me-peek.mp3", "Scratch, scratch! I'm decorating the couch!": "scratch-scratch-i-m-decorating-the-couch.mp3", "Oops! Down it goes!": "oops-down-it-goes.mp3", "Hehe! Whoops!": "hehe-whoops.mp3", "Open it! I'm not scared!": "open-it-i-m-not-scared.mp3", "Yay! The door is open! Let's go outside!": "yay-the-door-is-open-let-s-go-outside.mp3", "Mmm, grass! Grass is a lifestyle!": "mmm-grass-grass-is-a-lifestyle.mp3", "Got you, plant! Boing!": "got-you-plant-boing.mp3", "I'm Lavender! Let's go fast!": "i-m-lavender-let-s-go-fast.mp3", "Mrrow! Let's play!": "mrrow-let-s-play.mp3", "Catch me if you can!": "catch-me-if-you-can.mp3", "Meow! Adventure time!": "meow-adventure-time.mp3", "Got you, little mouse!": "got-you-little-mouse.mp3", "Pounce! Caught it!": "pounce-caught-it.mp3", "Time for a cozy nap.": "time-for-a-cozy-nap.mp3", "Purr... so sleepy.": "purr-so-sleepy.mp3", "The yard! I love it outside!": "the-yard-i-love-it-outside.mp3", "Yay! You earned a star!": "yay-you-earned-a-star.mp3", "Hooray! A shiny star!": "hooray-a-shiny-star.mp3", "Great job!": "great-job.mp3", "Scratchy scratch!": "scratchy-scratch.mp3", "Yummy treat! Thank you!": "yummy-treat-thank-you.mp3", "Ooh, a treat! My favorite!": "ooh-a-treat-my-favorite.mp3", "Birds! Let me at them!": "birds-let-me-at-them.mp3", "Yarn ball! Roll, roll!": "yarn-ball-roll-roll.mp3", "Zoomies! Wheee! Follow the paw prints!": "zoomies-wheee-follow-the-paw-prints.mp3", "Boop! Tag, you're it!": "boop-tag-you-re-it.mp3", "Zoomies! Wheee!": "zoomies-wheee.mp3", "Can't catch me!": "can-t-catch-me.mp3", "Got you, plant!": "got-you-plant.mp3", "Boing! Swing, plant, swing!": "boing-swing-plant-swing.mp3", "I'm on top of the world!": "i-m-on-top-of-the-world.mp3", "Boop your sister!": "boop-your-sister.mp3", "Meow at the door and it will open!": "meow-at-the-door-and-it-will-open.mp3", "Scratch, scratch! Try the couch!": "scratch-scratch-try-the-couch.mp3", "Yummy grass! Want a nibble?": "yummy-grass-want-a-nibble.mp3", "Can you knock the cup down?": "can-you-knock-the-cup-down.mp3", "Ooh, a treat!": "ooh-a-treat.mp3", "Look, a toy mouse!": "look-a-toy-mouse.mp3", "Nap time? Curl up and sleep!": "nap-time-curl-up-and-sleep.mp3", "Knock it down!": "knock-it-down.mp3", "Bat the yarn ball!": "bat-the-yarn-ball.mp3", "Hide in the box!": "hide-in-the-box.mp3", "Bat the swinging plant!": "bat-the-swinging-plant.mp3", "Open it and peek!": "open-it-and-peek.mp3", "Look out the window!": "look-out-the-window.mp3", "Slurp some water!": "slurp-some-water.mp3", "Scratch, scratch!": "scratch-scratch.mp3", "Time for a little break! See you soon!": "time-for-a-little-break-see-you-soon.mp3", "Wow! You got all the stars! You're the best cat ever!": "wow-you-got-all-the-stars-you-re-the-best-cat-ev.mp3", "Hi, hi!": "hi-hi.mp3", "Follow me!": "follow-me.mp3", "Feed me, feed me!": "feed-me-feed-me.mp3", "Yay! Yay!": "yay-yay.mp3", "Nap time? No way... okay, maybe.": "nap-time-no-way-okay-maybe.mp3", "Over here! Over here!": "over-here-over-here.mp3", "Love you, love you!": "love-you-love-you.mp3", "Tag! You're it! Zoom!": "tag-you-re-it-zoom.mp3", "Okay, okay, I'll stop!": "okay-okay-i-ll-stop.mp3"} },
    // youngest and fearless: zoomies, hanging plants, windows, the very top of the cat tree
    weights: { wander: 0.8, nap: 0.7, climb: 2.6, drink: 0.8, scratch: 1.2, door: 0.4, outside: 0.8, window: 2.0, plant: 2.4, zoomies: 2.4, social: 0.6, sniff: 0.6, stretch: 0.4, meowAt: 0.5 },
    traits: { meowEvery: 25, personalSpace: 0, talkEvery: 16 },
    lines: {
      hello: ["I'm Lavender! Let's go fast!"],
      meow: ["Mrrow! Let's play!", "Catch me if you can!", "Meow! Adventure time!"],
      doorAsk: ["Open it! I'm not scared!"],
      zoomStart: ["Zoomies! Wheee! Follow the paw prints!"],
      hang: ["Got you, plant! Boing!"],
      window: ["Birds! Let me at them!"],
      npcZoom: ["Zoomies! Wheee!", "Can't catch me!"],
      npcPlant: ["Got you, plant!", "Boing! Swing, plant, swing!"],
      npcWindow: ["Birds! Let me at them!"],
      npcTop: ["I'm on top of the world!"],
      npcBoop: ["Boop! Tag, you're it!"],
    },
  },
};

// ---- more animals: kitten + puppy (pick a start house), rescued cats from the Catcher Hideout (animal sounds only) ----
Object.assign(ANIMALS, {
  kitten: {
    talks: false, name: 'Kitten', kind: 'cat', model: 'models/kitten.glb', pic: 'assets/pics/kitten.webp',
    clips: { idle: 'cat_idle', walk: 'Walking', run: 'Running', jump: 'leopard_jump_loop', sleep: 'cat_shuijiao', cute: 'cat_sajiao' }, attackClip: 'leopard_skill2',
    yawFix: -0.65, fitHeight: 0.62, bones: { neck: 'neck1', head: 'head' }, collar: '#7ad3ff', scale: 1, speed: 1.05, jumpReach: 1.3,
    sounds: ['meow', 'meow', 'purr', 'chirp'],
    voice: { pitch: 1.9, rate: 1.1, meow: { hz: 880, slide: 300, dur: 0.24, vol: 0.12 } },
    weights: { wander: 1.2, nap: 1.0, climb: 1.6, drink: 0.8, scratch: 1.0, door: 0.4, outside: 0.8, window: 1.2, plant: 1.6, zoomies: 2.0, social: 1.0, sniff: 0.8, stretch: 0.4, meowAt: 0.6 },
    traits: { meowEvery: 22, personalSpace: 0, talkEvery: 18 }, lines: {},
  },
  puppy: {
    talks: false, name: 'Puppy', kind: 'dog', model: 'models/puppy.glb', pic: 'assets/pics/puppy.webp',
    clips: { idle: 'dog_idle', walk: 'Walking', run: 'Running', jump: 'wolf_jump_loop', sleep: 'dog_dog_squat', cute: 'dog_yaoweiba' }, attackClip: 'leopard_skill_feipu',
    yawFix: 0.71, fitHeight: 0.78, bones: { neck: 'neck2', head: 'head' }, collar: '#ff6b6b', scale: 1, speed: 1.1, jumpReach: 1.1,
    sounds: ['bark', 'bark', 'pant'],
    voice: { pitch: 0.9, rate: 1.0, meow: { hz: 300, slide: -120, dur: 0.16, vol: 0.12 } },
    weights: { wander: 1.6, nap: 0.8, climb: 0.4, drink: 1.0, scratch: 0.2, door: 0.8, outside: 1.6, window: 0.6, plant: 0.4, zoomies: 2.4, social: 1.6, sniff: 2.0, stretch: 0.6, meowAt: 0.6 },
    traits: { meowEvery: 26, personalSpace: 0, talkEvery: 20 }, lines: {},
  },
});
for (const [id, base, name, tint, glow] of [['ginger', 'lexie', 'Ginger', '#ffb36b', null], ['shadow', 'lavender', 'Shadow', '#4a4a58', null], ['snowy', 'lexie', 'Snowy', '#ffffff', '#9a9a9a']]) {
  const b = ANIMALS[base];
  ANIMALS[id] = { ...b, talks: false, name, rescue: true, tint, glow, pic: 'assets/pics/' + id + '.webp', crown: false, sounds: ['meow', 'purr', 'chirp'],
    voice: { pitch: b.voice.pitch, rate: b.voice.rate, meow: { ...b.voice.meow } }, lines: {}, group: undefined, spawn: undefined };
}
const ANIMAL_ORDER = Object.keys(ANIMALS);
const MAX_ROAMERS = 4;                 // most animals roaming at once (besides the player)
let activeId = ANIMALS[save.animal] ? save.animal : ANIMAL_ORDER[0];
const AC_ = () => ANIMALS[activeId];
// pick a line for an animal: her own words first, then the shared ones
function L(key, id = activeId) {
  const own = ANIMALS[id] && ANIMALS[id].lines[key];
  const list = own || LINES[key] || [''];
  return list[Math.floor(Math.random() * list.length)];
}

const CAT_SCALE = 1.35;
function makeAgent(pos) {
  return {
    root: new THREE.Group(), model: null, fix: null, mixer: null, actions: {}, current: null, bones: {}, material: null,
    pos, yaw: 0, vy: 0, grounded: true, state: 'idle', stateT: 0, speed: 0, zoomT: 0, radius: 0.32, baseScale: CAT_SCALE,
  };
}
const cat = makeAgent(new THREE.Vector3(-1.5, 0, 1.5));
cat.id = activeId;
scene.add(cat.root);
const collarGroup = new THREE.Group();
const accessories = { collar: null, crown: null, hat: null };

// Build a posed, animated body for an animal (generic for every entry in ANIMALS).
async function buildBody(id) {
  const cfg = ANIMALS[id];
  const g = await load(cfg.model);
  const m = SkeletonUtils.clone(g.scene);
  if (cfg.fitHeight) { const bb = new THREE.Box3().setFromObject(m), s = cfg.fitHeight / Math.max(0.01, bb.max.y - bb.min.y); m.scale.multiplyScalar(s); m.position.y = -bb.min.y * s; }
  const fix = new THREE.Group(); fix.rotation.y = cfg.yawFix || 0; fix.add(m);
  const model = new THREE.Group(); model.add(fix); model.scale.setScalar(cfg.scale);
  let material = null;
  m.traverse(n => {
    if (n.isMesh || n.isSkinnedMesh) {
      n.castShadow = true; n.frustumCulled = false;
      n.material = n.material.clone(); n.material.side = THREE.FrontSide;
      if (cfg.tint) n.material.color.multiply(new THREE.Color(cfg.tint));
      if (cfg.glow && n.material.emissive) { n.material.emissive.set(cfg.glow); }
      material = n.material;
    }
  });
  const mixer = new THREE.AnimationMixer(m);
  const actions = {};
  const byName = {}; for (const c of g.animations) byName[c.name] = c;
  for (const [key, name] of Object.entries(cfg.clips)) if (byName[name]) actions[key] = mixer.clipAction(byName[name]);
  // fallbacks so a missing clip never breaks anything
  if (!actions.idle) actions.idle = mixer.clipAction(g.animations[0]);
  for (const k of ['walk', 'run', 'jump']) if (!actions[k]) actions[k] = actions.walk || actions.idle;
  // sniff: a slice of another clip (Lavender's file may lack idle1 -> try idle2, else no sniff)
  if (cfg.sniff) {
    const srcA = actions[cfg.sniff.clip] || actions.idle1 || actions.idle2;
    if (srcA) {
      const src = srcA.getClip(), fps = 30;
      const to = Math.min(cfg.sniff.to, src.duration), from = Math.min(cfg.sniff.from, Math.max(0, to - 1));
      const sn = THREE.AnimationUtils.subclip(src, 'sniff', Math.round(from * fps), Math.round(to * fps), fps);
      if (sn.duration > 0.2) actions.sniff = mixer.clipAction(sn);
    }
  }
  for (const k of ['sleep', 'cute', 'sniff', 'idle1', 'idle2']) if (actions[k]) { actions[k].setLoop(k === 'sleep' ? THREE.LoopRepeat : THREE.LoopOnce); actions[k].clampWhenFinished = true; }
  // get up: the sleep clip played backwards
  if (actions.sleep) {
    const gu = actions.sleep.getClip().clone(); gu.name = 'getup';
    actions.getup = mixer.clipAction(gu); actions.getup.setLoop(THREE.LoopOnce); actions.getup.clampWhenFinished = true;
  }
  { const atk = (cfg.attackClip && byName[cfg.attackClip]) || findAttackClip(g.animations); if (atk) { actions.attack = mixer.clipAction(atk); actions.attack.setLoop(THREE.LoopOnce); actions.attack.clampWhenFinished = true; } }
  const bones = {}; m.traverse(n => { if (n.isBone) bones[n.name] = n; });
  return { id, cfg, model, mixer, actions, bones, material };
}
function attachBody(a, body) {
  if (a.model) a.root.remove(a.model);
  if (a.mixer) a.mixer.stopAllAction();
  a.id = body.id; a.cfg = body.cfg;
  a.model = body.model; a.mixer = body.mixer; a.actions = body.actions; a.bones = body.bones; a.material = body.material;
  a.baseScale = body.cfg.scale; a.current = null;
  a.root.add(a.model);
  if (a === cat && typeof SWIPE !== 'undefined') { SWIPE.t = 0; SWIPE.clip = false; SWIPE.dur = 0.42; SWIPE.legs = null; }
  playAnimOn(a, 'idle', 0);
}
async function loadPlayer(id) {
  const body = await buildBody(id);
  attachBody(cat, body);
  activeId = id; cat.id = id;
  if (!accessories.collar) buildAccessories();
  restoreLook();
  applyLook();
}
// kept for the old name
async function loadLuna() { return loadPlayer(activeId); }
function playAnimOn(a, name, fade = 0.18) {
  const next = a.actions[name];
  if (!next || a.current === next) return;
  next.reset().play();
  if (a.current && fade > 0) next.crossFadeFrom(a.current, fade, false);
  else if (a.current) a.current.stop();
  a.current = next; a._animName = name;
}
function playAnim(name, fade = 0.18) { playAnimOn(cat, name, fade); }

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
  if (humanRoleOn()) { collarGroup.visible = false; if (accessories.hat) accessories.hat.visible = false; return; }
  const bn = (cat.cfg && cat.cfg.bones) || { neck: 'head_01', head: 'head_02' };
  const h1 = cat.bones[bn.neck], h2 = cat.bones[bn.head];
  if (!h1 || !h2) { collarGroup.visible = false; if (accessories.hat) accessories.hat.visible = false; return; }
  collarGroup.visible = true; if (accessories.hat) accessories.hat.visible = true;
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
function restoreLook() {
  save.looks = save.looks || {};
  const l = save.looks[activeId] || { collar: AC_().collar || defaults.collar, hat: 'none', fur: 'none' };
  save.collar = l.collar; save.hat = l.hat; save.fur = l.fur;
}
function applyLook() {
  if (accessories.collar) accessories.collar.material.color.set(save.collar);
  if (accessories.crown) accessories.crown.visible = !!AC_().crown;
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
  const spots = [[-4.5, 1.8], [-0.5, -2.8], [2.8, 2.8], [5.8, -3.6], [3.4, 3.2], [-3.0, 9.5], [2.5, 8.0], [0, 13.5]];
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
  { id: 'nap', ico: '😴', need: 1 },
  { id: 'grass', ico: '🌿', need: 1 },
  { id: 'door', ico: '🚪', need: 1 },
  { id: 'zoomies', ico: '💨', need: 6 },
  // out in the big world (shown in the goal row while you are away from home)
  { id: 'explore', ico: '🗺️', need: 5, world: true },
  { id: 'yarn', ico: '🧶', need: 8, world: true },
  { id: 'fish', ico: '🎣', need: 3, world: true },
  { id: 'course', ico: '🏁', need: 1, world: true },
  { id: 'slide', ico: '🛝', need: 1, world: true },
];
const progress = {};
function goalDone(g) { return !!save.goals[g.id]; }
function addProgress(id, n = 1) {
  try { rwEvent(id, n); } catch (e) {}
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
  let away = false; try { away = W.isAway(); } catch (e) {}
  for (const g of GOALS) {
    if (!!g.world !== away) continue;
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
  noteSpoken(activeId, 'reward', 'reward'); say(all ? "Wow! You got all the stars! You're the best cat ever!" : L('reward'));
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
  nap: ["Time for a cozy nap.", "Purr... so sleepy."],
  scratch: ["Scratchy scratch!"],
  grass: ["Mmm, grass! Grass is a lifestyle!"],
  zoomStart: ["Zoomies! Follow the paw prints!"],
  jump: ["Boing!"],
  reward: ["Yay! You earned a star!", "Hooray! A shiny star!", "Great job!"],
  soon: ["Coming soon!"],
  knock: ["Oops! Down it goes!", "Hehe! Whoops!"],
  yarn: ["Yarn ball! Roll, roll!"],
  box: ["Shh! I'm hiding in the box!"],
  hang: ["Boing! Swinging plant!"],
  cabinet: ["What's inside? Let me peek!"],
  window: ["Look outside! Birds!"],
  bowl: ["Slurp, slurp! Yummy water!"],
  outside: ["The yard! I love it outside!"],
};
let captionT = 0;
// ---------------------------------------------------------------------------
// How chatty the cats are. Action events (knocking things over, scratching, pouncing,
// eating, napping, yarn, plant, box...) only sometimes get a spoken line; otherwise the
// cat just makes its usual sound effect. Tune everything here:
const TALK = {
  actionChance: 0.25,        // chance an action event gets a spoken line (player's cat)
  cooldown: 14,              // seconds between any two spoken lines from the player's cat
  npcFactor: 0.5,            // roaming cats talk this much as often as the player's cat (chance x0.5, waits x2)
  describeChance: 0.2,       // when an action does speak, chance it uses the describe-the-action line; otherwise a short reaction
  idleChance: 0.5,           // chance an idle "I'm bored" meow also says a line
  meowSoundChance: 0.5,      // when an action stays quiet, chance of a short meow sound instead of nothing
  importantGap: 4,           // hints still wait this long after the previous spoken line
};
const lastSpoke = {};        // cat id -> performance.now() of its last spoken line
const talkLog = [];          // debug: recent spoken lines
function spokeAgo(id) { return (performance.now() - (lastSpoke[id] ?? -1e9)) / 1000; }
function isRoamer(id) { return id !== activeId; }
function noteSpoken(id, text, kind) { lastSpoke[id] = performance.now(); talkLog.push([id, text, kind, +(performance.now() / 1000).toFixed(1)]); if (talkLog.length > 80) talkLog.shift(); }
// short reactions / meows per cat, used instead of lines that describe the action
const REACT = {
  luna: ['Meeoow! Look at me!', 'Hehe! Whoops!', 'Oops! Down it goes!'],
  lexie: ['Mew.', 'Purr...', 'Hehe... boop.', 'Hehe! Whoops!'],
  lavender: ["Mrrow! Let's play!", 'Zoomies! Wheee!', 'Hehe! Whoops!', 'Oops! Down it goes!'],
};
function actionMaySpeak(id) {
  const roam = isRoamer(id);
  const chance = TALK.actionChance * (roam ? TALK.npcFactor : 1);
  const cd = TALK.cooldown * (roam ? 1 / TALK.npcFactor : 1);
  return spokeAgo(id) >= cd && Math.random() < chance;
}
// an action happened: sometimes say a short reaction, otherwise a short meow sound or nothing
const EAT_KEYS = new Set(['grass', 'treat', 'bowl']);
let eatQuietUntil = 0;   // no idle meow for a few seconds after eating (grass leaves the cat in the 'sniff' pose)   // eating: only the eating sound, never a meow
function sayAction(key, id = activeId) {
  if (EAT_KEYS.has(key)) {
    eatQuietUntil = performance.now() + 4000;
    if (actionMaySpeak(id)) { const text = L(key, id); if (text) { noteSpoken(id, text, 'action'); say(text, id); return true; } }
    return false;
  }
  if (!actionMaySpeak(id)) {
    if (Math.random() < TALK.meowSoundChance && captionT <= 0) sfx.meow(id, isRoamer(id) ? 0.6 : 0.8);
    return false;
  }
  const pool = REACT[id] || REACT.luna;
  const text = Math.random() < TALK.describeChance ? L(key, id) : pool[Math.floor(Math.random() * pool.length)];
  noteSpoken(id, text, 'action');
  say(text, id);
  return true;
}
// ---------------------------------------------------------------------------
// say a line in an animal's voice. Real voice clips can be dropped in later:
// ANIMALS[id].voice.clips = { "line text": "file.mp3" } (files under voice.clipBase); otherwise built-in TTS.
let voiceAudio = null;
// ---------- one voice at a time: narrator first, cat chatter waits (dropped when older than 3 s) ----------
var VQ = { cur: null, q: [] };
VQ.busy = () => !!(VQ.cur && !VQ.cur.paused && !VQ.cur.ended);
VQ.start = (el) => { VQ.cur = el; try { el.play().catch(() => { if (VQ.cur === el) { VQ.cur = null; VQ.next(); } }); } catch (e) { VQ.cur = null; } };
VQ.next = () => {
  while (VQ.q.length) {
    const el = VQ.q.shift();
    if (el._dropped) continue;
    if (el._kind !== 'narr' && performance.now() - el._t > 3000) continue;
    VQ.start(el); return;
  }
};
VQ.stopAll = () => { for (const el of VQ.q) el._dropped = true; VQ.q.length = 0; if (VQ.cur) { const c = VQ.cur; VQ.cur = null; c._dropped = true; HTMLMediaElement.prototype.pause.call(c); } };
VQ.play = function (url, kind) {
  const el = new Audio(url); el._kind = kind; el._t = performance.now();
  const done = () => { if (VQ.cur === el) { VQ.cur = null; VQ.next(); } };
  el.pause = () => { el._dropped = true; HTMLMediaElement.prototype.pause.call(el); done(); };
  el.addEventListener('ended', done); el.addEventListener('error', done);
  if (!VQ.busy()) VQ.start(el);
  else if (kind === 'narr' && VQ.cur._kind !== 'narr') { const c = VQ.cur; VQ.cur = null; c._dropped = true; HTMLMediaElement.prototype.pause.call(c); for (const o of VQ.q) if (o._kind !== 'narr') o._t = performance.now(); VQ.start(el); }
  else if (kind === 'narr') VQ.q.unshift(el);
  else VQ.q.push(el);
  return el;
};
// Only animals with talks: true speak words. Everyone else makes an animal sound + an icon bubble.
function canTalk(id) { const c = ANIMALS[id]; return !!c && c.talks === true; }
function animalSound(id, kind = 'meow') {
  const cfg = ANIMALS[id] || {};
  const list = cfg.sounds && cfg.sounds.length ? cfg.sounds : ['meow', 'meow', 'purr', 'chirp'];
  const k = kind === 'auto' ? list[Math.floor(Math.random() * list.length)] : kind;
  if (k === 'purr') { try { catSfxPlay('purr', { vol: 0.7 }); } catch (e) {} }
  else if (k === 'chirp') { tone(900, 0.12, 'sine', 0.12, 500); }
  else if (k === 'bark') { tone(260, 0.08, 'square', 0.07, -120); tone(230, 0.1, 'square', 0.06, -90, 0.13); }
  else if (k === 'pant') { for (let i = 0; i < 4; i++) tone(700, 0.06, 'sawtooth', 0.025, -200, i * 0.12); }
  else sfx.meow(id, 0.9);
  return k;
}
function isPurrWordLine(text) { return /^\s*purr\b/i.test(String(text || '')); }
const SOUND_ICON = { meow: '💬', purr: '💗', chirp: '🎵', bark: '🐶', pant: '💨' };
// ---- Human roles (playable Animal Catcher / Police Officer): the player is a person, not a pet ----
function humanRoleOn() { try { return !!((window.__pc && window.__pc.on) || (window.__pol && window.__pol.on)); } catch (e) { return false; } }
window.__humanRoleOn = humanRoleOn;
function say(text, who = activeId) {
  if (who === activeId && humanRoleOn()) return;   // no cat voice lines / captions for a Catcher or Police Officer
  const cfg = ANIMALS[who] || AC_();
  if (!canTalk(who)) {
    const cap = document.getElementById('caption');
    const k = animalSound(who, 'auto');
    cap.innerHTML = '';
    if (cfg.pic) { const im = document.createElement('img'); im.src = cfg.pic; im.className = 'capPic'; im.alt = ''; cap.appendChild(im); }
    cap.appendChild(document.createTextNode(SOUND_ICON[k] || '💬'));
    cap.classList.remove('hidden'); captionT = 2.0;
    const a = who === activeId ? cat : npcs.find(n => n.id === who);
    if (a && typeof headBubble === 'function') headBubble(a, SOUND_ICON[k] || '💬');
    return;
  }
  const cap = document.getElementById('caption');
  cap.innerHTML = '';
  if (cfg.pic) { const im = document.createElement('img'); im.src = cfg.pic; im.className = 'capPic'; im.alt = ''; cap.appendChild(im); }
  cap.appendChild(document.createTextNode((cfg.voice && cfg.voice.captions && cfg.voice.captions[text]) || text));
  cap.classList.remove('hidden'); captionT = 3.0;
  if (isPurrWordLine(text)) { try { catSfxPlay('purr', { vol: 0.8, rate: CATSFX_PITCH[who] || 1 }); } catch (e) {} return; }   // a cat purrs for real instead of saying the word "purr"
  if (!save.voice || !save.sound) return;
  const v = cfg.voice || {};
  try { if (voiceAudio) { voiceAudio.pause(); voiceAudio = null; } } catch (e) {}
  const clip = v.clips && v.clips[text];
  if (clip) {
    try { if ('speechSynthesis' in window) speechSynthesis.cancel(); voiceAudio = VQ.play(v.clipBase + clip, 'cat'); return; } catch (e) {}
  }
  // no clip: the caption is shown silently (never the robotic browser voice)
}
function speakTTS(text, v) { return;   // robotic browser voice removed from normal play
  if (!('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = v.rate || 1.0; u.pitch = Math.min(2, v.pitch || 1.45); u.volume = 0.9;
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
// ---------- real recorded cat sounds (ElevenLabs SFX): claw swipes, real meows, real purrs ----------
// Played through the shared Web Audio context (decodeAudioData -> AudioBufferSourceNode) so they layer over
// the single <audio> music track on iOS Safari, follow the Sounds (SFX) mute, and stay audible over music.
const CATSFX = {
  base: 'assets/audio/sfx/',
  claw: ['claw-swipe-1.mp3', 'claw-swipe-2.mp3'],
  meow: ['cat-meow-1.mp3', 'cat-meow-2.mp3', 'cat-meow-3.mp3', 'cat-meow-4.mp3', 'cat-meow-5.mp3'],
  purr: ['cat-purr-1.mp3', 'cat-purr-2.mp3', 'cat-purr-3.mp3'],
  buf: {}, loading: null, last: {}, log: [],
};
// natural per-cat pitch so each sister sounds a little different
const CATSFX_PITCH = { luna: 1.0, lexie: 1.07, lavender: 1.12 };
function catSfxLoad() {
  const a = ac(); if (!a) return Promise.resolve();
  if (CATSFX.loading) return CATSFX.loading;
  const all = [...CATSFX.claw, ...CATSFX.meow, ...CATSFX.purr];
  CATSFX.loading = Promise.all(all.map(async f => {
    try {
      const r = await fetch(CATSFX.base + f + '?v=20261218h'); if (!r.ok) throw new Error('HTTP ' + r.status);
      const ab = await r.arrayBuffer();
      CATSFX.buf[f] = await new Promise((res, rej) => { const p = a.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); });
    } catch (e) { CATSFX.failed = (CATSFX.failed || 0) + 1; }
  }));
  return CATSFX.loading;
}
function catSfxPick(kind) {
  const list = CATSFX[kind]; let i = Math.floor(Math.random() * list.length);
  if (list.length > 1 && i === CATSFX.last[kind]) i = (i + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
  CATSFX.last[kind] = i; return list[i];
}
// returns the source node (or null). If the clip isn't decoded yet, loads it and plays once ready (unless stale).
function catSfxPlay(kind, { vol = 1, rate = 1, loop = false, file = null, onStart = null } = {}) {
  if (!save.sound) return null;
  const a = ac(); if (!a) return null;
  const f = file || catSfxPick(kind);
  const buf = CATSFX.buf[f];
  if (!buf) {
    const t0 = performance.now();
    catSfxLoad().then(() => { if (CATSFX.buf[f] && performance.now() - t0 < 1500) catSfxPlay(kind, { vol, rate, loop, file: f, onStart }); });
    return null;
  }
  const src = a.createBufferSource(); src.buffer = buf; src.loop = loop;
  src.playbackRate.value = rate * (0.96 + Math.random() * 0.08);
  const g = a.createGain(); g.gain.value = vol;
  src.connect(g).connect(a.destination); src.start();
  src._gain = g;
  CATSFX.log.push({ kind, file: f, t: +(performance.now() / 1000).toFixed(2), loop }); if (CATSFX.log.length > 60) CATSFX.log.shift();
  if (onStart) try { onStart(src); } catch (e) {}
  return src;
}
window.__CATSFX = CATSFX;
setTimeout(() => { try { catSfxLoad(); } catch (e) {} }, 1500);
const sfx = {
  meow(id = activeId, vol = 1) {   // real recorded cat meow (never a synth tone)
    if (id === activeId && humanRoleOn()) return;
    try { catSfxPlay('meow', { vol: Math.min(1, 0.8 * vol), rate: CATSFX_PITCH[id] || 1.0 }); } catch (e) {} },
  purr(vol = 1) { try { catSfxPlay('purr', { vol: Math.min(1, 0.75 * vol) }); } catch (e) {} },   // real cat purr
  pop() { tone(700, 0.12, 'sine', 0.18, 500); },
  clink() { tone(1400, 0.15, 'triangle', 0.12, -600); tone(500, 0.2, 'sine', 0.1, -200, 0.08); },
  boing(vol = 1) { tone(300, 0.25, 'sine', 0.14 * vol, 400); },
  scratch() { for (let i = 0; i < 4; i++) tone(900 + i * 60, 0.06, 'sawtooth', 0.04, -300, i * 0.08); },
  nibble() { for (let i = 0; i < 3; i++) tone(400, 0.07, 'square', 0.04, 0, i * 0.12); },
  door() { tone(500, 0.3, 'sine', 0.1, 200); },
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, 'triangle', 0.14, 0, i * 0.13)); },
  zoom() { tone(400, 0.3, 'sawtooth', 0.05, 600); },
  swoosh() { tone(900, 0.7, 'sine', 0.1, -700); tone(600, 0.8, 'triangle', 0.05, -400, 0.1); },
  coin() { tone(988, 0.08, 'square', 0.05); tone(1319, 0.16, 'square', 0.05, 0, 0.07); },
  splash() { for (let i = 0; i < 5; i++) tone(300 + Math.random() * 500, 0.1, 'sine', 0.06, -200, i * 0.04); },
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
  if (nap.on) wakeUp();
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
  if (nap.on) { wakeUp(); return; }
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
      lastJoyTap = now;   // (no hidden double-tap zoomies: speed only changes with the stick)
    }
  } else if (e.pointerId === camCtl.id) {
    camCtl.id = null;
    const quick = performance.now() - camCtl.t0 < 300 && camCtl.moved < 12;
    // (tap-to-move removed: tapping the world never moves the pet; only the joystick and keys do)
    // ease camera back behind Luna after a manual look
    camOrbitRelease = performance.now();
  }
}
touchzone.addEventListener('pointerup', zoneUp);
// stuck-joystick guards: release anywhere on the page, when the finger is gone, or when the app goes away
window.addEventListener('pointerup', e => { if (e.pointerId === joyId) zoneUp(e); else if (e.pointerId === camCtl.id) camCtl.id = null; }, true);
window.addEventListener('pointercancel', e => { if (e.pointerId === joyId) joyRelease(); if (e.pointerId === camCtl.id) camCtl.id = null; }, true);
touchzone.addEventListener('lostpointercapture', e => { if (e.pointerId === joyId) joyRelease(); if (e.pointerId === camCtl.id) camCtl.id = null; });
window.addEventListener('touchend', e => { if (joyId !== null && e.touches.length === 0) joyRelease(); }, { passive: true });
window.addEventListener('touchcancel', () => { if (joyId !== null) joyRelease(); }, { passive: true });
window.addEventListener('blur', () => { if (joyId !== null) joyRelease(); input.keys = {}; });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (joyId !== null) joyRelease(); input.keys = {}; } });
touchzone.addEventListener('pointercancel', e => { if (e.pointerId === joyId) joyRelease(); if (e.pointerId === camCtl.id) camCtl.id = null; });

window.addEventListener('keydown', e => {
  input.keys[e.code] = true;
  if (nap.on) wakeUp();
  if (e.repeat) return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.code === 'Space' && !e.repeat) doAction('jump');
  else if (e.code === 'KeyM') doAction('meow');
  else if (e.code === 'KeyE') doAction('action');
  
  if (e.code.startsWith('Arrow') || e.code.startsWith('Key')) clearTarget();
});
window.addEventListener('keyup', e => { input.keys[e.code] = false; });

document.querySelectorAll('.act').forEach(b => {
  b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); b.classList.add('pressed'); if (nap.on) { wakeUp(); return; } doAction(b.dataset.act); });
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
  if (humanRoleOn()) {
    // Catcher / Police: only human movement (jump) and world interactions (doors, props). No meow / claw / pet actions.
    if (a === 'meow' || a === 'claw' || a === 'zoomies') return;
    if (a === 'action') {
      const k = CTX_STABLE.kind;
      if (k === 'door') { if (interact.door && interact.door.target === 0) { interact.door.target = 1; try { sfx.door(); } catch (e) {} } return; }
      if (k === 'world') { try { doWorldThing(CTX_STABLE.obj); } catch (e) {} }
      return;
    }
  }
  if (a === 'meow') {
    cat.state = 'meow'; cat.stateT = cat.actions.cute ? 2.4 : 0.6;   // Act Cute while meowing
    sfx.meow(); try { rwEvent('meow'); } catch (e) {}
    try { if (npcLife) npcLife.onPlayerEvent('meow'); } catch (e) {}
    spawnHeart(cat.pos.x, 1.2, cat.pos.z, '💬');
    const nb = nearestNpc(1.1);
    if (nb && !(nearDoor() && interact.door.target === 0)) { boopNpc(nb); return; }
    if (nearDoor() && interact.door.target === 0) {
      interact.door.target = 1; sfx.door(); sayAction('doorOpen'); addProgress('door');
    }
    // Real recorded cat meow already played via sfx.meow() above — never speak the word "Meow!" redundantly
  } else if (a === 'jump') {
    wakeUp();
    cat.jumpPressAt = performance.now();
    if (!cat.grounded && typeof CA !== 'undefined') { if (CA.coyote > 0 && !cat.ride) { CA.coyote = 0; launchJump(); } else CA.buf = 0.18; }   // coyote time / jump buffer
    else if (cat.grounded && !(cat.crouchT > 0)) {
      cat.crouchT = 0.13;   // short crouch before takeoff
    }
  } else if (a === 'action') {
    doContext();
  } else if (a === 'zoomies') {
    startZoomiesBurst();
  }
}
function wakeUp() { if (nap.on) stopNap(); }

function startZoomiesBurst() {
  if (!playing) return;
  cat.zoomT = 3.0; sfx.zoom();
  try { if (npcLife) npcLife.onPlayerEvent('zoomies'); } catch (e) {}
  spawnHeart(cat.pos.x, 1.0, cat.pos.z, '💨');
  if (!zoomActive && !save.goals.zoomies) startZoomies();
}
// nearest jumpable furniture top within reach
function nearestPlatform() {
  // generous auto-assist: nearest climbable top that is higher than Luna and within a hop,
  // reachable with this jump (about 1.25 m up from where she stands). Lets kids chain jumps upward.
  let best = null, score = 1e9;
  const reachUp = AC_().jumpReach || 1.3;
  const seat = interact.couchSeat;
  for (const c of colliders) {
    if (!c.top || c.h < 0.1) continue;
    // from the floor the couch seat comes first; the backrest only from the seat
    if (c.kind === 'couchBack' && seat && cat.pos.y < seat.h - 0.1) continue;
    if (c.h <= cat.pos.y + 0.1) continue;
    if (c.h > cat.pos.y + reachUp) continue;
    const cx = THREE.MathUtils.clamp(cat.pos.x, c.x0 + 0.05, c.x1 - 0.05), cz = THREE.MathUtils.clamp(cat.pos.z, c.z0 + 0.05, c.z1 - 0.05);
    const d = dist2(cat.pos.x, cat.pos.z, cx, cz);
    if (d > 2.1) continue;
    // prefer something in front of Luna
    const fx = Math.sin(cat.yaw), fz = Math.cos(cat.yaw);
    const vx = cx - cat.pos.x, vz = cz - cat.pos.z;
    const ahead = d > 0.05 ? (vx * fx + vz * fz) / d : 1;
    const sc = d * 0.5 - ahead * 0.4 + (c.h - cat.pos.y) * 1.6;   // step up one level at a time
    if (sc < score) { score = sc; best = { x: cx, z: cz, h: c.h, d }; }
  }
  return best;
}
function launchJump() {
  window.__jumps = (window.__jumps || 0) + 1; try { if (playing) rwEvent('jumps'); } catch (e) {} if (performance.now() - (cat.jumpPressAt || -1e9) > 400) window.__autoJumps = (window.__autoJumps || 0) + 1;
  const f = nearestPlatform();
  const need = f ? (f.h - cat.pos.y) : 0;
  // smooth arc: enough height to clear the target with a little room
  cat.vy = Math.max(4.6, Math.sqrt(2 * 12 * (need + 0.35)));
  cat.vy = Math.min(cat.vy, 7.0);
  cat.grounded = false;
  cat.airT = 0;
  sfx.boing();
  if (f) {
  cat.landOn = f ? f.h : null;   // land on the platform the assist picked, even if a higher platform overlaps it
    const d = f.d;
  }
}   // no jump magnet: a jump goes straight up plus whatever the stick is pushing
function scratchMarks() {
  const b = interact.couch.userData.box;
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.025, 0.35), new THREE.MeshBasicMaterial({ color: '#8e9bb8' }));
    m.position.set(THREE.MathUtils.clamp(cat.pos.x, b.min.x + 0.2, b.max.x - 0.2) + (i - 1) * 0.08, 0.42, b.max.z + 0.005);
    scene.add(m);
  }
}
function eatGrass(g) {
  sniff();
  if (cat.state !== 'sniff') { cat.state = 'eat'; cat.stateT = 1.4; }
  sfx.nibble(); sayAction('grass');
  g.eaten++;
  spawnHeart(g.x, 0.6, g.z, '🌿');
  addProgress('grass');
  try { rwGrassEaten(g); } catch (e) {}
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
  const wc = W.context(cat); if (wc) return ['world', wc];
  const exNear = nearestExtra();
  if (exNear && (exNear[0].kind === 'bowl' || exNear[0].kind === 'hang') && exNear[1] < 1.0) return ['x_' + exNear[0].kind, exNear[0]];
  if (nearCouch() && !(interact.couchSeat && cat.pos.y >= interact.couchSeat.h - 0.2)) return ['couch', null];
  if (gr) return ['grass', gr];
  const cup = cups.find(c => {
    if (c.state !== 'up') return false;
    const b = c.table; const ex = THREE.MathUtils.clamp(cat.pos.x, b.min.x, b.max.x), ez = THREE.MathUtils.clamp(cat.pos.z, b.min.z, b.max.z);
    return dist2(cat.pos.x, cat.pos.z, ex, ez) < 1.2 || (cat.pos.y > b.max.y - 0.2 && dist2(cat.pos.x, cat.pos.z, c.x, c.z) < 1.2);
  });
  if (cup) return ['cup', cup];
  if (mouse.obj && mouse.respawn <= 0 && dist2(cat.pos.x, cat.pos.z, mouse.x, mouse.z) < 1.6) return ['mouse', mouse];
  const fr = nearestNpc(0.85);
  if (fr) return ['friend', fr];
  const ns = nearestNapSpot();
  if (ns && ns.id === 'cubby' && cat.pos.y < 0.3) return ['nap', ns];   // cubby hide/nap beats nearby treats
  const tr = nearestOf(treats, 1.4, t => !t.taken);
  if (tr) return ['treat', tr];
  if (ns) return ['nap', ns];
  const ex = nearestExtra();
  if (ex) return ['x_' + ex[0].kind, ex[0]];
  return ['pounce', null];
}
const CTX_ICON = { friend: ['💞', '🐾'], door: ['🚪', '😺'], couch: ['🛋️', '🐾'], grass: ['🌿', '😋'], cup: ['🥤', '🐾'], treat: ['🐟', '😋'], mouse: ['🐭', '🐆'], pounce: ['🐾', '✨'], nap: ['😴', '💤'], x_knock: ['📚', '🐾'], x_yarn: ['🧶', '🐾'], x_box: ['📦', '🙈'], x_hang: ['🪴', '🐾'], x_cabinet: ['🗄️', '👀'], x_window: ['🪟', '🐦'], x_bowl: ['🥣', '💧'], x_scratchPost: ['🪵', '🐾'], x_scratchChair: ['🪑', '🐾'] };
const glowRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 32), new THREE.MeshBasicMaterial({ color: '#fff27a', transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
glowRing.rotation.x = -Math.PI / 2; glowRing.visible = false; scene.add(glowRing);
const HINT_LINES = { friend: "Boop your sister!", door: "Meow at the door and it will open!", couch: "Scratch, scratch! Try the couch!", grass: "Yummy grass! Want a nibble?", cup: "Can you knock the cup down?", treat: "Ooh, a treat!", mouse: "Look, a toy mouse!", nap: "Nap time? Curl up and sleep!", x_knock: "Knock it down!", x_yarn: "Bat the yarn ball!", x_box: "Hide in the box!", x_hang: "Bat the swinging plant!", x_cabinet: "Open it and peek!", x_window: "Look out the window!", x_bowl: "Slurp some water!", x_scratchPost: "Scratch, scratch!", x_scratchChair: "Scratch, scratch!" };
// stable context: a new icon must be the candidate for a short moment before it replaces the old one,
// and while airborne the button keeps showing what it showed on the ground (no flicker while jumping / falling)
const CTX_STABLE = { kind: 'pounce', obj: null, cand: null, t: 0 };
function stableContext(dt) {
  const [kind, obj] = findContext();
  if (!cat.grounded) return [CTX_STABLE.kind, CTX_STABLE.obj];
  if (kind === CTX_STABLE.kind) { CTX_STABLE.obj = obj; CTX_STABLE.cand = null; CTX_STABLE.t = 0; return [kind, obj]; }
  if (CTX_STABLE.cand !== kind) { CTX_STABLE.cand = kind; CTX_STABLE.t = 0; }
  CTX_STABLE.t += dt;
  if (CTX_STABLE.t >= 0.18 || kind === 'pounce' && CTX_STABLE.t >= 0.3) { CTX_STABLE.kind = kind; CTX_STABLE.obj = obj; CTX_STABLE.cand = null; CTX_STABLE.t = 0; }
  return [CTX_STABLE.kind, CTX_STABLE.obj];
}
function updateContext(dt = 0.016) {
  const [kind, obj] = stableContext(dt);
  ctxKind = kind; ctxObj = obj;
  const [ico, fx] = kind === 'world' ? [obj.ico, obj.fx] : CTX_ICON[kind];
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
  else if (kind === 'friend') { gx = obj.pos.x; gz = obj.pos.z; gy = obj.pos.y + 0.03; }
  else if (kind === 'nap') { gx = obj.x; gz = obj.z; gy = obj.h + 0.03; }
  else if (kind === 'world') { gx = obj.x; gz = obj.z; gy = (obj.y || 0) + 0.03; }
  else if (kind.startsWith('x_')) { gx = obj.kind === 'yarn' ? yarn.obj.position.x : obj.x; gz = obj.kind === 'yarn' ? yarn.obj.position.z : obj.z; gy = Math.max(0.03, (obj.y || 0) + 0.02); }
  glowRing.visible = gx !== null;
  if (gx !== null) { glowRing.position.set(gx, gy, gz); const s = 1 + Math.sin(performance.now() / 180) * 0.12; glowRing.scale.setScalar(s); }
  // short voice hint when a new thing comes near (not too often)
  hintT -= dt;
  if (kind !== lastHintKind) {
    if (!humanRoleOn() && kind !== 'pounce' && kind !== 'world' && hintT <= 0 && captionT <= 0 && spokeAgo(activeId) >= TALK.importantGap) { noteSpoken(activeId, HINT_LINES[kind], 'hint'); say(HINT_LINES[kind]); hintT = 8; }
    lastHintKind = kind;
  }
}
function doContext() {
  const kind = CTX_STABLE.kind, obj = CTX_STABLE.obj;
  if (kind === 'door') { doAction('meow'); return; }
  if (kind === 'world') { doWorldThing(obj); return; }
  if (kind === 'friend') { boopNpc(obj); return; }
  if (kind === 'nap') { startNap(obj); return; }
  if (kind.startsWith('x_')) { doExtra(obj); return; }
  if (kind === 'couch') { cat.state = 'scratch'; cat.stateT = 0.9; sfx.scratch(); addProgress('couch'); sayAction('couch'); scratchMarks(); return; }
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
  sayAction('zoomStart');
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
function groundHeight(x, z, y = cat.pos.y) {
  const fw = W.waterAt && y < 0.75 && y > -0.2 ? W.waterAt(x, z) : null;
  // highest top surface at or just above the feet (so stacked shelves work)
  let h = 0;
  for (const c of colliders) if (c.top && c.h <= y + (cat.grounded ? 0.05 : 0.2) && c.h <= ((!cat.grounded && cat.landOn != null) ? cat.landOn + 0.05 : 1e9) && x > c.x0 - 0.05 && x < c.x1 + 0.05 && z > c.z0 - 0.05 && z < c.z1 + 0.05) h = Math.max(h, c.h);
  if (W.inStruct(x, z)) h = Math.max(h, W.groundAt(x, z, y, !cat.grounded && cat.vy < 0.5));
  if (fw && fw.kind === 'fountain') h = Math.max(h, 0.6);
  return h;
}
const fountainWalkIn = c => c.kind === 'fountain';   // town fountain: cats & catchers can step in and splash
function blocked(x, z, y) {
  const r = cat.radius;
  for (const c of colliders) {
    if (fountainWalkIn(c)) continue;
    if (c.door && interact.door.open > 0.35) continue;
    if (c.top && y >= c.h - (cat.grounded ? 0.05 : 0.12)) continue;       // standing on it (walking only smooths bumps under 5 cm)
    if (c.top && !cat.grounded && cat.landOn != null && c.h <= cat.landOn + 0.08) continue;   // climbing onto the chosen platform
    if (c.top && !cat.grounded && c.h <= y + 0.1) continue;  // already above it: can come down onto it
    if (!c.top && y >= c.h && !c.wall && !c.door) continue;
    if (c.hollow && y > 0.3) continue;             // inside open shelves, standing on a shelf level
    if (x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r) return true;
  }
  if (W.blockAt(x, z, y, r)) return true;   // world: houses, trees, big cat trees, edges
  return false;
}

// ---- collision helpers shared by the player and the roaming cats ----
const COLLIDE = {
  catGap: 0.56,          // smallest distance between two cats' centres (cat-to-cat collision)
  unstuckAfter: 1.0,     // seconds overlapping a solid / unable to move before a cat is nudged out
  pushStep: 0.06,
};
function solidAt(x, z, y, r, who) {
  for (const c of colliders) {
    if (fountainWalkIn(c)) continue;
    if (c.door && (interact.door.open > 0.6 || who !== cat)) continue;
    if (c.top && y >= c.h - 0.12) continue;
    if (!c.top && y >= c.h && !c.wall && !c.door) continue;
    if (c.hollow && y > 0.3) continue;
    if (x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r) return c;
  }
  if (W.blockAt(x, z, y, r)) return { edge: true };
  return null;
}
function inCubby(a) { const c = interact.catTreeCubby; return !!c && a.pos.y < 0.05 && dist2(a.pos.x, a.pos.z, c.x, c.z) < 0.45; }
// nearest free floor/platform spot around (x,z): search outward in gentle rings (never teleport across the yard)
function nearestFree(x, z, y, r, who) {
  const maxRad = who === cat ? 0.45 : 0.75;   // gentle local nudge only for both player and sisters
  for (let rad = 0.15; rad <= maxRad; rad += 0.15) {
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2, nx = x + Math.cos(a) * rad, nz = z + Math.sin(a) * rad;
      if (!solidAt(nx, nz, y, r, who)) return { x: nx, z: nz };
    }
  }
  return null;
}
const unstuckCount = { player: 0, npc: 0 };
function unstuck(a, dt, r, isPlayer, dtRaw = dt) {
  dt = Math.min(0.25, Math.max(dt, dtRaw));   // real seconds, even when frames are slow
  if (a.hop || inCubby(a) || (isPlayer && (a.ride || a.caught || (nap.on && nap.settle <= 0)))) { a.stuckT = 0; return; }
  const inside = !!solidAt(a.pos.x, a.pos.z, a.pos.y, r * 0.6, a);
  const trying = isPlayer ? (Math.abs(input.x) + Math.abs(input.y) > 0.1 || !!moveTarget.on) : (a.phase === 'go');
  const moved = a._lx == null ? 1 : Math.hypot(a.pos.x - a._lx, a.pos.z - a._lz);
  a._lx = a.pos.x; a._lz = a.pos.z;
  // wedge: pushing / heading somewhere but hardly moving (between furniture, in corners)
  const wedgeAfter = isPlayer ? 1e9 : 2.0;   // player wedges: sideways slide in updateCat
  if (inside) a.stuckT = (a.stuckT || 0) + dt;
  else if (trying && moved < 0.004 && a.grounded !== false && a.phase !== 'do') a.stuckT = (a.stuckT || 0) + dt;
  else a.stuckT = 0;
  if ((a.stuckT || 0) < (inside ? COLLIDE.unstuckAfter : wedgeAfter)) return;
  if (isPlayer && !inside) return;   // player: only rescue when literally inside a solid, never when pushing a wall
  a.stuckT = 0;
  // inside a solid: if we are standing on top of something, stay on top; otherwise step out to the nearest free spot
  const top = groundHeightFor(a, a.pos.x, a.pos.z);
  if (!isPlayer && inside && top > 0.05 && a.pos.y < top - 0.05 && top - a.pos.y < 0.9) { a.pos.y = top; unstuckCount[isPlayer ? 'player' : 'npc']++; return; }
  // Search at the cat's current floor height first so elevated cats on a porch/floor never snap down to yard grass
  const searchY = Math.max(0, a.pos.y);
  const f = nearestFree(a.pos.x, a.pos.z, searchY, r, a) || (searchY <= 0.15 ? nearestFree(a.pos.x, a.pos.z, 0, r, a) : null);
  if (f) {
    const newGh = Math.max(0, groundHeightFor(a, f.x, f.z));
    // Never drop an elevated cat straight off a porch/floor onto the yard via unstuck
    if (searchY <= 0.2 || Math.abs(newGh - searchY) <= 0.45) {
      a.pos.x = f.x; a.pos.z = f.z;
      a.pos.y = newGh > a.pos.y ? a.pos.y : newGh;
      unstuckCount[isPlayer ? 'player' : 'npc']++;
    }
  }
  if (!isPlayer && a.task && !a.social) { a.phase = 'think'; a.task = null; a.t = 0.5; }
  if (!isPlayer) { a.socStuck = 0; a.stuck = 0; }
}
function groundHeightFor(a, x, z) {
  let h = 0;
  for (const c of colliders) if (c.top && c.h <= a.pos.y + 0.25 && x > c.x0 - 0.05 && x < c.x1 + 0.05 && z > c.z0 - 0.05 && z < c.z1 + 0.05) h = Math.max(h, c.h);
  if (W.inStruct(x, z)) h = Math.max(h, W.groundAt(x, z, a.pos.y));
  return h;
}
// cats push each other apart instead of walking through each other
function separateCats() {
  // Unified solid animal-to-animal separation: player cat, sisters (npcs), and all roaming street animals (ROAM.list)
  const items = [];
  if (cat && cat.model && !cat.caught && !cat.ride && cat.grounded) {
    items.push({ kind: 'player', obj: cat, x: cat.pos.x, z: cat.pos.z, y: cat.pos.y, r: 0.29, sleep: !!nap.on });
  }
  for (const n of npcs) {
    if (!n || !n.model || !n.pos || n.hop || n.acHeld) continue;
    if (n.root && !n.root.visible) continue;
    const sl = !!(n.task && n.task.pose === 'sleep' && n.phase === 'do');
    items.push({ kind: 'npc', obj: n, x: n.pos.x, z: n.pos.z, y: n.pos.y, r: 0.29, sleep: sl });
  }
  if (typeof ROAM !== 'undefined' && ROAM && ROAM.list) {
    for (const a of ROAM.list) {
      if (!a || !a.ag || !a.ag.root || !a.ag.root.visible) continue;
      if (a.state === 'caged' || a.state === 'carried') continue;
      items.push({ kind: 'roam', obj: a, x: a.x, z: a.z, y: a.ag.root.position.y || 0, r: 0.28, sleep: false });
    }
  }
  if (typeof MISO !== 'undefined' && MISO && MISO.ready && MISO.root && MISO.root.visible) {
    items.push({ kind: 'miso', obj: MISO, x: MISO.x, z: MISO.z, y: MISO.root.position.y || 0, r: 0.27, sleep: false });
  }
  if (typeof REX !== 'undefined' && REX && REX.ready && REX.root && REX.root.visible) {
    items.push({ kind: 'rex', obj: REX, x: REX.x, z: REX.z, y: REX.root.position.y || 0, r: 0.36, sleep: false });
  }
  const applyMove = (it, nx, nz) => {
    if (it.kind === 'player') {
      if (solidAt(nx, nz, cat.pos.y, cat.radius, cat)) return false;
      cat.pos.x = nx; cat.pos.z = nz; it.x = nx; it.z = nz;
      if (cat.root) cat.root.position.copy(cat.pos);
      return true;
    }
    if (it.kind === 'npc') {
      const o = it.obj;
      if (solidAt(nx, nz, o.pos.y, 0.24, o)) return false;
      const dxm = nx - o.pos.x, dzm = nz - o.pos.z, md = Math.hypot(dxm, dzm);
      o.pos.x = nx; o.pos.z = nz; it.x = nx; it.z = nz;
      if (md > 0.008) {
        if (o.phase !== 'go') {
          let da = Math.atan2(dxm, dzm) - o.yaw;
          while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
          o.yaw += da * 0.35;
        }
        if (o.actions && o.current !== o.actions.walk && o.current !== o.actions.run && o.current !== o.actions.jump) playAnimOn(o, 'walk', 0.15);
      }
      if (o.root) { o.root.position.copy(o.pos); o.root.rotation.y = o.yaw; }
      return true;
    }
    if (it.kind === 'miso') {
      const m = it.obj;
      if (!freeAt(nx, nz, 0.27) || W.inHome(nx, nz)) return false;
      m.x = nx; m.z = nz; it.x = nx; it.z = nz;
      return true;
    }
    if (it.kind === 'rex') {
      const m = it.obj;
      if (!freeAt(nx, nz, 0.34) || W.inHome(nx, nz)) return false;
      m.x = nx; m.z = nz; it.x = nx; it.z = nz;
      return true;
    }
    // roaming animal
    const a = it.obj;
    if (!freeAt(nx, nz, 0.28) || W.inHome(nx, nz) || (typeof roamOtherBuilding === 'function' && roamOtherBuilding(nx, nz))) return false;
    setAnimalPos(a, nx, nz); it.x = nx; it.z = nz;
    return true;
  };
  const slidePlayer = (it, ux, uz, amt) => {
    if (applyMove(it, it.x + ux * amt, it.z + uz * amt)) return true;
    // gentle tangential slide around the other animal so player never gets wedged in doorways
    const tx = -uz, tz = ux;
    if (applyMove(it, it.x + (ux * 0.5 + tx * 0.85) * amt, it.z + (uz * 0.5 + tz * 0.85) * amt)) return true;
    if (applyMove(it, it.x + (ux * 0.5 - tx * 0.85) * amt, it.z + (uz * 0.5 - tz * 0.85) * amt)) return true;
    if (applyMove(it, it.x + tx * amt, it.z + tz * amt)) return true;
    if (applyMove(it, it.x - tx * amt, it.z - tz * amt)) return true;
    return false;
  };
  // Two gentle passes keep multi-animal clusters cleanly separated without jitter
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const A = items[i], B = items[j];
      if (Math.abs(A.y - B.y) > 0.45) continue;
      let dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz);
      const buddy = (A.kind !== 'roam' && B.kind !== 'roam') && (A.obj.buddy === B.obj || B.obj.buddy === A.obj);
      const gap = buddy ? Math.max(0.42, (A.r + B.r) * 0.76) : (A.r + B.r);
      if (d >= gap) continue;
      if (d < 1e-4) { dx = 1; dz = 0; d = 1; }
      const ux = dx / d, uz = dz / d, ov = (gap - d) + 0.004;
      const aIsP = A.kind === 'player', bIsP = B.kind === 'player';
      if (aIsP || bIsP) {
        const P = aIsP ? A : B, O = aIsP ? B : A;
        const sgn = aIsP ? -1 : 1; // direction pushing P away from O
        const pMoving = (cat.actSpeed || 0) > 0.05 || (cat.speed || 0) > 0.05;
        if (O.sleep) {
          slidePlayer(P, sgn * ux, sgn * uz, ov);
        } else if (pMoving) {
          // Player walking into another animal: strong solid contact (player stops/slides smoothly, other nudges slightly)
          const oMoved = applyMove(O, O.x - sgn * ux * ov * 0.25, O.z - sgn * uz * ov * 0.25);
          const rem = oMoved ? ov * 0.75 : ov;
          slidePlayer(P, sgn * ux, sgn * uz, rem);
        } else {
          // Player standing still: let the approaching animal step aside; only nudge player if other is pinned against a wall
          const oMoved = applyMove(O, O.x - sgn * ux * ov, O.z - sgn * uz * ov);
          if (!oMoved && d < gap * 0.85) slidePlayer(P, sgn * ux, sgn * uz, ov);
        }
      } else {
        const wa = A.sleep ? 0 : (B.sleep ? 1 : 0.5);
        const wb = B.sleep ? 0 : (A.sleep ? 1 : 0.5);
        const aOk = wa ? applyMove(A, A.x - ux * ov * wa, A.z - uz * ov * wa) : false;
        const bOk = wb ? applyMove(B, B.x + ux * ov * wb, B.z + uz * ov * wb) : false;
        if (!aOk && wb) applyMove(B, B.x + ux * ov * (1 - wb), B.z + uz * ov * (1 - wb));
        if (!bOk && wa) applyMove(A, A.x - ux * ov * (1 - wa), A.z - uz * ov * (1 - wa));
      }
    }
  }
}

// ---- hard house boundary: a cat inside a house can only leave through an OPEN doorway ----
const _houseSide = new WeakMap(), _bldgSide = new WeakMap();
function clearClampSides(a) { try { _houseSide.delete(a); _bldgSide.delete(a); } catch (e) {} }
function houseClampOne(a, r) {
  if (!a || !a.pos || a.ride) return;
  if (a === cat && (cat.caught || (typeof CATCH !== 'undefined' && (CATCH.held || CATCH.inCage)))) { _houseSide.delete(a); return; }
  const x = a.pos.x, z = a.pos.z, m = r + 0.02;
  // main home room: x -HX..HX, z ZB..ZF, front door at x 0
  if (z > ZB - 1.2 && z < ZF + 1.2 && x > -HX - 1.2 && x < HX + 1.2) {
    let side = _houseSide.get(a);
    const insideNow = x > -HX && x < HX && z > ZB && z < ZF;
    if (side === undefined) side = insideNow ? 'in' : 'out';
    if (side === 'in') {
      const doorOpen = interact.door && interact.door.open > 0.35;
      const inDoor = Math.abs(x) < 0.95 - r * 0.5;
      let nx = Math.max(-HX + m, Math.min(HX - m, x)), nz = Math.max(ZB + m, z);
      if (!(doorOpen && inDoor)) nz = Math.min(ZF - m, nz);
      else if (z > ZF + 0.6) side = 'out';
      if (nx !== x || nz !== z) { a.pos.x = nx; a.pos.z = nz; }
      if (side === 'in' && !(a.pos.x > -HX && a.pos.x < HX && a.pos.z > ZB && a.pos.z < ZF)) side = 'out';
    } else {
      // outside: may enter only through the open front door; never through back / side walls
      const doorOpen = interact.door && interact.door.open > 0.35;
      if (insideNow) {
        const viaDoor = doorOpen && Math.abs(x) < 0.95 && z > 0;
        if (viaDoor) side = 'in';
        else {
          // pushed/landed inside through a wall: put back on the outside of the nearest outer wall
          const dBack = z - ZB, dLeft = x + HX, dRight = HX - x, dFront = ZF - z;
          const mn = Math.min(dBack, dLeft, dRight, dFront);
          if (mn === dBack) a.pos.z = ZB - m; else if (mn === dLeft) a.pos.x = -HX - m; else if (mn === dRight) a.pos.x = HX + m; else a.pos.z = ZF + m;
        }
      }
    }
    _houseSide.set(a, side);
  } else _houseSide.delete(a);
}
function houseClampBuildings(a, r) {
  if (!W.buildings || a.ride) return;
  if (a === cat && (cat.caught || (typeof CATCH !== 'undefined' && (CATCH.held || CATCH.inCage)))) { _bldgSide.delete(a); return; }
  const x = a.pos.x, z = a.pos.z, m = r + 0.02;
  let st = _bldgSide.get(a);
  const b = W.buildings.find(b => x > b.x0 - 1.0 && x < b.x1 + 1.0 && z > b.z0 - 1.0 && z < b.z1 + 1.0);
  if (!b) { if (st && st.b) _bldgSide.delete(a); return; }
  const inside = x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1;
  if (!st || st.b !== b) st = { b, in: inside };
  const doorOpen = b.open > 0.35, inDoor = Math.abs(x - b.door.x) < 1.15 - r * 0.5;
  if (st.in) {
    const nx = Math.max(b.x0 + m, Math.min(b.x1 - m, x)), nz = Math.max(b.z0 + m, z);
    let nz2 = nz;
    if (!(doorOpen && inDoor)) nz2 = Math.min(b.z1 - m, nz);
    if (nx !== x || nz2 !== z) { a.pos.x = nx; a.pos.z = nz2; }
    if (a.pos.z > b.z1) st.in = false;
  } else if (inside) {
    if (doorOpen && Math.abs(x - b.door.x) < 1.15 && z > (b.z0 + b.z1) / 2) st.in = true;
    else {
      const dB = z - b.z0, dL = x - b.x0, dR = b.x1 - x, dF = b.z1 - z, mn = Math.min(dB, dL, dR, dF);
      if (mn === dB) a.pos.z = b.z0 - m; else if (mn === dL) a.pos.x = b.x0 - m; else if (mn === dR) a.pos.x = b.x1 + m; else a.pos.z = b.z1 + m;
    }
  }
  _bldgSide.set(a, st);
}
function houseClamp() {
  if (cat.caught || (cat.ride && cat.ride.pc)) return;
  houseClampOne(cat, cat.radius); houseClampBuildings(cat, cat.radius);
  for (const n of npcs) { if (!n.pos || n.hop || n.acHeld) continue; houseClampOne(n, 0.26); houseClampBuildings(n, 0.26); }
}

const camOffset = new THREE.Vector3();
let runHeldT = 0;
let lastPx = 0, lastPz = 0;
let stuckT = 0;
let wasOutside = false;
const _ucCam = new THREE.Vector3(), _ucRight = new THREE.Vector3(), _ucMove = new THREE.Vector3();
function updateCat(dt) {
  if (cat.ride) {
    const r = W.updateRide(cat, dt);
    cat.root.position.copy(cat.pos); cat.root.rotation.y = cat.yaw; playAnim('jump'); cat.grounded = false; cat.vy = 0;
    if (Math.random() < dt * 6) spawnHeart(cat.pos.x, cat.pos.y + 0.6, cat.pos.z, '💨');
    if (r === 'done') { cat.grounded = false; cat.vy = 1.5; addProgress('slide'); sfx.boing(); }
    return;
  }
  if (false) { const sl = W.slideNear(cat); if (sl && Math.hypot(cat.pos.x - sl.start.x, cat.pos.z - sl.start.z) < 0.5) { W.startRide(cat, sl); sfx.swoosh(); moveTarget.on = false; return; } }
  if (nap.on && nap.settle <= 0) { input.x = 0; input.y = 0; }
  const k = keyAxis();
  let ix = input.x + k.x, iy = input.y + k.y;
  let mag = Math.min(1, Math.hypot(ix, iy));
  // camera-relative direction (camera looks toward -z, plus optional right-side orbit)
  const camDir = _ucCam; camera.getWorldDirection(camDir); camDir.y = 0; camDir.normalize();
  const right = _ucRight.set(-camDir.z, 0, camDir.x);
  const move = _ucMove.set(0, 0, 0).addScaledVector(right, ix).addScaledVector(camDir, -iy);
  if (move.lengthSq() > 0) move.normalize();
  if (window.__drive) { move.set(window.__drive.x, 0, window.__drive.z).normalize(); mag = 1; }   // test hook: world-space stick

  // tap-to-move: walk to the tapped spot, stop when close or blocked for a while
  moveTarget.on = false;   // no auto-walking of any kind
  if (false) {
    const dx = moveTarget.x - cat.pos.x, dz = moveTarget.z - cat.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.3) moveTarget.on = false;
    else { move.set(dx / d, 0, dz / d); mag = d < 1.2 ? 0.6 : 0.8; }
  }

  const spd = AC_().speed || 1;
  let speed = 2.3 * mag * spd;
  if (mag > 0.8) speed = 3.6 * mag * spd;          // push far = auto-run
  // long run = zoomies
  if (false) { runHeldT += dt; if (runHeldT > 1.6 && cat.zoomT <= 0) { startZoomiesBurst(); runHeldT = -4; } }
  else runHeldT = Math.max(0, runHeldT - dt * 2);
  if (runHeldT < 0) runHeldT += dt;
  if (cat.zoomT > 0 && mag > 0.05) speed = 5.4 * spd;
  if (cat.state === 'scratch' || cat.state === 'eat' || cat.state === 'meow') speed *= 0.2;
  if (W.waterAt && cat.grounded && W.waterAt(cat.pos.x, cat.pos.z)) speed *= 0.82;   // gentle wading speed in water

  // jump assist: glide toward the furniture top while in the air
  cat.assist = null; cat.glide = null;

  if (cat.dodgeCd > 0) cat.dodgeCd = Math.max(0, cat.dodgeCd - dt);
  if (cat.dodgeT > 0) cat.dodgeT = Math.max(0, cat.dodgeT - dt);
  if (cat.dodge) {
    cat.dodge.t -= dt;
    const dnx = cat.pos.x + cat.dodge.vx * dt, dnz = cat.pos.z + cat.dodge.vz * dt;
    if (!blocked(dnx, cat.pos.z, cat.pos.y)) cat.pos.x = dnx;
    if (!blocked(cat.pos.x, dnz, cat.pos.y)) cat.pos.z = dnz;
    if (cat.dodge.t <= 0) cat.dodge = null;
  }
  const ox = cat.pos.x, oz = cat.pos.z;
  const nx = cat.pos.x + move.x * speed * dt, nz = cat.pos.z + move.z * speed * dt;
  const bx = blocked(nx, cat.pos.z, cat.pos.y), bz = blocked(cat.pos.x, nz, cat.pos.y);
  if (!bx) cat.pos.x = nx;
  if (!bz) cat.pos.z = nz;
  if (bx && bz && speed > 0.1) {
    // corner: slide along whichever axis is free for a smaller step
    for (const k of [0.6, 0.35]) {
      const sx = cat.pos.x + move.x * speed * dt * k, sz = cat.pos.z + move.z * speed * dt * k;
      if (!blocked(sx, cat.pos.z, cat.pos.y)) { cat.pos.x = sx; break; }
      if (!blocked(cat.pos.x, sz, cat.pos.y)) { cat.pos.z = sz; break; }
    }
  }
  const actual = Math.hypot(cat.pos.x - ox, cat.pos.z - oz) / Math.max(dt, 1e-3);
  cat.actSpeed = (cat.actSpeed || 0) + (actual - (cat.actSpeed || 0)) * Math.min(1, dt * 12);
  if (move.lengthSq() > 0 && speed > 0.1) {
    const target = Math.atan2(move.x, move.z);
    let d = target - cat.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    cat.yaw += d * Math.min(1, dt * 12);
  }
  cat.speed = speed;
  if (moveTarget.on) { if (Math.hypot(cat.pos.x - lastPx, cat.pos.z - lastPz) < speed * dt * 0.25) stuckT += dt; else stuckT = 0; if (stuckT > 0.7) { moveTarget.on = false; stuckT = 0; } }
  lastPx = cat.pos.x; lastPz = cat.pos.z;

  // crouch, then take off
  if (cat.crouchT > 0) {
    cat.crouchT -= dt;
    if (cat.crouchT <= 0) { cat.crouchT = 0; if (cat.grounded) launchJump(); }
  }
  const wasGrounded = cat.grounded;
  // vertical
  const gh = groundHeight(cat.pos.x, cat.pos.z);
  cat.vy -= 12 * dt;
  cat.pos.y += cat.vy * dt;
  if (cat.vy > 0 && W.ceilingAt(cat.pos.x, cat.pos.z, cat.pos.y)) cat.vy = 0;   // bonk: floors above stop a jump
  if (cat.pos.y <= gh) { cat.pos.y = gh; cat.vy = 0; cat.grounded = true; } else cat.grounded = false;
  if (!wasGrounded && cat.grounded) { cat.landT = 0.16; if (cat.assist) cat.assist = null; cat.landOn = null; }
  if (cat.landT > 0) cat.landT -= dt;
  if (!cat.grounded) cat.airT = (cat.airT || 0) + dt;

  cat.zoomT = Math.max(0, cat.zoomT - dt);
  if (cat.stateT > 0) { cat.stateT -= dt; if (cat.stateT <= 0) cat.state = 'idle'; }

  cat.root.position.copy(cat.pos);
  cat.root.rotation.y = cat.yaw;

  // animation choice
  let anim = 'idle';
  if (!cat.grounded || cat.state === 'pounce') anim = 'jump';   // leopard jump clip, played once per hop
  else if ((cat.actSpeed || 0) > 3.0 * spd) anim = 'run';
  else if ((cat.actSpeed || 0) > 0.25) anim = 'walk';     // walk only when really moving; blocked = idle
  if (cat.grounded && (cat.actSpeed || 0) <= 0.25) {
    if (cat.state === 'nap' && cat.actions.sleep) anim = 'sleep';
    else if (cat.state === 'meow' && cat.actions.cute) anim = 'cute';
    else if (cat.state === 'sniff' && cat.actions.sniff) anim = 'sniff';
    else if (cat.getUpT > 0 && cat.actions.sleep) anim = 'getup';
  }
  if (cat.getUpT > 0) cat.getUpT -= dt;
  if (anim === 'getup' && !cat.actions.getup) anim = 'idle';
  if (!(typeof SWIPE !== 'undefined' && SWIPE.t > 0 && SWIPE.clip && cat.actions.attack)) {
    playAnim(anim, anim === 'sleep' ? 0.35 : 0.18);
  }
  if (cat.pendingGetUp) { cat.pendingGetUp = false; if (cat.current === cat.actions.getup) cat.actions.getup.time = cat.actions.getup.getClip().duration; }
  if (cat.actions.walk) cat.actions.walk.timeScale = 1.4;
  if (cat.actions.run) cat.actions.run.timeScale = 1.2;
  // cute squash for meow / scratch
  if (cat.model) {
    const t = performance.now() / 1000;
    let sx = 1, sy = 1, sz = 1, rx = 0, py = 0, pz = 0;
    if (cat.state === 'scratch') rx = Math.sin(t * 18) * 0.06;
    if (cat.state === 'eat') rx = 0.25 + Math.sin(t * 10) * 0.05;
    if (cat.state === 'meow') py = Math.sin(t * 12) * 0.02;
    // cat hop: crouch, stretch up, tuck in the air, squash on landing
    if (cat.crouchT > 0) { sy = 0.8; sx = 1.08; sz = 1.06; }
    else if (!cat.grounded) {
      if (cat.vy > 1.0) { sy = 1.14; sx = 0.93; sz = 1.08; rx = -0.22; }
      else if (cat.vy > -1.5) { sy = 0.95; sz = 0.9; rx = 0.05; }
      else { sy = 1.06; sz = 1.05; rx = 0.28; }
    } else if (cat.landT > 0) { const k = cat.landT / 0.16; sy = 1 - 0.22 * k; sx = 1 + 0.1 * k; sz = 1 + 0.08 * k; }
    if (cat.state === 'nap' && !cat.actions.sleep) { sy = 0.62; sx = 1.12; sz = 0.95; rx = 0; py = 0.0 + Math.sin(t * 1.6) * 0.012; }
    if (typeof SWIPE !== 'undefined' && SWIPE.t > 0 && !SWIPE.clip) {
      const sk = 1 - Math.max(0, SWIPE.t) / Math.max(0.1, SWIPE.dur);
      const sw = Math.sin(Math.min(1, sk) * Math.PI);
      rx -= 0.14 * sw;
      pz = 0.08 * sw;
    }
    const k = Math.min(1, dt * 18);
    cat.model.scale.x += (cat.baseScale * sx - cat.model.scale.x) * k;
    cat.model.scale.y += (cat.baseScale * sy - cat.model.scale.y) * k;
    cat.model.scale.z += (cat.baseScale * sz - cat.model.scale.z) * k;
    cat.model.rotation.x = rx;
    cat.model.position.y = py;
    cat.model.position.z = pz;
    if (cat.actions.idle) cat.actions.idle.timeScale = cat.state === 'nap' ? 0.25 : 1;
  }

  const outside = cat.pos.z > ZF + 0.5;
  if (outside && !wasOutside) sayAction('outside');
  wasOutside = outside;
}

// camera: high third-person, fixed angle, follows Luna; fades walls in front
const camTarget = new THREE.Vector3();
let camOutside = false;
let camYaw = 0;
const raycaster = new THREE.Raycaster();
function updateCamera(dt, snap = false) {
  if (STUDIO.on) { studioCamera(); return; }
  if (window.__camOverride) { const o = window.__camOverride; camera.position.set(o.pos[0], o.pos[1], o.pos[2]); camera.lookAt(o.look[0], o.look[1], o.look[2]); if (skyDome) skyDome.position.copy(camera.position); return; }
  const portrait = window.innerWidth < window.innerHeight;
  const inside = cat.pos.z < ZF - 0.2 && cat.pos.z > ZB - 0.5 && Math.abs(cat.pos.x) < HX + 0.5;
  const inYard = cat.pos.z >= ZF - 0.2 && Math.abs(cat.pos.x) < YX && cat.pos.z < YF;
  let dist = portrait ? 5.6 : 5.0, height = portrait ? 3.9 : 3.3;
  if (W.inStruct(cat.pos.x, cat.pos.z)) {
    dist += 1.2; height += 0.6;
    if (cat.pos.y > 0.8) {
      // inside an upper floor: stay under the floor above so the cat stays in view
      let room = 6; for (let d = 0; d <= dist; d += 0.5) room = Math.min(room, W.headroom(cat.pos.x, cat.pos.z + d, cat.pos.y));
      if (room < height + 0.4) { height = Math.max(0.9, room - 0.35); dist = Math.max(3.4, dist - 1.4); }
    }
  } else if (W.inBuilding && W.inBuilding(cat.pos.x, cat.pos.z)) { dist += 0.4; height += 1.0; }
  else if (W.isAway()) { dist += portrait ? 1.8 : 0.9; height += portrait ? 1.1 : 0.6; }
  if (window.__pc && (window.__pc.driving || window.__pc.inVeh)) { dist += portrait ? 2.4 : 2.0; height += portrait ? 1.5 : 1.2; }
  // calm, fixed-angle camera (no spinning), sitting on the door side of Luna
  if (camCtl.id === null && Math.abs(camOrbit) > 0.001 && performance.now() - camOrbitRelease > 1500) camOrbit *= Math.pow(0.25, dt);
  const ox = Math.sin(camOrbit) * dist, oz = Math.cos(camOrbit) * dist;
  let want = new THREE.Vector3(cat.pos.x + ox, cat.pos.y + height, cat.pos.z + oz);
  camOutside = inside && want.z > ZF - 0.3;
  if (inside) want.x = THREE.MathUtils.clamp(want.x, -HX + 0.6, HX - 0.6);
  else if (inYard) want.z = Math.min(want.z, YF - 0.6);
  camOutside = camera.position.z > ZF - 0.05;
  if (nap.on) want.lerp(new THREE.Vector3(cat.pos.x, cat.pos.y + 1.6, cat.pos.z + 3.2), 0.45);
  if (W.inStruct(cat.pos.x, cat.pos.z) && cat.pos.y > 0.8) {
    // don't let posts or floors of the big cat trees hide the cat: pull the camera in front of them
    const hy = cat.pos.y + 0.5, f = W.rayFree(cat.pos.x, hy, cat.pos.z, want.x, want.y, want.z);
    if (f < 1) want.set(cat.pos.x + (want.x - cat.pos.x) * f, hy + (want.y - hy) * f, cat.pos.z + (want.z - cat.pos.z) * f);
  }
  if (!inside && W._mapTrees) {
    // never park the camera inside a tree crown: slide it in toward the cat until it is clear
    const tx = cat.pos.x, ty = cat.pos.y + 0.6, tz = cat.pos.z;
    for (let f = 1; f > 0.2; f -= 0.1) {
      const x = tx + (want.x - tx) * f, y = ty + (want.y - ty) * f, z = tz + (want.z - tz) * f;
      if (!camInCrown(x, y, z)) { if (f < 1) want.set(x, y, z); break; }
    }
  }
  if (snap) camera.position.copy(want); else camera.position.lerp(want, 1 - Math.pow(save.calm ? 0.03 : 0.002, dt));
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
function camInCrown(x, y, z) {
  for (const t of W._mapTrees) { const s = t.s || 1, dx = t.x - x, dz = t.z - z, r = (t.pine ? 2 : 2.7) * s; if (dx * dx + dz * dz < r * r && y > 1.4 * s && y < 7 * s) return true; }
  return false;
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
  if (idleMeowT <= 0) { const me = AC_().traits.meowEvery; idleMeowT = me * (1 + Math.random() * 0.7); if (playing && cat.speed < 0.1 && captionT <= 0 && !nap.on && cat.state !== 'eat' && performance.now() > eatQuietUntil) { sfx.meow(); spawnHeart(cat.pos.x, 1.2, cat.pos.z, '💬'); } }
  for (const t of treats) {
    if (t.taken) continue;
    t.m.rotation.y += dt * 1.5;
    t.m.position.y = t.base + Math.sin(treatSpin * 3 + t.x) * 0.06;
    if (dist2(cat.pos.x, cat.pos.z, t.x, t.z) < 0.6 && cat.pos.y < 0.6) {
      t.taken = true; t.m.visible = false; t.glow.visible = false;
      sfx.pop(); spawnHeart(t.x, 0.8, t.z, '💖');
      sayAction('treat');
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
        sayAction('mouse');
        addProgress('mouse');
        mouse.obj.visible = false; mouse.respawn = 2.5;
        pickMouseTarget(false); mouse.x = mouse.tx; mouse.z = mouse.tz;
      }
    }
  }
  // hearts
  for (const h of hearts) { h.t += dt; h.sp.position.y += dt * (h.rise || 0.8); h.sp.material.opacity = Math.max(0, 1 - h.t / 1.4); }
  hearts = hearts.filter(h => { if (h.t > 1.4) { scene.remove(h.sp); if (h.sp.material.map) h.sp.material.map.dispose(); h.sp.material.dispose(); return false; } return true; });
}
function knockCup(c) {
  c.state = 'falling';
  // push away from the table center toward the nearest edge
  const b = c.table; const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2;
  let dx = c.x - cx, dz = c.z - cz; const l = Math.hypot(dx, dz) || 1;
  if (l < 0.05) { dx = Math.sin(cat.yaw); dz = Math.cos(cat.yaw); }
  c.vx = dx / l * 1.3; c.vz = dz / l * 1.3; c.vy = 1.2; c.rv = 6;
  sfx.pop(); spawnHeart(c.x, c.y + 0.4, c.z, '✨');
  sayAction('cup');
  addProgress('cups'); if (typeof MP !== 'undefined' && MP && MP.enabled) MP.addClanQuestProgress('cups', 1);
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
  // auto-open as a cat comes close, close again once everyone has gone
  const dd = Math.hypot(cat.pos.x - d.x, cat.pos.z - d.z);
  const npcNear = npcs.some(n => n.pos && Math.hypot(n.pos.x - d.x, n.pos.z - d.z) < 2.4);
  if (dd < 3.4 || npcNear) d.target = 1; else if (dd > 4.4) d.target = 0;
  d.open += (d.target - d.open) * Math.min(1, dt * 6.0);
  const e = d.open * d.open * (3 - 2 * d.open);   // smooth ease
  d.pivot.rotation.y = -e * Math.PI * 0.55;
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
    noteSpoken(activeId, 'break', 'break'); say('Time for a little break! See you soon!');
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
  try { rwExtendCloset(); } catch (e) {}
}
function openCloset(from) { closetReturn = from; buildCloset(); document.getElementById('closet').classList.remove('hidden'); if (from === 'game') playing = false; }
document.getElementById('btnCloset').onclick = () => openCloset('game');
document.getElementById('btnStartCloset').onclick = () => openCloset('start');
document.getElementById('btnClosetDone').onclick = () => { document.getElementById('closet').classList.add('hidden'); if (closetReturn === 'game') playing = true; };
// cat picker: big picture buttons built from ANIMALS (a new animal shows up here by itself)
let pickToken = 0, pickLoading = null;
function buildPicker() {
  const box = document.getElementById('picker');
  box.innerHTML = '';
  for (const id of ANIMAL_ORDER) {
    const cfg = ANIMALS[id];
    const b = document.createElement('button');
    b.className = 'pick' + (id === activeId ? ' sel' : '');
    b.dataset.cat = id; b.setAttribute('aria-label', cfg.name);
    b.innerHTML = '<img class="pic" alt="" src="' + cfg.pic + '"><span class="pname">' + cfg.name + '</span>';
    b.onclick = () => choosePlayer(id);
    box.appendChild(b);
  }
}
function choosePlayer(id) {
  ac();
  document.querySelectorAll('#picker .pick').forEach(x => x.classList.toggle('sel', x.dataset.cat === id));
  sfx.meow(id);
  noteSpoken(id, L('hello', id), 'hello'); say(L('hello', id), id);
  if (id === activeId && cat.model) return;
  const tok = ++pickToken;
  pickLoading = loadPlayer(id).then(() => { if (tok === pickToken) persist(); }).catch(e => console.warn(e));
}
buildPicker();

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
let started = false;
document.getElementById('btnPlay').onclick = async () => {
  if (needHousePick()) return;
  ac();
  if (pickLoading) await pickLoading;
  document.getElementById('start').classList.add('hidden');
  document.getElementById('hud').classList.remove('hidden');
  started = true; playing = true;
  persist();
  noteSpoken(activeId, L('hello'), 'hello'); say(L('hello'));
  // the sisters load after the game starts and walk in on their own
  setTimeout(() => spawnSisters(), 600);
};

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------
const clock = new THREE.Timer(); if (clock.connect) clock.connect(document);
let frames = 0, fpsTime = 0;
// a system that throws is logged once and skipped for that frame; the rest (moving the cat) keeps working
const loopErrs = {}; window.__loopErrs = loopErrs;
function safe(name, fn) { try { fn(); } catch (e) { if (!loopErrs[name]) { loopErrs[name] = String(e && e.stack || e).slice(0, 400); console.error('[loop]', name, e); } } }
function loop() {
  requestAnimationFrame(loop);
  clock.update(); const dtRaw = clock.getDelta(); const dt = Math.min(0.05, dtRaw);
  if (cat.mixer) cat.mixer.update(dt);
  try { updateSwipe(dt); } catch (e) { window.__swipeErr = String(e && e.stack || e); }
  if (STUDIO.on) studioFrame(dt);
  if (playing && started) updateEnergy(dt);
  if (playing) {
    safe('cat', () => updateCat(dt));
    safe('toys', () => updateToys(dt));
    safe('zoom', () => updateZoomies(dt));
    safe('ctx', () => updateContext(dt));
    safe('nap', () => updateNap(dt));
    safe('extras', () => updateExtras(dt));
    safe('npcs', () => updateNpcs(dt));
    safe('sep', () => { if (!window.PURR_COLLIDE) separateCats(); });   // replaced by solid collisions at end of frame
    safe('doorway', () => doorwayClear(dt));
    safe('unstuck', () => { unstuck(cat, dt, cat.radius, true, dtRaw); for (const n of npcs) if (!n.acHeld) unstuck(n, dt, 0.26, false, dtRaw); });
    safe('houseClamp', () => { houseClamp(); for (const n of npcs) if (n.root && n.pos) n.root.position.copy(n.pos); });
    safe('buddies', () => updateBuddies(dt));
    safe('social', () => updateSocial(dt));
    safe('world', () => updateWorld(dt));
    safe('life', () => updateLife(dt));
  }
  safe('door', () => updateDoor(dt));
  if (playing) safe('water', () => updateWater(dt));
  safe('camera', () => updateCamera(dt));
  safe('music', () => updateMusic(dt));
  safe('course', () => updateCourseAssist(dt));
  if (ACTION_PACK) safe('actionPack', () => ACTION_PACK.update(dt));
  safe('acc', () => updateAccessories());
  safe('rewards', () => rwTick(dt));
  safe('pcatch', () => { if (window.__pc) window.__pc.update(dt); });
  safe('cagePolishLate', () => updateCagePolish());
  safe('police', () => { if (window.__pol) window.__pol.update(dt); });
  safe('humanHud', () => updateHumanRoleHud());
  safe('mp', () => { if (typeof MP !== 'undefined' && MP) { MP.update(dt); if (accessories.collar) accessories.collar.material.visible = !(MP.enabled && MP.clan); } });
  safe('mpCageLock', () => mpCageLockLate());   // after peer interpolation: captured MP pets stay inside carrier / kennel
  if (playing) safe('solidCollide', () => { if (window.PURR_COLLIDE) window.PURR_COLLIDE.step(dt); });   // solid character & vehicle collisions (js/collisions.js)
  if (rewardTimer > 0) { rewardTimer -= dt; if (rewardTimer <= 0) document.getElementById('reward').classList.add('hidden'); }
  if (captionT > 0) { captionT -= dt; if (captionT <= 0) document.getElementById('caption').classList.add('hidden'); }
  if (blades) {
    const showBlades = quality.level !== 'low' && Math.hypot(cat.pos.x, cat.pos.z - 10) < 28;
    blades.visible = showBlades;
    if (showBlades) bladeUni.value += dt;
  }
  watchFps(dt);
  renderer.render(scene, camera);
  frames++;
}

// Gaps between furniture / walls that are too narrow for a cat to walk through comfortably
// (less than ~1.3 cat widths of free space) get an invisible blocker, so nobody can wedge into them.
const gapFillers = [];
function fillNarrowGaps() {
  const width = cat.radius * 2;             // ~0.64 m
  const minFree = width * 1.3;              // ~0.83 m of free space needed to pass
  const floorBlock = c => !c.gapFill && c.h > 0.2 && !(c.hollow) && !(c.top && c.h < 0.2);
  const list = colliders.filter(floorBlock);
  const sep = (a0, a1, b0, b1) => a1 < b0 ? b0 - a1 : b1 < a0 ? a0 - b1 : -1;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j];
    if (a.door || b.door) continue;
    const gx = sep(a.x0, a.x1, b.x0, b.x1), gz = sep(a.z0, a.z1, b.z0, b.z1);
    let f = null;
    if (gx > 0.01 && gz < 0) {
      const oz0 = Math.max(a.z0, b.z0), oz1 = Math.min(a.z1, b.z1);
      if (oz1 - oz0 > 0.1) f = a.x1 < b.x0 ? { x0: a.x1, x1: b.x0, z0: oz0, z1: oz1 } : { x0: b.x1, x1: a.x0, z0: oz0, z1: oz1 };
      if (f && gx >= minFree) f = null;
    } else if (gz > 0.01 && gx < 0) {
      const ox0 = Math.max(a.x0, b.x0), ox1 = Math.min(a.x1, b.x1);
      if (ox1 - ox0 > 0.1) f = a.z1 < b.z0 ? { x0: ox0, x1: ox1, z0: a.z1, z1: b.z0 } : { x0: ox0, x1: ox1, z0: b.z1, z1: a.z0 };
      if (f && gz >= minFree) f = null;
    }
    if (!f) continue;
    // skip fillers that sit where a cat could stand on top of something (handled by height checks anyway)
    const c = { ...f, h: Math.min(a.h, b.h), top: false, gapFill: true, kind: 'gapFill' };
    colliders.push(c); gapFillers.push(c);
  }
}
async function boot() {
  try {
    await Promise.all([buildWorld(), loadLuna()]);
    await buildToys();
    await buildExtras();
    fillNarrowGaps();
    await W.build(); W.placeYarns();
    pickMouseTarget(false); mouse.x = mouse.tx; mouse.z = mouse.tz;
    updateCamera(0, true);
    renderGoals(); updateMuteBtn();
    window.__game = { __doorOpen() { return interact.door ? +interact.door.open.toFixed(2) : null; }, blkDbg(x, z) { return blocked(x, z, 0); }, solidDbg(x, z, r) { return !!solidAt(x, z, 0, r, cat); }, collidersDbg(x, z) { return colliders.filter(c => x > c.x0 - 1.8 && x < c.x1 + 1.8 && z > c.z0 - 1.8 && z < c.z1 + 1.8).map(c => [c.kind || '', +c.x0.toFixed(2), +c.x1.toFixed(2), +c.z0.toFixed(2), +c.z1.toFixed(2), c.h, !!c.top]); }, get catDbg() { return cat; }, W, travelTo, openParents, unstuckCount, separateCats, solidAt, TALK, talkLog, sayAction, THREE, walls, npcs, ANIMALS, loadPlayer, spawnSisters, boopNpc, get activeId() { return activeId; }, ACTIVITIES, startTask, finishTask, updateNpcs, nearestNpc, sim(sec, step = 0.05) { for (let t = 0; t < sec; t += step) { updateNpcs(step); updateExtras(step); } }, npcDo(id, kind) { const n = npcs.find(x => x.id === id); if (!n) return null; const t = ACTIVITIES[kind](n); if (!t) return null; finishTask(n); startTask(n, t); return t.kind; }, napSpots, nearestNapSpot, colliders, cat, treats, cups, mouse, interact, markers, save, GOALS, progress, scene, camera, renderer, doAction, startZoomies, SOCIAL, TAG, FOLLOW, socialState: () => ({ tag: TAG.on, it: TAG.it && (TAG.it === cat ? 'player' : TAG.it.id), tagScore: TAG.score, followLine: FOLLOW.line, followSister: FOLLOW.sister && FOLLOW.sister.id, wheelOpen }), CHAT_WHEEL, sayWheel, startTag, stopTag, startFollowLine, stopFollowLine, followSister, interactWith, headBubbles };
    window.__ready = true;
  } catch (e) {
    console.error(e);
    window.__error = String(e && e.stack || e);
    document.querySelector('#loading').insertAdjacentHTML('beforeend', '<p style="color:#933">Oops, something did not load.</p>');
  }
  loop();
}
boot();

// ---------------------------------------------------------------------------
// Nap: curl up and sleep on soft spots (couch, cat tree, sunny window spot, cushion)
// ---------------------------------------------------------------------------
const nap = { on: false, t: 0, spot: null, zzzT: 0, purr: null };
const napSpots = [];
function addNapSpot(id, x, z, h, r = 1.3) { napSpots.push({ id, x, z, h, r }); }
function setupNapSpots() {
  if (interact.couchSeat) { const c = interact.couchSeat; napSpots.push({ id: 'couch', x: (c.x0 + c.x1) / 2, z: (c.z0 + c.z1) / 2, h: c.h, r: 1.6, box: c }); }
  if (interact.catTreePlatforms) {
    for (const c of interact.catTreePlatforms) napSpots.push({ id: 'tree_' + c.kind, x: (c.x0 + c.x1) / 2, z: (c.z0 + c.z1) / 2, h: c.h, r: 1.25, box: c, tree: true });
  } else if (interact.catTreeTop) addNapSpot('tree', interact.catTreeTop.x, interact.catTreeTop.z, interact.catTreeTop.h, 1.2);
  if (interact.catTreeCubby) { const c = interact.catTreeCubby; napSpots.push({ id: 'cubby', x: c.x, z: c.z + 0.7, h: 0, r: 1.3, inside: c, exit: c.exit }); }
  // sunny spot on the floor by the back window
  const sun = new THREE.Mesh(new THREE.CircleGeometry(0.9, 28), new THREE.MeshBasicMaterial({ color: '#fff1a8', transparent: true, opacity: 0.45, depthWrite: false }));
  sun.rotation.x = -Math.PI / 2; sun.position.set(-2.0, 0.015, ZB + 1.3); scene.add(sun);
  interact.sunSpot = sun;
  addNapSpot('sun', -2.0, ZB + 1.3, 0, 1.2);
  // soft cushion bed (slot for a future Meshy cat bed)
  const cush = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 0.16, 24), new THREE.MeshStandardMaterial({ color: '#f7b6cf', roughness: 0.95 }));
  cush.position.set(5.3, 0.08, 3.9); cush.receiveShadow = true; scene.add(cush);
  interact.cushion = cush;
  colliders.push({ x0: 4.75, x1: 5.85, z0: 3.35, z1: 4.45, h: 0.16, top: true, kind: 'cushion' });
  addNapSpot('cushion', 5.3, 3.9, 0.16, 1.2);
}
function nearestNapSpot() {
  let best = null, bd = 1e9;
  for (const s of (W.napSpots && W.napSpots.length ? napSpots.concat(W.napSpots) : napSpots)) {
    let d;
    if (s.box) { const b = s.box; const cx = THREE.MathUtils.clamp(cat.pos.x, b.x0, b.x1), cz = THREE.MathUtils.clamp(cat.pos.z, b.z0, b.z1); d = dist2(cat.pos.x, cat.pos.z, cx, cz); }
    else d = dist2(cat.pos.x, cat.pos.z, s.x, s.z);
    d += Math.abs(cat.pos.y - s.h) * 3; // strongly prefer the spot Luna is standing on (stacked cat tree platforms)
    if (d < s.r && d < bd) { bd = d; best = s; }
  }
  return best;
}
function startNap(spot) {
  nap.on = true; nap.t = 0; nap.spot = spot; nap.zzzT = 0.3;
  if (spot.inside) {
    cat.pos.set(spot.inside.x, spot.inside.h, spot.inside.z);
    cat.vy = 0; cat.grounded = true; cat.assist = null;
    cat.yaw = 0;
  }
  const onIt = spot.inside ? true : Math.abs(cat.pos.y - spot.h) < 0.3 && (spot.box ? (cat.pos.x > spot.box.x0 - 0.1 && cat.pos.x < spot.box.x1 + 0.1 && cat.pos.z > spot.box.z0 - 0.1 && cat.pos.z < spot.box.z1 + 0.1) : dist2(cat.pos.x, cat.pos.z, spot.x, spot.z) < 0.7);
  if (!onIt) {
    // hop up onto the spot first
    cat.vy = Math.max(4.2, Math.sqrt(2 * 12 * (Math.max(0, spot.h - cat.pos.y) + 0.35)));
    cat.grounded = false;
    // aim for the part of the spot she can reach (front of the couch seat), and land on it, not on the backrest
    const ax = spot.box ? THREE.MathUtils.clamp(cat.pos.x, spot.box.x0 + 0.25, spot.box.x1 - 0.25) : spot.x;
    const az = spot.box ? THREE.MathUtils.clamp(cat.pos.z, spot.box.z0 + 0.25, spot.box.z1 - 0.2) : spot.z;
    cat.landOn = spot.h;
    sfx.boing();
    nap.settle = 0.9;
  } else nap.settle = 0.1;
  cat.napYaw = spot.id === 'couch' ? Math.PI / 2 : cat.yaw;
  startPurr();
  sayAction('nap');
  addProgress('nap');
}
function stopNap() {
  if (!nap.on) return;
  nap.on = false; cat.state = 'idle'; cat.stateT = 0;
  if (cat.actions.sleep) {
    // Get Up: play the lying clip in reverse so Luna rises from lying on her side
    if (!cat.actions.getup) {
      const g = cat.actions.sleep.getClip().clone(); g.name = 'getup';
      cat.actions.getup = cat.mixer.clipAction(g);
      cat.actions.getup.setLoop(THREE.LoopOnce); cat.actions.getup.clampWhenFinished = true;
    }
    const gu = cat.actions.getup; gu.timeScale = -1.6;
    cat.getUpT = cat.actions.sleep.getClip().duration / 1.6;
    cat.pendingGetUp = true;
  }
  if (nap.spot && nap.spot.id === 'cubby' && nap.spot.exit) { cat.pos.x = nap.spot.exit[0]; cat.pos.z = nap.spot.exit[1]; cat.pos.y = 0; cat.grounded = true; }
  stopPurr();
  spawnHeart(cat.pos.x, 1.0, cat.pos.z, '😺');
}
function startPurr() {
  stopPurr();
  if (!save.sound) return;
  const tok = {}; nap.purrTok = tok;
  const begin = (src) => {
    if (nap.purrTok !== tok || !nap.on) { try { src.stop(); } catch (e) {} return; }
    const g = src._gain; try { const c = ac(); g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.setTargetAtTime(0.6, c.currentTime, 0.3); } catch (e) {}
    nap.purr = { src, g };
  };
  const src = catSfxPlay('purr', { vol: 0.0001, loop: true, onStart: begin });
  if (src) begin(src);
}
function stopPurr() {
  nap.purrTok = null;
  if (!nap.purr) return;
  const { src, g } = nap.purr; nap.purr = null;
  try { const c = ac(); g.gain.setTargetAtTime(0, c.currentTime, 0.15); setTimeout(() => { try { src.stop(); } catch (e) {} }, 600); } catch (e) {}
}
function updateNap(dt) {
  if (!nap.on) return;
  nap.t += dt;
  if (nap.settle > 0) {
    nap.settle -= dt;
    if (nap.settle <= 0) { cat.state = 'nap'; cat.stateT = 9999; }
  } else {
    cat.state = 'nap'; cat.stateT = 9999;
    // curl: slowly turn sideways on the couch
    let d = cat.napYaw - cat.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    cat.yaw += d * Math.min(1, dt * 3);
  }
  nap.zzzT -= dt;
  if (nap.zzzT <= 0 && nap.settle <= 0) { nap.zzzT = 1.3; spawnHeart(cat.pos.x + 0.25, 0.9, cat.pos.z, nap.t % 2.6 < 1.3 ? '💤' : 'Z');
    // gentle drift upward
    const h = hearts[hearts.length - 1]; if (h) h.rise = 0.35;
  }
}

// ---------------------------------------------------------------------------
// Extra interactions: knock small things, scratch, hide in the box, bat the
// hanging plant, open cabinets, roll yarn, look out the window, drink.
// ---------------------------------------------------------------------------
const extras = [];   // { kind, x, z, y, r, obj }
const knockables = [];
const yarn = { obj: null, vx: 0, vz: 0, spin: 0 };
const cabinetDoors = [];
function addExtra(kind, x, z, r, obj = null, y = 0) { const e = { kind, x, z, y, r, obj }; extras.push(e); return e; }
function makeKnockable(m, x, z, y, kind) {
  const k = { m, x, z, y, kind, state: 'up', vx: 0, vy: 0, vz: 0, rv: 0, timer: 0 };
  knockables.push(k);
  addExtra('knock', x, z, 1.3, k, y);
  return k;
}
// window sills: cats can hop up and look outside (the kid's cat too)
function buildSills() {
  interact.sills = [];
  const mat = new THREE.MeshStandardMaterial({ color: '#e9dcc6', roughness: 0.7 });
  if (TEX.wood) { mat.map = TEX.wood.clone(); mat.map.repeat.set(0.6, 0.15); mat.map.needsUpdate = true; mat.color.set('#ffffff'); }
  const H = 0.8;
  const defs = [
    { x0: -2.55, x1: -1.45, z0: ZB + 0.02, z1: ZB + 0.34, face: Math.PI },     // back window (by the hanging plant)
    { x0: -HX + 0.02, x1: -HX + 0.34, z0: -0.55, z1: 0.55, face: -Math.PI / 2 }, // left window
    { x0: 3.45, x1: 4.55, z0: ZF - 0.34, z1: ZF - 0.02, face: 0 },               // front window
  ];
  for (const d of defs) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(d.x1 - d.x0, 0.05, d.z1 - d.z0), mat);
    m.position.set((d.x0 + d.x1) / 2, H - 0.025, (d.z0 + d.z1) / 2); m.castShadow = true; m.receiveShadow = true; scene.add(m);
    colliders.push({ x0: d.x0, x1: d.x1, z0: d.z0, z1: d.z1, h: H, top: true, kind: 'sill' });
    interact.sills.push({ x: (d.x0 + d.x1) / 2, z: (d.z0 + d.z1) / 2, h: H, face: d.face });
  }
}
async function buildExtras() {
  setupNapSpots();
  // books on the coffee table and a small plant on the TV stand
  if (interact.coffee) {
    const b = interact.coffee.userData.box;
    const m = await place(F('books'), b.max.x - 0.35, (b.min.z + b.max.z) / 2 + 0.2, { s: 2.4, y: b.max.y, ry: 0.3 });
    makeKnockable(m, m.position.x, m.position.z, b.max.y, 'books');
  }
  if (interact.kitchenTable) {
    const b = interact.kitchenTable.userData.box;
    const m = await place(F('plantSmall1'), (b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2, { s: 2.0, y: b.max.y });
    makeKnockable(m, m.position.x, m.position.z, b.max.y, 'plant');
  }
  // yarn ball
  const yb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 14), new THREE.MeshStandardMaterial({ color: '#f25c8a', roughness: 0.9 }));
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.018, 8, 24), new THREE.MeshStandardMaterial({ color: '#ffd1e0' }));
  band.rotation.x = Math.PI / 2.4; yb.add(band);
  yb.position.set(0.8, 0.16, 2.2); yb.castShadow = true; scene.add(yb);
  yarn.obj = yb;
  addExtra('yarn', 0.8, 2.2, 1.3, yarn);
  // cardboard box hide
  if (interact.box) { const b = interact.box.userData.box; addExtra('box', (b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2, 1.3, interact.box, b.max.y); }
  // hanging plant bat
  if (interact.hangingPlant) addExtra('hang', interact.hangingPlant.position.x, interact.hangingPlant.position.z, 1.5, interact.hangingPlant, 1.5);
  // cabinets / fridge doors open a crack
  for (const c of interact.counters || []) {
    let door = null; c.traverse(n => { if (n.name === 'door') door = n; });
    if (door) { cabinetDoors.push({ door, base: door.rotation.y, open: 0, target: 0 }); }
  }
  if (interact.fridge) {
    let door = null; interact.fridge.traverse(n => { if (n.name === 'doorFridge') door = n; });
    if (door) cabinetDoors.push({ door, base: door.rotation.y, open: 0, target: 0 });
  }
  for (const c of interact.counters || []) { const b = c.userData.box; addExtra('cabinet', (b.min.x + b.max.x) / 2 - 0.6, (b.min.z + b.max.z) / 2, 1.3, c); }
  // windows: look outside
  addExtra('window', -2.0, ZB + 0.6, 1.4);
  addExtra('window', -HX + 0.6, 0.0, 1.4);
  buildSills();
  // food and water bowls
  if (interact.bowlsBox) { const b = interact.bowlsBox; addExtra('bowl', (b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2, 1.3); } else addExtra('bowl', -0.6, ZB + 0.6, 1.2);
  // scratch spots: couch side, chairs, cat tree post
  if (interact.catTree) addExtra('scratchPost', interact.catTree.position.x, interact.catTree.position.z + 0.8, 1.2);
  addExtra('scratchChair', 3.2, -0.6, 1.1);
  // potted plant knock
  if (interact.plant) { const b = interact.plant.userData.box; makeKnockable(interact.plant, (b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2, 0, 'pot'); }
}
function nearestExtra() {
  let best = null, bd = 1e9;
  for (const e of extras) {
    let x = e.x, z = e.z;
    if (e.kind === 'yarn') { x = yarn.obj.position.x; z = yarn.obj.position.z; }
    if (e.kind === 'knock' && e.obj.state !== 'up') continue;
    const d = dist2(cat.pos.x, cat.pos.z, x, z);
    if (d < e.r && d < bd) { bd = d; best = e; }
  }
  return best ? [best, bd] : null;
}
function knockThing(k) {
  if (k.state !== 'up') return;
  k.state = 'falling';
  let dx = k.x - cat.pos.x, dz = k.z - cat.pos.z; const l = Math.hypot(dx, dz) || 1;
  k.vx = dx / l * 1.2; k.vz = dz / l * 1.2; k.vy = 0.6; k.rv = 4;
  cat.state = 'scratch'; cat.stateT = 0.4;
  sfx.boing();
  sayAction('knock');
}
function sniff() { if (cat.actions.sniff && cat.grounded) { cat.state = 'sniff'; cat.stateT = Math.min(2.0, cat.actions.sniff.getClip().duration); } }
function doExtra(e) {
  if (e.kind === 'knock') { knockThing(e.obj); addProgress('play'); }
  else if (e.kind === 'yarn') {
    const dx = yarn.obj.position.x - cat.pos.x, dz = yarn.obj.position.z - cat.pos.z; const l = Math.hypot(dx, dz) || 1;
    yarn.vx = dx / l * 3.2; yarn.vz = dz / l * 3.2;
    cat.state = 'scratch'; cat.stateT = 0.4; sfx.pop();
    spawnHeart(yarn.obj.position.x, 0.5, yarn.obj.position.z, '🧶');
    sayAction('yarn'); addProgress('play');
  } else if (e.kind === 'box') {
    const b = e.obj.userData.box;
    cat.pos.x = e.x; cat.pos.z = e.z; cat.pos.y = b.max.y * 0.15;
    cat.state = 'nap'; cat.stateT = 2.2;
    spawnHeart(e.x, 1.0, e.z, '📦');
    sayAction('box'); addProgress('play');
  } else if (e.kind === 'hang') {
    e.obj.userData.swing = 2.2;
    cat.state = 'scratch'; cat.stateT = 0.6; sfx.boing();
    sayAction('hang'); addProgress('play');
  } else if (e.kind === 'cabinet') {
    sniff();
    for (const d of cabinetDoors) d.target = d.target > 0 ? 0 : 1;
    sfx.door();
    spawnHeart(e.x, 1.0, e.z, '✨');
    sayAction('cabinet'); addProgress('play');
  } else if (e.kind === 'window') {
    sniff();
    cat.yaw = e.z < 0 ? Math.PI : -Math.PI / 2;
    cat.state = 'meow'; cat.stateT = 1.2;
    spawnHeart(cat.pos.x, 1.1, cat.pos.z, '🐦');
    sayAction('window'); addProgress('play');
  } else if (e.kind === 'bowl') {
    cat.state = 'eat'; cat.stateT = 1.6; sfx.nibble();
    spawnHeart(e.x, 0.6, e.z, '💧');
    sayAction('bowl'); addProgress('play');
  } else if (e.kind === 'scratchPost' || e.kind === 'scratchChair') {
    cat.state = 'scratch'; cat.stateT = 1.0; sfx.scratch();
    spawnHeart(cat.pos.x, 0.9, cat.pos.z, '🐾');
    sayAction('scratch'); addProgress('couch');
  }
}
function updateExtras(dt) {
  for (const k of knockables) {
    if (k.state === 'falling') {
      k.vy -= 9.8 * dt;
      k.m.position.x += k.vx * dt; k.m.position.y += k.vy * dt; k.m.position.z += k.vz * dt;
      k.m.rotation.z += k.rv * dt;
      if (k.m.position.y <= 0.05) { k.m.position.y = 0.05; k.state = 'down'; k.timer = 0; sfx.clink(); }
    } else if (k.state === 'down') {
      k.timer += dt;
      if (k.timer > 8) { k.state = 'up'; k.m.position.set(k.x, k.y, k.z); k.m.rotation.z = 0; }
    }
  }
  if (yarn.obj) {
    yarn.obj.position.x += yarn.vx * dt; yarn.obj.position.z += yarn.vz * dt;
    const sp = Math.hypot(yarn.vx, yarn.vz);
    yarn.obj.rotation.x += sp * dt * 4;
    yarn.vx *= Math.pow(0.25, dt); yarn.vz *= Math.pow(0.25, dt);
    const p = yarn.obj.position;
    if (p.x < -HX + 0.4) { p.x = -HX + 0.4; yarn.vx *= -0.6; } if (p.x > HX - 0.4) { p.x = HX - 0.4; yarn.vx *= -0.6; }
    if (p.z < ZB + 0.4) { p.z = ZB + 0.4; yarn.vz *= -0.6; } if (p.z > ZF - 0.4) { p.z = ZF - 0.4; yarn.vz *= -0.6; }
  }
  for (const d of cabinetDoors) {
    d.open += (d.target - d.open) * Math.min(1, dt * 4);
    d.door.rotation.y = d.base + d.open * 0.45;
  }
  const hp = interact.hangingPlant;
  if (hp && hp.userData.swing > 0) { hp.userData.swing -= dt; hp.rotation.z = Math.sin(hp.userData.swing * 9) * 0.25 * Math.max(0, hp.userData.swing / 2.2); }
}

// ---------------------------------------------------------------------------
// Roaming animals (the ones the kid did not pick). Generic activities; each
// animal's personality only sets the weights in ANIMALS[id].weights.
// ---------------------------------------------------------------------------
const npcs = [];
let npcTalkT = 6;          // shared throttle so the house never gets noisy
const _nv = new THREE.Vector3();
function npcBlocked(n, x, z) {
  const r = 0.26;
  for (const c of colliders) {
    if (c.kind === 'fountain') continue;
    if (c.door) continue;                      // AI cats slip through the doorway when it is open (they only go out when it is)
    if (c.top && n.pos.y >= c.h - 0.12) continue;
    if (!c.top && n.pos.y >= c.h) continue;
    if (c.hollow && n.pos.y > 0.3) continue;
    if (x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r) return true;
  }
  if (W.blockAt(x, z, n.pos.y, r)) return true;
  return false;
}
function npcInside(n) { return Math.abs(n.pos.x) < HX + 0.3 && n.pos.z > ZB - 0.3 && n.pos.z < ZF + 0.3; }
function freeFloorPoint(inside = true, tries = 30) {
  const tmp = { pos: new THREE.Vector3() };
  for (let i = 0; i < tries; i++) {
    const x = inside ? -HX + 0.8 + Math.random() * (HX * 2 - 1.6) : -YX + 1 + Math.random() * (YX * 2 - 2);
    const z = inside ? ZB + 0.8 + Math.random() * (ZF - ZB - 1.6) : ZF + 1.2 + Math.random() * (YF - ZF - 2.4);
    tmp.pos.set(x, 0, z);
    if (!npcBlocked(tmp, x, z)) return { x, z, h: 0 };
  }
  return { x: 0, z: inside ? 0 : 9, h: 0 };
}
function buddySpotFree(s, n) {
  if (!s.box || s.inside || s.tree || (s.box.x1 - s.box.x0) < 1.3) return false;
  return npcs.filter(o => o !== n && o.task && o.task.spot === s).length < 2;
}
function spotTaken(spot, me) {
  if (nap.on && nap.spot === spot) return true;
  if (dist2(cat.pos.x, cat.pos.z, spot.x, spot.z) < 0.7 && Math.abs(cat.pos.y - spot.h) < 0.3) return true;
  return npcs.some(o => o !== me && o.task && o.task.spot === spot);
}
// generic activities: each returns a task or null when it can't happen right now
const ACTIVITIES = {
  playwith(n) { return maybePlayWith(n); },
  wander(n) { if (W.isAway()) return tagalongTask(n); const p = freeFloorPoint(npcInside(n)); return { kind: 'wander', x: p.x, z: p.z, h: 0, dur: 1.5 + Math.random() * 2.5, pose: Math.random() < 0.4 ? 'sniff' : 'idle' }; },
  nap(n) {
    const w = n.cfg.weights.climb;
    const buddyOk = Math.random() < BUDDY.napBuddyChance;
    const spots = napSpots.filter(s => (!spotTaken(s, n) || (buddyOk && buddySpotFree(s, n))) && !(s.h > 0.3 && s.tree && w < 0.5 && Math.random() < 0.7));
    if (!spots.length) return null;
    // climbers prefer high spots, the others the soft low ones
    spots.sort((a, b) => (b.h * (w - 1) + Math.random() * 1.2) - (a.h * (w - 1) + Math.random() * 1.2));
    const s = spots[0];
    let nx = s.x, nz = s.z, buddy = null;
    if (spotTaken(s, n) && s.box) {
      buddy = [cat, ...npcs].find(o => o !== n && Math.abs(o.pos.y - s.h) < 0.3 && dist2(o.pos.x, o.pos.z, s.x, s.z) < 1.6) || null;
      const side = buddy && buddy.pos.x > s.x ? -1 : 1;
      nx = THREE.MathUtils.clamp(s.x + side * 0.62, s.box.x0 + 0.25, s.box.x1 - 0.25);
      nz = THREE.MathUtils.clamp(s.z, s.box.z0 + 0.2, s.box.z1 - 0.2);
    }
    return { kind: 'nap', spot: s, buddy, x: nx, z: nz, h: s.inside ? 0 : s.h, dur: 14 + Math.random() * 14, pose: 'sleep', say: 'npcNap' };
  },
  climb(n) {
    const tops = (interact.catTreePlatforms || []).filter(p => p.h > 1.0);
    if (!tops.length) return null;
    const p = tops[Math.floor(Math.random() * tops.length)];
    return { kind: 'climb', x: (p.x0 + p.x1) / 2, z: (p.z0 + p.z1) / 2, h: p.h, dur: 4 + Math.random() * 4, pose: Math.random() < 0.5 ? 'idle1' : 'idle', say: 'npcTop' };
  },
  drink(n) { const b = interact.bowlsBox; if (!b) return null; return { kind: 'drink', x: b.min.x - 0.32, z: (b.min.z + b.max.z) / 2 + (Math.random() - 0.5) * 0.3, h: 0, face: Math.PI / 2, dur: 3 + Math.random() * 2, pose: 'eat', fx: '💧', say: 'npcDrink' }; },
  scratch(n) {
    const opts = [];
    if (interact.couch) { const b = interact.couch.userData.box; opts.push({ x: b.min.x + 0.4 + Math.random() * (b.max.x - b.min.x - 0.8), z: b.max.z + 0.32, face: Math.PI }); }
    for (const e of extras) if (e.kind === 'scratchPost' || e.kind === 'scratchChair') opts.push({ x: e.x, z: e.z + 0.1, face: Math.PI });
    if (!opts.length) return null;
    const o = opts[Math.floor(Math.random() * opts.length)];
    return { kind: 'scratch', x: o.x, z: o.z, h: 0, face: o.face, dur: 2.2, pose: 'scratch', fx: '🐾' };
  },
  door(n) {
    if (!npcInside(n)) return null;
    if (interact.door && interact.door.open > 0.6) return ACTIVITIES.outside(n);
    return { kind: 'door', x: (Math.random() - 0.5) * 0.8, z: ZF - 0.75, h: 0, face: 0, dur: 4.5, pose: 'meow', fx: '💬', say: 'npcDoor' };
  },
  outside(n) {
    if (!interact.door || interact.door.open < 0.6) return null;
    const g = interact.grass && interact.grass[Math.floor(Math.random() * interact.grass.length)];
    if (!g) return null;
    // door-dash: run out through the doorway, then nibble grass
    return { kind: 'outside', via: [{ x: 0, z: ZF - 0.6 }, { x: 0, z: ZF + 1.2 }], x: g.x + 0.5, z: g.z - 0.6, h: 0, run: true, dur: 4 + Math.random() * 3, pose: 'eat', fx: '🌿', say: 'npcGrass' };
  },
  window(n) {
    const ws = interact.sills || [];
    if (!ws.length) return null;
    const s = ws[Math.floor(Math.random() * ws.length)];
    return { kind: 'window', x: s.x, z: s.z, h: s.h, face: s.face, dur: 5 + Math.random() * 3, pose: 'idle1', fx: '🐦', say: 'npcWindow' };
  },
  plant(n) {
    const hp = interact.hangingPlant; if (!hp) return null;
    return { kind: 'plant', x: hp.position.x + 0.1, z: hp.position.z + 0.45, h: 0, face: Math.PI, dur: 3.2, pose: 'bat', fx: '🪴', say: 'npcPlant' };
  },
  zoomies(n) {
    const inside = npcInside(n);
    const via = []; for (let i = 0; i < 3; i++) { const p = freeFloorPoint(inside); via.push({ x: p.x, z: p.z }); }
    const p = freeFloorPoint(inside);
    return { kind: 'zoomies', via, x: p.x, z: p.z, h: 0, run: true, fast: true, dur: 0.8, pose: 'idle', fx: '💨', say: 'npcZoom', sayAtStart: true };
  },
  social(n) {
    if (cat.pos.y > 0.2 || nap.on) return null;
    return { kind: 'social', follow: true, x: cat.pos.x, z: cat.pos.z, h: 0, dur: 3, pose: 'cute', fx: '💞', say: 'npcRub' };
  },
  sniff(n) {
    const t = treats.filter(t => !t.taken); const k = knockables.filter(k => k.state === 'up' && k.y < 0.1);
    const list = [...t, ...k, ...extras.filter(e => e.kind === 'yarn' || e.kind === 'box')];
    if (!list.length) return null;
    const o = list[Math.floor(Math.random() * list.length)];
    return { kind: 'sniff', x: o.x + 0.35, z: o.z + 0.35, h: 0, dur: 2, pose: 'sniff' };
  },
  stretch(n) { return { kind: 'stretch', x: n.pos.x, z: n.pos.z, h: n.pos.y, here: true, dur: 3.5, pose: 'idle2' }; },
  meowAt(n) { return { kind: 'meowAt', x: n.pos.x, z: n.pos.z, h: n.pos.y, here: true, dur: 2.4, pose: 'meow', fx: '💬' }; },
  eatBowl(n) { return npcLife ? npcLife.makeEatTask(n) : null; },
  yarnPlay(n) { return npcLife ? npcLife.makeYarnPlayTask(n) : null; },
  groom(n) { return npcLife ? npcLife.makeGroomTask(n) : null; },
};
function chooseTask(n) {
  if (W.isAway()) return npcLife ? npcLife.chooseOutdoorTask(n) : tagalongTask(n);
  const w = n.cfg.weights;
  const outside = !npcInside(n);
  const di = typeof dayInfo === 'function' ? dayInfo() : { night: 0, dusk: 0 };
  const entries = [];
  for (const [k, f] of Object.entries(ACTIVITIES)) {
    let wt = w[k] || 0;
    if (k === 'eatBowl') wt = n.id === 'lexie' ? 1.1 : 0.85;
    else if (k === 'yarnPlay') wt = n.id === 'lavender' ? 1.5 : n.id === 'luna' ? 1.25 : 0.7;
    else if (k === 'groom') wt = n.id === 'lexie' ? 1.25 : 0.8;
    if (wt <= 0) continue;
    if (k === 'nap' && (di.night > 0.35 || di.dusk > 0.4)) wt *= (n.id === 'lexie' ? 2.1 : 1.5);
    if (outside && !['wander', 'outside', 'sniff', 'stretch', 'meowAt', 'zoomies', 'groom'].includes(k)) wt *= 0.15;   // mostly stay out a while, then come back in
    if (k === 'outside' && outside) wt *= 0.6;
    if (n.lastKind === k) wt *= 0.35;   // variety
    entries.push([k, wt]);
  }
  if (outside) entries.push(['comeIn', 0.8]);
  if (npcs.length > 1 && Math.random() < BUDDY.playChance) entries.push(['playwith', 1.2]);
  for (let tries = 0; tries < 6; tries++) {
    const tot = entries.reduce((s, e) => s + e[1], 0);
    let r = Math.random() * tot, pick = entries[0][0];
    for (const [k, wt] of entries) { r -= wt; if (r <= 0) { pick = k; break; } }
    let t = null;
    if (pick === 'comeIn') { const p = freeFloorPoint(true); t = { kind: 'wander', via: [{ x: 0, z: ZF + 1.0 }, { x: 0, z: ZF - 0.8 }], x: p.x, z: p.z, h: 0, dur: 2, pose: 'idle' }; }
    else t = ACTIVITIES[pick](n);
    if (t) { n.lastKind = t.kind; return t; }
  }
  return ACTIVITIES.wander(n);
}
const spawningNpcIds = new Set();
function isCaptiveInAnyCage(id) {
  try {
    if (typeof HIDE !== 'undefined' && HIDE && HIDE.cages && HIDE.cages.some(k => k.captive === id)) return true;
  } catch (e) {}
  return false;
}
async function spawnNpc(id, x, z) {
  if (!id || id === activeId || isCaptiveInAnyCage(id)) return null;
  const existing = npcs.find(o => o.id === id);
  if (existing) return existing;
  if (spawningNpcIds.has(id)) return null;
  spawningNpcIds.add(id);
  try {
    const body = await buildBody(id);
    if (id === activeId || isCaptiveInAnyCage(id)) return null;
    const dup = npcs.find(o => o.id === id);
    if (dup) return dup;
    const n = makeAgent(new THREE.Vector3(x, 0, z));
    attachBody(n, body);
    n.yaw = Math.random() * Math.PI * 2;
    n.task = null; n.phase = 'think'; n.t = 0.5 + Math.random() * 1.5; n.hop = null; n.stuck = 0;
    n.meowT = n.cfg.traits.meowEvery * (0.4 + Math.random() * 0.6);
    n.root.position.copy(n.pos);
    scene.add(n.root);
    npcs.push(n);
    spawnHeart(x, 1.0, z, '✨');
    return n;
  } finally {
    spawningNpcIds.delete(id);
  }
}
function npcSay(n, key) {
  const text = L(key, n.id);
  if (!text || npcTalkT > 0 || captionT > 0 || !save.voice) return;
  if (dist2(n.pos.x, n.pos.z, cat.pos.x, cat.pos.z) > 6.5) return;
  npcTalkT = Math.max(7, n.cfg.traits.talkEvery * (0.7 + Math.random() * 0.6)) / TALK.npcFactor;
  noteSpoken(n.id, text, 'npc'); say(text, n.id);
}
function npcMeow(n) { sfx.meow(n.id, 0.7); spawnHeart(n.pos.x, 1.0, n.pos.z, '💬'); }
// hop with an arc to a point at height h (furniture, cat tree level, window sill, the floor)
function npcHop(n, x, z, h) {
  const from = n.pos.clone(), d = dist2(from.x, from.z, x, z);
  n.hop = { from, to: new THREE.Vector3(x, h, z), t: 0, dur: 0.42 + Math.min(0.35, d * 0.18 + Math.abs(h - from.y) * 0.15), arc: 0.25 + Math.max(0, h - from.y) * 0.35 };
  n.yaw = Math.atan2(x - from.x, z - from.z) || n.yaw;
}
// where to hop next on the way up to a high spot (one cat tree level at a time)
function nextStep(n, t) {
  const reach = n.cfg.jumpReach;
  if (t.h - n.pos.y <= reach) return { x: t.x, z: t.z, h: t.h };
  let best = null;
  for (const c of colliders) {
    if (!c.top || c.h <= n.pos.y + 0.1 || c.h > n.pos.y + reach || c.h >= t.h) continue;
    const cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2;
    if (dist2(cx, cz, t.x, t.z) > 1.2) continue;
    if (!best || c.h > best.h) best = { x: THREE.MathUtils.clamp(t.x, c.x0 + 0.08, c.x1 - 0.08), z: THREE.MathUtils.clamp(t.z, c.z0 + 0.08, c.z1 - 0.08), h: c.h };
  }
  return best;
}
function startTask(n, t) {
  n.buddy = null;
  n.task = t; n.phase = 'go'; n.via = (t.via || []).slice(); n.stuck = 0; n.t = 0; n.pathT = 0;
  if (t.sayAtStart && t.say) npcSay(n, t.say);
  // crawl out of the cubby first
  if (n.exitCubby) { npcHop(n, n.exitCubby.x, n.exitCubby.z, 0); n.exitCubby = null; return; }
  // get down first if she is up on something and the new place is elsewhere
  if (n.pos.y > 0.05 && !t.here && !W.inStruct(n.pos.x, n.pos.z) && W.inHome(n.pos.x, n.pos.z)) {
    const near = t.h > 0 && dist2(n.pos.x, n.pos.z, t.x, t.z) < 1.3;
    if (!near) {
      for (const [dx, dz] of [[0, 0.9], [0.8, 0.5], [-0.8, 0.5], [0.9, 0], [-0.9, 0], [0, -0.9]]) {
        const fx = n.pos.x + dx, fz = n.pos.z + dz;
        if (!npcBlocked({ pos: new THREE.Vector3(fx, 0, fz) }, fx, fz)) { npcHop(n, fx, fz, 0); break; }
      }
    }
  }
}
function finishTask(n) {
  const t = n.task;
  if (t) { (n.log || (n.log = [])).push(t.kind + ':' + n.phase); if (n.log.length > 12) n.log.shift(); }
  if (t && t.spot && t.spot.inside && n.phase === 'do') { const e = t.spot; n.exitCubby = { x: e.x, z: e.z }; }
  if (t && t.pose === 'sleep') { n.getUpT = 1.0; n.state = 'idle'; }
  n.task = null; n.phase = 'think'; n.t = 0.4 + Math.random() * 1.2; n.state = 'idle';
}
// generic "personal space" trait: walk away when someone gets too close
function keepSpace(n, dt) {
  n.awayT = Math.max(0, (n.awayT || 0) - dt);
  if (W.isAway()) return;
  const ps = n.cfg.traits.personalSpace || 0;
  if (!ps || n.hop || n.awayT > 0 || n.pos.y > 0.05) return;
  if (n.task && (n.task.pose === 'sleep' || n.task.kind === 'away' || n.task.kind === 'boop')) return;
  let near = null, nd = ps;
  for (const o of [cat, ...npcs]) {
    if (o === n || !o.model) continue;
    const d = dist2(n.pos.x, n.pos.z, o.pos.x, o.pos.z);
    if (d < nd) { nd = d; near = o; }
  }
  if (!near) return;
  if (socialBusy()) return;
  const inside = npcInside(n);
  const a0 = Math.atan2(n.pos.x - near.pos.x, n.pos.z - near.pos.z);
  for (const da of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9]) {
    const x = n.pos.x + Math.sin(a0 + da) * 2.4, z = n.pos.z + Math.cos(a0 + da) * 2.4;
    const ok = inside ? (Math.abs(x) < HX - 0.6 && z > ZB + 0.6 && z < ZF - 0.6) : (Math.abs(x) < YX - 0.8 && z > ZF + 0.9 && z < YF - 0.8);
    if (!ok || npcBlocked(n, x, z)) continue;
    finishTask(n);
    startTask(n, { kind: 'away', x, z, h: 0, dur: 1.2, pose: 'idle', say: 'npcAvoid', sayAtStart: true });
    n.awayT = 7;
    return;
  }
}
function updateNpc(n, dt) {
  if (n.acHeld) { n.mixer.update(dt); try { playAnimOn(n, 'idle'); } catch (e) {} if (n.root) { n.root.position.copy(n.pos); } return; }
  n.mixer.update(dt);
  n.meowT -= dt;
  if (n.social && updateSocialNpc(n, dt)) return;
  tagalongCheck(n);
  keepSpace(n, dt);
  let speed = 0, anim = 'idle';
  const fast = n.task && n.task.fast;
  if (n.hop) {
    const h = n.hop; h.t += dt / h.dur;
    const k = Math.min(1, h.t);
    n.pos.lerpVectors(h.from, h.to, k);
    n.pos.y = h.from.y + (h.to.y - h.from.y) * k + Math.sin(k * Math.PI) * h.arc;
    anim = 'jump';
    if (k >= 1) { n.pos.copy(h.to); n.hop = null; n.landT = 0.15; }
  } else if (n.phase === 'think') {
    n.t -= dt;
    if (n.t <= 0) startTask(n, chooseTask(n));
  } else if (n.phase === 'go') {
    const t = n.task;
    if (t.kind === 'playwith' && t.friend) { t.x = t.friend.pos.x; t.z = t.friend.pos.z; }
    if (t.follow) {
      // stand beside the player (left or right side, whichever is closer), not inside her
      const sx = Math.cos(cat.yaw), sz = -Math.sin(cat.yaw);
      const side = ((n.pos.x - cat.pos.x) * sx + (n.pos.z - cat.pos.z) * sz) >= 0 ? 1 : -1;
      t.x = cat.pos.x + sx * side * 0.62; t.z = cat.pos.z + sz * side * 0.62;
    }
    const goal = n.via.length ? n.via[0] : t;
    const dx = goal.x - n.pos.x, dz = goal.z - n.pos.z, d = Math.hypot(dx, dz);
    const high = !n.via.length && t.h > n.pos.y + 0.1;
    const arriveR = high ? 0.85 : (t.follow ? 0.3 : 0.18);
    if (t.here || d < arriveR) {
      if (n.via.length) n.via.shift();
      else if (high) {
        // jump up (one level at a time for the cat tree)
        const s = nextStep(n, t);
        if (s) npcHop(n, s.x, s.z, s.h); else finishTask(n);
      } else if (t.spot && t.spot.inside && n.pos.y < 0.05 && dist2(n.pos.x, n.pos.z, t.spot.inside.x, t.spot.inside.z) > 0.1) {
        const c = t.spot.inside; npcHop(n, c.x, c.z, c.h); t.here = true;
      } else {
        n.phase = 'do'; n.t = t.dur; n.didSay = false;
        if (t.face != null) n.yaw = t.face;
        if (t.follow) n.yaw = Math.atan2(cat.pos.x - n.pos.x, cat.pos.z - n.pos.z);
        if (t.kind === 'nap' && t.spot && t.spot.id === 'couch') n.yaw = Math.PI / 2;
        if (t.kind === 'nap' && t.buddy) n.buddy = t.buddy;
        if (t.pose === 'meow' || t.pose === 'cute') npcMeow(n);
      }
    } else {
      // walk / run there, sliding along furniture; give up when stuck
      const sp = (fast ? 5.0 : t.run ? 3.6 : 1.7) * n.cfg.speed;
      speed = Math.min(sp, d / Math.max(dt, 0.016));
      const mx = dx / d * speed * dt, mz = dz / d * speed * dt;
      const ox = n.pos.x, oz = n.pos.z;
      if (!npcBlocked(n, n.pos.x + mx, n.pos.z)) n.pos.x += mx;
      if (!npcBlocked(n, n.pos.x, n.pos.z + mz)) n.pos.z += mz;
      npcGround(n);
      const moved = Math.hypot(n.pos.x - ox, n.pos.z - oz);
      if (moved < speed * dt * 0.3) {
        n.stuck += dt;
        // try a side-step around the obstacle
        const sx = -dz / d, sz = dx / d, side = (Math.floor(n.stuck * 2) % 2) ? 1 : -1;
        const px = n.pos.x + sx * side * sp * dt, pz = n.pos.z + sz * side * sp * dt;
        if (!npcBlocked(n, px, pz)) { n.pos.x = px; n.pos.z = pz; }
      } else n.stuck = Math.max(0, n.stuck - dt);
      n.pathT += dt;
      if (n.stuck > 1.6 || n.pathT > 25) finishTask(n);
      const stepX = n.pos.x - ox, stepZ = n.pos.z - oz;
      const faceYaw = Math.hypot(stepX, stepZ) > 0.002 ? Math.atan2(stepX, stepZ) : Math.atan2(dx, dz);
      let dyaw = faceYaw - n.yaw; while (dyaw > Math.PI) dyaw -= Math.PI * 2; while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      n.yaw += dyaw * Math.min(1, dt * 10);
      anim = speed > 3.0 ? 'run' : 'walk';
    }
  } else if (n.phase === 'do') {
    const t = n.task;
    n.t -= dt;
    if (!n.didSay && t.say && n.t < t.dur - 0.8) { n.didSay = true; if (Math.random() < 0.6 * TALK.npcFactor && spokeAgo(n.id) >= TALK.cooldown / TALK.npcFactor) npcSay(n, t.say); }
    if (t.fx && Math.random() < dt * 0.9) spawnHeart(n.pos.x, n.pos.y + 0.9, n.pos.z, t.fx);
    if (t.pose === 'sleep') { n.state = 'nap'; if (Math.random() < dt * 0.8) spawnHeart(n.pos.x + 0.2, n.pos.y + 0.8, n.pos.z, '💤'); }
    else if (t.pose === 'bat') {
      // jump at the swinging plant
      if (!n.batT || n.batT <= 0) { n.batT = 1.0; npcHop(n, n.pos.x, n.pos.z, 0); n.hop.arc = 0.75; n.hop.dur = 0.6; if (interact.hangingPlant) interact.hangingPlant.userData.swing = 2.2; sfx.boing(0.5); }
      n.batT -= dt;
    } else n.state = t.pose;
    if (t.kind === 'social' && dist2(n.pos.x, n.pos.z, cat.pos.x, cat.pos.z) > 1.2) n.t = 0;
    if (t.kind === 'door' && interact.door && interact.door.open > 0.6) { finishTask(n); startTask(n, ACTIVITIES.outside(n) || ACTIVITIES.wander(n)); }
    if (t.kind === 'climb' && n.pos.y > 1.0 && !n.didTop) { n.didTop = true; spawnHeart(n.pos.x, n.pos.y + 1.0, n.pos.z, '🏆'); }
    if (n.t <= 0) { n.didTop = false; finishTask(n); }
  }
  // personality: Luna keeps her distance from her sisters (and grumbles)
  const ps = n.cfg.traits.personalSpace;
  if (ps > 0 && !n.hop && !socialBusy() && !W.isAway() && n.phase !== 'go' && !(n.task && n.task.pose === 'sleep')) {
    const others = [cat, ...npcs.filter(o => o !== n)];
    for (const o of others) if (o !== n && dist2(o.pos.x, o.pos.z, n.pos.x, n.pos.z) < ps && Math.abs(o.pos.y - n.pos.y) < 0.4) {
      if (spokeAgo(n.id) >= TALK.cooldown / TALK.npcFactor) npcSay(n, 'npcAvoid');
      finishTask(n); startTask(n, ACTIVITIES.wander(n)); break;
    }
  }
  // idle meows (Luna a lot, Lexie almost never)
  if (n.meowT <= 0) { n.meowT = n.cfg.traits.meowEvery * (0.7 + Math.random() * 0.6); if (n.phase !== 'go' && n.state !== 'nap') { npcMeow(n); } }
  // pick the clip
  if (!n.hop && n.phase === 'do') {
    const p = n.task.pose;
    anim = p === 'sleep' ? 'sleep' : p === 'meow' || p === 'cute' ? 'cute' : p === 'sniff' ? 'sniff' : p === 'idle1' ? 'idle1' : p === 'idle2' ? 'idle2' : 'idle';
    if (!n.actions[anim]) anim = 'idle';
  }
  if (!n.hop && n.phase !== 'go' && n.getUpT > 0) { anim = 'getup'; }
  if (n.getUpT > 0) n.getUpT -= dt;
  if (anim === 'getup' && !n.actions.getup) anim = 'idle';
  const wasGet = n.current === n.actions.getup;
  playAnimOn(n, anim, anim === 'sleep' ? 0.35 : 0.2);
  if (anim === 'getup' && !wasGet) { const gu = n.actions.getup; gu.timeScale = -1.6; gu.time = gu.getClip().duration; n.getUpT = gu.getClip().duration / 1.6; }
  if (n.actions.walk) n.actions.walk.timeScale = 1.4;
  // squash / tilt like the player cat
  const tt = performance.now() / 1000;
  let rx = 0, sy = 1;
  if (n.phase === 'do' && n.task && !n.hop) {
    if (n.task.pose === 'scratch') rx = Math.sin(tt * 18) * 0.06;
    if (n.task.pose === 'eat') rx = 0.25 + Math.sin(tt * 10) * 0.05;
  }
  if (n.landT > 0) { n.landT -= dt; sy = 1 - 0.2 * (n.landT / 0.15); }
  n.model.rotation.x = rx;
  n.model.scale.set(n.baseScale, n.baseScale * sy, n.baseScale);
  n.root.position.copy(n.pos);
  n.root.rotation.y = n.yaw;
}
function updateNpcs(dt) {
  npcTalkT -= dt;
  for (const n of npcs) updateNpc(n, dt);
}
// the kid's cat can boop a sister; she reacts in character
function nearestNpc(maxD = 1.1) {
  let best = null, bd = maxD;
  for (const n of npcs) { const d = dist2(n.pos.x, n.pos.z, cat.pos.x, cat.pos.z); if (d < bd && Math.abs(n.pos.y - cat.pos.y) < 0.5) { bd = d; best = n; } }
  return best;
}
function boopNpc(n, fromClaw = false) {
  cat.state = 'meow'; cat.stateT = cat.actions.cute ? 2.0 : 0.6;
  cat.yaw = Math.atan2(n.pos.x - cat.pos.x, n.pos.z - cat.pos.z);
  if (!fromClaw) sfx.meow(activeId);   // a claw swipe makes only the claw sound
  spawnHeart((n.pos.x + cat.pos.x) / 2, 1.1, (n.pos.z + cat.pos.z) / 2, '💞');
  addProgress('play'); try { rwEvent('boop'); } catch (e) {}
  const shy = n.cfg.traits.personalSpace > 0;
  if (n.task && n.task.pose === 'sleep') { spawnHeart(n.pos.x, n.pos.y + 0.8, n.pos.z, '💤'); return; }
  n.task = { kind: 'boop', x: n.pos.x, z: n.pos.z, h: n.pos.y, here: true, dur: 2.2, pose: shy ? 'idle' : 'cute' };
  n.phase = 'do'; n.t = 2.2; n.didSay = true;
  n.yaw = Math.atan2(cat.pos.x - n.pos.x, cat.pos.z - n.pos.z);
  npcTalkT = 0; captionT = 0;
  if (!fromClaw) { noteSpoken(n.id, L('npcBoop', n.id), 'boop'); say(L('npcBoop', n.id), n.id); }   // claw swipe: only the claw sound, no boop line / meow / purr reply
  if (shy) setTimeout(() => { if (n.task && n.task.kind === 'boop') { finishTask(n); startTask(n, ACTIVITIES.wander(n)); } }, 1200);
  else if (!fromClaw) sfx.meow(n.id, 0.6);
}
// ---- cats interact with each other: greetings, playful chase / follow, nap buddies ----
const BUDDY = { greetDist: 1.0, greetEvery: 25, playChance: 0.35, napBuddyChance: 0.45 };
let greetScanT = 0;
function busyCat(a) { return a.hop || (a === cat ? (nap.on || !cat.grounded) : (a.phase === 'do' && a.task && ['sleep'].includes(a.task.pose))); }
function updateBuddies(dt) {
  greetScanT -= dt;
  // greetings: two cats that meet nose to nose sniff / boop, then carry on (no talking)
  if (greetScanT <= 0) {
    greetScanT = 0.4;
    const all = [cat, ...npcs].filter(a => a.model);
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      if (Math.abs(a.pos.y - b.pos.y) > 0.3 || dist2(a.pos.x, a.pos.z, b.pos.x, b.pos.z) > BUDDY.greetDist) continue;
      for (const [me, other] of [[a, b], [b, a]]) {
        if (me === cat || busyCat(me) || me.phase !== 'go' && me.phase !== 'think') continue;
        me.greetCd = me.greetCd || {};
        const key = other === cat ? 'player' : other.id;
        if ((me.greetCd[key] || 0) > performance.now()) continue;
        if (me.cfg.traits.personalSpace > 0 && Math.random() < 0.6) continue;   // the diva often skips greetings
        me.greetCd[key] = performance.now() + BUDDY.greetEvery * 1000 * (0.7 + Math.random() * 0.6);
        finishTask(me);
        me.task = { kind: 'greet', x: me.pos.x, z: me.pos.z, h: me.pos.y, here: true, dur: 1.8, pose: 'sniff' };
        me.phase = 'do'; me.t = 1.8; me.didSay = true;
        me.yaw = Math.atan2(other.pos.x - me.pos.x, other.pos.z - me.pos.z);
        spawnHeart((me.pos.x + other.pos.x) / 2, me.pos.y + 0.9, (me.pos.z + other.pos.z) / 2, '💗');
        if (other !== cat && !busyCat(other) && Math.random() < 0.7) {
          finishTask(other);
          other.task = { kind: 'greet', x: other.pos.x, z: other.pos.z, h: other.pos.y, here: true, dur: 1.6, pose: 'cute' };
          other.phase = 'do'; other.t = 1.6; other.didSay = true;
          other.yaw = Math.atan2(me.pos.x - other.pos.x, me.pos.z - other.pos.z);
        }
      }
    }
  }
  // play: a roaming cat chasing / following another roaming cat
  for (const n of npcs) {
    if (n.task && n.task.kind === 'playwith') {
      const o = n.task.friend;
      if (!o || !npcs.includes(o) || (o.task && o.task.pose === 'sleep')) { finishTask(n); continue; }
      n.task.x = o.pos.x; n.task.z = o.pos.z;
    }
  }
}
function maybePlayWith(n) {
  const others = npcs.filter(o => o !== n && o.model && o.pos.y < 0.1 && !(o.task && o.task.pose === 'sleep') && npcInside(o) === npcInside(n));
  if (!others.length || n.pos.y > 0.1) return null;
  const o = others[Math.floor(Math.random() * others.length)];
  return { kind: 'playwith', friend: o, x: o.pos.x, z: o.pos.z, h: 0, run: true, dur: 3.5, pose: 'cute', fx: '🐾' };
}
// load the other animals after the game starts (keeps the first load small)
async function spawnSisters() {
  const spots = [[2.6, 1.8], [-4.5, 1.2], [3.5, -2.4], [-1.0, 3.0], [5.0, -3.5], [-5.5, -3.0]];
  let i = 0;
  for (const id of ANIMAL_ORDER) {
    if (id === activeId || npcs.some(n => n.id === id) || spawningNpcIds.has(id) || isCaptiveInAnyCage(id)) continue;
    if (!['luna', 'lexie', 'lavender'].includes(id)) continue;   // only the sisters roam together; other animals start alone
    if (npcs.length >= MAX_ROAMERS) break;           // keeps phones fast when the zoo grows
    const [x, z] = spots[i++ % spots.length];
    try { await spawnNpc(id, x, z); } catch (e) { console.warn('could not load', id, e); }
  }
}


// ===========================================================================
// CHAT WHEEL, TAG, FOLLOW, CAT-TO-CAT PLAY, MENUS (startup / loading / title / pause / settings / parents)
// ===========================================================================
const $ = id => document.getElementById(id);
const SOCIAL = {
  wheelLock: 1.5,          // s anti-spam per bubble
  bubbleTime: 2.0,         // s the picture bubble stays above a cat's head
  tagLength: 90,           // s
  tagGrace: 2.0,           // s no tag-back after "it" is passed
  tagTouch: 0.78,          // m touch distance
  followLength: 60,        // s sisters follow the player after "Follow me!"
  followGap: 1.05,         // m between cats in the follow line
  chatEvery: 35,           // s minimum between cat-to-cat chats
  chatChance: 0.35,
  answerChance: 0.5,       // chance a sister answers a wheel line
};
const picOf = a => (a === cat ? AC_() : a.cfg).pic;
const nameOf = a => (a === cat ? AC_() : a.cfg).name;
const idOf = a => (a === cat ? activeId : a.id);

// ---------- head picture bubbles ----------
const headBubbles = [];
function headBubble(a, icon, label = '', secs = SOCIAL.bubbleTime, opts = {}) {
  const host = $('headBubbles'); if (!host) return;
  if (a === cat && humanRoleOn()) return;
  for (let i = headBubbles.length - 1; i >= 0; i--) if (headBubbles[i].a === a) { headBubbles[i].el.remove(); headBubbles.splice(i, 1); }
  // Keep screen uncluttered: cap at 6 active bubbles, evicting oldest ambient NPC bubble first
  if (headBubbles.length >= 6) {
    const idx = headBubbles.findIndex(b => b.kind === 'npc');
    const drop = idx >= 0 ? idx : 0;
    headBubbles[drop].el.remove(); headBubbles.splice(drop, 1);
  }
  const el = document.createElement('div');
  el.className = opts.kind === 'npc' ? 'hbub npc' : 'hbub';
  el.style.display = 'none';
  el.innerHTML = '<span>' + icon + '</span>' + (label ? '<small>' + label + '</small>' : '');
  host.appendChild(el);
  headBubbles.push({ a, el, t: secs, yOff: opts.yOff || null, maxDist: opts.maxDist || 26, kind: opts.kind || 'chat' });
}
const _hv = new THREE.Vector3();
function updateHeadBubbles(dt) {
  for (let i = headBubbles.length - 1; i >= 0; i--) {
    const b = headBubbles[i]; b.t -= dt;
    if (b.t <= 0) { b.el.remove(); headBubbles.splice(i, 1); continue; }
    let ax, ay, az;
    if (b.a && b.a.pos) { ax = b.a.pos.x; ay = b.a.pos.y + (b.yOff || 1.25); az = b.a.pos.z; }
    else if (b.a && b.a.x != null && b.a.z != null) { ax = b.a.x; ay = groundY(b.a.x, b.a.z) + (b.yOff || (b.a.P ? 2.15 : 0.95)); az = b.a.z; }
    else { b.el.remove(); headBubbles.splice(i, 1); continue; }
    const distCam = Math.hypot(ax - camera.position.x, az - camera.position.z);
    if (distCam > b.maxDist) { b.el.style.display = 'none'; continue; }
    _hv.set(ax, ay, az).project(camera);
    const x = (_hv.x + 1) / 2 * window.innerWidth, y = (1 - _hv.y) / 2 * window.innerHeight;
    const offscreen = _hv.z > 1 || x < -40 || x > window.innerWidth + 40 || y < 10 || y > window.innerHeight + 20;
    b.el.style.left = x + 'px'; b.el.style.top = y + 'px';
    b.el.style.display = offscreen ? 'none' : '';
    b.el.style.opacity = b.t < 0.35 ? String(Math.max(0, b.t / 0.35)) : '1';
  }
}

// ---------- wheel data (data-driven: per-animal lines; later animals / multiplayer reuse it) ----------
// type: 'say' (just talk), or a game action. say[id] = the line (must exist in that cat's voice clips).
const CHAT_WHEEL = [
  { id: 'talk', icon: '💬', label: 'Chat', ui: 'Chat', items: [
    { id: 'hi', icon: '👋', label: 'Hi!', say: { luna: 'Hi!', lexie: "Hi... I'm Lexie.", lavender: 'Hi, hi!' }, react: 'look' },
    { id: 'follow', icon: '🐾', label: 'Follow me!', type: 'follow', say: { luna: 'Follow me!', lexie: 'Follow me... please?', lavender: 'Follow me!' } },
    { id: 'stop', icon: '✋', label: 'Stop', type: 'stop', say: { luna: 'Stop! Stay right there.', lexie: "Okay... I'll stay here.", lavender: "Okay, okay, I'll stop!" } },
    { id: 'overhere', icon: '📣', label: 'Over here!', say: { luna: 'Over here!', lexie: 'Over here...', lavender: 'Over here! Over here!' }, react: 'come' },
    { id: 'feedme', icon: '🐟', label: 'Feed me!', say: { luna: 'Meow! Feed me!', lexie: 'Feed me, please?', lavender: 'Feed me, feed me!' }, react: 'look' },
    { id: 'yay', icon: '🎉', label: 'Yay!', say: { luna: 'Ta-da! Yay!', lexie: 'Yay...!', lavender: 'Yay! Yay!' }, react: 'happy' },
    { id: 'love', icon: '❤️', label: 'Love you', say: { luna: 'Love you!', lexie: 'Purr... I like you.', lavender: 'Love you, love you!' }, react: 'hearts' },
    { id: 'letsplay', icon: '🎈', label: "Let's play!", say: { luna: "Let's play!", lexie: "Let's play? If you want...", lavender: "Mrrow! Let's play!" }, react: 'come' },
  ] },
  { id: 'play', icon: '🎾', label: 'Play', ui: 'Play', items: [
    { id: 'tag', icon: '🏃', label: 'Tag!', type: 'tag', say: { luna: "Tag! You're it!", lexie: "Tag... you're it?", lavender: "Tag! You're it! Zoom!" } },
    { id: 'race', icon: '🏁', label: 'Race!', type: 'race' },
    { id: 'groom', icon: '👅', label: 'Groom', type: 'groom' },
    { id: 'hide', icon: '🙈', label: 'Hide & seek', type: 'hide' },
    { id: 'highpaw', icon: '🙌', label: 'High-paw', type: 'highpaw' },
    { id: 'boop', icon: '👃', label: 'Nose boop', type: 'boop' },
    { id: 'cuddle', icon: '😻', label: 'Cuddle nap', type: 'cuddle' },
    { id: 'followsis', icon: '🐈', label: 'Follow', type: 'followsis' },
  ] },
  { id: 'feel', icon: '❤️', label: 'Feelings', items: [
    { id: 'sleepy', icon: '😴', label: 'Sleepy', say: { luna: 'Beauty sleep time.', lexie: 'So cozy...', lavender: 'Time for a cozy nap.' } },
    { id: 'nap', icon: '🛏️', label: 'Nap time', say: { luna: 'Nap time? Curl up and sleep!', lexie: 'Nap time...', lavender: 'Nap time? No way... okay, maybe.' } },
    { id: 'purr', icon: '💤', label: 'Purr', say: { luna: 'Purr... so sleepy.', lexie: 'Purr...', lavender: 'Purr... so sleepy.' } },
    { id: 'star', icon: '⭐', label: 'Star!', say: { luna: 'Yay! You earned a star!', lexie: 'Yay! You earned a star!', lavender: 'Yay! You earned a star!' }, react: 'happy' },
    { id: 'hooray', icon: '🌟', label: 'Hooray!', say: { luna: 'Hooray! A shiny star!', lexie: 'Hooray! A shiny star!', lavender: 'Hooray! A shiny star!' }, react: 'happy' },
    { id: 'great', icon: '👍', label: 'Great job!', say: { luna: 'Great job!', lexie: 'Great job!', lavender: 'Great job!' }, react: 'happy' },
    { id: 'whoops', icon: '😹', label: 'Whoops!', say: { luna: 'Hehe! Whoops!', lexie: 'Hehe! Whoops!', lavender: 'Hehe! Whoops!' } },
    { id: 'oops', icon: '🙃', label: 'Oops!', say: { luna: 'Oops! Down it goes!', lexie: 'Oops! Down it goes!', lavender: 'Oops! Down it goes!' } },
  ] },
  { id: 'fun', icon: '🧶', label: 'Fun', items: [
    { id: 'couch', icon: '🛋️', label: 'Couch', say: { luna: "Scratch, scratch! I'm decorating the couch!", lexie: "Scratch, scratch! I'm decorating the couch!", lavender: "Scratch, scratch! I'm decorating the couch!" } },
    { id: 'yarn', icon: '🧶', label: 'Yarn', say: { luna: 'Yarn ball! Roll, roll!', lexie: 'Yarn ball! Roll, roll!', lavender: 'Yarn ball! Roll, roll!' } },
    { id: 'box', icon: '📦', label: 'Box', say: { luna: "Shh! I'm hiding in the box!", lexie: "Shh! I'm hiding in the box!", lavender: "Shh! I'm hiding in the box!" } },
    { id: 'plant', icon: '🪴', label: 'Plant', say: { luna: 'Boing! Swinging plant!', lexie: 'Boing! Swinging plant!', lavender: 'Got you, plant! Boing!' } },
    { id: 'peek', icon: '🗄️', label: 'Peek', say: { luna: "What's inside? Let me peek!", lexie: "What's inside? Let me peek!", lavender: "What's inside? Let me peek!" } },
    { id: 'birds', icon: '🐦', label: 'Birds', say: { luna: 'Look outside! Birds!', lexie: 'Look outside! Birds!', lavender: 'Birds! Let me at them!' } },
    { id: 'water', icon: '🥣', label: 'Water', say: { luna: 'Slurp, slurp! Yummy water!', lexie: 'Slurp, slurp! Yummy water!', lavender: 'Slurp, slurp! Yummy water!' } },
    { id: 'grass', icon: '🌿', label: 'Grass', say: { luna: 'Mmm, grass! Grass is a lifestyle!', lexie: 'Mmm, grass! Grass is a lifestyle!', lavender: 'Mmm, grass! Grass is a lifestyle!' } },
  ] },
];
// answers a sister may give to the player's wheel line (existing clips only)
const WHEEL_ANSWERS = {
  hi: { luna: ["Let's play!"], lexie: "Hi... I'm Lexie.", lavender: 'Hi, hi!' },
  letsplay: { luna: "Let's play!", lexie: "Let's play? If you want...", lavender: "Mrrow! Let's play!" },
  yay: { luna: 'Ta-da! Yay!', lexie: 'Yay...!', lavender: 'Yay! Yay!' },
  love: { luna: 'Love you!', lexie: 'Purr... I like you.', lavender: 'Love you, love you!' },
  overhere: { luna: 'Over here!', lexie: 'Over here...', lavender: 'Over here! Over here!' },
  follow: { luna: "Let's play!", lexie: 'Follow me... please?', lavender: 'Follow me!' },
};
// short back-and-forth between two roaming sisters: [opener, answer]
const CAT_CHATS = [
  { a: { luna: 'Hi!', lexie: "Hi... I'm Lexie.", lavender: 'Hi, hi!' }, b: { luna: "Let's play!", lexie: "Mew... you're my friend.", lavender: 'Hi, hi!' }, ai: '👋', bi: '😺' },
  { a: { luna: "Let's play!", lexie: "Let's play? If you want...", lavender: "Mrrow! Let's play!" }, b: { luna: 'Ta-da! Yay!', lexie: 'Yay...!', lavender: 'Yay! Yay!' }, ai: '🎈', bi: '🎉' },
  { a: { luna: 'Love you!', lexie: 'Purr... I like you.', lavender: 'Love you, love you!' }, b: { luna: 'Love you!', lexie: 'Purr... I like you.', lavender: 'Love you, love you!' }, ai: '❤️', bi: '💕' },
];

function wheelLine(item, id = activeId) { return item.say ? (item.say[id] || Object.values(item.say)[0]) : null; }
function pickLine(map, id) { const v = map[id] || Object.values(map)[0]; return Array.isArray(v) ? v[Math.floor(Math.random() * v.length)] : v; }

// say a line from any cat (player or sister), showing caption + voice. force = wheel line.
function catSay(a, text, icon, label) {
  if (!text) return;
  const id = idOf(a);
  if (!canTalk(id)) { animalSound(id, 'auto'); headBubble(a, icon || '💬'); noteSpoken(id, 'sound', 'chat'); return; }
  noteSpoken(id, text, a === cat ? 'wheel' : 'chat');
  if (!save.voice) { headBubble(a, icon || '💬', label); return; }
  say(text, id);
  headBubble(a, icon || '💬', label);
}

// ---------- wheel UI ----------
let wheelOpen = false, wheelTab = 0;
const wheelLockUntil = {};
function buildWheelTabs() {
  const t = $('wheelTabs'); t.innerHTML = '';
  CHAT_WHEEL.forEach((tab, i) => {
    const b = document.createElement('button'); b.className = 'wtab' + (i === wheelTab ? ' sel' : '');
    b.dataset.tab = tab.id; b.setAttribute('aria-label', tab.label);
    b.innerHTML = '<span class="tIco">' + tab.icon + '</span><span class="tLbl">' + tab.label + '</span>';
    b.onclick = e => { e.stopPropagation(); wheelTab = i; buildWheelTabs(); buildWheelBubbles(); sfx.pop && sfx.pop(); };
    t.appendChild(b);
  });
}
function wheelCenter() {
  const r = $('chatBtn').getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 };
}
function buildWheelBubbles() {
  const box = $('wheelBubbles'); box.innerHTML = '';
  const items = CHAT_WHEEL[wheelTab].items.slice(0, 8);
  const c = wheelCenter();
  const W = window.innerWidth, H = window.innerHeight, portrait = W < H;
  const bs = portrait ? 76 : (H < 430 ? 74 : 86);
  const R = portrait ? Math.min(150, W * 0.36) : Math.min(170, H * 0.42);
  // arc from pointing up to pointing left
  const a0 = portrait ? -Math.PI * 0.98 : -Math.PI * 0.92, a1 = portrait ? -Math.PI * 0.30 : -Math.PI * 0.50;
  items.forEach((it, i) => {
    let x, y;
    if (portrait) { // two columns of 4 in the middle of the screen, clear of the buttons
      const col = i % 2, row = Math.floor(i / 2);
      x = col ? W - bs / 2 - 10 : bs / 2 + 10;   // portrait: one column each side, so the cat in the middle stays visible
      y = Math.max(H * 0.30, 252 + bs / 2) + row * (bs + 12);
    } else {
      // landscape: two rows of up to 4, centred above the action buttons
      const per = Math.ceil(items.length / 2), row = Math.floor(i / per), col = i % per;
      const gap = bs + 8;
      x = c.x - (per - 1) * gap / 2 + col * gap - (row ? gap * 0.0 : 0);
      // stack the rows upward from just above the action buttons so they never overlap them or each other
      const aTop = $('actions').getBoundingClientRect().top || (H - 100);
      const rows = Math.ceil(items.length / per);
      y = aTop - 8 - bs / 2 - (rows - 1 - row) * (bs + 4);
      if (x > W - bs) x -= 0;
    }
    x = THREE.MathUtils.clamp(x, bs / 2 + 4, W - bs / 2 - 4);
    let yMax = H - bs / 2 - 4;
    if (!portrait) { const ar = $('actions').getBoundingClientRect(); if (ar.height) yMax = Math.min(yMax, ar.top - bs / 2 - 8); }   // landscape: keep the wheel above the action buttons
    y = THREE.MathUtils.clamp(y, bs / 2 + 70, yMax);
    const b = document.createElement('button');
    b.className = 'wbub'; b.dataset.item = it.id; b.setAttribute('aria-label', it.label);
    b.style.left = x + 'px'; b.style.top = y + 'px'; b.style.animationDelay = (i * 0.02) + 's';
    if ((wheelLockUntil[it.id] || 0) > performance.now()) b.classList.add('locked');
    if ((it.type === 'tag' && TAG.on) || (it.type === 'hide' && HS.on) || (it.type === 'follow' && FOLLOW.line) || (it.type === 'followsis' && FOLLOW.sister)) b.classList.add('active');
    b.innerHTML = '<span class="bIco">' + it.icon + '</span><span class="bLbl">' + it.label + '</span>';
    b.onclick = e => { e.stopPropagation(); chooseWheelItem(it); };
    box.appendChild(b);
  });
  // tabs sit above the bubbles
  const tabs = $('wheelTabs');
  // sit under the top bar so the pause button stays tappable while the wheel is open
  tabs.style.right = ''; tabs.style.left = '50%'; tabs.style.transform = 'translateX(-50%)'; tabs.style.top = 'calc(max(8px, env(safe-area-inset-top)) + 56px)';
}
function openWheel() {
  wheelOpen = true; captionT = 0; if ($('caption')) $('caption').classList.add('hidden'); $('minimap').style.visibility = 'hidden'; $('wheel').classList.remove('hidden'); $('chatBtn').classList.add('open');
  buildWheelTabs(); buildWheelBubbles();
}
function closeWheel() { wheelOpen = false; $('minimap').style.visibility = ''; $('wheel').classList.add('hidden'); $('chatBtn').classList.remove('open'); }
$('wheel').addEventListener('pointerdown', e => { if (e.target === $('wheel') || e.target === $('wheelBubbles')) closeWheel(); });
// tapping anywhere outside the wheel (the game view sits above the wheel layer) closes it
document.addEventListener('pointerdown', e => { if (!wheelOpen) return; const t = e.target; if (t && t.closest && (t.closest('#wheel') || t.closest('#chatBtn'))) return; closeWheel(); }, true);
window.addEventListener('resize', () => { if (wheelOpen) buildWheelBubbles(); });

function chooseWheelItem(it) {
  const now = performance.now();
  closeWheel();   // any tap on a chat line closes the whole wheel, even a repeated (locked) one
  if ((wheelLockUntil[it.id] || 0) > now) return;
  wheelLockUntil[it.id] = now + SOCIAL.wheelLock * 1000;
  sayWheel(it.id);
}
function findWheelItem(id) { for (const t of CHAT_WHEEL) for (const it of t.items) if (it.id === id) return it; return null; }

function sayWheel(id) {
  const it = findWheelItem(id); if (!it || !playing) return null;
  wakeUp();
  const type = it.type || 'say';
  // toggle games off with the same bubble
  if (type === 'tag' && TAG.on) { stopTag(true); return 'tag-stop'; }
  if (type === 'hide' && HS.on) { stopHS(); return 'hide-stop'; }
  if (type === 'followsis' && FOLLOW.sister) { stopFollowSister(); return 'followsis-stop'; }
  if (typeof MP !== 'undefined' && MP && MP.enabled) MP.sendChat(id);
  const line = wheelLine(it);
  if (it.id === 'purr' && !canTalk(activeId)) { try { catSfxPlay('purr', { vol: 0.85 }); } catch (e) {} headBubble(cat, '💗', it.label); }   // talking cats purr via say() below
  else if (!canTalk(activeId)) { say('', activeId); headBubble(cat, it.icon, ''); }
  else if (line) catSay(cat, line, it.icon, it.label); else headBubble(cat, it.icon, it.label);
  // wheel lines always play; reset everyone's talk timer so nobody talks over the line
  for (const a of [activeId, ...npcs.map(n => n.id)]) lastSpoke[a] = performance.now();
  npcTalkT = Math.max(npcTalkT, 3);
  if (type === 'tag') { if (HS.on) stopHS(); startTag(); return type; }
  if (type === 'hide') { startHS(); return type; }
  if (type === 'follow') { startFollowLine(); return type; }
  if (type === 'stop') { stopFollowLine(); stopFollowSister(); return type; }
  if (type === 'race') { interactWith('race'); return type; }
  if (['groom', 'pounce', 'highpaw', 'boop', 'cuddle'].includes(type)) { interactWith(type); return type; }
  if (type === 'followsis') { const n = nearestAnySister(6); if (n) followSister(n); return type; }
  reactToWheel(it);
  maybeAnswer(it);
  return type;
}

function nearestAnySister(maxD = 99) {
  let best = null, bd = maxD;
  for (const n of npcs) { if (!n.model) continue; const d = dist2(n.pos.x, n.pos.z, cat.pos.x, cat.pos.z); if (d < bd) { bd = d; best = n; } }
  return best;
}
function faceTo(a, b) { a.yaw = Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z); }
function socialBusy() { return TAG.on || FOLLOW.line || !!RACE.on || npcs.some(n => n.social && n.social.kind === 'interact'); }
function freeSocial(n) { return n.model && !n.social && n.pos.y < 0.3; }

// simple reactions to wheel lines (no extra talking)
function reactToWheel(it) {
  for (const n of npcs) {
    if (!freeSocial(n) || FOLLOW.sister === n) continue;
    const d = dist2(n.pos.x, n.pos.z, cat.pos.x, cat.pos.z);
    if (d > 7) continue;
    if (it.react === 'look' || it.react === 'happy') { faceTo(n, cat); if (it.react === 'happy') spawnHeart(n.pos.x, n.pos.y + 1.0, n.pos.z, '✨'); }
    if (it.react === 'hearts') { faceTo(n, cat); for (let i = 0; i < 2; i++) setTimeout(() => spawnHeart(n.pos.x + (Math.random() - .5) * .4, n.pos.y + 1.0, n.pos.z, '💖'), i * 250); }
    if (it.react === 'come' && d > 1.2) {
      const shy = n.cfg.traits.personalSpace > 0;
      if (shy && it.id === 'letsplay' && Math.random() < 0.3) continue;
      finishTask(n);
      startTask(n, { kind: 'comeHere', x: cat.pos.x, z: cat.pos.z, h: 0, run: n.id === 'lavender', dur: 1.6, pose: 'cute' });
    }
  }
}
let answerTimer = null;
function maybeAnswer(it) {
  const ans = WHEEL_ANSWERS[it.id]; if (!ans || !save.voice) return;
  const n = npcs.filter(o => freeSocial(o) && dist2(o.pos.x, o.pos.z, cat.pos.x, cat.pos.z) < 6).sort((a, b) => dist2(a.pos.x, a.pos.z, cat.pos.x, cat.pos.z) - dist2(b.pos.x, b.pos.z, cat.pos.x, cat.pos.z))[0];
  if (!n || Math.random() > SOCIAL.answerChance) return;
  clearTimeout(answerTimer);
  answerTimer = setTimeout(() => {
    if (!playing || !npcs.includes(n)) return;
    faceTo(n, cat);
    catSay(n, pickLine(ans, n.id), '💬');
  }, 1700);
}

// ---------- steering for social movement (uses the same collision as the roaming AI) ----------
function socialSteer(n, tx, tz, dt, sp, arrive = 0.25) {
  const dx = tx - n.pos.x, dz = tz - n.pos.z, d = Math.hypot(dx, dz);
  let anim = 'idle';
  if (d > arrive) {
    const step = Math.min(sp, d / Math.max(dt, 0.016));
    const mx = dx / d * step * dt, mz = dz / d * step * dt;
    const ox = n.pos.x, oz = n.pos.z;
    if (!npcBlocked(n, n.pos.x + mx, n.pos.z)) n.pos.x += mx;
    if (!npcBlocked(n, n.pos.x, n.pos.z + mz)) n.pos.z += mz;
    const moved = Math.hypot(n.pos.x - ox, n.pos.z - oz);
    n.socStuck = moved < step * dt * 0.3 ? (n.socStuck || 0) + dt : 0;
    if (n.socStuck > 0.35) {   // slide around the obstacle
      const sx = -dz / d, sz = dx / d, side = n.socSide || (n.socSide = Math.random() < 0.5 ? 1 : -1);
      const px = n.pos.x + sx * side * sp * dt, pz = n.pos.z + sz * side * sp * dt;
      if (!npcBlocked(n, px, pz)) { n.pos.x = px; n.pos.z = pz; } else n.socSide = -side;
      if (n.socStuck > 3) n.socStuck = 0;
    }
    const stepX = n.pos.x - ox, stepZ = n.pos.z - oz;
    const faceYaw = Math.hypot(stepX, stepZ) > 0.002 ? Math.atan2(stepX, stepZ) : Math.atan2(dx, dz);
    let dyaw = faceYaw - n.yaw; while (dyaw > Math.PI) dyaw -= Math.PI * 2; while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    n.yaw += dyaw * Math.min(1, dt * 10);
    anim = sp > 2.6 ? 'run' : 'walk';
  }
  return { d, anim };
}
function freePointNear(x, z, r, n) {
  for (let k = 0; k < 12; k++) {
    const a = k / 12 * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    if (!npcBlocked({ pos: new THREE.Vector3(px, 0, pz) }, px, pz)) return { x: px, z: pz };
  }
  return { x, z };
}
function endSocialNpc(n) {
  n.social = null; n.socStuck = 0;
  finishTask(n);
}
function finishNpcAnim(n, anim) {
  if (n.hop) anim = 'jump';
  if (anim === 'sleep' && !n.actions.sleep) anim = 'idle';
  if (!n.actions[anim]) anim = 'idle';
  playAnimOn(n, anim, 0.2);
  if (n.actions.walk) n.actions.walk.timeScale = 1.4;
  n.root.position.copy(n.pos);
  n.root.rotation.y = n.yaw;
}

// ---------- TAG ----------
const TAG = { on: false, it: null, t: 0, grace: 0, score: 0, tags: {}, marker: null, hudT: 0 };
{
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 10, 64, 64, 62); grd.addColorStop(0, '#fff6a8'); grd.addColorStop(1, '#ffcf3300');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  g.font = '70px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🐾', 64, 70);
  TAG.marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthTest: false }));
  TAG.marker.scale.setScalar(1.15); TAG.marker.renderOrder = 999; TAG.marker.visible = false; scene.add(TAG.marker);
}
function tagPlayers() { return [cat, ...npcs.filter(n => n.model)]; }
function startTag() {
  if (!npcs.some(n => n.model)) return;
  FOLLOW.line = false; stopFollowSister(true); if (RACE.on) endRace(true);
  for (const n of npcs) { n.social = null; finishTask(n); }
  TAG.on = true; TAG.t = 0; TAG.grace = 1.0; TAG.score = 0; TAG.tags = {};
  TAG.it = cat;   // the player starts "it"
  $('tagHud').classList.remove('hidden');
  $('tagDone').classList.remove('hidden');
  updateTagHud();
}
function stopTag(byWheel = false) {
  if (!TAG.on) return;
  TAG.on = false; TAG.marker.visible = false;
  $('tagDone').classList.add('hidden');
  for (const n of npcs) if (n.social && n.social.kind === 'tag') endSocialNpc(n);
  showTagScore();
  TAG.it = null;
}
function passIt(from, to) {
  TAG.it = to; TAG.grace = SOCIAL.tagGrace;
  const key = idOf(from);
  TAG.tags[key] = (TAG.tags[key] || 0) + 1;
  if (from === cat) TAG.score++;
  spawnHeart((from.pos.x + to.pos.x) / 2, 1.1, (from.pos.z + to.pos.z) / 2, '🐾');
  sfx.pop && sfx.pop();
  headBubble(to, '🐾', "It's me!");
  updateTagHud();
}
function updateTagHud() {
  if (!TAG.on) return;
  const it = TAG.it;
  $('tagIt').innerHTML = it ? '<img alt="" src="' + picOf(it) + '">' : '';
  $('tagTime').textContent = '';
  $('tagScore').textContent = '⭐ ' + TAG.score;
}
let tagScoreTimer = null;
function showTagScore() {
  const hud = $('tagHud');
  const all = tagPlayers();
  hud.innerHTML = '<span>🏁</span>' + all.map(a => '<span><img alt="" src="' + picOf(a) + '">🐾' + (TAG.tags[idOf(a)] || 0) + '</span>').join('') + '<span>⭐ ' + TAG.score + '</span>';
  hud.classList.remove('hidden');
  if (TAG.score > 0) { for (let i = 0; i < Math.min(6, TAG.score); i++) setTimeout(() => spawnHeart(cat.pos.x + (Math.random() - .5), 1 + Math.random(), cat.pos.z + (Math.random() - .5), '⭐'), i * 120); sfx.fanfare && sfx.fanfare(); }
  clearTimeout(tagScoreTimer);
  tagScoreTimer = setTimeout(() => { hud.classList.add('hidden'); hud.style.pointerEvents = ''; hud.innerHTML = '<span class="thIco">🐾</span><span id="tagIt"></span><span class="thTime" id="tagTime"></span><span id="tagScore">⭐ 0</span>'; }, 5000);
}
function tagSpeed(n, chase) {
  const base = n.id === 'lavender' ? 2.15 : n.id === 'lexie' ? 1.6 : 1.9;
  return base * (chase ? 1.0 : 0.92);
}
function updateTag(dt) {
  if (!TAG.on) return;
  { const now = performance.now(); TAG.grace -= Math.min(0.25, (now - (TAG.lastReal || now)) / 1000); TAG.lastReal = now; }   // real seconds; no timer: tag goes on until the player taps Done or the wheel's Tag bubble
  TAG.hudT -= dt; if (TAG.hudT <= 0) { TAG.hudT = 0.25; updateTagHud(); }
  const it = TAG.it;
  if (it) {
    TAG.marker.visible = true;
    TAG.marker.position.set(it.pos.x, it.pos.y + 1.75 + Math.sin(performance.now() / 200) * 0.08, it.pos.z);
  }
  if (TAG.grace > 0 || !it) return;
  for (const a of tagPlayers()) {
    if (a === it) continue;
    if (a === cat && !cat.grounded) continue;
    if (Math.abs(a.pos.y - it.pos.y) > 0.6) continue;
    if (dist2(a.pos.x, a.pos.z, it.pos.x, it.pos.z) < SOCIAL.tagTouch) {
      // whoever is "it" touches someone (or is touched): "it" passes to the other cat
      passIt(it, a); return;
    }
  }
}
function updateTagNpc(n, dt) {
  const s = n.social;
  let anim = 'idle';
  if (n.hop) { return false; }
  const it = TAG.it;
  if (it === n) {
    let tgt = null, bd = 1e9;
    for (const a of tagPlayers()) { if (a === n) continue; const d = dist2(a.pos.x, a.pos.z, n.pos.x, n.pos.z); if (d < bd) { bd = d; tgt = a; } }
    // a sister who is "it" mostly goes after the player, but sometimes chases the other sister
    if (!s.chase || !tagPlayers().includes(s.chase) || s.chase === n || (s.chaseT = (s.chaseT || 0) - dt) <= 0) {
      s.chaseT = 4 + Math.random() * 3;
      const others = tagPlayers().filter(a => a !== n);
      s.chase = (Math.random() < 0.7 || others.length < 2) ? (others.includes(cat) ? cat : others[0]) : others.find(a => a !== cat) || cat;
    }
    tgt = s.chase || tgt;
    // short rest every few seconds so young kids can get away
    s.runT = (s.runT || 0) + dt;
    if (s.runT > 5) { if (s.runT < 6) { finishNpcAnim(n, 'idle'); return true; } s.runT = 0; }
    if (tgt) anim = socialSteer(n, tgt.pos.x, tgt.pos.z, dt, tagSpeed(n, true), 0.3).anim;
  } else if (it) {
    const d = dist2(n.pos.x, n.pos.z, it.pos.x, it.pos.z);
    const fleeD = n.id === 'lexie' ? 3.6 : 3.0;
    if (d < fleeD) {
      s.retarget = (s.retarget || 0) - dt;
      if (!s.goal || s.retarget <= 0 || dist2(n.pos.x, n.pos.z, s.goal.x, s.goal.z) < 0.5) {
        const away = Math.atan2(n.pos.x - it.pos.x, n.pos.z - it.pos.z) + (Math.random() - 0.5) * 1.2;
        let gx = n.pos.x + Math.sin(away) * 3.2, gz = n.pos.z + Math.cos(away) * 3.2;
        const inside = npcInside(n);
        gx = THREE.MathUtils.clamp(gx, inside ? -HX + 0.8 : -YX + 1, inside ? HX - 0.8 : YX - 1);
        gz = THREE.MathUtils.clamp(gz, inside ? ZB + 0.8 : ZF + 1, inside ? ZF - 0.8 : YF - 1);
        if (npcBlocked(n, gx, gz)) { const p = freeFloorPoint(inside); gx = p.x; gz = p.z; }
        s.goal = { x: gx, z: gz }; s.retarget = 1.2;
        s.poseT = n.id === 'luna' && Math.random() < 0.25 ? 0.7 : 0;   // Luna stops now and then to pose
      }
      if (s.poseT > 0) { s.poseT -= dt; anim = 'cute'; faceTo(n, it); }
      else anim = socialSteer(n, s.goal.x, s.goal.z, dt, tagSpeed(n, false) * (n.id === 'lexie' ? 0.9 : 1), 0.3).anim;
    } else {
      anim = 'idle'; faceTurn(n, it, dt);
    }
  }
  finishNpcAnim(n, anim);
  return true;
}
function faceTurn(a, b, dt) {
  const t = Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z);
  let d = t - a.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
  a.yaw += d * Math.min(1, dt * 6);
}

// ---------- FOLLOW ME (sisters follow the player in a line) ----------
const FOLLOW = { line: false, t: 0, trail: [], sister: null, sisterTrail: [] };
function startFollowLine() {
  if (TAG.on) stopTag();
  if (RACE.on) endRace(true);
  stopFollowSister(true);
  FOLLOW.line = true; FOLLOW.t = SOCIAL.followLength; FOLLOW.trail = [{ x: cat.pos.x, z: cat.pos.z }];
  const list = npcs.filter(n => n.model && n.pos.y < 0.3).sort((a, b) => dist2(a.pos.x, a.pos.z, cat.pos.x, cat.pos.z) - dist2(b.pos.x, b.pos.z, cat.pos.x, cat.pos.z));
  list.forEach((n, i) => { finishTask(n); n.social = { kind: 'followLine', idx: i }; });
  updateFollowHud();
}
function stopFollowLine() {
  if (!FOLLOW.line) return;
  FOLLOW.line = false;
  for (const n of npcs) if (n.social && n.social.kind === 'followLine') { endSocialNpc(n); spawnHeart(n.pos.x, n.pos.y + 1, n.pos.z, '✋'); }
  updateFollowHud();
}
function recordTrail(trail, x, z) {
  const last = trail[trail.length - 1];
  if (!last || Math.hypot(x - last.x, z - last.z) > 0.12) { trail.push({ x, z }); if (trail.length > 400) trail.shift(); }
}
// point on the trail that is "dist" metres behind the head
function trailPoint(trail, dist) {
  let acc = 0;
  for (let i = trail.length - 1; i > 0; i--) {
    const a = trail[i], b = trail[i - 1];
    const seg = Math.hypot(a.x - b.x, a.z - b.z);
    if (acc + seg >= dist) { const k = (dist - acc) / (seg || 1); return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }; }
    acc += seg;
  }
  return trail[0] || { x: cat.pos.x, z: cat.pos.z };
}
function updateFollowLine(dt) {
  if (!FOLLOW.line) return;
  FOLLOW.t -= dt;
  if (FOLLOW.t <= 0) { stopFollowLine(); return; }
  if (cat.pos.y < 0.3) recordTrail(FOLLOW.trail, cat.pos.x, cat.pos.z);
}
function updateFollowLineNpc(n, dt) {
  const s = n.social;
  if (n.hop) return false;
  if (n.pos.y > 0.3) { finishNpcAnim(n, 'idle'); return true; }
  const p = trailPoint(FOLLOW.trail, SOCIAL.followGap * (s.idx + 1));
  const d0 = dist2(n.pos.x, n.pos.z, p.x, p.z);
  const sp = (d0 > 3 ? 3.8 : d0 > 1.4 ? 2.6 : 1.8) * (n.id === 'lexie' ? 0.95 : n.id === 'lavender' ? 1.1 : 1);
  const r = socialSteer(n, p.x, p.z, dt, sp, 0.3);
  if (r.d <= 0.3) faceTurn(n, cat, dt);
  finishNpcAnim(n, r.anim);
  return true;
}

// ---------- FOLLOW A SISTER (player auto-follows a roaming sister) ----------
function followSister(n) {
  if (!n) return;
  if (TAG.on) stopTag(); stopFollowLine();
  FOLLOW.sister = n; FOLLOW.sisterTrail = [{ x: n.pos.x, z: n.pos.z }];
  clearTarget();
  headBubble(cat, '🐾', 'Follow');
  updateFollowHud();
}
function stopFollowSister(quiet = false) {
  if (!FOLLOW.sister) return;
  FOLLOW.sister = null; moveTarget.on = false;
  if (!quiet) headBubble(cat, '✋');
  updateFollowHud();
}
function updateFollowSister(dt) {
  const n = FOLLOW.sister; if (!n) return;
  if (!npcs.includes(n)) { stopFollowSister(true); return; }
  const k = keyAxis();
  if (Math.hypot(input.x + k.x, input.y + k.y) > 0.12) { stopFollowSister(); return; }
  if (n.pos.y < 0.3) recordTrail(FOLLOW.sisterTrail, n.pos.x, n.pos.z);
  const p = trailPoint(FOLLOW.sisterTrail, 1.2);
  const d = dist2(cat.pos.x, cat.pos.z, p.x, p.z);
  if (d > 0.35 && cat.grounded) { moveTarget.on = true; moveTarget.x = p.x; moveTarget.z = p.z; followAuto = true; }
  else if (followAuto) { moveTarget.on = false; followAuto = false; }
}
let followAuto = false;
function updateFollowHud() {
  const hud = $('followHud');
  const pics = [];
  if (FOLLOW.line) for (const n of npcs) if (n.social && n.social.kind === 'followLine') pics.push(n.cfg.pic);
  if (FOLLOW.sister) pics.push(FOLLOW.sister.cfg.pic);
  hud.classList.toggle('hidden', !pics.length || TAG.on);
  $('followPics').innerHTML = pics.map(p => '<img alt="" src="' + p + '">').join('');
  $('followBtn').classList.toggle('on', !!FOLLOW.sister);
}
let followBtnNpc = null;
function catcherAlertActive() {
  if (typeof CATCH === 'undefined') return false;
  if (CATCH.held || CATCH.inCage) return true;
  if (CATCH.list && CATCH.list.some(c => c.state === 'sneak' || c.state === 'grab' || c.state === 'exitVan' || c.state === 'carry' || c.state === 'npcChase' || c.state === 'npcCarry')) return true;
  if (captionT > 0 && /catcher/i.test(($('caption') && $('caption').textContent) || '')) return true;
  return false;
}
function updateFollowBtn() {
  const fb = $('followBtn');
  const alertOn = catcherAlertActive();
  if (alertOn) { followBtnNpc = null; }
  else if (FOLLOW.sister) { followBtnNpc = FOLLOW.sister; }
  else {
    const near = TAG.on || RACE.on ? null : nearestAnySister(2.6);
    followBtnNpc = (near && near.cfg && near.cfg.kind === 'cat') ? near : null;
  }
  const show = !!followBtnNpc && playing && !wheelOpen && !alertOn;
  fb.classList.toggle('hidden', !show);
  if (show && fb.dataset.pic !== followBtnNpc.cfg.pic) { fb.dataset.pic = followBtnNpc.cfg.pic; fb.querySelector('.fbPic').innerHTML = '<img alt="" src="' + followBtnNpc.cfg.pic + '">'; }
}
$('followBtn').addEventListener('pointerdown', e => {
  e.preventDefault(); e.stopPropagation();
  if (FOLLOW.sister) stopFollowSister(); else if (followBtnNpc) followSister(followBtnNpc);
});
canvas.addEventListener('pointerup', e => {
  if (!playing || wheelOpen) return;
  const ndc = new THREE.Vector2(e.clientX / window.innerWidth * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  tapRay.setFromCamera(ndc, camera);
  for (const n of npcs) {
    if (!n.model) continue;
    const hits = tapRay.intersectObject(n.model, true);
    if (hits.length) { if (FOLLOW.sister === n) stopFollowSister(); else followSister(n); return; }
  }
});

// ---------- cat-to-cat chat between roaming sisters ----------
let catChatT = 18, catChatStep = null;
function updateCatChat(dt) {
  if (catChatStep) {
    catChatStep.t -= dt;
    if (catChatStep.t <= 0) {
      const { b, line, icon } = catChatStep; catChatStep = null;
      if (npcs.includes(b) && save.voice && spokeAgo(b.id) >= 3) catSay(b, line, icon);
    }
    return;
  }
  catChatT -= dt;
  if (catChatT > 0) return;
  catChatT = 4;
  if (!save.voice || socialBusy() || captionT > 0 || Math.random() > SOCIAL.chatChance * 0.25) return;
  const talkers = npcs.filter(n => n.model && n.pos.y < 0.2 && !(n.task && n.task.pose === 'sleep'));
  for (const a of talkers) for (const b of talkers) {
    if (a === b || dist2(a.pos.x, a.pos.z, b.pos.x, b.pos.z) > 2.2) continue;
    const cd = TALK.cooldown / TALK.npcFactor;
    if (spokeAgo(a.id) < cd || spokeAgo(b.id) < cd) continue;
    if (dist2(a.pos.x, a.pos.z, cat.pos.x, cat.pos.z) > 7) continue;
    const c = CAT_CHATS[Math.floor(Math.random() * CAT_CHATS.length)];
    for (const [me, other] of [[a, b], [b, a]]) { finishTask(me); me.task = { kind: 'chat', x: me.pos.x, z: me.pos.z, h: me.pos.y, here: true, dur: 3.2, pose: 'cute' }; me.phase = 'do'; me.t = 3.2; me.didSay = true; faceTo(me, other); }
    npcTalkT = 6;
    catSay(a, pickLine(c.a, a.id), c.ai);
    catChatStep = { b, line: pickLine(c.b, b.id), icon: c.bi, t: 1.9 };
    catChatT = SOCIAL.chatEvery * (0.8 + Math.random() * 0.6);
    return;
  }
}

// ---------- interactive cat-to-cat play: groom, pounce, high-paw, nose boop, cuddle nap, race ----------
const INTERACT_ICON = { groom: '👅', pounce: '🐆', highpaw: '🙌', boop: '👃', cuddle: '😻', race: '🏁' };
const INTERACT = { cur: null };
function clearInteractions() {
  INTERACT.cur = null;
  for (const n of npcs) if (n.social && n.social.kind === 'interact') endSocialNpc(n);
  playerPose = null;
}
let playerPose = null;   // { pose, t, wig }
function interactWith(kind, target = null) {
  if (TAG.on) stopTag();
  if (RACE.on && kind !== 'race') endRace(true);
  const n = target || nearestAnySister(kind === 'race' ? 8 : 5.5);
  if (!n) { headBubble(cat, '❓', 'No sister near'); return false; }
  if (kind === 'race') return startRace(n);
  stopFollowLine(); stopFollowSister(true); clearInteractions();
  finishTask(n);
  const spot = freePointNear(n.pos.x, n.pos.z, 0.75, n);
  // player walks over: use the auto-move target
  moveTarget.on = true; moveTarget.x = spot.x; moveTarget.z = spot.z;
  n.social = { kind: 'interact', what: kind, phase: 'wait', t: 0, spot };
  INTERACT.cur = { kind, n, t: 0, started: false };
  return true;
}
function personalityPose(n, kind) {
  if (kind === 'cuddle') return 'sleep';
  if (n.id === 'lexie' && kind === 'pounce') return 'idle1';
  return 'cute';
}
function updateInteract(dt) {
  const c = INTERACT.cur; if (!c) return;
  const n = c.n;
  if (!npcs.includes(n)) { clearInteractions(); return; }
  c.t += dt;
  const d = dist2(cat.pos.x, cat.pos.z, n.pos.x, n.pos.z);
  if (!c.started) {
    if (d < 1.15 || c.t > 5) {
      c.started = true; c.t = 0; moveTarget.on = false;
      faceTo(cat, n); faceTo(n, cat);
      n.social.phase = 'do';
      const dur = c.kind === 'cuddle' ? 9 : 3.6;
      n.social.t = dur; c.dur = dur;
      headBubble(cat, INTERACT_ICON[c.kind], '', 2);
      setTimeout(() => { if (INTERACT.cur === c) headBubble(n, c.kind === 'cuddle' ? '💤' : c.kind === 'groom' ? '💗' : '💞', '', 2); }, 600);
      if (c.kind === 'pounce') { playerPose = { pose: 'pounce', t: 0.6 }; sfx.boing && sfx.boing(0.6); }
      if (c.kind === 'cuddle') { playerPose = { pose: 'sleep', t: dur }; }
      if (c.kind === 'boop' || c.kind === 'highpaw') sfx.meow(activeId, 0.5);
    } else if (!moveTarget.on && c.t > 1.0) { moveTarget.on = true; const s = freePointNear(n.pos.x, n.pos.z, 0.75, n); moveTarget.x = s.x; moveTarget.z = s.z; }
    return;
  }
  // during: hearts / sparkles
  c.fx = (c.fx || 0) - dt;
  if (c.fx <= 0) {
    c.fx = 0.45;
    const emo = c.kind === 'cuddle' ? '💤' : c.kind === 'groom' ? '💗' : c.kind === 'pounce' ? '✨' : '💖';
    const a = Math.random() < 0.5 ? cat : n;
    spawnHeart(a.pos.x + (Math.random() - .5) * .3, a.pos.y + 0.9, a.pos.z, emo);
  }
  if (c.kind !== 'cuddle') { faceTurn(cat, n, dt); }
  if (c.t >= c.dur) {
    if (c.kind === 'cuddle') { playerPose = null; spawnHeart(cat.pos.x, 1, cat.pos.z, '😺'); }
    clearInteractions();
  }
}
function updateInteractNpc(n, dt) {
  const s = n.social;
  if (n.hop) return false;
  let anim = 'idle';
  if (s.phase === 'wait') {
    faceTurn(n, cat, dt);
    s.t += dt;
    if (s.t > 7) { endSocialNpc(n); if (INTERACT.cur && INTERACT.cur.n === n) INTERACT.cur = null; return true; }
  } else {
    s.t -= dt;
    faceTurn(n, cat, dt);
    anim = personalityPose(n, s.what);
    if (s.what === 'pounce' && n.id !== 'lexie') { n.model.position.y = Math.abs(Math.sin(s.t * 6)) * 0.08; }
    if (s.what === 'groom') n.model.rotation.z = Math.sin(performance.now() / 160) * 0.08;
    if (s.t <= 0) { n.model.rotation.z = 0; n.model.position.y = 0; endSocialNpc(n); return true; }
  }
  finishNpcAnim(n, anim);
  return true;
}
// player pose overlay (sleep / pounce) for cuddle & pounce
function applyPlayerPose(dt) {
  if (!playerPose || !cat.model) return;
  playerPose.t -= dt;
  if (playerPose.pose === 'sleep') {
    playAnim('sleep', 0.3);
    cat.model.rotation.z = Math.sin(performance.now() / 700) * 0.03;
  } else if (playerPose.pose === 'pounce') {
    playAnim('jump', 0.1);
    cat.model.position.y = Math.sin(Math.min(1, 1 - playerPose.t / 0.6) * Math.PI) * 0.25;
  }
  if (playerPose.t <= 0) { playerPose = null; cat.model.rotation.z = 0; cat.model.position.y = 0; }
}

// ---------- race to a marked spot ----------
const RACE = { on: false, n: null, goal: null, marker: null, phase: '', t: 0, winner: null };
{
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d'); g.font = '100px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🏁', 64, 70);
  RACE.marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthTest: false }));
  RACE.marker.scale.setScalar(1.1); RACE.marker.visible = false; scene.add(RACE.marker);
}
function startRace(n) {
  stopFollowLine(); stopFollowSister(true); clearInteractions();
  const inside = cat.pos.z < ZF + 0.3;
  let goal = null;
  for (let i = 0; i < 20 && !goal; i++) { const p = freeFloorPoint(inside); const d = dist2(p.x, p.z, cat.pos.x, cat.pos.z); if (d > 3.5 && d < 9) goal = p; }
  if (!goal) goal = freeFloorPoint(inside);
  RACE.on = true; RACE.n = n; RACE.goal = goal; RACE.phase = 'count'; RACE.t = 3.2; RACE.winner = null;
  RACE.marker.visible = true; RACE.marker.position.set(goal.x, 1.0, goal.z);
  finishTask(n); n.social = { kind: 'race' };
  moveTarget.on = false;
  showRaceCount('3️⃣');
  return true;
}
function showRaceCount(txt) { const el = $('raceCount'); el.textContent = txt; el.classList.remove('hidden'); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; }
function endRace(quiet = false) {
  if (!RACE.on) return;
  RACE.on = false; RACE.marker.visible = false; moveTarget.on = false;
  $('raceCount').classList.add('hidden');
  for (const n of npcs) if (n.social && n.social.kind === 'race') endSocialNpc(n);
}
function updateRace(dt) {
  if (!RACE.on) return;
  const n = RACE.n;
  if (!npcs.includes(n)) { endRace(true); return; }
  RACE.t -= dt;
  RACE.marker.position.y = 1.0 + Math.sin(performance.now() / 250) * 0.1;
  if (RACE.phase === 'count') {
    faceTurn(cat, { pos: new THREE.Vector3(RACE.goal.x, 0, RACE.goal.z) }, dt);
    if (RACE.t < 2.2 && RACE.shown !== 2) { RACE.shown = 2; showRaceCount('2️⃣'); }
    if (RACE.t < 1.2 && RACE.shown !== 1) { RACE.shown = 1; showRaceCount('1️⃣'); }
    if (RACE.t <= 0.2) { RACE.phase = 'go'; RACE.shown = 0; RACE.t = 25; showRaceCount('🏁'); setTimeout(() => { if (RACE.phase === 'go') $('raceCount').classList.add('hidden'); }, 900); moveTarget.on = true; moveTarget.x = RACE.goal.x; moveTarget.z = RACE.goal.z; }
    return;
  }
  if (RACE.phase === 'go') {
    const dp = dist2(cat.pos.x, cat.pos.z, RACE.goal.x, RACE.goal.z), dn = dist2(n.pos.x, n.pos.z, RACE.goal.x, RACE.goal.z);
    if (dp < 0.8 || dn < 0.7 || RACE.t <= 0) {
      RACE.winner = dp <= dn ? cat : n;
      RACE.phase = 'done'; RACE.t = 3;
      moveTarget.on = false;
      headBubble(RACE.winner, '⭐', 'Winner!', 3);
      spawnHeart(RACE.winner.pos.x, RACE.winner.pos.y + 1.3, RACE.winner.pos.z, '⭐');
      showRaceCount(RACE.winner === cat ? '⭐🏆' : '⭐');
      setTimeout(() => $('raceCount').classList.add('hidden'), 1800);
      sfx.fanfare && sfx.fanfare();
    }
    return;
  }
  if (RACE.phase === 'done' && RACE.t <= 0) endRace();
}
function updateRaceNpc(n, dt) {
  if (n.hop) return false;
  let anim = 'idle';
  if (RACE.phase === 'go' || (RACE.phase === 'done' && RACE.winner !== n)) {
    // personality: Lavender zooms, Lexie is slower and careful, Luna runs with drama
    const sp = (n.id === 'lavender' ? 4.0 : n.id === 'lexie' ? 2.4 : 3.2);
    if (RACE.phase === 'go') anim = socialSteer(n, RACE.goal.x, RACE.goal.z, dt, sp, 0.5).anim;
  } else if (RACE.phase === 'done') anim = 'cute';
  finishNpcAnim(n, anim);
  return true;
}

// ---------- social dispatcher ----------
function updateSocialNpc(n, dt) {
  const k = n.social && n.social.kind;
  if (k === 'hs') { if (!HS.on) { n.social = null; if (n.root) n.root.visible = true; return false; } return updateHsNpc(n, dt); }
  if (k === 'tag') { if (!TAG.on) { n.social = null; return false; } n.social.kind = 'tag'; return updateTagNpc(n, dt); }
  if (k === 'followLine') { if (!FOLLOW.line) { n.social = null; return false; } return updateFollowLineNpc(n, dt); }
  if (k === 'interact') return updateInteractNpc(n, dt);
  if (k === 'race') { if (!RACE.on) { n.social = null; return false; } return updateRaceNpc(n, dt); }
  n.social = null;
  return false;
}
function updateSocial(dt) {
  if (TAG.on) for (const n of npcs) if (!n.social && n.model) n.social = { kind: 'tag' };
  if (HS.on) for (const n of npcs) if (!n.social && n.model) n.social = { kind: 'hs' };
  updateTag(dt);
  updateHS(dt);
  updateFollowLine(dt);
  updateFollowSister(dt);
  updateInteract(dt);
  updateRace(dt);
  updateCatChat(dt);
  updateHeadBubbles(dt);
  updateFollowBtn();
  applyPlayerPose(dt);
  if (wheelOpen && !playing) closeWheel();
}

// ===========================================================================
// MENUS: startup splash -> loading -> title -> cat picker -> game; pause, settings, parents
// ===========================================================================
const TIPS = [
  { ico: '🕹️', text: 'Move your cat with the paw joystick.' },
  { ico: '⬆️', text: 'Tap the jump button to hop onto the couch or the cat tree.' },
  { ico: '💬', text: 'Tap the chat bubble to say hi to your sisters.' },
  { ico: '⭐', text: 'Find toys and treats to earn shiny stars.' },
  { ico: '🚪', text: 'Meow at the door to go outside and play in the yard.' },
  { ico: '😴', text: 'Feeling sleepy? Curl up for a cozy nap.' },
];
const UI_VOICE = {
  'Play': 'play.mp3', 'Back': 'back.mp3', 'Pause': 'pause.mp3', 'Resume': 'resume.mp3', 'Map, coming soon': 'map-coming-soon.mp3',
  'Settings': 'settings.mp3', 'Parents': 'parents.mp3', 'Closet': 'closet.mp3', 'Credits': 'credits.mp3',
  'Sound effects on': 'sound-effects-on.mp3', 'Sound effects off': 'sound-effects-off.mp3', 'Narrator on': 'narrator-on.mp3', 'Narrator off': 'narrator-off.mp3',
  'Cat talk on': 'cat-talk-on.mp3', 'Cat talk off': 'cat-talk-off.mp3', 'Hold the button': 'hold-the-button.mp3', 'Reset progress': 'reset-progress.mp3',
  'Are you sure?': 'are-you-sure.mp3', 'Yes': 'yes.mp3', 'No': 'no.mp3', 'Done': 'done.mp3', 'Tag!': 'tag.mp3', 'Stop': 'stop.mp3', 'Follow': 'follow.mp3',
  'Chat': 'chat.mp3', 'Hi!': 'hi.mp3', 'Follow me!': 'follow-me.mp3', "Let's play!": 'let-s-play.mp3', 'Feed me!': 'feed-me.mp3', 'Yay!': 'yay.mp3',
  'Nap time': 'nap-time.mp3', 'Over here!': 'over-here.mp3', 'Love you': 'love-you.mp3',  // narrator lines recorded later (tutorial, How to Play, picker, houses, map places, sky/weather, music, hide and seek)
  "Move with the paw joystick, or tap the ground to walk.": "move-with-the-paw-joystick-or-tap-the-ground-to.mp3", "Move with the paw joystick.": "move-with-the-paw-joystick.mp3", "Tap the jump button to hop up high.": "tap-the-jump-button-to-hop-up-high.mp3", "Tap the claw button to pounce and play.": "tap-the-claw-button-to-pounce-and-play.mp3", "Tap the chat bubble to talk with your sisters.": "tap-the-chat-bubble-to-talk-with-your-sisters.mp3",
  "Do your quest to earn coins.": "do-your-quest-to-earn-coins.mp3", "Tap pause, then the map, to visit new places.": "tap-pause-then-the-map-to-visit-new-places.mp3", "Map": "map.mp3", "Pick Your Cat": "pick-your-cat.mp3",
  "Your Cat": "your-cat.mp3", "Pick Your House": "pick-your-house.mp3", "Boy": "boy.mp3", "Girl": "girl.mp3",
  "Type a name": "type-a-name.mp3", "Skip": "skip.mp3", "Next": "next.mp3", "Claw": "claw.mp3",
  "You are here": "you-are-here.mp3", "Locked": "locked.mp3", "Quest": "quest.mp3", "Luna, Lexie and Lavender": "luna-lexie-and-lavender.mp3",
  "Luna": "luna.mp3", "Lexie": "lexie.mp3", "Lavender": "lavender.mp3", "Tabby": "tabby.mp3",
  "Shadow": "shadow.mp3", "Snowy": "snowy.mp3", "Hamster": "hamster.mp3", "Bunny": "bunny.mp3",
  "Puppy": "puppy.mp3", "Fox": "fox.mp3", "Biscuit": "biscuit.mp3", "Mittens": "mittens.mp3",
  "Sunny": "sunny.mp3", "Bubbles": "bubbles.mp3", "Peanut": "peanut.mp3", "Star": "star.mp3",
  "Berry": "berry.mp3", "Cloudy": "cloudy.mp3", "Bakery": "bakery.mp3", "Books": "books.mp3",
  "Brick House": "brick-house.mp3", "Cafe": "cafe.mp3", "Camp": "camp.mp3", "Cat Town": "cat-town.mp3",
  "Cottage": "cottage.mp3", "Fish": "fish.mp3", "Flowers": "flowers.mp3", "Green House": "green-house.mp3",
  "Home": "home.mp3", "Houses": "houses.mp3", "Ice Cream": "ice-cream.mp3", "Lake": "lake.mp3",
  "Mansion": "mansion.mp3", "Meadow": "meadow.mp3", "Obstacles": "obstacles.mp3", "Park": "park.mp3",
  "Pink House": "pink-house.mp3", "Pond": "pond.mp3", "Shops": "shops.mp3", "Town": "town.mp3",
  "Toys": "toys.mp3", "Tree House": "tree-house.mp3", "Yarn": "yarn.mp3", "Day": "day.mp3",
  "Day, rain": "day-rain.mp3", "Day, snow": "day-snow.mp3", "Day, windy": "day-windy.mp3", "Night": "night.mp3",
  "Night, rain": "night-rain.mp3", "Night, snow": "night-snow.mp3", "Night, windy": "night-windy.mp3", "Music on": "music-on.mp3",
  "Music off": "music-off.mp3", "Music volume 0": "music-volume-0.mp3", "Music volume 1": "music-volume-1.mp3", "Music volume 2": "music-volume-2.mp3",
  "Music volume 3": "music-volume-3.mp3", "Music volume 4": "music-volume-4.mp3", "Sisters are hiding...": "sisters-are-hiding.mp3", "Find your sisters!": "find-your-sisters.mp3",
  "You found everyone!": "you-found-everyone.mp3", "Go hide!": "go-hide.mp3", "Hide and seek:": "hide-and-seek.mp3", "Super close!": "super-close.mp3",
  "Warmer!": "warmer.mp3", "Colder...": "colder.mp3", "Shh! Luna is looking...": "shh-luna-is-looking.mp3", "Luna found you!": "luna-found-you.mp3",
  "Shh! Lexie is looking...": "shh-lexie-is-looking.mp3", "Lexie found you!": "lexie-found-you.mp3", "Shh! Lavender is looking...": "shh-lavender-is-looking.mp3", "Lavender found you!": "lavender-found-you.mp3",
};
let narrAudio = null;
function narrate(name) {
  if (!save.narrator) return;
  try { if (narrAudio) narrAudio.pause(); } catch (e) {}
  let f = UI_VOICE[name], dir = 'voice/ui/';
  if (!f) { const tip = TIPS.find(t => t.text === name); if (tip) { f = tip.file; dir = 'voice/narrator/'; } }
  if (f) { try { narrAudio = VQ.play(dir + f, 'narr'); return; } catch (e) {} }
  narrateTTS(name);
}
function narrateTTS(text, tip = false) { missingNarration(text); return; }   // no robotic browser voice: missing lines stay silent
function missingNarration(text) { (window.__missingVoice = window.__missingVoice || []).push(text); }
function narrateTTS_unused(text, tip = false) {
  if (!('speechSynthesis' in window)) return;
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 0.95; u.pitch = 0.9; speechSynthesis.speak(u); } catch (e) {}
}
function narrateTip(tip) {
  if (!save.narrator) return;
  try { if (narrAudio) narrAudio.pause(); } catch (e) {}
  try { narrAudio = VQ.play('voice/narrator/' + tip.file, 'narr'); } catch (e) {}
}
TIPS.forEach(t => { t.file = t.text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48).replace(/-$/, '') + '.mp3'; });

// read button names aloud when the narrator is on
document.addEventListener('pointerdown', e => {
  const b = e.target.closest && e.target.closest('[data-narrate]');
  if (b && !b.disabled) narrate(b.dataset.narrate);
}, true);
function setNarr(id, name) { const el = $(id); if (el) el.dataset.narrate = name; }
[['btnTitlePlay', 'Play'], ['btnPlay', 'Play'], ['btnPickBack', 'Back'], ['btnPause', 'Pause'], ['pmResume', 'Resume'], ['pmSettings', 'Settings'], ['pmParents', 'Parents'],
 ['btnCloset', 'Closet'], ['btnStartCloset', 'Closet'], ['btnCredits', 'Credits'], ['pCredits', 'Credits'], ['chatBtn', 'Chat'], ['followBtn', 'Follow'],
 ['pReset', 'Reset progress'], ['pResetYes', 'Yes'], ['pResetNo', 'No'], ['gateHold', 'Hold the button'], ['setDone', 'Done'], ['pDone', 'Done']].forEach(([id, n]) => setNarr(id, n));

// ---------- flow ----------
let bootDone = false, splashDone = false;
const splashT0 = performance.now();
function endSplash() {
  if (splashDone) return;
  splashDone = true;
  $('splash').classList.add('out');
  setTimeout(() => $('splash').classList.add('hidden'), 650);
  if (bootDone) showTitle(); else { $('loading').classList.remove('hidden'); startTips(); }
}
$('splash').addEventListener('pointerdown', () => { ac(); endSplash(); });
// studio sting, same as After the Quiet (synthesized, no file)
function studioSting() {
  if (!save.sound) return;
  const a = ac(); if (!a) return;
  const tone = (f, dur, type, vol, delay) => { const t0 = a.currentTime + delay; const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); o.connect(g).connect(a.destination); o.start(t0); o.stop(t0 + dur + 0.05); };
  try { tone(55, 4, 'sawtooth', 0.06, 0.05); [110, 164.8, 220, 329.6].forEach((f, i) => tone(f, 3.5, 'triangle', 0.04, 0.2 + i * 0.12)); } catch (e) {}
}
let stingPlayed = false;
const trySting = () => { if (stingPlayed || splashDone) return; stingPlayed = true; studioSting(); };
$('splash').addEventListener('pointerdown', trySting);
trySting();
let skipSplashForMenu = false;
try { skipSplashForMenu = sessionStorage.getItem('purrvale_mainMenu') === '1'; sessionStorage.removeItem('purrvale_mainMenu'); } catch (e) {}
if (skipSplashForMenu) setTimeout(endSplash, 0); else setTimeout(endSplash, 4200);
function showTitle() {
  stopTips();
  $('loading').classList.add('hidden');
  $('title').classList.remove('hidden');
  try { MP.watchLobby(); renderMpRoomsUi(); } catch (e) {}
}
$('btnTitlePlay').onclick = () => { ac(); $('title').classList.add('hidden'); $('start').classList.remove('hidden'); };
$('btnPickBack').onclick = () => { $('start').classList.add('hidden'); $('title').classList.remove('hidden'); };

// loading: real progress (GLBs counted in load()), last bit = first voice clips of the picked cat
let tipIdx = Math.floor(Math.random() * TIPS.length), tipTimer = null;
function showTip() {
  const tip = TIPS[tipIdx % TIPS.length]; tipIdx++;
  const el = $('tip'); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  $('tipIco').textContent = tip.ico; $('tipText').textContent = tip.text;
  narrateTip(tip);
}
function startTips() { if (tipTimer) return; showTip(); tipTimer = setInterval(showTip, 6500); }
function stopTips() { clearInterval(tipTimer); tipTimer = null; try { if (narrAudio && !$('loading').classList.contains('hidden')) narrAudio.pause(); } catch (e) {} }
async function preloadFirstClips() {
  const v = AC_().voice || {};
  const files = Object.values(v.clips || {}).slice(0, 6);
  await Promise.all(files.map(f => fetch((v.clipBase || '') + f).catch(() => null)));
}
function setLoadPct(pct) {
  const b = document.querySelector('#loadbar div'); if (b) b.style.width = pct + '%';
  const pw = document.querySelector('#loading .loadPaw'); if (pw) pw.style.left = pct + '%';
  const pc = $('loadPct'); if (pc) pc.textContent = pct + '%';
  setLoadStatus(pct);
}
async function finishLoading() {
  loadFrozen = true;
  setLoadPct(94);
  await Promise.race([preloadFirstClips(), new Promise(r => setTimeout(r, 4000))]);
  setLoadPct(100);
  bootDone = true;
  if (splashDone) setTimeout(showTitle, 350);
}
{
  const wait = setInterval(() => { if (window.__ready) { clearInterval(wait); finishLoading(); } if (window.__error) clearInterval(wait); }, 150);
}

// ---------- pause ----------
let pausedFromGame = false;
function openPause() {
  if (!started) return;
  playing = false; closeWheel();
  $('pauseMenu').classList.remove('hidden');
}
function closePause() {
  $('pauseMenu').classList.add('hidden');
  if (started && !onBreak) playing = true;
}
$('btnPause').onclick = openPause;
$('pmResume').onclick = closePause;
$('pmSettings').onclick = () => { $('pauseMenu').classList.add('hidden'); openSettings(); };
let settingsReturn = 'pause';
function openSettings() { refreshSettings(); $('settings').classList.remove('hidden'); }
$('setDone').onclick = () => { $('settings').classList.add('hidden'); $('pauseMenu').classList.remove('hidden'); };
function refreshSettings() {
  $('setSfx').classList.toggle('off', !save.sound);
  $('setSfx').querySelector('.pbIco').textContent = save.sound ? '🔊' : '🔇';
  $('setNarr').classList.toggle('off', !save.narrator);
  $('setTalk').classList.toggle('off', !save.voice);
  $('setSfx').dataset.narrate = save.sound ? 'Sound effects on' : 'Sound effects off';
  $('setNarr').dataset.narrate = save.narrator ? 'Narrator on' : 'Narrator off';
  $('setTalk').dataset.narrate = save.voice ? 'Cat talk on' : 'Cat talk off';
  updateMuteBtn();
}
$('setSfx').onclick = () => { save.sound = !save.sound; persist(); refreshSettings(); };
$('setNarr').onclick = () => { save.narrator = !save.narrator; persist(); refreshSettings(); if (!save.narrator) { try { narrAudio && narrAudio.pause(); } catch (e) {} } };
$('setTalk').onclick = () => { save.voice = !save.voice; persist(); refreshSettings(); if (!save.voice && voiceAudio) { try { voiceAudio.pause(); } catch (e) {} } };

// ---------- parent gate: hold, then easy math ----------
let gateReturn = 'pause';
$('pmParents').onclick = () => { $('pauseMenu').classList.add('hidden'); gateReturn = 'pause'; openGate(() => { parentsReturn = 'pause'; openParents(); }); };
const _breakParent = $('btnBreakParent').onclick;
$('btnBreakParent').onclick = () => { gateReturn = 'break'; openGate(() => { parentsReturn = 'break'; openParents(); }); };
let parentsReturn = 'pause';
{
  const hold = $('gateHold'); let holdStart = 0, holdRAF = 0;
  const fill = hold.querySelector('.holdFill');
  const tick = () => {
    if (!holdStart) return;
    const k = Math.min(1, (performance.now() - holdStart) / 1500);
    fill.style.height = (k * 100) + '%';
    if (k >= 1) { holdStart = 0; hold.classList.remove('holding'); fill.style.height = '0%'; hold.querySelector('.holdIco').textContent = '🔓'; $('gateHoldWrap').classList.add('hidden'); $('gateMath').classList.remove('hidden'); return; }
    holdRAF = requestAnimationFrame(tick);
  };
  hold.addEventListener('pointerdown', e => { e.preventDefault(); holdStart = performance.now(); hold.classList.add('holding'); tick(); });
  const stop = () => { holdStart = 0; hold.classList.remove('holding'); fill.style.height = '0%'; };
  hold.addEventListener('pointerup', stop); hold.addEventListener('pointerleave', stop); hold.addEventListener('pointercancel', stop);
}
const _openGate = openGate;
openGate = function (next) {
  _openGate(next);
  $('gateHoldWrap').classList.remove('hidden'); $('gateMath').classList.add('hidden');
  $('gateHold').querySelector('.holdIco').textContent = '🔒';
};
$('gateCancel').onclick = () => {
  $('gate').classList.add('hidden');
  if (gateReturn === 'pause' && started && !onBreak) $('pauseMenu').classList.remove('hidden');
};

// ---------- parents: limits off / 15 / 30 / 45 / 60, reset with confirm ----------
openParents = function () {
  const lim = $('limitOpts'); lim.innerHTML = '';
  for (const m of [0, 15, 30, 45, 60]) {
    const b = document.createElement('button'); b.className = 'big' + (save.limit === m ? ' on' : '');
    b.innerHTML = m === 0 ? '♾️' : '⏱️<br><span style="font-size:16px">' + m + ' min</span>';
    b.setAttribute('aria-label', m === 0 ? 'no limit' : m + ' minutes');
    b.onclick = () => { save.limit = m; playedMs = 0; persist(); openParents(); };
    lim.appendChild(b);
  }
  $('playedInfo').textContent = 'Played this session: ' + Math.floor(playedMs / 60000) + ' min';
  $('resetRow').classList.remove('hidden'); $('resetConfirm').classList.add('hidden');
  $('parents').classList.remove('hidden');
};
$('pReset').onclick = () => { $('resetRow').classList.add('hidden'); $('resetConfirm').classList.remove('hidden'); narrate('Are you sure?'); };
$('pResetNo').onclick = () => { $('resetRow').classList.remove('hidden'); $('resetConfirm').classList.add('hidden'); };
$('pResetYes').onclick = () => {
  save.goals = {}; for (const k in progress) delete progress[k];
  persist(); renderGoals();
  $('resetRow').classList.remove('hidden'); $('resetConfirm').classList.add('hidden');
};
$('pDone').onclick = () => {
  $('parents').classList.add('hidden');
  if (onBreak) { onBreak = false; playedMs = 0; $('breakScreen').classList.add('hidden'); playing = true; }
  else if (started && parentsReturn === 'pause') $('pauseMenu').classList.remove('hidden');
  else if (started) playing = true;
};

// ---------- chat button ----------
$('chatBtn').addEventListener('pointerdown', e => {
  e.preventDefault(); e.stopPropagation();
  if (!playing) return;
  if (wheelOpen) closeWheel(); else openWheel();
});

$('tagDone').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (HS.on) stopHS(); else stopTag(true); });

// pause menu: Unstuck teleports the player's cat to the nearest open floor spot
function unstuckPlayer() {
  const f = nearestFree(cat.pos.x, cat.pos.z, 0, cat.radius, cat) || { x: -1.5, z: 1.5 };
  if (nap.on) stopNap();
  cat.pos.set(f.x, Math.max(0, groundHeightFor(cat, f.x, f.z)), f.z); cat.vy = 0; cat.grounded = true;
  cat.assist = null; cat.landOn = null; moveTarget.on = false; cat.stuckT = 0;
  spawnHeart(cat.pos.x, 1.0, cat.pos.z, '✨');
}
$('pmUnstuck').onclick = () => { unstuckPlayer(); closePause(); };

// ---------- pause menu: Main Menu -> exit cleanly back to the title / role picker ----------
// A fresh page load is the only 100% clean reset of Catcher / Police / vehicle / capture / multiplayer state,
// so re-entering from the Main Menu always starts fresh with whichever role the player picks.
let returningToMainMenu = false;
function returnToMainMenu() {
  if (returningToMainMenu) return;
  returningToMainMenu = true;
  $('pauseMenu').classList.add('hidden');
  playing = false;
  try { persist(); } catch (e) {}
  try { const pc = window.__pc; if (pc && pc.leaveForMenu) pc.leaveForMenu(); } catch (e) {}
  try { if (typeof MP !== 'undefined' && MP && MP.disconnect) MP.disconnect(); } catch (e) {}
  try { sessionStorage.setItem('purrvale_mainMenu', '1'); } catch (e) {}
  setTimeout(() => { try { location.reload(); } catch (e) { location.href = location.pathname; } }, 120);
}
if ($('pmMainMenu')) $('pmMainMenu').onclick = returnToMainMenu;


// ---------------------------------------------------------------------------
// Open world glue: sisters tag along, coins, yarn hunt, fish pond, obstacle course, map + minimap
// ---------------------------------------------------------------------------
scene.add(sun.target);
function tagalongTask(n) {
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * Math.PI * 2, d = 1.4 + Math.random() * 2.2;
    const x = cat.pos.x + Math.sin(a) * d, z = cat.pos.z + Math.cos(a) * d;
    const y = W.inStruct(x, z) ? W.groundAt(x, z, cat.pos.y + 0.2) : 0;
    if (Math.abs(y - n.pos.y) > 0.4 && W.inStruct(x, z)) continue;
    if (!npcBlocked({ pos: new THREE.Vector3(x, n.pos.y, z) }, x, z)) return { kind: 'tagalong', x, z, h: 0, dur: 1.2 + Math.random() * 2.5, pose: Math.random() < 0.35 ? 'sniff' : 'idle', run: dist2(n.pos.x, n.pos.z, x, z) > 5 };
  }
  return { kind: 'tagalong', x: n.pos.x, z: n.pos.z, h: 0, dur: 1.5, pose: 'idle', here: true };
}
function npcGround(n) {
  if (n.hop) return;
  if (W.inStruct(n.pos.x, n.pos.z)) { const g = W.groundAt(n.pos.x, n.pos.z, n.pos.y); n.pos.y += (g - n.pos.y) * (g < n.pos.y - 0.4 ? 0.35 : 1); }
  else if (!W.inHome(n.pos.x, n.pos.z) && n.pos.y > 0) n.pos.y = groundHeightFor(n, n.pos.x, n.pos.z) > n.pos.y - 0.05 ? n.pos.y : Math.max(0, groundHeightFor(n, n.pos.x, n.pos.z));
}
function teleportNear(n) {
  for (let i = 0; i < 20; i++) {
    const a = Math.PI + (Math.random() - 0.5) * 2.6, d = 1.5 + Math.random() * 1.2;
    const x = cat.pos.x + Math.sin(a) * d, z = cat.pos.z + Math.cos(a) * d;
    const y = W.inStruct(x, z) ? W.groundAt(x, z, cat.pos.y + 0.2) : 0;
    if (Math.abs(y - cat.pos.y) > 0.5) continue;
    if (npcBlocked({ pos: new THREE.Vector3(x, y, z) }, x, z)) continue;
    n.pos.set(x, y, z); n.task = null; n.phase = 'think'; n.t = 0.4 + Math.random(); n.hop = null;
    spawnHeart(x, y + 0.8, z, '✨');
    return true;
  }
  return false;
}
function tagalongCheck(n) {
  if (!n.model || n.hop || n.social || cat.ride) return;
  const away = W.isAway();
  if (!away) return;
  const d = Math.hypot(n.pos.x - cat.pos.x, n.pos.z - cat.pos.z, (n.pos.y - cat.pos.y) * 2);
  // Sisters walk/run naturally along the ground to catch up — never snap/teleport onto the player mid-gameplay
  if (d > 6.5 && d < 55 && (!n.task || n.task.kind !== 'tagalong' || n.phase !== 'go')) {
    if (n.task) finishTask(n);
    startTask(n, tagalongTask(n));
  }
}
function doWorldThing(o) {
  if (o.kind === 'prop') { cat.yaw = Math.atan2(o.x - cat.pos.x, o.z - cat.pos.z); if (o.prop.kind !== 'hide') { cat.state = 'pounce'; cat.stateT = 0.3; } W.propAct(o.prop, cat, PROP_HOOKS); return; }
  if (o.kind === 'slide') { W.startRide(cat, o.slide); sfx.swoosh(); return; }
  if (o.kind === 'fish') {
    // bat at a jumping fish (catch and let go: a splash, a coin and a happy fish)
    cat.yaw = Math.atan2(o.x - cat.pos.x, o.z - cat.pos.z);
    cat.state = 'pounce'; cat.stateT = 0.45; cat.vy = 2.4; cat.grounded = false; sfx.boing();
    W.fishAt(o.x, o.z);
    setTimeout(() => { sfx.splash(); spawnHeart(o.x, 0.9, o.z, '🐟'); spawnHeart(o.x + 0.3, 1.1, o.z, '💦'); worldCoin(1, o.x, 0.4, o.z); addProgress('fish'); }, 450);
  }
}
function worldCoin(n, x, y, z) {
  save.coins = (save.coins || 0) + n; persist(); sfx.coin();
  spawnHeart(x, y + 0.6, z, '🪙'); updateWorldHud();
}
let yarnFound = 0;
function updateWorldHud() {
  $('coinCount').textContent = '🪙 ' + (save.coins || 0);
  const yc = $('yarnCount'); yc.textContent = '🧶 ' + yarnFound + '/' + W.yarns.length; yc.classList.toggle('hidden', yarnFound === 0);
}
// things in the world you can bat, knock, roll, rustle, ring or hide in (nothing ever breaks)
let doorSndT = 0;
const PROP_HOOKS = {
  fx(kind, p) {
    const x = p ? p.x : cat.pos.x, z = p ? p.z : cat.pos.z, y = p ? (p.y || 0.5) : 0.8;
    if (kind === 'door') { const now = performance.now(); if (now - doorSndT > 900) { doorSndT = now; try { sfx.pop(); } catch (e) {} } return; }
    const e = { knock: '💫', roll: '💨', rustle: '🍃', bell: '🔔', claw: '✨' }[kind] || '✨';
    if (kind !== 'claw') spawnHeart(x, y + 0.5, z, e);
    try { if (kind === 'bell') sfx.coin(); else if (kind === 'rustle') sfx.swoosh(); else sfx.boing(); } catch (err) {}
  },
  hide(p) { /* solid box: never teleport the cat inside it (it used to get trapped between the box walls) */ cat.yaw = Math.PI; spawnHeart(p.x, 0.9, p.z, '👀'); try { sfx.pop(); } catch (e) {} },
};
const WORLD_HOOKS = {
  fx(kind, p) { PROP_HOOKS.fx(kind, p); },
  coin(n, k) { worldCoin(n, k.x, k.y || 0.5, k.z); },
  yarn(y) { yarnFound++; worldCoin(3, y.x, y.y + 0.4, y.z); spawnHeart(y.x, y.y + 1, y.z, '🧶'); addProgress('yarn'); if (yarnFound === W.yarns.length) sfx.fanfare(); },
  pad(p) { cat.vy = p.vy; cat.grounded = false; cat.airT = 0; cat.crouchT = 0; sfx.boing(); spawnHeart(p.x, 0.6, p.z, '✨'); if (p.to) { cat.landOn = p.to.h; } },
  course(kind, t) {
    const hud = $('courseHud');
    if (kind === 'start') { hud.classList.remove('hidden'); showRaceCount('GO!'); setTimeout(() => $('raceCount').classList.add('hidden'), 900); sfx.zoom(); }
    else if (kind === 'finish') { hud.classList.add('hidden'); showRaceCount('🏆'); setTimeout(() => $('raceCount').classList.add('hidden'), 1600); sfx.fanfare(); worldCoin(5, cat.pos.x, 1, cat.pos.z); addProgress('course'); headBubble(cat, '🏆', Math.round(t) + 's'); }
    else hud.classList.add('hidden');
  },
  areaChanged(a) {
    renderGoals();
    save.visited = save.visited || {};
    if (a !== 'home' && !save.visited[a]) { save.visited[a] = true; persist(); }
    if (['street', 'park', 'town', 'woods', 'cattown', 'houses', 'meadow', 'lake'].includes(a) && !(progress.__seen || (progress.__seen = {}))[a]) { progress.__seen[a] = 1; addProgress('explore'); }
  },
  sparkle(x, y, z, e) { spawnHeart(x, y, z, e); },
};
let mmT = 0;
function updateWorld(dt) {
  W.update(dt, WORLD_HOOKS);
  if (skyDome) skyDome.position.copy(camera.position);
  const sx = Math.round(cat.pos.x * 4) * 0.25, sz = Math.round(cat.pos.z * 4) * 0.25;
  sun.position.set(sx + 6, 14 + cat.pos.y, sz + 8); sun.target.position.set(sx, cat.pos.y, sz); sun.target.updateMatrixWorld();
  mmT -= dt;
  if (mmT <= 0) { mmT = 0.15; W.drawMinimap($('minimap'), npcs, typeof MP !== 'undefined' && MP && MP.enabled ? MP.minimapDots() : null); }
  if (W.course.on) $('courseTime').textContent = W.course.t.toFixed(1);
}
// map screen: a big illustrated map of the whole world; tap a place to go there (scrolls when it's bigger than the screen)
function buildMap() {
  const b = $('mapBoard'); b.innerHTML = '';
  const mp = W.mapCanvas(); if (!W._mapURL) W._mapURL = mp.cv.toDataURL('image/jpeg', 0.86);
  const inner = document.createElement('div'); inner.id = 'mapInner';
  const bw = b.clientWidth || innerWidth * 0.9, bh = b.clientHeight || innerHeight * 0.7, A = W.mapAspect;
  const iw = Math.max(bw, bh * A, 520), ih = iw / A; inner.style.width = iw + 'px'; inner.style.height = ih + 'px';
  inner.innerHTML = '<img class="mapImg" alt="" src="' + W._mapURL + '">';
  let best = null, bd = 1e9; for (const p of W.places) { const d = dist2(cat.pos.x, cat.pos.z, p.x, p.z); if (d < bd) { bd = d; best = p; } }
  for (const p of W.places) {
    const { u, v } = W.mapUV(p.x, p.z);
    const btn = document.createElement('button'); btn.className = 'mapPin' + (p.house ? ' house' : '') + (p.id === 'course' ? ' small' : ''); btn.style.left = (u * 100) + '%'; btn.style.top = (v * 100) + '%';
    btn.setAttribute('aria-label', p.label); btn.dataset.place = p.id; btn.dataset.narrate = p.label;
    btn.innerHTML = '<span class="mpIco">' + p.icon + '</span><span class="mpLbl">' + p.label + '</span>';
    btn.onclick = () => travelTo(p.id);
    inner.appendChild(btn);
  }
  const me = W.mapUV(cat.pos.x, cat.pos.z), you = document.createElement('div'); you.className = 'mapYou'; you.style.left = (me.u * 100) + '%'; you.style.top = (me.v * 100) + '%';
  you.innerHTML = '<span class="myDot"><img alt="" src="' + (ANIMALS[activeId] ? ANIMALS[activeId].pic : '') + '"></span><span class="myLbl">You</span>'; you.setAttribute('aria-label', 'you are here'); you.dataset.narrate = 'You are here';
  inner.appendChild(you); b.appendChild(inner);
  if (iw > bw + 2) b.scrollLeft = Math.max(0, Math.min(iw - bw, me.u * iw - bw / 2)); if (ih > bh + 2) b.scrollTop = Math.max(0, Math.min(ih - bh, me.v * ih - bh / 2));  // start the map centred on the cat
  // spread pins apart (two passes) so every icon and its label stays readable and tappable
  const pins = [...inner.querySelectorAll('.mapPin')].map(el => { const p = W.placeById(el.dataset.place), { u, v } = W.mapUV(p.x, p.z), ic = el.querySelector('.mpIco'); return { el, p, x: u * iw, y: v * ih, r: (ic ? ic.offsetWidth : 52) / 2 + 3 }; });
  for (let k = 0; k < 40; k++) {
    let moved = false;
    for (let i = 0; i < pins.length; i++) for (let j = i + 1; j < pins.length; j++) {
      const A = pins[i], B = pins[j], need = A.r + B.r + 6; let dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy);
      if (L >= need) continue; if (L < 0.01) { dx = (j % 2 ? 1 : -1); dy = 0.3; L = Math.hypot(dx, dy); }
      const push = (need - L) / 2 / L; A.x -= dx * push; A.y -= dy * push; B.x += dx * push; B.y += dy * push; moved = true;
    }
    for (const q of pins) { q.x = Math.max(q.r + 2, Math.min(iw - q.r - 2, q.x)); q.y = Math.max(q.r + 2, Math.min(ih - q.r - 22, q.y)); }
    if (!moved) break;
  }
  for (const q of pins) { q.el.style.left = (q.x / iw * 100) + '%'; q.el.style.top = (q.y / ih * 100) + '%'; }
  // keep labels readable: each label goes under its icon, or above it if that spot is free; otherwise hide the less important label
  const prio = p => p.house ? 1 : p.id === 'course' || p.id === 'pond' ? 2 : 3, placed = [];
  const hits = (r, list) => list.some(o => r.x0 < o.x1 && r.x1 > o.x0 && r.y0 < o.y1 && r.y1 > o.y0);
  for (const q of pins) placed.push({ x0: q.x - q.r, x1: q.x + q.r, y0: q.y - q.r, y1: q.y + q.r });
  [...pins].sort((a, c) => prio(c.p) - prio(a.p)).forEach(q => {
    const lw = q.p.label.length * 8.6 + 16, x0 = Math.max(0, Math.min(iw - lw, q.x - lw / 2)), below = { x0, x1: x0 + lw, y0: q.y + q.r, y1: q.y + q.r + 22 }, above = { x0, x1: x0 + lw, y0: q.y - q.r - 22, y1: q.y - q.r };
    q.el.classList.remove('lblUp', 'noLbl');
    if (!hits(below, placed)) placed.push(below);
    else if (!hits(above, placed)) { placed.push(above); q.el.classList.add('lblUp'); }
    else q.el.classList.add('noLbl');
  });

  b.scrollLeft = me.u * iw - bw / 2; b.scrollTop = me.v * ih - bh / 2;
}
function openMap() { playing = false; closeWheel(); $('pauseMenu').classList.add('hidden'); $('mapScreen').classList.remove('hidden'); buildMap(); narrate && narrate('Map'); }
function closeMap(toPause = true) { $('mapScreen').classList.add('hidden'); if (toPause) $('pauseMenu').classList.remove('hidden'); }
async function travelTo(id) {
  const p = W.placeById(id); if (!p) return;
  if (cat.caught || (typeof CATCH !== 'undefined' && (CATCH.held || CATCH.inCage))) { closeMap(false); $('pauseMenu').classList.add('hidden'); if (started && !onBreak) playing = true; try { chip('🔒 Escape or get rescued first!'); } catch (e) {} return; }
  try { narrate(p.label); } catch (e) {}
  closeMap(false); $('pauseMenu').classList.add('hidden');
  const f = $('worldFade'); f.classList.add('on');
  await new Promise(r => setTimeout(r, 380));
  stopFollowSister && stopFollowSister(true);
  await W.travel(id, {
    loading(on) { if (on) { $('loading').classList.add('inGame'); $('loading').classList.remove('hidden'); setLoadPct(5); startTips(); } else { setLoadPct(100); stopTips(); $('loading').classList.add('hidden'); $('loading').classList.remove('inGame'); } },
    progress(x) { setLoadPct(Math.round(5 + x * 90)); },
  });
  moveTarget.on = false; updateCamera(0, true); renderGoals();
  setTimeout(() => f.classList.remove('on'), 120);
  if (started && !onBreak) playing = true;
}
$('pmMap').onclick = openMap;
$('mapClose').onclick = () => closeMap(true);
$('minimap').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (started && playing) openMap(); });
updateWorldHud();

// ===========================================================================
// Cozy start flow: Pick Your Cat (with locked future animals), Your Cat (name + boy/girl),
// a spin-able cat on a cushion, cozy tip loading, How to Play tutorial, and the cat status HUD.
// ===========================================================================
// Future breeds and animals: each one becomes a real ANIMALS entry (model + pic + clips, talks: false,
// so only Luna, Lexie and Lavender ever talk) when its model is ready. Until then it shows as a locked slot.
const FUTURE_ANIMALS = [
  { id: 'tabby', name: 'Tabby', ico: '🐈', price: 500 },
  { id: 'shadow', name: 'Shadow', ico: '🐈‍⬛', price: 800 },
  { id: 'snowy', name: 'Snowy', ico: '🐱', price: 1000 },
  { id: 'hamster', name: 'Hamster', ico: '🐹', price: 1200 },
  { id: 'bunny', name: 'Bunny', ico: '🐰', price: 1500 },
  { id: 'puppy', name: 'Puppy', ico: '🐶', price: 2000 },
  { id: 'fox', name: 'Fox', ico: '🦊', price: 2500 },
].filter(f => !ANIMALS[f.id]);
const NAME_PICKS = [['🍪', 'Biscuit'], ['🧤', 'Mittens'], ['☀️', 'Sunny'], ['🫧', 'Bubbles'], ['🥜', 'Peanut'], ['⭐', 'Star'], ['🍓', 'Berry'], ['☁️', 'Cloudy']];
save.catNames = save.catNames || {}; save.genders = save.genders || {};
if (save.energy == null) save.energy = 100;
// Custom character / pet names (save.customCharNames, cloud-saved with the rest of the save).
// Luna, Lexie & Lavender ALWAYS keep their original names and can never be renamed.
const PV_FIXED_NAME_IDS = new Set(['luna', 'lexie', 'lavender']);
save.customCharNames = (save.customCharNames && typeof save.customCharNames === 'object') ? save.customCharNames : {};
function pvCleanCharName(v) { return String(v || '').replace(/\s+/g, ' ').trim(); }
function pvCharNameOk(v) {
  const n = pvCleanCharName(v);
  if (n.length < 2 || n.length > 14 || !/^[A-Za-z0-9 _-]+$/.test(n)) return false;
  try { if (typeof window.__purrvaleNameOk === 'function' && n.length >= 3 && !window.__purrvaleNameOk(n)) return false; } catch (e) {}
  const flat = n.toLowerCase().replace(/[^a-z]/g, '');
  return !['fuck', 'shit', 'bitch', 'dick', 'cock', 'pussy', 'cunt', 'slut', 'whore', 'porn', 'sex', 'nigg', 'fag', 'rape', 'nazi'].some(w => flat.includes(w));
}
function pvCustomCharName(key) { const v = save.customCharNames && save.customCharNames[key]; return (typeof v === 'string' && pvCharNameOk(v)) ? pvCleanCharName(v) : ''; }
window.__pvRoleName = (role) => pvCustomCharName(role) || (role === 'police' ? 'Police Officer' : 'Animal Catcher');
function catName(id = activeId) {
  if (PV_FIXED_NAME_IDS.has(id)) return (ANIMALS[id] && ANIMALS[id].name) || 'Luna';
  return pvCustomCharName(id) || save.catNames[id] || (ANIMALS[id] && ANIMALS[id].name) || 'Sunny';
}
function catGender(id = activeId) { return save.genders[id] || 'girl'; }

// locked slots go under the real cats
const _buildPicker0 = buildPicker;
buildPicker = function () {
  _buildPicker0();
  const box = $('picker');
  for (const f of FUTURE_ANIMALS) {
    const b = document.createElement('button'); b.className = 'pick locked'; b.setAttribute('aria-label', f.name + ' locked'); b.dataset.narrate = 'Locked';
    b.innerHTML = '<span class="silh">' + f.ico + '</span><span class="lock">🔒</span><span class="price">🪙 ' + f.price + '</span>';
    b.onclick = () => { sfx.pop && sfx.pop(); b.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 300 }); };
    box.appendChild(b);
  }
  box.querySelectorAll('.pick:not(.locked)').forEach(b => { b.dataset.narrate = ANIMALS[b.dataset.cat].name; });
};
buildPicker();

// ---------- the cat studio: a cushion on a soft pastel set, far from the house ----------
const STUDIO = { on: false, x: 0, z: 80, yaw: 0.6, drag: null, group: null, back: null };
(function buildStudio() {
  const g = new THREE.Group(); g.visible = false; scene.add(g); STUDIO.group = g;
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const c = cv.getContext('2d');
  const grd = c.createLinearGradient(0, 0, 0, 256); grd.addColorStop(0, '#d9ccff'); grd.addColorStop(0.55, '#ffd9ea'); grd.addColorStop(1, '#ffe9d6');
  c.fillStyle = grd; c.fillRect(0, 0, 512, 256);
  c.globalAlpha = 0.18; c.font = '26px serif'; for (let i = 0; i < 40; i++) c.fillText(i % 3 ? '🐾' : '✦', (i * 97) % 512, 20 + ((i * 53) % 150));
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const back = new THREE.Mesh(new THREE.SphereGeometry(9, 32, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false }));
  back.position.set(STUDIO.x, 0, STUDIO.z); g.add(back);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 48), new THREE.MeshStandardMaterial({ color: '#f3e4f7', roughness: 1 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(STUDIO.x, -0.01, STUDIO.z); floor.receiveShadow = true; g.add(floor);
  const cushion = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 0.26, 48), new THREE.MeshStandardMaterial({ color: '#ffb3d1', roughness: 0.75 }));
  cushion.position.set(STUDIO.x, 0.13, STUDIO.z); cushion.receiveShadow = true; g.add(cushion);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.09, 12, 48), new THREE.MeshStandardMaterial({ color: '#fff3f8', roughness: 0.6 }));
  rim.rotation.x = -Math.PI / 2; rim.position.set(STUDIO.x, 0.26, STUDIO.z); g.add(rim);
  const ycv = document.createElement('canvas'); ycv.width = ycv.height = 64; const yc = ycv.getContext('2d'); yc.fillStyle = '#b39bff'; yc.fillRect(0, 0, 64, 64); yc.strokeStyle = '#e0d4ff'; yc.lineWidth = 3; for (let i = -64; i < 128; i += 9) { yc.beginPath(); yc.moveTo(i, 0); yc.lineTo(i + 40, 64); yc.stroke(); }
  const yt = new THREE.CanvasTexture(ycv); yt.colorSpace = THREE.SRGBColorSpace;
  const yarnBall = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), new THREE.MeshStandardMaterial({ map: yt, roughness: 0.9 }));
  yarnBall.position.set(STUDIO.x + 1.55, 0.2, STUDIO.z + 0.35); g.add(yarnBall);
  const sh = document.createElement('canvas'); sh.width = sh.height = 64; const sc = sh.getContext('2d'); const rg = sc.createRadialGradient(32, 32, 2, 32, 32, 30); rg.addColorStop(0, 'rgba(90,40,90,0.45)'); rg.addColorStop(1, 'rgba(90,40,90,0)'); sc.fillStyle = rg; sc.fillRect(0, 0, 64, 64);
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.0), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sh), transparent: true, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.set(STUDIO.x, 0.272, STUDIO.z); g.add(blob);
})();
let studioPrev = null;
function enterStudio() {
  if (!STUDIO.on) studioPrev = { x: cat.pos.x, y: cat.pos.y, z: cat.pos.z, yaw: cat.yaw };
  STUDIO.on = true; STUDIO.group.visible = true;
  try { playAnim('idle'); } catch (e) {}
}
function exitStudio() {
  if (!STUDIO.on) return;
  STUDIO.on = false; STUDIO.group.visible = false; camera.clearViewOffset();
  if (studioPrev) { cat.pos.set(studioPrev.x, studioPrev.y, studioPrev.z); cat.yaw = studioPrev.yaw; if (cat.root) { cat.root.position.copy(cat.pos); cat.root.rotation.y = cat.yaw; } }
  updateCamera(0, true);
}
function studioFrame(dt) {
  if (!STUDIO.on || !cat.root) return;
  cat.pos.set(STUDIO.x, 0.27, STUDIO.z); cat.root.position.copy(cat.pos);
  if (!STUDIO.drag) STUDIO.yaw += dt * 0.25;
  cat.yaw = STUDIO.yaw; cat.root.rotation.y = STUDIO.yaw;
}
function studioCamera() {
  const W0 = window.innerWidth, H0 = window.innerHeight, portrait = W0 < H0;
  camera.position.set(STUDIO.x, portrait ? 1.15 : 0.95, STUDIO.z + (portrait ? 3.1 : 2.5));
  camera.lookAt(STUDIO.x, 0.5, STUDIO.z);
  if (portrait) camera.setViewOffset(W0, H0, 0, H0 * 0.2, W0, H0); else camera.setViewOffset(W0, H0, -W0 * 0.2, 0, W0, H0);
}
// drag anywhere on the open part of the screen to spin the cat
$('start').addEventListener('pointerdown', e => { if (e.target.closest('.cozyCard, button, input')) return; STUDIO.drag = { x: e.clientX, yaw: STUDIO.yaw }; });
window.addEventListener('pointermove', e => { if (STUDIO.drag) STUDIO.yaw = STUDIO.drag.yaw + (e.clientX - STUDIO.drag.x) * 0.012; });
window.addEventListener('pointerup', () => { STUDIO.drag = null; });

// ---------- tabs: Pick Your Cat / Your Cat ----------
function showPickTab(which) {
  const me = which === 'me';
  $('tabPick').classList.toggle('on', !me); $('tabMe').classList.toggle('on', me);
  $('psPanelPick').classList.toggle('hidden', me); $('psPanelMe').classList.toggle('hidden', !me);
  $('psTitle').textContent = me ? 'Your Cat' : 'Pick Who You Play';
  try { narrate(me ? 'Your Cat' : 'Pick Your Cat'); } catch (e) {}
  if (me) buildMePanel();
}
$('tabPick').onclick = () => showPickTab('pick');

// ---- Custom names for the character / pet you play as (never for Luna, Lexie & Lavender) ----
function pvNameRow(key, label, fallback) {
  const cur = pvCustomCharName(key);
  return '<div class="pvCnRow" data-key="' + key + '"><span class="pvCnLbl">' + label + '</span>' +
    '<input class="pvCnInput" maxlength="14" autocomplete="off" spellcheck="false" autocapitalize="words" placeholder="' + fallback + '" value="' + (cur || '').replace(/"/g, '&quot;') + '" aria-label="name for ' + fallback + '">' +
    '<button type="button" class="pvCnOk" aria-label="save name">✅</button>' +
    (cur ? '<button type="button" class="pvCnReset" aria-label="use original name">↩️</button>' : '') + '</div>';
}
function pvApplyCharName(key, raw, reset) {
  save.customCharNames = save.customCharNames || {};
  if (reset || !pvCleanCharName(raw)) { delete save.customCharNames[key]; }
  else {
    const n = pvCleanCharName(raw);
    if (!pvCharNameOk(n)) return false;
    save.customCharNames[key] = n;
    if (save.catNames && key !== 'catcher' && key !== 'police') delete save.catNames[key];
  }
  persist();
  try { updateStatus(); } catch (e) {}
  try { const role = currentPlayRole(); if ((role === 'catcher' || role === 'police') && $('spName')) $('spName').textContent = window.__pvRoleName(role); } catch (e) {}
  return true;
}
function pvWireNameBox(box) {
  box.querySelectorAll('.pvCnRow').forEach(row => {
    const key = row.dataset.key, inp = row.querySelector('.pvCnInput');
    const ok = row.querySelector('.pvCnOk'), rs = row.querySelector('.pvCnReset');
    const msg = box.querySelector('.pvCnMsg');
    const go = () => {
      if (!pvApplyCharName(key, inp.value, false)) { if (msg) msg.textContent = 'Use 2–14 letters or numbers, and a friendly name 🐾'; inp.classList.add('bad'); return; }
      try { sfx.pop && sfx.pop(); } catch (e) {}
      buildMePanel();
    };
    ok.onclick = go;
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } e.stopPropagation(); });
    inp.addEventListener('keyup', e => e.stopPropagation());
    if (rs) rs.onclick = () => { pvApplyCharName(key, '', true); buildMePanel(); };
  });
}
function pvRenderCharNameBox() {
  const panel = $('psPanelMe'); if (!panel) return;
  let box = $('pvCharNames');
  if (!box) { box = document.createElement('div'); box.id = 'pvCharNames'; panel.appendChild(box); }
  let role = 'cat'; try { role = currentPlayRole(); } catch (e) {}
  let tab = 'animals'; try { tab = pickMenuTab || roleTab(); } catch (e) {}
  const names = $('psNames');
  if (tab === 'helpers' || role === 'catcher' || role === 'police') {
    if (names) names.classList.add('pvCnHidePresets');
    box.innerHTML = '<div class="pvCnHead">✏️ Name your character</div>' + pvNameRow('catcher', '🧤', 'Animal Catcher') + pvNameRow('police', '👮', 'Police Officer') + '<div class="pvCnMsg"></div>';
  } else if (PV_FIXED_NAME_IDS.has(activeId)) {
    if (names) names.classList.add('pvCnHidePresets');
    box.innerHTML = '<div class="pvCnNote">💛 ' + ((ANIMALS[activeId] && ANIMALS[activeId].name) || 'Luna') + ' keeps her original name.<br><small>Luna, Lexie &amp; Lavender keep their original names</small></div>';
  } else {
    if (names) names.classList.remove('pvCnHidePresets');
    const fallback = (ANIMALS[activeId] && ANIMALS[activeId].name) || 'Pet';
    box.innerHTML = '<div class="pvCnHead">✏️ Choose a name</div>' + pvNameRow(activeId, '🐾', fallback) + '<div class="pvCnMsg"></div>';
  }
  pvWireNameBox(box);
}
$('tabMe').onclick = () => showPickTab('me');
function buildMePanel() {
  $('psNameNow').textContent = catName();
  const box = $('psNames'); box.innerHTML = '';
  const picks = [['😺', ANIMALS[activeId].name], ...NAME_PICKS];
  for (const [ico, nm] of picks) {
    const b = document.createElement('button'); b.className = 'nameBtn' + (catName() === nm ? ' sel' : ''); b.dataset.narrate = nm; b.setAttribute('aria-label', nm);
    b.innerHTML = '<span class="nbIco">' + ico + '</span><span>' + nm + '</span>';
    b.onclick = () => { if (nm === ANIMALS[activeId].name) delete save.catNames[activeId]; else save.catNames[activeId] = nm; persist(); buildMePanel(); updateStatus(); };
    box.appendChild(b);
  }
  // typing your own name is for single player only (multiplayer will use the picture names)
  $('psType').classList.add('hidden'); $('psNameInput').classList.add('hidden'); $('psTypeOk').classList.add('hidden');   // old free-typing controls stay hidden
  pvRenderCharNameBox();
  $('gBoy').classList.toggle('sel', catGender() === 'boy'); $('gGirl').classList.toggle('sel', catGender() === 'girl');
}
$('psType').onclick = () => { return; $('psType').classList.add('hidden'); $('psNameInput').classList.remove('hidden'); $('psTypeOk').classList.remove('hidden'); $('psNameInput').value = catName(); $('psNameInput').focus(); };
function acceptTyped() {
  return;   // free typing removed for kid safety
  const v = ($('psNameInput').value || '').replace(/[^A-Za-z ]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12);
  if (v) { save.catNames[activeId] = v.charAt(0).toUpperCase() + v.slice(1); persist(); }
  $('psNameInput').classList.add('hidden'); $('psTypeOk').classList.add('hidden'); $('psNameInput').blur();
  buildMePanel(); updateStatus();
}
$('psTypeOk').onclick = acceptTyped;
$('psNameInput').addEventListener('keydown', e => { if (e.key === 'Enter') acceptTyped(); e.stopPropagation(); });
$('gBoy').onclick = () => { save.genders[activeId] = 'boy'; persist(); buildMePanel(); };
$('gGirl').onclick = () => { save.genders[activeId] = 'girl'; persist(); buildMePanel(); };
[['tabPick', 'Pick Your Cat'], ['tabMe', 'Your Cat'], ['gBoy', 'Boy'], ['gGirl', 'Girl'], ['psType', 'Type a name'], ['tutSkip', 'Skip'], ['tutNext', 'Next'], ['clawBtn', 'Claw']].forEach(([id, n]) => setNarr(id, n));

// open/close the pick screen with the studio
$('btnTitlePlay').onclick = () => { ac(); $('title').classList.add('hidden'); $('start').classList.remove('hidden'); $('psCoinN').textContent = save.coins || 0; showPickTab('pick'); enterStudio(); };
$('btnPickBack').onclick = () => { $('start').classList.add('hidden'); $('title').classList.remove('hidden'); };
const _choose0 = choosePlayer;
choosePlayer = function (id) { _choose0(id); if (!$('psPanelMe').classList.contains('hidden')) buildMePanel(); if (pickLoading) pickLoading.then(() => { if (STUDIO.on) try { playAnim('idle'); } catch (e) {} }); };
document.querySelectorAll('#picker .pick:not(.locked)').forEach(b => { b.onclick = () => choosePlayer(b.dataset.cat); });
$('btnPlay').addEventListener('click', () => { if (needHousePick()) return; exitStudio(); updateStatus(); renderQuest(); setTimeout(() => { if (!save.tutDone) startTutorial(); }, 900); }, true);

// ---------- loading: picture of a cat with each tip; in-game loading blurs the world ----------
const _showTip0 = showTip;
showTip = function () { _showTip0(); const id = ANIMAL_ORDER[(tipIdx + 2) % ANIMAL_ORDER.length]; const im = $('tipPic'); if (im) im.src = ANIMALS[id].pic; };

// ---------- HUD: portrait, level, health, energy, quest ----------
function playerLevel() { return 1 + Math.floor(GOALS.filter(goalDone).length / 2) + Math.floor((save.actXp || 0) / 3); }
const ESCAPE_KEY_LVL = 8;
let statusT = 0;
function updateStatus() {
  $('spImg').src = ANIMALS[activeId].pic; $('spName').textContent = catName(); $('spLvl').textContent = playerLevel();
  const hp = 100; $('hpFill').style.width = hp + '%'; $('hpTxt').textContent = '❤️ ' + hp + '/100';
  const en = Math.round(save.energy); $('enFill').style.width = en + '%'; $('enTxt').textContent = '⚡ ' + en + '/100';
}
function updateEnergy(dt) {
  const run = cat.speed > 2.6 || cat.state === 'pounce' || !cat.grounded;
  save.energy = Math.max(0, Math.min(100, save.energy + dt * (nap.on ? 10 : run ? -1.2 : 0.8)));
  statusT -= dt; if (statusT <= 0) { statusT = 0.5; updateStatus(); }
}
save.questPaid = save.questPaid || {};
function questReward(i) { return 50 + i * 25; }
function renderQuest() {
  // pay out finished quests once
  GOALS.forEach((g, i) => { if (goalDone(g) && !save.questPaid[g.id]) { save.questPaid[g.id] = true; save.coins = (save.coins || 0) + questReward(i); persist(); try { updateWorldHud(); } catch (e) {} const qp = $('questPanel'); qp.classList.remove('done'); void qp.offsetWidth; qp.classList.add('done'); } });
  const away = (() => { try { return W.isAway(); } catch (e) { return false; } })();
  let q = GOALS.find(g => !goalDone(g) && !!g.world === away) || GOALS.find(g => !goalDone(g));
  const qp = $('questPanel');
  if (!q) { $('qpNum').textContent = GOALS.length + '/' + GOALS.length; $('qpIco').textContent = '🏆'; $('qpProg').textContent = '✓'; $('qpFill').style.width = '100%'; $('qpRew').textContent = '0'; return; }
  const i = GOALS.indexOf(q), have = Math.min(q.need, progress[q.id] || 0);
  $('qpNum').textContent = (i + 1) + '/' + GOALS.length; $('qpIco').textContent = q.ico;
  $('qpProg').textContent = have + '/' + q.need; $('qpFill').style.width = (100 * have / q.need) + '%'; $('qpRew').textContent = questReward(i);
  qp.dataset.narrate = 'Quest';
}
const _renderGoals0 = renderGoals;
renderGoals = function () { _renderGoals0(); try { renderQuest(); updateStatus(); } catch (e) {} };

// ---------- claw button: a playful swipe and pounce (no hurting, just sparkles) ----------
let clawSwipe = function () {
  if (!playing || nap.on) return;
  if (humanRoleOn() && !(window.__pc && (window.__pc.caughtBy || window.__pc.cagedByCatcher))) return;
  cat.state = 'pounce'; cat.stateT = 0.32; try { playAnim('jump'); } catch (e) {}
  try { sfx.swoosh ? sfx.swoosh() : sfx.pop(); } catch (e) {}
  const fx = cat.pos.x + Math.sin(cat.yaw) * 0.8, fz = cat.pos.z + Math.cos(cat.yaw) * 0.8;
  spawnHeart(fx, cat.pos.y + 0.6, fz, '✨');
  save.energy = Math.max(0, save.energy - 2);
  const nb = nearestNpc(1.4); if (nb) try { boopNpc(nb); } catch (e) {}
  try { W.propClaw(cat, PROP_HOOKS); } catch (e) {}
}
const _doAction0 = doAction;
doAction = function (a) { if (a === 'claw') return clawSwipe(); const r = _doAction0(a); if (a === 'meow' && playing) { try { meowDistractCatchers(); } catch (e) {} } return r; };

// ---------- How to Play tutorial ----------
const TUTORIAL = [
  { pic: '🕹️', text: 'Move with the paw joystick.', target: '#joy' },
  { pic: '⬆️', text: 'Tap the jump button to hop up high.', target: '#actions [data-act=jump]' },
  { pic: '🐾', text: 'Tap the claw button to pounce and play.', target: '#clawBtn' },
  { pic: '💬', text: 'Tap the chat bubble to talk with your sisters.', target: '#chatBtn' },
  { pic: '📜', text: 'Do your quest to earn coins.', target: '#questPanel' },
  { pic: '🗺️', text: 'Tap pause, then the map, to visit new places.', target: '#btnPause' },
];
let tutI = 0, tutWasPlaying = false;
function startTutorial() { tutI = 0; tutWasPlaying = playing; playing = false; $('tutorial').classList.remove('hidden'); showTutStep(); }
function showTutStep() {
  const s = TUTORIAL[tutI];
  $('tutPic').textContent = s.pic; $('tutText').textContent = s.text;
  $('tutDots').textContent = TUTORIAL.map((x, i) => i === tutI ? '●' : '○').join('');
  $('tutNext').querySelector('span').textContent = tutI === TUTORIAL.length - 1 ? 'Play' : 'Next';
  if (save.narrator) narrate(s.text);
  const el = document.querySelector(s.target), ar = $('tutArrow');
  if (el) {
    const r = el.getBoundingClientRect(), up = r.top < window.innerHeight * 0.35;
    ar.textContent = up ? '👆' : '👇';
    ar.style.left = (r.left + r.width / 2 - 28) + 'px';
    ar.style.top = (up ? r.bottom + 4 : r.top - 66) + 'px';
    ar.classList.remove('hidden');
  } else ar.classList.add('hidden');
}
function endTutorial() { $('tutorial').classList.add('hidden'); save.tutDone = true; persist(); try { speechSynthesis.cancel(); } catch (e) {} if (started) playing = true; }
$('tutNext').onclick = () => { if (tutI < TUTORIAL.length - 1) { tutI++; showTutStep(); } else endTutorial(); };
$('tutSkip').onclick = endTutorial;


// ===========================================================================
// Pick groups (Keem's rule): Luna, Lexie and Lavender are ONE pick. They start at home together, you play one
// sister and can switch, and the other two follow you. Every other animal is its own pick and starts somewhere
// else in the world (its own spawn place), alone, making only animal sounds.
// ===========================================================================
const PICK_GROUPS = { sisters: { name: 'The Sisters', members: ['luna', 'lexie', 'lavender'], spawn: 'home', follow: true } };
for (const id of PICK_GROUPS.sisters.members) if (ANIMALS[id]) Object.assign(ANIMALS[id], { group: 'sisters', spawn: 'home' });
// spawn places for future animals (W.places ids); they stay locked until their models exist
const FUTURE_SPAWNS = { tabby: 'park', shadow: 'cattown', snowy: 'town', hamster: 'town', bunny: 'park', puppy: 'park', fox: 'cattown' };
for (const f of FUTURE_ANIMALS) Object.assign(f, { group: null, spawn: FUTURE_SPAWNS[f.id] || 'park', talks: false, locked: true });
function groupOf(id = activeId) { return ANIMALS[id] && ANIMALS[id].group ? PICK_GROUPS[ANIMALS[id].group] : null; }

buildPicker = function () {
  const box = $('picker'); box.innerHTML = '';
  const G = PICK_GROUPS.sisters, inG = G.members.includes(activeId);
  const card = document.createElement('div'); card.className = 'groupCard' + (inG ? ' sel' : '');
  card.innerHTML = '<div class="gcHead" data-narrate="Luna, Lexie and Lavender"><span class="gcHeart">💞</span><span class="gcTitle">Luna, Lexie &amp; Lavender</span></div>' +
    '<div class="gcWho">' + G.members.map(id => '<button class="pick sis" data-cat="' + id + '" aria-label="' + ANIMALS[id].name + '" data-narrate="' + ANIMALS[id].name + '"><span class="sisFrame"><img class="pic" alt="" src="' + ANIMALS[id].pic + '"></span><span class="pname">' + ANIMALS[id].name + '</span></button>').join('') + '</div>';
  box.appendChild(card);
  card.querySelector('.gcHead').onclick = () => choosePlayer(G.members.includes(activeId) ? activeId : G.members[0]);
  card.querySelectorAll('.pick').forEach(b => { b.onclick = () => choosePlayer(b.dataset.cat); });
  // other animals: one pick each (locked for now)
  for (const id of ANIMAL_ORDER) if (!ANIMALS[id].group) {
    if (ANIMALS[id].rescue && !(save.rescued || []).includes(id)) {
      const b = document.createElement('button'); b.className = 'pick locked rescue'; b.setAttribute('aria-label', ANIMALS[id].name + ' rescue at the Catcher Hideout'); b.dataset.narrate = 'Catcher Hideout';
      b.innerHTML = '<img class="pic silhP" alt="" src="' + ANIMALS[id].pic + '"><span class="lock">🚐</span>';
      b.onclick = () => { try { sfx.pop(); } catch (e) {} b.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 300 }); };
      box.appendChild(b); continue;
    }
    const b = document.createElement('button'); b.className = 'pick single' + (id === activeId ? ' sel' : '') + (ANIMALS[id].rescue ? ' rescued' : ''); b.dataset.cat = id; b.dataset.narrate = ANIMALS[id].name;
    b.innerHTML = '<img class="pic" alt="" src="' + ANIMALS[id].pic + '"><span class="pname">' + ANIMALS[id].name + '</span>'; b.onclick = () => choosePlayer(id); box.appendChild(b);
  }
  for (const f of FUTURE_ANIMALS) {
    const b = document.createElement('button'); b.className = 'pick locked'; b.setAttribute('aria-label', f.name + ' locked'); b.dataset.narrate = 'Locked';
    b.innerHTML = '<span class="silh">' + f.ico + '</span><span class="lock">🔒</span><span class="price">🪙 ' + f.price + '</span>';
    b.onclick = () => { try { sfx.pop(); } catch (e) {} b.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 300 }); };
    box.appendChild(b);
  }
};
const _choose1 = choosePlayer;
choosePlayer = function (id) { _choose1(id); buildPicker(); };
buildPicker();

// sisters follow only when you play a sister; any other animal starts at its own spawn place, alone
const _spawnSisters0 = spawnSisters;
spawnSisters = async function () { if (!groupOf()) return; return _spawnSisters0(); };
// Start house (Keem's rule): the sisters always start at their own home. Any other animal picks one of the
// walk-in houses on a picture card; many players can pick the same house (each gets its own spot inside).
let housePicked = null;
function needHousePick() {
  if (groupOf() || housePicked) return false;
  openHousePick(); return true;
}
function openHousePick() {
  const L = $('hpList'); L.innerHTML = '';
  for (const h of W.startHouses) {
    const b = document.createElement('button'); b.className = 'hpCard' + (save.startHouse === h.id ? ' sel' : ''); b.dataset.narrate = h.label; b.setAttribute('aria-label', h.label);
    b.innerHTML = '<img class="hpPic" alt="" src="' + W.houseThumb(h.id) + '"><span class="hpName"><span class="hpIco">' + h.icon + '</span>' + h.label + '</span>';
    b.onclick = () => { try { narrate(h.label); } catch (e) {} housePicked = h.id; save.startHouse = h.id; persist(); $('housePick').classList.add('hidden'); $('btnPlay').click(); };
    L.appendChild(b);
  }
  $('housePick').classList.remove('hidden'); try { narrate('Pick Your House'); } catch (e) {}
}
$('hpBack').onclick = () => $('housePick').classList.add('hidden');
async function spawnInHouse(id, n = 0) {
  // Animal Catcher / Police Officer never start at a cat house: send them to their own station instead
  try {
    const pc = window.__pc, pol = window.__pol, role = currentPlayRole();
    if (role === 'catcher' && pc && pc.spawnAtHQ) { pc.applyRole(); pc.spawnAtHQ('start'); return; }
    if (role === 'police' && pol && pol.spawnAtStation) { pol.applyRole(); pol.spawnAtStation('start'); return; }
  } catch (e) { console.warn('role spawn', e); }
  await travelTo('house_' + id);
  const sp = W.houseSpawn(id, n); if (!sp) return;
  cat.pos.set(sp.x, 0.02, sp.z); cat.yaw = sp.yaw; cat.vy = 0; cat.grounded = true; if (cat.root) { cat.root.position.copy(cat.pos); cat.root.rotation.y = cat.yaw; }
  updateCamera(0, true);
}
window.__spawnInHouse = spawnInHouse; window.__openHousePick = openHousePick;
$('btnPlay').addEventListener('click', () => { if (groupOf() || !housePicked) return; const id = housePicked; housePicked = null; setTimeout(() => spawnInHouse(id, 0), 300); });
// Sisters group (solo or Play Together): no house pick, so place a Catcher / Police Officer at their station after start
$('btnPlay').addEventListener('click', () => {
  if (!groupOf()) return;
  setTimeout(() => {
    try {
      if (!started) return;
      const pc = window.__pc, pol = window.__pol, role = currentPlayRole();
      if (role === 'catcher' && pc && pc.spawnAtHQ) { pc.applyRole(); pc.spawnAtHQ('start'); }
      else if (role === 'police' && pol && pol.spawnAtStation) { pol.applyRole(); pol.spawnAtStation('start'); }
    } catch (e) { console.warn('role spawn', e); }
  }, 450);
});

// switch sisters in the game: tap your portrait, pick a sister (strictly zero duplicates across cages & house)
let sisterSwitching = false;
async function switchSister(id) {
  if (sisterSwitching || id === activeId || !groupOf() || !groupOf().members.includes(id)) return;
  if (typeof CATCH !== 'undefined' && CATCH.held) return;
  if (typeof CATCH !== 'undefined' && CATCH.inCage) {
    try { chip('🔒 Solve the math questions to open the cage!'); openMathLock(CATCH.inCage); } catch (e) {}
    return;
  }
  sisterSwitching = true;
  try {
    try { stopFollowSister && stopFollowSister(true); } catch (e) {}
    try { if (TAG.on) stopTag(); } catch (e) {}
    const old = activeId, op = cat.pos.clone(), oyaw = cat.yaw;

    // Case A: target sister is currently a captured player sitting in a cage (cage.captive)
    const capCage = typeof HIDE !== 'undefined' && HIDE && HIDE.cages ? HIDE.cages.find(k => k.captive === id) : null;
    if (capCage) {
      if (capCage.pet) { scene.remove(capCage.pet.root); capCage.pet = null; }
      capCage.captive = null;
      if (CATCH.captive && CATCH.captive.cage === capCage) {
        const otherCap = HIDE.cages.find(k => k.captive);
        CATCH.captive = otherCap ? { id: otherCap.captive, cage: otherCap } : null;
      }
      for (let i = npcs.length - 1; i >= 0; i--) if (npcs[i].id === id) { scene.remove(npcs[i].root); npcs.splice(i, 1); }
      await loadPlayer(id);
      capCage.occupant = 'player'; capCage.door.rotation.y = 0; capCage.open = 0; capCage.opening = false;
      clearClampSides(cat);
      CATCH.inCage = capCage; CATCH.cageT = 0; CATCH.wig = 0; cat.caught = true;
      cat.pos.set(capCage.x, 0.09, capCage.z); cat.yaw = 0; cat.vy = 0; cat.grounded = true;
      if (cat.root) { cat.root.position.copy(cat.pos); cat.root.rotation.y = 0; }
      const nn = await spawnNpc(old, op.x, op.z);
      if (nn) { nn.pos.y = op.y; nn.yaw = oyaw; if (nn.root) { nn.root.position.copy(nn.pos); nn.root.rotation.y = nn.yaw; } }
      try { updateCamera(0, true); } catch (e) {}
      hideTap(); openMathLock(capCage);
      persist(); updateStatus(); sfx.meow(id);
      return;
    }

    const n = npcs.find(x => x.id === id); if (!n) return;
    const sr = typeof ROAM !== 'undefined' && ROAM.sisters ? ROAM.sisters.find(s => s.n === n) : null;
    if (sr && sr.state === 'carried') {
      try { chip('🐾 ' + ANIMALS[id].name + ' is being carried!'); } catch (e) {}
      return;
    }

    // Case B: target sister is currently a caged NPC in Animal Control -> move player into that cage cleanly
    if (sr && sr.state === 'caged' && sr.cage) {
      const cage = sr.cage;
      scene.remove(n.root); npcs.splice(npcs.indexOf(n), 1);
      ROAM.sisters = ROAM.sisters.filter(s => s !== sr && s.n !== n);
      await loadPlayer(id);
      cage.occupant = 'player'; cage.door.rotation.y = 0; cage.open = 0; cage.opening = false;
      clearClampSides(cat);
      CATCH.inCage = cage; CATCH.cageT = 0; CATCH.wig = 0; cat.caught = true;
      cat.pos.set(cage.x, 0.09, cage.z); cat.yaw = 0; cat.vy = 0; cat.grounded = true;
      if (cat.root) { cat.root.position.copy(cat.pos); cat.root.rotation.y = 0; }
      const nn = await spawnNpc(old, op.x, op.z);
      if (nn) { nn.pos.y = op.y; nn.yaw = oyaw; if (nn.root) { nn.root.position.copy(nn.pos); nn.root.rotation.y = nn.yaw; } }
      try { updateCamera(0, true); } catch (e) {}
      hideTap(); openMathLock(cage);
      persist(); updateStatus(); sfx.meow(id);
      return;
    }

    // Case C: normal switch between two free sisters
    const np = n.pos.clone(), nyaw = n.yaw;
    scene.remove(n.root); npcs.splice(npcs.indexOf(n), 1);
    if (typeof ROAM !== 'undefined' && ROAM.sisters) ROAM.sisters = ROAM.sisters.filter(s => s.n !== n);
    await loadPlayer(id);
    cat.pos.copy(np); cat.yaw = nyaw; cat.vy = 0; cat.grounded = true; if (cat.root) { cat.root.position.copy(cat.pos); cat.root.rotation.y = cat.yaw; }
    const nn = await spawnNpc(old, op.x, op.z);
    if (nn) { nn.pos.y = op.y; nn.yaw = oyaw; if (nn.root) { nn.root.position.copy(nn.pos); nn.root.rotation.y = nn.yaw; } }
    persist(); updateStatus(); sfx.meow(id); spawnHeart(cat.pos.x, 1.1, cat.pos.z, '✨');
  } finally {
    sisterSwitching = false;
  }
}
$('statusPanel').addEventListener('pointerdown', e => {
  e.stopPropagation(); if (!started || !groupOf()) return;
  const sw = $('sisSwitch'); if (!sw.classList.contains('hidden')) { sw.classList.add('hidden'); return; }
  sw.innerHTML = ''; for (const id of groupOf().members) {
    const caged = isCaptiveInAnyCage(id) || npcs.some(x => x.id === id && x.acHeld) || (id === activeId && typeof CATCH !== 'undefined' && !!CATCH.inCage);
    const b = document.createElement('button'); b.className = 'swBtn' + (id === activeId ? ' sel' : ''); b.dataset.narrate = ANIMALS[id].name; b.setAttribute('aria-label', ANIMALS[id].name + (caged ? ' (in cage)' : ''));
    b.innerHTML = '<img alt="" src="' + ANIMALS[id].pic + '">' + (caged ? '<span style="position:absolute;bottom:2px;right:2px;font-size:12px">🔒</span>' : '');
    b.style.position = 'relative';
    b.onpointerdown = ev => { ev.stopPropagation(); sw.classList.add('hidden'); switchSister(id); }; sw.appendChild(b);
  }
  sw.classList.remove('hidden');
});



// ===========================================================================
// Living world: day and night, gentle weather, hide and seek, calm mode, cozy music.
// Everything here is kid-safe: no thunder, no flashes, no scary sounds.
// ===========================================================================
var LIFE = { ready: false };
var LIGHTS = null;
function isCalm() { return !!save.calm; }
function lifeInit() {
  if (LIFE.ready) return; LIFE.ready = true;
  LIFE.hemi = scene.children.find(o => o.isHemisphereLight);
  LIFE.c = { sunDay: new THREE.Color('#fff1d6'), sunSet: new THREE.Color('#ffae70'), moon: new THREE.Color('#9fb4ff'),
    fogDay: new THREE.Color('#d4e9f2'), fogSet: new THREE.Color('#f2a98c'), fogNight: new THREE.Color('#1d2747'), fogRain: new THREE.Color('#b4c2cc'), fogSnow: new THREE.Color('#e6eef6'),
    skyDay: new THREE.Color('#ffffff'), skySet: new THREE.Color('#ff9f7e'), skyNight: new THREE.Color('#27315e'), skyRain: new THREE.Color('#b8c4cc'),
    hemiDay: new THREE.Color('#d6ecff'), hemiNight: new THREE.Color('#8494d6'), tmp: new THREE.Color(), tmp2: new THREE.Color() };
  // stars on the sky dome
  const n = 420, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const u = Math.random() * Math.PI * 2, v = Math.acos(1 - Math.random() * 0.95); const r = 110; pos[i * 3] = Math.sin(v) * Math.cos(u) * r; pos[i * 3 + 1] = Math.cos(v) * r * 0.9 + 4; pos[i * 3 + 2] = Math.sin(v) * Math.sin(u) * r; }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  LIFE.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#fffbe8', size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  LIFE.stars.renderOrder = -1; LIFE.stars.frustumCulled = false; scene.add(LIFE.stars);
  // moon
  const mc = document.createElement('canvas'); mc.width = mc.height = 64; const mg = mc.getContext('2d'); const rg = mg.createRadialGradient(32, 32, 10, 32, 32, 32); rg.addColorStop(0, '#fffbe8'); rg.addColorStop(0.55, '#fff6d0'); rg.addColorStop(0.62, 'rgba(255,246,208,0.35)'); rg.addColorStop(1, 'rgba(255,246,208,0)'); mg.fillStyle = rg; mg.fillRect(0, 0, 64, 64);
  LIFE.moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(mc), transparent: true, fog: false, depthWrite: false, opacity: 0 })); LIFE.moon.scale.setScalar(14); scene.add(LIFE.moon);
  // fireflies, rain, snow and leaves share one small particle helper
  LIFE.fx = {
    fire: makeParticles(70, '#fff27a', 0.32, true),
    rain: makeParticles(700, '#dbe9ff', 0.16, false, 'streak'),
    snow: makeParticles(500, '#ffffff', 0.34, false),
    leaf: makeParticles(110, '#e6a347', 0.45, false, 'leaf'),
  };
  LIFE.prints = makePrints(70); LIFE.puddles = [];
}
function dotTex(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
  if (kind === 'streak') { const gr = g.createLinearGradient(16, 0, 16, 32); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,0.9)'); g.fillStyle = gr; g.fillRect(13, 0, 6, 32); }
  else if (kind === 'leaf') { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(16, 16, 13, 7, 0.6, 0, 7); g.fill(); }
  else { const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }
  return new THREE.CanvasTexture(c);
}
function makeParticles(n, color, size, glow, kind) {
  const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3), geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ color, size: kind === 'streak' ? size * 4 : size, map: dotTex(kind), transparent: true, opacity: 0, depthWrite: false, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending });
  const p = new THREE.Points(geo, m); p.frustumCulled = false; p.visible = false; scene.add(p);
  return { p, pos, vel, n, amt: 0, init: false, kind };
}
// rain, snow, leaves and fireflies live in a box around the camera, so a few hundred points cover the whole world
function stepParticles(P, dt, amt, kind) {
  P.amt += (amt - P.amt) * Math.min(1, dt * 0.6);
  const on = P.amt > 0.02; P.p.visible = on; if (!on) { P.init = false; return; }
  P.p.material.opacity = Math.min(1, P.amt) * (kind === 'fire' ? 0.95 : kind === 'rain' ? 0.75 : 0.95);
  const c = camera.position, S = kind === 'fire' ? 14 : 18, H = kind === 'fire' ? 3 : 14, pos = P.pos, vel = P.vel, t = performance.now() / 1000;
  const ax = cat.pos.x, az = cat.pos.z;
  for (let i = 0; i < P.n; i++) {
    const k = i * 3;
    if (!P.init) { pos[k] = ax + (Math.random() - 0.5) * 2 * S; pos[k + 1] = Math.random() * H + (kind === 'fire' ? 0.3 : 0); pos[k + 2] = az + (Math.random() - 0.5) * 2 * S; vel[k] = Math.random() * 6.28; }
    if (kind === 'rain') { pos[k + 1] -= 13 * dt; pos[k] += 1.2 * dt; }
    else if (kind === 'snow') { pos[k + 1] -= 1.1 * dt; pos[k] += Math.sin(t * 0.8 + vel[k]) * 0.4 * dt; pos[k + 2] += Math.cos(t * 0.6 + vel[k]) * 0.3 * dt; }
    else if (kind === 'leaf') { pos[k] += (3.2 + Math.sin(t + vel[k]) * 1.2) * dt; pos[k + 1] += Math.sin(t * 2 + vel[k]) * 0.8 * dt - 0.3 * dt; pos[k + 2] += Math.cos(t * 1.3 + vel[k]) * 0.8 * dt; }
    else { pos[k] += Math.sin(t * 0.7 + vel[k]) * 0.35 * dt; pos[k + 1] += Math.sin(t * 1.1 + vel[k] * 2) * 0.25 * dt; pos[k + 2] += Math.cos(t * 0.5 + vel[k]) * 0.35 * dt; }
    // wrap around the player
    if (pos[k + 1] < 0 || pos[k + 1] > H + 2) { pos[k + 1] = kind === 'fire' ? 0.4 + Math.random() * H : H; if (kind !== 'fire') { pos[k] = ax + (Math.random() - 0.5) * 2 * S; pos[k + 2] = az + (Math.random() - 0.5) * 2 * S; } }
    if (pos[k] < ax - S) pos[k] += 2 * S; else if (pos[k] > ax + S) pos[k] -= 2 * S;
    if (pos[k + 2] < az - S) pos[k + 2] += 2 * S; else if (pos[k + 2] > az + S) pos[k + 2] -= 2 * S;
  }
  P.init = true; P.p.geometry.attributes.position.needsUpdate = true;
  if (kind === 'fire') P.p.material.size = 0.28 + Math.sin(t * 6) * 0.06;
}
// paw prints in the snow (a ring buffer of little decals that fade)
function makePrints(n) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = 'rgba(150,170,200,0.85)';
  g.beginPath(); g.ellipse(32, 40, 13, 11, 0, 0, 7); g.fill(); for (const [x, y] of [[16, 22], [27, 14], [38, 14], [49, 22]]) { g.beginPath(); g.ellipse(x, y, 5.5, 7, 0, 0, 7); g.fill(); }
  const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0.8 });
  const geo = new THREE.PlaneGeometry(0.22, 0.22); geo.rotateX(-Math.PI / 2);
  const im = new THREE.InstancedMesh(geo, mat, n); im.frustumCulled = false; im.count = 0; scene.add(im);
  return { im, n, i: 0, list: [], last: null, side: 1 };
}
function addPrint(x, z, yaw, side) {
  const P = LIFE.prints; const ox = Math.cos(yaw) * 0.07 * side, oz = -Math.sin(yaw) * 0.07 * side;
  P.list[P.i] = { x: x + ox, z: z + oz, yaw, t: 22 }; P.i = (P.i + 1) % P.n; P.im.count = Math.min(P.n, Math.max(P.im.count, P.i === 0 ? P.n : P.i));
}
var _pm = new THREE.Matrix4(), _pq = new THREE.Quaternion(), _ps = new THREE.Vector3(), _pp = new THREE.Vector3(), _py = new THREE.Vector3(0, 1, 0);
function stepPrints(dt) {
  const P = LIFE.prints; let any = false;
  for (let i = 0; i < P.list.length; i++) { const p = P.list[i]; if (!p) continue; p.t -= dt; const s = p.t > 0 ? Math.min(1, p.t / 4) : 0; _pq.setFromAxisAngle(_py, p.yaw); _ps.set(s, 1, s); _pp.set(p.x, 0.012, p.z); _pm.compose(_pp, _pq, _ps); P.im.setMatrixAt(i, _pm); any = true; }
  if (any) P.im.instanceMatrix.needsUpdate = true;
}

// ---------- day and night ----------
var DAY = { t: (save.dayT ?? 0.25), len: 660 };   // one full day = 11 minutes; t: 0 sunrise, ~0.62 sunset, then night
function dayInfo() {
  const t = (save.alwaysDay && !sessionClockOn()) ? 0.3 : DAY.t;
  const D = 0.66;                                              // most of the cycle is daytime
  const e = t < D ? Math.sin(Math.PI * t / D) : -Math.sin(Math.PI * (t - D) / (1 - D));
  const night = THREE.MathUtils.smoothstep(-e, -0.02, 0.3);   // 0 day .. 1 deep night
  const dusk = Math.max(0, 1 - Math.abs(e) / 0.28) * (1 - night * 0.6); // sunrise/sunset glow
  return { t, e, night, dusk, ang: t < D ? Math.PI * t / D : Math.PI * (t - D) / (1 - D) };
}
// ---------- weather ----------
var WX = { kind: 'sun', next: 150 + Math.random() * 60, amt: { rain: 0, snow: 0, wind: 0 }, snowGround: 0, shakeT: 0, puddleT: 0, wetT: 0, splashT: 0 };
function pickWeather() {
  if (isCalm() || save.weather === false) return 'sun';
  const bag = ['sun', 'sun', 'rain', 'snow', 'wind', 'sun', 'snow', 'rain'];
  let k = bag[Math.floor(Math.random() * bag.length)]; if (k === WX.kind) k = 'sun';
  return k;
}
function setWeather(k, now) { WX.kind = k; if (now) { for (const q of ['rain', 'snow', 'wind']) WX.amt[q] = q === k ? 1 : 0; WX.snowGround = k === 'snow' ? 1 : 0; if (typeof LIFE !== 'undefined' && LIFE.fx) for (const q of ['rain', 'snow', 'leaf']) if (LIFE.fx[q]) LIFE.fx[q].amt = (q === 'leaf' ? 'wind' : q) === k ? 1 : 0; } WX.next = 150 + Math.random() * 90; updateSkyChip(); if (k === 'rain') WX.puddleT = 0; }
window.__setWeather = setWeather;
window.__setDay = t => { DAY.t = t; updateSkyChip(); };
// ---------- multiplayer session day/night clock ----------
// In a multiplayer session every player computes the time of day from the shared server clock plus the
// room's shared offset (see mp.js), so it is the same time of day for everyone in the session, including
// late joiners. Solo play keeps the original saved, dt-based cycle.
function sessionClockOn() { try { return typeof MP !== 'undefined' && !!MP && MP.enabled && !!save.multiplayer; } catch (e) { return false; } }
function sessionDayT() {
  const ck = MP.getClock ? MP.getClock() : null;
  const cyc = DAY.len * 1000;
  const ms = MP.serverNow() + (ck ? ck.off : 0);
  return (((ms % cyc) + cyc) % cyc) / cyc;
}
const DAY_PRESET = { day: 0.25, night: 0.82 };
function toggleDayNight() {
  const toNight = dayInfo().night <= 0.5;
  const target = toNight ? DAY_PRESET.night : DAY_PRESET.day;
  if (sessionClockOn()) {
    // move the whole session: choose the shared offset that puts "now" at the target time
    const cyc = DAY.len * 1000;
    MP.setClockOffset(target * cyc - MP.serverNow());
    DAY.t = sessionDayT();
  } else {
    if (save.alwaysDay) { save.alwaysDay = false; persist(); refreshLifeSettings(); }
    DAY.t = target;
  }
  updateSkyChip();
  try { chip(toNight ? '🌙' : '☀️'); setTimeout(() => unchip(), 1500); } catch (e) {}
}
if ($('skyChip')) $('skyChip').addEventListener('click', e => { e.stopPropagation(); toggleDayNight(); });
window.__toggleDayNight = toggleDayNight;
window.__dayState = () => ({ t: dayInfo().t, night: dayInfo().night, session: sessionClockOn(), clock: (typeof MP !== 'undefined' && MP.getClock) ? MP.getClock() : null, srvOff: (typeof MP !== 'undefined' && MP.srvOff) || 0 });
function indoors() { return (W.inBuilding && W.inBuilding(cat.pos.x, cat.pos.z)) || (ctx_inHouse()); }
function ctx_inHouse() { return cat.pos.z < ZF - 0.2 && cat.pos.z > ZB - 0.5 && Math.abs(cat.pos.x) < HX + 0.5; }
function updateSkyChip() {
  const el = $('skyChip'); if (!el) return;
  const di = dayInfo();
  el.textContent = (di.night > 0.5 ? '🌙' : di.dusk > 0.5 ? '🌅' : '☀️') + ({ sun: '', rain: '🌧️', snow: '❄️', wind: '🍃' }[WX.kind] || '');
  el.dataset.narrate = (di.night > 0.5 ? 'Night' : 'Day') + (WX.kind === 'sun' ? '' : ', ' + { rain: 'rain', snow: 'snow', wind: 'windy' }[WX.kind]);
}
function shakeOff(a) { a._shake = 0.7; spawnHeart(a.pos.x, (a.pos.y || 0) + 0.9, a.pos.z, '💦'); }
var lifeChipT = 0, sleepyT = 20, dayPersistT = 0;
function updateLife(dt) {
  lifeInit();
  if (sessionClockOn()) DAY.t = sessionDayT();
  else if (!save.alwaysDay) DAY.t = (DAY.t + dt / DAY.len) % 1;
  dayPersistT -= dt; if (dayPersistT <= 0) { dayPersistT = 10; save.dayT = DAY.t; persist(); }
  const di = dayInfo(), C = LIFE.c;
  // weather timer (changes slowly; calm mode keeps it sunny)
  WX.next -= dt; if (WX.next <= 0) setWeather(pickWeather());
  if ((isCalm() || save.weather === false) && WX.kind !== 'sun') setWeather('sun');
  const inside = indoors();
  for (const k of ['rain', 'snow', 'wind']) WX.amt[k] += ((WX.kind === k ? 1 : 0) - WX.amt[k]) * Math.min(1, dt * 0.12);
  WX.snowGround += ((WX.kind === 'snow' ? 1 : 0) - WX.snowGround) * Math.min(1, dt * (WX.kind === 'snow' ? 0.05 : 0.03));
  const rain = WX.amt.rain, snow = WX.amt.snow;
  // light
  const dayK = 1 - di.night;
  sun.intensity = THREE.MathUtils.lerp(0.6, 2.6, dayK) * (1 - rain * 0.45 - snow * 0.2);
  sun.color.copy(C.sunDay).lerp(C.sunSet, di.dusk * 0.8).lerp(C.moon, di.night);
  if (LIFE.hemi) { LIFE.hemi.intensity = THREE.MathUtils.lerp(0.95, 1.1, dayK); LIFE.hemi.color.copy(C.hemiDay).lerp(C.hemiNight, di.night); }
  C.tmp.copy(C.fogDay).lerp(C.fogSet, di.dusk * 0.85).lerp(C.fogRain, rain * 0.6).lerp(C.fogSnow, snow * 0.5).lerp(C.fogNight, di.night * 0.92);
  scene.fog.color.copy(C.tmp);
  if (skyDome) { C.tmp2.copy(C.skyDay).lerp(C.skySet, di.dusk).lerp(C.skyRain, rain * 0.6).lerp(C.skyNight, di.night * 0.95); skyDome.material.color.copy(C.tmp2); }
  LIFE.stars.position.copy(camera.position); LIFE.stars.material.opacity = Math.max(0, di.night - 0.2) * (1 - rain * 0.8);
  { const a = di.ang, mx = Math.cos(a) * 90, my = Math.sin(a) * 60 + 10; LIFE.moon.position.set(camera.position.x + mx, camera.position.y + my, camera.position.z - 40); LIFE.moon.material.opacity = di.night * (1 - rain * 0.7); }
  if (W.setEnv) W.setEnv(di.night, WX.snowGround);
  // street lights, indoor ceiling lights and cozy night lights (js/lights.js)
  safe('lights', () => {
    if (!LIGHTS) LIGHTS = createLights({ scene, W, camera });
    LIGHTS.update(dt, { night: di.night, dusk: di.dusk, x: cat.pos.x, z: cat.pos.z, insideHome: ctx_inHouse(), building: W.inBuilding ? W.inBuilding(cat.pos.x, cat.pos.z) : null, inTreehouse: inTreehouse(cat.pos.x, cat.pos.z) });
  });
  W.calm = isCalm();
  // particles (hidden indoors)
  const outside = !inside;
  stepParticles(LIFE.fx.fire, dt, outside ? Math.max(0, di.night - 0.35) * (1 - rain) * (1 - snow) : 0, 'fire');
  stepParticles(LIFE.fx.rain, dt, outside ? rain : 0, 'rain');
  stepParticles(LIFE.fx.snow, dt, outside ? snow : 0, 'snow');
  stepParticles(LIFE.fx.leaf, dt, outside ? WX.amt.wind : 0, 'leaf');
  // wind makes bushes sway now and then
  if (WX.amt.wind > 0.5 && W.bushes && Math.random() < dt * 3) { const b = W.bushes[Math.floor(Math.random() * W.bushes.length)]; if (b && Math.hypot(b.x - cat.pos.x, b.z - cat.pos.z) < 25) b.wob = 0.6; }
  // puddles while it rains (splash in them!); they dry up after the rain
  updatePuddles(dt, rain, outside);
  // paw prints in the snow
  if (WX.snowGround > 0.45 && outside && cat.grounded && cat.pos.y < 0.1) {
    const P = LIFE.prints; if (!P.last || Math.hypot(cat.pos.x - P.last.x, cat.pos.z - P.last.z) > 0.32) { P.side = -P.side; addPrint(cat.pos.x, cat.pos.z, cat.yaw, P.side); P.last = { x: cat.pos.x, z: cat.pos.z }; }
  }
  stepPrints(dt);
  // getting wet: shake it off when you come inside or the rain stops
  if (rain > 0.5 && outside) WX.wetT = Math.min(20, WX.wetT + dt); else if (WX.wetT > 3 && (!outside || rain < 0.2)) { WX.wetT = 0; shakeOff(cat); for (const n of npcs) if (n.model && Math.hypot(n.pos.x - cat.pos.x, n.pos.z - cat.pos.z) < 8) setTimeout(() => shakeOff(n), 300 + Math.random() * 500); }
  for (const a of [cat, ...npcs]) if (a._shake > 0 && a.root) { a._shake -= dt; a.root.rotation.z = Math.sin(a._shake * 45) * 0.22 * Math.min(1, a._shake * 2); if (a._shake <= 0) a.root.rotation.z = 0; }
  // sleepy sisters at night
  sleepyT -= dt;
  if (sleepyT <= 0) {
    sleepyT = 18 + Math.random() * 14;
    if (di.night > 0.6 && !HS.on && !TAG.on) {
      const n = npcs.filter(x => x.model && !x.social && !x.hop)[Math.floor(Math.random() * npcs.length)];
      if (n) { headBubble(n, '😴', 'Sleepy'); try { npcSay(n, 'nap'); } catch (e) {} if (!W.isAway() && ACTIVITIES.nap) { const t = ACTIVITIES.nap(n); if (t) { finishTask(n); startTask(n, t); } } }
    }
  }
  lifeChipT -= dt; if (lifeChipT <= 0) { lifeChipT = 2; updateSkyChip(); }
}
function updatePuddles(dt, rain, outside) {
  const L = LIFE.puddles;
  if (rain > 0.6) {
    WX.puddleT -= dt;
    if (WX.puddleT <= 0 && L.length < 14) {
      WX.puddleT = 0.6;
      for (let k = 0; k < 6; k++) {
        const a = Math.random() * 6.28, r = 3 + Math.random() * 14, x = cat.pos.x + Math.cos(a) * r, z = cat.pos.z + Math.sin(a) * r;
        if (W.blockAt(x, z, 0.05, 0.8) || (W.inBuilding && W.inBuilding(x, z)) || (Math.abs(x) < HX + 1 && z > ZB - 1 && z < ZF + 1) || W.groundAt(x, z, 0.2) > 0.05) continue;
        if (L.some(p => Math.hypot(p.x - x, p.z - z) < 2.5)) continue;
        const s = 0.6 + Math.random() * 0.7;
        const m = new THREE.Mesh(new THREE.CircleGeometry(1, 20), new THREE.MeshStandardMaterial({ color: '#8fb8d8', roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0, depthWrite: false }));
        m.rotation.x = -Math.PI / 2; m.scale.set(s * 1.3, s, 1); m.position.set(x, 0.015, z); scene.add(m);
        L.push({ m, x, z, r: s * 1.1, o: 0 }); break;
      }
    }
  }
  for (let i = L.length - 1; i >= 0; i--) {
    const p = L[i]; const want = rain > 0.3 ? 0.75 : 0; p.o += (want - p.o) * Math.min(1, dt * (want ? 0.5 : 0.08)); p.m.material.opacity = p.o;
    if (!want && p.o < 0.02) { scene.remove(p.m); p.m.geometry.dispose(); p.m.material.dispose(); L.splice(i, 1); continue; }
    if (Math.hypot(cat.pos.x - p.x, cat.pos.z - p.z) < p.r && cat.grounded && cat.pos.y < 0.1 && (cat.speed || 0) > 0.6) {
      WX.splashT -= dt; if (WX.splashT <= 0) { WX.splashT = 0.45; spawnHeart(cat.pos.x, 0.4, cat.pos.z, '💦'); try { sfx.splash(); } catch (e) {} WX.wetT = Math.max(WX.wetT, 4); }
    }
  }
}

// ---------- calm mode: softer sounds, slower camera, no flashing, sunny weather ----------
var _tone0 = tone;
tone = function (freq, dur, type, vol = 0.15, slide, delay) { return _tone0(freq, dur, type, isCalm() ? vol * 0.45 : vol, slide, delay); };

// ---------- music: cozy at home, bouncy outside, upbeat for games ----------
var MUSIC = { el: {}, cur: null, base: { home: 0.55, outdoor: 0.5, play: 0.45 } };
function musicFor() {
  if (!started) return null;
  if (TAG.on || HS.on || (W.course && W.course.on) || (typeof RACE !== 'undefined' && RACE.on)) return 'play';
  return W.isAway() ? 'outdoor' : 'home';
}
function musicVol() { return (save.musicVol ?? 0.5) * (isCalm() ? 0.55 : 1); }
function updateMusic(dt) {
  const want = save.music === false || onBreak ? null : musicFor();
  for (const id of ['home', 'outdoor', 'play']) {
    let a = MUSIC.el[id];
    const target = id === want ? musicVol() * MUSIC.base[id] : 0;
    if (!a) { if (!target) continue; a = MUSIC.el[id] = new Audio('assets/music/' + id + '.mp3'); a.loop = true; a.volume = 0; a.preload = 'auto'; }
    const v = a.volume + Math.sign(target - a.volume) * Math.min(Math.abs(target - a.volume), dt * 0.35);
    a.volume = Math.max(0, Math.min(1, v));
    if (target > 0 && a.paused) a.play().catch(() => {});
    if (target === 0 && a.volume < 0.01 && !a.paused) a.pause();
  }
}

// ---------- hide and seek (Play tab): sisters hide, you find them with warmer/colder paws; then you hide ----------
var HS = { on: false, phase: null, role: null, t: 0, hiders: [], seeker: null, seekIdx: 0, score: 0, lastD: null, hintT: 0, peekT: 0, goal: null, searchT: 0 };
var HS_YAY = { luna: 'Ta-da! Yay!', lexie: 'Yay...!', lavender: 'Yay! Yay!' };
function hsActors() { return npcs.filter(n => n.model); }
function hsHud(ico, text, cls = '') {
  const h = $('hsHud'); h.className = cls; h.classList.remove('hidden');
  const pics = HS.role === 'seek' ? HS.hiders.map(x => '<img alt="" class="' + (x.found ? 'got' : '') + '" src="' + ANIMALS[x.n.id].pic + '">').join('') : (HS.seeker ? '<img alt="" class="got" src="' + ANIMALS[HS.seeker.id].pic + '">' : '');
  h.innerHTML = '<span class="hsIco">' + ico + '</span><span class="hsTxt">' + text + '</span><span class="hsPics">' + pics + '</span>';
  h.dataset.narrate = text.replace(/[0-9]/g, '').trim();
}
function hsSpots() {
  const out = [], px = cat.pos.x, pz = cat.pos.z, near = (x, z, r) => Math.hypot(x - px, z - pz) < r && Math.hypot(x - px, z - pz) > 3.5;
  if (!W.isAway()) {
    for (const s of napSpots) if (!s.inside) out.push({ x: s.x, z: s.z, y: s.h, kind: 'nap' });
    if (interact.catTreeCubby) out.push({ x: interact.catTreeCubby.x, z: interact.catTreeCubby.z, y: interact.catTreeCubby.h || 0, kind: 'cubby' });
    for (let i = 0; i < 6; i++) { const p = freeFloorPoint(Math.random() < 0.6); out.push({ x: p.x, z: p.z, y: 0, kind: 'floor' }); }
  } else {
    for (const p of W.props) if (p.kind === 'hide' && near(p.x, p.z, 26)) out.push({ x: p.x, z: p.z, y: 0.02, kind: 'box', prop: p });
    for (const b of W.bushes) if (near(b.x, b.z, 20)) out.push({ x: b.x, z: b.z, y: 0, kind: 'bush', bush: b });
    for (const s of (W.napSpots || [])) if (near(s.x, s.z, 22)) out.push({ x: s.x, z: s.z, y: s.h, kind: 'nap' });
  }
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  const pick = [];
  for (const s of out) { if (pick.every(p => Math.hypot(p.x - s.x, p.z - s.z) > 4)) pick.push(s); if (pick.length >= 3) break; }
  while (pick.length < 3) { const a = Math.random() * 6.28, r = 5 + Math.random() * 5; pick.push({ x: px + Math.cos(a) * r, z: pz + Math.sin(a) * r, y: 0, kind: 'floor' }); }
  return pick;
}
function startHS() {
  if (!hsActors().length) return;
  if (TAG.on) stopTag(true);
  FOLLOW.line = false; try { stopFollowSister(true); } catch (e) {} try { if (RACE.on) endRace(true); } catch (e) {}
  for (const n of npcs) { finishTask(n); n.social = { kind: 'hs' }; }
  HS.on = true; HS.score = 0; HS.seekIdx = 0;
  $('tagDone').classList.remove('hidden');
  hsBeginSeek();
}
function stopHS() {
  if (!HS.on) return;
  HS.on = false; $('hsCover').classList.add('hidden'); $('tagDone').classList.add('hidden');
  for (const n of npcs) { if (n.root) n.root.visible = true; if (n.social && n.social.kind === 'hs') endSocialNpc(n); }
  for (const h of HS.hiders) if (!h.found) teleportNear(h.n);
  hsHud('⭐', 'Hide and seek: ' + HS.score); setTimeout(() => { if (!HS.on) $('hsHud').classList.add('hidden'); }, 3000);
  HS.hiders = []; HS.seeker = null; HS.role = null;
}
function hsBeginSeek() {
  HS.role = 'seek'; HS.phase = 'count'; HS.t = 3.2; HS.lastD = null; HS.peekT = 0;
  HS.hiders = hsActors().map(n => ({ n, spot: null, found: false }));
  const spots = hsSpots(); HS.hiders.forEach((h, i) => h.spot = spots[i % spots.length]);
  $('hsCover').classList.remove('hidden'); $('hsCover').innerHTML = '<div class="hcIco">🙈</div><div class="hcNum">3</div><div class="hcTxt">Close your eyes!</div>';
  hsHud('🙈', 'Sisters are hiding...');
}
function hsPlaceHiders() {
  for (const h of HS.hiders) { const s = h.spot; h.n.pos.set(s.x, s.y, s.z); h.n.hop = null; if (h.n.root) { h.n.root.visible = false; h.n.root.position.copy(h.n.pos); } }
  $('hsCover').classList.add('hidden');
  hsHud('🔎', 'Find your sisters!');
  try { sfx.pop(); } catch (e) {}
}
function hsFound(h) {
  h.found = true; const n = h.n; if (n.root) n.root.visible = true;
  const fp = freePointNear(cat.pos.x, cat.pos.z, 1.1, n); n.pos.set(h.spot.x, h.spot.y, h.spot.z); npcHop(n, fp.x, fp.z, 0);
  if (h.spot.bush) h.spot.bush.wob = 1;
  headBubble(n, '🎉', 'Found!'); spawnHeart(h.spot.x, (h.spot.y || 0) + 1, h.spot.z, '✨');
  try { sfx.pop(); } catch (e) {}
  if (save.voice && canTalk(n.id)) { const t = HS_YAY[n.id]; if (t) setTimeout(() => say(t, n.id), 350); }
  HS.lastD = null;
  if (HS.hiders.every(x => x.found)) {
    HS.score++; HS.phase = 'cheer'; HS.t = 3.0;
    hsHud('🎉', 'You found everyone!'); try { sfx.fanfare(); } catch (e) {} worldCoin(3, cat.pos.x, 1, cat.pos.z);
  } else hsHud('🔎', 'Find your sisters!');
}
function hsBeginHide() {
  const A = hsActors(); if (!A.length) { stopHS(); return; }
  HS.role = 'hide'; HS.phase = 'hidecount'; HS.t = 10; HS.seeker = A[HS.seekIdx++ % A.length]; HS.goal = null;
  HS.hiders = [];
  for (const n of A) { n.hop = null; if (n.root) n.root.visible = true; }
  headBubble(HS.seeker, '🙈', '1, 2, 3...', 10);
  hsHud('🏃', 'Go hide! 10');
}
function updateHS(dt) {
  if (!HS.on) return;
  HS.t -= dt;
  if (HS.role === 'seek') {
    if (HS.phase === 'count') { const k = Math.max(1, Math.ceil(HS.t)); const num = $('hsCover').querySelector('.hcNum'); if (num && num.textContent !== String(k)) num.textContent = k; if (HS.t <= 0) { HS.phase = 'find'; HS.t = 0; HS.peekT = 70; hsPlaceHiders(); } return; }
    if (HS.phase === 'cheer') { if (HS.t <= 0) hsBeginHide(); return; }
    // find phase
    let best = null, bd = 1e9;
    for (const h of HS.hiders) if (!h.found) { const d = Math.hypot(cat.pos.x - h.spot.x, cat.pos.z - h.spot.z); if (d < bd) { bd = d; best = h; } }
    if (!best) return;
    if (bd < 1.45 && Math.abs(cat.pos.y - (best.spot.y || 0)) < 1.3) { hsFound(best); return; }
    HS.hintT -= dt;
    if (HS.hintT <= 0) {
      HS.hintT = 0.8;
      let ico = '🐾', txt = 'Find your sisters!', cls = '';
      if (bd < 3.2) { ico = '🐾🐾🐾'; txt = 'Super close!'; cls = 'hot'; }
      else if (HS.lastD != null && bd < HS.lastD - 0.25) { ico = '🔥'; txt = 'Warmer!'; cls = 'warm'; }
      else if (HS.lastD != null && bd > HS.lastD + 0.25) { ico = '❄️'; txt = 'Colder...'; cls = 'cold'; }
      if (HS.lastD == null || Math.abs(bd - HS.lastD) > 0.25 || bd < 3.2) { hsHud(ico, txt, cls); HS.lastD = bd; }
      // the hiding spot wiggles a little when you are near
      if (bd < 6) { if (best.spot.bush) best.spot.bush.wob = 0.5; else if (Math.random() < 0.4) spawnHeart(best.spot.x, (best.spot.y || 0) + 0.6, best.spot.z, '👀'); }
    }
    HS.peekT -= dt;
    if (HS.peekT <= 0) { HS.peekT = 12; for (const h of HS.hiders) if (!h.found) { headBubble(h.n, '👋', 'Over here!', 2.5); spawnHeart(h.spot.x, (h.spot.y || 0) + 0.8, h.spot.z, '🐾'); } try { sfx.meow(best.n.id, 0.5); } catch (e) {} }
  } else if (HS.role === 'hide') {
    if (HS.phase === 'hidecount') {
      const k = Math.max(1, Math.ceil(HS.t)); hsHud('🏃', 'Go hide! ' + k);
      if (HS.t <= 0) { HS.phase = 'search'; const inBox = W.props && W.props.some(p => p.kind === 'hide' && Math.hypot(p.x - cat.pos.x, p.z - cat.pos.z) < 0.5); const bush = W.bushes && W.bushes.some(b => Math.hypot(b.x - cat.pos.x, b.z - cat.pos.z) < 1.2 * b.s); HS.searchT = 7 + Math.random() * 3 + (inBox || bush || nap.on ? 7 : 0); HS.goal = null; hsHud('🤫', 'Shh! ' + ANIMALS[HS.seeker.id].name + ' is looking...'); }
    } else if (HS.phase === 'search') {
      HS.searchT -= dt;
      const s = HS.seeker, d = Math.hypot(s.pos.x - cat.pos.x, s.pos.z - cat.pos.z);
      if (d < 1.25 && HS.searchT <= 0) {
        HS.phase = 'gotyou'; HS.t = 2.6; headBubble(s, '🎉', 'Found you!'); try { sfx.pop(); } catch (e) {}
        if (save.voice && canTalk(s.id)) { const t = HS_YAY[s.id]; if (t) say(t, s.id); }
        hsHud('🎉', ANIMALS[s.id].name + ' found you!');
      }
    } else if (HS.phase === 'gotyou') { if (HS.t <= 0) hsBeginSeek(); }
  }
}
function updateHsNpc(n, dt) {
  if (n.hop) return false;
  let anim = 'idle';
  if (HS.role === 'seek') {
    const h = HS.hiders.find(x => x.n === n);
    if (h && !h.found && HS.phase !== 'count') { n.pos.set(h.spot.x, h.spot.y, h.spot.z); finishNpcAnim(n, 'idle'); return true; }
    if (h && h.found) { const d = Math.hypot(n.pos.x - cat.pos.x, n.pos.z - cat.pos.z); if (d > 2.2) anim = socialSteer(n, cat.pos.x, cat.pos.z, dt, 2.2, 1.6).anim; }
  } else if (HS.role === 'hide') {
    const s = HS.seeker;
    if (n === s) {
      if (HS.phase === 'hidecount') { n.yaw = Math.atan2(n.pos.x - cat.pos.x, n.pos.z - cat.pos.z); anim = 'sit'; }
      else if (HS.phase === 'search') {
        if (HS.searchT > 0) {
          if (!HS.goal || Math.hypot(n.pos.x - HS.goal.x, n.pos.z - HS.goal.z) < 0.6 || (HS.goalT = (HS.goalT || 0) - dt) <= 0) {
            HS.goalT = 3; const a = Math.random() * 6.28, r = 2.5 + Math.random() * 4; let gx = cat.pos.x + Math.cos(a) * r, gz = cat.pos.z + Math.sin(a) * r;
            if (npcBlocked(n, gx, gz)) { const p = freePointNear(cat.pos.x, cat.pos.z, 3, n); gx = p.x; gz = p.z; }
            HS.goal = { x: gx, z: gz };
            if (Math.random() < 0.35) headBubble(n, '🔎', '', 1.5);
          }
          anim = socialSteer(n, HS.goal.x, HS.goal.z, dt, 1.8, 0.4).anim;
        } else anim = socialSteer(n, cat.pos.x, cat.pos.z, dt, 2.0, 1.0).anim;
      } else anim = 'cute';
    } else if (s) { const d = Math.hypot(n.pos.x - s.pos.x, n.pos.z - s.pos.z); if (d > 2.5) anim = socialSteer(n, s.pos.x, s.pos.z, dt, 1.6, 2).anim; }
  }
  finishNpcAnim(n, anim);
  return true;
}

// ---------- settings: music toggle + volume; parents: day/night, weather, calm mode ----------
function refreshLifeSettings() {
  const m = $('setMusic'); if (m) { m.classList.toggle('off', save.music === false); m.querySelector('.pbIco').textContent = save.music === false ? '🔇' : '🎵'; m.querySelector('.pbLbl').textContent = 'Music'; m.dataset.narrate = save.music === false ? 'Music off' : 'Music on'; }
  const v = $('setMusicVol'); if (v) { const lv = Math.round((save.musicVol ?? 0.5) * 4); v.querySelector('.pbIco').innerHTML = '<span class="volBars">' + [1, 2, 3, 4].map(i => '<i class="' + (i <= lv ? 'on' : '') + '" style="height:' + (6 + i * 6) + 'px"></i>').join('') + '</span>'; v.dataset.narrate = 'Music volume ' + lv; }
  const d = $('pDay'); if (d) { d.textContent = save.alwaysDay ? '☀️ Always day' : '🌗 Day & night'; d.classList.toggle('on', !save.alwaysDay); }
  const w = $('pWeather'); if (w) { w.textContent = save.weather === false ? '☀️ Weather off' : '🌦️ Weather on'; w.classList.toggle('on', save.weather !== false); }
  const c = $('pCalm'); if (c) { c.textContent = save.calm ? '🫧 Calm mode on' : '🫧 Calm mode off'; c.classList.toggle('on', !!save.calm); }
}
$('setMusic').onclick = () => { save.music = save.music === false; persist(); refreshLifeSettings(); };
$('setMusicVol').onclick = () => { const lv = Math.round((save.musicVol ?? 0.5) * 4); save.musicVol = (lv % 4 + 1) / 4; persist(); refreshLifeSettings(); };
$('pDay').onclick = () => { save.alwaysDay = !save.alwaysDay; persist(); refreshLifeSettings(); updateSkyChip(); };
$('pWeather').onclick = () => { save.weather = save.weather === false; if (save.weather === false) setWeather('sun'); persist(); refreshLifeSettings(); };
$('pCalm').onclick = () => { save.calm = !save.calm; if (save.calm) setWeather('sun'); persist(); refreshLifeSettings(); };
var _refreshSettings0 = refreshSettings; refreshSettings = function () { _refreshSettings0(); refreshLifeSettings(); };
var _openParents0 = openParents; openParents = function () { const r = _openParents0.apply(this, arguments); refreshLifeSettings(); return r; };
refreshLifeSettings();
window.__HS = HS; window.__startHS = startHS; window.__stopHS = stopHS;

// ---------- claw button: a real ground swipe (never a jump). Uses a Meshy attack clip (cat_attack / *skill2* / *strike*) when the model has one, else a procedural paw swipe ----------
const SWIPE = { t: 0, dur: 0.42, arcs: [] };
function findAttackClip(anims) { return anims.find(c => c.name === 'cat_attack') || anims.find(c => /skill2|attack|strike/i.test(c.name)) || null; }
function frontLegBones(a) {
  const b = a.bones || {}, names = Object.keys(b);
  const pick = side => names.filter(n => /front/i.test(n) && /(leg|arm|shoulder|paw)/i.test(n) && new RegExp(side + '$', 'i').test(n.replace(/[._]?\d+$/, ''))).sort();
  return { L: pick('L').map(n => b[n]), R: pick('R').map(n => b[n]) };
}
function swipeArc() {
  // small claw-swipe arc: three curved streaks in front of the cat
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.34 + i * 0.07, 0.018, 6, 18, Math.PI * 0.55), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false }));
    m.rotation.set(Math.PI / 2, 0, -0.4 + i * 0.05); m.position.set((i - 1) * 0.05, 0, 0); g.add(m);
  }
  g.position.set(cat.pos.x + Math.sin(cat.yaw) * 0.75, cat.pos.y + 0.3, cat.pos.z + Math.cos(cat.yaw) * 0.8);
  g.rotation.y = cat.yaw; scene.add(g); SWIPE.arcs.push({ g, t: 0 });
}
function swipeSound() {
  // claw = ONLY the real claw swipe sound (no meow, no tone, no vocal)
  try { catSfxPlay('claw', { vol: (typeof isCalm === 'function' && isCalm()) ? 0.6 : 0.95 }); } catch (e) {}
}
function inFront(x, z, reach, cone = 0.2) {
  const dx = x - cat.pos.x, dz = z - cat.pos.z, d = Math.hypot(dx, dz);
  if (d > reach) return false; if (d < 0.35) return true;
  return (dx * Math.sin(cat.yaw) + dz * Math.cos(cat.yaw)) / d > cone;
}
function clawHit() {
  let hits = 0;
  // balls, knockable items and bushes in front
  try {
    for (const p of W.props || []) if ((p.kind === 'knock' || p.kind === 'roll') && inFront(p.x, p.z, 1.45) && Math.abs(cat.pos.y + 0.3 - p.y) < 0.9) {
      const dx = p.x - cat.pos.x, dz = p.z - cat.pos.z, d = Math.hypot(dx, dz) || 1;
      p.vx = (dx / d * 0.6 + Math.sin(cat.yaw) * 0.8) * (p.kind === 'roll' ? 5 : 3); p.vz = (dz / d * 0.6 + Math.cos(cat.yaw) * 0.8) * (p.kind === 'roll' ? 5 : 3);
      p.vy = p.kind === 'roll' ? 0.6 : 1.6; p.moving = true; p.mt = 0; hits++;
      spawnHeart(p.x, p.y + 0.3, p.z, '✨');
    }
    for (const b of W.bushes || []) if (inFront(b.x, b.z, 1.4 + 0.4 * b.s)) { b.wob = 1; hits++; }
  } catch (e) {}
  // toy mouse
  try { if (mouse.obj && mouse.respawn <= 0 && inFront(mouse.x, mouse.z, 1.5)) { mouse.vx = Math.sin(cat.yaw) * 4; mouse.vz = Math.cos(cat.yaw) * 4; spawnHeart(mouse.x, 0.4, mouse.z, '✨'); hits++; } } catch (e) {}
  // cups on a nearby table
  try { for (const c of cups) if (c.state === 'up' && dist2(cat.pos.x, cat.pos.z, c.x, c.z) < 1.5) { knockCup(c); hits++; } } catch (e) {}
  // tag: a swipe passes "it" (cartoon, just sparkles and a hop)
  try {
    if (TAG.on && TAG.grace <= 0) for (const n of npcs) if (inFront(n.pos.x, n.pos.z, 1.6) && Math.abs(n.pos.y - cat.pos.y) < 0.8) {
      if (TAG.it === cat) { passIt(cat, n); n.hop = n.hop || { t: 0 }; hits++; break; }
      if (TAG.it === n) { passIt(n, cat); hits++; break; }
    }
  } catch (e) {}
  // sisters nearby: playful boop, no hurting
  try { const nb = npcs.find(n => inFront(n.pos.x, n.pos.z, 1.4)); if (nb && !TAG.on) { boopNpc(nb, true); hits++; } } catch (e) {}
  return hits;
}
clawSwipe = function () {
  if (!playing || nap.on) return;
  if (cat.caught || cat.ride || (typeof CATCH !== 'undefined' && (CATCH.held || CATCH.inCage))) return;
  if (SWIPE.t > 0.12) return;   // ignore mashing mid-swipe
  wakeUp();
  SWIPE.dur = 0.42; SWIPE.t = SWIPE.dur; SWIPE.hitDone = false; try { rwEvent('claw'); } catch (e) {}
  const atk = cat.actions && cat.actions.attack;
  SWIPE.clip = !!atk;
  if (atk) { try { atk.reset(); atk.setLoop(THREE.LoopOnce); atk.clampWhenFinished = true; atk.play(); if (cat.current && cat.current !== atk) atk.crossFadeFrom(cat.current, 0.08, false); cat.current = atk; SWIPE.dur = Math.min(0.65, Math.max(0.42, atk.getClip().duration)); SWIPE.t = SWIPE.dur; } catch (e) { SWIPE.clip = false; } }
  swipeSound(); swipeArc();
  save.energy = Math.max(0, save.energy - 1);
};
function updateSwipe(dt) {
  for (let i = SWIPE.arcs.length - 1; i >= 0; i--) { const a = SWIPE.arcs[i]; a.t += dt; const k = a.t / 0.32; a.g.rotation.y = cat.yaw + 0.9 - k * 1.8; a.g.traverse(o => { if (o.material) o.material.opacity = Math.max(0, 0.9 * (1 - k)); }); a.g.scale.setScalar(1 + k * 0.35); if (k >= 1) { scene.remove(a.g); a.g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); SWIPE.arcs.splice(i, 1); } }
  window.__SWIPE = SWIPE;
  if (cat.caught || cat.ride || (typeof CATCH !== 'undefined' && (CATCH.held || CATCH.inCage))) {
    SWIPE.t = 0; SWIPE.clip = false;
    if (cat.model) { cat.model.position.z = 0; cat.model.rotation.x = 0; }
    return;
  }
  if (SWIPE.t <= 0) { SWIPE.t = 0; SWIPE.clip = false; return; }
  SWIPE.t = Math.max(0, SWIPE.t - dt);
  const k = 1 - SWIPE.t / Math.max(0.1, SWIPE.dur);   // 0..1 through the swipe
  if (!SWIPE.hitDone && k >= 0.35) { SWIPE.hitDone = true; clawHit(); }
  if (SWIPE.clip) {
    if (SWIPE.t <= 0) { SWIPE.clip = false; if (cat.actions && cat.current === cat.actions.attack) cat.current = null; }
    return;
  }
  // procedural: front legs swing forward and across (body lean & bounded lunge are applied cleanly in updateCat, never accumulated)
  const legs = SWIPE.legs && SWIPE.legs.m === cat.model ? SWIPE.legs : (SWIPE.legs = Object.assign(frontLegBones(cat), { m: cat.model }));
  const swing = Math.sin(Math.min(1, k) * Math.PI);           // out and back
  const across = Math.sin(Math.min(1, k) * Math.PI * 1.0);
  const setLeg = (arr, dir) => { if (!arr.length) return; const top = arr[0]; top.rotation.x += -2.0 * swing; top.rotation.z += dir * 0.55 * across * swing; if (arr[1]) arr[1].rotation.x += 0.5 * swing; };
  setLeg(legs.R, 1); if (k > 0.5) setLeg(legs.L, -1);
}

// ---------- easier obstacle course: checkpoints, glowing paw guide, Help button, jump forgiveness ----------
const COURSE_CP = [
  { x: 3, z: -24.0, y: 0 }, { x: 3, z: -26.0, y: 0.3 }, { x: 3.6, z: -27.0, y: 0.48 }, { x: 3, z: -28.0, y: 0.66 }, { x: 2.4, z: -29.0, y: 0.5 },
  { x: 3, z: -31.2, y: 0.5 }, { x: 3, z: -34.0, y: 0.5 }, { x: 3, z: -37.0, y: 0 }, { x: 5.5, z: -38.2, y: 0 }, { x: 7, z: -38.5, y: 0 },
  { x: 8.6, z: -40.4, y: 1.5 }, { x: 6.2, z: -42.4, y: 1.45 }, { x: 6.2, z: -45.5, y: 0 },
];
const CA = { cp: 0, fails: 0, airPeak: 0, wasGrounded: true, coyote: 0, buf: 0, paw: null, help: null, lastT: 0 };
function onCourse() { return !!(W && W.course && W.course.on); }
function coursePaw() {
  if (CA.paw) return CA.paw;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.shadowColor = '#ffe14d'; g.shadowBlur = 18; g.fillStyle = '#fff36a';
  g.beginPath(); g.ellipse(64, 82, 30, 24, 0, 0, 7); g.fill();
  for (const [x, y, r] of [[30, 48, 11], [52, 32, 12], [78, 32, 12], [100, 48, 11]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 5; m.visible = false; scene.add(m); CA.paw = m; return m;
}
function courseRespawn() {
  const c = COURSE_CP[CA.cp];
  cat.pos.set(c.x, c.y, c.z); cat.vy = 0; cat.grounded = true; cat.assist = null; cat.landOn = null; moveTarget.on = false;
  CA.fails++;
  spawnHeart(c.x, c.y + 0.8, c.z, '🐾');   // gentle: no fail sound, no scolding
  if (CA.fails >= 3) courseHelpBtn(true);
}
function courseHelpBtn(show) {
  let b = CA.help;
  if (!b) {
    b = CA.help = document.createElement('button'); b.id = 'courseHelp'; b.className = 'hidden';
    b.innerHTML = '<span class="chIco">🐾</span><span>Help</span>'; b.setAttribute('aria-label', 'Help me over');
    document.getElementById('hud').appendChild(b);
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); courseHelp(); });
  }
  b.classList.toggle('hidden', !show);
}
function courseHelp() {
  const n = COURSE_CP[Math.min(CA.cp + 1, COURSE_CP.length - 1)];
  cat.pos.set(n.x, n.y + 0.05, n.z); cat.vy = 0; cat.grounded = true; CA.cp = Math.min(CA.cp + 1, COURSE_CP.length - 1);
  CA.fails = 0; courseHelpBtn(false); sfx.pop && sfx.pop(); spawnHeart(n.x, n.y + 0.9, n.z, '✨');
}
function updateCourseAssist(dt) {
  const paw = coursePaw();
  if (!onCourse()) {
    paw.visible = false; if (CA.help && !CA.help.classList.contains('hidden')) courseHelpBtn(false);
    if (!W.course || !W.course.on) { CA.cp = 0; CA.fails = 0; }
    jumpForgive(dt); return;
  }
  // checkpoint = furthest piece reached while standing on it
  for (let i = CA.cp + 1; i < COURSE_CP.length; i++) {
    const c = COURSE_CP[i];
    if (cat.grounded && Math.hypot(cat.pos.x - c.x, cat.pos.z - c.z) < 1.1 && Math.abs(cat.pos.y - c.y) < 0.35) { CA.cp = i; if (i >= COURSE_CP.length - 1) CA.fails = 0; }
  }
  // fell off a piece: back on the ground well below the last piece
  const cp = COURSE_CP[CA.cp];
  if (cat.grounded && CA.cp > 0 && CA.cp < COURSE_CP.length - 1 && cp.y > 0.2 && cat.pos.y < 0.08 && Math.hypot(cat.pos.x - cp.x, cat.pos.z - cp.z) > 0.9 && cat.pos.z < -24.5 && cat.pos.z > -46.5) courseRespawn();
  // glowing paw on the next step
  const n = COURSE_CP[Math.min(CA.cp + 1, COURSE_CP.length - 1)];
  paw.visible = CA.cp < COURSE_CP.length - 1;
  paw.position.set(n.x, n.y + 0.03, n.z);
  paw.material.opacity = 0.65 + 0.3 * Math.sin(performance.now() / 250);
  jumpForgive(dt);
}
// coyote time + jump buffering + auto-climb into a low ledge
function jumpForgive(dt) {
  if (cat.grounded) CA.coyote = 0.14; else CA.coyote = Math.max(0, CA.coyote - dt);
  if (CA.buf > 0) {
    CA.buf -= dt;
    if ((cat.grounded || CA.coyote > 0) && !(cat.crouchT > 0) && !cat.ride) { CA.buf = 0; cat.crouchT = 0; launchJump(); }
  }
  // (no auto-climb: the cat only gets onto things when the jump button is pressed)
}

// sisters/friends never loiter in a doorway: anyone standing in a door opening steps aside to the nearer side
function doorwayClear(dt) {
  if (!W || !W.buildings) return;
  const doors = W.buildings.map(b => b.door); if (interact.door) doors.push({ x: interact.door.x, z: interact.door.z });
  for (const n of npcs) {
    if (!n.pos || n.hop || (n.task && (n.task.pose === 'sleep' || n.task.kind === 'door' || n.task.kind === 'outside'))) continue;
    for (const d of doors) {
      const dz = n.pos.z - d.z, dx = n.pos.x - d.x;
      if (Math.abs(dz) > 1.5 || Math.abs(dx) > 1.75) continue;
      const side = dx >= 0 ? 1 : -1, tx = d.x + side * 2.2;
      const step = Math.sign(tx - n.pos.x) * Math.min(Math.abs(tx - n.pos.x), 1.6 * dt);
      const nx = n.pos.x + step;
      if (Math.abs(step) > 0.001 && !solidAt(nx, n.pos.z, n.pos.y, 0.24, n)) {
        n.pos.x = nx;
        const targetYaw = Math.atan2(step, 0);
        let da = targetYaw - n.yaw; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
        n.yaw += da * Math.min(1, dt * 10);
        playAnimOn(n, 'walk', 0.15);
        if (n.root) { n.root.position.copy(n.pos); n.root.rotation.y = n.yaw; }
      }
      break;
    }
  }
}

// find open floor next to a wedged cat and glide there (sideways first, then back)
function freeGlide(move) {
  const base = Math.atan2(move.x, move.z);
  let best = null, bs = 1e9;
  for (const da of [Math.PI / 2, -Math.PI / 2, Math.PI * 0.7, -Math.PI * 0.7, Math.PI]) for (const d of [0.35, 0.55, 0.85]) {
    const an = base + da, x = cat.pos.x + Math.sin(an) * d, z = cat.pos.z + Math.cos(an) * d;
    if (blocked(x, z, cat.pos.y) || blocked((x + cat.pos.x) / 2, (z + cat.pos.z) / 2, cat.pos.y)) continue;
    const ahead = !blocked(x + move.x * 0.4, z + move.z * 0.4, cat.pos.y) ? 0 : 1;   // prefer a spot from which the stick direction is open
    const sc = ahead * 2 + d + Math.abs(da) * 0.2;
    if (sc < bs) { bs = sc; best = { x, z }; }
  }
  if (best) { cat.glide = { x: best.x, z: best.z, t: 0.45 }; window.__glides = (window.__glides || 0) + 1; }
}

// ---------- music: only one track ever plays. Old track fades out (~0.5 s) and is paused, then the new one fades in (~0.5 s).
// Volume goes through Web Audio gain (iPhone ignores audio.volume), music ducks to 50% while a voice speaks.
var MUS = { cur: null, lvl: {}, gain: {}, duck: 1, offT: {} };
function musGain(id, a) {
  if (MUS.gain[id] !== undefined) return MUS.gain[id];
  MUS.gain[id] = null;
  try { const c = ac(); if (c) { const src = c.createMediaElementSource(a), g = c.createGain(); g.gain.value = 0; src.connect(g); g.connect(c.destination); MUS.gain[id] = g; a.volume = 1; } } catch (e) { MUS.gain[id] = null; }
  return MUS.gain[id];
}
function musSet(id, a, v) { const g = musGain(id, a); if (g) g.gain.value = v; else a.volume = Math.max(0, Math.min(1, v)); }
function musPause(id) { musStopAll(); }
MUS.one = null; MUS.oneId = null; MUS.oneGain = undefined; MUS.oneLvl = 0;
function musOneGain() {
  if (MUS.oneGain !== undefined) return MUS.oneGain;
  MUS.oneGain = null;
  try { const c = ac(); if (c && MUS.one) { const src = c.createMediaElementSource(MUS.one), g = c.createGain(); g.gain.value = 0; src.connect(g); g.connect(c.destination); MUS.oneGain = g; } } catch (e) { MUS.oneGain = null; }
  return MUS.oneGain;
}
function musOneSet(v) { const a = MUS.one; if (!a) return; const g = musOneGain(); v = Math.max(0, Math.min(1, v)); if (g) { g.gain.value = v; a.volume = 1; } else a.volume = v; }
function musStopAll() {
  for (const id of ['home', 'outdoor', 'play']) { const o = MUSIC.el[id]; if (o && o !== MUS.one && !o.paused) o.pause(); }
  if (MUS.one && !MUS.one.paused) MUS.one.pause();
  MUS.oneLvl = 0; musOneSet(0);
}

updateMusic = function (dt) {
  dt = Math.min(dt || 0.016, 0.1);
  const want = save.music === false || onBreak || document.hidden ? null : musicFor();
  // never let any stray older music element keep playing
  for (const id of ['home', 'outdoor', 'play']) { const o = MUSIC.el[id]; if (o && o !== MUS.one && !o.paused) o.pause(); }
  if (!MUS.one) { MUS.one = new Audio(); MUS.one.loop = true; MUS.one.preload = 'auto'; MUS.one.setAttribute('playsinline', ''); MUSIC.el.home = MUSIC.el.home || MUS.one; }
  const a = MUS.one;
  MUS.duck += ((VQ.busy() ? 0.35 : 1) - MUS.duck) * Math.min(1, dt * 8);
  if (!want) { if (!a.paused) a.pause(); MUS.oneId = null; MUS.oneLvl = 0; musOneSet(0); MUS.cur = null; return; }
  if (MUS.oneId !== want) {
    // stop the old track completely BEFORE the new one starts: only one track can ever be heard
    if (!a.paused) a.pause();
    musOneSet(0); MUS.oneLvl = 0;
    a.src = 'assets/music/' + want + '.mp3';
    MUS.oneId = want;
    try { a.currentTime = 0; } catch (e) {}
  }
  MUS.cur = want;
  // gentle background level so voices and sound effects stay clear
  const target = musicVol() * (MUSIC.base[want] || 1) * 0.7;
  MUS.oneLvl += (target - MUS.oneLvl) * Math.min(1, dt * 3);
  musOneSet(MUS.oneLvl * MUS.duck);
  if (a.paused) a.play().catch(() => {});
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { for (const id of ['home', 'outdoor', 'play']) musPause(id); VQ.stopAll(); }
});
window.__VQ = VQ; window.__MUS = MUS;

// ---------- HUD layout: keep the minimap in a free spot (never under the party row, follow button, quest card...) ----------
const HUD_IDS = ['actHud', 'actTap', 'decoBar', 'statusPanel', 'sisSwitch', 'questPanel', 'topbtns', 'coinPill', 'skyChip', 'stars', 'goals', 'followBtn', 'followHud', 'joy', 'actions', 'dodgeBtn', 'tagHud', 'tagDone', 'hsHud', 'courseHud', 'courseHelp'];
function hudRects() {
  const out = [];
  for (const id of HUD_IDS) {
    const el = document.getElementById(id); if (!el) continue;
    const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || el.classList.contains('hidden')) continue;
    const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    out.push({ id, l: r.left, t: r.top, r: r.right, b: r.bottom });
  }
  return out;
}
let hudKey = '';
function layoutHud(force) {
  const mm = document.getElementById('minimap'), hud = document.getElementById('hud'); if (!mm || !hud) return;
  const rects = hudRects();
  const key = rects.map(r => r.id + (r.l | 0) + ',' + (r.t | 0) + ',' + (r.r | 0) + ',' + (r.b | 0)).join('|') + innerWidth + 'x' + innerHeight;
  if (key === hudKey && !force) return; hudKey = key;
  const hb = hud.getBoundingClientRect(), pad = 6;
  // stack floating cards under whatever already sits above them (party row, quest card, follow chip): never on top of each other
  const vis = e => e && !e.classList.contains('hidden') && getComputedStyle(e).display !== 'none';
  const fixed = [];
  for (const id of ['statusPanel', 'coinPill', 'skyChip', 'stars']) { const e = document.getElementById(id); if (vis(e)) fixed.push(e.getBoundingClientRect()); }
  for (const e of document.querySelectorAll('#topbtns > *')) if (vis(e)) fixed.push(e.getBoundingClientRect());
  for (const id of ['sisSwitch', 'questPanel', 'followHud']) {
    const e = document.getElementById(id); if (!vis(e)) continue;
    e.style.removeProperty('top'); let r = e.getBoundingClientRect(), top = r.top;
    for (let k = 0; k < 6; k++) { const hit = fixed.filter(f => r.left < f.right + 4 && r.right > f.left - 4 && top < f.bottom + 6 && top + r.height > f.top - 6); if (!hit.length) break; top = Math.max(...hit.map(f => f.bottom)) + 8; }
    if (Math.abs(top - r.top) > 0.5) e.style.setProperty('top', Math.round(top - hb.top) + 'px', 'important');
    fixed.push(e.getBoundingClientRect());
  }
  rects.length = 0; rects.push(...hudRects());
  const hit = (x, y, s) => x < hb.left + 4 || y < hb.top + 4 || x + s > hb.right - 4 || y + s > hb.bottom - 4 || rects.some(r => x < r.r + pad && x + s > r.l - pad && y < r.b + pad && y + s > r.t - pad);
  const left = rects.filter(r => ['statusPanel', 'sisSwitch'].includes(r.id)), quest = rects.find(r => r.id === 'questPanel');
  const lowL = left.length ? Math.max(...left.map(r => r.b)) : hb.top + 60;
  const cands = [];
  for (const s of [84, 74, 64, 56]) {
    cands.push([hb.left + 10, lowL + 8, s]);                          // under the cat card / party row
    if (quest) cands.push([quest.r - s, quest.b + 8, s]);            // under the quest card
    if (quest) cands.push([quest.l - s - 10, quest.t, s]);           // left of the quest card
    for (let y = lowL + 8; y < hb.bottom - s; y += 12) cands.push([hb.left + 10, y, s]);
    for (let x = hb.left + 10; x < hb.right - s; x += 16) cands.push([x, lowL + 8, s]);
  }
  let pick = cands.find(c => !hit(c[0], c[1], c[2]));
  if (!pick) pick = [hb.left + 10, lowL + 8, 52];
  mm.classList.add('placed');
  mm.style.setProperty('--mmLeft', Math.round(pick[0] - hb.left) + 'px');
  mm.style.setProperty('--mmTop', Math.round(pick[1] - hb.top) + 'px');
  mm.style.setProperty('--mmSize', pick[2] + 'px');
}
window.__layoutHud = layoutHud;
addEventListener('resize', () => setTimeout(() => layoutHud(true), 60));
setInterval(() => { if (!document.hidden) layoutHud(false); }, 400);

// ---------- anti-stuck: seal narrow dead-end pockets (gaps the cat fits into but can't turn in) ----------
// Scans a room on a grid with the cat's real collision test, finds small pockets narrower than ~0.3 m of free
// space (gap < cat width + 0.3 m) and fills them with a low invisible platform. Cats on furniture tops are not affected.
var SEAL = { done: new Set(), jobs: [], seals: [] };
function sealScanJob(key, x0, x1, z0, z1, step) {
  if (SEAL.done.has(key)) return; SEAL.done.add(key);
  const nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step);
  SEAL.jobs.push({ key, x0, z0, step, nx, nz, row: 0, free: new Uint8Array(nx * nz) });
}
function sealStep(budgetMs) {
  const job = SEAL.jobs[0]; if (!job) return;
  const t0 = performance.now(), g = cat.grounded; cat.grounded = true;
  while (job.row < job.nz && performance.now() - t0 < budgetMs) {
    const z = job.z0 + (job.row + 0.5) * job.step;
    for (let i = 0; i < job.nx; i++) job.free[job.row * job.nx + i] = blocked(job.x0 + (i + 0.5) * job.step, z, 0) ? 0 : 1;
    job.row++;
  }
  cat.grounded = g;
  if (job.row < job.nz) return;
  SEAL.jobs.shift();
  const { nx, nz, free, step } = job, narrow = new Uint8Array(nx * nz), lim = Math.round(0.3 / step);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i; if (!free[k]) continue;
    let a = i, b = i; while (a > 0 && free[k - (i - a) - 1]) a--; while (b < nx - 1 && free[j * nx + b + 1]) b++;
    let c = j, d = j; while (c > 0 && free[(c - 1) * nx + i]) c--; while (d < nz - 1 && free[(d + 1) * nx + i]) d++;
    const wx = b - a + 1, wz = d - c + 1;
    const edge = a === 0 || b === nx - 1 || c === 0 || d === nz - 1;
    if (!edge && Math.min(wx, wz) < lim) narrow[k] = 1;
  }
  const seen = new Uint8Array(nx * nz);
  for (let k0 = 0; k0 < nx * nz; k0++) {
    if (!narrow[k0] || seen[k0]) continue;
    const st = [k0], comp = []; seen[k0] = 1;
    while (st.length) { const k = st.pop(); comp.push(k); const i = k % nx, j = (k / nx) | 0;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue; const kk = jj * nx + ii; if (narrow[kk] && !seen[kk]) { seen[kk] = 1; st.push(kk); } } }
    let i0 = 1e9, i1 = -1, j0 = 1e9, j1 = -1;
    for (const k of comp) { const i = k % nx, j = (k / nx) | 0; i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
    const ex = (i1 - i0 + 1) * step, ez = (j1 - j0 + 1) * step;
    if (comp.length * step * step > 0.8 || Math.max(ex, ez) > 2.2) continue;   // long corridors stay open
    const r = cat.radius, cx0 = job.x0 + i0 * step, cx1 = job.x0 + (i1 + 1) * step, cz0 = job.z0 + j0 * step, cz1 = job.z0 + (j1 + 1) * step;
    const sx = Math.min(r * 0.8, (cx1 - cx0) / 2), sz = Math.min(r * 0.8, (cz1 - cz0) / 2);
    const s = { x0: cx0 + sx, x1: cx1 - sx, z0: cz0 + sz, z1: cz1 - sz, h: 0.45, top: true, seal: true, room: job.key };
    colliders.push(s); SEAL.seals.push({ room: job.key, x0: cx0, x1: cx1, z0: cz0, z1: cz1 });
  }
}
function sealRooms() {
  sealScanJob('home', -HX, HX, ZB, ZF, 0.08);
  for (const b of (W.buildings || [])) {
    const x0 = b.x0 ?? (b.x - b.w / 2), x1 = b.x1 ?? (b.x + b.w / 2), z0 = b.z0 ?? (b.z - b.d / 2), z1 = b.z1 ?? (b.z + b.d / 2);
    if (isFinite(x0) && isFinite(z0) && Math.abs(cat.pos.x - (x0 + x1) / 2) < 30 && Math.abs(cat.pos.z - (z0 + z1) / 2) < 30) sealScanJob('b' + Math.round(x0) + ',' + Math.round(z0), x0, x1, z0, z1, 0.1);
  }
  if (W.isAway && W.isAway()) { const tx = Math.floor(cat.pos.x / 20), tz = Math.floor(cat.pos.z / 20);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) sealScanJob('o' + (tx + a) + ',' + (tz + b), (tx + a) * 20, (tx + a + 1) * 20, (tz + b) * 20, (tz + b + 1) * 20, 0.2); }
}
setInterval(() => { try { if (started) sealRooms(); } catch (e) {} }, 700);
setInterval(() => { try { if (started && !document.hidden) sealStep(4); } catch (e) {} }, 50);   // ~10% of a frame budget until the room is scanned
window.__SEAL = SEAL;

setInterval(() => { if (window.__game && !window.__game.blocked) { window.__game.colliders = colliders; window.__game.blocked = blocked; } }, 400);

// new ElevenLabs lines (activities pack)
const ACT_VOICE = {"ui": {"Fishing": "fishing.mp3", "Catch!": "catch.mp3", "Treasure hunt": "treasure-hunt.mp3", "Dig": "dig.mp3", "Race": "race.mp3", "Shop": "shop.mp3", "Decorate": "decorate.mp3", "Daily quests": "daily-quests.mp3", "Tap fast!": "tap-fast.mp3", "Catcher Hideout": "catcher-hideout.mp3", "Kitten": "kitten.mp3", "Puppy": "puppy.mp3", "Open": "open.mp3", "Put here": "put-here.mp3", "Rescued!": "rescued.mp3", "New friend!": "new-friend.mp3", "Catchers": "catchers.mp3", "Buy": "buy.mp3", "You win!": "you-win.mp3", "Great run!": "great-run.mp3", "Cat bed": "cat-bed.mp3", "Scratching post": "scratching-post.mp3", "Rug": "rug.mp3", "Lamp": "lamp.mp3", "Plant": "plant.mp3", "Ball": "ball.mp3", "Fish tank": "fish-tank.mp3", "Cat tree": "cat-tree.mp3", "Cushion": "cushion.mp3", "Toy mouse": "toy-mouse.mp3", "Ginger": "ginger.mp3", "Shadow": "shadow.mp3", "Snowy": "snowy.mp3", "Put away": "put-away.mp3", "Turn": "turn.mp3", "Butterfly": "butterfly.mp3", "Mouse": "mouse.mp3", "Treat": "treat.mp3", "Rescue": "rescue.mp3", "Done": "done.mp3"}, "luna": {"Uh oh! A catcher! Run!": "uh-oh-a-catcher-run.mp3", "Hold on! We're coming to save you!": "hold-on-we-re-coming-to-save-you.mp3", "Ready? Race me!": "ready-race-me.mp3"}, "lexie": {"Quick... hide in a box.": "quick-hide-in-a-box.mp3", "I'll open the cage... you're free.": "i-ll-open-the-cage-you-re-free.mp3", "Okay... let's race.": "okay-let-s-race.mp3"}, "lavender": {"Swat him! Go, go, go!": "swat-him-go-go-go.mp3", "Got him! Run, run, run!": "got-him-run-run-run.mp3", "Ready, set, race me!": "ready-set-race-me.mp3"}};
Object.assign(UI_VOICE, ACT_VOICE.ui); for (const id of ['luna', 'lexie', 'lavender']) if (ANIMALS[id] && ACT_VOICE[id]) Object.assign(ANIMALS[id].voice.clips, ACT_VOICE[id]);

// ===================== ACTIVITIES PACK (fishing, critters, treasure, races, shop + decorate, daily quests, townsfolk, catchers) =====================
// Models: every person / prop has a GLB slot. glb:null = simple placeholder shapes. When a real Meshy GLB arrives, set the path
// (compressed with _tools/compress_glb.sh) and the humanoid clips are found by name (idle, walk, run, sneak, grab, carry, stumble).
const HUMAN_CLIPS = { idle: /^idle|idle_\d+$/i, walk: /^walking$|casual_walk|walk/i, run: /^running$|run_0?\d|run/i, sneak: /cautious|crouch_walk|sneak/i, grab: /collect|grab|pick/i, carry: /carry/i, stumble: /stumble|dizzy|hit/i, wave: /wave/i, throw: /throw|toss/i };
const ACT_MODELS = {
  catcher: { glb: 'models/catcher.glb', height: 1.78, clips: HUMAN_CLIPS, color: '#c9b38a' },
  catcher_guard: { glb: 'models/catcher_female.glb', height: 1.72, clips: HUMAN_CLIPS, color: '#c9b38a' },   // female pet catcher stationed at the Animal Control Center office & cages
  catcher_patrol2: { glb: 'models/catcher2.glb', height: 1.80, clips: HUMAN_CLIPS, color: '#c9b38a' },      // 2nd male pet catcher patrolling town & driving the van
  police_female: { glb: 'models/police_female.glb', height: 1.72, clips: HUMAN_CLIPS, color: '#1f3557' },   // friendly Town Police Officer (plaza / park patrol)
  police_male: { glb: 'models/police_male.glb', height: 1.80, clips: HUMAN_CLIPS, color: '#1f3557' },       // friendly Town Police Officer (Main Street / shops patrol)
  park_visitor_1: { glb: 'models/park_visitor_1.glb', height: 1.68, clips: HUMAN_CLIPS, color: '#c98fb0' }, // realistic Meshy park visitor #1 (replaces the old blue park kid)
  park_visitor_2: { glb: 'models/park_visitor_2.glb', height: 1.62, clips: HUMAN_CLIPS, color: '#f3a6c8' }, // stylized Meshy park visitor #2 (pink hoodie; replaces the old pink park kid)
  baker: { glb: null, height: 1.7, clips: HUMAN_CLIPS, color: '#fffaf0', hat: '#ffffff' },
  kid: { glb: null, height: 1.15, clips: HUMAN_CLIPS, color: '#7ec8e3', hat: null },
  carrier: { glb: 'models/carrier.glb', size: [0.95, 0.62, 0.62], color: '#8fb6d8' },
  van: { glb: 'models/van.glb', size: [2.1, 2.1, 4.6], color: '#f4f6f8' },
  hideout: { glb: 'models/hideout.glb', size: [14, 5.5, 9], color: '#c9d3dc' },
  cage: { glb: null, size: [1.1, 1.0, 1.0], color: '#9aa4ad' },
  rod: { glb: null, color: '#a0703c' }, fish: { glb: null, color: '#ff9f43' }, chest: { glb: null, color: '#b07a3c' },
};
const glbCache = {};
function actGlb(path) { if (!glbCache[path]) glbCache[path] = load(path); return glbCache[path]; }
function primMat(c, o = {}) { return new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, ...o }); }
function placeholderPerson(slot) {
  const S = ACT_MODELS[slot], h = S.height || 1.7, g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(h * 0.16, h * 0.42, 4, 10), primMat(S.color)); body.position.y = h * 0.42; body.castShadow = true; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(h * 0.11, 16, 12), primMat('#f2c9a0')); head.position.y = h * 0.84; head.castShadow = true; g.add(head);
  if (S.hat) { const hat = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.1, h * 0.12, h * 0.12, 14), primMat(S.hat)); hat.position.y = h * 0.97; g.add(hat); }
  for (const s of [-1, 1]) { const leg = new THREE.Mesh(new THREE.CapsuleGeometry(h * 0.05, h * 0.22, 3, 8), primMat('#4a5a7a')); leg.position.set(s * h * 0.07, h * 0.14, 0); leg.name = 'leg' + s; g.add(leg); }
  g.userData.prim = true; return g;
}
// world-space box of a rigged model using the real skinned vertex positions (falls back to Box3 for plain meshes)
function skinnedBox(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3(), v = new THREE.Vector3(); let any = false;
  root.traverse(n => {
    if (!n.isSkinnedMesh || !n.skeleton) return;
    any = true; n.skeleton.update();
    const pos = n.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); n.applyBoneTransform(i, v); v.applyMatrix4(n.matrixWorld); box.expandByPoint(v); }
  });
  return any && !box.isEmpty() ? box : new THREE.Box3().setFromObject(root);
}
// a person: placeholder at once, real GLB swapped in when it loads
function makePerson(slot, tintIdx = 0) {
  const S = ACT_MODELS[slot], root = new THREE.Group(), P = { slot, root, model: placeholderPerson(slot), mixer: null, actions: {}, cur: null, h: S.height || 1.7 };
  root.add(P.model); scene.add(root);
  if (S.glb) actGlb(S.glb).then(g => {
    if (!root.parent && !P.keep) return;
    const m = SkeletonUtils.clone(g.scene);
    // Measure the REAL skinned height: Mixamo rigs keep the mesh at 0.01 scale while the bones are in cm,
    // so Box3.setFromObject() read a ~100x too small box and made every officer/catcher ~170 m tall (invisible giant!).
    P.mixer = new THREE.AnimationMixer(m);
    for (const [k, re] of Object.entries(S.clips || {})) { const c = g.animations.find(a => re.test(a.name)); if (c) P.actions[k] = P.mixer.clipAction(c); }
    // exact names win over loose matches (Meshy/Mixamo officer)
    const exact = { idle: 'Idle_11', walk: 'Walking', run: 'Running', sneak: 'Cautious_Crouch_Walk_Forward', grab: 'Collect_Object', carry: 'Carry_Heavy_Object_Walk', stumble: 'Stumble_Walk' };
    for (const [k, n] of Object.entries(exact)) { const c = g.animations.find(a => a.name === n); if (c) P.actions[k] = P.mixer.clipAction(c); }
    if (!P.actions.idle && g.animations[0]) P.actions.idle = P.mixer.clipAction(g.animations[0]);
    if (P.actions.idle) { P.actions.idle.play(); P.mixer.update(0); }
    const bb = skinnedBox(m), s = P.h / Math.max(0.01, bb.max.y - bb.min.y);
    m.scale.setScalar(s); m.position.y = -bb.min.y * s;
    const tint = S.tints ? S.tints[tintIdx % S.tints.length] : null;
    m.traverse(n => { if (n.isMesh) { n.castShadow = true; n.frustumCulled = false; n.material = n.material.clone(); if (tint) n.material.color.set(tint); } });
    root.remove(P.model); P.model = m; root.add(m); const want = P.want || 'idle'; P.cur = null; personAnim(P, want);
  }).catch(e => console.warn('model', slot, e));
  return P;
}
function personAnim(P, name, fade = 0.25) {
  P.want = name;
  const a = P.actions[name] || P.actions[name === 'sneak' ? 'walk' : name === 'carry' ? 'walk' : 'idle'] || P.actions.idle;
  if (!a || a === P.cur) return;
  a.reset().fadeIn(fade).play(); if (P.cur) P.cur.fadeOut(fade); P.cur = a;
}
function personUpdate(P, dt, moving) {
  if (P.mixer) { P.mixer.update(dt); return; }
  // placeholder: legs swing while moving, gentle bob
  const t = performance.now() / 1000, sp = moving ? 9 : 0;
  P.model.children.forEach(c => { if (c.name === 'leg-1') c.rotation.x = Math.sin(t * sp) * 0.5; if (c.name === 'leg1') c.rotation.x = -Math.sin(t * sp) * 0.5; });
  P.model.position.y = moving ? Math.abs(Math.sin(t * sp)) * 0.04 : 0;
  P.model.rotation.z = P.want === 'stumble' ? Math.sin(t * 14) * 0.25 : 0;
}
function removePerson(P) { if (P && P.root.parent) P.root.parent.remove(P.root); }
// people only mumble: a soft wordless hum
function mumble(vol = 0.06) { try { const base = 160 + Math.random() * 60; for (let i = 0; i < 3; i++) tone(base * (1 + (Math.random() - 0.5) * 0.25), 0.16, 'triangle', vol, (Math.random() - 0.5) * 60, i * 0.17); } catch (e) {} }
function bark() { tone(260, 0.08, 'square', 0.07, -120); tone(230, 0.1, 'square', 0.06, -90, 0.13); }
function labelSprite(text, w = 256, h = 96, bg = '#fff8f0', fg = '#4a2c55') {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.fillStyle = bg; g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 26); g.fill(); g.stroke();
  g.font = 'bold ' + Math.round(h * 0.5) + 'px system-ui, Apple Color Emoji, Segoe UI Emoji'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = fg; g.fillText(text, w / 2, h / 2 + 2);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true })); sp.renderOrder = 20; sp.scale.set(w / 200, h / 200, 1); return sp;
}
function emojiSprite(e, s = 0.6) { const sp = labelSprite(e, 128, 128, 'rgba(0,0,0,0)'); sp.scale.set(s, s, 1); return sp; }
// health bar like Dog Sim's: green on dark, nobody gets hurt (it's "dizzy" meter for catchers)
function hpBar() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 20;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true })); sp.renderOrder = 21; sp.scale.set(0.9, 0.14, 1);
  sp.userData.set = v => { const g = c.getContext('2d'); g.clearRect(0, 0, 128, 20); g.fillStyle = '#2b2233cc'; g.beginPath(); g.roundRect(0, 0, 128, 20, 9); g.fill(); g.fillStyle = v > 0.5 ? '#6fdc6f' : v > 0.25 ? '#ffd23f' : '#ff8a5c'; g.beginPath(); g.roundRect(3, 3, Math.max(0, 122 * v), 14, 7); g.fill(); sp.material.map.needsUpdate = true; };
  sp.userData.set(1); return sp;
}
function groundY(x, z) { try { return Math.max(0, W.groundAt ? (W.groundAt(x, z, 0) || 0) : 0); } catch (e) { return 0; } }
function freeAt(x, z, r = 0.45) { const g = cat.grounded; cat.grounded = true; const b = blocked(x, z, 0); cat.grounded = g; return !b && !W.blockAt(x, z, 0, r); }
function outdoorsNow() { return W.isAway() && !W.inBuilding(cat.pos.x, cat.pos.z) && !inTreehouse(cat.pos.x, cat.pos.z); }   // the giant treehouse is a safe zone: catchers lose track of cats inside
function actSay(line) {
  // a sister says it (only the sisters talk); other animals: the line shows as a picture bubble only
  const sis = ['luna', 'lexie', 'lavender'];
  const owner = sis.find(id => ANIMALS[id] && ANIMALS[id].voice.clips && ANIMALS[id].voice.clips[line]);
  if (!owner) return;
  if (activeId === owner) { say(line, owner); return; }
  const n = npcs.find(x => x.id === owner && x.model); if (n) catSay(n, line, '💬');
}
function actNarr(name) { try { narrate(name); } catch (e) {} }
function hasLine(id, line) { return !!(ANIMALS[id] && ANIMALS[id].voice.clips[line]); }

// ---------- UI: activity chip (top centre), big tap button, panels ----------
function el(tag, id, cls, html) { const e = document.createElement(tag); if (id) e.id = id; if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
const actHud = el('div', 'actHud', 'hidden'); $('hud').appendChild(actHud);
const actTap = el('button', 'actTap', 'hidden'); actTap.setAttribute('aria-label', 'tap'); $('hud').appendChild(actTap);
const dqBtn = el('button', 'btnDaily', 'round', '📅'); dqBtn.setAttribute('aria-label', 'daily quests'); dqBtn.dataset.narrate = 'Daily quests'; $('topbtns').insertBefore(dqBtn, $('btnPause'));
const decoBtn = el('button', 'btnDecor', 'round hidden', '🛋️'); decoBtn.setAttribute('aria-label', 'decorate'); decoBtn.dataset.narrate = 'Decorate'; $('topbtns').insertBefore(decoBtn, $('btnPause'));
const actPanel = el('div', 'actPanel', 'screen hidden'); document.body.appendChild(actPanel);
let actTapFn = null;
function showTap(ico, fn, narr) { actTap.innerHTML = '<span>' + ico + '</span>'; actTap.classList.remove('hidden'); actTapFn = fn; if (narr) actTap.dataset.narrate = narr; }
function hideTap() { actTap.classList.add('hidden'); actTapFn = null; }
actTap.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (actTapFn) actTapFn(); });
function chip(html) { actHud.innerHTML = html; actHud.classList.remove('hidden'); }
function unchip() { actHud.classList.add('hidden'); }
function openPanel(html, wire) { actPanel.innerHTML = '<div class="apCard">' + html + '</div>'; actPanel.classList.remove('hidden'); playing = false; wire(actPanel); }
function closePanel() { actPanel.classList.add('hidden'); playing = true; }

// ---------- daily quests: 3 a day, picture cards, 20 coins each, 50 bonus for all 3 ----------
const DQ_POOL = [
  { id: 'fish', ico: '🎣', goal: 2 }, { id: 'butterfly', ico: '🦋', goal: 3 }, { id: 'mouse', ico: '🐭', goal: 2 }, { id: 'treasure', ico: '❌', goal: 1 },
  { id: 'race', ico: '🏁', goal: 1 }, { id: 'swat', ico: '🐾', goal: 2 }, { id: 'shop', ico: '🛍️', goal: 1 }, { id: 'pet', ico: '🧒', goal: 1 }, { id: 'treat', ico: '🍪', goal: 1 }, { id: 'rescue', ico: '🔓', goal: 1 },
];
function todayKey() { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
function dqEnsure() {
  if (save.daily && save.daily.day === todayKey()) return save.daily;
  const pool = DQ_POOL.slice(); const list = [];
  let seed = [...todayKey()].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0;
  while (list.length < 3) { seed = (seed * 1103515245 + 12345) >>> 0; const q = pool.splice(seed % pool.length, 1)[0]; list.push({ id: q.id, n: 0, goal: q.goal, done: false }); }
  save.daily = { day: todayKey(), list, bonus: false }; persist(); return save.daily;
}
function dq(id, n = 1) {
  try { if (id === 'rescue') rwEvent('escape', n); else if (id !== 'fish') rwEvent(id, n); } catch (e) {}
  if (typeof MP !== 'undefined' && MP && MP.enabled && ['fish', 'treasure', 'rescue'].includes(id)) MP.addClanQuestProgress(id, n);
  const D = dqEnsure(); const q = D.list.find(x => x.id === id && !x.done); if (!q) return;
  q.n = Math.min(q.goal, q.n + n);
  if (q.n >= q.goal) { q.done = true; save.coins = (save.coins || 0) + 20; save.actXp = (save.actXp || 0) + 1; try { sfx.fanfare(); } catch (e) {} spawnHeart(cat.pos.x, cat.pos.y + 1.1, cat.pos.z, '📅'); actNarr('Done'); }
  if (!D.bonus && D.list.every(x => x.done)) { D.bonus = true; save.coins += 50; setTimeout(() => { showRaceCount('🏆'); setTimeout(() => $('raceCount').classList.add('hidden'), 1500); }, 600); }
  persist(); try { updateWorldHud(); } catch (e) {}
  dqBtn.classList.toggle('dot', D.list.some(x => !x.done));
}
function openDaily() {
  const D = dqEnsure();
  const rows = D.list.map(q => { const P = DQ_POOL.find(p => p.id === q.id); return '<div class="dqRow' + (q.done ? ' done' : '') + '"><span class="dqIco">' + P.ico + '</span><span class="dqBar"><i style="width:' + Math.round(q.n / q.goal * 100) + '%"></i></span><span class="dqN">' + q.n + '/' + q.goal + '</span><span class="dqRw">' + (q.done ? '✅' : '🪙 20') + '</span></div>'; }).join('');
  openPanel('<div class="apHead">📅</div>' + rows + '<div class="dqBonus' + (D.bonus ? ' done' : '') + '">🎁 🪙 50</div><button class="apBtn" id="apClose" aria-label="done" data-narrate="Done">✅</button>', p => { p.querySelector('#apClose').onclick = closePanel; });
  actNarr('Daily quests');
}
dqBtn.onclick = openDaily;

// ---------- fishing at the lake dock ----------
const FISHSPOT = { x: 2, z: -121.6 };
const FISH = { on: false, phase: null, t: 0, bob: null, rod: null };
function fishStart() {
  if (FISH.on) return; FISH.on = true; FISH.phase = 'wait'; FISH.t = 1.6 + Math.random() * 2.4; FISH.gotT = 0;
  cat.yaw = Math.PI; cat.state = 'sniff'; cat.stateT = 0.4;
  if (!FISH.bob) { FISH.bob = new THREE.Group(); const a = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), primMat('#ff5a5a')); const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), primMat('#ffffff')); FISH.bob.add(a, b); scene.add(FISH.bob); }
  FISH.bob.visible = true; FISH.bob.position.set(cat.pos.x, 0.02, cat.pos.z - 2.6);
  chip('🎣 <span class="dots">···</span>'); actNarr('Fishing'); hideTap();
}
function fishStop() { FISH.on = false; if (FISH.bob) FISH.bob.visible = false; unchip(); hideTap(); }
function fishCatch() {
  if (FISH.phase !== 'bite') return;
  FISH.phase = 'got'; FISH.t = 1.3; hideTap();
  const f = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), primMat(['#ff9f43', '#7ad3ff', '#ffd23f', '#ff8ad8'][Math.floor(Math.random() * 4)])); f.scale.set(1.5, 0.7, 0.6);
  f.position.copy(FISH.bob.position); scene.add(f); FISH.fishObj = f; FISH.fv = { x: (cat.pos.x - f.position.x) / 1.0, y: 4, z: (cat.pos.z - f.position.z) / 1.0 };
  try { sfx.splash(); } catch (e) {} worldCoin(5, cat.pos.x, cat.pos.y, cat.pos.z); dq('fish'); actNarr('Catch!');
  chip('🎣 🐟 ✨');
}
function updateFishing(dt) {
  const near = Math.hypot(cat.pos.x - FISHSPOT.x, cat.pos.z - FISHSPOT.z);
  if (FISH.on && near > 2.6) fishStop();
  if (FISH.fishObj) { const f = FISH.fishObj; FISH.fv.y -= 9 * dt; f.position.x += FISH.fv.x * dt; f.position.y += FISH.fv.y * dt; f.position.z += FISH.fv.z * dt; f.rotation.z += dt * 8; if (f.position.y < -0.5 || FISH.fv.y < -5) { scene.remove(f); FISH.fishObj = null; spawnHeart(cat.pos.x, cat.pos.y + 0.8, cat.pos.z, '💖'); } }
  if (!FISH.on) return;
  FISH.t -= dt; const b = FISH.bob, t = performance.now() / 1000;
  if (FISH.phase === 'wait') { b.position.y = 0.02 + Math.sin(t * 2) * 0.02; if (FISH.t <= 0) { FISH.phase = 'bite'; FISH.t = 1.6; showTap('🐟', fishCatch, 'Catch!'); chip('🎣 ❗'); try { sfx.splash(); } catch (e) {} } }
  else if (FISH.phase === 'bite') { b.position.y = -0.05 + Math.sin(t * 22) * 0.05; if (FISH.t <= 0) { FISH.phase = 'wait'; FISH.t = 1.5 + Math.random() * 2; hideTap(); chip('🎣 <span class="dots">···</span>'); spawnHeart(b.position.x, 0.4, b.position.z, '💦'); } }
  else if (FISH.phase === 'got') { if (FISH.t <= 0) { FISH.phase = 'wait'; FISH.t = 2 + Math.random() * 2.5; chip('🎣 <span class="dots">···</span>'); } }
}

// ---------- butterflies and mice (catch and let go) ----------
const CRIT = [];
function makeButterfly(x, z) {
  const g = new THREE.Group(), col = ['#ff9ad5', '#9ad7ff', '#ffe066', '#c3a6ff'][CRIT.length % 4];
  const wm = new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide, roughness: 0.6 });
  const L = new THREE.Mesh(new THREE.CircleGeometry(0.13, 12), wm), R = L.clone();
  L.position.x = -0.1; R.position.x = 0.1; L.rotation.x = R.rotation.x = -Math.PI / 2;
  const pl = new THREE.Group(), pr = new THREE.Group(); pl.add(L); pr.add(R); g.add(pl, pr);
  const bd = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.12, 2, 6), primMat('#5a4060')); bd.rotation.x = Math.PI / 2; g.add(bd);
  g.position.set(x, 0.9, z); scene.add(g);
  return { kind: 'butterfly', obj: g, wings: [pl, pr], x, z, hx: x, hz: z, y: 0.9, t: Math.random() * 10, away: 0 };
}
function makeMouse(x, z) {
  const g = new THREE.Group(), m = primMat('#b8b0b8');
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 9), m); b.scale.set(0.8, 0.7, 1.3); b.position.y = 0.08; g.add(b);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.CircleGeometry(0.05, 10), primMat('#ffb6c8', { side: THREE.DoubleSide })); e.position.set(s * 0.06, 0.17, 0.08); g.add(e); }
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.004, 0.25, 5), primMat('#e8a0b0')); tail.rotation.x = Math.PI / 2.3; tail.position.set(0, 0.06, -0.2); g.add(tail);
  g.position.set(x, 0, z); scene.add(g);
  return { kind: 'mouse', obj: g, x, z, hx: x, hz: z, y: 0, t: Math.random() * 10, tx: x, tz: z, away: 0 };
}
let critMade = false;
function makeCritters() {
  if (critMade) return; critMade = true;
  const spots = [[-10, -64], [0, -70], [14, -80], [30, -66], [44, -90], [-8, -44], [10, -48], [-14, -26], [80, -36], [104, -40]];
  spots.forEach(([x, z], i) => { if (freeAt(x, z)) CRIT.push(makeButterfly(x, z)); });
  for (const [x, z] of [[6, -64], [22, -76], [-16, -84], [70, -50], [96, -30], [-12, -36]]) if (freeAt(x, z)) CRIT.push(makeMouse(x, z));
}
function catchCritter(c) {
  if (c.away > 0) return;
  c.away = 9; spawnHeart(c.obj.position.x, c.obj.position.y + 0.4, c.obj.position.z, c.kind === 'butterfly' ? '🦋' : '🐭');
  spawnHeart(cat.pos.x, cat.pos.y + 0.9, cat.pos.z, '✨'); worldCoin(2, cat.pos.x, cat.pos.y, cat.pos.z);
  try { sfx.pop(); } catch (e) {} dq(c.kind); actNarr(c.kind === 'butterfly' ? 'Butterfly' : 'Mouse');
}
function updateCritters(dt) {
  if (!started || !W.isAway()) { for (const c of CRIT) c.obj.visible = false; return; }
  for (const c of CRIT) {
    const far = Math.hypot(c.hx - cat.pos.x, c.hz - cat.pos.z) > 45; c.obj.visible = !far; if (far) continue;
    c.t += dt; if (c.away > 0) c.away -= dt;
    const dc = Math.hypot(c.x - cat.pos.x, c.z - cat.pos.z);
    if (c.kind === 'butterfly') {
      const flee = c.away > 0 ? 2.2 : 0;
      c.x = c.hx + Math.sin(c.t * 0.7) * 2.2 + Math.sin(c.t * 0.31) * 1.2; c.z = c.hz + Math.cos(c.t * 0.53) * 2.2;
      c.y = 0.8 + Math.sin(c.t * 2.1) * 0.35 + flee;
      c.obj.position.set(c.x, c.y, c.z); c.obj.rotation.y = c.t * 0.7;
      const f = Math.sin(c.t * 18) * 0.9; c.wings[0].rotation.z = f; c.wings[1].rotation.z = -f;
      // a jump that reaches it, or a claw swipe, catches it
      if (c.away <= 0 && dc < 0.75 && cat.pos.y + 0.6 > c.y - 0.45) catchCritter(c);
    } else {
      if (c.away <= 0 && dc < 3 && !cat.caught) { const a = Math.atan2(c.x - cat.pos.x, c.z - cat.pos.z); c.tx = c.x + Math.sin(a) * 2; c.tz = c.z + Math.cos(a) * 2; }
      else if (Math.hypot(c.tx - c.x, c.tz - c.z) < 0.2) { c.tx = c.hx + (Math.random() - 0.5) * 6; c.tz = c.hz + (Math.random() - 0.5) * 6; }
      const dx = c.tx - c.x, dz = c.tz - c.z, d = Math.hypot(dx, dz);
      if (d > 0.05) { const sp = (dc < 3 ? 2.3 : 0.9) * dt, nx = c.x + dx / d * sp, nz = c.z + dz / d * sp; if (freeAt(nx, nz, 0.15)) { c.x = nx; c.z = nz; } else { c.tx = c.hx; c.tz = c.hz; } c.obj.rotation.y = Math.atan2(dx, dz); }
      c.obj.position.set(c.x, groundY(c.x, c.z), c.z); c.obj.visible = c.away <= 7;
      if (c.away <= 0 && dc < 0.55 && cat.state === 'pounce') catchCritter(c);
    }
  }
}

// ---------- treasure hunt: a map X, warmer/colder chip, dig ----------
const TREASURE = { on: false, x: 0, z: 0, pinX: 0, pinZ: 0, digs: 0, chest: null };
function treasureNew() {
  for (let i = 0; i < 60; i++) {
    const a = [[-20, 50, -95, -60], [-16, 16, -52, -22], [66, 124, -78, -22]][i % 3];
    const x = a[0] + Math.random() * (a[1] - a[0]), z = a[2] + Math.random() * (a[3] - a[2]);
    if (!freeAt(x, z, 0.8) || W.inBuilding(x, z) || W.inHome(x, z)) continue;
    const pa = Math.random() * Math.PI * 2, pd = 5 + Math.random() * 3;
    Object.assign(TREASURE, { on: true, x, z, pinX: x + Math.sin(pa) * pd, pinZ: z + Math.cos(pa) * pd, digs: 0 });
    save.treasure = { x, z, pinX: TREASURE.pinX, pinZ: TREASURE.pinZ }; persist();
    const old = W.places.find(p => p.id === 'treasure'); if (old) W.places.splice(W.places.indexOf(old), 1);
    W.places.push({ id: 'treasure', icon: '❌', label: 'Treasure hunt', x: TREASURE.pinX, z: TREASURE.pinZ, area: W.areaOf(TREASURE.pinX, TREASURE.pinZ) });
    try { buildMap(); } catch (e) {}
    return;
  }
}
function treasureDig() {
  if (!TREASURE.on) return;
  TREASURE.digs++; cat.state = 'scratch'; cat.stateT = 0.35; spawnHeart(TREASURE.x, 0.3, TREASURE.z, '🟫'); try { sfx.swoosh(); } catch (e) {}
  if (TREASURE.digs === 1) actNarr('Dig');
  if (TREASURE.digs < 5) return;
  TREASURE.on = false; hideTap();
  const ch = new THREE.Group(); const box = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.42, 0.48), primMat('#b07a3c')); box.position.y = 0.21; const lid = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.12, 0.5), primMat('#d9a441', { metalness: 0.3 })); lid.position.y = 0.48; ch.add(box, lid);
  ch.position.set(TREASURE.x, -0.4, TREASURE.z); scene.add(ch); TREASURE.chest = { obj: ch, lid, t: 0 };
  worldCoin(30, TREASURE.x, 0.6, TREASURE.z); dq('treasure'); try { sfx.fanfare(); } catch (e) {}
  const item = DECOR_ITEMS[Math.floor(Math.random() * DECOR_ITEMS.length)]; decorGive(item.id); spawnHeart(TREASURE.x, 1.3, TREASURE.z, item.ico);
  actNarr('You win!'); unchip();
  setTimeout(treasureNew, 4000);
}
function updateTreasure(dt) {
  if (TREASURE.chest) { const C = TREASURE.chest; C.t += dt; C.obj.position.y = Math.min(0, -0.4 + C.t * 0.8); C.lid.rotation.x = -Math.min(1.2, Math.max(0, C.t - 0.6) * 2); if (C.t > 6) { scene.remove(C.obj); TREASURE.chest = null; } }
  if (!TREASURE.on || !started) return;
  const d = Math.hypot(cat.pos.x - TREASURE.x, cat.pos.z - TREASURE.z);
  if (d < 24 && W.isAway() && !FISH.on && !CATCH.held) {
    chip('❌ ' + (d < 2 ? '🔥🔥🔥' : d < 6 ? '🔥🔥' : d < 12 ? '🔥' : '❄️'));
    if (d < 1.3) { if (!actTapFn) showTap('⛏️', treasureDig, 'Dig'); } else if (actTapFn === treasureDig) hideTap();
  } else if (actHud.innerHTML.startsWith('❌')) { unchip(); if (actTapFn === treasureDig) hideTap(); }
}

// ---------- obstacle course race: a friend races you; rubber-banded so it's close ----------
const CRACE = { on: false, who: null, temp: null, u: 0, won: null };
async function courseRacer() {
  const n = npcs.find(x => x.model && x.id !== activeId);
  if (n) return { n, temp: false };
  try { const b = await buildBody(activeId === 'kitten' ? 'puppy' : 'kitten'); const ag = makeAgent(new THREE.Vector3(3, 0, -23.5)); Object.assign(ag, b); ag.root = new THREE.Group(); ag.root.add(b.model); scene.add(ag.root); ag.id = b.id; return { n: ag, temp: true }; } catch (e) { return null; }
}
function cpPos(u) { const i = Math.min(COURSE_CP.length - 2, Math.floor(u)), f = Math.min(1, u - i), a = COURSE_CP[i], b = COURSE_CP[i + 1]; return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, yaw: Math.atan2(b.x - a.x, b.z - a.z) }; }
function updateCourseRace(dt) {
  const C = W.course; if (!C) return;
  if (C.on && !CRACE.on && !CRACE.starting) {
    CRACE.starting = true;
    courseRacer().then(r => { CRACE.starting = false; if (!r || !W.course.on) { if (r && r.temp) scene.remove(r.n.root); return; } Object.assign(CRACE, { on: true, who: r.n, temp: r.temp, u: 0, won: null }); if (!r.temp) r.n.social = { kind: 'act' }; actNarr('Race');
      const sis = ['luna', 'lexie', 'lavender'].find(id => r.n.id === id); if (sis) actSay(sis === 'luna' ? 'Ready? Race me!' : sis === 'lexie' ? "Okay... let's race." : 'Ready, set, race me!'); });
  }
  if (!CRACE.on) return;
  const n = CRACE.who, myU = typeof CA !== 'undefined' ? CA.cp : 0;
  const gap = CRACE.u - myU, sp = 1.05 * (gap > 1.5 ? 0.55 : gap < -1.5 ? 1.5 : 1);
  if (CRACE.u < COURSE_CP.length - 1) CRACE.u = Math.min(COURSE_CP.length - 1, CRACE.u + sp * dt * 0.55);
  const p = cpPos(CRACE.u); n.pos.set(p.x, p.y, p.z); n.yaw = p.yaw; if (n.root) { n.root.position.copy(n.pos); n.root.rotation.y = n.yaw; }
  try { playAnimOn(n, 'run'); if (n.mixer && CRACE.temp) n.mixer.update(dt); } catch (e) {}
  if (CRACE.u >= COURSE_CP.length - 1 && CRACE.won == null) CRACE.won = false;
  if (!C.on) {   // player finished or left the course
    const finished = C.finish && Math.hypot(cat.pos.x - C.finish.x, cat.pos.z - C.finish.z) < 2;
    if (finished) { if (CRACE.won !== false) { worldCoin(10, cat.pos.x, cat.pos.y, cat.pos.z); actNarr('You win!'); } else { worldCoin(3, cat.pos.x, cat.pos.y, cat.pos.z); actNarr('Great run!'); } dq('race'); }
    if (CRACE.temp) scene.remove(n.root); else { n.social = null; }
    CRACE.on = false; CRACE.who = null;
  }
}

// ---------- townsfolk: the baker tosses treats, kids pet cats (people only mumble) ----------
const FOLK = { made: false, baker: null, kids: [], police: [], treats: [], bakerT: 0 };
function makeFolk() {
  if (FOLK.made) return; FOLK.made = true;
  const b = makePerson('baker'); b.root.position.set(102.6, 0, -58.6); b.root.rotation.y = 0; b.x = 102.6; b.z = -58.6; FOLK.baker = b;
  // the old park kids are now realistic/Meshy park visitors: blue kid (-6, -31) -> Park Person #1, pink kid (7, -33) -> Park Person #2 (see PARKV)
  // friendly Town Police Officers patrolling town (never cage pets; gentle mumble only)
  const policeDefs = [
    { slot: 'police_female', route: [[84, -42], [84, -50], [93, -53], [102, -50], [102, -42], [93, -38]] },
    { slot: 'police_male', route: [[74, -17.2], [93, -17.2], [110, -17.2], [93, -17.2], [93, -30], [93, -17.2], [50, -17.2]] },
  ];
  for (const pd of policeDefs) {
    const P = makePerson(pd.slot);
    const [sx, sz] = pd.route[0];
    P.root.position.set(sx, 0, sz);
    FOLK.police.push({ P, slot: pd.slot, route: pd.route, wp: 1, x: sx, z: sz, yaw: 0, wait: 0, greetT: 0 });
  }
}
function updateFolk(dt) {
  if (!FOLK.made) return;
  const away = W.isAway();
  const B = FOLK.baker; B.root.visible = away; FOLK.bakerT -= dt;
  if (away) {
    const d = Math.hypot(cat.pos.x - B.x, cat.pos.z - B.z);
    B.root.rotation.y = d < 8 ? Math.atan2(cat.pos.x - B.x, cat.pos.z - B.z) : 0; personAnim(B, 'idle'); personUpdate(B, dt, false);
    if (d < 4 && FOLK.bakerT <= 0 && !cat.caught) {
      FOLK.bakerT = 20; mumble(); personAnim(B, 'throw');
      const t = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.04, 8, 14), primMat('#e0a060')); t.rotation.x = Math.PI / 2; t.position.set(B.x, 1.2, B.z); scene.add(t);
      const tx = cat.pos.x + (Math.random() - 0.5) * 0.8, tz = cat.pos.z + (Math.random() - 0.5) * 0.8;
      FOLK.treats.push({ obj: t, x0: B.x, z0: B.z, tx, tz, t: 0, landed: false });
    }
  }
  for (const T of FOLK.treats.slice()) {
    if (!T.landed) { T.t += dt / 0.9; const u = Math.min(1, T.t); T.obj.position.set(T.x0 + (T.tx - T.x0) * u, 1.2 + Math.sin(u * Math.PI) * 1.2 - 1.15 * u + 0.05, T.z0 + (T.tz - T.z0) * u); if (u >= 1) T.landed = true; }
    else if (Math.hypot(cat.pos.x - T.tx, cat.pos.z - T.tz) < 0.7) { scene.remove(T.obj); FOLK.treats.splice(FOLK.treats.indexOf(T), 1); save.energy = Math.min(100, (save.energy || 0) + 25); spawnHeart(cat.pos.x, cat.pos.y + 0.8, cat.pos.z, '😋'); try { sfx.coin(); } catch (e) {} dq('treat'); actNarr('Treat'); }
  }
  for (const k of FOLK.kids) {
    k.root.visible = away; if (!away) continue;
    k.petT -= dt;
    const d = Math.hypot(cat.pos.x - k.x, cat.pos.z - k.z);
    let moving = false;
    if (d < 1.6 && k.petT <= 0 && !cat.caught) { k.petT = 14; k.pet = 2.2; mumble(0.05); spawnHeart(cat.pos.x, cat.pos.y + 0.8, cat.pos.z, '💖'); try { sfx.purr(); } catch (e) {} dq('pet'); }
    if (k.pet > 0) { k.pet -= dt; k.root.rotation.y = Math.atan2(cat.pos.x - k.x, cat.pos.z - k.z); k.model.scale.y = 0.8; if (Math.random() < dt * 3) spawnHeart(cat.pos.x, cat.pos.y + 0.7, cat.pos.z, '💗'); }
    else {
      k.model.scale.y = 1;
      if (Math.hypot(k.tx - k.x, k.tz - k.z) < 0.2) { k.tx = k.hx + (Math.random() - 0.5) * 8; k.tz = k.hz + (Math.random() - 0.5) * 6; }
      const dx = k.tx - k.x, dz = k.tz - k.z, dd = Math.hypot(dx, dz);
      if (dd > 0.05) { const nx = k.x + dx / dd * 0.9 * dt, nz = k.z + dz / dd * 0.9 * dt; if (freeAt(nx, nz, 0.3) && Math.hypot(nx - cat.pos.x, nz - cat.pos.z) > 0.6) { k.x = nx; k.z = nz; moving = true; } else { k.tx = k.hx; k.tz = k.hz; } k.root.rotation.y = Math.atan2(dx, dz); }
    }
    k.root.position.set(k.x, 0, k.z); personAnim(k, moving ? 'walk' : 'idle'); personUpdate(k, dt, moving);
  }
  for (const o of FOLK.police) {
    o.P.root.visible = away; if (!away) continue;
    if (o.greetT > 0) o.greetT -= dt;
    const dc = Math.hypot(cat.pos.x - o.x, cat.pos.z - o.z);
    let moving = false;
    if (dc < 2.4 && o.greetT <= 0 && !cat.caught) {
      o.greetT = 14; o.wait = Math.max(o.wait, 1.8);
      mumble(0.05); spawnHeart(o.x, 2.0, o.z, '✨');
    }
    if (o.wait > 0) {
      o.wait -= dt;
      if (dc < 4.5) o.yaw = Math.atan2(cat.pos.x - o.x, cat.pos.z - o.z);
    } else {
      const [tx, tz] = o.route[o.wp];
      const dx = tx - o.x, dz = tz - o.z, dd = Math.hypot(dx, dz);
      if (dd < 0.45) { o.wp = (o.wp + 1) % o.route.length; o.wait = 1.4 + Math.random() * 1.2; }
      else {
        const sp = 1.25;
        const nx = o.x + dx / dd * sp * dt, nz = o.z + dz / dd * sp * dt;
        o.yaw = Math.atan2(dx, dz);
        if (freeAt(nx, nz, 0.35) && Math.hypot(nx - cat.pos.x, nz - cat.pos.z) > 0.75) { o.x = nx; o.z = nz; moving = true; }
        else if (dc < 1.2) { o.wait = 0.6; }
        else { o.wp = (o.wp + 1) % o.route.length; }
      }
    }
    o.P.root.position.set(o.x, 0, o.z); o.P.root.rotation.y = o.yaw;
    personAnim(o.P, moving ? 'walk' : 'idle'); personUpdate(o.P, dt, moving);
  }
}

// ---------- Park Person #1: realistic Meshy visitor strolling the park walkway by the pond (people only mumble) ----------
const PARKV = { made: false, list: [] };
function makeParkVisitors() {
  if (PARKV.made) return; PARKV.made = true;
  // loop along the east-west park walkway (z = -27) and the path down toward the pond
  const route = [[-6, -27.2], [-1.5, -27.2], [-6, -27.2], [-9, -27.6], [-9, -31.6], [-9, -27.6]];
  const P = makePerson('park_visitor_1'); P.keep = true;
  const [sx, sz] = route[0]; P.root.position.set(sx, groundY(sx, sz), sz);
  PARKV.list.push({ P, route, wp: 1, x: sx, z: sz, yaw: 0, wait: 1.5, waveT: 0, greetCd: 0, pauseT: 0 });
  // Park Person #2 (pink hoodie): strolls the grass beside the obstacle course on the east side of the park
  const route2 = [[7, -33], [9.6, -31.4], [10.4, -34.2], [8.2, -36.2], [6.2, -34.8], [7, -33]];
  const P2 = makePerson('park_visitor_2'); P2.keep = true;
  const [sx2, sz2] = route2[0]; P2.root.position.set(sx2, groundY(sx2, sz2), sz2);
  PARKV.list.push({ P: P2, route: route2, wp: 1, x: sx2, z: sz2, yaw: 0, wait: 0.8, waveT: 0, greetCd: 0, pauseT: 0 });
}
function updateParkVisitors(dt) {
  if (!PARKV.made) return;
  if (npcLife) { npcLife.updateParkVisitors(dt); return; }
  const away = W.isAway();
  for (const v of PARKV.list) {
    v.P.root.visible = away; if (!away) continue;
    v.greetCd -= dt;
    const dc = Math.hypot(cat.pos.x - v.x, cat.pos.z - v.z);
    let moving = false, waving = false;
    if (v.waveT <= 0 && dc < 3.6 && v.greetCd <= 0 && !cat.caught) {
      v.waveT = 2.6; v.greetCd = 16; v.pauseT = 0;
      mumble(0.05); spawnHeart(v.x, 2.0, v.z, '👋');
    }
    if (v.waveT > 0) {
      v.waveT -= dt; waving = true;
      v.yaw = Math.atan2(cat.pos.x - v.x, cat.pos.z - v.z);
    } else if (v.pauseT > 0) {
      v.pauseT -= dt;
      if (dc < 5) v.yaw = Math.atan2(cat.pos.x - v.x, cat.pos.z - v.z);
    } else if (v.wait > 0) {
      v.wait -= dt;
    } else {
      const [tx, tz] = v.route[v.wp];
      const dx = tx - v.x, dz = tz - v.z, dd = Math.hypot(dx, dz);
      if (dd < 0.4) { v.wp = (v.wp + 1) % v.route.length; v.wait = 2.2 + Math.random() * 1.8; }
      else {
        const sp = 1.05;
        const nx = v.x + dx / dd * sp * dt, nz = v.z + dz / dd * sp * dt;
        v.yaw = Math.atan2(dx, dz);
        if (freeAt(nx, nz, 0.35) && Math.hypot(nx - cat.pos.x, nz - cat.pos.z) > 0.75) { v.x = nx; v.z = nz; moving = true; }
        else { v.wait = 1.0; }
      }
    }
    v.P.root.position.set(v.x, groundY(v.x, v.z), v.z);
    let dy = v.yaw - v.P.root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    v.P.root.rotation.y += dy * Math.min(1, dt * 6);
    const w = v.P.actions.wave;
    if (w && !w.userData_once) { w.setLoop(THREE.LoopOnce, 1); w.clampWhenFinished = true; w.userData_once = true; }
    personAnim(v.P, waving ? 'wave' : moving ? 'walk' : 'idle');
    personUpdate(v.P, dt, moving);
  }
}

// ---------- toy and furniture shop (Toys shop in town) + decorate your home ----------
const DECOR_ITEMS = [
  { id: 'bed', ico: '🛏️', name: 'Cat bed', price: 40, w: 0.9, d: 0.7, h: 0.22, col: '#ff9ac1' },
  { id: 'post', ico: '🪵', name: 'Scratching post', price: 35, w: 0.45, d: 0.45, h: 0.9, col: '#d8b98a' },
  { id: 'rug', ico: '🟣', name: 'Rug', price: 25, w: 1.8, d: 1.2, h: 0.02, col: '#b79be8', flat: true },
  { id: 'lamp', ico: '💡', name: 'Lamp', price: 30, w: 0.4, d: 0.4, h: 1.4, col: '#ffe08a' },
  { id: 'plant', ico: '🪴', name: 'Plant', price: 20, w: 0.45, d: 0.45, h: 0.8, col: '#6cc070' },
  { id: 'ball', ico: '⚽', name: 'Ball', price: 10, w: 0.3, d: 0.3, h: 0.3, col: '#ff6b6b', toy: true },
  { id: 'tank', ico: '🐠', name: 'Fish tank', price: 60, w: 1.0, d: 0.5, h: 0.75, col: '#8fd3ff' },
  { id: 'tree', ico: '🌲', name: 'Cat tree', price: 80, w: 0.8, d: 0.8, h: 1.5, col: '#c9a77a' },
  { id: 'cushion', ico: '🟠', name: 'Cushion', price: 15, w: 0.7, d: 0.7, h: 0.14, col: '#ffb36b' },
  { id: 'toymouse', ico: '🐭', name: 'Toy mouse', price: 8, w: 0.25, d: 0.25, h: 0.12, col: '#c8c0c8', toy: true },
];
const DECOR_NAME = { bed: 'Cat bed', post: 'Scratching post', rug: 'Rug', lamp: 'Lamp', plant: 'Plant', ball: 'Ball', tank: 'Fish tank', tree: 'Cat tree', cushion: 'Cushion', toymouse: 'Toy mouse' };
function decorSave() { save.decor = save.decor || { inv: {}, placed: [] }; return save.decor; }
function decorGive(id) { const D = decorSave(); D.inv[id] = (D.inv[id] || 0) + 1; persist(); }
function decorMesh(it) {
  const g = new THREE.Group(), m = primMat(it.col);
  if (it.id === 'bed' || it.id === 'cushion') { const c = new THREE.Mesh(new THREE.CylinderGeometry(it.w / 2, it.w / 2, it.h, 20), m); c.scale.z = it.d / it.w; c.position.y = it.h / 2; g.add(c); if (it.id === 'bed') { const r = new THREE.Mesh(new THREE.TorusGeometry(it.w / 2 - 0.05, 0.07, 8, 20), primMat('#ffd0e4')); r.rotation.x = Math.PI / 2; r.scale.y = it.d / it.w; r.position.y = it.h; g.add(r); } }
  else if (it.id === 'post') { const b = new THREE.Mesh(new THREE.BoxGeometry(it.w, 0.06, it.d), primMat('#f0e0c0')); b.position.y = 0.03; const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, it.h, 12), m); p.position.y = it.h / 2; g.add(b, p); }
  else if (it.id === 'rug') { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, it.h, 28), m); r.scale.set(it.w, 1, it.d); r.position.y = 0.01; g.add(r); }
  else if (it.id === 'lamp') { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, it.h, 8), primMat('#888')); p.position.y = it.h / 2; const s = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.3, 16, 1, true), primMat(it.col, { emissive: '#ffcc55', emissiveIntensity: 0.5, side: THREE.DoubleSide })); s.position.y = it.h; const b = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.05, 14), primMat('#888')); g.add(p, s, b); }
  else if (it.id === 'plant') { const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.3, 14), primMat('#d2785a')); pot.position.y = 0.15; const l = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), m); l.position.y = 0.55; g.add(pot, l); }
  else if (it.id === 'ball' || it.id === 'toymouse') { const b = new THREE.Mesh(new THREE.SphereGeometry(it.w / 2, 14, 10), m); b.position.y = it.w / 2; if (it.id === 'toymouse') b.scale.set(0.8, 0.6, 1.3); g.add(b); }
  else if (it.id === 'tank') { const st = new THREE.Mesh(new THREE.BoxGeometry(it.w, 0.4, it.d), primMat('#9c7a5a')); st.position.y = 0.2; const t = new THREE.Mesh(new THREE.BoxGeometry(it.w * 0.95, 0.35, it.d * 0.9), new THREE.MeshPhysicalMaterial({ color: it.col, transparent: true, opacity: 0.55, roughness: 0.1 })); t.position.y = 0.58; const f = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), primMat('#ff9f43')); f.position.set(0.1, 0.6, 0); f.name = 'fish'; g.add(st, t, f); }
  else if (it.id === 'tree') { const b = new THREE.Mesh(new THREE.BoxGeometry(it.w, 0.08, it.d), m); b.position.y = 0.04; const p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, it.h, 10), primMat('#e6d3b0')); p.position.y = it.h / 2; g.add(b, p); for (const [y, s] of [[0.7, 0.6], [it.h, 0.55]]) { const pl = new THREE.Mesh(new THREE.CylinderGeometry(s / 2, s / 2, 0.08, 16), m); pl.position.y = y; g.add(pl); } }
  g.traverse(n => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });
  return g;
}
const DECO = { carry: null, placed: [] };
function decorCollider(it, x, z, rot) {
  if (it.flat || it.toy) return null;   // rugs and small toys: flat or soft, the cat walks over them
  const sw = rot % 2 ? it.d : it.w, sd = rot % 2 ? it.w : it.d;
  return { x0: x - sw / 2, x1: x + sw / 2, z0: z - sd / 2, z1: z + sd / 2, h: it.h, top: true, decor: true };
}
function decorPlaceObj(p) {
  const it = DECOR_ITEMS.find(i => i.id === p.id); if (!it) return;
  const o = decorMesh(it); o.position.set(p.x, 0, p.z); o.rotation.y = (p.rot || 0) * Math.PI / 2; scene.add(o);
  const c = decorCollider(it, p.x, p.z, p.rot || 0); if (c) colliders.push(c);
  DECO.placed.push({ p, o, c });
}
function resealHome() { try { SEAL.done.delete('home'); for (let i = colliders.length - 1; i >= 0; i--) if (colliders[i].seal && colliders[i].room === 'home') colliders.splice(i, 1); SEAL.seals = SEAL.seals.filter(s => s.room !== 'home'); } catch (e) {} }
function decorFits(it, x, z, rot) {
  if (x < -HX + 0.5 || x > HX - 0.5 || z < ZB + 0.5 || z > ZF - 1.4) return false;
  const c = decorCollider(it, x, z, rot) || { x0: x - it.w / 2, x1: x + it.w / 2, z0: z - it.d / 2, z1: z + it.d / 2 };
  if (it.flat) return true;
  for (const k of colliders) if (!k.seal && k.h > 0.05 && c.x0 < k.x1 + 0.05 && c.x1 > k.x0 - 0.05 && c.z0 < k.z1 + 0.05 && c.z1 > k.z0 - 0.05) return false;
  // the cat must not be inside it, and it must not make a too-narrow gap (closes it if < cat width)
  if (cat.pos.x > c.x0 - 0.35 && cat.pos.x < c.x1 + 0.35 && cat.pos.z > c.z0 - 0.35 && cat.pos.z < c.z1 + 0.35) return false;
  return true;
}
const decoBar = el('div', 'decoBar', 'hidden', '<button id="dbPut" aria-label="put here" data-narrate="Put here">✅</button><button id="dbTurn" aria-label="turn" data-narrate="Turn">🔄</button><button id="dbAway" aria-label="put away" data-narrate="Put away">📦</button>'); $('hud').appendChild(decoBar);
function decorCarry(id) {
  const it = DECOR_ITEMS.find(i => i.id === id); if (!it) return;
  if (DECO.carry) decorCancel();
  const o = decorMesh(it); scene.add(o); DECO.carry = { it, o, rot: 0 }; decoBar.classList.remove('hidden'); closePanel();
}
function decorCancel() { if (!DECO.carry) return; scene.remove(DECO.carry.o); DECO.carry = null; decoBar.classList.add('hidden'); }
function decorTarget() { const C = DECO.carry, f = 0.9 + Math.max(C.it.w, C.it.d) / 2; return { x: Math.round((cat.pos.x + Math.sin(cat.yaw) * f) * 10) / 10, z: Math.round((cat.pos.z + Math.cos(cat.yaw) * f) * 10) / 10 }; }
$('dbTurn').onclick = () => { if (!DECO.carry) return; DECO.carry.rot = (DECO.carry.rot + 1) % 4; actNarr('Turn'); try { sfx.pop(); } catch (e) {} };
$('dbAway').onclick = () => { actNarr('Put away'); decorCancel(); };
$('dbPut').onclick = () => {
  const C = DECO.carry; if (!C) return;
  const t = decorTarget();
  if (!decorFits(C.it, t.x, t.z, C.rot)) { try { sfx.boing(); } catch (e) {} C.o.position.y = 0.15; return; }
  const D = decorSave(); D.inv[C.it.id]--; if (D.inv[C.it.id] <= 0) delete D.inv[C.it.id];
  const p = { id: C.it.id, x: t.x, z: t.z, rot: C.rot }; D.placed.push(p); persist();
  scene.remove(C.o); DECO.carry = null; decoBar.classList.add('hidden');
  decorPlaceObj(p); resealHome(); spawnHeart(t.x, 0.8, t.z, '✨'); try { sfx.coin(); } catch (e) {} actNarr('Put here');
};
function updateDecor(dt) {
  const home = started && W.inHome(cat.pos.x, cat.pos.z) && !W.isAway() && groupOf && groupOf();
  decoBtn.classList.toggle('hidden', !home);
  if (!home && DECO.carry) decorCancel();
  if (DECO.carry) {
    const C = DECO.carry, t = decorTarget(); C.o.position.set(t.x, 0.02 + Math.max(0, C.o.position.y - 0.02) * 0.85, t.z); C.o.rotation.y = C.rot * Math.PI / 2;
    const ok = decorFits(C.it, t.x, t.z, C.rot); C.o.traverse(n => { if (n.isMesh) { n.material.transparent = true; n.material.opacity = ok ? 0.85 : 0.4; } });
  }
  for (const d of DECO.placed) { const f = d.o.getObjectByName('fish'); if (f) { const t = performance.now() / 1000; f.position.x = Math.sin(t * 0.8) * 0.35; f.rotation.y = Math.cos(t * 0.8) > 0 ? 0 : Math.PI; } }
}
function openDecorate() {
  const D = decorSave();
  const items = DECOR_ITEMS.filter(i => D.inv[i.id] > 0);
  const html = '<div class="apHead">🛋️</div><div class="apGrid">' + (items.length ? items.map(i => '<button class="apItem" data-id="' + i.id + '" aria-label="' + i.name + '" data-narrate="' + i.name + '"><span class="apIco">' + i.ico + '</span><span class="apN">×' + D.inv[i.id] + '</span></button>').join('') : '<div class="apEmpty">🛍️ ➡️ 🧸</div>') + '</div>' +
    (D.placed.length ? '<button class="apBtn alt" id="apPickUp" aria-label="put away all" data-narrate="Put away">📦</button>' : '') + '<button class="apBtn" id="apClose" aria-label="done" data-narrate="Done">✅</button>';
  openPanel(html, p => {
    p.querySelectorAll('.apItem').forEach(b => b.onclick = () => { actNarr(DECOR_NAME[b.dataset.id]); decorCarry(b.dataset.id); });
    p.querySelector('#apClose').onclick = closePanel;
    const pu = p.querySelector('#apPickUp'); if (pu) pu.onclick = () => { for (const d of DECO.placed) { scene.remove(d.o); if (d.c) { const i = colliders.indexOf(d.c); if (i >= 0) colliders.splice(i, 1); } decorGive(d.p.id); } DECO.placed.length = 0; decorSave().placed = []; persist(); resealHome(); closePanel(); actNarr('Put away'); };
  });
  actNarr('Decorate');
}
decoBtn.onclick = openDecorate;
function openShop() {
  const D = decorSave();
  const html = '<div class="apHead">🛍️ <span class="apCoins">🪙 ' + (save.coins || 0) + '</span></div><div class="apGrid">' + DECOR_ITEMS.map(i => '<button class="apItem' + ((save.coins || 0) < i.price ? ' poor' : '') + '" data-id="' + i.id + '" aria-label="' + i.name + '" data-narrate="' + i.name + '"><span class="apIco">' + i.ico + '</span><span class="apP">🪙 ' + i.price + '</span>' + (D.inv[i.id] ? '<span class="apN">×' + D.inv[i.id] + '</span>' : '') + '</button>').join('') + '</div><button class="apBtn" id="apClose" aria-label="done" data-narrate="Done">✅</button>';
  openPanel(html, p => {
    p.querySelectorAll('.apItem').forEach(b => b.onclick = () => {
      const it = DECOR_ITEMS.find(i => i.id === b.dataset.id); actNarr(it.name);
      if ((save.coins || 0) < it.price) { b.animate([{ transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], { duration: 250 }); try { sfx.boing(); } catch (e) {} return; }
      save.coins -= it.price; decorGive(it.id); persist(); try { sfx.coin(); updateWorldHud(); } catch (e) {} dq('shop'); setTimeout(() => { actNarr('Buy'); }, 500); openShop();
    });
    p.querySelector('#apClose').onclick = closePanel;
  });
}
function shopSpot() { const b = W.buildings.find(b => /toy/i.test(b.label || '')); if (!b) return null; return { x: (b.x0 + b.x1) / 2, z: b.z0 + 1.4 }; }

// ---------- cat catchers + Enterable Animal Control Center + Road-Following Van + Dodge & Wiggle ----------
const HIDE = { x: 112, z: -94, w: 14, d: 10, made: false, cages: [], van: null };
const CATCH = { list: [], t: 12, held: null, inCage: null, wig: 0, warned: false, rescueT: 0, friend: null, carryT: 0, patrolSeq: 0 };

// Explicit Dodge button (💨): appears ONLY when a catcher is actively chasing nearby; zero auto movement
const dodgeBtn = el('button', 'dodgeBtn', 'hidden', '<span>💨</span><span class="dbLbl">Dodge</span><span class="dbCd hidden"></span>');
dodgeBtn.setAttribute('aria-label', 'dodge');
$('hud').appendChild(dodgeBtn);

function doDodge() {
  if (!started || !playing || cat.caught || CATCH.held || CATCH.inCage || cat.ride) return false;
  if ((cat.dodgeCd || 0) > 0) return false;
  const k = keyAxis();
  const ix = input.x + k.x, iy = input.y + k.y;
  const mag = Math.hypot(ix, iy);
  let dx = Math.sin(cat.yaw), dz = Math.cos(cat.yaw);
  if (mag > 0.1) {
    const camDir = new THREE.Vector3(); camera.getWorldDirection(camDir); camDir.y = 0; camDir.normalize();
    const right = new THREE.Vector3(-camDir.z, 0, camDir.x);
    const mv = new THREE.Vector3().addScaledVector(right, ix).addScaledVector(camDir, -iy);
    if (mv.lengthSq() > 0.001) { mv.normalize(); dx = mv.x; dz = mv.z; }
  }
  cat.yaw = Math.atan2(dx, dz);
  cat.dodge = { vx: dx * 7.2, vz: dz * 7.2, t: 0.28, dur: 0.28 };
  cat.dodgeCd = 2.0;
  cat.dodgeT = 0.45;
  if (cat.grounded) { cat.vy = 2.8; cat.grounded = false; }
  try { playAnim('jump'); sfx.swoosh(); } catch (e) {}
  spawnHeart(cat.pos.x, cat.pos.y + 0.5, cat.pos.z, '💨');
  // Any catcher mid-grab right next to us whiffs and stumbles briefly!
  for (const c of CATCH.list) {
    if (c.state === 'grab' && Math.hypot(cat.pos.x - c.x, cat.pos.z - c.z) < 2.4) {
      c.state = 'stumble'; c.t = 1.6; personAnim(c.P, 'stumble');
      spawnHeart(c.x, 2.1, c.z, '💫'); mumble(0.06);
    }
  }
  return true;
}
dodgeBtn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); doDodge(); });
addEventListener('keydown', e => { if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyE') && !dodgeBtn.classList.contains('hidden')) doDodge(); });

function updateDodgeHud() {
  const chasing = started && playing && !cat.caught && !CATCH.held && !CATCH.inCage && actTap.classList.contains('hidden') &&
    CATCH.list.some(c => (c.state === 'sneak' || c.state === 'grab') && Math.hypot(cat.pos.x - c.x, cat.pos.z - c.z) < 12);
  dodgeBtn.classList.toggle('hidden', !chasing);
  if (!chasing) return;
  const cd = cat.dodgeCd || 0;
  dodgeBtn.classList.toggle('cd', cd > 0);
  const cdEl = dodgeBtn.querySelector('.dbCd');
  if (cdEl) {
    cdEl.classList.toggle('hidden', cd <= 0);
    if (cd > 0) cdEl.textContent = Math.ceil(cd);
  }
}

// Asphalt road network: Main Street (z = -13), Animal Control Ave (x = 126), North Road & Drop-Off Bay (z = -84)
const ROAD_NODES = {
  mainW: [-22, -13],
  main1: [18, -13],
  main2: [58, -13],
  mainTown: [93, -13],
  cornerSE: [126, -13],
  aveMid: [126, -50],
  cornerNE: [126, -84],
  dropOff: [112, -84],
};

function nearestRoadPoint(x, z) {
  // Segment 1: Main Street z = -13, x in [-22, 126]
  const s1x = Math.max(-22, Math.min(126, x)), s1z = -13, d1 = Math.hypot(x - s1x, z - s1z);
  // Segment 2: Animal Control Ave x = 126, z in [-84, -13]
  const s2x = 126, s2z = Math.max(-84, Math.min(-13, z)), d2 = Math.hypot(x - s2x, z - s2z);
  // Segment 3: North Road z = -84, x in [106, 126]
  const s3x = Math.max(106, Math.min(126, x)), s3z = -84, d3 = Math.hypot(x - s3x, z - s3z);
  if (d1 <= d2 && d1 <= d3) return { x: s1x, z: s1z, seg: 'main' };
  if (d2 <= d3) return { x: s2x, z: s2z, seg: 'ave' };
  return { x: s3x, z: s3z, seg: 'north' };
}

function buildRoadPath(x0, z0, x1, z1) {
  const a = nearestRoadPoint(x0, z0), b = nearestRoadPoint(x1, z1);
  const pts = [];
  const push = (px, pz) => {
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(px - last[0], pz - last[1]) > 0.6) pts.push([px, pz]);
  };
  // Snap onto current road segment if slightly off
  if (Math.hypot(x0 - a.x, z0 - a.z) > 0.8) push(a.x, a.z);
  const order = { main: 0, ave: 1, north: 2 };
  if (a.seg === b.seg) {
    push(b.x, b.z);
  } else if (order[a.seg] < order[b.seg]) {
    if (a.seg === 'main') push(126, -13);
    if (a.seg === 'main' || (a.seg === 'ave' && a.z > -50)) {
      if (b.seg === 'north' || b.z < -50) push(126, -50);
    }
    if (b.seg === 'north') push(126, -84);
    push(b.x, b.z);
  } else {
    if (a.seg === 'north') push(126, -84);
    if (a.seg === 'north' || (a.seg === 'ave' && a.z < -50)) {
      if (b.seg === 'main' || b.z > -50) push(126, -50);
    }
    if (b.seg === 'main') push(126, -13);
    push(b.x, b.z);
  }
  return pts;
}

// ---------- separate cages: strictly ONE animal per cage ----------
function cageBusy(k) {
  if (!k) return true;
  if (k.rid && !k.rescued) return true;
  if (k.occupant) return true;
  if (k.captive) return true;
  if (CATCH.inCage === k) return true;
  try { if (typeof MP !== 'undefined' && MP && MP.enabled && MP.remoteInCage(k.i)) return true; } catch (e) {}
  return false;
}
// nearest empty cage to the front door (never one that already holds an animal)
function freeCage() {
  makeHideout();
  const free = HIDE.cages.filter(k => !cageBusy(k));
  if (!free.length) return null;
  free.sort((a, b) => (a.row - b.row) || (Math.abs(a.x - HIDE.x) - Math.abs(b.x - HIDE.x)));
  return free[0];
}
function makeHideoutSafe() { try { makeHideout(); } catch (e) {} }

// Shared realistic 5-spoke spinning wheel assembly (dark rubber tire + dark-silver alloy spokes, optional steering pivot)
function makeSpinWheel(r = 0.36, w = 0.24, steer = false) {
  const pivot = new THREE.Group();
  const spin = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: '#22252c', roughness: 0.88, metalness: 0.05 });
  const barrelMat = new THREE.MeshStandardMaterial({ color: '#2d333e', roughness: 0.55, metalness: 0.35 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#7a8494', roughness: 0.38, metalness: 0.55 });
  const spokeMat = new THREE.MeshStandardMaterial({ color: '#b8c2d0', roughness: 0.32, metalness: 0.62 });
  const capMat = new THREE.MeshStandardMaterial({ color: '#3d4554', roughness: 0.4, metalness: 0.55 });
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 20), tireMat);
  tire.rotation.z = Math.PI / 2; tire.castShadow = true; spin.add(tire);
  const rimLip = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.68, r * 0.68, w + 0.004, 18), rimMat);
  rimLip.rotation.z = Math.PI / 2; spin.add(rimLip);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.61, r * 0.61, w + 0.008, 16), barrelMat);
  barrel.rotation.z = Math.PI / 2; spin.add(barrel);
  for (let k = 0; k < 5; k++) {
    const a = (k * Math.PI * 2) / 5;
    const sp = new THREE.Mesh(new THREE.BoxGeometry(w + 0.014, r * 0.54, r * 0.13), spokeMat);
    sp.position.set(0, Math.cos(a) * r * 0.34, Math.sin(a) * r * 0.34);
    sp.rotation.x = a;
    spin.add(sp);
  }
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.17, r * 0.17, w + 0.016, 12), capMat);
  cap.rotation.z = Math.PI / 2; spin.add(cap);
  if (steer) spin.userData.steerPivot = pivot;
  pivot.add(spin);
  return { pivot, spin };
}

// Flush-fit 4 spinning 5-spoke wheels onto models/van.glb (exact decoded GLB wheel well coordinates)
function attachVanWheels(v) {
  if (!v) return [];
  if (v.userData.wheelGroup) v.remove(v.userData.wheelGroup);
  const wg = new THREE.Group();
  const spins = [];
  const r = 0.36, w = 0.24;
  // Exact per-wheel X/Z matched to van.glb's 4 wheel wells (outer tire face sits ~1.8 cm outside baked tire, flush & zero z-fighting)
  const specs = [
    [-0.94,  r,  1.37, true],   // FL
    [ 0.885, r,  1.35, true],   // FR
    [-0.85,  r, -1.45, false],  // RL
    [ 0.835, r, -1.45, false],  // RR
  ];
  for (const [wx, wy, wz, steer] of specs) {
    const wh = makeSpinWheel(r, w, steer);
    wh.pivot.position.set(wx, wy, wz);
    wg.add(wh.pivot);
    spins.push(wh.spin);
  }
  v.add(wg);
  v.userData.wheelGroup = wg;
  v.userData.wheels = spins;
  v.userData.wheelR = r;
  return spins;
}

function spinVehicleWheels(obj, dist, steerAng = 0, dt = 0.016) {
  const wl = obj && obj.userData && obj.userData.wheels;
  if (!wl || !wl.length) return;
  const r = (obj.userData && obj.userData.wheelR) || 0.36;
  const spin = Math.abs(dist) > 1e-4 ? (dist / r) : 0;
  const st = Math.max(-0.36, Math.min(0.36, steerAng || 0));
  const sa = Math.min(1, dt * 10);
  for (const w of wl) {
    if (!w || !w.rotation) continue;
    if (spin) w.rotation.x += spin;
    const sp = w.userData && w.userData.steerPivot;
    if (sp) sp.rotation.y += (st - sp.rotation.y) * sa;
  }
}

function makeHideout() {
  if (HIDE.made) return; HIDE.made = true;
  const ac = W.animalControl;
  if (ac) { HIDE.x = ac.x; HIDE.z = ac.z; HIDE.w = ac.w; HIDE.d = ac.d; HIDE.bldg = ac.b; }
  const g = new THREE.Group(), { x, z, w, d } = HIDE, trim = primMat('#5b7da8');

  // Static backup Animal Control van parked neatly in the marked asphalt parking spot at (101.5, -84)
  const vx = ac ? ac.vanPark.x : 101.5, vz = ac ? ac.vanPark.z : -84;
  const v = new THREE.Group(), vph = new THREE.Group();
  const vb = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.6, 4.2), primMat('#f4f6f8')); vb.position.y = 1.15; vph.add(vb);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.7, 1.0), new THREE.MeshPhysicalMaterial({ color: '#9fd0ff', roughness: 0.1 })); cab.position.set(0, 1.55, 1.7); vph.add(cab);
  const vs = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.22, 4.22), trim); vs.position.y = 1.0; vph.add(vs);
  const vanWheels = [];
  for (const [sx, sz] of [[-1, -1.45], [1, -1.45], [-1, 1.36], [1, 1.36]]) {
    const wh = makeSpinWheel(0.36, 0.24, sz > 0);
    wh.pivot.position.set(sx * 0.9, 0.36, sz);
    vph.add(wh.pivot);
    vanWheels.push(wh.spin);
  }
  v.userData.wheels = vanWheels; v.userData.wheelR = 0.36;
  v.add(vph); v.position.set(vx, 0, vz); v.rotation.y = Math.PI / 2; g.add(v);
  if (ACT_MODELS.van && ACT_MODELS.van.glb) actGlb(ACT_MODELS.van.glb).then(gl => {
    const vm = gl.scene.clone(true);
    const bb = new THREE.Box3().setFromObject(vm), sz = bb.getSize(new THREE.Vector3()), sc = 4.6 / Math.max(0.01, sz.x, sz.z);
    if (sz.x > sz.z) vm.rotation.y = Math.PI / 2;
    vm.scale.setScalar(sc); vm.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(vm);
    vm.position.set(-(b2.min.x + b2.max.x) * 0.5, -b2.min.y, -(b2.min.z + b2.max.z) * 0.5);
    vm.traverse(n => {
      if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; n.frustumCulled = false; }
    });
    v.remove(vph); v.add(vm); v.userData.loaded = true;
    attachVanWheels(v);
  }).catch(() => {});
  if (W.addSolid) HIDE.vanSolid = W.addSolid(vx - 2.4, vx + 2.4, vz - 1.15, vz + 1.15, 2.2);   // kept so the playable catcher can drive this van
  HIDE.vanSolidH = 2.2;
  HIDE.van = v;

  // 15 separate kennel cages in 3 rows of 5 inside the (deeper) enterable Animal Control Center: every cat/animal gets its OWN cage.
  // Wide aisles: ~2.95 m between rows, ~1.3 m between cages, open walk from the front door.
  const bars = primMat('#9aa4ad', { metalness: 0.5, roughness: 0.4 });
  const cageXs = [x - 4.7, x - 2.35, x, x + 2.35, x + 4.7];
  const cageZs = [-97.3, -101.3, -105.3];
  const slots = [];
  cageZs.forEach((cz, ri) => cageXs.forEach(cx => slots.push([cx, cz, ri])));
  slots.forEach(([cx, cz, ri], i) => {
    const rid = i === 10 ? 'ginger' : i === 12 ? 'shadow' : i === 14 ? 'snowy' : null;   // the 3 rescue cats wait in their own cages in the back row
    const c = new THREE.Group(); c.position.set(cx, 0.035, cz);
    const S = 1.05, Hc = 1.0;
    const base = new THREE.Mesh(new THREE.BoxGeometry(S, 0.06, S), primMat('#7d8790')); base.position.y = 0.03; c.add(base);
    const top = new THREE.Mesh(new THREE.BoxGeometry(S, 0.05, S), bars); top.position.y = Hc; c.add(top);
    for (let k = 0; k <= 5; k++) { const u = -S / 2 + k * S / 5; for (const [bx, bz] of [[u, -S / 2], [-S / 2, u], [S / 2, u]]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, Hc, 5), bars); b.position.set(bx, Hc / 2, bz); c.add(b); } }
    const doorG = new THREE.Group(); doorG.position.set(-S / 2, 0, S / 2); for (let k = 0; k <= 5; k++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, Hc, 5), bars); b.position.set(k * S / 5, Hc / 2, 0); doorG.add(b); } const lock = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.06), primMat('#ffd23f')); lock.position.set(S - 0.08, 0.52, 0.04); doorG.add(lock); c.add(doorG);
    g.add(c);
    const solid = W.addSolid ? W.addSolid(cx - S / 2, cx + S / 2, cz - S / 2, cz + S / 2, Hc) : null;
    const cage = { i, x: cx, z: cz, row: ri, rid, obj: c, door: doorG, open: 0, opening: false, solid, pet: null, occupant: null, rescued: rid ? (save.rescued || []).includes(rid) : false };
    HIDE.cages.push(cage);
    if (rid && !cage.rescued) buildBody(rid).then(b => { const ag = makeAgent(new THREE.Vector3(cx, 0.09, cz)); Object.assign(ag, b); ag.root = new THREE.Group(); ag.root.add(b.model); ag.root.position.set(cx, 0.09, cz); ag.root.rotation.y = 0; ag.root.scale.setScalar(0.66); scene.add(ag.root); try { playAnimOn(ag, 'idle'); } catch (e) {} cage.pet = ag; }).catch(() => {});
  });
  scene.add(g); HIDE.g = g;

  // Friendly female office catcher stationed inside at the front-right check-in area
  if (!HIDE.guard) {
    const gP = makePerson('catcher_guard', 0), gBar = hpBar(); gBar.position.y = 2.1; gP.root.add(gBar);
    const gx = ac ? ac.guardSpot.x : (x + 4.2), gz = ac ? ac.guardSpot.z : (z + 1.5);
    const gc = { P: gP, x: gx, z: gz, hx: gx, hz: gz, yaw: Math.PI, hp: 100, state: 'guard', t: 0, bar: gBar, carrier: null, role: 'guard', chaseT: 0 };
    gP.root.position.set(gx, 0.035, gz); HIDE.guard = gc; CATCH.list.push(gc);
  }
  const hp = W.places.find(p => p.id === 'hideout');
  if (hp) { hp.label = 'Animal Control'; hp.x = x; hp.z = z + d / 2 + 3.2; }
  else W.places.push({ id: 'hideout', icon: '🚐', label: 'Animal Control', x, z: z + d / 2 + 3.2, area: 'town' });
  try { buildMap(); } catch (e) {}
}
function catHidden() { return (W.props || []).some(p => p.kind === 'hide' && Math.hypot(p.x - cat.pos.x, p.z - cat.pos.z) < 0.4); }
function catchersAllowed() { return save.catchers !== false && started && playing && outdoorsNow() && !HS.on && !TAG.on && !(W.course && W.course.on) && !FISH.on && !DECO.carry; }

function spawnCatcher() {
  // NPC Animal Catchers always start at the Animal Control Center (outside its front door / drop-off bay),
  // never next to the cats' house. They then head out toward the animals on patrol.
  const spots = [[HIDE.x, HIDE.z + HIDE.d / 2 + 2.2], [HIDE.x - 3, HIDE.z + HIDE.d / 2 + 3], [HIDE.x + 3, HIDE.z + HIDE.d / 2 + 3], [HIDE.x - 6, HIDE.z + HIDE.d / 2 + 2], [HIDE.x + 5, HIDE.z + HIDE.d / 2 + 5], [101.5, -82]];
  for (let i = 0; i < spots.length + 12; i++) {
    let x, z;
    if (i < spots.length) { [x, z] = spots[i]; if (!freeAt(x, z, 0.55) || W.inBuilding(x, z)) continue; }
    else { const a = Math.random() * Math.PI * 2, d = 3 + Math.random() * 6; x = HIDE.x + Math.sin(a) * d; z = HIDE.z + HIDE.d / 2 + 3 + Math.cos(a) * d * 0.6; if (!freeAt(x, z, 0.55) || W.inBuilding(x, z) || W.inHome(x, z)) continue; }
    const patrolN = CATCH.patrolSeq++;
    const slot = patrolN % 2 === 0 ? 'catcher' : 'catcher_patrol2';
    const P = makePerson(slot, patrolN);
    const bar = hpBar(); bar.position.y = 2.15; P.root.add(bar);
    const cue = emojiSprite('🚐', 0.55); cue.position.y = 2.55; P.root.add(cue);
    const c = { P, x, z, yaw: Math.atan2(cat.pos.x - x, cat.pos.z - z), hp: 100, state: 'sneak', t: 0, chaseT: 0, bar, cue, carrier: null, role: 'patrol', fromHQ: true, hqT: 0 };
    P.root.position.set(x, groundY(x, z), z); CATCH.list.push(c);
    if (!CATCH.warned || Math.random() < 0.5) { CATCH.warned = true; setTimeout(() => { actSay('Uh oh! A catcher! Run!'); }, 600); }
    actNarr('Catchers'); return c;
  }
  return null;
}

// pet carrier held UP in front of the catcher's hands/chest while walking (local: +z = forward)
const CARRY_HOLD_Y = 0.88, CARRY_HOLD_Z = 0.46;
// Playable Animal Catcher holds the pet carrier closer to the chest so both hands grip its sides (not floating out front)
const PC_CARRY_HOLD_Y = 0.86, PC_CARRY_HOLD_Z = 0.34;
function makeCarrier() {
  const g = new THREE.Group(), ph = new THREE.Group(), m = primMat('#8fb6d8'), bars = primMat('#ffffff');
  const L = 0.95, Hh = 0.62, D = 0.62;
  const box = (sx, sy, sz, px, py, pz, mm) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mm); b.position.set(px, py, pz); ph.add(b); };
  box(L, 0.05, D, 0, 0, 0, m); box(L, 0.05, D, 0, Hh, 0, m); box(L, Hh, 0.04, 0, Hh / 2, -D / 2, m); box(0.04, Hh, D, -L / 2, Hh / 2, 0, m);
  for (let k = 0; k <= 5; k++) box(0.02, Hh, 0.02, L / 2, Hh / 2, -D / 2 + k * D / 5, bars);
  ph.traverse(n => { if (n.isMesh) n.castShadow = true; }); g.add(ph);
  const S = ACT_MODELS.carrier;
  if (S && S.glb) actGlb(S.glb).then(gl => {
    const cm = gl.scene.clone(true);
    const bb = new THREE.Box3().setFromObject(cm), sz = bb.getSize(new THREE.Vector3()), sc = L / Math.max(0.01, sz.x, sz.z);
    cm.scale.setScalar(sc); cm.position.set(-(bb.min.x + bb.max.x) * 0.5 * sc, -bb.min.y * sc, -(bb.min.z + bb.max.z) * 0.5 * sc);
    cm.traverse(n => { if (n.isMesh) { n.castShadow = true; n.frustumCulled = false; } });
    g.remove(ph); g.add(cm); g.userData.loaded = true;
  }).catch(() => {});
  return g;
}

// ---- Mid-carry rescue: bop a catcher who is carrying a captured sister / roaming animal to free it ----
const RESCUE_SWAT_REACH = 2.9;     // generous, frustration-free claw reach for a catcher carrying an animal
const RESCUE_IMMUNE_SECS = 11;     // freed animal can't be re-grabbed for a bit
function catcherCarryingAnimal(c) { return !!c && c.state === 'npcCarry' && !!c.prey && c.prey.state === 'carried' && c.prey.by === c; }
function catcherRescueAnchor(c) {
  const R = c.npcRide;
  if (R && R.phase === 'drive' && typeof VAN_PATROL !== 'undefined' && VAN_PATROL.obj) return { x: VAN_PATROL.x, z: VAN_PATROL.z, inVan: true };
  return { x: c.x, z: c.z, inVan: false };
}
function rescueDropSpot(c) {
  const A = catcherRescueAnchor(c);
  const ok = (x, z) => freeAt(x, z, 0.35) && !roamOtherBuilding(x, z) && !W.inHome(x, z) && !inTreehouseKeepOut(x, z) && W.areaOf(x, z) !== 'lake'
    && !(typeof VAN_PATROL !== 'undefined' && VAN_PATROL.obj && VAN_PATROL.obj.visible && Math.hypot(x - VAN_PATROL.x, z - VAN_PATROL.z) < 2.6);
  // prefer the side toward the rescuing player, then all around
  const toP = Math.atan2(cat.pos.x - A.x, cat.pos.z - A.z);
  for (const r of [1.25, 1.7, 2.2, 2.8]) for (const da of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6, Math.PI]) {
    const an = toP + da, x = A.x + Math.sin(an) * r, z = A.z + Math.cos(an) * r;
    if (ok(x, z)) return [x, z];
  }
  const f = nearestFree(A.x, A.z, 0, 0.35, null);
  if (f && !roamOtherBuilding(f.x, f.z)) return [f.x, f.z];
  return [A.x, A.z];
}
function rescueCarriedAnimal(c, byPlayer = true) {
  const a = c.prey; if (!a || a.state !== 'carried') return false;
  const A = catcherRescueAnchor(c);
  if (a.cage && a.cage.occupant === a.key) a.cage.occupant = null;
  a.cage = null; a.by = null;
  a.state = a.sister ? 'roam' : 'happy'; a.happyT = 1.8;
  a.immuneT = RESCUE_IMMUNE_SECS;
  if (a.sister && a.n) { a.n.acHeld = false; a.n.task = null; }
  const [rx, rz] = rescueDropSpot(c);
  setAnimalPos(a, rx, rz, 0);
  animalVisible(a, true);
  if (a.sister && a.n) { a.n.pos.y = groundY(rx, rz); if (a.n.root) a.n.root.position.copy(a.n.pos); }
  else if (a.ag) { a.ag.root.position.y = groundY(rx, rz); a.wait = 0.8; a.exitAC = inAnimalControl(rx, rz); a.fleeSpotT = 0; }
  animalFace(a, Math.atan2(cat.pos.x - rx, cat.pos.z - rz));
  animalAnim(a, 'cute');
  if (!a.sister) { const sp = roamPickSpot(rx, rz); a.tx = sp[0]; a.tz = sp[1]; }
  // catcher steps back out of the van if the rescue happened mid-drive
  if (A.inVan) {
    c.x = A.x - Math.cos(VAN_PATROL.yaw) * 2.4; c.z = A.z + Math.sin(VAN_PATROL.yaw) * 2.4;
    if (!freeAt(c.x, c.z, 0.4)) { c.x = A.x + Math.cos(VAN_PATROL.yaw) * 2.4; c.z = A.z - Math.sin(VAN_PATROL.yaw) * 2.4; }
  }
  if (c.P && c.P.root) { c.P.root.visible = true; c.P.root.position.set(c.x, groundY(c.x, c.z), c.z); }
  if (typeof VAN_PATROL !== 'undefined' && VAN_PATROL.carrier === c) { VAN_PATROL.carrier = null; VAN_PATROL.state = 'drive'; VAN_PATROL.cd = 16; }
  if (c.carrier) { const cr = c.carrier; c.P.root.remove(cr); cr.position.set(c.x + Math.sin(c.yaw + 1.4) * 0.8, 0, c.z + Math.cos(c.yaw + 1.4) * 0.8); scene.add(cr); setTimeout(() => scene.remove(cr), 4000); c.carrier = null; }
  c.prey = null; c.path = null; c.npcRide = null; c.distractT = 0; c.chaseT = 0;
  c.state = 'stumble'; c.t = 3.4; personAnim(c.P, 'stumble');
  spawnHeart(c.x, 2.25, c.z, '💫'); spawnHeart(c.x + 0.35, 2.7, c.z, '💫');
  try { headBubble({ pos: c.P.root.position }, '💫', 'Whoa!', 2.6); } catch (e) {}
  spawnHeart(rx, 1.1, rz, '💖'); spawnHeart(rx + 0.35, 1.45, rz, '✨'); spawnHeart(rx - 0.3, 1.4, rz, '💖');
  try { headBubble(a.sister && a.n ? a.n : a.ag, '💖', 'Free!', 2.6); } catch (e) {}
  try { sfx.fanfare(); } catch (e) {}
  if (byPlayer) {
    try { worldCoin(15, rx, 0.6, rz); } catch (e) {}
    save.actXp = (save.actXp || 0) + 3; persist();
    chip('💖 Rescue! You freed ' + a.name + ' from the catcher! +15 🪙');
    try { dq('rescue'); } catch (e) {}
  }
  return true;
}
// Meow distraction ("attract"): a meow near a catcher chasing/carrying another animal makes it stop and look at you
function meowDistractCatchers() {
  if (!started || !playing || cat.caught || CATCH.held || CATCH.inCage) return 0;
  let n = 0;
  for (const c of CATCH.list) {
    if (!c.P || !c.P.root) continue;
    const A = catcherRescueAnchor(c);
    const d = Math.hypot(cat.pos.x - A.x, cat.pos.z - A.z);
    if (c.state === 'npcChase' && c.prey && d < 9.5) {
      c.distractT = 2.8; c.chaseT = Math.max(0, (c.chaseT || 0) - 2.5);
      c.yaw = Math.atan2(cat.pos.x - c.x, cat.pos.z - c.z);
      spawnHeart(c.x, 2.3, c.z, '❓'); try { headBubble({ pos: c.P.root.position }, '❓', 'Huh?', 2.2); } catch (e) {}
      n++;
    } else if (catcherCarryingAnimal(c) && d < 9.5) {
      c.distractT = d < 4.5 ? 3.2 : 2.2;
      if (!A.inVan) c.yaw = Math.atan2(cat.pos.x - c.x, cat.pos.z - c.z);
      spawnHeart(A.x, A.inVan ? 3.0 : 2.3, A.z, '❓'); if (!A.inVan) try { headBubble({ pos: c.P.root.position }, '❓', 'Huh?!', 2.4); } catch (e) {}
      if (d < 4.5) chip('❓ The catcher stopped to look at you — swat 🐾 to free ' + (c.prey.name || 'the animal') + '!');
      n++;
    }
  }
  return n;
}

function swatCatcher(c, by = cat) {
  if (c.state === 'flee' || c.state === 'leave' || c.state === 'exitCenter') return false;
  if (by === cat && acsFollower()) {
    acsEnsureNid(c);
    acsSendAct({ k: 'bop', c: c.nid });
  }
  if (catcherCarryingAnimal(c)) {
    if (by === cat) dq('swat');
    rescueCarriedAnimal(c, by === cat);
    c.hp = Math.max(0, c.hp - 25); c.bar.userData.set(c.hp / 100);
    mumble(0.07); try { sfx.boing(); } catch (e) {}
    return true;
  }
  c.hp = Math.max(0, c.hp - 25); c.bar.userData.set(c.hp / 100);
  const a = Math.atan2(c.x - by.pos.x, c.z - by.pos.z), nx = c.x + Math.sin(a) * 0.8, nz = c.z + Math.cos(a) * 0.8; if (freeAt(nx, nz, 0.4)) { c.x = nx; c.z = nz; }
  spawnHeart(c.x, 2.0, c.z, '💫'); mumble(0.07); try { sfx.boing(); } catch (e) {}
  if (by === cat) dq('swat');
  if (c.hp <= 0) catcherDizzy(c); else { c.state = 'stumble'; c.t = 1.2; personAnim(c.P, 'stumble'); }
  return true;
}

function catcherDizzy(c) {
  if (c.prey && c.prey.state === 'carried') {
    const a = c.prey;
    if (a.cage && a.cage.occupant === a.key) a.cage.occupant = null;
    a.cage = null; a.state = 'roam'; a.by = null; a.immuneT = RESCUE_IMMUNE_SECS;
    if (a.sister && a.n) a.n.acHeld = false;
    let rx = c.x, rz = c.z;
    if (!freeAt(rx, rz, 0.3) || W.inHome(rx, rz)) { const f = nearestFree(rx, rz, 0, 0.3, null); if (f) { rx = f.x; rz = f.z; } }
    setAnimalPos(a, rx, rz); animalVisible(a, true);
    c.prey = null; c.path = null; c.npcRide = null;
  }
  if (VAN_PATROL.carrier === c) { VAN_PATROL.carrier = null; VAN_PATROL.state = 'drive'; VAN_PATROL.cd = 16; }
  c.state = 'flee'; c.t = 6; personAnim(c.P, 'stumble');
  if (c.carrier) { const cr = c.carrier; c.P.root.remove(cr); cr.position.set(c.x + Math.sin(c.yaw) * 0.7, 0, c.z + Math.cos(c.yaw) * 0.7); scene.add(cr); setTimeout(() => scene.remove(cr), 4000); c.carrier = null; }
  if (CATCH.held === c) freeCat('drop');
  worldCoin(10, c.x, 1.2, c.z); spawnHeart(c.x, 2.3, c.z, '⭐');
}

function freeCat(how) {
  try { if (acsOnline() && CATCH.held) { if (acsIsHost()) delete ACS.caught[MP.pid]; else acsSendAct({ k: 'freed' }); } } catch (e) {}
  const c = CATCH.held; CATCH.held = null; CATCH.ride = null; cat.caught = false; CATCH.wig = 0; hideTap(); unchip();
  if (CATCH.reservedCage) { if (CATCH.reservedCage.occupant === 'player') CATCH.reservedCage.occupant = null; CATCH.reservedCage = null; }
  if (W.animalControl && W.animalControl.b) W.animalControl.b.forceOpen = false;
  if (c && how === 'wiggle') {
    if (c.carrier) { const cr = c.carrier; c.P.root.remove(cr); cr.position.set(c.x + Math.sin(c.yaw) * 0.7, 0, c.z + Math.cos(c.yaw) * 0.7); scene.add(cr); setTimeout(() => scene.remove(cr), 3500); c.carrier = null; }
    c.state = 'stumble'; c.t = 2.2; c.chaseT = 0; personAnim(c.P, 'stumble');
    spawnHeart(c.x, 2.2, c.z, '💫'); mumble(0.07);
    if (VAN_PATROL.carrier === c || VAN_PATROL.state === 'loading' || VAN_PATROL.state === 'approach') {
      if (VAN_PATROL.carrier === c) VAN_PATROL.carrier = null;
      VAN_PATROL.state = VAN_PATROL.officer === c ? 'stopped' : 'drive';
      VAN_PATROL.cd = 16;
    }
  } else if (c && how !== 'drop') {
    catcherDizzy(c); return;
  }
  const a = cat.yaw;
  let x = cat.pos.x + Math.sin(a + Math.PI / 2) * 1.4, z = cat.pos.z + Math.cos(a + Math.PI / 2) * 1.4;
  if (!freeAt(x, z)) { const f = nearestFree(cat.pos.x, cat.pos.z, 0, cat.radius, cat); if (f) { x = f.x; z = f.z; } }
  cat.pos.set(x, groundY(x, z), z); cat.vy = 3.0; cat.grounded = false; cat.dodgeT = 0.8;
  if (cat.root) { cat.root.visible = true; cat.root.position.copy(cat.pos); cat.root.rotation.y = cat.yaw; }
  if (cat.model && !(window.__pc && window.__pc.on) && !(window.__pol && window.__pol.on)) cat.model.visible = true;
  spawnHeart(x, 1.1, z, '💖'); try { sfx.fanfare(); } catch (e) {} actNarr('Rescued!');
}

function wiggleTap() {
  if (!CATCH.held || (CATCH.ride && CATCH.ride.phase !== 'struggle')) return;
  const tapsNeeded = Math.min(10, 6 + Math.floor(playerLevel() / 3));
  CATCH.wig = Math.min(1, CATCH.wig + 1 / tapsNeeded);
  try { tone(540 + CATCH.wig * 360, 0.07, 'triangle', 0.08, 110); } catch (e) {}
  spawnHeart(cat.pos.x, cat.pos.y + 0.7, cat.pos.z, '🐾');
  chip('🐾 <span class="wig"><i style="width:' + Math.round(CATCH.wig * 100) + '%"></i></span>');
  if (CATCH.wig >= 1) { const wasFollower = acsFollower(); freeCat('wiggle'); if (wasFollower) acsSendAct({ k: 'release', how: 'wiggle' }); try { rwEvent('escape'); } catch (e) {} }
}

function hasEscapeKey() { return playerLevel() >= ESCAPE_KEY_LVL; }
function escapeKeyTap() {
  if (!hasEscapeKey() || !CATCH.inCage) return;
  CATCH.wig = Math.min(1, CATCH.wig + 0.34);
  try { tone(780 + CATCH.wig * 320, 0.08, 'triangle', 0.08, 120); } catch (e) {}
  spawnHeart(cat.pos.x, cat.pos.y + 0.8, cat.pos.z, '🗝️');
  chip('🗝️ <span class="wig"><i style="width:' + Math.round(CATCH.wig * 100) + '%"></i></span>');
  if (CATCH.wig >= 1) openCage(CATCH.inCage, true);
}

// where a rescuer who wasn't roaming in the world starts: her own home (sisters' house / the house picked for other animals)
function rescuerHomeSpot(id) {
  try {
    const g = groupOf(id);
    if (g && g.spawn === 'home') return { x: 0.5, z: 1.5 };
    const pl = W.placeById && W.placeById((ANIMALS[id] && ANIMALS[id].spawn) || 'park');
    if (pl) return { x: pl.x, z: pl.z };
  } catch (e) {}
  return { x: 0.5, z: 1.5 };
}
let rescuerSwitching = false;
async function switchToRescuer(preferredId = null) {
  if (rescuerSwitching) return;
  const cage = CATCH.inCage; if (!cage) return;
  const captiveId = activeId;
  const grp = groupOf && groupOf();
  let resId = null, resNpc = null;

  if (grp) {
    // Only pick a sister who is FREE (not already in a cage or being carried)
    const freeSis = grp.members.filter(id => {
      if (id === captiveId || isCaptiveInAnyCage(id)) return false;
      const n = npcs.find(x => x.id === id);
      return n ? !n.acHeld : false;
    });
    if (preferredId && freeSis.includes(preferredId)) resId = preferredId;
    else if (freeSis.length) resId = freeSis[0];
    if (!resId) {
      // Every sister is already captured -> break out of the cage instead of cloning a captured sister back home!
      openCage(cage, true);
      chip('🐾 You wiggled the latch open!');
      return;
    }
    resNpc = npcs.find(x => x.id === resId) || null;
  } else {
    const cand = (preferredId && preferredId !== captiveId) ? preferredId : (captiveId === 'kitten' ? 'puppy' : 'kitten');
    if (isCaptiveInAnyCage(cand)) {
      openCage(cage, true);
      chip('🐾 You wiggled the latch open!');
      return;
    }
    resId = cand;
  }

  rescuerSwitching = true;
  try {
    CATCH.inCage = null; cat.caught = false; hideTap(); unchip();
    CATCH.captive = { id: captiveId, cage }; cage.occupant = captiveId; cage.captive = captiveId;
    // Defensive: ensure no stray NPC copy of captiveId exists in the world
    for (let i = npcs.length - 1; i >= 0; i--) {
      if (npcs[i].id === captiveId) { scene.remove(npcs[i].root); npcs.splice(i, 1); }
    }
    if (typeof ROAM !== 'undefined' && ROAM.sisters) ROAM.sisters = ROAM.sisters.filter(s => s.n && npcs.includes(s.n));
    // Place the single captive visual inside this cage (removing any stale pet mesh first)
    if (cage.pet && cage.pet.root) { scene.remove(cage.pet.root); cage.pet = null; }
    try {
      const b = await buildBody(captiveId);
      const ag = makeAgent(new THREE.Vector3(cage.x, 0.09, cage.z)); Object.assign(ag, b);
      ag.root = new THREE.Group(); ag.root.add(b.model); ag.root.position.set(cage.x, 0.09, cage.z); ag.root.rotation.y = 0; ag.root.scale.setScalar(0.8);
      scene.add(ag.root); try { playAnimOn(ag, 'idle'); } catch (e) {}
      cage.pet = ag;
    } catch (e) {}

    // Swap directly into the free rescuer without spawning a temporary duplicate NPC of captiveId
    let targetPos = null, targetYaw = Math.PI;
    if (resNpc) {
      targetPos = resNpc.pos.clone(); targetYaw = resNpc.yaw;
      scene.remove(resNpc.root);
      const idx = npcs.indexOf(resNpc); if (idx >= 0) npcs.splice(idx, 1);
      if (typeof ROAM !== 'undefined' && ROAM.sisters) ROAM.sisters = ROAM.sisters.filter(s => s.n !== resNpc);
    }
    await loadPlayer(resId);
    if (targetPos) {
      cat.pos.copy(targetPos); cat.yaw = targetYaw;
    } else {
      const hs = rescuerHomeSpot(resId);
      cat.pos.set(hs.x, groundY(hs.x, hs.z), hs.z); cat.yaw = Math.PI;
    }
    cat.vy = 0; cat.grounded = true;
    if (cat.root) { cat.root.position.copy(cat.pos); cat.root.rotation.y = cat.yaw; }
    // Hide any street-roaming copy of the new activeId (e.g. kitten/puppy)
    if (typeof ROAM !== 'undefined' && ROAM.list) {
      for (const r of ROAM.list) if (r.key === resId && r.state !== 'caged' && r.state !== 'carried' && r.ag && r.ag.root) r.ag.root.visible = false;
    }
    try { updateCamera(0, true); updateStatus(); persist(); } catch (e) {}
    if (!CATCH.list.some(c => Math.hypot(c.x - HIDE.x, c.z - HIDE.z) < 12)) {
      const ac = W.animalControl;
      const P = makePerson('catcher_guard', 0); const bar = hpBar(); bar.position.y = 2.1; P.root.add(bar);
      const gx = ac ? ac.guardSpot.x : (HIDE.x + 4.2), gz = ac ? ac.guardSpot.z : (HIDE.z + 1.5);
      const gc = { P, x: gx, z: gz, hx: gx, hz: gz, yaw: Math.PI, hp: 100, state: 'guard', t: 0, chaseT: 0, bar, carrier: null, role: 'guard' };
      P.root.position.set(gc.x, 0.035, gc.z); CATCH.list.push(gc);
    }
    chip('🔓 ' + ANIMALS[captiveId].name); actNarr('Rescue');
    if (resId === 'lexie') actSay("I'll open the cage... you're free."); else if (resId === 'lavender') actSay('Swat him! Go, go, go!'); else actSay("Hold on! We're coming to save you!");
  } finally {
    rescuerSwitching = false;
  }
}

function catchPlayer(c) {
  if (CATCH.inCage) { if (CATCH.inCage.occupant === 'player') CATCH.inCage.occupant = null; CATCH.inCage = null; }
  try { makeHideout(); const rc = freeCage(); if (rc) rc.occupant = 'player'; CATCH.reservedCage = rc; } catch (e) {}
  CATCH.held = c; cat.caught = true; cat.dodge = null; c.state = 'carry'; c.t = 0; CATCH.carryT = 0; CATCH.wig = 0;
  c.carrier = makeCarrier(); c.carrier.position.set(0, 0.02, 0.85); c.carrier.rotation.y = Math.PI / 2; c.P.root.add(c.carrier);
  personAnim(c.P, 'grab'); mumble();
  dodgeBtn.classList.add('hidden');
  chip('🐾 <span class="wig"><i style="width:0%"></i></span>');
  showTap('🐾', wiggleTap, 'Tap fast!');
  setTimeout(() => { if (CATCH.held) actSay("Hold on! We're coming to save you!"); }, 1800);
}

function finishInCage(c, cage) {
  const usedVan = !!(CATCH.ride && CATCH.ride.useVan);
  CATCH.held = null; CATCH.ride = null;
  if (c) {
    if (c.carrier) { c.P.root.remove(c.carrier); c.carrier = null; }
    if (c.role === 'guard') {
      c.state = 'guard'; c.chaseT = 0;
    } else if (usedVan) {
      // Catcher visibly walks back out the front door to the parked van before the van drives away!
      c.state = 'exitCenter'; c.t = 0; c.exitStep = 0;
    } else {
      c.state = 'leave'; c.t = 6;
    }
  }
  if (CATCH.reservedCage && CATCH.reservedCage !== cage && CATCH.reservedCage.occupant === 'player') CATCH.reservedCage.occupant = null;
  CATCH.reservedCage = null;
  cage.occupant = 'player';
  cage.door.rotation.y = 0; cage.open = 0; cage.opening = false; CATCH.inCage = cage; CATCH.cageT = 0; CATCH.wig = 0;
  clearClampSides(cat);
  cat.pos.set(cage.x, 0.09, cage.z); cat.yaw = 0; cat.vy = 0; cat.grounded = true;
  if (cat.root) { cat.root.visible = true; cat.root.position.copy(cat.pos); cat.root.rotation.y = 0; }
  try { updateCamera(0, true); } catch (e) {}
  actNarr('Catcher Hideout');
  if (typeof MP !== 'undefined' && MP && MP.enabled) MP.sendCaged(cage.i);
  hideTap(); openMathLock(cage);
}

function toCage() {
  const c = CATCH.held; if (!c) return;
  makeHideout();
  const cage = (CATCH.reservedCage && CATCH.inCage !== CATCH.reservedCage ? CATCH.reservedCage : null) || freeCage() || HIDE.cages.find(k => CATCH.inCage !== k && !k.occupant) || HIDE.cages[HIDE.cages.length - 1];
  finishInCage(c, cage);
}

function openCage(cage, self) {
  if (cage.opening) return; cage.opening = true;
  try { sfx.pop(); } catch (e) {} actNarr('Open');
  if (CATCH.inCage === cage) {
    closeMathLock();
    clearClampSides(cat);
    CATCH.inCage = null; cat.caught = false; hideTap(); unchip(); if (cage.occupant === 'player') cage.occupant = null;
    try { if (typeof acsOnline === 'function' && acsOnline()) { if (!acsIsHost()) acsSendAct({ k: 'freed' }); else delete ACS.caught[MP.pid]; } } catch (e) {}
    setTimeout(() => { cat.pos.set(cage.x, 0.035, cage.z + 1.3); cat.yaw = 0; cat.vy = 0; cat.grounded = true; if (cat.root) { cat.root.visible = true; cat.root.position.copy(cat.pos); cat.root.rotation.y = 0; } if (cat.model && !(window.__pc && window.__pc.on) && !(window.__pol && window.__pol.on)) cat.model.visible = true; cage.opening = false; cage.open = 0; spawnHeart(cat.pos.x, 1, cat.pos.z, '💖'); try { sfx.fanfare(); } catch (e) {} actNarr('Rescued!'); try { if (typeof MP !== 'undefined' && MP && MP.enabled) MP.sendStateNow(); } catch (e) {} }, 500);
    return;
  }
  if (cageHasAnimal(cage)) { cage.opening = false; rescueAnimalFromCage(cage); return; }
  const mpRem = typeof MP !== 'undefined' && MP && MP.enabled ? MP.remoteInCage(cage.i) : null;
  if (mpRem) {
    MP.sendRescue(mpRem.pid, cage.i);
    save.actXp = (save.actXp || 0) + 2; persist(); dq('rescue');
    setTimeout(() => {
      cage.opening = false; cage.open = 0;
      spawnHeart(cage.x, 1.2, cage.z + 1, '💖'); try { sfx.fanfare(); } catch (e) {} actNarr('Rescued!');
    }, 500);
    return;
  }
  if (cage.captive) {
    const cid = cage.captive; cage.captive = null; cage.occupant = null;
    const remCap = HIDE.cages.find(k => k.captive);
    CATCH.captive = remCap ? { id: remCap.captive, cage: remCap } : null;
    unchip(); dq('rescue');
    save.actXp = (save.actXp || 0) + 2; persist();
    setTimeout(async () => {
      if (cage.pet) { scene.remove(cage.pet.root); cage.pet = null; }
      if (cid !== activeId && !npcs.some(n => n.id === cid) && groupOf && groupOf() && groupOf().members.includes(cid)) {
        await spawnNpc(cid, cage.x, cage.z + 1.3);
      }
      cage.opening = false; cage.open = 0;
      spawnHeart(cage.x, 1.2, cage.z + 1, '💖'); try { sfx.fanfare(); } catch (e) {} actNarr('Rescued!');
    }, 500);
    return;
  }
  if (cage.rid && !cage.rescued) {
    cage.rescued = true; save.rescued = save.rescued || []; if (!save.rescued.includes(cage.rid)) save.rescued.push(cage.rid); save.actXp = (save.actXp || 0) + 2; persist(); dq('rescue');
    setTimeout(() => { if (cage.pet) { cage.pet.free = 2.4; } spawnHeart(cage.x, 1.2, cage.z + 1, '🎉'); try { sfx.fanfare(); } catch (e) {} actNarr('New friend!'); try { buildPicker(); } catch (e) {} }, 500);
  }
}

function friendRescue(dt) {
  CATCH.cageT += dt;
}

// Solid wall & building check for catchers: NEVER clip through walls, fences, safe zones, or non-AC buildings
function catcherBlocked(x, z, r = 0.34, allowAC = false) {
  if (!freeAt(x, z, r)) return true;
  if (W.inHome(x, z) || inTreehouseKeepOut(x, z)) return true;
  const b = W.inBuilding ? W.inBuilding(x, z) : null;
  if (b) {
    const acB = W.animalControl && W.animalControl.b;
    if (b !== acB) return true;
    if (!allowAC) return true;
  }
  return false;
}
function catcherCanStep(x0, z0, x1, z1, r = 0.34, allowAC = false) {
  // Check endpoint AND midpoint so a catcher can never tunnel across a thin wall (T = 0.22 m)
  if (catcherBlocked(x1, z1, r, allowAC)) return false;
  const dist = Math.hypot(x1 - x0, z1 - z0);
  if (dist > 0.14) {
    if (catcherBlocked((x0 + x1) * 0.5, (z0 + z1) * 0.5, r, allowAC)) return false;
  }
  // Crossing Animal Control front wall plane (z = HIDE.z + HIDE.d/2): only through the open front doorway!
  const doorZ = HIDE.z + HIDE.d / 2;
  if ((z0 - doorZ) * (z1 - doorZ) <= 0 && Math.min(z0, z1) < doorZ + 0.35 && Math.max(z0, z1) > doorZ - 0.35) {
    const mx = (x0 + x1) * 0.5;
    if (Math.abs(mx - HIDE.x) < HIDE.w / 2 + 0.6 && Math.abs(mx - HIDE.x) > 1.12) return false;
  }
  return true;
}
function catcherPushOut(c, allowAC = false) {
  if (!c || (c.P && c.P.root && !c.P.root.visible)) return;
  const r = allowAC ? 0.24 : 0.32;
  if (!catcherBlocked(c.x, c.z, r, allowAC)) return;
  for (const rad of [0.25, 0.5, 0.85, 1.25, 1.8, 2.5, 3.4]) {
    for (let k = 0; k < 16; k++) {
      const an = (k / 16) * Math.PI * 2;
      const nx = c.x + Math.cos(an) * rad, nz = c.z + Math.sin(an) * rad;
      if (!catcherBlocked(nx, nz, r, allowAC)) { c.x = nx; c.z = nz; return; }
    }
  }
}
// Helper: move a catcher smoothly toward (tx, tz) while ALWAYS obeying solid walls and steering around corners
function stepCatcherToward(c, tx, tz, sp, dt, allowAC = false) {
  if (W.waterAt && W.waterAt(c.x, c.z)) sp *= 0.82;   // catchers wade a little slower too
  const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
  if (d < 0.05) return 0;
  const wantYaw = Math.atan2(dx, dz);
  const step = Math.min(sp * dt, d);
  const r = allowAC ? 0.26 : 0.34;
  // Direct step first
  const dnx = c.x + (dx / d) * step, dnz = c.z + (dz / d) * step;
  if (catcherCanStep(c.x, c.z, dnx, dnz, r, allowAC)) {
    c.x = dnx; c.z = dnz; c.yaw = wantYaw;
    c.steerHold = Math.max(0, (c.steerHold || 0) - dt);
    return Math.hypot(tx - c.x, tz - c.z);
  }
  // Steer around walls/corners cleanly using remembered preferred side to avoid oscillating
  const pref = (c.steerHold > 0 && c.steerDir) ? c.steerDir : 1;
  const mags = [0.38, 0.75, 1.15, 1.55, 1.95, 2.35];
  const angles = [];
  for (const m of mags) { angles.push(pref * m); angles.push(-pref * m); }
  for (const da of angles) {
    const a = wantYaw + da, nx = c.x + Math.sin(a) * step, nz = c.z + Math.cos(a) * step;
    if (catcherCanStep(c.x, c.z, nx, nz, r, allowAC)) {
      c.x = nx; c.z = nz; c.yaw = a;
      c.steerDir = Math.sign(da) || pref; c.steerHold = 0.65;
      return Math.hypot(tx - c.x, tz - c.z);
    }
  }
  // Pure axis-aligned wall slide (never penetrates wall)
  if (Math.abs(dx) > 0.05) {
    const sx = c.x + Math.sign(dx) * step * 0.85;
    if (catcherCanStep(c.x, c.z, sx, c.z, r, allowAC)) { c.x = sx; c.yaw = Math.atan2(Math.sign(dx), 0); return Math.hypot(tx - c.x, tz - c.z); }
  }
  if (Math.abs(dz) > 0.05) {
    const sz = c.z + Math.sign(dz) * step * 0.85;
    if (catcherCanStep(c.x, c.z, c.x, sz, r, allowAC)) { c.z = sz; c.yaw = Math.atan2(0, Math.sign(dz)); return Math.hypot(tx - c.x, tz - c.z); }
  }
  c.yaw = wantYaw;
  return d;
}

// ---------- smart catcher pathfinding (walkable grid + A* + line-of-sight smoothing) ----------
let CATCHER_NAV = null;
function catcherNav() {
  if (!CATCHER_NAV) CATCHER_NAV = createCatcherNav({
    cell: 1.0, bounds: { x0: -140, x1: 136, z0: -160, z1: 24 },
    blocked: (x, z, r, allowAC) => catcherBlocked(x, z, r, allowAC),
    canStep: (x0, z0, x1, z1, r, allowAC) => catcherCanStep(x0, z0, x1, z1, r, allowAC),
    stamp: () => (HIDE.made ? 1 : 0), // rebuild once the Animal Control cages/van solids exist
  });
  return CATCHER_NAV;
}
// Smart move toward (tx, tz): walks straight when the way is clear, otherwise follows a smoothed A* path around
// buildings, walls, trees, fences, ponds and objects. Returns remaining straight-line distance to the target.
function moveCatcherSmart(c, tx, tz, sp, dt, allowAC = false) {
  const dGoal = Math.hypot(tx - c.x, tz - c.z);
  if (dGoal < 0.05) return 0;
  const nav = catcherNav();
  const r = allowAC ? 0.26 : 0.34;
  let N = c.nav;
  if (!N) N = c.nav = { path: null, i: 0, gx: 0, gz: 0, age: 99, ac: !!allowAC, reached: true, direct: true, hx: c.x, hz: c.z, ht: 0, stuckN: 0 };
  N.age += dt;
  const clear = nav.los(c.x, c.z, tx, tz, allowAC, r);
  if (clear) {
    N.path = null; N.direct = true; N.reached = true; N.atEnd = false;
    stepCatcherToward(c, tx, tz, sp, dt, allowAC);
  } else {
    N.direct = false;
    const goalMoved = Math.hypot(tx - N.gx, tz - N.gz) > 2.0;
    const wpBlocked = N.path && N.i < N.path.length && catcherBlocked(N.path[N.i][0], N.path[N.i][1], r * 0.8, allowAC);
    if (!N.path || N.age > 0.45 || goalMoved || wpBlocked || N.ac !== !!allowAC || N.force) {
      const res = nav.findPath(c.x, c.z, tx, tz, allowAC);
      N.path = res ? res.pts : []; N.reached = res ? res.reached : false;
      N.i = 0; N.gx = tx; N.gz = tz; N.age = 0; N.ac = !!allowAC; N.force = false; N.atEnd = false;
    }
    if (N.path && N.path.length) {
      while (N.i < N.path.length - 1 && Math.hypot(N.path[N.i][0] - c.x, N.path[N.i][1] - c.z) < 0.55) N.i++;
      if (N.i < N.path.length - 1 && Math.hypot(N.path[N.i + 1][0] - c.x, N.path[N.i + 1][1] - c.z) < 6 && nav.los(c.x, c.z, N.path[N.i + 1][0], N.path[N.i + 1][1], allowAC, r)) N.i++;
      const [wx, wz] = N.path[Math.min(N.i, N.path.length - 1)];
      stepCatcherToward(c, wx, wz, sp, dt, allowAC);
      N.atEnd = N.i >= N.path.length - 1 && Math.hypot(wx - c.x, wz - c.z) < 0.5 && !N.reached;
    } else {
      stepCatcherToward(c, tx, tz, sp, dt, allowAC);
    }
  }
  // Active stuck detector: if trying to move but covered < 0.25 m in ~0.7 s, replan + nudge sideways off the obstacle
  N.ht += dt;
  if (N.ht >= 0.7) {
    const disp = Math.hypot(c.x - N.hx, c.z - N.hz);
    if (disp < 0.25 && dGoal > 0.6 && !N.atEnd) {
      N.stuckN++; N.force = true; N.path = null; c.stuckEvents = (c.stuckEvents || 0) + 1;
      const base = Math.atan2(tx - c.x, tz - c.z);
      const side = (N.stuckN % 2) ? 1 : -1;
      for (const da of [side * Math.PI / 2, -side * Math.PI / 2, side * 2.4, -side * 2.4, Math.PI]) {
        const a = base + da, nx2 = c.x + Math.sin(a) * 0.6, nz2 = c.z + Math.cos(a) * 0.6;
        if (catcherCanStep(c.x, c.z, nx2, nz2, r, allowAC)) { c.x = nx2; c.z = nz2; break; }
      }
    } else if (disp >= 0.25) N.stuckN = 0;
    N.hx = c.x; N.hz = c.z; N.ht = 0;
  }
  return Math.hypot(tx - c.x, tz - c.z);
}
function catcherTargetUnreachable(c) { return !!(c.nav && !c.nav.direct && c.nav.path && !c.nav.reached); }

// Shared smooth road-driving step for VAN_PATROL (strictly along asphalt road waypoints)
function vanDriveToward(V, tx, tz, dt, isLast = false, maxSpeed = 7.6) {
  const ddx = tx - V.x, ddz = tz - V.z, dd = Math.hypot(ddx, ddz);
  const wantYaw = Math.atan2(ddx, ddz);
  let da = wantYaw - V.yaw; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
  V.yaw += da * Math.min(1, dt * 5.2);
  const turnK = Math.abs(da) > 1.2 ? 0.05 : Math.abs(da) > 0.55 ? 0.45 : 1;
  const wantSp = ((isLast && dd < 6) ? Math.max(1.6, dd * 1.1) : maxSpeed) * turnK;
  V.speed += (wantSp - V.speed) * Math.min(1, dt * 4.0);
  const stepDist = V.speed * dt;
  V.x += Math.sin(V.yaw) * stepDist; V.z += Math.cos(V.yaw) * stepDist;
  V.obj.position.set(V.x, Math.sin(performance.now() / 80) * (V.speed > 0.3 ? 0.016 : 0), V.z);
  V.obj.rotation.y = V.yaw;
  spinVehicleWheels(V.obj, stepDist, da * 0.65, dt);
  return Math.hypot(tx - V.x, tz - V.z);
}

function updateCatchers(dt) {
  if (!started) return;
  if (acsFollower()) {
    updateDodgeHud();
    for (const k of HIDE.cages) {
      const want = (k.opening || k.rescued) ? 1 : 0; k.open += (want - k.open) * Math.min(1, dt * 5); k.door.rotation.y = -k.open * 1.7;
      if (k.pet && k.pet.free > 0) { k.pet.free -= dt; k.pet.root.position.z += dt * 1.4; try { playAnimOn(k.pet, 'run'); } catch (e) {} if (k.pet.free <= 0) { scene.remove(k.pet.root); k.pet = null; } }
      if (k.pet && k.pet.mixer) k.pet.mixer.update(dt);
    }
    try { updateRoamers(dt); separateCats(); } catch (e) { console.warn(e); }
    if (CATCH.inCage) { friendRescue(dt); if (CATCH.wig > 0) CATCH.wig = Math.max(0, CATCH.wig - dt * 0.12); }
    return;
  }
  for (const k of HIDE.cages) {
    const want = (k.opening || k.rescued) ? 1 : 0; k.open += (want - k.open) * Math.min(1, dt * 5); k.door.rotation.y = -k.open * 1.7;
    if (k.pet && k.pet.free > 0) { k.pet.free -= dt; k.pet.root.position.z += dt * 1.4; try { playAnimOn(k.pet, 'run'); } catch (e) {} if (k.pet.free <= 0) { scene.remove(k.pet.root); k.pet = null; } }
    if (k.pet && k.pet.mixer) k.pet.mixer.update(dt);
  }
  updateDodgeHud();
  updatePatrolVan(dt);
  // Keep exitCenter catchers walking back out to the van even while the player is locked in the kennel!
  if (CATCH.inCage) {
    friendRescue(dt);
    if (CATCH.wig > 0) CATCH.wig = Math.max(0, CATCH.wig - dt * 0.12);
    for (const c of (acsOnline() ? [] : CATCH.list.slice())) {
      if (c.polLock) continue;   // in Time-Out (arrested by the Pet Police)
      if (c.state === 'exitCenter') updateExitCenterCatcher(c, dt);
      else if (c.state === 'npcCarry') { updateNpcChase(c, dt); c.P.root.position.set(c.x, groundY(c.x, c.z), c.z); c.P.root.rotation.y = c.yaw; personUpdate(c.P, dt, true); }
      else if (c.P && c.P.mixer) personUpdate(c.P, dt, false);
    }
    if (!acsOnline()) {
      try { updateRoamers(dt); } catch (e) { console.warn(e); }
      return;
    }
  } else {
    CATCH.t -= dt * (isCalm() ? 0.45 : 1);
  }
  const roaming = CATCH.list.filter(x => x.role !== 'guard' && x.state !== 'exitCenter').length;
  if (CATCH.t <= 0 && catchersAllowed() && roaming < (isCalm() ? 1 : 2)) { CATCH.t = 55 + Math.random() * 40; spawnCatcher(); }

  try { updateRoamers(dt); separateCats(); } catch (e) { console.warn(e); }
  for (const c of CATCH.list.slice()) {
    if (c.polLock) continue;   // in Time-Out (arrested by the Pet Police)
    if (c.state === 'npcChase' || c.state === 'npcCarry') {
      updateNpcChase(c, dt);
      if (inTreehouseKeepOut(c.x, c.z)) { c.z = -106.8 + 1.2 + 0.05; }
      c.P.root.position.set(c.x, groundY(c.x, c.z), c.z); c.P.root.rotation.y = c.yaw;
      personUpdate(c.P, dt, true);
      continue;
    }
    // catchers go after ALL animals they see: if a non-player animal is the closest one in sight, chase it
    if ((c.state === 'sneak' || c.state === 'guard') && !CATCH.held) {
      const prey = catcherPickPrey(c);
      if (prey && !prey.player) { c.prey = prey; c.state = 'npcChase'; c.chaseT = 0; c.path = null; }
    }
    let dx = cat.pos.x - c.x, dz = cat.pos.z - c.z, d = Math.hypot(dx, dz);
    let T = null;
    if (acsOnline() && !CATCH.held) {
      T = acsPickTarget(c);
      if (T && !T.local) { dx = T.x - c.x; dz = T.z - c.z; d = Math.hypot(dx, dz); }
    }
    const tRemote = !!(T && !T.local);
    let moving = false, speed = 0;
    const giveUp = (c.chaseT || 0) > 16;
    let lost = !outdoorsNow() || catHidden() || d > 26 || giveUp || save.catchers === false;
    if (c.fromHQ && c.state === 'sneak') {
      c.hqT = (c.hqT || 0) + dt;
      if (d <= 22 || c.hqT > 150) { c.fromHQ = false; c.chaseT = 0; }
      else lost = save.catchers === false;   // still on the way from Animal Control: keep walking toward the animals
    }

    if (c.state === 'exitCenter') {
      updateExitCenterCatcher(c, dt);
      continue;
    } else if (c.state === 'guard') {
      const dh = Math.hypot(c.x - c.hx, c.z - c.hz);
      const inAC = W.animalControl && cat.pos.x > W.animalControl.x - 7 && cat.pos.x < W.animalControl.x + 7 && cat.pos.z > W.animalControl.z - W.animalControl.d / 2 && cat.pos.z < W.animalControl.z + W.animalControl.d / 2 + 0.5;
      if (d < 5.5 && inAC && !catHidden() && !cat.caught && save.catchers !== false && dh < 9) {
        c.state = 'sneak'; c.chaseT = 0;
      } else {
        const px = c.hx + Math.sin(performance.now() / 2600) * 1.2, pz = c.hz;
        const pdx = px - c.x, pdz = pz - c.z, pd = Math.hypot(pdx, pdz);
        if (pd > 0.15) { c.yaw = Math.atan2(pdx, pdz); speed = 0.75; moving = true; personAnim(c.P, 'walk'); }
        else { c.yaw = Math.PI; personAnim(c.P, 'idle'); }
      }
    } else if (c.state === 'exitVan') {
      // Catcher visibly stepping out of the stopped patrol van (~1.0s)
      c.t += dt; personAnim(c.P, 'walk');
      const rem = moveCatcherSmart(c, c.exitTx, c.exitTz, 1.9, dt, false);
      moving = rem > 0.08;
      if (c.t >= 1.0 || rem < 0.15) { c.state = 'sneak'; c.t = 0; c.chaseT = 0; }
    } else if (c.state === 'returnVan') {
      const V = VAN_PATROL; const vx = V.x - Math.cos(V.yaw) * 1.7, vz = V.z + Math.sin(V.yaw) * 1.7;
      const vdx = vx - c.x, vdz = vz - c.z, vd = Math.hypot(vdx, vdz);
      if (vd < 0.75 || c.t > 14) { removePerson(c.P); CATCH.list.splice(CATCH.list.indexOf(c), 1); V.officer = null; V.state = 'drive'; V.cd = 18; continue; }
      c.t += dt; c.yaw = Math.atan2(vdx, vdz); moving = false; moveCatcherSmart(c, vx, vz, 2.2, dt, false); personAnim(c.P, 'walk');
    } else if (c.state === 'sneak') {
      // Slightly slower than a running pet (3.6+ m/s) so a kid who keeps running & dodging can escape!
      c.chaseT = (c.chaseT || 0) + dt;
      personAnim(c.P, d < 6 ? 'run' : 'sneak');
      speed = d < 6 ? 2.75 : 1.7;
      const guardLost = c.role === 'guard' && (d > 10 || catHidden() || save.catchers === false || (c.chaseT > 12));
      if (c.role === 'guard' ? guardLost : lost) {
        if (c.role === 'guard') { c.state = 'guard'; c.chaseT = 0; }
        else if (c.fromVan) { c.state = 'returnVan'; c.t = 0; c.chaseT = 0; }
        else { c.state = 'leave'; c.t = 7; c.chaseT = 0; }
        spawnHeart(c.x, 2.1, c.z, '❓'); mumble();
      } else if (d < 1.2 && (tRemote || !(cat.dodgeT > 0))) {
        c.state = 'grab'; c.t = 0.75; personAnim(c.P, 'grab');
      } else {
        c.yaw = Math.atan2(dx, dz); moving = false;
        moveCatcherSmart(c, cat.pos.x, cat.pos.z, speed, dt, c.role === 'guard' || inAnimalControl(c.x, c.z));
        personAnim(c.P, d < 6 ? 'run' : 'sneak');
        // self-aware: the cat can't be reached on foot (safe zone / closed building) -> give up instead of pacing at a wall
        c.unreachT = catcherTargetUnreachable(c) ? (c.unreachT || 0) + dt : 0;
        if (c.unreachT > 2.5) {
          c.unreachT = 0;
          if (c.role === 'guard') { c.state = 'guard'; }
          else if (c.fromVan) { c.state = 'returnVan'; c.t = 0; }
          else { c.state = 'leave'; c.t = 7; }
          c.chaseT = 0; spawnHeart(c.x, 2.1, c.z, '❓');
        }
      }
    } else if (c.state === 'grab') {
      c.t -= dt; c.yaw = Math.atan2(dx, dz);
      if (c.t <= 0) {
        if (tRemote && d < 1.35 && MP.remotes.has(T.pid) && !acsRemoteCaught(T.pid)) {
          acsCatchRemote(c, T.pid);
        } else if (!tRemote && d < 1.35 && !catHidden() && !(cat.dodgeT > 0) && (c.role === 'guard' || outdoorsNow())) {
          catchPlayer(c);
          if (acsOnline()) { acsEnsureNid(c); ACS.caught[MP.pid] = { by: c.nid, cage: -1, ph: 'struggle' }; }
        } else {
          // Missed grab (e.g. player dodged or ran out of reach) -> catcher stumbles briefly!
          c.state = 'stumble'; c.t = 1.5; personAnim(c.P, 'stumble');
          spawnHeart(c.x, 2.1, c.z, '💫');
        }
      }
    } else if (c.state === 'stumble') {
      c.t -= dt; personAnim(c.P, 'stumble');
      if (c.t <= 0) { c.state = c.role === 'guard' ? 'guard' : 'sneak'; }
    } else if (c.state === 'carry') {
      // Full un-rushed, road-following capture & drop-off state machine (NO teleporting off-road, NO 2s cutoffs!)
      makeHideout(); makePatrolVan();
      const V = VAN_PATROL;
      const RC = !!(c.heldPid && CATCH.held !== c);
      if (RC ? !c.ride : !CATCH.ride) {
        const distToAC = Math.hypot(HIDE.x - c.x, HIDE.z - c.z);
        const useVan = c.role !== 'guard' && (!!c.fromVan || distToAC > 18);
        const rp = nearestRoadPoint(c.x, c.z);
        // Van already close by (<= 14 m) or the catcher came out of it: it simply waits, stopped (never re-"approach" a van that is already here)
        const vanNear = Math.hypot(V.x - rp.x, V.z - rp.z) <= 14 || Math.hypot(V.x - c.x, V.z - c.z) <= 14;
        const approachPts = useVan && !c.fromVan && !vanNear && Math.hypot(V.x - rp.x, V.z - rp.z) > 4.5 ? buildRoadPath(V.x, V.z, rp.x, rp.z) : [];
        const rideObj = {
          phase: 'struggle', t: 0, useVan,
          rp, approachPts, approachIdx: 0,
          drivePts: [], driveIdx: 0,
          cageStep: 0,
        };
        if (RC) c.ride = rideObj; else CATCH.ride = rideObj;
        if (useVan) {
          V.obj.visible = true;
          if (!V.carrier || V.carrier === c) {
            V.carrier = c;
            if (approachPts.length) { V.state = 'approach'; }
            else { V.state = 'loading'; V.speed = 0; }
          }
        }
      }
      const R = RC ? c.ride : CATCH.ride; R.t += dt;
      if (!R) { c.state = c.role === 'guard' ? 'guard' : 'sneak'; continue; }

      // Keep the van approaching on the asphalt road during struggle/toVan if it wasn't already right there
      if (R.useVan && V.state === 'approach' && R.approachPts.length) {
        const [ax, az] = R.approachPts[R.approachIdx];
        const adx = ax - V.x, adz = az - V.z, ad = Math.hypot(adx, adz);
        const dRp = Math.hypot(R.rp.x - V.x, R.rp.z - V.z);
        if (dRp < 2.5) {
          // arrived at the pick-up point on the road: stop cleanly and wait for the catcher
          V.speed = 0; V.state = 'loading';
        } else if (ad < 1.2) {
          R.approachIdx++;
          if (R.approachIdx >= R.approachPts.length) { V.state = 'loading'; V.speed = 0; }
        } else {
          const wy = Math.atan2(adx, adz);
          let da = wy - V.yaw; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
          V.yaw += da * Math.min(1, dt * 5);
          // turning a lot: slow right down (stop if almost behind) so the van turns cleanly instead of circling
          const turnK = Math.abs(da) > 1.2 ? 0 : Math.abs(da) > 0.6 ? 0.35 : 1;
          const wantSp = (ad < 6 ? Math.max(1.8, ad * 1.1) : 7.0) * turnK;
          V.speed += (wantSp - V.speed) * Math.min(1, dt * 4);
          V.x += Math.sin(V.yaw) * V.speed * dt; V.z += Math.cos(V.yaw) * V.speed * dt;
        }
        V.obj.position.set(V.x, Math.sin(performance.now() / 85) * (V.speed > 0.3 ? 0.015 : 0), V.z);
        V.obj.rotation.y = V.yaw;
      }

      if (R.phase === 'struggle') {
        // Phase 1 (~2.0s): Playful struggle on the ground with big Wiggle! (🐾) button to break free
        personAnim(c.P, 'grab'); speed = 0; moving = false;
        if (c.carrier) { c.carrier.position.set(0, 0.02, 0.85); c.carrier.rotation.z = Math.sin(R.t * 22) * 0.14; }
        if (Math.random() < dt * 4) spawnHeart(c.x + Math.sin(c.yaw) * 0.8, 0.7, c.z + Math.cos(c.yaw) * 0.8, Math.random() < 0.5 ? '💨' : '💫');
        if (R.t >= 2.0) {
          hideTap(); chip('🚐 🔒');
          if (c.carrier) { c.carrier.position.set(0, CARRY_HOLD_Y, CARRY_HOLD_Z); c.carrier.rotation.z = 0; }
          R.phase = R.useVan ? 'toVan' : 'toCage'; R.t = 0; R.cageStep = 0;
        }
      } else if (R.phase === 'toVan') {
        // Phase 2: Carry the carrier around walls/obstacles to the stopped van on the asphalt road
        personAnim(c.P, 'carry');
        if (c.carrier) c.carrier.position.set(0, CARRY_HOLD_Y, CARRY_HOLD_Z);
        if (!V.carrier) {
          V.carrier = c;
          R.rp = nearestRoadPoint(c.x, c.z);
          const vanNear = Math.hypot(V.x - R.rp.x, V.z - R.rp.z) <= 14 || Math.hypot(V.x - c.x, V.z - c.z) <= 14;
          R.approachPts = !vanNear && Math.hypot(V.x - R.rp.x, V.z - R.rp.z) > 4.5 ? buildRoadPath(V.x, V.z, R.rp.x, R.rp.z) : [];
          R.approachIdx = 0;
          V.state = R.approachPts.length ? 'approach' : 'loading';
          if (V.state === 'loading') V.speed = 0;
        }
        const tx = (V.carrier === c && V.state === 'loading') ? (V.x - Math.sin(V.yaw) * 2.5) : R.rp.x;
        const tz = (V.carrier === c && V.state === 'loading') ? (V.z - Math.cos(V.yaw) * 2.5) : R.rp.z;
        const rem = moveCatcherSmart(c, tx, tz, 2.7, dt, false);
        moving = rem > 0.1;
        if (V.carrier === c && V.state === 'loading' && rem < 1.45) {
          R.phase = 'loadVan'; R.t = 0; personAnim(c.P, 'grab');
        }
      } else if (R.phase === 'loadVan') {
        if (RC && ACS.caught[c.heldPid]) ACS.caught[c.heldPid].ph = R.phase;
        // Phase 3 (~0.9s): Pause beside the van to visibly load the pet carrier inside, then step in
        personAnim(c.P, 'grab'); moving = false;
        c.yaw = Math.atan2(V.x - c.x, V.z - c.z);
        if (c.carrier) {
          const u = Math.min(1, R.t / 0.7);
          c.carrier.position.set(0, CARRY_HOLD_Y + u * 0.2, CARRY_HOLD_Z + u * 0.55);
        }
        if (R.t >= 0.9) {
          R.phase = 'drive'; R.t = 0;
          R.drivePts = buildRoadPath(V.x, V.z, 112, -84);
          R.driveIdx = 0;
          c.P.root.visible = false;
          V.state = 'loading';
          chip('🚐 ➡️ 🐾');
        }
      } else if (R.phase === 'drive') {
        // Phase 4: Drive strictly along asphalt roads (Main Street -> Animal Control Ave -> North Road -> Drop-Off Bay)
        const tgt = R.drivePts[R.driveIdx] || [112, -84];
        const ddx = tgt[0] - V.x, ddz = tgt[1] - V.z, dd = Math.hypot(ddx, ddz);
        const isLast = R.driveIdx >= R.drivePts.length - 1;
        if (dd < (isLast ? 0.9 : 1.8)) {
          R.driveIdx++;
          if (R.driveIdx >= R.drivePts.length) {
            // Arrive & stay PARKED in the drop-off bay while unloading!
            V.x = 112; V.z = -84; V.yaw = -Math.PI / 2; V.speed = 0;
            V.state = 'unloading';
            V.obj.position.set(V.x, 0, V.z); V.obj.rotation.y = V.yaw;
            c.x = V.x; c.z = V.z - 2.1; c.yaw = Math.PI;
            c.P.root.visible = true; c.P.root.position.set(c.x, 0, c.z);
            if (c.carrier) c.carrier.position.set(0, CARRY_HOLD_Y, CARRY_HOLD_Z);
            R.phase = 'unloadVan'; R.t = 0;
            chip('🚐 🐾');
          }
        } else {
          const wantYaw = Math.atan2(ddx, ddz);
          let da = wantYaw - V.yaw; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
          V.yaw += da * Math.min(1, dt * 5.2);
          const cornerSlow = Math.abs(da) > 0.45 ? 4.5 : 7.6;
          const wantSp = (isLast && dd < 6) ? Math.max(1.6, dd * 1.1) : cornerSlow;
          V.speed += (wantSp - V.speed) * Math.min(1, dt * 3.8);
          V.x += Math.sin(V.yaw) * V.speed * dt; V.z += Math.cos(V.yaw) * V.speed * dt;
          V.obj.position.set(V.x, Math.sin(performance.now() / 80) * 0.018, V.z);
          V.obj.rotation.y = V.yaw;
          c.x = V.x; c.z = V.z; c.P.root.position.set(c.x, 0, c.z);
        }
      } else if (R.phase === 'unloadVan') {
        // Phase 5 (~1.2s): Van stays parked in drop-off bay; catcher visibly takes carrier out of the van
        V.speed = 0; V.state = 'unloading';
        personAnim(c.P, R.t < 0.7 ? 'grab' : 'carry');
        c.yaw = R.t < 0.7 ? 0 : Math.PI; // face van then face Animal Control Center front door
        if (c.carrier) {
          const u = Math.min(1, R.t / 0.7);
          c.carrier.position.set(0, 0.7 + u * (CARRY_HOLD_Y - 0.7), 0.85 - u * (0.85 - CARRY_HOLD_Z));
        }
        if (R.t >= 1.2) {
          if (c.carrier) c.carrier.position.set(0, CARRY_HOLD_Y, CARRY_HOLD_Z);
          R.phase = 'toCage'; R.t = 0; R.cageStep = 0;
        }
      } else if (R.phase === 'toCage') {
        // Phase 6: Carry carrier up the paved walkway, through the auto-opening front door, into the interior kennel cell
        const cage = R.cage || (R.cage = (CATCH.reservedCage && CATCH.inCage !== CATCH.reservedCage ? CATCH.reservedCage : null) || freeCage() || HIDE.cages[HIDE.cages.length - 1]);
        if (W.animalControl && W.animalControl.b) W.animalControl.b.forceOpen = true;
        personAnim(c.P, 'carry');
        if (c.carrier) c.carrier.position.set(0, CARRY_HOLD_Y, CARRY_HOLD_Z);
        const waypoints = [
          [HIDE.x, HIDE.z + HIDE.d / 2 + 1.0], // outside front door (112, -88.0)
          [HIDE.x, HIDE.z + HIDE.d / 2 - 1.6], // inside front door (112, -90.6)
          [HIDE.x, cage.z + 1.9],              // down wide center aisle
          [cage.x, cage.z + 1.9],              // along row aisle to cage column
          [cage.x, cage.z + 1.1],              // right in front of the interior kennel cell
        ];
        // If already inside (e.g. guard caught pet inside), skip doorway steps
        if (R.cageStep === 0 && c.z < HIDE.z + HIDE.d / 2 - 0.5 && Math.abs(c.x - HIDE.x) < HIDE.w / 2) R.cageStep = 2;
        const [wx, wz] = waypoints[Math.min(R.cageStep, waypoints.length - 1)];
        const rem = moveCatcherSmart(c, wx, wz, 2.6, dt, true);
        moving = rem > 0.08;
        if (R.cageStep >= 3 && rem < 1.6) cage.door.rotation.y = -1.35;
        if (rem < 0.38) {
          R.cageStep++;
          if (R.cageStep >= waypoints.length) {
            c.exitPts = [
              [cage.x, cage.z + 1.9],
              [HIDE.x, cage.z + 1.9],
              [HIDE.x, HIDE.z + HIDE.d / 2 - 1.4],
              [HIDE.x, HIDE.z + HIDE.d / 2 + 1.0],
              [V.x, V.z - 2.0],
            ];
            if (RC) acsFinishRemoteInCage(c, cage);
            else finishInCage(c, cage);
            continue;
          }
        }
      }
    } else if (c.state === 'flee' || c.state === 'leave') {
      c.t -= dt; personAnim(c.P, c.state === 'flee' && c.t > 4.8 ? 'stumble' : 'run'); speed = c.state === 'flee' && c.t > 4.8 ? 0.3 : 2.8; moving = true; c.yaw = Math.atan2(-dx, -dz);
      c.P.root.traverse(n => { if (n.material && n.isMesh) { n.material.transparent = true; n.material.opacity = Math.min(1, c.t / 1.5); } });
      if (c.t <= 0) {
        if (c.role === 'guard') { c.hp = 100; c.bar.userData.set(1); c.x = c.hx; c.z = c.hz; c.state = 'guard'; c.chaseT = 0; c.P.root.traverse(n => { if (n.material && n.isMesh) n.material.opacity = 1; }); continue; }
        if (c.fromVan && VAN_PATROL.officer === c) { VAN_PATROL.officer = null; VAN_PATROL.state = 'drive'; VAN_PATROL.cd = 22; }
        removePerson(c.P); CATCH.list.splice(CATCH.list.indexOf(c), 1); continue;
      }
    }

    if (moving && speed > 0) {
      const allowAC = c.role === 'guard' || inAnimalControl(c.x, c.z);
      const r = allowAC ? 0.28 : 0.34;
      let ok = false;
      const pref = (c.steerHold > 0 && c.steerDir) ? c.steerDir : 1;
      const tryAngles = [0, pref * 0.45, -pref * 0.45, pref * 0.9, -pref * 0.9, pref * 1.35, -pref * 1.35, pref * 1.8, -pref * 1.8];
      for (const da of tryAngles) {
        const a = c.yaw + da, nx = c.x + Math.sin(a) * speed * dt, nz = c.z + Math.cos(a) * speed * dt;
        if (catcherCanStep(c.x, c.z, nx, nz, r, allowAC)) {
          c.x = nx; c.z = nz;
          if (da !== 0) { c.steerDir = Math.sign(da); c.steerHold = 0.55; }
          else c.steerHold = Math.max(0, (c.steerHold || 0) - dt);
          ok = true; break;
        }
      }
      if (!ok) moving = false;
    }
    catcherPushOut(c, c.role === 'guard' || c.state === 'carry' || inAnimalControl(c.x, c.z));
    if (inTreehouseKeepOut(c.x, c.z)) {
      // giant treehouse = safe zone: catchers never go inside; they back off to the nearest outside edge
      const K = 1.2, X0 = -119.6 - K, X1 = -102.4 + K, Z0 = -121.2 - K, Z1 = -106.8 + K;
      const dW = c.x - X0, dE = X1 - c.x, dN = c.z - Z0, dS = Z1 - c.z, mn = Math.min(dW, dE, dN, dS);
      if (mn === dS) c.z = Z1 + 0.05; else if (mn === dW) c.x = X0 - 0.05; else if (mn === dE) c.x = X1 + 0.05; else c.z = Z0 - 0.05;
      if (c.state === 'sneak' || c.state === 'grab') { c.state = 'leave'; c.t = 5; c.chaseT = 0; }
    }
    c.P.root.position.set(c.x, groundY(c.x, c.z), c.z); c.P.root.rotation.y = c.yaw;
    personUpdate(c.P, dt, moving);
    if (!tRemote && !cat.caught && d < 0.55 && d > 0.001) { const push = (0.55 - d); const nx = cat.pos.x + dx / d * push, nz = cat.pos.z + dz / d * push; if (freeAt(nx, nz)) { cat.pos.x = nx; cat.pos.z = nz; } }
    c.bar.visible = c.state !== 'carry';
    if (c.cue) c.cue.visible = (c.state === 'sneak' || c.state === 'grab');
  }
  if (CATCH.list.length && !CATCH.held) { const c = CATCH.list.find(k => k.state === 'sneak' || k.state === 'grab' || k.state === 'stumble'); if (c && !FISH.on && !TREASURE.on) chip('🚐 <span class="wig hpw"><i style="width:' + c.hp + '%"></i></span>'); else if (actHud.innerHTML.startsWith('🚐')) unchip(); }
  else if (!CATCH.held && actHud.innerHTML.startsWith('🚐')) unchip();
}

function updateExitCenterCatcher(c, dt) {
  const V = VAN_PATROL;
  if (W.animalControl && W.animalControl.b) W.animalControl.b.forceOpen = true;
  const pts = c.exitPts || [
    [HIDE.x, HIDE.z + HIDE.d / 2 - 1.4], // inside front door
    [HIDE.x, HIDE.z + HIDE.d / 2 + 1.0], // outside front door
    [V.x, V.z - 2.0],                     // beside parked van in drop-off bay
  ];
  const [wx, wz] = pts[Math.min(c.exitStep || 0, pts.length - 1)];
  personAnim(c.P, 'walk');
  const rem = moveCatcherSmart(c, wx, wz, 2.3, dt, true);
  catcherPushOut(c, true);
  c.P.root.position.set(c.x, groundY(c.x, c.z), c.z);
  c.P.root.rotation.y = c.yaw;
  personUpdate(c.P, dt, rem > 0.08);
  c.t += dt;
  if (rem < 0.45 || c.t > 16) {
    c.exitStep = (c.exitStep || 0) + 1;
    if (c.exitStep >= pts.length || c.t > 16) {
      if (W.animalControl && W.animalControl.b) W.animalControl.b.forceOpen = false;
      removePerson(c.P);
      const idx = CATCH.list.indexOf(c); if (idx >= 0) CATCH.list.splice(idx, 1);
      if (V.officer === c) V.officer = null;
      if (V.carrier === c) V.carrier = null;
      // Now the van smoothly drives back out along North Road -> Animal Control Ave -> Main Street!
      V.state = 'drive'; V.wp = 5; V.cd = 24;
    }
  }
}

// hold the cat in the carrier / van / cage
function holdCat(dt) {
  if (CATCH.ride && CATCH.ride.phase === 'struggle' && CATCH.held && CATCH.held.carrier) {
    const v = new THREE.Vector3(); CATCH.held.carrier.getWorldPosition(v);
    const jt = performance.now() / 55;
    cat.pos.set(v.x + Math.sin(jt) * 0.12, 0.06 + Math.abs(Math.cos(jt)) * 0.08, v.z + Math.cos(jt) * 0.12);
    cat.yaw = CATCH.held.yaw + Math.sin(jt * 0.7) * 0.6;
  } else if (CATCH.ride && CATCH.ride.phase === 'drive') {
    cat.pos.set(VAN_PATROL.x, 1.0, VAN_PATROL.z); cat.yaw = VAN_PATROL.yaw;
  } else if (CATCH.held && CATCH.held.carrier) {
    const v = new THREE.Vector3(); CATCH.held.carrier.getWorldPosition(v);
    cat.pos.set(v.x, v.y + 0.04, v.z); cat.yaw = CATCH.held.yaw + Math.PI / 2;
  } else if (CATCH.inCage) {
    cat.pos.set(CATCH.inCage.x, 0.09, CATCH.inCage.z);
  }
  cat.vy = 0; cat.grounded = true; cat.speed = 0; cat.actSpeed = 0;
  if (cat.root) { cat.root.position.copy(cat.pos); cat.root.rotation.y = cat.yaw; }
  if (typeof SWIPE !== 'undefined') { SWIPE.t = 0; SWIPE.clip = false; }
  try { playAnim('idle'); } catch (e) {}
  if (cat.model) { cat.model.position.set(0, 0, 0); cat.model.rotation.x = 0; cat.model.rotation.z *= 0.85; }
}


// ===================== ROAMING STREET ANIMALS + CATCHERS CHASE EVERY ANIMAL THEY SEE =====================
// Kitten, Puppy + 5 new cute animals roam the streets, sidewalks, park and town. Catchers chase the closest
// animal they can see (player, sisters, roaming animals) outside the safe zones; each caught animal gets its OWN cage.
const ROAM_DEFS = [
  { key: 'kitten', base: 'kitten', name: 'Kitten', spot: [10, -9.6], skipIf: 'kitten' },
  { key: 'puppy', base: 'puppy', name: 'Puppy', spot: [-8, -16.4], skipIf: 'puppy' },
  { key: 'gingerTabby', base: 'kitten', name: 'Ginger Tabby', tint: '#ff9a3c', spot: [26, -16.4] },
  { key: 'tuxedo', base: 'kitten', name: 'Tuxedo', tint: '#3c3c48', spot: [44, -9.6] },
  { key: 'snowball', base: 'kitten', name: 'Snowball', tint: '#ffffff', glow: '#9a9a9a', spot: [4, -27] },
  { key: 'biscuitPup', base: 'puppy', name: 'Biscuit', tint: '#e2a75e', spot: [-12, -24] },
  { key: 'cocoaPup', base: 'puppy', name: 'Cocoa', tint: '#7a4a2a', spot: [90, -16.4] },
];
for (const d of ROAM_DEFS) if (!ANIMALS[d.key]) { const b = ANIMALS[d.base]; ANIMALS[d.key] = { ...b, talks: false, name: d.name, tint: d.tint || null, glow: d.glow || null }; }
// roaming spots on streets / sidewalks / park / town (checked with freeAt before use)
const ROAM_SPOTS = [
  [-18, -9.6], [-10, -16.4], [-2, -9.6], [6, -16.4], [14, -9.6], [22, -16.4], [30, -9.6], [38, -16.4], [46, -9.6], [54, -16.4],
  [64, -9.6], [74, -16.4], [84, -9.6], [94, -16.4], [104, -9.6], [114, -16.4],
  [-8, -22], [2, -27], [8, -20], [-4, -31], [6, -33],
  [80, -30], [93, -38], [104, -30], [86, -54], [100, -52], [93, -24],
  [122.1, -30], [122.1, -50], [122.1, -68], [112, -80.1],
];
const ROAM = { list: [], sisters: [], made: false, loading: false };
function roamSafe(x, z) { return W.inHome(x, z) || inTreehouseKeepOut(x, z) || inSafeCorner(x, z) || !!W.inBuilding(x, z); }
// buildings block roaming animals, except the Animal Control Center (rescued animals must be able to walk back out)
function roamOtherBuilding(x, z) { const b = W.inBuilding(x, z); if (!b) return false; const ac = W.animalControl && W.animalControl.b; return b !== ac; }
function inAnimalControl(x, z) { const ac = W.animalControl; return !!ac && Math.abs(x - ac.x) < ac.w / 2 + 0.3 && z < ac.z + ac.d / 2 + 0.3 && z > ac.z - ac.d / 2 - 0.3; }
function roamSpotOk(x, z) {
  if (!freeAt(x, z, 0.4) || W.inBuilding(x, z) || W.inHome(x, z) || inTreehouseKeepOut(x, z)) return false;
  const a = W.areaOf(x, z); return a !== 'lake';
}
function roamPickSpot(ax, az, away) {
  const opts = ROAM_SPOTS.filter(([x, z]) => roamSpotOk(x, z) && Math.hypot(x - ax, z - az) > 3);
  if (away) { const far = opts.filter(([x, z]) => Math.hypot(x - away.x, z - away.z) > Math.hypot(ax - away.x, az - away.z) + 4); if (far.length) return far[Math.floor(Math.random() * far.length)]; }
  if (opts.length) return opts[Math.floor(Math.random() * opts.length)];
  for (let i = 0; i < 20; i++) { const x = ax + (Math.random() - 0.5) * 12, z = az + (Math.random() - 0.5) * 12; if (roamSpotOk(x, z)) return [x, z]; }
  return [ax, az];
}
function roamLabel(text) { const sp = labelSprite(text, 256, 72, 'rgba(255,248,240,0.85)', '#4a2c55'); sp.scale.set(1.5, 0.42, 1); return sp; }
async function makeRoamers() {
  if (ROAM.made || ROAM.loading) return; ROAM.loading = true;
  for (const d of ROAM_DEFS) {
    if (d.skipIf && activeId === d.skipIf) continue;
    try {
      const b = await buildBody(d.key);
      let [x, z] = d.spot; if (!roamSpotOk(x, z)) [x, z] = roamPickSpot(x, z);
      const ag = makeAgent(new THREE.Vector3(x, 0, z)); Object.assign(ag, b);
      ag.root = new THREE.Group(); ag.root.add(b.model); ag.root.position.set(x, groundY(x, z), z); scene.add(ag.root);
      const lab = roamLabel(d.name); lab.position.y = (b.cfg.fitHeight || 0.7) + 0.45; ag.root.add(lab);
      try { playAnimOn(ag, 'idle'); } catch (e) {}
      const a = { key: d.key, name: d.name, kind: b.cfg.kind, ag, label: lab, x, z, yaw: Math.random() * 6.28, tx: x, tz: z, wait: Math.random() * 2, state: 'roam', cage: null, by: null, moved: 0, sister: false };
      ROAM.list.push(a);
    } catch (e) { console.warn('roamer', d.key, e); }
  }
  ROAM.made = true; ROAM.loading = false;
}
// sisters count as animals catchers can see (only when they are outside the safe house)
function sisterAnimals() {
  const out = [];
  for (const n of npcs) {
    if (!n.model || !['luna', 'lexie', 'lavender'].includes(n.id) || n.id === activeId) continue;
    let a = ROAM.sisters.find(s => s.n === n);
    if (!a) { a = { key: 'sis_' + n.id, name: ANIMALS[n.id].name, n, sister: true, state: 'roam', cage: null, by: null, fleeT: 0 }; ROAM.sisters.push(a); }
    a.x = n.pos.x; a.z = n.pos.z;
    out.push(a);
  }
  ROAM.sisters = ROAM.sisters.filter(s => s.n && npcs.includes(s.n) && s.n.id !== activeId);
  return out;
}
function allPreyAnimals() { return ROAM.list.concat(sisterAnimals()); }
// Miso & Rex (neighborhood cat & dog) can be scooped by a playable Animal Catcher. They are wrapped as prey
// objects only for the playable catcher, so NPC catcher behaviour stays exactly as before.
function specialPet(M, key, name) {
  if (!M || !M.ready || !M.root) return null;
  if (!M._prey) M._prey = { key, name, special: M, sister: false, state: 'roam', cage: null, by: null };
  const a = M._prey;
  if (a.state === 'roam') { a.x = M.x; a.z = M.z; }
  return a;
}
function specialPets() { return [specialPet(typeof MISO !== 'undefined' ? MISO : null, 'miso', 'Miso'), specialPet(typeof REX !== 'undefined' ? REX : null, 'rex', 'Rex')].filter(Boolean); }
function playableCatcherPrey() { return allPreyAnimals().concat(specialPets()); }
function specialPetLocked(M) { return !!(M && M._prey && M._prey.state !== 'roam'); }
function animalCatchable(a) {
  if ((a.immuneT || 0) > 0) return false;
  if (a.state !== 'roam' && a.state !== 'flee') return false;
  if (!a.sister && a.key === activeId) return false;
  if (a.sister && (!a.n || !npcs.includes(a.n) || a.n.pos.y > 0.6)) return false;
  if (roamSafe(a.x, a.z)) return false;
  return true;
}
function setAnimalPos(a, x, z, y) {
  if (a && a.special) { const M = a.special; a.x = x; a.z = z; M.x = x; M.z = z; if (M.root) { M.root.position.set(x, y != null ? y : groundY(x, z), z); M.root.visible = true; } return; }
  if (a.sister && a.n) a.n.acHeld = (a.state === 'caged' || a.state === 'carried' || a.state === 'pcHeld' || a.state === 'pcCargo');
  a.x = x; a.z = z;
  if (a.sister) { if (a.n) { a.n.pos.set(x, y != null ? y : groundY(x, z), z); if (a.n.root) a.n.root.position.copy(a.n.pos); } }
  else if (a.ag) a.ag.root.position.set(x, y != null ? y : groundY(x, z), z);
}
function animalAnim(a, name) { try { if (a.sister) { if (a.n) playAnimOn(a.n, name); } else playAnimOn(a.ag, name); } catch (e) {} }
function animalFace(a, yaw) { a.yaw = yaw; if (a.sister) { if (a.n) { a.n.yaw = yaw; if (a.n.root) a.n.root.rotation.y = yaw; } } else if (a.ag) a.ag.root.rotation.y = yaw; }
function animalVisible(a, v) { if (a && a.special) { if (a.special.root) a.special.root.visible = v; return; } if (a.sister) { if (a.n && a.n.root) a.n.root.visible = v; } else if (a.ag) a.ag.root.visible = v; }

// move a roaming animal toward (tx,tz); slides around walls; returns remaining distance
function roamMove(a, tx, tz, sp, dt) {
  const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz);
  if (d < 0.05) return 0;
  const want = Math.atan2(dx, dz); a.yaw = want;
  const step = Math.min(sp * dt, d);
  for (const da of [0, 0.5, -0.5, 1.0, -1.0, 1.6, -1.6]) {
    const an = want + da, nx = a.x + Math.sin(an) * step, nz = a.z + Math.cos(an) * step;
    if (!freeAt(nx, nz, 0.3) || W.inHome(nx, nz) || roamOtherBuilding(nx, nz)) continue;
    const px = a.x, pz = a.z; setAnimalPos(a, nx, nz); animalFace(a, an); a.moved += Math.hypot(nx - px, nz - pz); return Math.hypot(tx - a.x, tz - a.z);
  }
  return d;
}
function nearestChaserTo(a, maxD) {
  let best = null, bd = maxD;
  for (const c of CATCH.list) {
    if (!(c.state === 'sneak' || c.state === 'grab' || c.state === 'guard' || (c.state === 'npcChase'))) continue;
    const d = Math.hypot(c.x - a.x, c.z - a.z); if (d < bd) { bd = d; best = c; }
  }
  return best;
}
function updateRoamers(dt) {
  if (!started) return;
  if (!ROAM.made) { makeRoamers(); }
  const show = true;
  for (const a of ROAM.list) {
    if (a.immuneT > 0) a.immuneT -= dt;
    if (a.ag && a.ag.mixer) a.ag.mixer.update(dt);
    if (a.key === activeId && a.state !== 'caged' && a.state !== 'carried') { if (a.ag && a.ag.root) a.ag.root.visible = false; continue; }
    if (a.state === 'caged') { if (a.cage) { a.ag.root.position.set(a.cage.x, 0.09, a.cage.z); } animalAnim(a, 'idle'); continue; }
    if (a.state === 'pcHeld' || a.state === 'pcCargo') { animalAnim(a, 'idle'); continue; }   // held by a playable Animal Catcher player
    if (a.state === 'carried') {
      const c = a.by;
      if (c) {
        if (c.npcRide && c.npcRide.phase === 'drive') { setAnimalPos(a, VAN_PATROL.x, VAN_PATROL.z, 1.0); animalVisible(a, false); }
        else { const x = c.x + Math.sin(c.yaw) * 0.85, z = c.z + Math.cos(c.yaw) * 0.85; setAnimalPos(a, x, z, groundY(x, z) + 0.55); animalFace(a, c.yaw + Math.PI); }
      }
      animalAnim(a, 'idle'); continue;
    }
    if (a.state === 'happy') { a.happyT -= dt; animalAnim(a, 'cute'); if (a.happyT <= 0) a.state = 'roam'; continue; }
    const ch = nearestChaserTo(a, 9);
    let moving = false;
    if (ch && !roamSafe(a.x, a.z)) {
      // playful flee: trot away from the catcher toward a farther street spot
      a.state = 'flee';
      if (a.fleeSpotT == null || a.fleeSpotT <= 0 || Math.hypot(a.tx - a.x, a.tz - a.z) < 1) { const [tx, tz] = roamPickSpot(a.x, a.z, ch); a.tx = tx; a.tz = tz; a.fleeSpotT = 2.5; }
      a.fleeSpotT -= dt;
      roamMove(a, a.tx, a.tz, 3.3, dt); moving = true;
    } else if (a.exitAC) {
      // rescued inside Animal Control: trot out through the front door first
      a.state = 'roam';
      const doorZ = HIDE.z + HIDE.d / 2;
      let rem;
      if (a.z < doorZ - 0.2 && Math.abs(a.x - HIDE.x) > 0.6) rem = roamMove(a, HIDE.x, a.z, 1.8, dt);
      else rem = roamMove(a, HIDE.x, doorZ + 2.2, 1.8, dt);
      moving = true;
      if (a.z > doorZ + 1.6) a.exitAC = false;
      a.exitT = (a.exitT || 0) + dt; if (a.exitT > 25) a.exitAC = false;
    } else {
      a.state = 'roam';
      if (a.wait > 0) { a.wait -= dt; }
      else {
        const rem = roamMove(a, a.tx, a.tz, 1.25, dt); moving = rem > 0.1;
        a.walkT = (a.walkT || 0) + dt;
        if (rem < 0.4 || a.walkT > 18) { a.walkT = 0; a.wait = 1 + Math.random() * 2.5; const [tx, tz] = roamPickSpot(a.x, a.z); a.tx = tx; a.tz = tz; }
      }
    }
    animalAnim(a, moving ? (a.state === 'flee' ? 'run' : 'walk') : 'idle');
    a.ag.root.visible = show;
  }
  // sisters: only steer them when fleeing a nearby catcher or being carried / caged (their normal AI runs otherwise)
  for (const a of sisterAnimals()) {
    if (a.immuneT > 0) a.immuneT -= dt;
    const n = a.n;
    if (a.state === 'caged') { if (a.cage && n) { n.pos.set(a.cage.x, 0.09, a.cage.z); if (n.root) n.root.position.copy(n.pos); } continue; }
    if (a.state === 'pcHeld' || a.state === 'pcCargo') continue;
    if (a.state === 'carried') { const c = a.by; if (c && n) { if (c.npcRide && c.npcRide.phase === 'drive') { n.pos.set(VAN_PATROL.x, 1.0, VAN_PATROL.z); if (n.root) { n.root.position.copy(n.pos); n.root.visible = false; } } else { const x = c.x + Math.sin(c.yaw) * 0.85, z = c.z + Math.cos(c.yaw) * 0.85; n.pos.set(x, groundY(x, z) + 0.55, z); if (n.root) n.root.position.copy(n.pos); } } continue; }
    if (!n) continue;
    a.x = n.pos.x; a.z = n.pos.z;
    const ch = animalCatchable(a) || a.state === 'flee' ? nearestChaserTo(a, 8) : null;
    if (ch && !roamSafe(a.x, a.z)) {
      a.state = 'flee';
      const dx = a.x - ch.x, dz = a.z - ch.z, d = Math.hypot(dx, dz) || 1;
      const step = 3.2 * dt;
      for (const da of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
        const an = Math.atan2(dx, dz) + da, nx = a.x + Math.sin(an) * step, nz = a.z + Math.cos(an) * step;
        if (!freeAt(nx, nz, 0.3) || W.inHome(nx, nz)) continue;
        n.pos.x = nx; n.pos.z = nz; n.yaw = an; if (n.root) { n.root.position.copy(n.pos); n.root.rotation.y = an; } a.x = nx; a.z = nz; break;
      }
      try { playAnimOn(n, 'run'); } catch (e) {}
      a.fleeT = 0.6;
    } else if (a.state === 'flee') { a.fleeT -= dt; if (a.fleeT <= 0) a.state = 'roam'; }
  }
}

// ---------- catchers pick the closest animal they can see ----------
function catcherPickPrey(c) {
  const sight = c.role === 'guard' ? 9 : 20;
  let best = null, bd = sight;
  const pSafe = roamSafe(cat.pos.x, cat.pos.z) && !outdoorsNow() ? true : (W.inHome(cat.pos.x, cat.pos.z) || inTreehouseKeepOut(cat.pos.x, cat.pos.z));
  if (!cat.caught && !CATCH.held && !CATCH.inCage && !catHidden() && !pSafe && save.catchers !== false) {
    const d = Math.hypot(cat.pos.x - c.x, cat.pos.z - c.z);
    if (d < bd && (c.role !== 'guard' || outdoorsNow() || W.inBuilding(cat.pos.x, cat.pos.z))) { bd = d; best = { player: true }; }
  }
  if (save.catchers !== false) for (const a of allPreyAnimals()) {
    if (!animalCatchable(a)) continue;
    if (CATCH.list.some(o => o !== c && o.prey === a && (o.state === 'npcChase' || o.state === 'npcCarry'))) continue;
    const d = Math.hypot(a.x - c.x, a.z - c.z);
    if (d < bd) { bd = d; best = a; }
  }
  return best;
}
function npcCatch(c, a) {
  if (a.state === 'caged' || a.state === 'carried') { c.prey = null; c.state = c.role === 'guard' ? 'guard' : 'sneak'; return; }
  makeHideout(); makePatrolVan();
  const cage = freeCage();
  if (!cage) { c.prey = null; c.state = c.role === 'guard' ? 'guard' : 'sneak'; return; }
  cage.occupant = a.key; a.cage = cage;
  a.state = 'carried'; a.by = c; if (a.sister && a.n) a.n.acHeld = true;
  c.state = 'npcCarry'; c.t = 0; c.step = 0; c.prey = a; c.chaseT = 0; c.path = null;
  const insideAC = c.role === 'guard' || inAnimalControl(c.x, c.z);
  const useVan = !insideAC;
  c.npcRide = {
    phase: useVan ? 'toVan' : 'toCage',
    t: 0, useVan,
    rp: nearestRoadPoint(c.x, c.z),
    approachPts: [], approachIdx: 0,
    drivePts: [], driveIdx: 0,
    cageStep: 0,
    vanClaimed: false,
  };
  if (!c.carrier) { c.carrier = makeCarrier(); c.P.root.add(c.carrier); }
  c.carrier.position.set(0, CARRY_HOLD_Y, CARRY_HOLD_Z); c.carrier.rotation.y = Math.PI / 2;
  personAnim(c.P, 'grab'); mumble();
  spawnHeart(a.x, 1.4, a.z, '🐾');
  chip('🐾 ' + a.name + ' got caught!');
}
function npcCarryPath(c, cage) {
  const pts = [];
  const inside = c.z < HIDE.z + HIDE.d / 2 - 0.3 && Math.abs(c.x - HIDE.x) < HIDE.w / 2;
  if (!inside) { pts.push([HIDE.x, HIDE.z + HIDE.d / 2 + 1.0]); pts.push([HIDE.x, HIDE.z + HIDE.d / 2 - 1.6]); }
  // walk down the wide center aisle to the cage row, then along the row aisle to the cage front
  pts.push([HIDE.x, cage.z + 1.9]);
  pts.push([cage.x, cage.z + 1.9]);
  pts.push([cage.x, cage.z + 1.1]);
  return pts;
}
function updateNpcChase(c, dt) {
  const a = c.prey;
  if ((c.state === 'npcChase' || c.state === 'npcCarry') && c.distractT > 0 && !(c.state === 'npcCarry' && (!a || !a.cage))) {
    c.distractT -= dt;
    const A = catcherRescueAnchor(c);
    if (!A.inVan) { c.yaw = Math.atan2(cat.pos.x - c.x, cat.pos.z - c.z); personAnim(c.P, 'idle'); }
    c.movingNpc = false;
    return true;
  }
  if (c.state === 'npcChase') {
    if (!a || (!animalCatchable(a) && a.state !== 'flee') || (a && roamSafe(a.x, a.z))) { c.prey = null; c.state = c.role === 'guard' ? 'guard' : 'sneak'; c.chaseT = 0; return true; }
    c.chaseT = (c.chaseT || 0) + dt;
    const d = Math.hypot(a.x - c.x, a.z - c.z);
    if (d > 26 || c.chaseT > 16 || save.catchers === false) { c.prey = null; c.state = c.role === 'guard' ? 'guard' : (c.fromVan ? 'returnVan' : 'leave'); c.t = 7; c.chaseT = 0; spawnHeart(c.x, 2.1, c.z, '❓'); return true; }
    if (d < 1.15) { npcCatch(c, a); return true; }
    personAnim(c.P, d < 6 ? 'run' : 'sneak');
    moveCatcherSmart(c, a.x, a.z, d < 6 ? 2.75 : 1.8, dt, c.role === 'guard');
    catcherPushOut(c, c.role === 'guard');
    c.movingNpc = true;
    // self-aware: prey ran somewhere a catcher can't reach -> give up instead of pacing at a wall
    c.unreachT = catcherTargetUnreachable(c) ? (c.unreachT || 0) + dt : 0;
    if (c.unreachT > 2.5) { c.unreachT = 0; c.prey = null; c.state = c.role === 'guard' ? 'guard' : (c.fromVan ? 'returnVan' : 'leave'); c.t = 7; c.chaseT = 0; spawnHeart(c.x, 2.1, c.z, '❓'); }
    return true;
  }
  if (c.state === 'npcCarry') {
    if (!a || !a.cage) {
      if (VAN_PATROL.carrier === c) { VAN_PATROL.carrier = null; VAN_PATROL.state = 'drive'; VAN_PATROL.cd = 16; }
      c.npcRide = null; c.state = 'leave'; c.t = 5; return true;
    }
    makeHideout(); makePatrolVan();
    const V = VAN_PATROL;
    if (!c.npcRide) {
      const insideAC = c.role === 'guard' || inAnimalControl(c.x, c.z);
      c.npcRide = { phase: insideAC ? 'toCage' : 'toVan', t: 0, useVan: !insideAC, rp: nearestRoadPoint(c.x, c.z), approachPts: [], approachIdx: 0, drivePts: [], driveIdx: 0, cageStep: 0, vanClaimed: false };
    }
    const R = c.npcRide; R.t += dt;

    if (R.phase === 'toVan') {
      personAnim(c.P, 'carry');
      if (c.carrier) c.carrier.position.set(0, CARRY_HOLD_Y, CARRY_HOLD_Z);
      V.obj.visible = true;
      // Claim the van once it is free (not already carrying another animal)
      if (!R.vanClaimed && (!V.carrier || V.carrier === c) && (V.state === 'drive' || V.state === 'braking' || V.state === 'stopped')) {
        V.carrier = c; R.vanClaimed = true;
        R.rp = nearestRoadPoint(c.x, c.z);
        const vanNear = Math.hypot(V.x - R.rp.x, V.z - R.rp.z) <= 14 || Math.hypot(V.x - c.x, V.z - c.z) <= 14;
        if (vanNear || Math.hypot(V.x - R.rp.x, V.z - R.rp.z) <= 4.5) {
          R.approachPts = []; V.state = 'loading'; V.speed = 0;
        } else {
          R.approachPts = buildRoadPath(V.x, V.z, R.rp.x, R.rp.z);
          R.approachIdx = 0; V.state = 'approach';
        }
      }
      // Drive the van smoothly along the road to pick up the catcher if approaching
      if (R.vanClaimed && V.state === 'approach' && R.approachPts.length) {
        const [ax, az] = R.approachPts[R.approachIdx];
        const dRp = Math.hypot(R.rp.x - V.x, R.rp.z - V.z);
        if (dRp < 2.6) {
          V.speed = 0; V.state = 'loading';
        } else {
          const ad = vanDriveToward(V, ax, az, dt, R.approachIdx >= R.approachPts.length - 1, 7.2);
          if (ad < 1.3) {
            R.approachIdx++;
            if (R.approachIdx >= R.approachPts.length) { V.state = 'loading'; V.speed = 0; }
          }
        }
      }
      // Catcher carries the animal around walls/buildings to the stopped van (or road pickup curb while waiting)
      const tx = (R.vanClaimed && V.state === 'loading') ? (V.x - Math.sin(V.yaw) * 2.5) : R.rp.x;
      const tz = (R.vanClaimed && V.state === 'loading') ? (V.z - Math.cos(V.yaw) * 2.5) : R.rp.z;
      const rem = moveCatcherSmart(c, tx, tz, 2.6, dt, false);
      catcherPushOut(c, false);
      if (R.vanClaimed && V.state === 'loading' && rem < 1.55) {
        R.phase = 'loadVan'; R.t = 0; personAnim(c.P, 'grab');
      }
      return true;
    }

    if (R.phase === 'loadVan') {
      personAnim(c.P, 'grab');
      c.yaw = Math.atan2(V.x - c.x, V.z - c.z);
      if (c.carrier) {
        const u = Math.min(1, R.t / 0.7);
        c.carrier.position.set(0, CARRY_HOLD_Y + u * 0.2, CARRY_HOLD_Z + u * 0.55);
      }
      if (R.t >= 0.8) {
        R.phase = 'drive'; R.t = 0;
        R.drivePts = buildRoadPath(V.x, V.z, 112, -84);
        R.driveIdx = 0;
        c.P.root.visible = false;
        animalVisible(a, false);
        V.state = 'npcDrive';
        chip('🚐 Taking ' + a.name + ' to Animal Control!');
      }
      return true;
    }

    if (R.phase === 'drive') {
      V.obj.visible = true;
      const tgt = R.drivePts[R.driveIdx] || [112, -84];
      const isLast = R.driveIdx >= R.drivePts.length - 1;
      const dd = Math.hypot(tgt[0] - V.x, tgt[1] - V.z);
      if (dd < (isLast ? 0.95 : 1.8)) {
        R.driveIdx++;
        if (R.driveIdx >= R.drivePts.length) {
          // Arrived at Animal Control drop-off bay: park cleanly and step out
          V.x = 112; V.z = -84; V.yaw = -Math.PI / 2; V.speed = 0;
          V.state = 'unloading';
          V.obj.position.set(V.x, 0, V.z); V.obj.rotation.y = V.yaw;
          c.x = V.x; c.z = V.z - 2.1; c.yaw = Math.PI;
          c.P.root.visible = true; c.P.root.position.set(c.x, 0, c.z);
          if (c.carrier) c.carrier.position.set(0, CARRY_HOLD_Y, CARRY_HOLD_Z);
          setAnimalPos(a, c.x, c.z, 0.55); animalVisible(a, true);
          R.phase = 'unloadVan'; R.t = 0;
          return true;
        }
      } else {
        vanDriveToward(V, tgt[0], tgt[1], dt, isLast, 7.6);
      }
      c.x = V.x; c.z = V.z; c.P.root.position.set(c.x, 0, c.z);
      setAnimalPos(a, V.x, V.z, 1.0);
      return true;
    }

    if (R.phase === 'unloadVan') {
      V.speed = 0; V.state = 'unloading';
      personAnim(c.P, R.t < 0.55 ? 'grab' : 'carry');
      c.yaw = R.t < 0.55 ? 0 : Math.PI;
      if (c.carrier) {
        const u = Math.min(1, R.t / 0.55);
        c.carrier.position.set(0, 0.7 + u * (CARRY_HOLD_Y - 0.7), 0.85 - u * (0.85 - CARRY_HOLD_Z));
      }
      if (R.t >= 0.9) {
        if (c.carrier) c.carrier.position.set(0, CARRY_HOLD_Y, CARRY_HOLD_Z);
        R.phase = 'toCage'; R.t = 0; c.path = null; c.step = 0;
      }
      return true;
    }

    if (R.phase === 'toCage') {
      if (W.animalControl && W.animalControl.b) W.animalControl.b.forceOpen = true;
      personAnim(c.P, 'carry');
      if (c.carrier) c.carrier.position.set(0, CARRY_HOLD_Y, CARRY_HOLD_Z);
      if (!c.path) { c.path = npcCarryPath(c, a.cage); c.step = 0; }
      const [wx, wz] = c.path[Math.min(c.step, c.path.length - 1)];
      const rem = moveCatcherSmart(c, wx, wz, 2.5, dt, true);
      catcherPushOut(c, true);
      if (c.step >= c.path.length - 1 && rem < 1.5) a.cage.door.rotation.y = -1.35;
      c.carryT = (c.carryT || 0) + dt;
      if (rem < 0.42 || c.carryT > 35) {
        c.step++; c.carryT = 0;
        if (c.step >= c.path.length) {
          // Put the animal into its own separate empty cage
          const cage = a.cage;
          if (c.carrier) { c.P.root.remove(c.carrier); c.carrier = null; }
          a.state = 'caged'; a.by = null; setAnimalPos(a, cage.x, cage.z, 0.09); animalFace(a, 0); animalVisible(a, true);
          cage.door.rotation.y = 0; cage.open = 0;
          spawnHeart(cage.x, 1.3, cage.z, '🔒');
          chip('🐾 ' + a.name + ' got caught! Rescue them at Animal Control!');
          try { tone(420, 0.18, 'triangle', 0.08, -80); } catch (e) {}
          const usedVan = R.useVan;
          c.prey = null; c.path = null; c.npcRide = null;
          if (c.role === 'guard') {
            if (W.animalControl && W.animalControl.b) setTimeout(() => { if (W.animalControl && W.animalControl.b) W.animalControl.b.forceOpen = false; }, 2500);
            c.state = 'guard'; c.chaseT = 0;
          } else if (usedVan) {
            c.exitPts = [
              [cage.x, cage.z + 1.9],
              [HIDE.x, cage.z + 1.9],
              [HIDE.x, HIDE.z + HIDE.d / 2 - 1.4],
              [HIDE.x, HIDE.z + HIDE.d / 2 + 1.0],
              [V.x, V.z - 2.0],
            ];
            c.state = 'exitCenter'; c.t = 0; c.exitStep = 0;
          } else {
            if (W.animalControl && W.animalControl.b) setTimeout(() => { if (W.animalControl && W.animalControl.b) W.animalControl.b.forceOpen = false; }, 2500);
            c.state = 'leave'; c.t = 6; c.chaseT = 0;
          }
        }
      }
      return true;
    }
    return true;
  }
  return false;
}
function rescueAnimalFromCage(cage) {
  const a = playableCatcherPrey().find(q => q.cage === cage && q.state === 'caged');
  if (!a) return false;
  cage.opening = true;
  try { sfx.pop(); } catch (e) {}
  setTimeout(() => {
    a.cage = null; cage.occupant = null; cage.opening = false; cage.open = 0;
    if (a.sister && a.n) a.n.acHeld = false;
    let [x, z] = [cage.x, cage.z + 1.3];
    a.state = a.sister ? 'roam' : 'happy'; a.happyT = 1.6;
    setAnimalPos(a, x, z, 0.035); animalFace(a, 0); animalVisible(a, true);
    if (!a.sister) { a.wait = 0; a.exitAC = inAnimalControl(a.x, a.z); const sp = roamPickSpot(HIDE.x, HIDE.z + HIDE.d / 2 + 6); a.tx = sp[0]; a.tz = sp[1]; }
    if (a.sister && a.n) { a.n.task = null; }
    spawnHeart(x, 1.2, z, '💖'); spawnHeart(x + 0.4, 1.5, z, '🎉');
    try { sfx.fanfare(); } catch (e) {}
    try { worldCoin(15, x, 0.6, z); } catch (e) {}
    chip('💖 ' + a.name + ': Thank you for rescuing me! +15 🪙');
    try { dq('rescue'); } catch (e) {}
  }, 500);
  return true;
}
function cageHasAnimal(k) { return !!k.occupant && k.occupant !== 'player' && allPreyAnimals().some(a => a.cage === k && a.state === 'caged'); }

// ---------- hooks into the game ----------
const _wctx = W.context;
W.context = function (a) {
  if (a === cat && started) {
    const fd = Math.hypot(cat.pos.x - FISHSPOT.x, cat.pos.z - FISHSPOT.z);
    if (fd < 1.8 && !FISH.on) return { kind: 'act', ico: '🎣', fx: '🐟', x: FISHSPOT.x, z: FISHSPOT.z - 1.5, y: 0, fn: fishStart };
    const sh = shopSpot(); if (sh && Math.hypot(cat.pos.x - sh.x, cat.pos.z - sh.z) < 1.8) return { kind: 'act', ico: '🛍️', fx: '🧸', x: sh.x, z: sh.z, fn: () => { actNarr('Shop'); openShop(); } };
    for (const k of HIDE.cages) if (((k.rid && !k.rescued) || k.captive || cageHasAnimal(k) || (typeof MP !== 'undefined' && MP && MP.enabled && MP.remoteInCage(k.i))) && !k.opening && Math.hypot(cat.pos.x - k.x, cat.pos.z - (k.z + 0.9)) < 1.6) return { kind: 'act', ico: '🔓', fx: '🐱', x: k.x, z: k.z + 0.7, fn: () => openCage(k) };
    for (const c of CRIT) if (c.away <= 0 && c.obj.visible && Math.hypot(cat.pos.x - c.x, cat.pos.z - c.z) < 1.3) return { kind: 'act', ico: c.kind === 'butterfly' ? '🦋' : '🐭', fx: '🐾', x: c.x, z: c.z, y: 0, fn: () => { cat.yaw = Math.atan2(c.x - cat.pos.x, c.z - cat.pos.z); cat.state = 'pounce'; cat.stateT = 0.35; catchCritter(c); } };
    for (const c of CATCH.list) if (catcherCarryingAnimal(c) && c.P && c.P.root) { const A = catcherRescueAnchor(c); if ((A.inVan || c.P.root.visible) && Math.hypot(cat.pos.x - A.x, cat.pos.z - A.z) < RESCUE_SWAT_REACH + 0.3) return { kind: 'act', ico: '🐾', fx: '💖', x: A.x, z: A.z, y: 0, fn: () => { if (!A.inVan) cat.yaw = Math.atan2(c.x - cat.pos.x, c.z - cat.pos.z); try { clawSwipe(); } catch (e) { swatCatcher(c); } } }; }
    for (const c of CATCH.list) if (c.P && c.P.root && c.P.root.visible && (c.state === 'sneak' || c.state === 'grab' || c.state === 'npcChase' || c.state === 'npcCarry') && Math.hypot(cat.pos.x - c.x, cat.pos.z - c.z) < 1.8) return { kind: 'act', ico: '🐾', fx: '💫', x: c.x, z: c.z, y: 0, fn: () => { cat.yaw = Math.atan2(c.x - cat.pos.x, c.z - cat.pos.z); try { clawSwipe(); } catch (e) { swatCatcher(c); } } };
  }
  return _wctx(a);
};
const _dwt = doWorldThing;
doWorldThing = function (o) { if (o && o.kind === 'act') { o.fn(); return; } return _dwt(o); };
const _clawHit = clawHit;
clawHit = function () {
  let hits = _clawHit();
  for (const c of CATCH.list) {
    if (!c.P || !c.P.root) continue;
    const carrying = catcherCarryingAnimal(c), A = carrying ? catcherRescueAnchor(c) : { x: c.x, z: c.z, inVan: false };
    if (!A.inVan && !c.P.root.visible) continue;
    if (carrying) {   // generous: any direction within ~2.9 m (or of the van while it's being driven)
      if (Math.hypot(A.x - cat.pos.x, A.z - cat.pos.z) <= RESCUE_SWAT_REACH + (A.inVan ? 0.6 : 0) || inFront(A.x, A.z, RESCUE_SWAT_REACH + 0.4, -0.3)) { if (swatCatcher(c)) hits++; }
    } else if ((c.state === 'sneak' || c.state === 'grab' || c.state === 'stumble' || c.state === 'npcChase' || c.state === 'npcCarry') && inFront(c.x, c.z, 1.9, 0.0)) { if (swatCatcher(c)) hits++; }
  }
  for (const c of CRIT) if (c.away <= 0 && c.obj.visible && inFront(c.x, c.z, 1.5, 0.0) && Math.abs(c.y - cat.pos.y) < 1.5) { catchCritter(c); hits++; }
  return hits;
};
const _updCat = updateCat;
updateCat = function (dt) { if (cat.caught || CATCH.held || CATCH.inCage) { holdCat(dt); return; } return _updCat(dt); };
const _unstuck = unstuck;
unstuck = function (...a) { if ((a[0] === cat || a[0] === undefined) && (cat.caught || CATCH.inCage)) return; return _unstuck(...a); };
function updateActs(dt) {
  if (!started) return;
  try { makeFolk(); makeParkVisitors(); makeMiso(); makeRex(); makeCritters(); if (!HIDE.made && W.isAway()) makeHideout(); } catch (e) { console.warn(e); }
  if (!playing) return;
  try { updateFishing(dt); } catch (e) { console.warn(e); }
  try { updateCritters(dt); } catch (e) { console.warn(e); }
  try { updateTreasure(dt); } catch (e) { console.warn(e); }
  try { updateCourseRace(dt); } catch (e) { console.warn(e); }
  try { updateFolk(dt); } catch (e) { console.warn(e); }
  try { updateParkVisitors(dt); } catch (e) { console.warn(e); }
  try { updateMiso(dt); } catch (e) { console.warn(e); }
  try { updateRex(dt); } catch (e) { console.warn(e); }
  try { updateDecor(dt); } catch (e) { console.warn(e); }
  try { updateCatchers(dt); } catch (e) { console.warn(e); }
  try { if (npcLife) npcLife.update(dt); } catch (e) { console.warn(e); }
  try { acsFrame(dt); } catch (e) { console.warn('world sync', e); }
  safe('cagePolish', () => updateCagePolish());
}
const _uca = updateCourseAssist;
updateCourseAssist = function (dt) { _uca(dt); updateActs(dt); };

// start-up: preload catcher/van/carrier GLBs, wire building door actors, restore decor/quests/treasure
(function actsInit() {
  W.extraDoorActors = () => CATCH.list.filter(c => c.P && c.P.root && c.P.root.visible).map(c => ({ x: c.x, z: c.z }));
  for (const p of ['models/catcher.glb', 'models/catcher2.glb', 'models/catcher_female.glb', 'models/carrier.glb', 'models/van.glb']) {
    actGlb(p).catch(() => {});
  }
  const D = decorSave(); for (const p of D.placed) decorPlaceObj(p);
  dqEnsure(); dqBtn.classList.toggle('dot', save.daily.list.some(x => !x.done));
  if (save.treasure) { Object.assign(TREASURE, save.treasure, { on: true, digs: 0 }); W.places.push({ id: 'treasure', icon: '❌', label: 'Treasure hunt', x: TREASURE.pinX, z: TREASURE.pinZ, area: W.areaOf(TREASURE.pinX, TREASURE.pinZ) }); }
  else setTimeout(treasureNew, 1500);
  if (!W.places.find(p => p.id === 'hideout')) W.places.push({ id: 'hideout', icon: '🚐', label: 'Animal Control', x: HIDE.x, z: HIDE.z + HIDE.d / 2 + 3.2, area: 'town' });
  npcLife = createNpcLife({
    THREE,
    getCat: () => cat,
    getNpcs: () => npcs,
    W, ROAM, PARKV, CRIT, ACTIVITIES, yarn, interact,
    headBubble, spawnHeart, dayInfo, groundY, freeAt,
    npcBlocked, npcInside, roamSafe, roamPickSpot, nearestChaserTo,
    finishTask, startTask, tagalongTask, playAnimOn, personAnim, personUpdate,
    mumble, socialBusy, FOLK,
    // NPC voices go through the same single-voice player (VQ) as the narrator and cat talk.
    // Only starts when nothing else is speaking, never queues, respects the voice/sound settings and app-away pause.
    playVoiceClip: (url) => {
      try {
        if (!save.voice || !save.sound) return null;
        if (typeof AUDIO_AWAY !== 'undefined' && AUDIO_AWAY) return null;
        if (VQ.busy() || VQ.q.some(e => !e._dropped)) return null;
        return VQ.play(url + '?v=20261218v', 'cat');
      } catch (e) { return null; }
    },
    voiceBusy: () => VQ.busy() || VQ.q.some(e => !e._dropped),
  });
})();
function countBodies() {
  const counts = {};
  const add = id => { counts[id] = (counts[id] || 0) + 1; };
  if (cat && cat.model && activeId) add(activeId);
  for (const n of npcs) if (n.model && n.root && n.root.parent === scene) add(n.id);
  if (HIDE && HIDE.cages) for (const k of HIDE.cages) if (k.captive && k.pet && k.pet.root && k.pet.root.parent === scene) add(k.captive);
  for (const r of ROAM.list) if (r.ag && r.ag.root && r.ag.root.parent === scene && r.ag.root.visible) add(r.key);
  return { counts, activeId, npcIds: npcs.map(n => ({ id: n.id, acHeld: !!n.acHeld, x: +n.pos.x.toFixed(1), z: +n.pos.z.toFixed(1) })), cagedPlayer: CATCH.inCage ? CATCH.inCage.i : null, captives: (HIDE.cages || []).filter(k => k.captive).map(k => ({ i: k.i, id: k.captive })), sisterRoam: ROAM.sisters.map(s => ({ id: s.n && s.n.id, state: s.state, cage: s.cage ? s.cage.i : null })) };
}
window.__acts = { get VAN_PATROL() { return VAN_PATROL; }, rescueCarriedAnimal, meowDistractCatchers, catcherCarryingAnimal, catcherRescueAnchor, get npcLife() { return npcLife; }, catcherNav, moveCatcherSmart, catcherCanStep, ROAM, countBodies, catcherBlocked, stepCatcherToward, switchSister, travelTo, cageBusy, freeCage, catcherPickPrey, npcCatch, rescueAnimalFromCage, allPreyAnimals, roamSpotOk, PARKV, FISH, CRIT, TREASURE, CRACE, FOLK, CATCH, HIDE, DECO, ROAD_NODES, nearestRoadPoint, buildRoadPath, spawnCatcher, catchPlayer, toCage, openCage, fishStart, treasureNew, openShop, openDecorate, openDaily, decorCarry, makeHideout, swatCatcher, doDodge, wiggleTap, stepCatchers: dt => updateCatchers(dt), dq, hasEscapeKey, switchToRescuer, escapeKeyTap, setActXp: n => { save.actXp = n; persist(); updateStatus(); }, testCoins: n => { save.coins = (save.coins || 0) + n; persist(); updateWorldHud(); } };

// ---------- audio and the phone's Control Center / app switch: pause cleanly, resume cleanly ----------
var AUDIO_AWAY = false;
function audioAway(on) {
  if (AUDIO_AWAY === on) return; AUDIO_AWAY = on;
  if (on) { for (const id of ['home', 'outdoor', 'play']) musPause(id); VQ.stopAll(); try { if (AC && AC.state === 'running') AC.suspend(); } catch (e) {} }
  else { try { if (AC && AC.state !== 'running') AC.resume(); } catch (e) {} }
}
addEventListener('blur', () => audioAway(true));
addEventListener('pagehide', () => audioAway(true));
addEventListener('focus', () => audioAway(false));
addEventListener('pageshow', () => audioAway(false));
document.addEventListener('visibilitychange', () => audioAway(document.hidden));
addEventListener('pointerdown', () => { if (AUDIO_AWAY) audioAway(false); }, true);
try {
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: 'Purrvale', artist: 'Music' });
    navigator.mediaSession.setActionHandler('pause', () => { save.music = false; persist(); for (const id of ['home', 'outdoor', 'play']) musPause(id); try { refreshSettings && refreshSettings(); } catch (e) {} });
    navigator.mediaSession.setActionHandler('play', () => { save.music = true; persist(); try { refreshSettings && refreshSettings(); } catch (e) {} });
  }
} catch (e) {}
const _updMus2 = updateMusic;
updateMusic = function (dt) { if (AUDIO_AWAY) return; return _updMus2(dt); };

// ---------- patrolling white Animal Control van: strictly on asphalt roads, OBB + forward safety brake ----------
const VAN_ROUTE = [
  [-22, -13], [18, -13], [58, -13], [93, -13], [126, -13],
  [126, -50], [126, -84], [112, -84], [126, -84], [126, -50], [126, -13],
  [93, -13], [58, -13], [18, -13],
];
const VAN_PATROL = { made: false, obj: null, wp: 2, x: 58, z: -13, yaw: Math.PI / 2, speed: 0, state: 'drive', officer: null, carrier: null, cd: 10, t: 0, braked: false };

function makePatrolVan() {
  if (VAN_PATROL.made) return; VAN_PATROL.made = true;
  const v = new THREE.Group(), ph = new THREE.Group(), trim = primMat('#5b7da8');
  const vb = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.6, 4.2), primMat('#f4f6f8')); vb.position.y = 1.15; ph.add(vb);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.7, 1.0), new THREE.MeshPhysicalMaterial({ color: '#9fd0ff', roughness: 0.1 })); cab.position.set(0, 1.55, 1.7); ph.add(cab);
  const vs = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.22, 4.22), trim); vs.position.y = 1.0; ph.add(vs);
  const pWheels = [];
  for (const [sx, sz] of [[-1, -1.45], [1, -1.45], [-1, 1.36], [1, 1.36]]) {
    const wh = makeSpinWheel(0.36, 0.24, sz > 0);
    wh.pivot.position.set(sx * 0.9, 0.36, sz);
    ph.add(wh.pivot);
    pWheels.push(wh.spin);
  }
  v.userData.wheels = pWheels; v.userData.wheelR = 0.36;
  v.add(ph); v.position.set(VAN_PATROL.x, 0, VAN_PATROL.z); v.rotation.y = VAN_PATROL.yaw; scene.add(v); VAN_PATROL.obj = v;
  if (ACT_MODELS.van && ACT_MODELS.van.glb) actGlb(ACT_MODELS.van.glb).then(gl => {
    const vm = gl.scene.clone(true);
    const bb = new THREE.Box3().setFromObject(vm), sz = bb.getSize(new THREE.Vector3()), sc = 4.6 / Math.max(0.01, sz.x, sz.z);
    if (sz.x > sz.z) vm.rotation.y = Math.PI / 2;
    vm.scale.setScalar(sc); vm.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(vm);
    vm.position.set(-(b2.min.x + b2.max.x) * 0.5, -b2.min.y, -(b2.min.z + b2.max.z) * 0.5);
    vm.traverse(n => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; n.frustumCulled = false; } });
    v.remove(ph); v.add(vm); v.userData.loaded = true;
    attachVanWheels(v);
  }).catch(() => {});
}

// Oriented bounding box & forward safety brake (2.2m x 4.8m): never clip through pets, catchers, or carriers!
function vanForwardBlocked(V) {
  const sy = Math.sin(V.yaw), cy = Math.cos(V.yaw);
  const checkPt = (px, pz) => {
    const rx = px - V.x, rz = pz - V.z;
    const fwd = rx * sy + rz * cy;
    const lat = rx * cy - rz * sy;
    return fwd > -0.4 && fwd < 5.2 && Math.abs(lat) < 1.65;
  };
  if (!cat.caught && checkPt(cat.pos.x, cat.pos.z)) return true;
  for (const n of npcs) if (n.pos && n.model && checkPt(n.pos.x, n.pos.z)) return true;
  for (const c of CATCH.list) if (c.P && c.P.root && c.P.root.visible && checkPt(c.x, c.z)) return true;
  return false;
}

function vanPushOutOBB(V) {
  if (cat.caught) return;
  const sy = Math.sin(V.yaw), cy = Math.cos(V.yaw);
  const rx = cat.pos.x - V.x, rz = cat.pos.z - V.z;
  const fwd = rx * sy + rz * cy;
  const lat = rx * cy - rz * sy;
  const halfL = 2.55, halfW = 1.28;
  if (Math.abs(fwd) < halfL && Math.abs(lat) < halfW) {
    const penF = halfL - Math.abs(fwd), penL = halfW - Math.abs(lat);
    let nf = fwd, nl = lat;
    if (penL < penF) nl = (lat >= 0 ? 1 : -1) * (halfW + 0.06);
    else nf = (fwd >= 0 ? 1 : -1) * (halfL + 0.06);
    const nx = V.x + nf * sy + nl * cy, nz = V.z + nf * cy - nl * sy;
    if (freeAt(nx, nz)) { cat.pos.x = nx; cat.pos.z = nz; }
  }
}

function updatePatrolVan(dt) {
  if (!started) return;
  if (!W.isAway() && !VAN_PATROL.carrier) { if (VAN_PATROL.obj) VAN_PATROL.obj.visible = false; return; }
  makePatrolVan();
  const V = VAN_PATROL; V.obj.visible = true;
  // Watchdog: if the catcher holding the van disappeared or stopped carrying, resume patrol cleanly
  if (V.carrier && (!CATCH.list.includes(V.carrier) || !['carry', 'npcCarry', 'exitCenter'].includes(V.carrier.state))) {
    V.carrier = null;
    if (V.state === 'loading' || V.state === 'unloading' || V.state === 'approach' || V.state === 'npcDrive') {
      V.state = 'drive'; V.cd = 16;
    }
  }
  if (V.cd > 0) V.cd -= dt;
  const dc = Math.hypot(cat.pos.x - V.x, cat.pos.z - V.z);
  V.braked = false;

  if (V.state === 'loading' || V.state === 'unloading' || V.state === 'approach' || V.state === 'npcDrive') {
    vanPushOutOBB(V);
    return;
  }

  let patrolSteer = 0, patrolMoved = 0;
  if (V.state === 'drive') {
    if (vanForwardBlocked(V)) {
      // Smooth full safety brake whenever a pet, catcher, or carrier is ahead!
      V.braked = true;
      V.speed = Math.max(0, V.speed - dt * 11);
      patrolMoved = V.speed * dt;
      V.x += Math.sin(V.yaw) * patrolMoved; V.z += Math.cos(V.yaw) * patrolMoved;
    } else {
      const [tx, tz] = VAN_ROUTE[V.wp];
      const dx = tx - V.x, dz = tz - V.z, d = Math.hypot(dx, dz);
      if (d < 1.3) V.wp = (V.wp + 1) % VAN_ROUTE.length;
      else {
        const wantYaw = Math.atan2(dx, dz);
        let da = wantYaw - V.yaw; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
        V.yaw += da * Math.min(1, dt * 4.5);
        patrolSteer = da * 0.65;
        const maxSp = isCalm() ? 3.2 : (Math.abs(da) > 0.45 ? 3.4 : 5.2);
        V.speed += (maxSp - V.speed) * Math.min(1, dt * 2.8);
        patrolMoved = V.speed * dt;
        V.x += Math.sin(V.yaw) * patrolMoved; V.z += Math.cos(V.yaw) * patrolMoved;
      }
    }
    // Spot the player outdoors -> pull up and smoothly brake to a complete stop before officer steps out!
    const roaming = CATCH.list.filter(x => x.role !== 'guard' && x.state !== 'exitCenter').length;
    if (V.cd <= 0 && dc < 13 && !catHidden() && catchersAllowed() && roaming < 2 && !V.officer) {
      V.state = 'braking'; V.t = 0; spawnHeart(V.x, 2.6, V.z, '🚐');
    }
  } else if (V.state === 'braking') {
    V.speed = Math.max(0, V.speed - dt * 8.5);
    patrolMoved = V.speed * dt;
    V.x += Math.sin(V.yaw) * patrolMoved; V.z += Math.cos(V.yaw) * patrolMoved;
    V.t += dt;
    if (V.speed <= 0.08 || V.t > 1.2) {
      V.state = 'stopped'; V.speed = 0; V.t = 0;
      const sx = V.x - Math.cos(V.yaw) * 1.25, sz = V.z + Math.sin(V.yaw) * 1.25;
      const ex = V.x - Math.cos(V.yaw) * 2.35, ez = V.z + Math.sin(V.yaw) * 2.35;
      const slot = (CATCH.patrolSeq++ % 2 === 0) ? 'catcher' : 'catcher_patrol2';
      const P = makePerson(slot, 1), bar = hpBar(); bar.position.y = 2.15; P.root.add(bar);
      const cue = emojiSprite('🚐', 0.55); cue.position.y = 2.55; P.root.add(cue);
      const oc = { P, x: sx, z: sz, exitTx: ex, exitTz: ez, yaw: Math.atan2(ex - sx, ez - sz), hp: 100, state: 'exitVan', t: 0, chaseT: 0, bar, cue, carrier: null, role: 'patrol', fromVan: true };
      P.root.position.set(sx, 0, sz); CATCH.list.push(oc); V.officer = oc;
      actNarr('Catchers'); actSay('Uh oh! A catcher! Run!');
    }
  } else if (V.state === 'stopped') {
    V.speed = 0;
    if (!V.officer || !CATCH.list.includes(V.officer)) { V.officer = null; V.state = 'drive'; V.cd = 20; }
  }
  V.obj.position.set(V.x, Math.sin(performance.now() / 90) * (V.speed > 0.3 ? 0.015 : 0), V.z);
  V.obj.rotation.y = V.yaw;
  spinVehicleWheels(V.obj, patrolMoved, patrolSteer, dt);
  vanPushOutOBB(V);
}

// ===================== MULTIPLAYER + CLANS + CO-OP CAGE RESCUE (GFA-3) =====================
const MP_PRESET_NAMES = new Set([
  ...Object.values(ANIMALS).map(a => a.name),
  ...NAME_PICKS.map(p => p[1]),
]);
function mpSanitizeName(n) {
  if (typeof n === 'string' && MP_PRESET_NAMES.has(n)) return n;
  // Purrvale account usernames (already checked by accounts.js: 3-18 letters/numbers/space/_/- + bad-word filter)
  try { if (typeof n === 'string' && typeof window.__purrvaleNameOk === 'function' && window.__purrvaleNameOk(n)) return n.trim().replace(/\s+/g, ' '); } catch (e) {}
  // custom character / pet names chosen by other players (validated the same kid-safe way)
  try { if (typeof n === 'string' && pvCharNameOk(n)) return pvCleanCharName(n); } catch (e) {}
  return (ANIMALS[activeId] && ANIMALS[activeId].name) || 'Sunny';
}

let mpPendingRoom = 'pub-1', mpPendingCode = null;
const mpCodeDraft = [];
let clanPickBadge = CLAN_BADGES[0].id, clanPickNameIdx = 0;

const MP = createMultiplayer({
  scene,
  getSave: () => save,
  persist: () => persist(),
  joinFriendRoom: (roomId, inGame) => { if (!/^pub-\d{1,3}$/.test(roomId || '')) return; try { sfx.pop(); } catch (e) {} if (inGame) switchMpRoom(roomId, null); else enterMpPicker(roomId, null); },
  camera,
  getCat: () => cat,
  getActiveId: () => activeId,
  getSafeName: () => { try { const u = window.__purrvaleUsername; if (typeof u === 'string' && u && typeof window.__purrvaleNameOk === 'function' && window.__purrvaleNameOk(u)) return u; } catch (e) {} try { const role = currentPlayRole(); if (role === 'catcher' || role === 'police') { const rn = pvCustomCharName(role); if (rn) return rn; } } catch (e) {}
    const cn = catName(); if (!PV_FIXED_NAME_IDS.has(activeId) && pvCustomCharName(activeId)) return cn;
    return mpSanitizeName(cn); },
  getAnim: () => cat._animName || 'idle',
  getCageIdx: () => (CATCH.inCage ? CATCH.inCage.i : -1),
  buildBody,
  attachBody,
  playAnimOn,
  headBubble,
  canTalk,
  say,
  animalSound,
  spawnHeart,
  sfx,
  getHide: () => HIDE,
  worldCoin,
  addActXp: n => { save.actXp = (save.actXp || 0) + (n || 1); persist(); updateStatus(); },
  findWheelItem,
  wheelLineFor: (it, id) => wheelLine(it, id),
  chip,
  unchipIf: needle => { if (actHud.innerHTML.includes(needle)) { unchip(); return true; } return false; },
  validAnimal: id => !!ANIMALS[id],
  sanitizeName: mpSanitizeName,
  onWorldEvent: (ev, p) => { if (/^pol_/.test(ev || '')) { try { if (window.__pol) window.__pol.onEvent(ev, p); } catch (e) { console.warn('police sync', e); } return; } if (/^boss_/.test(ev || '')) { try { if (ACTION_PACK && window.__actionPack) window.__actionPack.teamBoss.onEvent(ev, p); } catch (e) { console.warn('team boss sync', e); } return; } try { acsOnWorldEvent(ev, p); } catch (e) { console.warn('world sync', e); } },
  onRescuedByFriend: byName => {
    try { if (acsOnline() && !acsIsHost()) acsSendAct({ k: 'freed' }); else if (acsOnline()) delete ACS.caught[MP.pid]; } catch (e) {}
    if (CATCH.inCage) openCage(CATCH.inCage, false);
    chip('💖 ' + byName + ' 🔓');
    setTimeout(() => { if (actHud.innerHTML.includes(byName)) unchip(); }, 3500);
  },
  onStatus: () => { updateMpHud(); },
  onLobby: () => { renderMpRoomsUi(); },
  onRoomChange: roomId => {
    mpPendingRoom = roomId;
    chip('🌍 ' + (MP.publicWorldName(roomId) || roomId) + ' (full → moved)');
    setTimeout(() => { if (actHud.innerHTML.includes('moved')) unchip(); }, 4000);
    updateMpHud();
  },
  onClanUi: () => { if (!$('clanModal').classList.contains('hidden')) renderClanModal(); updateMpHud(); },
  getExtraState: () => (window.__pc && window.__pc.extraState) ? window.__pc.extraState() : null,
  onRemoteState: (r, p) => { if (window.__pc && window.__pc.onRemoteState) window.__pc.onRemoteState(r, p); },
  onEvent: (ev, p) => { if (window.__pc && window.__pc.onEvent) window.__pc.onEvent(ev, p); },
});
window.__mp = MP;
// Title screen may already be showing: start lobby presence so live online counts appear before joining
MP.watchLobby();

function updateMpHud() {
  const chipEl = $('mpChip'), clanBtn = $('btnClan');
  if (!chipEl || !clanBtn) return;
  const on = !!save.multiplayer;
  chipEl.classList.toggle('hidden', !on);
  clanBtn.classList.toggle('hidden', !on);
  if (!on) return;
  const code = MP.codeString();
  if (MP.status === 'connected') {
    chipEl.classList.remove('warn');
    chipEl.textContent = code ? code + ' · ' + MP.roomCount() + ' / ' + MP.maxRoomPlayers
      : '🌍 ' + MP.publicWorldName() + ' · ' + MP.roomCount() + ' / ' + MP.maxRoomPlayers;
  } else if (MP.status === 'connecting') {
    chipEl.classList.add('warn'); chipEl.textContent = '📡 ...';
  } else {
    chipEl.classList.add('warn'); chipEl.textContent = '📡 Offline';
  }
  clanBtn.textContent = MP.clan ? MP.clan.ico : '🛡️';
}

// ---- Title screen: Play Alone vs Play Together ----
const _titlePlay0 = $('btnTitlePlay').onclick;
$('btnTitlePlay').onclick = () => {
  save.multiplayer = false; persist();
  MP.disconnect();
  updateMpHud();
  if (_titlePlay0) _titlePlay0();
};

function renderCodeSlots() {
  const slots = $('mpCodeSlots');
  if (!slots) return;
  slots.innerHTML = '';
  for (let i = 0; i < 4; i++) {
    const sp = document.createElement('span');
    if (mpCodeDraft[i] != null) { sp.textContent = CODE_ICONS[mpCodeDraft[i]]; sp.className = 'filled'; }
    else sp.textContent = '❓';
    slots.appendChild(sp);
  }
  const j = $('btnMpJoinCode'); if (j) j.disabled = mpCodeDraft.length !== 4;
}

// ---- Public Worlds picker: live counts before joining (lobby presence) ----
const MP_MAX = MP.maxRoomPlayers;
function mpWorldRowsHtml(list, currentId) {
  return list.map(r => {
    const full = r.count >= MP_MAX;
    const here = r.id === currentId;
    const pct = Math.round(Math.min(1, r.count / MP_MAX) * 100);
    return '<button type="button" class="mpWorldRow' + (full ? ' full' : '') + (here ? ' here' : '') + '" data-room="' + r.id + '"' + (full && !here ? ' disabled' : '') + ' aria-label="world ' + r.n + ' ' + r.count + ' of ' + MP_MAX + '">' +
      '<span class="mwIco">' + (here ? '📍' : full ? '🔒' : '🌍') + '</span>' +
      '<span class="mwName">World ' + r.n + (here ? ' <small>(You)</small>' : '') + '</span>' +
      '<span class="mwBar"><i style="width:' + pct + '%"></i></span>' +
      '<span class="mwCount">' + (full ? 'Full · ' : '') + r.count + ' / ' + MP_MAX + '</span>' +
    '</button>';
  }).join('');
}
function renderMpRoomsUi() {
  const lobby = MP.lobby || { total: 0 };
  const total = lobby.total || 0;
  const badge = $('mpTitleOnline');
  if (badge) { badge.textContent = total > 0 ? '🟢 ' + total + ' online' : '🟢 Open'; badge.classList.toggle('live', total > 0); }
  const tot = $('mpOnlineTotal');
  if (tot) tot.textContent = total > 0 ? '🟢 ' + total + ' player' + (total === 1 ? '' : 's') + ' online now' : '🟢 Public Worlds · Open';
  const best = MP.bestPublicRoom();
  const qs = $('mpQuickSub');
  if (qs) qs.textContent = 'World ' + best.n + ' · ' + best.count + ' / ' + MP_MAX;
  const inGame = !$('mpRoomsModal').classList.contains('hidden');
  const cur = inGame && MP.enabled ? MP.roomId : null;
  const list = MP.publicRoomList();
  const wl = $('mpWorldList');
  if (wl && !$('mpLobby').classList.contains('hidden')) {
    wl.innerHTML = mpWorldRowsHtml(list, null);
    wl.querySelectorAll('[data-room]').forEach(b => { b.onclick = () => { if (b.disabled) return; try { sfx.pop(); } catch (e) {} enterMpPicker(b.dataset.room, null); }; });
  }
  const rl = $('mpRoomsList');
  if (rl && inGame) {
    rl.innerHTML = mpWorldRowsHtml(list, cur);
    rl.querySelectorAll('[data-room]').forEach(b => { b.onclick = () => { if (b.disabled) return; try { sfx.pop(); } catch (e) {} switchMpRoom(b.dataset.room, null); }; });
  }
  try { if (MP.renderFriendsUi) MP.renderFriendsUi(); } catch (e) {}
  const here = $('mpRoomsHere');
  if (here && inGame) {
    const code = MP.codeString();
    here.textContent = (code ? '🔑 ' + code : '🌍 ' + MP.publicWorldName()) + ' · ' + MP.roomCount() + ' / ' + MP_MAX + (total > 0 ? '   ·   🟢 ' + total + ' online' : '');
  }
}

function switchMpRoom(roomId, codeArr) {
  mpPendingRoom = roomId; mpPendingCode = codeArr;
  save.multiplayer = true; persist();
  MP.connect(roomId, codeArr);
  $('mpRoomsModal').classList.add('hidden');
  updateMpHud();
  chip(codeArr ? '🔑 ' + MP.codeString(codeArr) : '🌍 ' + MP.publicWorldName(roomId));
  setTimeout(() => unchip(), 2500);
}

const mpRoomsCodeDraft = [];
function renderRoomsCodeSlots() {
  const slots = $('mpRoomsCodeSlots'); if (!slots) return;
  slots.innerHTML = '';
  for (let i = 0; i < 4; i++) {
    const sp = document.createElement('span');
    if (mpRoomsCodeDraft[i] != null) { sp.textContent = CODE_ICONS[mpRoomsCodeDraft[i]]; sp.className = 'filled'; }
    else sp.textContent = '❓';
    slots.appendChild(sp);
  }
  const j = $('btnMpRoomsJoinCode'); if (j) j.disabled = mpRoomsCodeDraft.length !== 4;
}
function buildCodePad(pad, draft, rerender) {
  if (!pad || pad.children.length) return;
  CODE_ICONS.forEach((ico, idx) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = ico; b.setAttribute('aria-label', 'icon ' + (idx + 1));
    b.onclick = () => { if (draft.length < 4) { draft.push(idx); rerender(); try { sfx.pop(); } catch (e) {} } };
    pad.appendChild(b);
  });
}
function openMpRoomsModal() {
  if (!save.multiplayer) return;
  MP.watchLobby();
  $('mpRoomsModal').classList.remove('hidden');
  buildCodePad($('mpRoomsCodePad'), mpRoomsCodeDraft, renderRoomsCodeSlots);
  renderRoomsCodeSlots();
  renderMpRoomsUi();
}
if ($('btnMpRoomsClose')) $('btnMpRoomsClose').onclick = () => $('mpRoomsModal').classList.add('hidden');
if ($('btnMpRoomsClan')) $('btnMpRoomsClan').onclick = () => { $('mpRoomsModal').classList.add('hidden'); openClanModal(); };
if ($('btnMpRoomsFriend')) $('btnMpRoomsFriend').onclick = () => {
  const box = $('mpRoomsCodeBox'); const open = box.classList.toggle('hidden') === false;
  $('btnMpRoomsFriend').textContent = open ? '🔑 Friend Code ▴' : '🔑 Friend Code ▾';
};
if ($('btnMpRoomsMakeCode')) $('btnMpRoomsMakeCode').onclick = () => {
  mpRoomsCodeDraft.length = 0;
  for (let i = 0; i < 4; i++) mpRoomsCodeDraft.push(Math.floor(Math.random() * CODE_ICONS.length));
  renderRoomsCodeSlots(); try { sfx.pop(); } catch (e) {}
};
if ($('btnMpRoomsClearCode')) $('btnMpRoomsClearCode').onclick = () => { mpRoomsCodeDraft.length = 0; renderRoomsCodeSlots(); };
if ($('btnMpRoomsJoinCode')) $('btnMpRoomsJoinCode').onclick = () => {
  if (mpRoomsCodeDraft.length !== 4) return;
  const arr = mpRoomsCodeDraft.slice(0, 4);
  switchMpRoom(MP.codeToRoomId(arr), arr);
};
if ($('btnMpFriendToggle')) $('btnMpFriendToggle').onclick = () => {
  const box = $('mpCodeBox'); const open = box.classList.toggle('hidden') === false;
  $('btnMpFriendToggle').textContent = open ? '🔑 Friend Code ▴' : '🔑 Friend Code ▾';
  if (open) box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
};
if ($('btnMpQuick')) $('btnMpQuick').onclick = () => { const b = MP.bestPublicRoom(); try { sfx.pop(); } catch (e) {} enterMpPicker(b.id, null); };

function openMpLobby() {
  ac();
  MP.watchLobby();
  $('title').classList.add('hidden');
  $('mpLobby').classList.remove('hidden');
  buildCodePad($('mpCodePad'), mpCodeDraft, renderCodeSlots);
  renderCodeSlots();
  renderMpRoomsUi();
}

function enterMpPicker(roomId, codeArr) {
  save.multiplayer = true;
  if (!MP_PRESET_NAMES.has(catName())) { delete save.catNames[activeId]; }
  persist();
  mpPendingRoom = roomId; mpPendingCode = codeArr;
  $('mpLobby').classList.add('hidden');
  $('start').classList.remove('hidden');
  $('psCoinN').textContent = save.coins || 0;
  showPickTab('pick');
  enterStudio();
  updateMpHud();
}

if ($('btnTitleMp')) $('btnTitleMp').onclick = openMpLobby;
if ($('btnMpBack')) $('btnMpBack').onclick = () => { $('mpLobby').classList.add('hidden'); $('title').classList.remove('hidden'); };

if ($('btnMpMakeCode')) $('btnMpMakeCode').onclick = () => {
  mpCodeDraft.length = 0;
  for (let i = 0; i < 4; i++) mpCodeDraft.push(Math.floor(Math.random() * CODE_ICONS.length));
  renderCodeSlots(); try { sfx.pop(); } catch (e) {}
};
if ($('btnMpClearCode')) $('btnMpClearCode').onclick = () => { mpCodeDraft.length = 0; renderCodeSlots(); };
if ($('btnMpJoinCode')) $('btnMpJoinCode').onclick = () => {
  if (mpCodeDraft.length !== 4) return;
  const arr = mpCodeDraft.slice(0, 4);
  enterMpPicker(MP.codeToRoomId(arr), arr);
};

// Connect to the chosen multiplayer room once the player hits Play (and passes house pick if needed)
$('btnPlay').addEventListener('click', () => {
  if (!save.multiplayer) return;
  if (!groupOf() && !housePicked && $('housePick') && !$('housePick').classList.contains('hidden')) return;
  if (!MP.enabled || MP.roomId !== mpPendingRoom) MP.connect(mpPendingRoom, mpPendingCode);
  updateMpHud();
});

window.__mpAfterHouse = () => {
  if (save.multiplayer && (!MP.enabled || MP.roomId !== mpPendingRoom)) {
    MP.connect(mpPendingRoom, mpPendingCode);
    updateMpHud();
  }
};
$('hpList').addEventListener('click', () => setTimeout(() => window.__mpAfterHouse && window.__mpAfterHouse(), 400));

// ---- Clan Panel (Create / Join / Quests / Preset Clan Chat) ----
function renderClanModal() {
  const body = $('clanBody'); if (!body) return;
  const rc = $('clanRoomCode');
  if (rc) rc.textContent = MP.codeString() ? '🔑 ' + MP.codeString() : '🌍 ' + MP.roomId;
  if (MP.clan) {
    const c = MP.clan;
    $('clanTitle').textContent = c.ico + ' ' + c.name;
    const q = CLAN_QUESTS[c.questIdx % CLAN_QUESTS.length];
    const pct = Math.min(100, Math.round((c.questN || 0) / q.goal * 100));
    const mates = [mpSanitizeName(catName()) + ' (You)'];
    for (const r of MP.remotes.values()) if (r.clan && r.clan.id === c.id) mates.push(r.name + (r.cageIdx >= 0 ? ' 🔒' : ''));
    const chatHtml = MP.clanChat.length
      ? MP.clanChat.slice(-6).map(m => '<div class="clanChatMsg">' + m.badge + ' <b>' + m.from + ':</b> ' + m.ico + ' ' + m.label + '</div>').join('')
      : '<div class="clanChatMsg">💬 Use the Chat Wheel to talk with your clan!</div>';
    body.innerHTML =
      '<div class="clanSec"><h3>🎯 Clan Quest</h3>' +
        '<div class="clanRow"><span>' + q.ico + ' ' + q.label + '</span><span class="clanQBar"><i style="width:' + pct + '%"></i></span><span>' + (c.questN || 0) + '/' + q.goal + '</span></div>' +
      '</div>' +
      '<div class="clanSec"><h3>🐾 Clanmates (' + mates.length + ')</h3>' +
        mates.map(m => '<div class="clanRow"><span>' + c.ico + ' ' + m + '</span></div>').join('') +
      '</div>' +
      '<div class="clanSec"><h3>💬 Clan Chat (Preset)</h3><div class="clanChatLog">' + chatHtml + '</div>' +
        '<button id="btnClanChatWheel" class="cozyPill go" style="width:100%">💬 Open Chat Wheel</button>' +
      '</div>' +
      '<button id="btnClanLeave" class="cozyPill" style="margin-bottom:8px">🚪 Leave Clan</button>';
    body.querySelector('#btnClanChatWheel').onclick = () => { closeClanModal(); openWheel(); };
    body.querySelector('#btnClanLeave').onclick = () => { MP.leaveClan(); renderClanModal(); };
  } else {
    $('clanTitle').textContent = '🛡️ Clans';
    const others = [...MP.knownClans.values()];
    const joinHtml = others.length
      ? others.map(cl => '<div class="clanRow"><span>' + cl.ico + ' ' + cl.name + ' (' + Math.max(1, cl.members.size) + ')</span><button class="cozyPill go" data-join="' + cl.id + '">Join</button></div>').join('')
      : '<div class="clanChatMsg">No clans in this room yet — make one below!</div>';
    const badgesHtml = CLAN_BADGES.map(b => '<button class="clanBadgeBtn' + (b.id === clanPickBadge ? ' sel' : '') + '" data-b="' + b.id + '" style="background:' + b.color + '33">' + b.ico + '</button>').join('');
    const namesHtml = CLAN_NAMES.map((nm, i) => '<button class="clanNameBtn' + (i === clanPickNameIdx ? ' sel' : '') + '" data-ni="' + i + '">' + nm + '</button>').join('');
    body.innerHTML =
      '<div class="clanSec"><h3>🤝 Join a Clan</h3>' + joinHtml + '</div>' +
      '<div class="clanSec"><h3>✨ Create a Clan</h3>' +
        '<div class="clanBadgeGrid">' + badgesHtml + '</div>' +
        '<div class="clanNameGrid">' + namesHtml + '</div>' +
        '<button id="btnClanCreate" class="cozyPill go" style="width:100%">🛡️ Create Clan</button>' +
      '</div>';
    body.querySelectorAll('[data-join]').forEach(btn => { btn.onclick = () => { MP.joinClan(btn.dataset.join); renderClanModal(); }; });
    body.querySelectorAll('[data-b]').forEach(btn => { btn.onclick = () => { clanPickBadge = btn.dataset.b; renderClanModal(); }; });
    body.querySelectorAll('[data-ni]').forEach(btn => { btn.onclick = () => { clanPickNameIdx = +btn.dataset.ni; renderClanModal(); }; });
    body.querySelector('#btnClanCreate').onclick = () => { MP.createClan(clanPickBadge, clanPickNameIdx); renderClanModal(); };
  }
}

function openClanModal() {
  if (!save.multiplayer) return;
  closeWheel();
  renderClanModal();
  $('clanModal').classList.remove('hidden');
}
function closeClanModal() { $('clanModal').classList.add('hidden'); }
if ($('btnClan')) $('btnClan').onclick = openClanModal;
if ($('mpChip')) $('mpChip').onclick = openMpRoomsModal;
if ($('btnClanClose')) $('btnClanClose').onclick = closeClanModal;

// ---------- Purrvale welcome: ElevenLabs chime + "Welcome to Purrvale!" (Luna), once per visit ----------
// Plays on the first tap on the title screen (Play Alone / Play Together / anywhere), inside the tap so iPhone allows sound.
// Goes through VQ as a narrator-kind clip, so only one voice is ever heard; other narrator lines wait until it finishes.
const PV_WELCOME = { done: false, playing: false, later: [] };
function purrvaleWelcome() {
  if (PV_WELCOME.done) return;
  PV_WELCOME.done = true;
  if (save.sound === false && save.narrator === false) return;
  try {
    const el = VQ.play('voice/purrvale/welcome-startup.mp3', 'narr');
    PV_WELCOME.playing = true;
    const fin = () => { if (!PV_WELCOME.playing) return; PV_WELCOME.playing = false; const q = PV_WELCOME.later.splice(0); if (q.length) { try { narrate(q[q.length - 1]); } catch (e) {} } };
    el.addEventListener('ended', fin); el.addEventListener('error', fin);
    const op = el.pause; el.pause = function () { op.call(el); fin(); };
    setTimeout(fin, 9000);
  } catch (e) { PV_WELCOME.playing = false; }
}
{
  const _narratePV = narrate;
  narrate = function (name) {
    // first button-name line on the title screen: start the Purrvale welcome first, then say the button name after it
    if (!PV_WELCOME.done && !$('title').classList.contains('hidden')) purrvaleWelcome();
    if (PV_WELCOME.playing) { PV_WELCOME.later.push(name); return; }
    return _narratePV(name);
  };
  const t = $('title');
  // runs before the button-name narrator (registered later), so the welcome starts first and "Play" waits its turn
  t.addEventListener('pointerdown', () => { try { ac(); } catch (e) {} purrvaleWelcome(); }, true);
  t.addEventListener('click', () => purrvaleWelcome(), true);
}

// ---------- Rewards: Meadow Master (eat all grass), Play rewards, 7-day Daily Login ----------
initRewards({
  THREE, scene, cat, save, persist, tone, accessories, interact, place, N: n => N(n), W,
  TH, inTreehouse, inTreehouseKeepOut, inSafeCorner, blocked, groundY,
  isPlaying: () => started && playing, napOn: () => nap.on,
  sparkle: (x, y, z, e) => spawnHeart(x, y, z, e),
  updateCoins: () => { const c = $('coinCount'); if (c) c.textContent = '🪙 ' + (save.coins || 0); const p = $('psCoinN'); if (p) p.textContent = save.coins || 0; },
  applyLook, buildCloset: () => buildCloset(), sfxPop: () => sfx.pop(),
}).catch(e => console.warn('[rewards]', e));

// ===================== WATER: cats (player + NPC pets) and Animal Catchers can splash & swim (pond, lake, town fountain) =====================
// Visual only for the bob/sink: x/z positions are NEVER changed here, so idle cats stay perfectly still (0 drift) on land and in water.
const WATER = { t: 0, rings: [], drops: [], ringGeo: null, dropGeo: null, ringMat: null, dropMat: null, tracked: new Map(), playerIn: null, sfxT: 0, splashes: 0, sounds: 0 };
function waterInitFx() {
  if (WATER.ringGeo) return;
  WATER.ringGeo = new THREE.RingGeometry(0.72, 1.0, 28);
  WATER.dropGeo = new THREE.SphereGeometry(0.055, 6, 5);
  WATER.ringMat = new THREE.MeshBasicMaterial({ color: '#e8f8ff', transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });
  WATER.dropMat = new THREE.MeshBasicMaterial({ color: '#bfeaff', transparent: true, opacity: 0.9, depthWrite: false });
}
// gentle procedural splash through the shared Web Audio context (AudioBuffer noise burst) - iOS Safari safe, respects the Sounds mute
function waterSplashSound(vol = 0.16) {
  if (!save.sound) return;
  try {
    const a = ac(); if (!a) return;
    const len = Math.floor(a.sampleRate * 0.32), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < len; i++) { const t = i / len; const n = Math.random() * 2 - 1; lp += (n - lp) * 0.35; const blip = Math.sin(i / a.sampleRate * 2 * Math.PI * (700 + 900 * t)) * 0.25 * Math.exp(-t * 9); d[i] = (lp * 0.9 + blip) * Math.pow(1 - t, 2.4); }
    const src = a.createBufferSource(); src.buffer = buf;
    const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 0.7;
    const g = a.createGain(); g.gain.value = vol;
    src.connect(f).connect(g).connect(a.destination); src.start();
    WATER.sounds++;
  } catch (e) {}
}
function waterSplashFx(x, z, surfY, big = true, sound = true) {
  waterInitFx();
  const n = big ? 2 : 1;
  for (let k = 0; k < n; k++) {
    const m = new THREE.Mesh(WATER.ringGeo, WATER.ringMat.clone());
    m.rotation.x = -Math.PI / 2; m.position.set(x, surfY + 0.015 + k * 0.004, z); m.scale.setScalar(0.18 + k * 0.05); m.renderOrder = 3;
    scene.add(m); WATER.rings.push({ m, t: -k * 0.12, life: 0.85, max: big ? 0.95 : 0.6 });
  }
  const nd = big ? 7 : 4;
  for (let i = 0; i < nd; i++) {
    const d = new THREE.Mesh(WATER.dropGeo, WATER.dropMat);
    const a = Math.random() * Math.PI * 2, sp = 0.6 + Math.random() * 0.9;
    d.position.set(x, surfY + 0.05, z); scene.add(d);
    WATER.drops.push({ m: d, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: 1.6 + Math.random() * 1.2, t: 0, surf: surfY });
  }
  if (big) { try { spawnHeart(x, surfY + 0.7, z, '💦'); } catch (e) {} }
  if (sound) waterSplashSound(big ? 0.18 : 0.09);
  WATER.splashes++;
}
function waterUpdateFx(dt) {
  for (let i = WATER.rings.length - 1; i >= 0; i--) {
    const r = WATER.rings[i]; r.t += dt;
    if (r.t < 0) { r.m.visible = false; continue; }
    r.m.visible = true;
    const k = r.t / r.life;
    if (k >= 1) { scene.remove(r.m); r.m.material.dispose(); WATER.rings.splice(i, 1); continue; }
    r.m.scale.setScalar(0.18 + k * r.max); r.m.material.opacity = 0.8 * (1 - k);
  }
  for (let i = WATER.drops.length - 1; i >= 0; i--) {
    const d = WATER.drops[i]; d.t += dt;
    d.vy -= 7 * dt; d.m.position.x += d.vx * dt; d.m.position.z += d.vz * dt; d.m.position.y += d.vy * dt;
    if (d.t > 1.2 || (d.vy < 0 && d.m.position.y <= d.surf)) { scene.remove(d.m); WATER.drops.splice(i, 1); }
  }
}
// one tracked body: detect enter/exit + movement splashes
function waterTrack(key, x, z, moved, w, surfY, allowSound) {
  const prev = WATER.tracked.get(key);
  const inside = !!w;
  if (inside && (!prev || !prev.inside)) { waterSplashFx(x, z, surfY, true, allowSound); WATER.tracked.set(key, { inside, x, z, acc: 0 }); return true; }
  if (!inside && prev && prev.inside) { waterSplashFx(prev.x, prev.z, prev.surf ?? surfY, false, allowSound); }
  if (inside) {
    const acc = (prev ? prev.acc : 0) + moved;
    if (acc > 0.75) { waterSplashFx(x, z, surfY, false, allowSound && WATER.sfxT <= 0); if (allowSound) WATER.sfxT = 0.25; WATER.tracked.set(key, { inside, x, z, acc: 0, surf: surfY }); return true; }
    WATER.tracked.set(key, { inside, x, z, acc, surf: surfY });
  } else WATER.tracked.set(key, { inside, x, z, acc: 0 });
  return inside;
}
// soft white waterline ripple / foam ring at the surface around each wading cat & catcher
const waterlines = new Map();
let wlGeo = null, wlMat = null;
function waterlineUpdate(key, on, x, z, surfY, rad) {
  let wl = waterlines.get(key);
  if (!on) { if (wl) wl.m.visible = false; return; }
  if (!wlGeo) {
    wlGeo = new THREE.RingGeometry(0.78, 1.0, 36);
    wlMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform float uTime; varying vec2 vUv; void main(){ float a = atan(vUv.y - 0.5, vUv.x - 0.5); float rr = length(vUv - 0.5) * 2.0; float wob = 0.5 + 0.5 * sin(a * 7.0 + uTime * 3.0) * sin(a * 3.0 - uTime * 2.1); float band = smoothstep(0.78, 0.86, rr) * (1.0 - smoothstep(0.93, 1.0, rr)); float al = band * (0.45 + 0.4 * wob); gl_FragColor = vec4(0.95, 0.99, 1.0, al);\n#include <colorspace_fragment>\n }',
    });
  }
  if (!wl) { const m = new THREE.Mesh(wlGeo, wlMat); m.rotation.x = -Math.PI / 2; m.renderOrder = 4; scene.add(m); wl = { m }; waterlines.set(key, wl); }
  wlMat.uniforms.uTime.value = WATER.t;
  const pulse = 1 + Math.sin(WATER.t * 2.6 + x) * 0.05;
  wl.m.visible = true; wl.m.position.set(x, surfY + 0.012, z); wl.m.scale.setScalar(rad * pulse);
}
function waterSinkFor(w) { return w.kind === 'fountain' ? 0.07 : 0.15; }
function updateWater(dt) {
  if (!W.waterAt) return;
  WATER.t += dt; WATER.sfxT -= dt;
  waterUpdateFx(dt);
  const bob = Math.sin(WATER.t * 3.2) * 0.03;
  // ---- player cat ----
  if (cat.root) {
    const w = W.waterAt(cat.pos.x, cat.pos.z);
    const px = WATER.tracked.get('player');
    const moved = px ? Math.hypot(cat.pos.x - px.x, cat.pos.z - px.z) : 0;
    const inW = !!(w && cat.grounded && Math.abs(cat.pos.y - w.y) < 0.25);
    waterTrack('player', cat.pos.x, cat.pos.z, moved > 3 ? 0 : moved, inW ? w : null, w ? w.surface : 0.04, true);
    WATER.playerIn = inW ? w.kind : null;
    cat.inWater = inW;
    waterlineUpdate('player', inW, cat.pos.x, cat.pos.z, w ? w.surface : 0.3, 0.62);
    if (inW) cat.root.position.y = cat.pos.y + bob * 0.6;   // wading: feet stay on the bed so the raised translucent water covers legs & belly
  }
  // ---- NPC pet cats (sisters etc.) ----
  for (const n of npcs) {
    if (!n.root || !n.pos) continue;
    const w = W.waterAt(n.pos.x, n.pos.z);
    if (w && w.kind === 'fountain' && n.pos.y < 0.3) n.pos.y = 0.6;          // step up into the basin
    else if ((!w || w.kind !== 'fountain') && Math.abs(n.pos.y - 0.6) < 0.001 && n._waterFtn) n.pos.y = 0;
    n._waterFtn = !!(w && w.kind === 'fountain');
    const key = 'npc:' + (n.id || npcs.indexOf(n));
    const prev = WATER.tracked.get(key);
    const moved = prev ? Math.hypot(n.pos.x - prev.x, n.pos.z - prev.z) : 0;
    const inW = !!(w && Math.abs(n.pos.y - w.y) < 0.25 && !(n.acHeld));
    waterTrack(key, n.pos.x, n.pos.z, moved > 3 ? 0 : moved, inW ? w : null, w ? w.surface : 0.04, false);
    n.inWater = inW;
    waterlineUpdate(key, inW && n.root.visible, n.pos.x, n.pos.z, w ? w.surface : 0.3, 0.58);
    if (inW && n.root.visible) n.root.position.y = n.pos.y + Math.sin(WATER.t * 3.2 + 1.3) * 0.018;
    else if (n.root.position.y !== n.pos.y && !inW) n.root.position.y = n.pos.y;
  }
  // ---- Animal Catchers ----
  if (typeof CATCH !== 'undefined' && CATCH.list) {
    CATCH.list.forEach((c, i) => {
      if (!c.P || !c.P.root) return;
      const w = W.waterAt(c.x, c.z);
      const key = 'catcher:' + i + ':' + (c.role || '');
      const prev = WATER.tracked.get(key);
      const moved = prev ? Math.hypot(c.x - prev.x, c.z - prev.z) : 0;
      waterTrack(key, c.x, c.z, moved > 3 ? 0 : moved, w, w ? w.surface : 0.04, false);
      c.inWater = !!w;
      waterlineUpdate(key, !!w && c.P.root.visible, c.x, c.z, w ? w.surface : 0.3, 0.6);
      if (w && c.P.root.visible) {
        const base = w.kind === 'fountain' ? 0.6 : groundY(c.x, c.z);
        c.P.root.position.y = base + Math.sin(WATER.t * 3.0 + i) * 0.015;   // boots on the bed; water covers boots & shins
      }
    });
  }
}
window.__water = {
  state: () => ({ playerIn: WATER.playerIn, inWater: !!cat.inWater, rings: WATER.rings.length, drops: WATER.drops.length, splashes: WATER.splashes, sounds: WATER.sounds, rootY: cat.root ? +cat.root.position.y.toFixed(3) : null, posY: +cat.pos.y.toFixed(3) }),
  waterAt: (x, z) => W.waterAt ? W.waterAt(x, z) : null,
  catchers: () => (CATCH.list || []).map(c => ({ x: +c.x.toFixed(2), z: +c.z.toFixed(2), y: +c.P.root.position.y.toFixed(3), inWater: !!c.inWater, state: c.state, visible: c.P.root.visible })),
  npcs: () => npcs.map(n => ({ id: n.id, x: +n.pos.x.toFixed(2), z: +n.pos.z.toFixed(2), y: +n.pos.y.toFixed(2), inWater: !!n.inWater })),
};


// ---------- Miso: the orange tabby cat from After the Quiet (blue collar + gold tag), a friendly neighborhood cat ----------
// Static (unrigged) Meshy model, so it gets a gentle procedural walk / idle / happy hop instead of skeletal clips.
var MISO = { ready: false, loading: false, root: null, body: null, x: 0, z: 0, yaw: 0, route: [], wp: 1, wait: 1.2, greetCd: 0, hopT: 0, phase: 0, moving: false, t: 0 };
const MISO_HEIGHT = 0.86;   // ear-tip height in metres, about the size of Luna / Lexie / Lavender
function makeMiso() {
  if (MISO.ready || MISO.loading) return; MISO.loading = true;
  load('models/miso.glb').then(g => {
    const root = new THREE.Group(); root.name = 'miso';
    const body = new THREE.Group(); root.add(body);
    const m = g.scene.clone(true);
    m.traverse(n => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; n.frustumCulled = false; } });
    const bb = new THREE.Box3().setFromObject(m);
    const s = MISO_HEIGHT / Math.max(0.01, bb.max.y - bb.min.y);
    m.scale.multiplyScalar(s);
    m.position.set(-(bb.min.x + bb.max.x) / 2 * s, -bb.min.y * s, -(bb.min.z + bb.max.z) / 2 * s);
    body.add(m);
    MISO.route = [[31.0, -15.9], [34.0, -15.9], [37.0, -15.9], [34.0, -15.9]];   // sidewalk in front of the Houses
    const [sx, sz] = MISO.route[0];
    MISO.x = sx; MISO.z = sz;
    root.position.set(sx, groundY(sx, sz), sz);
    scene.add(root);
    Object.assign(MISO, { ready: true, root, body, model: m });
    window.__miso = MISO;
  }).catch(e => { MISO.loading = false; console.warn('[miso]', e); });
}
function updateMiso(dt) {
  if (!started) return;
  if (!MISO.ready) { makeMiso(); return; }
  const M = MISO, away = W.isAway();
  if (specialPetLocked(M)) {   // scooped / carried / in a kennel by a playable Animal Catcher
    const a = M._prey;
    if (a.state === 'caged' && a.cage) M.root.position.set(a.cage.x, 0.09, a.cage.z);
    else if (a.state === 'pcCargo') M.root.visible = false;
    return;
  }
  M.root.visible = away;
  if (!away) return;
  M.t += dt;
  M.greetCd -= dt;
  const dc = Math.hypot(cat.pos.x - M.x, cat.pos.z - M.z);
  let moving = false;
  if (M.hopT <= 0 && dc < 2.6 && M.greetCd <= 0 && !cat.caught) {
    M.hopT = 1.6; M.greetCd = 12;
    spawnHeart(M.x, MISO_HEIGHT + 0.25, M.z, '\u{1F496}');
    try { tone(760, 0.18, 'sine', 0.08, 260); } catch (e) {}
  }
  if (M.hopT > 0) {
    M.hopT -= dt;
    M.yaw = Math.atan2(cat.pos.x - M.x, cat.pos.z - M.z);
  } else if (M.wait > 0) {
    M.wait -= dt;
    if (dc < 4.5) M.yaw = Math.atan2(cat.pos.x - M.x, cat.pos.z - M.z);
  } else {
    const [tx, tz] = M.route[M.wp];
    const dx = tx - M.x, dz = tz - M.z, dd = Math.hypot(dx, dz);
    if (dd < 0.3) { M.wp = (M.wp + 1) % M.route.length; M.wait = 1.8 + Math.random() * 1.6; }
    else {
      const sp = 0.85;
      const nx = M.x + dx / dd * sp * dt, nz = M.z + dz / dd * sp * dt;
      M.yaw = Math.atan2(dx, dz);
      if (freeAt(nx, nz, 0.28) && Math.hypot(nx - cat.pos.x, nz - cat.pos.z) > 0.62) { M.x = nx; M.z = nz; moving = true; }
      else if (dc < 1.0) { M.wait = 0.8; }
      else { M.wp = (M.wp + 1) % M.route.length; M.wait = 0.6; }
    }
  }
  M.moving = moving;
  M.root.position.set(M.x, groundY(M.x, M.z), M.z);
  let dy = M.yaw - M.root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  M.root.rotation.y += dy * Math.min(1, dt * 6);
  const b = M.body;
  if (M.hopT > 0) {
    const k = 1 - M.hopT / 1.6;
    b.position.y = Math.abs(Math.sin(k * Math.PI * 2)) * 0.12;
    b.rotation.z = Math.sin(k * Math.PI * 4) * 0.08;
    b.rotation.x = 0; b.scale.set(1, 1, 1);
  } else if (moving) {
    M.phase += dt * 11;
    b.position.y = Math.abs(Math.sin(M.phase)) * 0.035;
    b.rotation.z = Math.sin(M.phase) * 0.045;
    b.rotation.x = Math.sin(M.phase * 2) * 0.02;
    b.scale.set(1, 1, 1);
  } else {
    const br = Math.sin(M.t * 2.2);
    b.position.y = 0;
    b.rotation.z *= 0.85;
    b.rotation.x = 0;
    b.scale.set(1 - br * 0.008, 1 + br * 0.015, 1 - br * 0.008);
  }
}

// ---------- Rex: the German Shepherd pet from After the Quiet (red collar), a friendly neighborhood dog ----------
// Static (unrigged) Meshy model (faces +Z), so it gets a gentle procedural walk / idle / happy hop instead of skeletal clips.
var REX = { ready: false, loading: false, root: null, body: null, x: 0, z: 0, yaw: 0, route: [], wp: 1, wait: 1.2, greetCd: 0, hopT: 0, phase: 0, moving: false, t: 0 };
const REX_HEIGHT = 1.10;   // ear-tip height in metres, a bit taller than the sister cats (~0.93 m)
function makeRex() {
  if (REX.ready || REX.loading) return; REX.loading = true;
  load('models/rex.glb').then(g => {
    const root = new THREE.Group(); root.name = 'rex';
    const body = new THREE.Group(); root.add(body);
    const m = g.scene.clone(true);
    m.traverse(n => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; n.frustumCulled = false; } });
    const bb = new THREE.Box3().setFromObject(m);
    const s = REX_HEIGHT / Math.max(0.01, bb.max.y - bb.min.y);
    m.scale.multiplyScalar(s);
    m.position.set(-(bb.min.x + bb.max.x) / 2 * s, -bb.min.y * s, -(bb.min.z + bb.max.z) / 2 * s);
    body.add(m);
    REX.route = [[-8.0, -16.9], [-5.0, -16.9], [-2.0, -16.9], [1.0, -16.9], [-2.0, -16.9], [-5.0, -16.9]];   // far sidewalk by the park entrance (away from Miso, in front of the Houses at x 31..37)
    const [sx, sz] = REX.route[0];
    REX.x = sx; REX.z = sz;
    root.position.set(sx, groundY(sx, sz), sz);
    scene.add(root);
    Object.assign(REX, { ready: true, root, body, model: m });
    window.__rex = REX;
  }).catch(e => { REX.loading = false; console.warn('[rex]', e); });
}
function updateRex(dt) {
  if (!started) return;
  if (!REX.ready) { makeRex(); return; }
  const M = REX, away = W.isAway();
  if (specialPetLocked(M)) {   // scooped / carried / in a kennel by a playable Animal Catcher
    const a = M._prey;
    if (a.state === 'caged' && a.cage) M.root.position.set(a.cage.x, 0.09, a.cage.z);
    else if (a.state === 'pcCargo') M.root.visible = false;
    return;
  }
  M.root.visible = away;
  if (!away) return;
  M.t += dt;
  M.greetCd -= dt;
  const dc = Math.hypot(cat.pos.x - M.x, cat.pos.z - M.z);
  let moving = false;
  if (M.hopT <= 0 && dc < 2.8 && M.greetCd <= 0 && !cat.caught) {
    M.hopT = 1.6; M.greetCd = 12;
    spawnHeart(M.x, REX_HEIGHT + 0.25, M.z, '\u{1F43E}');
    try { tone(760, 0.18, 'sine', 0.08, 260); } catch (e) {}
  }
  if (M.hopT > 0) {
    M.hopT -= dt;
    M.yaw = Math.atan2(cat.pos.x - M.x, cat.pos.z - M.z);
  } else if (M.wait > 0) {
    M.wait -= dt;
    if (dc < 4.5) M.yaw = Math.atan2(cat.pos.x - M.x, cat.pos.z - M.z);
  } else {
    const [tx, tz] = M.route[M.wp];
    const dx = tx - M.x, dz = tz - M.z, dd = Math.hypot(dx, dz);
    if (dd < 0.3) { M.wp = (M.wp + 1) % M.route.length; M.wait = 1.8 + Math.random() * 1.6; }
    else {
      const sp = 0.85;
      const nx = M.x + dx / dd * sp * dt, nz = M.z + dz / dd * sp * dt;
      M.yaw = Math.atan2(dx, dz);
      if (freeAt(nx, nz, 0.32) && Math.hypot(nx - cat.pos.x, nz - cat.pos.z) > 0.68) { M.x = nx; M.z = nz; moving = true; }
      else if (dc < 1.0) { M.wait = 0.8; }
      else { M.wp = (M.wp + 1) % M.route.length; M.wait = 0.6; }
    }
  }
  M.moving = moving;
  M.root.position.set(M.x, groundY(M.x, M.z), M.z);
  let dy = M.yaw - M.root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  M.root.rotation.y += dy * Math.min(1, dt * 6);
  const b = M.body;
  if (M.hopT > 0) {
    const k = 1 - M.hopT / 1.6;
    b.position.y = Math.abs(Math.sin(k * Math.PI * 2)) * 0.12;
    b.rotation.z = Math.sin(k * Math.PI * 4) * 0.08;
    b.rotation.x = 0; b.scale.set(1, 1, 1);
  } else if (moving) {
    M.phase += dt * 11;
    b.position.y = Math.abs(Math.sin(M.phase)) * 0.035;
    b.rotation.z = Math.sin(M.phase) * 0.045;
    b.rotation.x = Math.sin(M.phase * 2) * 0.02;
    b.scale.set(1, 1, 1);
  } else {
    const br = Math.sin(M.t * 2.2);
    b.position.y = 0;
    b.rotation.z *= 0.85;
    b.rotation.x = 0;
    b.scale.set(1 - br * 0.008, 1 + br * 0.015, 1 - br * 0.008);
  }
}

// ---------- Action Pack: Yarn/Balloon Flick, Park Boss, Super Cat Moves, Trampolines/Parkour, Pet Rescue Squad ----------
var ACTION_PACK = null;
try {
  ACTION_PACK = initActionPack({
    THREE, scene, cat, save, persist, colliders, W,
    sfx, sparkle: (x, y, z, e) => spawnHeart(x, y, z, e),
    blocked: (x, z, y) => blocked(x, z, y),
    solidAt: (x, z, y, r) => !!solidAt(x, z, y, r, cat),
    groundY: (x, z) => groundY(x, z),
    level: () => playerLevel(),
    isPlaying: () => started && playing,
    outdoors: () => W.isAway() && !W.inBuilding(cat.pos.x, cat.pos.z),
    busy: () => !!(CATCH.held || CATCH.inCage || nap.on),
    npcs: () => npcs,
    activeId: () => activeId,
    catchers: () => CATCH.list,
    captiveCount: () => (HIDE && HIDE.cages ? HIDE.cages.filter(k => k.captive).length : 0) + (CATCH.inCage ? 1 : 0),
    bubble: (c, ico) => { try { const sp = emojiSprite(ico, 0.5); sp.position.set(c.x, 2.6, c.z); scene.add(sp); setTimeout(() => scene.remove(sp), 1600); } catch (e) {} },
    updateCoins: () => updateWorldHud(),
    updateStatus: () => updateStatus(),
    mp: () => (typeof MP !== 'undefined' ? MP : null),
    myName: () => { try { return mpSanitizeName(catName()); } catch (e) { return 'Friend'; } },
  });
  const _apClaw = clawHit;
  clawHit = function () { const h = _apClaw(); try { ACTION_PACK.onClaw(); } catch (e) {} return h; };
} catch (e) { console.warn('[actionPack]', e); }

// ===================== SHARED MULTIPLAYER WORLD: ANIMAL CATCHERS + VAN LIVE SYNC =====================
// In a multiplayer room ONE host simulates the Animal Catchers, the patrol van and street animals, and publishes
// compact snapshots (~9 Hz + instantly on catch / bop / rescue / van changes). Everyone else renders exactly that
// state (smoothly interpolated), so every player sees the same catchers in the same spot at the same time.
// Solo "Play Alone" (MP not enabled) never enters this path: local AI runs exactly as before.
const ACS = {
  nidSeq: 1, epoch: Math.random().toString(36).slice(2, 8), seq: 0,
  wasHost: null, hostId: null, snapHost: null, lastSnapAt: 0, lastSnapSeq: -1,
  sendAt: 0, lastSig: '', buf: [], acts: [], seenActs: new Set(), caught: {}, caughtSent: {},
  claimed: null, snapCount: 0, actCount: 0, failovers: 0,
};
const ACS_SNAP_MS = 110;
function acsOnline() { try { return typeof MP !== 'undefined' && MP && MP.enabled && MP.connected; } catch (e) { return false; } }
function acsHostId() {
  if (!acsOnline()) return null;
  const ids = MP.roomPlayers();
  if (ACS.snapHost && ids.includes(ACS.snapHost)) return ACS.snapHost;
  return MP.worldHostId();
}
function acsIsHost() { const h = acsHostId(); return !!h && h === MP.pid; }
function acsFollower() { return acsOnline() && !acsIsHost(); }
function acsEnsureNid(c) { if (!c.nid) c.nid = ACS.epoch + '_' + (ACS.nidSeq++); return c.nid; }
function acsByNid(id) { return CATCH.list.find(c => c.nid === id) || null; }
const acsR2 = v => Math.round((+v || 0) * 100) / 100;

function acsActId() { return MP.pid + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6); }
function acsSendAct(act) {
  if (!acsOnline()) return;
  act.id = act.id || acsActId();
  MP.sendWorld('ac_act', { act });
}

// ---------- host: who is caught ----------
function acsSetCaught(pid, info) {
  if (!pid) return;
  if (info) ACS.caught[pid] = info; else delete ACS.caught[pid];
}
function acsRemoteCaught(pid) { const k = ACS.caught[pid]; return !!k; }

// ---------- snapshot ----------
function acsBuildSnap() {
  const cs = [];
  for (const c of CATCH.list) {
    if (!c.P || !c.P.root) continue;
    acsEnsureNid(c);
    let ct = 0, cid = null;
    if (CATCH.held === c) { ct = 1; cid = MP.pid; }
    else if (c.heldPid) { ct = 1; cid = c.heldPid; }
    else if (c.prey && (c.state === 'npcCarry')) { ct = 2; cid = c.prey.key; }
    cs.push([c.nid, acsR2(c.x), acsR2(c.z), acsR2(c.yaw), c.state, acsR2(c.t), Math.round(c.hp), c.role || 'patrol',
      c.P.root.visible ? 1 : 0, c.carrier ? 1 : 0, ct, cid, c.tgtPid || null, c.fromVan ? 1 : 0, c.P.slot || 'catcher',
      c.hx != null ? acsR2(c.hx) : null, c.hz != null ? acsR2(c.hz) : null,
      (c.ride && c.ride.phase) || (CATCH.held === c && CATCH.ride && CATCH.ride.phase) || (c.npcRide && c.npcRide.phase) || null]);
  }
  const V = VAN_PATROL;
  const van = [acsR2(V.x), acsR2(V.z), acsR2(V.yaw), V.state, V.obj && V.obj.visible ? 1 : 0, V.made ? 1 : 0, V.wp | 0,
    V.officer && V.officer.nid ? V.officer.nid : null, V.carrier && V.carrier.nid ? V.carrier.nid : null, acsR2(V.cd)];
  const held = {};
  for (const [pid, info] of Object.entries(ACS.caught)) held[pid] = info;
  if (CATCH.held) held[MP.pid] = { by: CATCH.held.nid || null, cage: -1, ph: CATCH.ride ? CATCH.ride.phase : null };
  else if (CATCH.inCage) held[MP.pid] = { by: null, cage: CATCH.inCage.i, ph: 'cage' };
  const cages = HIDE.cages.map(k => k.occupant || (k.captive ? k.captive : null));
  const prey = [];
  for (const a of allPreyAnimals()) {
    if (!a || a.state === 'roam' && !a.by) { /* still include caged/carried below */ }
    if (a.state === 'carried' || a.state === 'caged') prey.push([a.key, a.state, a.cage ? a.cage.i : -1, a.by && a.by.nid ? a.by.nid : null, acsR2(a.x), acsR2(a.z)]);
  }
  return { h: MP.pid, q: ++ACS.seq, cs, van, held, cages, prey, claim: ACS.claimed || null };
}
function acsSig(s) {
  return s.cs.map(c => c[0] + c[4] + c[8] + c[9] + c[10] + c[11]).join('|') + '#' + s.van[3] + s.van[4] + '#' + JSON.stringify(s.held) + '#' + s.cages.join(',') + '#' + JSON.stringify(s.prey);
}
function acsHostPublish(force) {
  const now = performance.now();
  if (!force && now < ACS.sendAt) return;
  const snap = acsBuildSnap();
  const sig = acsSig(snap);
  const changed = sig !== ACS.lastSig;
  if (!force && !changed && now < ACS.sendAt) return;
  ACS.sendAt = now + ACS_SNAP_MS;
  ACS.lastSig = sig;
  MP.sendWorld('ac_snap', { s: snap });
}

// ---------- host: apply actions from other players ----------
function acsApplyAct(fromPid, act) {
  if (!act || typeof act.id !== 'string' || ACS.seenActs.has(act.id)) return;
  ACS.seenActs.add(act.id);
  if (ACS.seenActs.size > 400) ACS.seenActs = new Set([...ACS.seenActs].slice(-200));
  ACS.actCount++;
  const r = MP.remotes.get(fromPid);
  if (act.k === 'bop') {
    const c = acsByNid(act.c);
    if (!c || !r) return;
    if (Math.hypot(r.pos.x - c.x, r.pos.z - c.z) > 4.5) return;
    // a remote player's paw bop: same playful swat as the local one, without moving the local rewards
    const heldLocal = CATCH.held === c;
    swatCatcher(c, { pos: r.pos, remote: true });
    if (heldLocal) { /* swatCatcher -> catcherDizzy already dropped the local cat */ }
    if (c.heldPid && (c.state === 'flee' || c.state === 'stumble')) acsReleaseRemote(c, 'bop');
  } else if (act.k === 'release') {
    const c = CATCH.list.find(k => k.heldPid === fromPid);
    if (c) acsReleaseRemote(c, act.how || 'wiggle');
  } else if (act.k === 'caged') {
    if (Number.isInteger(act.cage) && act.cage >= 0) ACS.caught[fromPid] = { by: null, cage: act.cage, ph: 'cage' };
  } else if (act.k === 'freed') {
    delete ACS.caught[fromPid];
    const c = CATCH.list.find(k => k.heldPid === fromPid);
    if (c) { c.heldPid = null; }
  } else if (act.k === 'rescueCage') {
    // someone opened a cage holding a caught player: handled by existing rescue broadcast; clear our record
    if (act.p && ACS.caught[act.p]) delete ACS.caught[act.p];
  }
  acsHostPublish(true);
}

function acsReleaseRemote(c, how) {
  const pid = c.heldPid; if (!pid) return;
  c.heldPid = null; c.ride = null;
  if (c.carrier) { const cr = c.carrier; c.P.root.remove(cr); cr.position.set(c.x + Math.sin(c.yaw) * 0.7, 0, c.z + Math.cos(c.yaw) * 0.7); scene.add(cr); setTimeout(() => scene.remove(cr), 3500); c.carrier = null; }
  if (how === 'wiggle' && c.state === 'carry') { c.state = 'stumble'; c.t = 2.2; c.chaseT = 0; personAnim(c.P, 'stumble'); }
  if (VAN_PATROL.carrier === c) { VAN_PATROL.carrier = null; VAN_PATROL.state = 'drive'; VAN_PATROL.cd = 16; }
  if (c.reservedCage && c.reservedCage.occupant === 'mp:' + pid) c.reservedCage.occupant = null;
  c.reservedCage = null;
  delete ACS.caught[pid];
}

// host catches a remote player
function acsCatchRemote(c, pid) {
  c.heldPid = pid; c.state = 'carry'; c.t = 0; c.ride = null; c.chaseT = 0;
  try { makeHideout(); const rc = freeCage(); if (rc) rc.occupant = 'mp:' + pid; c.reservedCage = rc; } catch (e) {}
  if (!c.carrier) { c.carrier = makeCarrier(); c.P.root.add(c.carrier); }
  c.carrier.position.set(0, 0.02, 0.85); c.carrier.rotation.y = Math.PI / 2;
  personAnim(c.P, 'grab'); mumble();
  ACS.caught[pid] = { by: c.nid, cage: -1, ph: 'struggle' };
  acsHostPublish(true);
}

// ---------- host: choose which player a catcher chases (local cat or any remote player) ----------
function acsPickTarget(c) {
  const list = [];
  list.push({ pid: MP.pid, local: true, x: cat.pos.x, z: cat.pos.z });
  for (const r of MP.remotes.values()) {
    if (r.cageIdx >= 0 || acsRemoteCaught(r.pid)) continue;
    list.push({ pid: r.pid, local: false, x: r.pos.x, z: r.pos.z, r });
  }
  if (c.tgtPid) { const keep = list.find(t => t.pid === c.tgtPid); if (keep && Math.hypot(keep.x - c.x, keep.z - c.z) < 28) return keep; }
  let best = list[0], bd = Math.hypot(list[0].x - c.x, list[0].z - c.z);
  if (cat.caught || CATCH.held || CATCH.inCage) bd = 1e9;
  for (const t of list) { const d = Math.hypot(t.x - c.x, t.z - c.z); if (d < bd) { bd = d; best = t; } }
  c.tgtPid = best.pid;
  return best;
}

// ---------- network events ----------
function acsOnWorldEvent(ev, p) {
  if (!p || typeof p !== 'object') return;
  if (ev === 'ac_snap') {
    const s = p.s; if (!s || !Array.isArray(s.cs)) return;
    // only accept snapshots from the current host (or a host we have not heard from yet)
    const ids = MP.roomPlayers();
    if (ACS.snapHost && ACS.snapHost !== p.pid && ids.includes(ACS.snapHost)) return;
    if (p.pid === ACS.snapHost && s.q <= ACS.lastSnapSeq) return;
    if (p.pid !== ACS.snapHost) ACS.lastSnapSeq = -1;
    ACS.snapHost = p.pid; ACS.lastSnapSeq = s.q; ACS.lastSnapAt = performance.now(); ACS.snapCount++;
    if (s.claim) MP.worldClaim = s.claim;
    ACS.buf.push({ at: performance.now(), s });
    if (ACS.buf.length > 6) ACS.buf.shift();
    ACS.latest = s;
  } else if (ev === 'ac_act') {
    if (acsIsHost() && p.act) ACS.acts.push({ from: p.pid, act: p.act });
  } else if (ev === 'ac_claim') {
    if (typeof p.claim === 'string') {
      const ids = MP.roomPlayers();
      if (!(ACS.snapHost && ids.includes(ACS.snapHost) && ACS.snapHost !== p.claim)) MP.worldClaim = p.claim;
    }
  }
}

// ---------- follower rendering ----------
function acsMakeRemoteCatcher(e) {
  const slot = typeof e[14] === 'string' ? e[14] : 'catcher';
  const P = makePerson(ACT_MODELS[slot] ? slot : 'catcher', 0);
  const bar = hpBar(); bar.position.y = 2.15; P.root.add(bar);
  const cue = emojiSprite('🚐', 0.55); cue.position.y = 2.55; P.root.add(cue);
  const role = e[7] || 'patrol';
  const c = { P, nid: e[0], x: e[1], z: e[2], yaw: e[3], hp: e[6], state: e[4], t: e[5] || 0, chaseT: 0, bar, cue, carrier: null, role };
  if (role === 'guard') { c.hx = e[15] != null ? e[15] : e[1]; c.hz = e[16] != null ? e[16] : e[2]; if (!HIDE.guard) HIDE.guard = c; }
  P.root.position.set(c.x, groundY(c.x, c.z), c.z); P.root.rotation.y = c.yaw;
  CATCH.list.push(c);
  return c;
}
function acsDropCatcher(c) {
  if (c.carrier) { try { c.carrier.parent && c.carrier.parent.remove(c.carrier); } catch (e) {} c.carrier = null; }
  removePerson(c.P);
  const i = CATCH.list.indexOf(c); if (i >= 0) CATCH.list.splice(i, 1);
  if (HIDE.guard === c) HIDE.guard = null;
  if (CATCH.held === c) { /* handled by held sync */ }
}
function acsLerpAng(a, b, f) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * f; }

function acsApplyHeldForMe(s) {
  const me = s.held && s.held[MP.pid];
  if (me) {
    if (me.cage >= 0) {
      if (!CATCH.inCage) {
        const cage = HIDE.cages[me.cage];
        if (cage) {
          const c = CATCH.held;
          if (CATCH.held) { CATCH.held = null; }
          try { makeHideout(); finishInCage(c || null, cage); } catch (e) {}
        }
      }
    } else if (me.by) {
      const c = acsByNid(me.by);
      if (c && CATCH.held !== c && !CATCH.inCage) {
        if (CATCH.held) { CATCH.held = c; }
        else { catchPlayer(c); }
        ACS.myHeldBy = me.by;
      }
      if (c) {
        if (!CATCH.ride || CATCH.ride.remotePhase !== me.ph) CATCH.ride = { phase: me.ph || 'struggle', remotePhase: me.ph, t: 0, useVan: true };
        else CATCH.ride.phase = me.ph || CATCH.ride.phase;
        if (me.ph !== 'struggle' && ACS.struggleChip !== me.by + me.ph) { ACS.struggleChip = me.by + me.ph; try { hideTap(); chip('🚐 🔒'); } catch (e) {} }
      }
    }
  } else if (ACS.wasHeldByHost) {
    // host says we are free again
    if (CATCH.held) { try { freeCat('drop'); } catch (e) {} }
  }
  ACS.wasHeldByHost = !!me;
}

function acsFollowerTick(dt) {
  const s = ACS.latest;
  if (!s) { for (const c of CATCH.list) if (c.P && c.P.mixer) personUpdate(c.P, dt, false); return; }
  const now = performance.now();
  // interpolation target: blend between the two snapshots around (now - delay)
  const rt = now;
  let a = null, b = null;
  for (let i = 0; i < ACS.buf.length; i++) { if (ACS.buf[i].at <= rt) a = ACS.buf[i]; else { b = ACS.buf[i]; break; } }
  let f = 1;
  if (a && b) f = Math.max(0, Math.min(1, (rt - a.at) / Math.max(1, b.at - a.at)));
  const src = b && a ? b.s : s;
  const prevMap = new Map();
  if (a && b) for (const e of a.s.cs) prevMap.set(e[0], e);

  const seen = new Set();
  for (const e of src.cs) {
    seen.add(e[0]);
    let c = acsByNid(e[0]);
    if (!c) c = acsMakeRemoteCatcher(e);
    let tx = e[1], tz = e[2], tyaw = e[3];
    const pe = prevMap.get(e[0]);
    if (pe) { tx = pe[1] + (e[1] - pe[1]) * f; tz = pe[2] + (e[2] - pe[2]) * f; }
    else if (!b && ACS.buf.length >= 2) {
      // no newer snapshot yet: extrapolate a little from the last two (max 0.25 s)
      const l1 = ACS.buf[ACS.buf.length - 1], l0 = ACS.buf[ACS.buf.length - 2];
      const e1 = l1.s.cs.find(q => q[0] === e[0]), e0 = l0.s.cs.find(q => q[0] === e[0]);
      const span = (l1.at - l0.at) / 1000;
      if (e1 && e0 && span > 0.03) {
        const ex = Math.min(0.25, Math.max(0, (rt - l1.at) / 1000));
        tx = e1[1] + (e1[1] - e0[1]) / span * ex; tz = e1[2] + (e1[2] - e0[2]) / span * ex;
      }
    }
    const jump = Math.hypot(tx - c.x, tz - c.z) > 5;
    const k = jump ? 1 : Math.min(1, dt * 30);
    const ox = c.x, oz = c.z;
    c.x += (tx - c.x) * k; c.z += (tz - c.z) * k;
    c.yaw = acsLerpAng(c.yaw, tyaw, Math.min(1, dt * 14));
    const prevState = c.state;
    c.state = e[4]; c.t = e[5]; c.hp = e[6]; c.role = e[7] || c.role; c.fromVan = !!e[13];
    c.P.root.visible = !!e[8];
    if (e[9] && !c.carrier) { c.carrier = makeCarrier(); c.carrier.position.set(0, CARRY_HOLD_Y, CARRY_HOLD_Z); c.carrier.rotation.y = Math.PI / 2; c.P.root.add(c.carrier); }
    else if (!e[9] && c.carrier) { try { c.P.root.remove(c.carrier); } catch (er) {} c.carrier = null; }
    c.carriedType = e[10]; c.carriedId = e[11]; c.tgtPid = e[12];
    c.bar.userData.set(Math.max(0, c.hp) / 100);
    c.bar.visible = c.state !== 'carry';
    if (c.cue) c.cue.visible = (c.state === 'sneak' || c.state === 'grab');
    if (c.state === 'flee' || c.state === 'leave') c.P.root.traverse(n => { if (n.material && n.isMesh) { n.material.transparent = true; n.material.opacity = Math.min(1, Math.max(0, c.t) / 1.5); } });
    else if (prevState === 'flee' || prevState === 'leave') c.P.root.traverse(n => { if (n.material && n.isMesh) n.material.opacity = 1; });
    const moved = Math.hypot(c.x - ox, c.z - oz) > 0.004;
    const st = c.state;
    const anim = st === 'carry' || st === 'npcCarry' ? (moved ? 'carry' : 'grab') : st === 'grab' ? 'grab' : (st === 'stumble' || st === 'flee') ? 'stumble'
      : st === 'sneak' || st === 'npcChase' ? (moved ? 'run' : 'sneak') : moved ? 'walk' : 'idle';
    personAnim(c.P, anim);
    c.P.root.position.set(c.x, groundY(c.x, c.z), c.z); c.P.root.rotation.y = c.yaw;
    personUpdate(c.P, dt, moved);
  }
  for (const c of CATCH.list.slice()) if (!seen.has(c.nid)) acsDropCatcher(c);

  // van
  const v = src.van;
  if (v) {
    if (v[5] && !VAN_PATROL.made) makePatrolVan();
    const V = VAN_PATROL;
    if (V.obj) {
      let vx = v[0], vz = v[1];
      if (a && b && a.s.van && b.s.van) { vx = a.s.van[0] + (b.s.van[0] - a.s.van[0]) * f; vz = a.s.van[1] + (b.s.van[1] - a.s.van[1]) * f; }
      else if (!b && ACS.buf.length >= 2) {
        const l1 = ACS.buf[ACS.buf.length - 1], l0 = ACS.buf[ACS.buf.length - 2];
        const span = (l1.at - l0.at) / 1000;
        if (l1.s.van && l0.s.van && span > 0.03) {
          const ex = Math.min(0.25, Math.max(0, (rt - l1.at) / 1000));
          vx = l1.s.van[0] + (l1.s.van[0] - l0.s.van[0]) / span * ex; vz = l1.s.van[1] + (l1.s.van[1] - l0.s.van[1]) / span * ex;
        }
      }
      const ox = V.x, oz = V.z, oyaw = V.yaw;
      const jk = Math.hypot(vx - V.x, vz - V.z) > 8 ? 1 : Math.min(1, dt * 30);
      V.x += (vx - V.x) * jk; V.z += (vz - V.z) * jk;
      V.yaw = acsLerpAng(V.yaw, v[2], Math.min(1, dt * 14));
      V.state = v[3]; V.wp = v[6] | 0;
      V.officer = v[7] ? acsByNid(v[7]) : null;
      V.carrier = v[8] ? acsByNid(v[8]) : null;
      V.obj.visible = !!v[4];
      V.obj.position.set(V.x, 0, V.z); V.obj.rotation.y = V.yaw;
      const mdx = V.x - ox, mdz = V.z - oz;
      const mfwd = mdx * Math.sin(V.yaw) + mdz * Math.cos(V.yaw);
      let mda = v[2] - oyaw; while (mda > Math.PI) mda -= Math.PI * 2; while (mda < -Math.PI) mda += Math.PI * 2;
      spinVehicleWheels(V.obj, Math.abs(mfwd) > 1e-4 ? mfwd : 0, Math.abs(mfwd) > 1e-4 ? mda * 0.8 : 0, dt);
      vanPushOutOBB(V);
    }
  }
  // carried street animals follow the synced catcher
  for (const p of (s.prey || [])) {
    const an = allPreyAnimals().find(q => q.key === p[0]);
    if (!an) continue;
    if (p[1] === 'carried') {
      const c = p[3] ? acsByNid(p[3]) : null;
      an.state = 'carried';
      if (c) { if (c.carrier) { const w = new THREE.Vector3(); c.carrier.getWorldPosition(w); setAnimalPos(an, w.x, w.z, w.y + 0.04); } else setAnimalPos(an, c.x, c.z); }
    }
  }
  acsApplyHeldForMe(s);
}

// ---------- per-frame driver (called after updateCatchers) ----------
function acsFrame(dt) {
  if (!started) return;
  if (!acsOnline()) {
    if (ACS.wasHost !== null) { ACS.wasHost = null; ACS.snapHost = null; ACS.latest = null; ACS.buf = []; }
    return;
  }
  const host = acsIsHost();
  if (ACS.wasHost === null) ACS.wasHost = host;
  if (host && ACS.wasHost === false) {
    // failover: take over from exactly what we were rendering (no reset)
    ACS.failovers++;
    ACS.claimed = MP.pid; MP.worldClaim = MP.pid;
    MP.sendWorld('ac_claim', { claim: MP.pid });
    ACS.snapHost = MP.pid;
    for (const c of CATCH.list) { acsEnsureNid(c); c.chaseT = c.chaseT || 0; if (c.role === 'guard' && c.hx == null) { c.hx = c.x; c.hz = c.z; } }
    // restore ride state for a catcher that was carrying the local player
    if (CATCH.held && !CATCH.ride) CATCH.ride = null;
    ACS.sendAt = 0;
  }
  if (!host && ACS.wasHost === true) {
    // became a follower (e.g. another host is established): stop simulating, follow snapshots
    ACS.latest = null; ACS.buf = [];
  }
  ACS.wasHost = host;
  ACS.hostId = acsHostId();
  if (host) {
    if (ACS.acts.length) { const q = ACS.acts.splice(0); for (const it of q) acsApplyAct(it.from, it.act); }
    // remote players that vanished while caught
    for (const pid of Object.keys(ACS.caught)) if (pid !== MP.pid && !MP.remotes.has(pid)) { const c = CATCH.list.find(k => k.heldPid === pid); if (c) acsReleaseRemote(c, 'gone'); delete ACS.caught[pid]; }
    acsHostPublish(false);
  } else {
    // if the host went silent, forget it so election can move on
    if (ACS.snapHost && performance.now() - ACS.lastSnapAt > 6000 && ACS.lastSnapAt) ACS.snapHost = null;
    acsFollowerTick(dt);
  }
}

// Debug/test hook
window.__acs = {
  info() {
    return {
      online: acsOnline(), pid: MP.pid, host: acsHostId(), isHost: acsOnline() ? acsIsHost() : null, players: acsOnline() ? MP.roomPlayers() : [],
      catchers: CATCH.list.map(c => ({ id: c.nid || null, x: +c.x.toFixed(3), z: +c.z.toFixed(3), yaw: +c.yaw.toFixed(3), st: c.state, hp: c.hp, role: c.role, heldPid: c.heldPid || (CATCH.held === c ? MP.pid : null), prey: c.prey ? c.prey.key : null })),
      van: { x: +VAN_PATROL.x.toFixed(3), z: +VAN_PATROL.z.toFixed(3), yaw: +VAN_PATROL.yaw.toFixed(3), st: VAN_PATROL.state, vis: !!(VAN_PATROL.obj && VAN_PATROL.obj.visible) },
      held: CATCH.held ? (CATCH.held.nid || true) : null, inCage: CATCH.inCage ? CATCH.inCage.i : -1, caught: !!cat.caught,
      caughtMap: JSON.parse(JSON.stringify(ACS.caught)), snaps: ACS.snapCount, acts: ACS.actCount, failovers: ACS.failovers,
      remotes: [...MP.remotes.values()].map(r => ({ pid: r.pid, x: +r.pos.x.toFixed(3), z: +r.pos.z.toFixed(3), an: r.anim, cage: r.cageIdx })),
      cat: { x: +cat.pos.x.toFixed(3), z: +cat.pos.z.toFixed(3) },
    };
  },
  spawn() { return spawnCatcher(); },
  bopNearest() {
    let best = null, bd = 1e9;
    for (const c of CATCH.list) { const d = Math.hypot(c.x - cat.pos.x, c.z - cat.pos.z); if (d < bd) { bd = d; best = c; } }
    if (!best) return null;
    const ok = swatCatcher(best);
    return { id: best.nid, d: +bd.toFixed(2), ok, st: best.state };
  },
  placeCatcherNear(dx = 1.2) {
    const c = CATCH.list.find(k => k.role !== 'guard') || spawnCatcher();
    if (!c) return null;
    c.x = cat.pos.x + dx; c.z = cat.pos.z; c.state = 'sneak'; c.chaseT = 0;
    return c.nid;
  },
};

// host: a remote player carried by catcher c was delivered into a kennel cage
function acsFinishRemoteInCage(c, cage) {
  const pid = c.heldPid;
  const usedVan = !!(c.ride && c.ride.useVan);
  if (c.carrier) { try { c.P.root.remove(c.carrier); } catch (e) {} c.carrier = null; }
  if (c.role === 'guard') { c.state = 'guard'; c.chaseT = 0; }
  else if (usedVan) { c.state = 'exitCenter'; c.t = 0; c.exitStep = 0; }
  else { c.state = 'leave'; c.t = 6; }
  if (c.reservedCage && c.reservedCage !== cage && c.reservedCage.occupant === 'mp:' + pid) c.reservedCage.occupant = null;
  c.reservedCage = null;
  c.heldPid = null; c.ride = null;
  if (pid) {
    cage.occupant = 'mp:' + pid;
    ACS.caught[pid] = { by: null, cage: cage.i, ph: 'cage' };
  }
}

// ===================== ONE AUTHORITATIVE PLAY ROLE: 'cat' | 'catcher' | 'police' =====================
// The Animal Catcher (save.pcRole) and Police Officer (save.polRole) used to keep separate saved flags, and picking
// Police never cleared a saved Catcher. Both could be restored on the next start, so the Police Officer and the
// Animal Catcher turned on together (overlapping models, Catcher HUD, spawn at Animal Control). Now exactly one role.
function currentPlayRole() {
  if (save.playRole === 'cat' || save.playRole === 'catcher' || save.playRole === 'police') return save.playRole;
  // migrate older saves: if both old flags were set, the player had picked Police last (picking Catcher cleared Police)
  if (save.polRole === 'police') return 'police';
  if (save.pcRole === 'catcher') return 'catcher';
  return 'cat';
}
function setPlayRole(role, quiet) {
  role = (role === 'catcher' || role === 'police') ? role : 'cat';
  save.playRole = role;
  save.pcRole = role === 'catcher' ? 'catcher' : null;
  save.polRole = role === 'police' ? 'police' : null;
  try { const pc = window.__pc; if (pc) pc.want = role === 'catcher'; } catch (e) {}
  try { const pol = window.__pol; if (pol) pol.want = role === 'police'; } catch (e) {}
  try { persist(); } catch (e) {}
  if (!quiet) { try { syncRolePickerUI(); } catch (e) {} }
  return role;
}
window.__playRole = currentPlayRole;
window.__setPlayRole = setPlayRole;
setPlayRole(currentPlayRole(), true);


// ===================== EASY KIDS MATH LOCK: unlock Animal Control kennel cage with 2 simple math questions =====================
const MATH_LOCK = { open: false, cage: null, step: 0, total: 2, ans: 0, lastQ: '', busy: false, el: null, hdr: null, eq: null, btns: [], msg: null };
function ensureMathLockUi() {
  if (MATH_LOCK.el) return;
  const st = document.createElement('style');
  st.textContent = `
    #mathLockCard{position:fixed;left:50%;bottom:max(10px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:62;
      width:min(92vw,360px);padding:10px 12px 11px;border-radius:18px;
      background:rgba(20,28,48,0.88);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);
      border:2.5px solid rgba(255,224,130,0.92);box-shadow:0 8px 24px rgba(0,0,0,0.42);
      color:#fff;font-family:inherit;text-align:center;pointer-events:auto;user-select:none;-webkit-user-select:none}
    #mathLockCard.hidden{display:none!important}
    .mlTop{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:5px}
    .mlTitle{font-size:13px;font-weight:800;letter-spacing:.2px;color:#ffe27a}
    .mlMsg{font-size:12px;font-weight:700;color:#d6f0ff;min-height:16px}
    .mlEq{font-size:26px;font-weight:900;letter-spacing:1px;color:#fff;margin:2px 0 8px;text-shadow:0 2px 6px rgba(0,0,0,0.35)}
    .mlRow{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
    .mlBtn{border:2.5px solid rgba(255,255,255,0.85);border-radius:14px;padding:10px 6px;font-size:22px;font-weight:900;
      color:#fff;cursor:pointer;box-shadow:0 4px 10px rgba(0,0,0,0.28);transition:transform .12s ease,filter .12s ease;touch-action:manipulation}
    .mlBtn:active{transform:scale(0.94)}
    .mlBtn.c0{background:linear-gradient(160deg,#4da6ff,#2672d9)}
    .mlBtn.c1{background:linear-gradient(160deg,#ff85b3,#d94886)}
    .mlBtn.c2{background:linear-gradient(160deg,#47d18c,#21995d)}
    .mlBtn.ok{transform:scale(1.08);filter:brightness(1.18);border-color:#ffe873}
    .mlBtn.wob{animation:mlWob .34s ease}
    @keyframes mlWob{0%,100%{transform:translateX(0)}25%{transform:translateX(-6px)}50%{transform:translateX(6px)}75%{transform:translateX(-4px)}}
    @media (max-height:460px){
      #mathLockCard{bottom:max(6px,env(safe-area-inset-bottom));width:min(88vw,330px);padding:7px 10px 8px;border-radius:14px}
      .mlTop{margin-bottom:2px}
      .mlTitle{font-size:12px}
      .mlMsg{font-size:11px}
      .mlEq{font-size:20px;margin:1px 0 5px}
      .mlRow{gap:6px}
      .mlBtn{padding:6px 4px;font-size:18px;border-radius:11px}
    }
  `;
  document.head.appendChild(st);
  const card = document.createElement('div');
  card.id = 'mathLockCard'; card.className = 'hidden';
  card.innerHTML = '<div class="mlTop"><span class="mlTitle"></span><span class="mlMsg"></span></div><div class="mlEq"></div><div class="mlRow"></div>';
  document.body.appendChild(card);
  MATH_LOCK.el = card;
  MATH_LOCK.hdr = card.querySelector('.mlTitle');
  MATH_LOCK.msg = card.querySelector('.mlMsg');
  MATH_LOCK.eq = card.querySelector('.mlEq');
  const row = card.querySelector('.mlRow');
  for (let i = 0; i < 3; i++) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'mlBtn c' + i;
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); mathLockPick(b, Number(b.dataset.val)); });
    row.appendChild(b); MATH_LOCK.btns.push(b);
  }
}
function mathLockNextQ() {
  let a = 2, b = 3, op = '+', ans = 5, key = '';
  for (let tries = 0; tries < 12; tries++) {
    const add = Math.random() < 0.6;
    if (add) {
      a = 1 + Math.floor(Math.random() * 8);
      b = 1 + Math.floor(Math.random() * Math.min(7, 15 - a));
      op = '+'; ans = a + b;
    } else {
      a = 3 + Math.floor(Math.random() * 8);
      b = 1 + Math.floor(Math.random() * (a - 1));
      op = '−'; ans = a - b;
    }
    key = a + op + b;
    if (key !== MATH_LOCK.lastQ) break;
  }
  MATH_LOCK.lastQ = key; MATH_LOCK.ans = ans;
  const opts = new Set([ans]);
  const deltas = [-3, -2, -1, 1, 2, 3, 4];
  let guard = 0;
  while (opts.size < 3 && guard++ < 40) {
    const d = deltas[Math.floor(Math.random() * deltas.length)];
    const v = ans + d;
    if (v >= 1 && v <= 16) opts.add(v);
  }
  const arr = [...opts];
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  MATH_LOCK.hdr.textContent = '🔓 Unlock Cage (' + (MATH_LOCK.step + 1) + '/' + MATH_LOCK.total + ')';
  MATH_LOCK.eq.textContent = a + ' ' + op + ' ' + b + ' = ?';
  MATH_LOCK.msg.textContent = 'Tap the right answer!';
  MATH_LOCK.btns.forEach((btn, idx) => {
    btn.classList.remove('ok', 'wob');
    btn.textContent = String(arr[idx]);
    btn.dataset.val = String(arr[idx]);
  });
}
function openMathLock(cage) {
  if (!cage) return;
  if (typeof humanRoleOn === 'function' && humanRoleOn()) return;
  ensureMathLockUi();
  if (MATH_LOCK.open && MATH_LOCK.cage === cage) return;
  MATH_LOCK.open = true; MATH_LOCK.cage = cage; MATH_LOCK.step = 0; MATH_LOCK.busy = false;
  hideTap();
  mathLockNextQ();
  MATH_LOCK.el.classList.remove('hidden');
}
function closeMathLock() {
  MATH_LOCK.open = false; MATH_LOCK.cage = null; MATH_LOCK.busy = false;
  if (MATH_LOCK.el) MATH_LOCK.el.classList.add('hidden');
}
function mathLockPick(btn, val) {
  if (!MATH_LOCK.open || MATH_LOCK.busy) return;
  if (val !== MATH_LOCK.ans) {
    btn.classList.remove('wob'); void btn.offsetWidth; btn.classList.add('wob');
    MATH_LOCK.msg.textContent = 'Try again! 💛';
    try { tone(240, 0.11, 'sine', 0.07); } catch (e) {}
    return;
  }
  MATH_LOCK.busy = true;
  btn.classList.add('ok');
  MATH_LOCK.step++;
  try { tone(587 + MATH_LOCK.step * 140, 0.12, 'triangle', 0.09); } catch (e) {}
  try { spawnHeart(cat.pos.x, 1.1, cat.pos.z, '⭐'); } catch (e) {}
  if (MATH_LOCK.step < MATH_LOCK.total) {
    MATH_LOCK.msg.textContent = '⭐ Great job! 1 more!';
    setTimeout(() => {
      if (!MATH_LOCK.open) return;
      MATH_LOCK.busy = false;
      mathLockNextQ();
    }, 420);
  } else {
    MATH_LOCK.msg.textContent = '🎉 Cage unlocked!';
    const cage = MATH_LOCK.cage;
    setTimeout(() => {
      closeMathLock();
      const pc = window.__pc;
      if (pc && pc.cagedByCatcher && pc.breakOutOfKennel) {
        pc.breakOutOfKennel(pc.cagedByCatcher.cage || cage);
      } else if (CATCH.inCage) {
        openCage(CATCH.inCage, true);
      }
      try { rwEvent('escape'); } catch (e) {}
    }, 360);
  }
}

// ---- Playable Animal Catcher mode ----
try {
  initPlayableCatcher({
    THREE, scene, camera, cat, W, input, keyAxis, chip, spawnHeart, sfx, save, persist, tone, accessories, collarGroup,
    makePerson, personAnim, makeCarrier, actGlb, labelSprite, napSpots, stopNap, catName, setPlaying: v => { playing = v; }, napOn: () => nap.on, makeHideout, HIDE, CATCH, allPreyAnimals, playableCatcherPrey, animalCatchable, setAnimalPos, animalVisible,
    freeCage, cageHasAnimal, worldCoin, makeSpinWheel, attachVanWheels, spinVehicleWheels,
    get MP() { return MP; },
    started: () => started, playing: () => playing, myName: () => mpSanitizeName(catName()),
    getBuildPicker: () => buildPicker, setBuildPicker: f => { buildPicker = f; },
    getChoosePlayer: () => choosePlayer, setChoosePlayer: f => { choosePlayer = f; },
    getUpdateCat: () => updateCat, setUpdateCat: f => { updateCat = f; },
    getCatchPlayer: () => catchPlayer, setCatchPlayer: f => { catchPlayer = f; },
    updateCamera: (dt, snap) => updateCamera(dt, snap),
    openMathLock, closeMathLock, clearClampSides: () => clearClampSides(cat),
  });
} catch (e) { console.warn('[playable catcher]', e); }

// ---- Purrvale Pet Police: Police Station, Jail Cell, Police Car, Playable Police Officer (GFA-46) ----
try {
  initPolice({
    THREE, scene, camera, cat, W, input, keyAxis, chip, spawnHeart, sfx, save, persist, tone, accessories, napSpots,
    makePerson, personAnim, personUpdate, actGlb, labelSprite, catName,
    CATCH, catcherCarryingAnimal, rescueCarriedAnimal, freeCat,
    get npcs() { return npcs; }, get ROAM() { return ROAM; },
    get MP() { return MP; },
    started: () => started, playing: () => playing,
    getBuildPicker: () => buildPicker, setBuildPicker: f => { buildPicker = f; },
    getChoosePlayer: () => choosePlayer, setChoosePlayer: f => { choosePlayer = f; },
    getUpdateCat: () => updateCat, setUpdateCat: f => { updateCat = f; },
    getCatchPlayer: () => catchPlayer, setCatchPlayer: f => { catchPlayer = f; },
    updateCamera: (dt, snap) => updateCamera(dt, snap),
  });
} catch (e) { console.warn('[police]', e); }

// ===================== PICK SCREEN: clean tabbed menu - "Animals" tab | "Catchers & Police" tab (v=20261218mn) =====================
// Two pill tabs at the top of the pick panel; the middle of the panel scrolls ONLY the active tab's cards.
// Nothing is pinned or sticky over the list any more, so no card can be hidden behind another box.
let pickMenuTab = null; // 'animals' | 'helpers' (null = follow the saved role when the menu opens)
function roleTab() { return currentPlayRole() === 'cat' ? 'animals' : 'helpers'; }
function ensurePickMenuTop() {
  const panel = $('psPanelPick'); if (!panel) return null;
  let top = $('pickMenuTop');
  if (!top) {
    top = document.createElement('div'); top.id = 'pickMenuTop';
    top.innerHTML = '<div class="pmTabs" role="tablist">' +
      '<button type="button" class="pmTab" data-tab="animals" role="tab" data-narrate="Animals"><span class="pmIco">\ud83d\udc3e</span><span class="pmLbl">Animals</span></button>' +
      '<button type="button" class="pmTab" data-tab="helpers" role="tab" data-narrate="Catchers and Police"><span class="pmIco">\ud83d\ude93</span><span class="pmLbl">Catchers &amp; Police</span></button>' +
      '</div>';
    panel.insertBefore(top, panel.firstChild);
    top.querySelectorAll('.pmTab').forEach(b => { b.onclick = () => { pickMenuTab = b.dataset.tab; try { sfx.pop && sfx.pop(); } catch (e) {} applyPickMenuTab(); try { const pk = $('picker'); if (pk) pk.scrollTop = 0; } catch (e) {} try { if ($('psPanelMe') && !$('psPanelMe').classList.contains('hidden')) buildMePanel(); else pvRenderCharNameBox(); } catch (e) {} }; });
  } else if (panel.firstChild !== top) panel.insertBefore(top, panel.firstChild);
  panel.classList.add('tabbedPick');
  return top;
}
function applyPickMenuTab() {
  const box = $('picker'); if (!box) return;
  const tab = pickMenuTab || roleTab();
  box.dataset.tab = tab;
  const ag = box.querySelector('.animalsGroup'), hg = box.querySelector('.helpersGroup');
  if (ag) ag.classList.toggle('tabHidden', tab !== 'animals');
  if (hg) hg.classList.toggle('tabHidden', tab !== 'helpers');
  const top = $('pickMenuTop');
  if (top) top.querySelectorAll('.pmTab').forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
}
function decorateRoleCards(hb) {
  const pc = hb.querySelector('.pcPick'), pol = hb.querySelector('.polPick');
  if (pc && !pc.querySelector('.roleSub')) { const s = document.createElement('span'); s.className = 'roleSub'; s.textContent = 'Animal Control'; pc.appendChild(s); }
  if (pol) {
    const n = pol.querySelector('.pname'); if (n && n.textContent !== 'Pet Police') n.textContent = 'Pet Police';
    if (!pol.querySelector('.roleSub')) { const s = document.createElement('span'); s.className = 'roleSub'; s.textContent = 'Police Station'; pol.appendChild(s); }
  }
}
function organizeRolePicker() {
  const box = $('picker'); if (!box) return;
  ensurePickMenuTop();
  const kids = [...box.children];
  let animals = box.querySelector(':scope > .pickGroup.animalsGroup');
  let helpers = box.querySelector(':scope > .pickGroup.helpersGroup');
  if (!animals) {
    animals = document.createElement('div'); animals.className = 'pickGroup animalsGroup';
    animals.innerHTML = '<div class="pgBody"></div>';
  }
  if (!helpers) {
    helpers = document.createElement('div'); helpers.className = 'pickGroup helpersGroup';
    helpers.innerHTML = '<div class="pgHead" data-narrate="Catchers and Police"><span class="pgIco">\ud83d\ude93</span><span class="pgTitle">Catchers &amp; Police</span></div><div class="pgBody"></div>';
  }
  const ab = animals.querySelector('.pgBody'), hb = helpers.querySelector('.pgBody');
  for (const k of kids) {
    if (k === animals || k === helpers) continue;
    if (k.classList.contains('pcPick') || k.classList.contains('polPick')) hb.appendChild(k); else ab.appendChild(k);
  }
  // keep the Catcher card before the Police card
  const pc = hb.querySelector('.pcPick'), pol = hb.querySelector('.polPick');
  if (pc && pol && pc.nextSibling !== pol) hb.insertBefore(pc, pol);
  decorateRoleCards(hb);
  box.appendChild(animals); box.appendChild(helpers);
  box.classList.add('grouped', 'tabbed');
  syncRolePickerUI();
}
function syncRolePickerUI() {
  const box = $('picker'); if (!box) return;
  const role = currentPlayRole();
  const pcB = box.querySelector('.pcPick'), polB = box.querySelector('.polPick');
  if (pcB) pcB.classList.toggle('sel', role === 'catcher');
  if (polB) polB.classList.toggle('sel', role === 'police');
  if (role !== 'cat') {
    box.querySelectorAll('.pick:not(.pcPick):not(.polPick), .groupCard').forEach(x => x.classList.remove('sel'));
  }
  const ag = box.querySelector('.animalsGroup'), hg = box.querySelector('.helpersGroup');
  if (ag) ag.classList.toggle('active', role === 'cat');
  if (hg) hg.classList.toggle('active', role !== 'cat');
  applyPickMenuTab();
  // "Playing as" indicator above the big Play button
  const ps = document.querySelector('#start .ps'); if (!ps) return;
  let ind = $('playingAs');
  if (!ind) {
    ind = document.createElement('div'); ind.id = 'playingAs';
    const bottom = ps.querySelector('.psBottom');
    if (bottom) ps.insertBefore(ind, bottom); else ps.appendChild(ind);
  }
  let ico = '\ud83d\udc3e', name = '';
  if (role === 'catcher') { ico = '\ud83d\ude90'; name = 'Animal Catcher'; }
  else if (role === 'police') { ico = '\ud83d\udc6e'; name = 'Pet Police'; }
  else {
    try {
      const g = groupOf();
      name = g ? g.members.map(id => ANIMALS[id].name).join(', ') : ((ANIMALS[activeId] && ANIMALS[activeId].name) || 'Animal');
      if (g) name = (ANIMALS[activeId] && ANIMALS[activeId].name ? ANIMALS[activeId].name + ' \u00b7 ' : '') + 'The Sisters';
    } catch (e) { name = 'Animal'; }
  }
  ind.className = 'playingAs role-' + role;
  ind.innerHTML = '<span class="paLbl">Playing as:</span><span class="paIco">' + ico + '</span><span class="paName"></span><span class="paOk">\u2705</span>';
  ind.querySelector('.paName').textContent = name;
  try { const t = $('psTitle'); const me = $('psPanelMe'); if (t && (!me || me.classList.contains('hidden'))) t.textContent = 'Pick Who You Play'; } catch (e) {}
}
window.__syncRolePickerUI = syncRolePickerUI;
// every time the pick menu opens, show the tab that matches the saved role
function openPickMenuTab() { pickMenuTab = roleTab(); try { organizeRolePicker(); } catch (e) {} try { const pk = $('picker'); if (pk) pk.scrollTop = 0; } catch (e) {} }
{
  const _bpRoles = buildPicker;
  buildPicker = function () { const r = _bpRoles.apply(this, arguments); try { organizeRolePicker(); } catch (e) { console.warn('picker groups', e); } return r; };
  buildPicker();
  try {
    const _spt = showPickTab;
    showPickTab = function (which) { const r = _spt.apply(this, arguments); if (which !== 'me') { try { openPickMenuTab(); } catch (e) {} } return r; };
  } catch (e) {}
  try {
    const st = $('start');
    if (st && window.MutationObserver) {
      let wasHidden = st.classList.contains('hidden');
      new MutationObserver(() => { const h = st.classList.contains('hidden'); if (wasHidden && !h) { try { openPickMenuTab(); } catch (e) {} } wasHidden = h; }).observe(st, { attributes: true, attributeFilter: ['class'] });
    }
  } catch (e) {}
}
// ===================== CAGE POLISH: catchers hold the carrier with both hands, captured cats sit neatly inside =====================
// Kid-safe cozy look: soft cushion in the carrier and in every Animal Control cage. Cats are scaled to fit, feet resting on the
// cushion, facing out of the front grille/door, gently looking around. Original scale is restored the moment they are freed.
const CAGE_POLISH = { touched: new Map(), t0: performance.now() };
const CARRIER_FLOOR = 0.075;
const CARRIER_INNER = { x: 0.80, y: 0.47, z: 0.50 };
function polishPad(w, h, d, color) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.95 })); m.receiveShadow = true; return m; }
function dressCarrier(cr) {
  if (!cr || cr.userData.polished) return;
  cr.userData.polished = true;
  const pad = polishPad(0.84, 0.035, 0.52, '#ffd6e6'); pad.position.set(0, CARRIER_FLOOR - 0.0175, 0); cr.add(pad);
  const rim = polishPad(0.86, 0.012, 0.54, '#fff1c9'); rim.position.set(0, CARRIER_FLOOR - 0.036, 0); cr.add(rim);
}
function dressCage(k) {
  if (!k || !k.obj || k.obj.userData.polished) return;
  k.obj.userData.polished = true;
  const bed = polishPad(0.9, 0.035, 0.9, '#ffe0ec'); bed.position.set(0, 0.06 + 0.0175, 0); k.obj.add(bed);
  const pillow = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), new THREE.MeshStandardMaterial({ color: '#fff4d6', roughness: 0.95 })); pillow.scale.set(1.4, 0.45, 1); pillow.position.set(0, 0.1, -0.3); k.obj.add(pillow);
}
const CAGE_FLOOR_TOP = 0.035 + 0.06 + 0.035;
function polishLocalBox(root) {
  if (root.userData.polishBox) return root.userData.polishBox;
  const sx = root.scale.x || 1, sy = root.scale.y || 1, sz = root.scale.z || 1;
  root.scale.set(1, 1, 1); root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const box = new THREE.Box3(), v = new THREE.Vector3();
  root.traverse(n => {
    if ((!n.isMesh && !n.isSkinnedMesh) || !n.geometry || !n.geometry.attributes.position) return;
    if (n.isSprite) return;
    const pos = n.geometry.attributes.position, step = Math.max(1, Math.floor(pos.count / 2500));
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i);
      if (n.isSkinnedMesh && n.skeleton) { n.skeleton.update(); n.applyBoneTransform(i, v); }
      v.applyMatrix4(n.matrixWorld).applyMatrix4(inv); box.expandByPoint(v);
    }
  });
  root.scale.set(sx, sy, sz); root.updateMatrixWorld(true);
  if (box.isEmpty()) return null;
  root.userData.polishBox = box;
  return box;
}
function polishRemember(root) {
  if (!CAGE_POLISH.touched.has(root)) CAGE_POLISH.touched.set(root, { scale: root.scale.clone() });
}
function polishPlaceInside(root, cx, cz, floorY, yaw, fit, alongX) {
  if (!root) return;
  const box = polishLocalBox(root); if (!box) return;
  polishRemember(root);
  const size = box.getSize(new THREE.Vector3());
  const len = Math.max(0.05, size.z), wid = Math.max(0.05, size.x), hgt = Math.max(0.05, size.y);
  const s = Math.min(1, fit.y / hgt, (alongX ? fit.x : fit.z) / len, (alongX ? fit.z : fit.x) / wid) * 0.94;
  root.scale.setScalar(CAGE_POLISH.touched.get(root).scale.x * s);
  root.rotation.y = yaw;
  root.updateMatrixWorld(true);
  const bx = (box.min.x + box.max.x) / 2 * root.scale.x, bz = (box.min.z + box.max.z) / 2 * root.scale.z;
  const ox = bx * Math.cos(yaw) + bz * Math.sin(yaw), oz = -bx * Math.sin(yaw) + bz * Math.cos(yaw);
  root.position.set(cx - ox, floorY - box.min.y * root.scale.y, cz - oz);
  polishCuteLook(root);
}
function polishCuteLook(root) {
  const t = (performance.now() - CAGE_POLISH.t0) / 1000 + (root.id % 7);
  let head = null;
  root.traverse(n => { if (!head && n.isBone && /^(head|mixamorigHead)$/i.test(n.name)) head = n; });
  if (!head) return;
  const u = head.userData;
  // if the animation clip did not rewrite this bone since last frame, go back to its base pose first (never accumulate)
  if (u.cpOut && head.quaternion.equals(u.cpOut) && u.cpBase) head.quaternion.copy(u.cpBase);
  u.cpBase = head.quaternion.clone();
  head.rotation.y += Math.sin(t * 0.9) * 0.28; head.rotation.z += Math.sin(t * 1.7) * 0.06;
  u.cpOut = head.quaternion.clone();
}
function polishRestoreAll(keep) {
  for (const [root, o] of CAGE_POLISH.touched) {
    if (keep.has(root)) continue;
    root.scale.copy(o.scale);
    CAGE_POLISH.touched.delete(root);
  }
}
function carrierGrilleYaw(cr) {
  const q = new THREE.Quaternion(); cr.getWorldQuaternion(q);
  const d = new THREE.Vector3(-1, 0, 0).applyQuaternion(q);
  return Math.atan2(d.x, d.z);
}
function carrierHeldUp(c) { return c.carrier && c.carrier.position.y > 0.4; }
function polishCarrySway(c) {
  const cr = c.carrier; if (!cr) return;
  dressCarrier(cr);
  if (!carrierHeldUp(c)) { cr.rotation.x = 0; return; }
  const moving = (c._polishLX !== undefined) && Math.hypot(c.x - c._polishLX, c.z - c._polishLZ) > 0.002;
  c._polishLX = c.x; c._polishLZ = c.z;
  const t = performance.now() / 1000;
  const amp = moving ? 1 : 0.35;
  cr.rotation.z = Math.sin(t * 7.2) * 0.035 * amp;
  cr.rotation.x = Math.sin(t * 3.6) * 0.02 * amp;
  cr.position.y += Math.abs(Math.sin(t * 7.2)) * 0.018 * amp;
}
const _pqA = new THREE.Quaternion(), _pqB = new THREE.Quaternion(), _pvA = new THREE.Vector3(), _pvB = new THREE.Vector3();
function polishAimBone(bone, child, target) {
  if (!bone || !child || !bone.parent) return;
  bone.updateWorldMatrix(true, true);
  bone.getWorldPosition(_pvA); child.getWorldPosition(_pvB);
  const cur = _pvB.sub(_pvA); if (cur.lengthSq() < 1e-8) return; cur.normalize();
  const want = target.clone().sub(_pvA); if (want.lengthSq() < 1e-8) return; want.normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(cur, want);
  bone.getWorldQuaternion(_pqA); bone.parent.getWorldQuaternion(_pqB);
  bone.quaternion.copy(_pqB.invert().multiply(q.multiply(_pqA)));
  bone.updateWorldMatrix(false, true);
}
function polishCarryArms(c) {
  const P = c.P; if (!P || !P.model || !carrierHeldUp(c) || !c.carrier.parent) return;
  const m = P.model;
  const cr = c.carrier; cr.updateWorldMatrix(true, false);
  // which carrier end (+x / -x) is on the catcher's left side?
  const eP = cr.localToWorld(new THREE.Vector3(0.47, 0.34, 0)), eN = cr.localToWorld(new THREE.Vector3(-0.47, 0.34, 0));
  const la = m.getObjectByName('mixamorigLeftArm'), ra = m.getObjectByName('mixamorigRightArm');
  let leftSign = 1;
  if (la && ra) { const lp = la.getWorldPosition(new THREE.Vector3()), rp = ra.getWorldPosition(new THREE.Vector3()); leftSign = lp.distanceTo(eP) + rp.distanceTo(eN) <= lp.distanceTo(eN) + rp.distanceTo(eP) ? 1 : -1; }
  for (const side of ['Left', 'Right']) {
    const arm = m.getObjectByName('mixamorig' + side + 'Arm'), fore = m.getObjectByName('mixamorig' + side + 'ForeArm'), hand = m.getObjectByName('mixamorig' + side + 'Hand');
    if (!arm || !fore || !hand) continue;
    const sgn = (side === 'Left' ? 1 : -1) * leftSign;
    const grip = cr.localToWorld(new THREE.Vector3(sgn * 0.47, 0.34, 0.0));
    const elbowHint = cr.localToWorld(new THREE.Vector3(sgn * 0.62, 0.18, -0.12));
    polishAimBone(arm, fore, elbowHint);
    polishAimBone(fore, hand, grip);
  }
}
function polishAnimalRoot(a) { if (a && a.special) return a.special.root; return a.sister ? (a.n && a.n.root) : (a.ag && a.ag.root); }
function updateCagePolish() {
  const keep = new Set();
  try {
    if (HIDE && HIDE.cages) for (const k of HIDE.cages) dressCage(k);
    for (const c of CATCH.list) {
      if (!c.carrier) { c._polishLX = undefined; continue; }
      polishCarrySway(c);
      polishCarryArms(c);
    }
    const inVan = R => R && R.phase === 'drive';
    if (cat.root && (CATCH.held || CATCH.inCage)) {
      if (CATCH.held && CATCH.held.carrier && !inVan(CATCH.ride)) {
        const cr = CATCH.held.carrier;
        const floor = cr.localToWorld(new THREE.Vector3(0, CARRIER_FLOOR, 0));
        polishPlaceInside(cat.root, floor.x, floor.z, floor.y, carrierGrilleYaw(cr), CARRIER_INNER, true);
        cat.pos.copy(cat.root.position); cat.yaw = cat.root.rotation.y;
        keep.add(cat.root);
      } else if (CATCH.inCage && !CATCH.held) {
        const k = CATCH.inCage;
        polishPlaceInside(cat.root, k.x, k.z + 0.02, CAGE_FLOOR_TOP, 0, { x: 0.92, y: 0.86, z: 0.9 }, false);
        cat.pos.copy(cat.root.position); cat.yaw = 0;
        keep.add(cat.root);
      }
    }
    // Playable Animal Catcher holding a caught pet inside a visible pet carrier cage (both arms gripping it)
    try {
      const pc = window.__pc;
      if (pc && pc.on && pc.carry && pc.carrier && pc.carrier.visible && !pc.driving && pc.person) {
        const cr = pc.carrier;
        const fakeC = { P: pc.person, carrier: cr, x: cat.pos.x, z: cat.pos.z, _polishLX: pc._polishLX, _polishLZ: pc._polishLZ };
        cr.position.set(0, PC_CARRY_HOLD_Y, PC_CARRY_HOLD_Z);
        cr.rotation.set(0, Math.PI / 2, 0);
        polishCarrySway(fakeC);
        pc._polishLX = fakeC._polishLX; pc._polishLZ = fakeC._polishLZ;
        if (cat.root) cat.root.updateMatrixWorld(true);
        polishCarryArms(fakeC);
        let root = null;
        if (pc.carry.kind === 'npc' && pc.carry.a) root = polishAnimalRoot(pc.carry.a);
        else if (pc.carry.kind === 'mp' && pc.carry.r && pc.carry.r.root) root = pc.carry.r.root;
        if (root) {
          root.visible = true;
          const floor = cr.localToWorld(new THREE.Vector3(0, CARRIER_FLOOR, 0));
          polishPlaceInside(root, floor.x, floor.z, floor.y, carrierGrilleYaw(cr), CARRIER_INNER, true);
          if (pc.carry.kind === 'npc' && pc.carry.a) {
            const a = pc.carry.a;
            if (a.sister && a.n) a.n.pos.copy(root.position);
            else if (a.special) { a.x = root.position.x; a.z = root.position.z; a.special.x = root.position.x; a.special.z = root.position.z; }
            else { a.x = root.position.x; a.z = root.position.z; }
          }
          keep.add(root);
        }
      }
    } catch (e) {}
    if (typeof ROAM !== 'undefined' && ROAM.list) {
      const all = ROAM.list.concat(typeof sisterAnimals === 'function' ? sisterAnimals() : [], typeof specialPets === 'function' ? specialPets() : []);
      for (const a of all) {
        const root = polishAnimalRoot(a); if (!root) continue;
        if (a.state === 'carried') {
          const c = a.by; if (!c || !c.carrier || inVan(c.npcRide) || !root.visible) continue;
          const cr = c.carrier, floor = cr.localToWorld(new THREE.Vector3(0, CARRIER_FLOOR, 0));
          polishPlaceInside(root, floor.x, floor.z, floor.y, carrierGrilleYaw(cr), CARRIER_INNER, true);
          if (a.sister && a.n) a.n.pos.copy(root.position); else { a.x = root.position.x; a.z = root.position.z; }
          keep.add(root);
        } else if (a.state === 'caged' && a.cage) {
          polishPlaceInside(root, a.cage.x, a.cage.z + 0.02, CAGE_FLOOR_TOP, 0, { x: 0.92, y: 0.86, z: 0.9 }, false);
          if (a.sister && a.n) a.n.pos.copy(root.position);
          keep.add(root);
        }
      }
    }
    if (HIDE && HIDE.cages) for (const k of HIDE.cages) {
      const p = k.pet; if (!p || !p.root || !p.root.parent || p.free > 0) continue;
      polishPlaceInside(p.root, k.x, k.z + 0.02, CAGE_FLOOR_TOP, 0, { x: 0.92, y: 0.86, z: 0.9 }, false);
      keep.add(p.root);
    }
    try {
      if (typeof MP !== 'undefined' && MP && MP.remotes) for (const r of MP.remotes.values()) {
        if (r.cageIdx >= 0 && r.root && HIDE && HIDE.cages && HIDE.cages[r.cageIdx]) {
          const k = HIDE.cages[r.cageIdx];
          polishPlaceInside(r.root, k.x, k.z + 0.02, CAGE_FLOOR_TOP, 0, { x: 0.92, y: 0.86, z: 0.9 }, false);
          keep.add(r.root);
        }
      }
    } catch (e) {}
  } catch (e) { window.__cagePolishErr = String(e && e.stack || e); }
  polishRestoreAll(keep);
}

// ===================== MP CAGE LOCK: captured multiplayer pets stay INSIDE the catcher's carrier / kennel on every screen =====================
// Runs LAST in the frame (after MP.update interpolates remote players), so stale peer x/z packets can never draw a captured
// pet loose on the street. Carried pets sit inside the held pet carrier facing out of the grille; kennelled pets sit inside
// their Animal Control kennel facing the door. Scale is restored the moment they are freed.
const MP_CAGE_LOCK = { held: new Map(), carrierOf: new Map() };
function mpLockRemember(root) {
  if (MP_CAGE_LOCK.held.has(root)) return;
  const o = CAGE_POLISH.touched.get(root);   // cage polish may already have shrunk it: remember the ORIGINAL scale
  MP_CAGE_LOCK.held.set(root, { scale: o ? o.scale.clone() : root.scale.clone() });
}
function mpLockRemoteCarrier(r) {
  const P = r.catcherModel; if (!P || !P.root) return null;
  let cr = MP_CAGE_LOCK.carrierOf.get(r.pid);
  if (!cr || cr.parent !== P.root) { cr = makeCarrier(); P.root.add(cr); MP_CAGE_LOCK.carrierOf.set(r.pid, cr); }
  dressCarrier(cr);
  cr.visible = true;
  cr.position.set(0, PC_CARRY_HOLD_Y, PC_CARRY_HOLD_Z);
  cr.rotation.set(0, Math.PI / 2, 0);
  try { polishCarryArms({ P, carrier: cr }); } catch (e) {}
  return cr;
}
function mpLockHeldBy() {
  // pid -> carrier mesh that holds that multiplayer pet
  const map = new Map();
  const pc = window.__pc;
  if (pc && pc.on && pc.carry && pc.carry.kind === 'mp' && pc.carrier && pc.carrier.visible && !pc.driving) map.set(pc.carry.pid, pc.carrier);
  if (typeof MP !== 'undefined' && MP && MP.remotes) for (const r of MP.remotes.values()) {
    if (!(r.pc && r.pc.role) || typeof r.pc.held !== 'string' || !r.pc.held.startsWith('p:')) continue;
    if (r.pc.driving) continue;
    const pid = r.pc.held.slice(2);
    if (map.has(pid)) continue;
    const cr = mpLockRemoteCarrier(r);
    if (cr) map.set(pid, cr);
  }
  return map;
}
function mpCageLockLate() {
  const keep = new Set();
  try {
    const pc = window.__pc;
    const mpOn = typeof MP !== 'undefined' && MP && MP.remotes;
    const heldBy = mpOn ? mpLockHeldBy() : new Map();
    if (mpOn) for (const [pid, cr] of MP_CAGE_LOCK.carrierOf) {
      const r = MP.remotes.get(pid);
      if (!r) { try { cr.parent && cr.parent.remove(cr); } catch (e) {} MP_CAGE_LOCK.carrierOf.delete(pid); continue; }
      const carrying = !!(r.pc && r.pc.role && typeof r.pc.held === 'string' && r.pc.held.startsWith('p:') && !r.pc.driving);
      if (!carrying) cr.visible = false;
    }
    const placeCarrier = (root, cr) => {
      cr.updateWorldMatrix(true, false);
      const floor = cr.localToWorld(new THREE.Vector3(0, CARRIER_FLOOR, 0));
      polishPlaceInside(root, floor.x, floor.z, floor.y, carrierGrilleYaw(cr), CARRIER_INNER, true);
    };
    const placeKennel = (root, k) => polishPlaceInside(root, k.x, k.z + 0.02, CAGE_FLOOR_TOP, 0, { x: 0.92, y: 0.86, z: 0.9 }, false);
    if (mpOn) for (const r of MP.remotes.values()) {
      if (!r.root) continue;
      const cr = heldBy.get(r.pid);
      if (cr) {
        r.pcHiddenInVeh = false;
        r.root.visible = true;
        mpLockRemember(r.root);
        placeCarrier(r.root, cr);
        r.pos.set(r.root.position.x, r.root.position.y, r.root.position.z);
        try { if (r.mixer) playAnimOn(r, 'idle', 0.2); } catch (e) {}
        keep.add(r.root);
        continue;
      }
      let kLock = (r.cageIdx >= 0 && HIDE && HIDE.cages && HIDE.cages[r.cageIdx]) ? HIDE.cages[r.cageIdx] : null;
      if (!kLock && HIDE && HIDE.cages) {
        for (const k of HIDE.cages) if (k && k.occupant === 'pc:' + r.pid) { kLock = k; break; }
      }
      if (!kLock && mpOn && HIDE && HIDE.cages) {
        for (const rc of MP.remotes.values()) {
          if (!(rc.pc && rc.pc.role && Array.isArray(rc.pc.kennels))) continue;
          const hit = rc.pc.kennels.find(it => it && it.p === r.pid && Number.isInteger(it.i));
          if (hit && HIDE.cages[hit.i]) { kLock = HIDE.cages[hit.i]; break; }
        }
      }
      if (kLock) {
        r.pcHiddenInVeh = false;
        r.root.visible = true;
        mpLockRemember(r.root);
        placeKennel(r.root, kLock);
        r.pos.set(kLock.x, 0.06, kLock.z);
        keep.add(r.root);
      }
    }
    // my own pet, captured by a remote Playable Animal Catcher
    if (pc && !pc.on && cat.root) {
      const me = mpOn ? MP.pid : null;
      const cr = me ? heldBy.get(me) : null;
      if (pc.caughtBy && !pc.inVeh && cr) {
        mpLockRemember(cat.root);
        placeCarrier(cat.root, cr);
        cat.pos.copy(cat.root.position); cat.yaw = cat.root.rotation.y;
        try { playAnim('idle'); } catch (e) {}
        keep.add(cat.root);
      } else if (pc.cagedByCatcher && pc.cagedByCatcher.cage) {
        mpLockRemember(cat.root);
        placeKennel(cat.root, pc.cagedByCatcher.cage);
        cat.pos.copy(cat.root.position); cat.yaw = 0;
        keep.add(cat.root);
      }
    }
    // Keep Math Lock synced with kennel state (auto-open if caged, auto-close if freed)
    const cagedNow = (typeof CATCH !== 'undefined' && CATCH.inCage) || (pc && pc.cagedByCatcher && pc.cagedByCatcher.cage) || null;
    if (cagedNow && started && playing && !(typeof humanRoleOn === 'function' && humanRoleOn())) {
      if (!MATH_LOCK.open) openMathLock(cagedNow);
    } else if (MATH_LOCK.open) {
      closeMathLock();
    }
  } catch (e) { window.__mpCageLockErr = String(e && e.stack || e); }
  for (const [root, o] of MP_CAGE_LOCK.held) {
    if (keep.has(root)) continue;
    root.scale.copy(o.scale);
    MP_CAGE_LOCK.held.delete(root);
  }
}

// ===================== HUMAN ROLE HUD: Animal Catcher / Police Officer hide all pet-only controls =====================
// Hides Claw, Chat, Meow, the pet context button (Fish / Eat Grass / Treat / Boop / Pounce...) and the cat Action Pack bar.
// Keeps Jump, the role's own buttons (Net, Drive, Load, Sit, Honk, Siren, Arrest...) and world interaction buttons.
// Top-left profile shows "Animal Catcher" + van badge or "Police Officer" + police badge. Everything is restored for cats.
const HUMAN_HUD = { on: null, badge: null };
function humanRoleKind() { try { if (window.__pc && window.__pc.on) return 'catcher'; if (window.__pol && window.__pol.on) return 'police'; } catch (e) {} return null; }
function updateHumanRoleHud() {
  const kind = humanRoleKind();
  const petOnly = ['clawBtn', 'chatBtn'];
  const setHide = (el, h) => { if (el) el.classList.toggle('humanHide', h); };
  if (!HUMAN_HUD.styled) {
    HUMAN_HUD.styled = true;
    const st = document.createElement('style');
    st.textContent = '.humanHide{display:none !important}' +
      '#roleBadge{display:flex;align-items:center;justify-content:center;width:56px;height:56px;border-radius:50%;font-size:32px;background:linear-gradient(160deg,#fff,#dff1ff);border:3px solid #fff;box-shadow:0 0 0 3px #3f8fe0}' +
      '#roleBadge.police{background:linear-gradient(160deg,#fff,#e3e8ff);box-shadow:0 0 0 3px #2d4bb3}';
    document.head.appendChild(st);
  }
  for (const id of petOnly) setHide($(id), !!kind);
  setHide(document.querySelector('#actions [data-act="meow"]'), !!kind);
  setHide($('apBar'), !!kind);
  const act = $('actBtn');
  if (act) {
    let hideAct = false;
    if (kind) { const k = CTX_STABLE.kind; hideAct = !(k === 'door' || k === 'world'); }
    setHide(act, hideAct);
  }
  try { if (kind && typeof wheelOpen !== 'undefined' && wheelOpen) closeWheel(); } catch (e) {}
  // profile
  const img = $('spImg'), nm = $('spName');
  if (img && nm) {
    let badge = HUMAN_HUD.badge;
    if (kind) {
      if (!badge) { badge = document.createElement('span'); badge.id = 'roleBadge'; img.parentNode.insertBefore(badge, img.nextSibling); HUMAN_HUD.badge = badge; }
      badge.textContent = kind === 'catcher' ? '🚐' : '👮';
      badge.classList.toggle('police', kind === 'police');
      badge.style.display = 'flex'; img.style.display = 'none';
      const want = (window.__pvRoleName ? window.__pvRoleName(kind) : (kind === 'catcher' ? 'Animal Catcher' : 'Police Officer'));
      if (nm.textContent !== want) nm.textContent = want;
    } else if (HUMAN_HUD.on) {
      if (badge) badge.style.display = 'none';
      img.style.display = '';
      try { updateStatus(); } catch (e) {}
    }
  }
  HUMAN_HUD.on = kind;
}
