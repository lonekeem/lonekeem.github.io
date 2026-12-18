// Sisters' house family wing: Maya's Room, Jayden's Room and Mom's Office, built onto the front of the
// living room inside the fenced yard. Every room is physically connected through wide doorways whose
// hinged doors swing open by themselves when a cat comes close, and close again when nobody is near.
import * as THREE from 'three';

export const FR = {
  ML: -8.9, MR: -2.3, RL: 2.3, RR: 8.9, FZ: 14.6, JZ: 9.9, WH: 2.58, T: 0.18,
  doors: [], walls: [], built: false,
};

// ---------------------------------------------------------------- canvas textures
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function drawController(g, x, y, s, color, lw = 3) {
  g.save(); g.translate(x, y); g.scale(s, s); g.strokeStyle = color; g.fillStyle = color; g.lineWidth = lw; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(-34, -14); g.quadraticCurveTo(-44, -16, -48, 4); g.quadraticCurveTo(-54, 26, -40, 28); g.quadraticCurveTo(-30, 28, -22, 12);
  g.lineTo(22, 12); g.quadraticCurveTo(30, 28, 40, 28); g.quadraticCurveTo(54, 26, 48, 4); g.quadraticCurveTo(44, -16, 34, -14); g.closePath(); g.stroke();
  g.lineWidth = lw + 1; g.beginPath(); g.moveTo(-32, -2); g.lineTo(-18, -2); g.moveTo(-25, -9); g.lineTo(-25, 5); g.stroke();
  for (const [dx, dy] of [[26, -6], [34, 2], [26, 10], [18, 2]]) { g.beginPath(); g.arc(dx, dy, 3.2, 0, 7); g.fill(); }
  g.restore();
}
function texControllerBlanket() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#141416'; g.fillRect(0, 0, w, h);
    let seed = 9; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 26; i++) {
      const x = 30 + rnd() * (w - 60), y = 30 + rnd() * (h - 60), s = 0.45 + rnd() * 0.35;
      g.save(); g.translate(x, y); g.rotate((rnd() - 0.5) * 1.2); g.translate(-x, -y);
      const k = rnd();
      if (k < 0.6) drawController(g, x, y, s, '#e8e8ea', 3);
      else if (k < 0.8) { // handheld console
        g.strokeStyle = '#e8e8ea'; g.lineWidth = 3; rr(g, x - 34 * s, y - 20 * s, 68 * s, 40 * s, 6); g.stroke(); g.strokeRect(x - 12 * s, y - 15 * s, 24 * s, 30 * s);
      } else { // little cartridge / sparkle
        g.strokeStyle = '#e8e8ea'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y - 12); g.lineTo(x + 4, y - 3); g.lineTo(x + 13, y); g.lineTo(x + 4, y + 3); g.lineTo(x, y + 12); g.lineTo(x - 4, y + 3); g.lineTo(x - 13, y); g.lineTo(x - 4, y - 3); g.closePath(); g.stroke();
      }
      g.restore();
    }
  });
}
function texBelieveRug() {
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#5f9a3a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
    g.strokeStyle = '#4b8029'; g.lineWidth = 10; g.strokeRect(8, 8, w - 16, h - 16);
    g.font = 'bold 118px "Comic Sans MS", "Arial Rounded MT Bold", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const word = 'Believe', cols = ['#d8232a', '#e3322a', '#d8232a', '#e84a2a', '#d8232a', '#e3322a', '#d8232a'];
    const widths = [...word].map(ch => g.measureText(ch).width + 4), tot = widths.reduce((a, b) => a + b, 0);
    let x = w / 2 - tot / 2;
    [...word].forEach((ch, i) => { g.save(); g.translate(x + widths[i] / 2, h / 2 + 6 + (i % 2) * 6); g.rotate((i % 2 ? 1 : -1) * 0.08); g.fillStyle = cols[i]; g.fillText(ch, 0, 0); g.restore(); x += widths[i]; });
  });
}
function texGamingTapestry() {
  return canvasTex(512, 640, (g, w, h) => {
    g.fillStyle = '#f1f1ee'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#1b1b1d'; g.fillStyle = '#1b1b1d'; g.lineWidth = 5; g.lineCap = 'round';
    drawController(g, 110, 80, 1.1, '#1b1b1d', 5);
    // handheld
    rr(g, 330, 40, 130, 70, 14); g.stroke(); g.strokeRect(372, 52, 48, 46);
    // headphones
    g.lineWidth = 7; g.beginPath(); g.arc(400, 190, 44, Math.PI, 0); g.stroke(); rr(g, 346, 186, 22, 40, 8); g.stroke(); rr(g, 432, 186, 22, 40, 8); g.stroke();
    // monitor with explosion
    g.lineWidth = 5; g.strokeRect(180, 170, 130, 90); g.fillRect(225, 260, 40, 12);
    g.beginPath(); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, r = i % 2 ? 16 : 34; g.lineTo(245 + Math.cos(a) * r, 215 + Math.sin(a) * r); } g.closePath(); g.stroke();
    // swirl
    g.lineWidth = 5; g.beginPath(); for (let a = 0; a < 14; a += 0.3) { const r = 3 + a * 3.2; g.lineTo(110 + Math.cos(a) * r, 420 + Math.sin(a) * r); } g.stroke();
    // stars, bolts, arrows
    const star = (x, y, r) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.stroke(); };
    star(60, 250, 30); star(440, 330, 26); star(250, 420, 22);
    g.beginPath(); g.moveTo(300, 330); g.lineTo(280, 370); g.lineTo(300, 368); g.lineTo(285, 405); g.lineTo(318, 360); g.lineTo(300, 362); g.closePath(); g.stroke();
    g.lineWidth = 5; g.beginPath(); g.moveTo(40, 560); g.lineTo(120, 540); g.lineTo(110, 528); g.moveTo(120, 540); g.lineTo(104, 552); g.stroke();
    // basketball, keyboard
    g.beginPath(); g.arc(440, 470, 30, 0, 7); g.stroke(); g.beginPath(); g.moveTo(410, 470); g.lineTo(470, 470); g.moveTo(440, 440); g.lineTo(440, 500); g.stroke();
    g.strokeRect(200, 540, 120, 40); for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(200 + i * 20, 540); g.lineTo(200 + i * 20, 580); g.stroke(); }
    // splat words
    const splat = (x, y, txt, rot) => { g.save(); g.translate(x, y); g.rotate(rot); g.fillStyle = '#ffffff'; g.strokeStyle = '#1b1b1d'; g.lineWidth = 4; g.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = i % 2 ? 48 : 72; g.lineTo(Math.cos(a) * r * 1.25, Math.sin(a) * r * 0.8); } g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#1b1b1d'; g.font = 'bold 52px Impact, "Arial Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 0, 4); g.restore(); };
    splat(360, 120, 'GO!', -0.15); splat(150, 560, 'PLAY', 0.05);
    g.strokeStyle = '#1b1b1d'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
  });
}
function texSorrySign() {
  return canvasTex(640, 440, (g, w, h) => {
    g.fillStyle = '#f7f7f5'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c8c8c4'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
    g.fillStyle = '#8a8a88'; for (const [x, y] of [[22, 22], [w - 22, 22], [22, h - 22], [w - 22, h - 22]]) { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }
    g.fillStyle = '#3a3a3c'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 58px "Arial Narrow", Arial, sans-serif';
    g.fillText('SORRY BRO,', w / 2, 80); g.fillText('BUT THE CLASSROOM', w / 2, 150); g.fillText('MAID HAS THE', w / 2, 220); g.fillText('DAY OFF. NO', w / 2, 290);
    g.font = 'bold 30px "Arial Narrow", Arial, sans-serif';
    g.fillText('CAP CLEAN UP AFTER YOURSELF, FAM.', w / 2, 380);
  });
}
function texOfficeSign(big) {
  return canvasTex(768, 256, (g, w, h) => {
    g.fillStyle = '#fbfbf8'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d9d2c4'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = '#4a4a4c'; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (big) { g.font = 'italic 92px "Brush Script MT", "Segoe Script", cursive'; g.fillText("Mom's Office", w / 2, 92); }
    g.font = '600 40px Arial, sans-serif';
    const y = big ? 190 : h / 2;
    g.fillText(big ? "DON'T COME IN UNLESS YOU WANT CHORES" : "DON'T COME IN UNLESS YOU WANT CHORES", w / 2, y);
  });
}
function texRingRug() {
  return canvasTex(512, 512, (g, w) => {
    const c = w / 2;
    const ring = (r, col) => { g.fillStyle = col; g.beginPath(); g.arc(c, c, r, 0, 7); g.fill(); };
    ring(254, '#9a4f8f'); ring(236, '#2f4fa8'); ring(196, '#c9a36a'); ring(150, '#d8b57c');
    g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 4; g.beginPath(); g.arc(c, c, 216, 0, 7); g.stroke();
  });
}
function texCatPhoto(kind) {
  return canvasTex(256, 256, (g, w) => {
    g.fillStyle = '#8a5a34'; g.fillRect(0, 0, w, w); g.fillStyle = kind === 2 ? '#bfe3f7' : '#f6e7c8'; g.fillRect(18, 18, w - 36, w - 36);
    if (kind === 2) { g.fillStyle = '#7cc36a'; g.beginPath(); g.arc(128, 250, 90, Math.PI, 0); g.fill(); }
    const fur = ['#e08a3c', '#8d8f96', '#5a3a28'][kind % 3];
    g.fillStyle = fur; g.beginPath(); g.arc(128, 140, 62, 0, 7); g.fill();
    g.beginPath(); g.moveTo(78, 110); g.lineTo(84, 56); g.lineTo(116, 92); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(178, 110); g.lineTo(172, 56); g.lineTo(140, 92); g.closePath(); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(128, 168, 30, 20, 0, 0, 7); g.fill();
    g.fillStyle = '#b8d84a'; for (const x of [104, 152]) { g.beginPath(); g.ellipse(x, 132, 11, 15, 0, 0, 7); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.ellipse(x, 132, 4, 12, 0, 0, 7); g.fill(); g.fillStyle = '#b8d84a'; }
    g.fillStyle = '#e78a9a'; g.beginPath(); g.moveTo(120, 158); g.lineTo(136, 158); g.lineTo(128, 166); g.closePath(); g.fill();
  });
}
function texPoster(kind) {
  return canvasTex(256, 340, (g, w, h) => {
    if (kind === 'hero') {
      g.fillStyle = '#1d2a5a'; g.fillRect(0, 0, w, h);
      const cols = ['#d8342c', '#3a8f3a', '#e0b030', '#3a5fd0', '#7a3aa0'];
      for (let i = 0; i < 9; i++) { g.fillStyle = cols[i % cols.length]; const x = 30 + (i % 3) * 90, y = 60 + Math.floor(i / 3) * 100; g.beginPath(); g.arc(x + 20, y, 26, 0, 7); g.fill(); g.fillRect(x, y + 20, 40, 50); }
      g.fillStyle = '#f2d24a'; g.font = 'bold 40px Impact, sans-serif'; g.textAlign = 'center'; g.fillText('HEROES', w / 2, 36);
    } else if (kind === 'rocket') {
      g.fillStyle = '#243a6a'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4f4f4';
      g.beginPath(); g.moveTo(128, 50); g.quadraticCurveTo(170, 120, 160, 230); g.lineTo(96, 230); g.quadraticCurveTo(86, 120, 128, 50); g.fill();
      g.fillStyle = '#d8342c'; g.beginPath(); g.moveTo(96, 200); g.lineTo(70, 250); g.lineTo(100, 232); g.fill(); g.beginPath(); g.moveTo(160, 200); g.lineTo(186, 250); g.lineTo(156, 232); g.fill();
      g.fillStyle = '#6ab8e8'; g.beginPath(); g.arc(128, 130, 18, 0, 7); g.fill(); g.fillStyle = '#ff9a2a'; g.beginPath(); g.moveTo(108, 232); g.lineTo(128, 300); g.lineTo(148, 232); g.fill();
    } else if (kind === 'robot') {
      g.fillStyle = '#1a1a1e'; g.fillRect(0, 0, w, h); g.fillStyle = '#c9ccd2'; rr(g, 70, 60, 116, 90, 16); g.fill(); g.fillRect(60, 170, 136, 120);
      g.fillStyle = '#3ad0ff'; g.fillRect(92, 92, 26, 18); g.fillRect(138, 92, 26, 18); g.fillRect(96, 200, 64, 40);
      g.fillStyle = '#8a8d95'; g.fillRect(30, 180, 26, 90); g.fillRect(200, 180, 26, 90);
    } else if (kind === 'cat') {
      g.fillStyle = '#f0c0d0'; g.fillRect(0, 0, w, h); g.drawImage; 
      g.fillStyle = '#6a6a70'; g.beginPath(); g.arc(128, 190, 80, 0, 7); g.fill(); g.beginPath(); g.moveTo(60, 150); g.lineTo(70, 80); g.lineTo(110, 125); g.fill(); g.beginPath(); g.moveTo(196, 150); g.lineTo(186, 80); g.lineTo(146, 125); g.fill();
      g.fillStyle = '#d8f06a'; for (const x of [98, 158]) { g.beginPath(); g.ellipse(x, 180, 14, 18, 0, 0, 7); g.fill(); }
    } else if (kind === 'unicorn') {
      g.fillStyle = '#ffd6ea'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(120, 190, 70, 0, 7); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(180, 220, 50, 34, 0, 0, 7); g.fill();
      g.fillStyle = '#f3c64a'; g.beginPath(); g.moveTo(110, 130); g.lineTo(128, 50); g.lineTo(136, 130); g.fill();
      g.fillStyle = '#e07ac0'; g.beginPath(); g.moveTo(70, 130); g.quadraticCurveTo(40, 220, 80, 260); g.quadraticCurveTo(90, 190, 100, 140); g.fill();
      g.fillStyle = '#222'; g.beginPath(); g.arc(150, 185, 6, 0, 7); g.fill();
    }
    g.strokeStyle = '#3a3a3a'; g.lineWidth = 12; g.strokeRect(6, 6, w - 12, h - 12);
  });
}
function texStarFrame() {
  return canvasTex(256, 256, (g, w) => {
    g.fillStyle = '#b08a5a'; g.fillRect(0, 0, w, w); g.fillStyle = '#f4ead8'; g.fillRect(20, 20, w - 40, w - 40);
    g.fillStyle = '#7b5bd6'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 34 : 80; g.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } g.closePath(); g.fill();
  });
}
function texHangingSign() {
  return canvasTex(256, 200, (g, w, h) => {
    g.fillStyle = '#d8dde2'; g.fillRect(0, 0, w, h); g.strokeStyle = '#9aa3ab'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
    g.fillStyle = '#4a5560'; g.textAlign = 'center'; g.font = 'bold 26px Arial'; g.fillText('CHILD OF THE', w / 2, 50);
    g.font = 'bold 30px "Arial Unicode MS", Arial'; g.fillText('✦  ❖  ✿  ✦', w / 2, 105);
    g.font = 'bold 24px Arial'; g.fillText('CHARITY & STYLE', w / 2, 160);
  });
}
function texScreen(kind) {
  return canvasTex(256, 160, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, h);
    if (kind === 'game') { grd.addColorStop(0, '#1a3a8a'); grd.addColorStop(1, '#7a2aa0'); } else { grd.addColorStop(0, '#1d4f7a'); grd.addColorStop(1, '#2a8a9a'); }
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    if (kind === 'game') { g.fillStyle = '#ffd24a'; g.fillRect(40, 90, 30, 30); g.fillStyle = '#ff5a5a'; g.fillRect(170, 60, 36, 36); g.fillStyle = '#7af07a'; g.fillRect(100, 120, 60, 14); }
    else { g.fillStyle = 'rgba(255,255,255,0.75)'; for (let i = 0; i < 7; i++) g.fillRect(20, 18 + i * 19, 80 + (i * 37) % 140, 8); }
  });
}

// ---------------------------------------------------------------- builder
export function buildFamilyRooms(api) {
  const { scene, colliders, walls, interact, TEX } = api;
  const root = new THREE.Group(); root.name = 'familyRooms'; scene.add(root);
  FR.root = root;
  const { ML, MR, RL, RR, FZ, JZ, WH, T } = FR;
  const ZF = 5, MDX = -4.45, JDX = 4.45;

  const plaster = (c) => new THREE.MeshStandardMaterial({ color: c, map: TEX && TEX.plaster || null, roughness: 0.92 });
  const M = {
    cream: plaster('#f3ead9'), beige: plaster('#e6d3b6'),
    trim: new THREE.MeshStandardMaterial({ color: '#fbf7ee', roughness: 0.6 }),
    wood: new THREE.MeshStandardMaterial({ color: '#8a5a34', roughness: 0.6 }),
    darkWood: new THREE.MeshStandardMaterial({ color: '#5e3b22', roughness: 0.6 }),
    officeDoor: new THREE.MeshStandardMaterial({ color: '#9a6536', roughness: 0.55 }),
    grayFloor: new THREE.MeshStandardMaterial({ color: '#a9a59d', roughness: 0.95 }),
    carpet: new THREE.MeshStandardMaterial({ color: '#b9ab97', roughness: 1 }),
    officeFloor: new THREE.MeshStandardMaterial({ color: '#c8a77e', map: TEX && TEX.wood || null, roughness: 0.7 }),
    purple: new THREE.MeshStandardMaterial({ color: '#5b2a86', roughness: 0.6 }),
    pink: new THREE.MeshStandardMaterial({ color: '#f3b6c8', roughness: 0.9 }),
    white: new THREE.MeshStandardMaterial({ color: '#f6f2ea', roughness: 0.85 }),
    black: new THREE.MeshStandardMaterial({ color: '#1c1c1f', roughness: 0.7 }),
    navy: new THREE.MeshStandardMaterial({ color: '#1d2756', roughness: 0.95 }),
    metal: new THREE.MeshStandardMaterial({ color: '#2a2a2e', roughness: 0.4, metalness: 0.4 }),
    brass: new THREE.MeshStandardMaterial({ color: '#e0b85a', roughness: 0.35, metalness: 0.6 }),
  };
  FR.M = M;
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  function box(x, y, z, w, h, d, m, parent = root, shadow = false) {
    const o = new THREE.Mesh(boxGeo, m); o.position.set(x, y, z); o.scale.set(w, h, d); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o;
  }
  function solid(x0, x1, z0, z1, h = 3, wall = true) { const c = { x0, x1, z0, z1, h, wall, kind: 'familyWall' }; colliders.push(c); return c; }
  function plane(tex, w, h, x, y, z, ry = 0, opts = {}) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: opts.rough ?? 0.85, side: THREE.DoubleSide, emissive: opts.emissive || '#000000', emissiveMap: opts.emissive ? tex : null, emissiveIntensity: opts.ei ?? 1 }));
    m.position.set(x, y, z); m.rotation.y = ry; root.add(m); return m;
  }
  function floorPlane(x0, x1, z0, z1, m, y = 0.006) { const o = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), m); o.rotation.x = -Math.PI / 2; o.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); o.receiveShadow = true; root.add(o); return o; }
  const wallMesh = (x0, x1, z0, z1, m = M.cream, h = WH, y0 = 0) => { const o = box((x0 + x1) / 2, y0 + h / 2, (z0 + z1) / 2, Math.max(0.01, x1 - x0), h, Math.max(0.01, z1 - z0), m); FR.walls.push(o); return o; };

  // ------------------------------------------------ clear yard things that would end up inside the new rooms
  const inWing = (x, z, pad = 0.4) => z > ZF - 0.3 && z < FZ + pad && ((x > ML - pad && x < MR + pad) || (x > RL - pad && x < RR + pad));
  const bb = new THREE.Box3(), cc = new THREE.Vector3();
  const topKids = [...scene.children];
  for (const o of topKids) {
    if (o === root) continue;
    bb.setFromObject(o); if (!isFinite(bb.min.x)) continue;
    bb.getCenter(cc);
    const sx = bb.max.x - bb.min.x, sz = bb.max.z - bb.min.z;
    if (sx > 18 || sz > 18) continue;                     // ground, sky, big area chunks
    if (o.name === 'blades') continue;
    if (inWing(cc.x, cc.z, 0.2) && bb.min.y < 2.5) o.visible = false;
  }
  for (const gp of interact.grass || []) if (inWing(gp.x, gp.z, 0.8)) { gp.g.visible = false; gp.hiddenByRoom = true; }
  // move hidden grass patches? keep them hidden; they stay edible only if visible -> relocate to the middle yard
  const spots = [[-1.3, 7.6], [1.3, 8.4]];
  let si = 0;
  for (const gp of interact.grass || []) if (gp.hiddenByRoom && si < spots.length) { gp.g.visible = true; gp.hiddenByRoom = false; gp.x = spots[si][0]; gp.z = spots[si][1]; gp.g.position.set(gp.x, 0, gp.z); si++; }
  // grass blades
  const blades = scene.getObjectByName('blades');
  if (blades && blades.isInstancedMesh) {
    const m4 = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    for (let i = 0; i < blades.count; i++) { blades.getMatrixAt(i, m4); m4.decompose(p, q, s); if (inWing(p.x, p.z, 0.05)) { s.set(0, 0, 0); m4.compose(p, q, s); blades.setMatrixAt(i, m4); } }
    blades.instanceMatrix.needsUpdate = true;
  }
  // yard colliders (plants, cushions) inside the wing footprint: neutralise
  for (const c of colliders) {
    if (c.wall || c.door) continue;
    const cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2;
    if (c.kind === 'fence') continue;
    if (inWing(cx, cz, 0.1)) { c.x0 = 1e4; c.x1 = 1e4 - 1; }
    // the front-window sill sits right in the new Jayden doorway: clear it
    if (c.z1 > 4.5 && c.z0 < 5.3 && ((c.x1 > MDX - 1.5 && c.x0 < MDX + 1.5) || (c.x1 > JDX - 1.5 && c.x0 < JDX + 1.5))) { c.x0 = 1e4; c.x1 = 1e4 - 1; }
  }

  // ------------------------------------------------ floors
  floorPlane(ML, MR, ZF, FZ, M.grayFloor);
  floorPlane(RL, RR, ZF, JZ, M.carpet);
  floorPlane(RL, RR, JZ, FZ, M.officeFloor);

  // ------------------------------------------------ outer walls of the wing
  const t = T / 2;
  // left outer wall (Maya) x = ML
  wallMesh(ML - t, ML + t, ZF, FZ + t, M.beige); solid(ML - t, ML + t, ZF, FZ + t);
  // right outer wall x = RR
  wallMesh(RR - t, RR + t, ZF, FZ + t, M.beige); solid(RR - t, RR + t, ZF, FZ + t);
  // front outer wall z = FZ
  wallMesh(ML - t, MR + t, FZ - t, FZ + t, M.beige); solid(ML - t, MR + t, FZ - t, FZ + t);
  wallMesh(RL - t, RR + t, FZ - t, FZ + t, M.beige); solid(RL - t, RR + t, FZ - t, FZ + t);
  // inner walls facing the yard
  wallMesh(MR - t, MR + t, ZF, FZ + t, M.beige); solid(MR - t, MR + t, ZF, FZ + t);
  wallMesh(RL - t, RL + t, ZF, FZ + t, M.beige); solid(RL - t, RL + t, ZF, FZ + t);
  // side returns: close the gap between the living-room side walls (x=+-7) and the wing outer walls along z = ZF
  wallMesh(ML - t, -7 + t, ZF - t, ZF + t, M.cream); solid(ML - t, -7 + t, ZF - t, ZF + t);
  wallMesh(7 - t, RR + t, ZF - t, ZF + t, M.cream); solid(7 - t, RR + t, ZF - t, ZF + t);

  // ------------------------------------------------ front wall of the living room: two wide doorways (2.6 m)
  const DW = 2.6, DH = 2.25;
  const MD = { x: -4.45 }, JD = { x: 4.45 };
  for (const w of walls.front) {
    bb.setFromObject(w); bb.getCenter(cc);
    if (Math.abs(cc.x - MD.x) < 1.6 || Math.abs(cc.x - JD.x) < 1.6) w.visible = false;
  }
  // old front-wall colliders: ["",-7.05,-0.95,...] and [0.95,7.05]
  const oldFront = colliders.filter(c => c.wall && Math.abs(c.z0 - 4.95) < 0.02 && Math.abs(c.z1 - 5.25) < 0.02 && (c.x1 - c.x0) > 3);
  for (const c of oldFront) { c.x0 = 1e4; c.x1 = 1e4 - 1; }
  const fz0 = ZF - t, fz1 = ZF + t;
  const pieces = [[-7.1, MD.x - DW / 2], [MD.x + DW / 2, -0.95], [0.95, JD.x - DW / 2], [JD.x + DW / 2, 7.1]];
  for (const [a, b] of pieces) { if (b - a > 0.02) { wallMesh(a, b, fz0, fz1, M.cream); solid(a, b, fz0, fz1); } }
  for (const d of [MD, JD]) wallMesh(d.x - DW / 2, d.x + DW / 2, fz0, fz1, M.cream, WH - DH, DH);   // lintel
  // frames
  for (const d of [MD, JD]) {
    for (const s of [-1, 1]) box(d.x + s * (DW / 2 + 0.06), DH / 2, ZF, 0.12, DH + 0.1, T + 0.08, M.trim);
    box(d.x, DH + 0.06, ZF, DW + 0.24, 0.12, T + 0.08, M.trim);
  }

  // ------------------------------------------------ divider between Jayden's room and Mom's Office (door + window)
  const OD = { x: 5.3 };
  const dz0 = JZ - t, dz1 = JZ + t;
  wallMesh(RL, OD.x - DW / 2, dz0, dz1, M.beige); solid(RL, OD.x - DW / 2, dz0, dz1);
  const winA = OD.x + DW / 2, winB = winA + 1.5;
  wallMesh(winA, winB, dz0, dz1, M.beige, 0.85); solid(winA, winB, dz0, dz1);             // below window
  wallMesh(winA, winB, dz0, dz1, M.beige, WH - 2.15, 2.15);                              // above window
  wallMesh(winB, RR, dz0, dz1, M.beige); solid(winB, RR, dz0, dz1);
  wallMesh(OD.x - DW / 2, OD.x + DW / 2, dz0, dz1, M.beige, WH - DH, DH);
  // framed interior window (glass, see-through)
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.3), new THREE.MeshStandardMaterial({ color: '#cfe8f5', transparent: true, opacity: 0.28, roughness: 0.1, side: THREE.DoubleSide }));
  glass.position.set((winA + winB) / 2, 1.5, JZ); root.add(glass);
  for (const s of [-1, 1]) box((winA + winB) / 2 + s * 0.78, 1.5, JZ, 0.08, 1.44, T + 0.06, M.darkWood);
  box((winA + winB) / 2, 2.18, JZ, 1.64, 0.08, T + 0.06, M.darkWood); box((winA + winB) / 2, 0.82, JZ, 1.64, 0.08, T + 0.06, M.darkWood);
  for (const s of [-1, 1]) box(OD.x + s * (DW / 2 + 0.06), DH / 2, JZ, 0.12, DH + 0.1, T + 0.08, M.trim);
  box(OD.x, DH + 0.06, JZ, DW + 0.24, 0.12, T + 0.08, M.trim);
  // office sign above the door, on the Jayden side
  plane(texOfficeSign(true), 1.9, 0.62, OD.x, 2.42, JZ - t - 0.01, Math.PI);

  // ------------------------------------------------ hinged doors
  function makeDoor(id, x, z, mat, signTex) {
    const pivot = new THREE.Group(); pivot.position.set(x - DW / 2 + 0.04, 0, z); root.add(pivot);
    const lw = DW - 0.08, lh = DH - 0.04;
    const leaf = box(lw / 2, lh / 2, 0, lw, lh, 0.07, mat, pivot);
    for (const face of [-1, 1]) {
      for (const [py, ph] of [[0.62, 0.9], [1.62, 0.8]]) { const p = box(lw / 2, py, face * 0.04, lw - 0.36, ph, 0.015, mat === M.officeDoor ? M.darkWood : M.trim, pivot); }
      box(lw - 0.16, 1.02, face * 0.07, 0.07, 0.07, 0.07, M.brass, pivot);
    }
    if (signTex) { const s = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.5), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.8 })); s.position.set(lw / 2, 1.55, -0.05); s.rotation.y = Math.PI; pivot.add(s); }
    const col = { x0: x - DW / 2, x1: x + DW / 2, z0: z - 0.12, z1: z + 0.12, h: 3, wall: true, kind: 'familyDoor', base: null };
    col.base = [col.x0, col.x1]; colliders.push(col);
    const d = { id, x, z, pivot, open: 0, col, leaf };
    FR.doors.push(d); return d;
  }
  makeDoor('maya', MD.x, ZF, M.white);
  makeDoor('jayden', JD.x, ZF, M.white);
  makeDoor('office', OD.x, JZ, M.officeDoor, texOfficeSign(false));

  // ================================================================ LIVING ROOM touches
  {
    // cartoon ring rug (blue / purple / tan) under a black glass coffee table
    const rug = new THREE.Mesh(new THREE.CircleGeometry(1.75, 48), new THREE.MeshStandardMaterial({ map: texRingRug(), roughness: 0.95 }));
    rug.rotation.x = -Math.PI / 2; rug.position.set(-2.75, 0.012, -0.3); rug.receiveShadow = true; root.add(rug);
    // orange & green pillows on the navy couch
    const couchPillows = [['#e8802a', -4.25], ['#6fae3a', -2.95]];
    for (const [c, x] of couchPillows) { const p = box(x, 0.66, ZBl() + 0.42, 0.42, 0.4, 0.14, new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 })); p.rotation.x = -0.18; }
    // framed cat photos + round clock on the back wall (cream)
    plane(texCatPhoto(0), 0.62, 0.62, -5.9, 1.85, -4.9);
    plane(texCatPhoto(2), 0.62, 0.62, -5.15, 1.85, -4.9);
    const clock = new THREE.Group(); clock.position.set(2.9, 1.95, -4.9); root.add(clock);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.3, 32), new THREE.MeshStandardMaterial({ color: '#fffaf0', roughness: 0.6 })); clock.add(face);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.035, 8, 32), M.darkWood); clock.add(rim);
    box(0, 0.07, 0.01, 0.025, 0.17, 0.01, M.black, clock); const hh = box(0.05, 0, 0.01, 0.12, 0.025, 0.01, M.black, clock);
    clock.children.forEach(o => { o.position.z += 0.0; });
    // side table with a lamp by the right side (front-right corner area is a cat bed; put it near the plant)
    box(5.75, 0.3, 4.35, 0.55, 0.6, 0.5, M.wood);
    const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.35, 8), M.brass); lampStem.position.set(5.75, 0.78, 4.35); root.add(lampStem);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.24, 0.28, 16, 1, true), new THREE.MeshStandardMaterial({ color: '#ffe2a6', emissive: '#ffc870', emissiveIntensity: 0.35, side: THREE.DoubleSide })); shade.position.set(5.75, 1.05, 4.35); root.add(shade);
  }

  // ================================================================ MAYA'S ROOM
  {
    const x0 = ML + t, x1 = MR - t;
    // bed along the left wall: purple studded headboard, pink pillow, controller blanket
    const bx0 = x0 + 0.05, bx1 = bx0 + 1.55, bz0 = 7.3, bz1 = 9.7;
    const bcx = (bx0 + bx1) / 2, bcz = (bz0 + bz1) / 2;
    box(bcx, 0.2, bcz, bx1 - bx0, 0.4, bz1 - bz0, M.purple);
    box(bcx + 0.05, 0.47, bcz, bx1 - bx0 - 0.05, 0.16, bz1 - bz0 - 0.06, M.white);
    const blanket = new THREE.MeshStandardMaterial({ map: texControllerBlanket(), roughness: 0.95 });
    box(bcx + 0.22, 0.565, bcz, bx1 - bx0 - 0.42, 0.05, bz1 - bz0 + 0.02, blanket);
    box(bx1 - 0.02, 0.36, bcz, 0.05, 0.36, bz1 - bz0 + 0.02, blanket);   // blanket hangs over the side
    const pillow = box(bx0 + 0.32, 0.62, bcz, 0.42, 0.16, 0.8, M.pink); pillow.rotation.z = 0.05;
    // headboard at the head (-z end), studded
    const hb = box(bcx, 0.78, bz0 - 0.06, bx1 - bx0 + 0.06, 1.1, 0.12, M.purple);
    const stud = new THREE.SphereGeometry(0.025, 6, 5), studMat = new THREE.MeshStandardMaterial({ color: '#d8d8e0', metalness: 0.7, roughness: 0.3 });
    const studs = new THREE.InstancedMesh(stud, studMat, 40); let k = 0; const m4 = new THREE.Matrix4();
    for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) { if (i === 0 || i === 3 || j === 0 || j === 5 || true) { if (k < 40 && (i === 0 || i === 3 || j === 0 || j === 5)) { m4.makeTranslation(bx0 + 0.08 + j * ((bx1 - bx0 - 0.1) / 5), 0.36 + i * 0.28, bz0 - 0.125); studs.setMatrixAt(k++, m4); } } }
    studs.count = k; root.add(studs);
    colliders.push({ x0: bx0 - 0.05, x1: bx1 + 0.05, z0: bz0 - 0.14, z1: bz1 + 0.05, h: 0.5, top: true, kind: 'familyBed' });
    // wall decor on the left wall
    const lw = x0 + 0.012;
    plane(texHangingSign(), 0.62, 0.48, lw, 1.7, 6.9, Math.PI / 2);
    const nine = canvasTex(128, 160, (g, w, h) => { g.fillStyle = '#1a1a1c'; g.font = 'bold 150px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('9', w / 2, h / 2 + 6); });
    const n9 = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.52), new THREE.MeshStandardMaterial({ map: nine, transparent: true, roughness: 0.8 })); n9.position.set(lw, 1.72, 7.75); n9.rotation.y = Math.PI / 2; root.add(n9);
    // dreamcatcher
    const dc = new THREE.Group(); dc.position.set(lw + 0.02, 1.95, 10.3); dc.rotation.y = Math.PI / 2; root.add(dc);
    dc.add(new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.012, 6, 24), M.wood));
    for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.22), new THREE.MeshStandardMaterial({ color: '#e8dcc8', side: THREE.DoubleSide })); f.position.set((i - 1) * 0.09, -0.27, 0); dc.add(f); }
    plane(texStarFrame(), 0.5, 0.5, lw, 1.85, 11.1, Math.PI / 2);
    plane(texPoster('unicorn'), 0.5, 0.62, lw, 1.15, 11.1, Math.PI / 2);
    // window with dark navy curtain on a slightly sagging rod (front outer wall, inside face)
    const wz = FZ - t - 0.012, wcx = -6.0;
    box(wcx, 1.5, wz + 0.005, 1.5, 1.3, 0.01, M.trim);
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 1.14), new THREE.MeshBasicMaterial({ color: '#bfe4ff' })); sky.position.set(wcx, 1.5, wz - 0.004); sky.rotation.y = Math.PI; root.add(sky);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.0, 8), M.white); rod.rotation.z = Math.PI / 2 - 0.07; rod.position.set(wcx, 2.22, wz - 0.08); root.add(rod);
    const curtain = box(wcx + 0.05, 1.36, wz - 0.09, 1.55, 1.62, 0.04, M.navy); curtain.rotation.z = 0.07;
    // green Believe rug
    const br = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.15), new THREE.MeshStandardMaterial({ map: texBelieveRug(), roughness: 0.95 }));
    br.rotation.x = -Math.PI / 2; br.position.set(-5.6, 0.014, 11.9); br.receiveShadow = true; root.add(br);
    // purple standing mirror (tilted), against the right side near the front
    const mir = new THREE.Group(); mir.position.set(-3.25, 0, 12.6); mir.rotation.y = -Math.PI / 2 - 0.25; root.add(mir);
    const frame = box(0, 0.95, 0, 0.95, 1.8, 0.07, M.purple, mir); frame.rotation.x = -0.08;
    const glassM = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.64), new THREE.MeshStandardMaterial({ color: '#cfe3ee', metalness: 0.85, roughness: 0.08 })); glassM.position.set(0, 0.95, 0.04); glassM.rotation.x = -0.08; mir.add(glassM);
    for (const s of [-1, 1]) { const leg = box(s * 0.52, 0.55, -0.12, 0.06, 1.1, 0.06, M.purple, mir); }
    colliders.push({ x0: -3.6, x1: -2.9, z0: 12.05, z1: 13.15, h: 1.8, kind: 'mirror' });
    // open wooden wardrobe with colourful clothes, against the inner wall near the door
    const wx = x1 - 0.35, wz2 = 6.45;
    box(wx, 1.05, wz2, 0.66, 2.1, 1.5, M.wood);
    box(wx - 0.34, 1.05, wz2, 0.02, 1.9, 1.36, M.darkWood);
    const cols = ['#f05a8a', '#f2c23a', '#4aa8e8', '#8a5ad8', '#5ac07a', '#f08a3a', '#e84a4a', '#f4f0e0'];
    for (let i = 0; i < 8; i++) box(wx - 0.3, 1.45 - (i % 2) * 0.05, wz2 - 0.6 + i * 0.17, 0.12, 0.95, 0.12, new THREE.MeshStandardMaterial({ color: cols[i], roughness: 0.9 }));
    box(wx - 0.36, 1.98, wz2, 0.03, 0.03, 1.3, M.metal);
    colliders.push({ x0: wx - 0.36, x1: x1, z0: wz2 - 0.78, z1: wz2 + 0.78, h: 2.1, kind: 'wardrobe' });
    // pink speaker on a small shelf / nightstand by the headboard
    box(x0 + 0.3, 0.25, 6.85, 0.45, 0.5, 0.45, M.darkWood);
    box(x0 + 0.3, 0.66, 6.85, 0.3, 0.32, 0.36, new THREE.MeshStandardMaterial({ color: '#f27ab0', roughness: 0.6 }));
  }

  // ================================================================ JAYDEN'S ROOM
  {
    const x0 = RL + t, x1 = RR - t;
    // LED strip lights along the ceiling line (blue, with a red accent strip), emissive
    const ledB = new THREE.MeshStandardMaterial({ color: '#7fb8ff', emissive: '#3a86ff', emissiveIntensity: 1.6 });
    const ledR = new THREE.MeshStandardMaterial({ color: '#ff8a8a', emissive: '#ff2a2a', emissiveIntensity: 1.2 });
    box((x0 + x1) / 2, WH - 0.06, ZF + t + 0.03, x1 - x0, 0.05, 0.05, ledR);
    box(x0 + 0.03, WH - 0.06, (ZF + JZ) / 2, 0.05, 0.05, JZ - ZF, ledB);
    box(x1 - 0.03, WH - 0.06, (ZF + JZ) / 2, 0.05, 0.05, JZ - ZF, ledB);
    box((x0 + x1) / 2, WH - 0.06, JZ - t - 0.03, x1 - x0, 0.05, 0.05, ledB);
    // bed against the right wall: dark bedding, gray cloud pillow
    const bx1 = x1 - 0.05, bx0 = bx1 - 1.6, bz0 = 5.55, bz1 = 7.95;
    const bcx = (bx0 + bx1) / 2, bcz = (bz0 + bz1) / 2;
    box(bcx, 0.2, bcz, bx1 - bx0, 0.4, bz1 - bz0, M.darkWood);
    box(bcx, 0.47, bcz, bx1 - bx0 - 0.04, 0.16, bz1 - bz0 - 0.04, new THREE.MeshStandardMaterial({ color: '#2a2a2e', roughness: 1 }));
    box(bcx - 0.15, 0.565, bcz, bx1 - bx0 - 0.3, 0.06, bz1 - bz0 + 0.02, new THREE.MeshStandardMaterial({ color: '#1f1f23', roughness: 1 }));
    const cloudMat = new THREE.MeshStandardMaterial({ color: '#a9adb8', roughness: 1 });
    const cg = new THREE.SphereGeometry(0.24, 12, 10);
    for (const [dx, dy, s] of [[0, 0, 1.25], [-0.26, -0.04, 0.9], [0.27, -0.03, 0.95], [0.05, 0.1, 0.9]]) { const s1 = new THREE.Mesh(cg, cloudMat); s1.position.set(bx1 - 0.35 + dx, 0.64 + dy, bz0 + 0.42); s1.scale.set(s, s * 0.6, s); root.add(s1); }
    box(bx1 - 0.36, 0.64, bz1 - 0.45, 0.55, 0.16, 0.45, new THREE.MeshStandardMaterial({ color: '#6f5a8a', roughness: 1 }));
    colliders.push({ x0: bx0 - 0.05, x1: bx1 + 0.05, z0: bz0 - 0.05, z1: bz1 + 0.05, h: 0.5, top: true, kind: 'familyBed' });
    // big gaming tapestry on the inner (left) wall
    plane(texGamingTapestry(), 2.0, 2.0 * 640 / 512 * 0.8, x0 + 0.012, 1.45, 7.3, Math.PI / 2);
    // black pedestal fan in front of the tapestry
    const fan = new THREE.Group(); fan.position.set(x0 + 0.55, 0, 6.0); root.add(fan);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.04, 16), M.black); base.position.y = 0.02; fan.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.75, 8), M.black); pole.position.y = 0.4; fan.add(pole);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 20), M.black); head.rotation.x = Math.PI / 2; head.position.y = 0.95; fan.add(head);
    const grill = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.015, 6, 24), M.metal); grill.position.set(0, 0.95, 0.05); fan.add(grill);
    colliders.push({ x0: x0 + 0.3, x1: x0 + 0.8, z0: 5.75, z1: 6.25, h: 1.2, kind: 'fan' });
    // posters + cat neon on the far (divider) wall, Jayden side
    const dwz = JZ - t - 0.012;
    plane(texPoster('hero'), 0.55, 0.72, 3.0, 1.6, dwz, Math.PI);
    plane(texPoster('rocket'), 0.5, 0.66, 3.7, 1.62, dwz, Math.PI);
    plane(texPoster('robot'), 0.55, 0.72, 7.9, 1.6, dwz, Math.PI);
    const neon = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 8, 28), new THREE.MeshStandardMaterial({ color: '#f0b8ff', emissive: '#d060ff', emissiveIntensity: 1.8 }));
    neon.position.set(4.45, 1.75, dwz); root.add(neon);
    for (const s of [-1, 1]) { const ear = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.14, 3), new THREE.MeshStandardMaterial({ color: '#f0b8ff', emissive: '#d060ff', emissiveIntensity: 1.8 })); ear.position.set(4.45 + s * 0.13, 1.96, dwz); root.add(ear); }
    // "SORRY BRO..." sign on the right wall above the bed
    plane(texSorrySign(), 1.35, 0.93, x1 - 0.012, 1.8, 6.9, -Math.PI / 2);
    plane(texPoster('cat'), 0.4, 0.52, x1 - 0.012, 1.75, 8.4, -Math.PI / 2);
    // small desk with TV / gaming monitor, front-right area by the divider
    const dkx = 7.7, dkz = JZ - 0.45;
    box(dkx, 0.72, dkz, 1.5, 0.05, 0.6, M.wood);
    for (const [dx, dz] of [[-0.7, -0.25], [0.7, -0.25], [-0.7, 0.25], [0.7, 0.25]]) box(dkx + dx, 0.35, dkz + dz, 0.05, 0.7, 0.05, M.darkWood);
    box(dkx, 1.2, dkz + 0.2, 0.95, 0.58, 0.05, M.black);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.5), new THREE.MeshBasicMaterial({ map: texScreen('game') })); scr.position.set(dkx, 1.2, dkz + 0.17); scr.rotation.y = Math.PI; root.add(scr);
    box(dkx, 0.86, dkz + 0.2, 0.3, 0.22, 0.05, M.black);
    box(dkx - 0.1, 0.755, dkz - 0.08, 0.5, 0.02, 0.16, M.black);
    colliders.push({ x0: dkx - 0.78, x1: dkx + 0.78, z0: dkz - 0.33, z1: JZ, h: 0.75, top: true, kind: 'desk' });
    // neat colourful clothes piles tucked along the edges
    const pileCols = ['#d8342c', '#3a5fd0', '#f2c23a', '#5ac07a', '#f4f0e0', '#8a5ad8', '#f08a3a', '#3a3a3e'];
    const pile = (px, pz, n, sd) => { let s = sd; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < n; i++) { const o = box(px + (rnd() - 0.5) * 0.5, 0.04 + i * 0.055, pz + (rnd() - 0.5) * 0.4, 0.42 + rnd() * 0.15, 0.06, 0.32 + rnd() * 0.12, new THREE.MeshStandardMaterial({ color: pileCols[(i + sd) % pileCols.length], roughness: 1 })); o.rotation.y = rnd() * 1.5; } };
    pile(3.0, 9.25, 4, 3); pile(x1 - 0.45, 8.9, 5, 5);
    // soft blue glow in the room
    const pl = new THREE.PointLight('#6aa0ff', 6, 7, 1.6); pl.position.set(5.6, 2.3, 7.4); root.add(pl);
  }

  // ================================================================ MOM'S OFFICE
  {
    const x0 = RL + t, x1 = RR - t;
    // desk against the front outer wall
    const dkz = FZ - t - 0.42, dkx = 5.6;
    box(dkx, 0.74, dkz, 2.6, 0.05, 0.7, M.black);
    for (const dx of [-1.25, 1.25]) box(dkx + dx, 0.36, dkz, 0.05, 0.72, 0.62, M.metal);
    // two black monitors
    for (const dx of [-0.75, 0.05]) {
      box(dkx + dx, 1.2, dkz + 0.22, 0.78, 0.46, 0.04, M.black);
      const s = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.4), new THREE.MeshBasicMaterial({ map: texScreen('doc') })); s.position.set(dkx + dx, 1.2, dkz + 0.195); s.rotation.y = Math.PI; root.add(s);
      box(dkx + dx, 0.88, dkz + 0.22, 0.2, 0.22, 0.04, M.black);
    }
    const cam = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), M.black); cam.position.set(dkx - 0.35, 1.47, dkz + 0.22); root.add(cam);
    box(dkx - 0.4, 0.775, dkz - 0.12, 0.62, 0.02, 0.18, M.black);   // keyboard
    // printer on the right
    box(dkx + 0.92, 0.9, dkz, 0.62, 0.28, 0.5, new THREE.MeshStandardMaterial({ color: '#d8d6d0', roughness: 0.5 }));
    box(dkx + 0.92, 1.05, dkz + 0.02, 0.5, 0.02, 0.36, M.white);
    colliders.push({ x0: dkx - 1.32, x1: dkx + 1.32, z0: dkz - 0.36, z1: FZ, h: 0.78, top: true, kind: 'desk' });
    // two stools
    for (const sx of [4.8, 6.3]) {
      const sz = dkz - 0.85;
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.07, 16), M.black); seat.position.set(sx, 0.62, sz); root.add(seat);
      for (let i = 0; i < 3; i++) { const a = i * 2.1; const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.6, 6), M.metal); leg.position.set(sx + Math.cos(a) * 0.12, 0.3, sz + Math.sin(a) * 0.12); root.add(leg); }
      colliders.push({ x0: sx - 0.22, x1: sx + 0.22, z0: sz - 0.22, z1: sz + 0.22, h: 0.64, top: true, kind: 'stool' });
    }
    // wall clock + office sign on the right wall
    const clk = new THREE.Group(); clk.position.set(x1 - 0.012, 1.95, 12.2); clk.rotation.y = -Math.PI / 2; root.add(clk);
    clk.add(new THREE.Mesh(new THREE.CircleGeometry(0.24, 28), new THREE.MeshStandardMaterial({ color: '#fffaf0' })));
    clk.add(new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.025, 8, 28), M.black));
    box(0, 0.06, 0.01, 0.02, 0.14, 0.01, M.black, clk); box(0.05, 0, 0.01, 0.1, 0.02, 0.01, M.black, clk);
    plane(texOfficeSign(true), 1.7, 0.56, (x0 + x1) / 2 + 0.2, 2.0, FZ - t - 0.012, Math.PI);
    // small plant in the corner
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.26, 10), new THREE.MeshStandardMaterial({ color: '#b5623a' })); pot.position.set(x0 + 0.35, 0.13, FZ - 0.45); root.add(pot);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), new THREE.MeshStandardMaterial({ color: '#4f8f3a' })); leaf.position.set(x0 + 0.35, 0.5, FZ - 0.45); root.add(leaf);
    colliders.push({ x0: x0 + 0.1, x1: x0 + 0.6, z0: FZ - 0.7, z1: FZ, h: 0.7, kind: 'plant' });
  }

  FR.built = true;
  return FR;
}
function ZBl() { return -5; }

// ---------------------------------------------------------------- per-frame: proximity doors
// window sills etc. are added after the rooms are built; clear anything solid in the new doorways
export function clearFamilyDoorways(colliders) {
  if (!FR.built) return;
  for (const c of colliders) {
    if (c.kind === 'familyWall' || c.kind === 'familyDoor') continue;
    const cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2;
    if (c.z1 > 4.5 && c.z0 < 5.4 && ((c.x1 > -5.85 && c.x0 < -3.05) || (c.x1 > 3.05 && c.x0 < 5.85))) { c.x0 = 1e4; c.x1 = 1e4 - 1; }
    else if (c.kind !== 'fence' && inWingLate(cx, cz)) { c.x0 = 1e4; c.x1 = 1e4 - 1; }
  }
}
function inWingLate(x, z) { return z > 5.3 && z < FR.FZ - 0.1 && ((x > FR.ML + 0.1 && x < FR.MR - 0.1) || (x > FR.RL + 0.1 && x < FR.RR - 0.1)) && false; }
export function updateFamilyDoors(dt, actors) {
  for (const d of FR.doors) {
    let near = false;
    for (const a of actors) { if (a && Math.hypot(a.x - d.x, a.z - d.z) < 3.5) { near = true; break; } }
    const target = near ? 1 : 0;
    d.open += (target - d.open) * Math.min(1, dt * 4.5);
    if (Math.abs(target - d.open) < 0.002) d.open = target;
    const e = d.open * d.open * (3 - 2 * d.open);
    d.pivot.rotation.y = -e * Math.PI * 0.56;       // swings into the room beyond (+z)
    // doorway collision is off as soon as the door starts opening, so nobody ever snags on it
    const passable = d.open > 0.08 || near;
    if (passable) { d.col.x0 = 1e4; d.col.x1 = 1e4 - 1; } else { d.col.x0 = d.col.base[0]; d.col.x1 = d.col.base[1]; }
  }
}

// ---------------------------------------------------------------- containment: inside the whole connected house?
export function inSistersHouse(x, z) {
  const { ML, MR, RL, RR, FZ, T } = FR, t = T / 2;
  if (x > -7 && x < 7 && z > -5 && z < 5) return true;
  if (!FR.built) return false;
  if (x > ML + t && x < MR - t && z >= 4.9 && z < FZ - t) return true;
  if (x > RL + t && x < RR - t && z >= 4.9 && z < FZ - t) return true;
  return false;
}
export function inWingArea(x, z) { return FR.built && z >= 4.8 && z < FR.FZ + 0.3 && ((x > FR.ML - 0.3 && x < FR.MR + 0.3) || (x > FR.RL - 0.3 && x < FR.RR + 0.3)); }
