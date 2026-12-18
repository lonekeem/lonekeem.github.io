// Purrvale: Giant Treehouse interior upgrade + Cozy Safe-Zone Corner (Cat Town).
// Replaces the old small raised tree house with a big ground-level treehouse that cats walk straight
// into through an extra-wide entrance. Everything is procedural (canvas textures + simple geometry),
// furniture is tucked against the walls so the middle stays open, and the pet only ever moves on player input.
import * as THREE from 'three';

export const TH = {
  cx: -111, cz: -114,
  // outer wall faces
  x0: -119.6, x1: -102.4, z0: -121.2, z1: -106.8,
  T: 0.36, WH: 5.4, doorHalf: 2.3, doorH: 3.7,
  built: false, inside: false, bubblesPopped: 0, musicOn: false,
};

// ------------------------------------------------------------------ canvas textures
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function texPlanks(base, dark, plankH = 64) {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let y = 0, row = 0; y < h; y += plankH, row++) {
      const off = (row % 2) * 128;
      for (let x = -256 + off; x < w; x += 256) {
        const shade = (rnd() - 0.5) * 22;
        g.fillStyle = 'rgba(' + (shade > 0 ? '255,240,210,' : '60,30,10,') + Math.abs(shade) / 60 + ')';
        g.fillRect(x, y, 256, plankH);
        g.strokeStyle = dark; g.lineWidth = 3; g.strokeRect(x, y, 256, plankH);
        g.strokeStyle = 'rgba(90,50,20,0.18)'; g.lineWidth = 1.5;
        for (let k = 0; k < 4; k++) { const yy = y + 8 + rnd() * (plankH - 16); g.beginPath(); g.moveTo(x + 6, yy); g.bezierCurveTo(x + 80, yy + 4, x + 160, yy - 4, x + 250, yy + 1); g.stroke(); }
        g.fillStyle = 'rgba(60,35,15,0.55)'; for (const nx of [x + 12, x + 244]) { g.beginPath(); g.arc(nx, y + plankH / 2, 2.2, 0, 7); g.fill(); }
      }
    }
  });
}
function texRug() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#f6e3c5'; g.fillRect(0, 0, w, h);
    const rings = [['#e8899a', 236], ['#f6e3c5', 206], ['#8fc7e8', 176], ['#f6e3c5', 146], ['#f2c66d', 116], ['#b9a3e3', 80], ['#f6e3c5', 44]];
    for (const [c, r] of rings) { g.fillStyle = c; g.beginPath(); g.arc(w / 2, h / 2, r, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(120,80,50,0.25)'; g.lineWidth = 2;
    for (let r = 20; r < 240; r += 10) { g.beginPath(); g.arc(w / 2, h / 2, r, 0, 7); g.stroke(); }
    // little paw prints around the border
    g.fillStyle = '#c9707f';
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2, x = w / 2 + Math.cos(a) * 221, y = h / 2 + Math.sin(a) * 221;
      g.beginPath(); g.ellipse(x, y + 3, 7, 5.5, 0, 0, 7); g.fill();
      for (const [dx, dy] of [[-7, -5], [-2.5, -9], [2.5, -9], [7, -5]]) { g.beginPath(); g.arc(x + dx, y + dy, 2.6, 0, 7); g.fill(); }
    }
  });
}
function texWindow() {
  return canvasTex(256, 256, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#7cc8ff'); sky.addColorStop(0.62, '#cdeeff'); sky.addColorStop(1, '#eaf8d8');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff4b0'; g.beginPath(); g.arc(196, 52, 26, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.9)';
    for (const [x, y, s] of [[60, 50, 1], [120, 84, 0.7], [40, 110, 0.6]]) { g.beginPath(); g.arc(x, y, 16 * s, 0, 7); g.arc(x + 18 * s, y - 6 * s, 20 * s, 0, 7); g.arc(x + 38 * s, y, 15 * s, 0, 7); g.fill(); }
    // distant treetops
    const cols = ['#5fae55', '#4c9a48', '#6fbf5f', '#3f8a40'];
    for (let i = 0; i < 14; i++) {
      const x = i * 20 - 6, y = 176 + (i % 3) * 8, r = 26 + (i % 4) * 5;
      g.fillStyle = cols[i % cols.length]; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    g.fillStyle = '#7cc35f'; g.fillRect(0, 214, w, 42);
  });
}
function texSign(text, bg = '#f3d7a6', fg = '#6b3f1d') {
  return canvasTex(512, 192, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#a8743f'; g.lineWidth = 12; g.strokeRect(8, 8, w - 16, h - 16);
    g.strokeStyle = 'rgba(120,70,30,0.25)'; g.lineWidth = 2;
    for (let y = 36; y < h; y += 40) { g.beginPath(); g.moveTo(16, y); g.lineTo(w - 16, y + 4); g.stroke(); }
    g.font = 'bold 84px "Arial Rounded MT Bold", "Comic Sans MS", sans-serif';
    let size = 84; while (g.measureText(text).width > w - 70 && size > 30) { size -= 4; g.font = 'bold ' + size + 'px "Arial Rounded MT Bold", "Comic Sans MS", sans-serif'; }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 4);
  });
}
function texGlow() {
  return canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,0.95)'); r.addColorStop(0.4, 'rgba(255,255,255,0.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
}

// ------------------------------------------------------------------ audio (Web Audio only, respects the game's sound setting)
let AC = null;
function audioCtx(api) {
  if (api.soundOn && !api.soundOn()) return null;
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
  if (AC.state === 'suspended') AC.resume().catch(() => {});
  return AC;
}
function bell(api, freq, t0, dur = 1.2, vol = 0.08, type = 'sine') {
  const a = audioCtx(api); if (!a) return null;
  const t = a.currentTime + t0;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.05);
  const o2 = a.createOscillator(), g2 = a.createGain();   // soft music-box overtone
  o2.type = 'sine'; o2.frequency.setValueAtTime(freq * 2.01, t);
  g2.gain.setValueAtTime(0.0001, t); g2.gain.exponentialRampToValueAtTime(vol * 0.25, t + 0.01); g2.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.5);
  o2.connect(g2).connect(a.destination); o2.start(t); o2.stop(t + dur);
  return [o, o2, g, g2];
}

// ------------------------------------------------------------------ build
export function buildGiantTreehouse(api) {
  if (TH.built) return TH;
  const { scene, W } = api;
  const L = W.layout && W.layout.TREEHOUSE; if (L) { TH.cx = L.x; TH.cz = L.z; }
  const root = new THREE.Group(); root.name = 'giantTreehouse'; scene.add(root); TH.root = root;
  const { x0, x1, z0, z1, T, WH, cx } = TH;
  const ix0 = x0 + T, ix1 = x1 - T, iz0 = z0 + T, iz1 = z1 - T;   // inner faces
  TH.inner = { x0: ix0, x1: ix1, z0: iz0, z1: iz1 };

  const plankFloor = texPlanks('#c9915a', 'rgba(92,52,22,0.55)', 64);
  plankFloor.wrapS = plankFloor.wrapT = THREE.RepeatWrapping; plankFloor.repeat.set(5, 4);
  const plankWall = texPlanks('#d9a56c', 'rgba(100,58,26,0.45)', 86);
  plankWall.wrapS = plankWall.wrapT = THREE.RepeatWrapping; plankWall.repeat.set(4, 1.4);
  const M = {
    floor: new THREE.MeshStandardMaterial({ map: plankFloor, roughness: 0.72 }),
    wall: new THREE.MeshStandardMaterial({ map: plankWall, roughness: 0.8 }),
    beam: new THREE.MeshStandardMaterial({ color: '#7a4a26', roughness: 0.7 }),
    darkBeam: new THREE.MeshStandardMaterial({ color: '#5a3419', roughness: 0.75 }),
    trim: new THREE.MeshStandardMaterial({ color: '#f4e2c4', roughness: 0.6 }),
    bark: new THREE.MeshStandardMaterial({ color: '#6e4a2c', roughness: 0.95 }),
    leaf: new THREE.MeshStandardMaterial({ color: '#4f9d45', roughness: 0.9 }),
    leaf2: new THREE.MeshStandardMaterial({ color: '#63b354', roughness: 0.9 }),
    roof: new THREE.MeshStandardMaterial({ color: '#8c5a33', roughness: 0.8 }),
    frame: new THREE.MeshStandardMaterial({ color: '#8a552c', roughness: 0.6 }),
  };
  TH.M = M;
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const box = (x, y, z, w, h, d, m, parent = root, shadow = false) => { const o = new THREE.Mesh(boxGeo, m); o.position.set(x, y, z); o.scale.set(w, h, d); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o; };
  const solid = (a0, a1, b0, b1, h = 6) => W.addSolid(a0, a1, b0, b1, h);
  TH.box = box;

  // floor
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 + 1.2, z1 - z0 + 1.6), M.floor);
  floor.rotation.x = -Math.PI / 2; floor.position.set(cx, 0.012, (z0 + z1) / 2 + 0.3); floor.receiveShadow = true; root.add(floor);

  // ---- walls: back, left, right, and front with an extra-wide entrance in the middle
  const wallH = WH;
  box((x0 + x1) / 2, wallH / 2, z0 + T / 2, x1 - x0, wallH, T, M.wall, root, true);
  box(x0 + T / 2, wallH / 2, (z0 + z1) / 2, T, wallH, z1 - z0, M.wall, root, true);
  box(x1 - T / 2, wallH / 2, (z0 + z1) / 2, T, wallH, z1 - z0, M.wall, root, true);
  solid(x0 - 0.1, x1 + 0.1, z0 - 0.1, iz0);
  solid(x0 - 0.1, ix0, z0, z1);
  solid(ix1, x1 + 0.1, z0, z1);
  const front = new THREE.Group(); front.name = 'treehouseFront'; root.add(front); TH.front = front;
  const dl = cx - TH.doorHalf, dr = cx + TH.doorHalf;
  for (const [a, b] of [[x0, dl], [dr, x1]]) box((a + b) / 2, wallH / 2, z1 - T / 2, b - a, wallH, T, M.wall, front, true);
  box(cx, TH.doorH + (wallH - TH.doorH) / 2, z1 - T / 2, dr - dl, wallH - TH.doorH, T, M.wall, front, true);
  solid(x0, dl, iz1, z1 + 0.1); solid(dr, x1, iz1, z1 + 0.1);
  // doorway frame + posts
  for (const x of [dl - 0.12, dr + 0.12]) box(x, TH.doorH / 2, z1 - T / 2, 0.26, TH.doorH + 0.1, T + 0.14, M.trim, front);
  box(cx, TH.doorH + 0.12, z1 - T / 2, dr - dl + 0.5, 0.26, T + 0.14, M.trim, front);
  // welcome sign above the entrance (outside)
  const welcome = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.2), new THREE.MeshStandardMaterial({ map: texSign('🌳 Treehouse 🐾'), roughness: 0.7 }));
  welcome.position.set(cx, TH.doorH + 0.95, z1 + 0.03); front.add(welcome);
  // front wall fades softly while the cat is inside so the camera always sees the cat
  TH.frontMats = [];
  front.traverse(n => { if (n.isMesh) { n.material = n.material.clone(); n.material.transparent = true; TH.frontMats.push(n.material); } });

  // ---- exposed timber posts and beams
  const posts = [[ix0 + 0.2, iz0 + 0.2], [ix1 - 0.2, iz0 + 0.2], [ix0 + 0.2, iz1 - 0.2], [ix1 - 0.2, iz1 - 0.2], [ix0 + 0.2, (iz0 + iz1) / 2], [ix1 - 0.2, (iz0 + iz1) / 2]];
  for (const [x, z] of posts) box(x, wallH / 2, z, 0.34, wallH, 0.34, M.beam);
  for (const z of [iz0 + 0.2, (iz0 + iz1) / 2, iz1 - 0.2]) box(cx, wallH - 0.18, z, ix1 - ix0, 0.32, 0.34, M.beam);
  for (const x of [ix0 + 0.2, ix1 - 0.2]) box(x, wallH - 0.18, (iz0 + iz1) / 2, 0.34, 0.32, iz1 - iz0, M.beam);
  // ceiling (seen from outside / above): warm planks, hidden while inside
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), new THREE.MeshStandardMaterial({ map: plankWall, roughness: 0.85, side: THREE.DoubleSide }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(cx, wallH, (z0 + z1) / 2); root.add(ceil);
  TH.ceiling = ceil;

  // ---- roof + giant tree outside
  const roofG = new THREE.Group(); roofG.name = 'treehouseRoof'; root.add(roofG); TH.roofG = roofG;
  const rw = x1 - x0 + 1.6, rd = z1 - z0 + 1.6, rh = 3.2;
  const roofShape = new THREE.Shape(); roofShape.moveTo(-rw / 2, 0); roofShape.lineTo(rw / 2, 0); roofShape.lineTo(0, rh); roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: rd, bevelEnabled: false });
  const roof = new THREE.Mesh(roofGeo, M.roof); roof.position.set(cx, wallH, z0 - 0.8); roof.castShadow = true; roofG.add(roof);
  // giant trunk rising behind the treehouse + leafy crown
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 3.0, 13, 18), M.bark); trunk.position.set(cx, 6.5, z0 - 2.6); trunk.castShadow = true; roofG.add(trunk);
  solid(cx - 2.6, cx + 2.6, z0 - 5.2, z0 - 0.2, 12);
  for (const [dx, dy, dz, r, m] of [[0, 13.2, -2.6, 5.2, M.leaf], [-4.6, 11.6, -1.6, 3.6, M.leaf2], [4.6, 11.8, -1.8, 3.7, M.leaf2], [-2.4, 12.4, 1.6, 3.4, M.leaf], [2.6, 12.6, 1.8, 3.5, M.leaf], [0, 10.8, 3.2, 3.2, M.leaf2]]) {
    const s = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), m); s.position.set(cx + dx, dy, z0 + dz); s.castShadow = true; roofG.add(s);
  }

  // ---- framed lookout windows
  const winTex = texWindow();
  const win = (x, y, z, ry, w = 2.6, h = 2.0, parent = root) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: winTex })); pane.position.z = 0.01; g.add(pane);
    const f = 0.14;
    box(0, h / 2 + f / 2, 0.04, w + f * 2, f, 0.1, M.frame, g); box(0, -h / 2 - f / 2, 0.04, w + f * 2, f, 0.1, M.frame, g);
    box(-w / 2 - f / 2, 0, 0.04, f, h, 0.1, M.frame, g); box(w / 2 + f / 2, 0, 0.04, f, h, 0.1, M.frame, g);
    box(0, 0, 0.03, 0.07, h, 0.06, M.trim, g); box(0, 0, 0.03, w, 0.07, 0.06, M.trim, g);
    box(0, -h / 2 - f - 0.05, 0.16, w + 0.5, 0.1, 0.36, M.frame, g);   // sill
    // little curtains
    const cur = new THREE.MeshStandardMaterial({ color: '#f7c9d4', roughness: 1 });
    box(-w / 2 - 0.22, 0.05, 0.06, 0.34, h + 0.3, 0.06, cur, g); box(w / 2 + 0.22, 0.05, 0.06, 0.34, h + 0.3, 0.06, cur, g);
  };
  win(cx + 4.6, 2.9, iz0 + 0.02, 0, 3.0, 2.1);
  win(cx - 1.2, 3.0, iz0 + 0.02, 0, 2.6, 2.1);
  win(ix1 - 0.02, 2.9, TH.cz - 2.6, -Math.PI / 2, 2.8, 2.1);
  win(ix1 - 0.02, 2.9, TH.cz + 2.4, -Math.PI / 2, 2.8, 2.1);
  win(ix0 + 0.02, 3.4, TH.cz + 3.6, Math.PI / 2, 2.4, 1.8);
  // front-wall windows live in the front group so they fade together with the front wall when the camera is outside
  win(dl / 2 + x0 / 2 + 0.6, 2.8, iz1 - 0.02, Math.PI, 2.2, 1.8, front);
  win(dr / 2 + x1 / 2 - 0.6, 2.8, iz1 - 0.02, Math.PI, 2.2, 1.8, front);
  front.traverse(n => { if (n.isMesh && !TH.frontMats.includes(n.material)) { n.material = n.material.clone(); n.material.transparent = true; TH.frontMats.push(n.material); } });

  // ---- center rug
  const rug = new THREE.Mesh(new THREE.CircleGeometry(3.3, 48), new THREE.MeshStandardMaterial({ map: texRug(), roughness: 1 }));
  rug.rotation.x = -Math.PI / 2; rug.position.set(cx + 0.4, 0.024, TH.cz + 0.6); rug.receiveShadow = true; root.add(rug);

  // ---- shelves with colorful books, toys and potted plants (against the right/back walls)
  const bookCols = ['#e4574f', '#f2b23c', '#4f9fd8', '#6fbf5f', '#a77ad8', '#f08ab0', '#f5e2a8'];
  const shelfWood = new THREE.MeshStandardMaterial({ color: '#a86a3a', roughness: 0.7 });
  function shelf(x, z, ry, w = 3.2) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; root.add(g);
    const d = 0.55, hgt = 2.6;
    box(-w / 2, hgt / 2, 0, 0.08, hgt, d, shelfWood, g); box(w / 2, hgt / 2, 0, 0.08, hgt, d, shelfWood, g);
    box(0, hgt, 0, w, 0.08, d, shelfWood, g);
    for (const y of [0.1, 0.9, 1.7]) box(0, y, 0, w, 0.07, d, shelfWood, g);
    let bi = 0;
    for (const y of [0.14, 0.94]) {
      let bx = -w / 2 + 0.18;
      while (bx < w / 2 - 0.5) {
        const bw = 0.1 + rnd() * 0.08, bh = 0.42 + rnd() * 0.2;
        const b = box(bx + bw / 2, y + bh / 2, 0.02, bw, bh, 0.36, new THREE.MeshStandardMaterial({ color: bookCols[bi++ % bookCols.length], roughness: 0.8 }), g);
        if (rnd() < 0.18) b.rotation.z = 0.18;
        bx += bw + 0.015;
        if (rnd() < 0.12) bx += 0.12;
      }
      // a toy at the end of the row
      const toy = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), new THREE.MeshStandardMaterial({ color: bookCols[(bi + 3) % bookCols.length], roughness: 0.5 }));
      toy.position.set(w / 2 - 0.28, y + 0.16, 0.02); g.add(toy);
    }
    for (const px of [-w / 2 + 0.6, 0.2, w / 2 - 0.6]) plant(g, px, 1.74, 0);
    return g;
  }
  function plant(parent, x, y, z) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.24, 12), new THREE.MeshStandardMaterial({ color: '#d98a5b', roughness: 0.8 })); pot.position.set(x, y + 0.12, z); parent.add(pot);
    for (const [dx, dy, dz, r] of [[0, 0.42, 0, 0.2], [-0.12, 0.34, 0.05, 0.14], [0.12, 0.36, -0.04, 0.15]]) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), M.leaf2); l.position.set(x + dx, y + dy, z + dz); parent.add(l);
    }
  }
  shelf(ix1 - 0.32, TH.cz - 2.6, -Math.PI / 2, 3.4);
  shelf(ix1 - 0.32, TH.cz + 2.4, -Math.PI / 2, 3.4);
  solid(ix1 - 0.66, ix1, TH.cz - 4.35, TH.cz - 0.85, 2.6);
  solid(ix1 - 0.66, ix1, TH.cz + 0.65, TH.cz + 4.15, 2.6);
  shelf(cx + 4.7, iz0 + 0.32, 0, 3.2);
  solid(cx + 3.05, cx + 6.35, iz0, iz0 + 0.66, 2.6);

  // ---- hangout table with benches along the left front wall area (kept out of the walkway)
  {
    const tx = ix0 + 2.0, tz = iz1 - 2.6;
    const top = new THREE.MeshStandardMaterial({ color: '#c68a52', roughness: 0.6 });
    box(tx, 0.72, tz, 1.3, 0.1, 2.8, top, root, true);
    for (const [dx, dz] of [[-0.5, -1.2], [0.5, -1.2], [-0.5, 1.2], [0.5, 1.2]]) box(tx + dx, 0.35, tz + dz, 0.12, 0.7, 0.12, M.beam);
    for (const s of [-1, 1]) {
      box(tx + s * 1.15, 0.42, tz, 0.42, 0.08, 2.6, top);
      for (const dz of [-1.0, 1.0]) box(tx + s * 1.15, 0.2, tz + dz, 0.34, 0.4, 0.1, M.beam);
    }
    solid(tx - 1.4, tx + 1.4, tz - 1.45, tz + 1.45, 0.8);
    // a bowl of fruit + a little vase on the table
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.18, 0.12, 16), new THREE.MeshStandardMaterial({ color: '#f2e4c8', roughness: 0.5 })); bowl.position.set(tx, 0.83, tz); root.add(bowl);
    for (const [dx, dz, c] of [[-0.08, 0.04, '#e8503f'], [0.08, -0.03, '#f2a33a'], [0, 0.1, '#8bc34a']]) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), new THREE.MeshStandardMaterial({ color: c })); f.position.set(tx + dx, 0.93, tz + dz); root.add(f); }
  }

  // ---- hanging lanterns
  TH.lanterns = [];
  const lanMat = new THREE.MeshStandardMaterial({ color: '#ffe2a0', emissive: '#ffb84a', emissiveIntensity: 0.9, roughness: 0.5 });
  for (const [x, z] of [[cx - 3.6, TH.cz - 3.2], [cx + 3.8, TH.cz - 3.2], [cx + 0.4, TH.cz + 0.2], [cx - 5.6, TH.cz + 3.4], [cx + 4.2, TH.cz + 3.6]]) {
    // hung high (just under the beams) so the follow camera never bumps into a lantern
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.0, 6), M.darkBeam); cord.position.set(x, wallH - 0.5, z); root.add(cord);
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.42, 12), lanMat); l.position.set(x, wallH - 1.2, z); root.add(l);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.06, 12), M.darkBeam); cap.position.set(x, wallH - 0.98, z); root.add(cap);
    TH.lanterns.push(l);
  }
  const warm = new THREE.PointLight('#ffd9a0', 28, 22, 1.6); warm.position.set(cx, wallH - 1.2, TH.cz); root.add(warm); TH.light = warm;

  // ---- gently draped string lights across the ceiling
  TH.stringBulbs = [];
  const bulbGeo = new THREE.SphereGeometry(0.09, 10, 8);
  const runs = [[iz0 + 2.2, 0], [(iz0 + iz1) / 2 + 1.4, 0.4], [iz1 - 2.0, 0.2]];
  for (const [z, ph] of runs) {
    const pts = [];
    for (let i = 0; i <= 40; i++) { const t = i / 40, x = ix0 + 0.3 + t * (ix1 - ix0 - 0.6); pts.push(new THREE.Vector3(x, wallH - 0.8 - Math.sin(t * Math.PI) * 0.6 - Math.sin(t * Math.PI * 3 + ph) * 0.06, z)); }
    const curve = new THREE.CatmullRomCurve3(pts);
    const wire = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(60)), new THREE.LineBasicMaterial({ color: '#4a2c14' })); root.add(wire);
    for (let i = 1; i < 16; i++) {
      const p = curve.getPoint(i / 16);
      const m = new THREE.MeshStandardMaterial({ color: '#fff1c0', emissive: '#ffd27a', emissiveIntensity: 0.9 });
      const b = new THREE.Mesh(bulbGeo, m); b.position.set(p.x, p.y - 0.1, p.z); root.add(b); TH.stringBulbs.push({ m, ph: i * 0.7 + ph });
    }
  }

  buildSafeCorner(api, root, box, solid);
  TH.built = true;
  return TH;
}

function buildSafeCorner(api, root, box, solid) {
  const { x0: ix0, z0: iz0 } = TH.inner;
  const M = TH.M;
  // the nook occupies the back-left corner
  const nx0 = ix0, nx1 = ix0 + 5.6, nz0 = iz0, nz1 = iz0 + 5.0;
  TH.corner = { x0: nx0, x1: nx1, z0: nz0, z1: nz1 };
  const ccx = (nx0 + nx1) / 2, ccz = (nz0 + nz1) / 2;

  // soft round rug for the nook
  const rugTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#efe3ff'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
    g.strokeStyle = '#cdb8f5'; g.lineWidth = 12; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.stroke();
    g.strokeStyle = '#bfe6f5'; g.lineWidth = 8; g.beginPath(); g.arc(128, 128, 86, 0, 7); g.stroke();
    g.fillStyle = '#fff6dc'; g.beginPath(); g.arc(128, 128, 62, 0, 7); g.fill();
  });
  const rug = new THREE.Mesh(new THREE.CircleGeometry(2.5, 40), new THREE.MeshStandardMaterial({ map: rugTex, roughness: 1 }));
  rug.rotation.x = -Math.PI / 2; rug.position.set(ccx + 0.1, 0.03, ccz + 0.2); rug.receiveShadow = true; root.add(rug);

  // "Cozy Safe Zone" sign on the back wall
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.2), new THREE.MeshBasicMaterial({ map: texSign('💜 Cozy Safe Zone', '#f1e6ff', '#5b3d8a') }));
  sign.position.set(ccx, 3.55, iz0 + 0.03); root.add(sign);
  for (const dx of [-1.1, 1.1]) { const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 5), M.darkBeam); rope.position.set(ccx + dx, 4.35, iz0 + 0.04); root.add(rope); }

  // squishy pillows + plush cat beds
  const pillowCols = ['#f7b8d0', '#bcd8f7', '#cfc0f5', '#fbe3a1', '#bde9d2', '#f9cbb0'];
  const pillowGeo = new THREE.SphereGeometry(0.5, 16, 12);
  const pillows = [[-1.9, -1.6, 0.2], [-1.1, -1.9, -0.3], [1.7, -1.8, 0.5], [2.1, -1.1, 0.1], [-2.2, -0.6, 0.8], [2.2, -0.2, -0.4], [1.2, -2.0, 0.2]];
  pillows.forEach(([dx, dz, r], i) => {
    const p = new THREE.Mesh(pillowGeo, new THREE.MeshStandardMaterial({ color: pillowCols[i % pillowCols.length], roughness: 1 }));
    p.position.set(ccx + dx, 0.2, ccz + dz); p.scale.set(1.0, 0.42, 0.85); p.rotation.y = r; p.receiveShadow = true; root.add(p);
  });
  const beds = [[-1.5, 0.9, '#f4a7c3'], [1.5, 1.0, '#a9d3f5']];
  for (const [dx, dz, col] of beds) {
    const m = new THREE.MeshStandardMaterial({ color: col, roughness: 1 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.84, 0.2, 24), m); base.position.set(ccx + dx, 0.1, ccz + dz); base.receiveShadow = true; root.add(base);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.17, 10, 28), m); rim.rotation.x = Math.PI / 2; rim.position.set(ccx + dx, 0.24, ccz + dz); root.add(rim);
    const cush = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.08, 24), new THREE.MeshStandardMaterial({ color: '#fff7ee', roughness: 1 })); cush.position.set(ccx + dx, 0.22, ccz + dz); root.add(cush);
  }
  // pillows are soft: no colliders (cats can walk right over them, nothing to snag on)

  // canopy poles with draped fabric over the nook (open on the room side)
  const fab = new THREE.MeshStandardMaterial({ color: '#e6d8fb', roughness: 1, side: THREE.DoubleSide, transparent: true, opacity: 0.92 });
  for (const [x, z] of [[nx0 + 0.25, nz0 + 0.25], [nx1 - 0.1, nz0 + 0.25]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.3, 8), M.trim); p.position.set(x, 1.65, z); root.add(p); }
  // draped canopy cloth: a valance along the back wall above the sign + side drapes (never covers the sign)
  const valance = new THREE.Mesh(new THREE.PlaneGeometry(nx1 - nx0 - 0.1, 0.55), fab); valance.position.set(ccx, 4.95, nz0 + 0.12); root.add(valance);
  for (const x of [nx0 + 0.3, nx1 - 0.15]) { const drape = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.9), fab); drape.rotation.y = Math.PI / 2; drape.position.set(x, 4.1, nz0 + 0.35); root.add(drape); }

  // gentle color-changing fairy lights along the nook walls
  TH.fairy = [];
  const fairyGeo = new THREE.SphereGeometry(0.1, 8, 6);
  const line = (pts) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(60)), new THREE.LineBasicMaterial({ color: '#4a2c14' })));
    for (let i = 0; i <= 26; i++) {
      const p = curve.getPoint(i / 26);
      const m = new THREE.MeshBasicMaterial({ color: '#ffe6a8' });   // unlit so the soft pastel colors stay visible
      const b = new THREE.Mesh(fairyGeo, m); b.position.copy(p); b.position.y -= 0.08; root.add(b); TH.fairy.push({ m, ph: i / 26 });
    }
  };
  const swag = (a, b, y, sag, n = 3) => { const pts = []; for (let i = 0; i <= 30; i++) { const t = i / 30; const p = a.clone().lerp(b, t); p.y = y - Math.abs(Math.sin(t * Math.PI * n)) * sag; pts.push(p); } return pts; };
  line(swag(new THREE.Vector3(nx0 + 0.1, 0, iz0 + 0.08), new THREE.Vector3(nx1, 0, iz0 + 0.08), 3.0, 0.35, 3));
  line(swag(new THREE.Vector3(ix0 + 0.08, 0, nz0 + 0.1), new THREE.Vector3(ix0 + 0.08, 0, nz1), 3.0, 0.35, 3));
  const nookLight = new THREE.PointLight('#e8d8ff', 10, 9, 1.8); nookLight.position.set(ccx, 2.6, ccz); root.add(nookLight); TH.nookLight = nookLight;

  // floating sensory bubbles
  TH.bubbles = [];
  const bubGeo = new THREE.SphereGeometry(0.26, 18, 14);
  const bubCols = ['#ffd6ec', '#d6ecff', '#e6dcff', '#d8ffe9', '#fff3c9', '#ffe2d2'];
  const spots = [[-1.6, -0.2], [-0.6, 0.6], [0.4, -0.4], [1.3, 0.5], [-1.2, 1.4], [0.9, 1.5], [0.0, 1.0], [1.8, -0.6]];
  const glowTex = texGlow();
  spots.forEach(([dx, dz], i) => {
    const m = new THREE.MeshPhysicalMaterial({ color: bubCols[i % bubCols.length], transparent: true, opacity: 0.6, roughness: 0.1, emissive: bubCols[i % bubCols.length], emissiveIntensity: 0.35, depthWrite: false });
    const b = new THREE.Mesh(bubGeo, m); const x = ccx + dx, z = ccz + dz, y = 0.75 + (i % 3) * 0.3;
    b.position.set(x, y, z); root.add(b);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: bubCols[i % bubCols.length], transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.setScalar(0.8);
    const hi = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 })); hi.position.set(-0.09, 0.11, 0.2); b.add(hi); b.add(glow);
    TH.bubbles.push({ m: b, x, z, y, ph: i * 0.9, state: 'live', t: 0, scale: 1 });
  });
  // sparkle burst pool
  TH.sparkles = [];
  const spGeo = new THREE.SphereGeometry(0.045, 6, 5);
  for (let i = 0; i < 36; i++) { const s = new THREE.Mesh(spGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0 })); s.visible = false; root.add(s); TH.sparkles.push({ m: s, t: 0, v: new THREE.Vector3() }); }

  // music box on a little wooden stand
  {
    const mx = nx1 - 0.75, mz = nz0 + 0.75;
    TH.musicBox = { x: mx, z: mz };
    const wood = new THREE.MeshStandardMaterial({ color: '#9c6234', roughness: 0.55 });
    box(mx, 0.42, mz, 0.9, 0.84, 0.9, wood, root, true);
    const mb = new THREE.Group(); mb.position.set(mx, 0.84, mz); root.add(mb);
    box(0, 0.2, 0, 0.8, 0.4, 0.6, new THREE.MeshStandardMaterial({ color: '#b8763f', roughness: 0.45 }), mb);
    // painted music-note panel on the front of the box
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.28), new THREE.MeshBasicMaterial({ map: canvasTex(256, 144, (g, w, h) => { g.fillStyle = '#fbe9c8'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c9954f'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8); g.font = '84px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🎶', w / 2, h / 2 + 4); }) })); panel.position.set(0, 0.2, 0.305); mb.add(panel);
    box(0, 0.03, 0, 0.86, 0.06, 0.66, new THREE.MeshStandardMaterial({ color: '#7a4a26', roughness: 0.6 }), mb);
    const lid = new THREE.Group(); lid.position.set(0, 0.4, -0.3); mb.add(lid); TH.lid = lid;
    box(0, 0.03, 0.3, 0.82, 0.06, 0.62, new THREE.MeshStandardMaterial({ color: '#c98a4e', roughness: 0.45 }), lid);
    // golden crank + music note on top
    const crank = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 6, 14), new THREE.MeshStandardMaterial({ color: '#e8c25a', metalness: 0.6, roughness: 0.3 })); crank.position.set(0.44, 0.2, 0); crank.rotation.y = Math.PI / 2; mb.add(crank);
    const noteTex = canvasTex(128, 128, (g) => { g.font = '96px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🎵', 64, 70); });
    const note = new THREE.Sprite(new THREE.SpriteMaterial({ map: noteTex, transparent: true, depthWrite: false })); note.position.set(0, 0.95, 0); note.scale.setScalar(0.5); mb.add(note); TH.note = note;
    solid(mx - 0.5, mx + 0.5, mz - 0.5, mz + 0.5, 1.3);
  }
}

// ------------------------------------------------------------------ per-frame update
const PASTELS = ['#ffd98a', '#cdb8f5', '#a9d8f7', '#b4ecd2'].map(c => new THREE.Color(c));
const _col = new THREE.Color();
function pastel(t, out) {
  const n = PASTELS.length, f = ((t % n) + n) % n, i = Math.floor(f), k = f - i;
  const s = k * k * (3 - 2 * k);
  return out.copy(PASTELS[i]).lerp(PASTELS[(i + 1) % n], s);
}
// lullaby: gentle pentatonic music-box phrase (Hz), one note every 0.55 s
const LULLABY = [659, 784, 880, 784, 659, 587, 523, 587, 659, 587, 523, 494, 440, 523, 587, 523];

export function inTreehouse(x, z) {
  if (!TH.built) return false;
  const I = TH.inner; return x > I.x0 - 0.1 && x < I.x1 + 0.1 && z > I.z0 - 0.1 && z < I.z1 + 0.1;
}
export function inSafeCorner(x, z) { const c = TH.corner; return !!c && x > c.x0 && x < c.x1 + 0.4 && z > c.z0 && z < c.z1 + 0.4; }
// catchers must stay outside the treehouse (small margin around the outer walls)
export function inTreehouseKeepOut(x, z, m = 1.2) { return TH.built && x > TH.x0 - m && x < TH.x1 + m && z > TH.z0 - m && z < TH.z1 + m; }

function burst(x, y, z) {
  let n = 0;
  for (const s of TH.sparkles) {
    if (s.t > 0) continue;
    s.t = 0.7; s.m.visible = true; s.m.position.set(x, y, z);
    const a = Math.random() * Math.PI * 2, b = (Math.random() - 0.3) * 2;
    s.v.set(Math.cos(a) * (0.8 + Math.random()), 0.6 + Math.random() * 1.2 + b * 0.2, Math.sin(a) * (0.8 + Math.random()));
    s.m.material.color.set(['#ffffff', '#ffe6a8', '#f7c6e6', '#c6e6ff'][n % 4]);
    if (++n >= 9) break;
  }
}

function startMusic(api) {
  if (TH.musicOn) return;
  TH.musicOn = true; TH.note_i = 0; TH.noteT = 0;
}
function stopMusic() { TH.musicOn = false; }

export function updateGiantTreehouse(dt, api) {
  if (!TH.built) return;
  const cat = api.getCat(); if (!cat || !cat.pos) return;
  const t = performance.now() / 1000;
  const inside = inTreehouse(cat.pos.x, cat.pos.z);
  if (inside !== TH.inside) {
    TH.inside = inside;
    if (!inside) stopMusic();
  }
  // roof / ceiling hidden while inside; front wall fades when the camera is on the entrance side
  TH.roofG.visible = !inside; TH.ceiling.visible = !inside;
  const cam = api.camera;
  const wantFront = inside && cam && cam.position.z > TH.z1 - 0.6 ? 0.14 : 1;
  for (const m of TH.frontMats) {
    m.opacity += (wantFront - m.opacity) * Math.min(1, dt * 6);
    m.depthWrite = m.opacity > 0.9;
  }
  if (!TH.root.visible) return;

  // string lights: very slow warm shimmer
  for (const b of TH.stringBulbs) b.m.emissiveIntensity = 0.8 + Math.sin(t * 0.6 + b.ph) * 0.15;
  // fairy lights: slow pastel drift (~24 s per full cycle)
  TH.fairy.forEach((f, i) => { pastel(t / 6 + f.ph * 1.2, _col); f.m.color.copy(_col); });
  if (TH.nookLight) { pastel(t / 6, _col); TH.nookLight.color.copy(_col); }

  // sensory bubbles
  const cp = cat.pos;
  for (const b of TH.bubbles) {
    if (b.state === 'live') {
      b.m.visible = true;
      b.m.position.set(b.x + Math.sin(t * 0.5 + b.ph) * 0.18, b.y + Math.sin(t * 0.9 + b.ph) * 0.16, b.z + Math.cos(t * 0.4 + b.ph) * 0.18);
      b.m.rotation.y += dt * 0.3;
      const d = Math.hypot(cp.x - b.m.position.x, cp.z - b.m.position.z);
      const dy = Math.abs((cp.y + 0.35) - b.m.position.y);
      if (d < 0.62 && dy < 0.75) {
        b.state = 'pop'; b.t = 0; TH.bubblesPopped++;
        burst(b.m.position.x, b.m.position.y, b.m.position.z);
        const f = 1046 + (TH.bubblesPopped % 5) * 110;
        bell(api, f, 0, 0.7, 0.07); bell(api, f * 1.5, 0.07, 0.6, 0.04);
        api.sparkle && api.sparkle(b.m.position.x, b.m.position.y + 0.3, b.m.position.z, '✨');
      }
    } else if (b.state === 'pop') {
      b.t += dt; const k = Math.min(1, b.t / 0.18);
      b.m.scale.setScalar(1 + k * 0.6); b.m.material.opacity = 0.6 * (1 - k);
      if (k >= 1) { b.state = 'wait'; b.t = 0; b.m.visible = false; b.m.scale.setScalar(1); }
    } else if (b.state === 'wait') {
      b.t += dt;
      if (b.t > 2.4) { b.state = 'grow'; b.t = 0; b.m.visible = true; b.m.material.opacity = 0.6; }
    }
    if (b.state === 'grow') {
      b.t += dt; const k = Math.min(1, b.t / 0.6); const s = k * k * (3 - 2 * k);
      b.m.scale.setScalar(Math.max(0.01, s));
      if (k >= 1) { b.state = 'live'; b.m.scale.setScalar(1); }
    }
  }
  for (const s of TH.sparkles) if (s.t > 0) {
    s.t -= dt; s.v.y -= 1.6 * dt; s.m.position.addScaledVector(s.v, dt);
    s.m.material.opacity = Math.max(0, s.t / 0.7);
    if (s.t <= 0) { s.m.visible = false; s.m.material.opacity = 0; }
  }

  // music box: starts gently when the cat comes close to it, stops when the cat walks away or leaves
  const mb = TH.musicBox;
  if (mb && inside) {
    const d = Math.hypot(cp.x - mb.x, cp.z - mb.z);
    if (!TH.musicOn && d < 1.9 && !TH.musicMuted) startMusic(api);
    if (TH.musicOn && d > 4.2) { stopMusic(); }
    if (d > 4.6) TH.musicMuted = false;
  }
  if (TH.lid) { const want = TH.musicOn ? -1.1 : 0; TH.lid.rotation.x += (want - TH.lid.rotation.x) * Math.min(1, dt * 3); }
  if (TH.note) { TH.note.material.opacity = TH.musicOn ? 0.65 + Math.sin(t * 1.5) * 0.3 : 0.35; TH.note.position.y = 0.95 + (TH.musicOn ? Math.sin(t * 1.2) * 0.08 : 0); }
  if (TH.musicOn) {
    TH.noteT -= dt;
    if (TH.noteT <= 0) {
      TH.noteT += 0.55;
      const f = LULLABY[TH.note_i++ % LULLABY.length];
      bell(api, f, 0, 1.6, 0.055);
      if (TH.note_i % 4 === 1) bell(api, f / 2, 0, 2.2, 0.025, 'triangle');
    }
  }
}
