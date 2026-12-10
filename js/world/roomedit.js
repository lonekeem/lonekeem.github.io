// Room-by-room house editor. Loaded only after Decorate opens. Positions stay in
// plan units (the same ones interior.js saves). No THREE in here. Written by Lone Keem.
import { DECOR, hex6, FLOORS, decorBox } from './interior.js';

// How many placed pieces one room may hold. Six rooms at this cap stay under the
// saved items length (2,000) even when a few beds carry three part colours.
export const ROOM_CAP = 12;

// CSS colour chips only. This list stays in the lazy editor, not the app shell.
export const FAMILIES = [
  { name: 'Pinks', colors: [['#fbcfe8', 'Baby pink'], ['#ec4899', 'Hot pink'], ['#fecdd3', 'Blush'], ['#e11d48', 'Rose'], ['#d946ef', 'Magenta']] },
  { name: 'Purples', colors: [['#ddd6fe', 'Lavender'], ['#c084fc', 'Lilac'], ['#8b5cf6', 'Violet'], ['#7c3aed', 'Kemy purple']] },
  { name: 'Blues', colors: [['#7dd3fc', 'Sky'], ['#bfdbfe', 'Baby blue'], ['#1e3a8a', 'Navy'], ['#0f766e', 'Teal'], ['#2dd4bf', 'Turquoise']] },
  { name: 'Greens', colors: [['#a7f3d0', 'Mint'], ['#9caf88', 'Sage'], ['#84cc16', 'Lime'], ['#166534', 'Forest']] },
  { name: 'Yellows and oranges', colors: [['#fef08a', 'Butter'], ['#eab308', 'Gold'], ['#fdba74', 'Peach'], ['#fb923c', 'Coral'], ['#f97316', 'Orange']] },
  { name: 'Reds', colors: [['#dc2626', 'Cherry'], ['#9f1239', 'Burgundy']] },
  { name: 'Neutrals', colors: [['#ffffff', 'White'], ['#fde7c7', 'Cream'], ['#e7d3b0', 'Beige'], ['#d2a679', 'Tan'], ['#92400e', 'Brown'], ['#d1d5db', 'Light gray'], ['#374151', 'Charcoal'], ['#111827', 'Black']] },
  { name: 'Pastels', colors: [['#d1fae5', 'Pastel mint'], ['#fef9c3', 'Pastel lemon'], ['#ede9fe', 'Pastel lilac']] },
  { name: 'Bright', colors: [['#ff2bd6', 'Neon pink'], ['#39ff14', 'Neon green'], ['#fff01f', 'Neon yellow'], ['#00f0ff', 'Neon cyan']] }
];
export const PALETTE = FAMILIES.flatMap((f) => f.colors);

const RECENT_KEY = 'kemy-house-colors';
const RECENT_MAX = 8;
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Most recent first. Drops anything that is not a #rrggbb colour and keeps eight.
export function pushRecent(list, hex) {
  const prev = (Array.isArray(list) ? list : []).map((h) => hex6(h)).filter(Boolean);
  const c = hex6(hex);
  return (c ? [c, ...prev.filter((h) => h !== c)] : prev).slice(0, RECENT_MAX);
}
function recentMap() {
  try {
    if (typeof localStorage === 'undefined') return null;
    const o = JSON.parse(localStorage.getItem(RECENT_KEY) || '{}');
    return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
  } catch { return {}; }
}
export function recentColors(uid) {
  const id = String(uid || '').slice(0, 128);
  const map = id ? recentMap() : null;
  return map ? pushRecent(map[id], '') : [];
}
export function rememberColor(uid, hex) {
  const id = String(uid || '').slice(0, 128);
  const map = recentMap();
  const next = pushRecent(map && id ? map[id] : [], hex);
  if (!id || !hex6(hex) || !map) return next;
  map[id] = next;
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(map)); } catch { /* private mode or a full disk */ }
  return next;
}

// Bounds are the room the piece's centre must stay inside. Camera stands inside that room.
const ROOMS = [
  { id: 'L', name: 'Living Room', emoji: '🛋️', x: -3.2, z: 2.0, yaw: 0, cam: Math.PI, x0: -5.7, x1: -1.05, z0: -0.85, z1: 5.55 },
  { id: 'K', name: 'Kitchen', emoji: '🍳', x: -3.2, z: -3.3, yaw: Math.PI, cam: 0, x0: -5.7, x1: -1.05, z0: -5.15, z1: -1.15 },
  { id: 'B', name: 'Bedroom', emoji: '🛏️', x: 2.6, z: -2.2, yaw: Math.PI, cam: 0, x0: 1.15, x1: 5.55, z0: -5.55, z1: -0.15 },
  { id: 'T', name: 'Bathroom', emoji: '🛁', x: 3.0, z: 2.0, yaw: Math.PI / 2, cam: Math.PI / 2 + Math.PI, x0: 1.15, x1: 5.15, z0: 0.15, z1: 5.45 },
  { id: 'H', name: 'Hallway', emoji: '🚪', x: 0, z: 1.2, yaw: 0, cam: Math.PI, x0: -0.8, x1: 0.8, z0: -5.4, z1: 5.4 },
  { id: 'U', name: 'Upstairs', emoji: '🪜', up: true, x: 3.3, z: -1.4, yaw: Math.PI, cam: 0, x0: 1.3, x1: 5.5, z0: -5.4, z1: 4.2 }
];
const BY = Object.fromEntries(ROOMS.map((r) => [r.id, r]));
export const roomById = (id) => BY[id] || null;
export const roomsFor = (two) => ROOMS.filter((r) => r.id !== 'U' || two);

// Same split the walls use: left is living/kitchen, right is bedroom/bath, middle is the hall.
export function itemRoom(x, z, f) {
  if (f === 1) return 'U';
  if (x < -0.95) return z < -1 ? 'K' : 'L';
  if (x > 0.95) return z < 0 ? 'B' : 'T';
  return 'H';
}

const snap = (v) => Math.round(v * 2) / 2;
// Inner wall faces per room (plan units, same faces flushFit uses).
const WALLS = { L: { x0: -6, x1: -1.09, z0: -0.91, z1: 6 }, K: { x0: -6, x1: -1.09, z0: -6, z1: -1.09 }, B: { x0: 1.09, x1: 6, z0: -6, z1: -0.09 }, T: { x0: 1.09, x1: 6, z0: 0.09, z1: 4.81 }, H: { x0: -0.91, x1: 0.91, z0: -6, z1: 6 } };
// [minX, maxX, minZ, maxZ] of the piece around its centre, plan units, after r quarter turns (matches flushFit).
function rotExt(code, r) { const b = decorBox(code); if (!b || b[0] > b[1]) return [0, 0, 0, 0]; const q = [[b[0], b[1], b[4], b[5]], [b[4], b[5], -b[1], -b[0]], [-b[1], -b[0], -b[5], -b[4]], [-b[5], -b[4], b[0], b[1]]][r & 3]; return q.map((v) => v / 1.4); }
export function clampToRoom(it, roomId) {
  const R = BY[roomId]; const D = it && DECOR[it.c];
  if (!R || !D || !Number.isFinite(+it.x) || !Number.isFinite(+it.z)) return null;
  it.r = (it.r | 0) & 3;
  it.f = roomId === 'U' ? 1 : 0;
  // Tight rotated footprint (the real mesh box, metres -> plan units) against the wall faces, not the
  // padded centre bounds with the metre foot read as plan units (that left ~half a bed of gap at walls).
  // The 0.5 grid point closest to the wall that does not cut into it; flushFit closes the last bit.
  const W = WALLS[roomId] || R; const e = rotExt(it.c, it.r);
  const x0 = Math.ceil((W.x0 - e[0]) * 2 - 1e-6) / 2, x1 = Math.floor((W.x1 - e[1]) * 2 + 1e-6) / 2;
  const z0 = Math.ceil((W.z0 - e[2]) * 2 - 1e-6) / 2, z1 = Math.floor((W.z1 - e[3]) * 2 + 1e-6) / 2;
  it.x = x0 <= x1 ? Math.max(x0, Math.min(x1, snap(+it.x))) : snap((R.x0 + R.x1) / 2);
  it.z = z0 <= z1 ? Math.max(z0, Math.min(z1, snap(+it.z))) : snap((R.z0 + R.z1) / 2);
  it.x = Math.max(-6, Math.min(6, it.x));
  it.z = Math.max(-6, Math.min(6, it.z));
  return settle(it, roomId);
}

// The 0.5 grid can land a centre in the next room. Step back toward the middle until it belongs here.
function settle(it, roomId) {
  const R = BY[roomId]; if (!R) return it;
  const cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2;
  for (let n = 0; n < 8 && itemRoom(it.x, it.z, it.f) !== roomId; n++) {
    if (Math.abs(it.x - cx) >= 0.25) it.x = snap(it.x + Math.sign(cx - it.x) * 0.5);
    if (Math.abs(it.z - cz) >= 0.25) it.z = snap(it.z + Math.sign(cz - it.z) * 0.5);
  }
  if (itemRoom(it.x, it.z, it.f) !== roomId) { it.x = snap(cx); it.z = snap(cz); }
  it.x = Math.max(-6, Math.min(6, it.x));
  it.z = Math.max(-6, Math.min(6, it.z));
  return it;
}

export const isWall = (code) => !!(DECOR[code] && DECOR[code].wall);

// Wall art faces into the room. 0 south, 1 west, 2 north, 3 east.
export function snapWall(it, roomId, keepRot) {
  const R = BY[roomId]; const D = it && DECOR[it.c];
  if (!R || !D || !Number.isFinite(+it.x) || !Number.isFinite(+it.z)) return null;
  it.f = roomId === 'U' ? 1 : 0;
  let side = (it.r | 0) & 3;
  if (!keepRot) {
    const ds = [[0, Math.abs(+it.z - R.z0)], [1, Math.abs(+it.x - R.x0)], [2, Math.abs(+it.z - R.z1)], [3, Math.abs(+it.x - R.x1)]];
    ds.sort((a, b) => a[1] - b[1]); side = ds[0][0];
  }
  it.r = side;
  if (side === 0) it.z = snap(R.z0);
  else if (side === 2) it.z = snap(R.z1);
  else if (side === 1) it.x = snap(R.x0);
  else it.x = snap(R.x1);
  // wide wall pieces (big TVs, curtains, lights) stay inside the wall they hang on
  const half = Math.max(0, (D.ww || 0) / 2 / 1.4 - 0.1), cl = (v, a, b) => (b - a > 2 * half ? Math.max(a + half, Math.min(b - half, v)) : (a + b) / 2);
  if (side === 0 || side === 2) it.x = snap(cl(+it.x, R.x0, R.x1));
  else it.z = snap(cl(+it.z, R.z0, R.z1));
  const pin = side === 0 || side === 2 ? 'z' : 'x';
  const goal = pin === 'z' ? (R.z0 + R.z1) / 2 : (R.x0 + R.x1) / 2;
  for (let n = 0; n < 8 && itemRoom(it.x, it.z, it.f) !== roomId; n++) it[pin] = snap(it[pin] + Math.sign(goal - it[pin] || 1) * 0.5);
  return settle(it, roomId);
}

const MULTI = {
  bd: [['f', 'Frame'], ['s', 'Sheets'], ['p', 'Pillows']],
  bc: [['f', 'Frame'], ['s', 'Sheets'], ['p', 'Pillows']],
  bk: [['f', 'Frame'], ['s', 'Sheets']],
  br: [['f', 'Frame'], ['s', 'Sheets'], ['p', 'Pillows']],
  cs: [['f', 'Frame'], ['c', 'Cushions']],
  cl: [['f', 'Frame'], ['c', 'Cushions']],
  tv: [['f', 'Frame'], ['s', 'Stand']], tg: [['f', 'Frame'], ['s', 'Stand']], ts: [['f', 'Frame'], ['s', 'Table']], tr: [['f', 'Cabinet'], ['s', 'Bezel'], ['p', 'Knobs']],
  tw: [['f', 'Frame'], ['s', 'Glow strip']], tl: [['f', 'Frame'], ['s', 'Glow strip']], tx: [['f', 'Frame'], ['s', 'Glow strip']],
  th: [['f', 'Screen frame'], ['s', 'Console'], ['p', 'Speakers'], ['c', 'Lights']], sp: [['f', 'Box'], ['s', 'Woofer'], ['p', 'Light']],
  gc: [['f', 'Console'], ['s', 'Light'], ['p', 'Pad 1'], ['c', 'Pad 2']], bx: [['f', 'Body'], ['s', 'Speakers'], ['p', 'Display']], st: [['f', 'Cabinet'], ['s', 'Drivers'], ['p', 'Light']],
  cd: [['f', 'Desk'], ['s', 'Computer'], ['p', 'Screen'], ['c', 'Keyboard']], rc: [['f', 'Seat'], ['c', 'Arms']], ls: [['f', 'Frame'], ['c', 'Pillows']],
  dk: [['f', 'Desk'], ['s', 'Chair'], ['p', 'Chair post']], dt: [['f', 'Top'], ['s', 'Legs'], ['p', 'Runner'], ['c', 'Vase']], bt: [['f', 'Seat'], ['s', 'Frame']],
  wd: [['f', 'Body'], ['s', 'Doors'], ['p', 'Handles']], ct: [['f', 'Top'], ['s', 'Legs'], ['p', 'Book'], ['c', 'Mug']], ns: [['f', 'Body'], ['s', 'Drawer'], ['p', 'Knob + post'], ['c', 'Lamp']],
  la: [['f', 'Base'], ['s', 'Shade']], fl: [['f', 'Wire'], ['s', 'Bulbs 1'], ['p', 'Bulbs 2'], ['c', 'Bulbs 3']], ne: [['f', 'Backing'], ['s', 'Zigzag'], ['p', 'Border']],
  fb: [['f', 'Stand'], ['s', 'Water'], ['p', 'Fish'], ['c', 'Gravel']], cg: [['f', 'Case'], ['s', 'Face'], ['p', 'Window'], ['c', 'Pendulum']], mf: [['f', 'Frame'], ['s', 'Glass']],
  cu: [['f', 'Rod'], ['s', 'Curtains'], ['p', 'Ties'], ['c', 'Valance']], pg: [['f', 'Frame'], ['s', 'Background'], ['p', 'Invader'], ['c', 'Ship']], pk: [['f', 'Frame'], ['s', 'Background'], ['p', 'Star'], ['c', 'Banner']],
  cn: [['f', 'Cushion 1'], ['s', 'Cushion 2'], ['p', 'Top cushion']], ac: [['f', 'Cabinet'], ['s', 'Bezel'], ['p', 'Buttons'], ['c', 'Screen']], gt: [['f', 'Body'], ['s', 'Neck'], ['p', 'Sound hole'], ['c', 'Stand']],
  dm: [['f', 'Drums'], ['s', 'Heads'], ['p', 'Cymbals'], ['c', 'Stands']], tp: [['f', 'Frame'], ['s', 'Mat'], ['p', 'Legs']], pb: [['f', 'Fur'], ['s', 'Ears + nose']], pd: [['f', 'Body'], ['s', 'Spikes']],
  hp: [['f', 'Pumpkin'], ['s', 'Stem'], ['p', 'Face glow']], hg: [['f', 'Sheet'], ['s', 'Eyes'], ['p', 'Cheeks']], hc: [['f', 'Pot'], ['s', 'Brew']],
  xt: [['f', 'Tree'], ['s', 'Baubles'], ['p', 'Star'], ['c', 'Trunk']], xg: [['f', 'Gift 1'], ['s', 'Gift 2'], ['p', 'Ribbons'], ['c', 'Gift 3']]
};
export const partsFor = (code) => MULTI[code] || null;

export const CATS = [
  { id: 'furn', name: 'Furniture' },
  { id: 'tech', name: 'TVs + Tech' },
  { id: 'plant', name: 'Plants' },
  { id: 'wall', name: 'Wall art' },
  { id: 'light', name: 'Lights' },
  { id: 'rug', name: 'Rugs' },
  { id: 'fun', name: 'Fun' },
  { id: 'hol', name: 'Holidays' }
];
const CAT_OF = {
  bd: 'furn', bc: 'furn', bk: 'furn', br: 'furn', cs: 'furn', cl: 'furn', ch: 'furn', ta: 'furn', cr: 'furn', bs: 'furn', dr: 'furn', pn: 'furn',
  pl: 'plant', pc: 'plant', pt: 'plant', pm: 'plant', ps: 'plant', fw: 'plant',
  ar: 'wall', am: 'wall', ak: 'wall', aa: 'wall', po: 'wall', mr: 'wall', ck: 'wall', ws: 'wall',
  lp: 'light', ll: 'light', lc: 'light', lt: 'light',
  rg: 'rug', rr: 'rug', rs: 'rug', rh: 'rug',
  bb: 'fun', bp: 'fun', aq: 'fun', ty: 'fun', kb: 'fun',
  tv: 'tech', tg: 'tech', ts: 'tech', tr: 'tech', tw: 'tech', tl: 'tech', tx: 'tech', th: 'tech', sp: 'tech', gc: 'tech', bx: 'tech', st: 'tech', cd: 'tech',
  rc: 'furn', ls: 'furn', dk: 'furn', dt: 'furn', bt: 'furn', wd: 'furn', ct: 'furn', ns: 'furn',
  la: 'light', fl: 'light', ne: 'light', fb: 'fun', cg: 'furn', mf: 'furn', cu: 'wall', pg: 'wall', pk: 'wall', cn: 'furn',
  ac: 'fun', gt: 'fun', dm: 'fun', tp: 'fun', pb: 'fun', pd: 'fun', hp: 'hol', hg: 'hol', hc: 'hol', xt: 'hol', xg: 'hol', rt: 'fun', rk: 'light', rb: 'furn'
};
export const catOf = (code) => CAT_OF[code] || 'furn';

export function addHtml(active, rows) {
  const cats = CATS.map((c) => `<button type="button" data-cat="${c.id}" class="${c.id === active ? 'on' : ''}" aria-pressed="${c.id === active ? 'true' : 'false'}">${esc(c.name)}</button>`).join('');
  const grid = rows.map((r) => `<button type="button" class="it" data-add="${esc(r.c)}"><i>${r.e}</i>${esc(r.n)}<em>${esc(r.em)}</em></button>`).join('') || '<small>Nothing in this category.</small>';
  return `<div class="kh-cats" role="tablist">${cats}</div><div class="kh-grid" aria-label="Add item">${grid}</div>`;
}

const TARGETS = [['wall', 'Walls'], ['floor', 'Floor'], ['curtain', 'Curtains'], ['item', 'Piece']];
const CLEAR = { wall: 'Use house wall colour', floor: 'Use floor style', curtain: 'No curtains', item: 'Original colour' };
const chip = (h, n, on) => `<button type="button" class="sw${on ? ' on' : ''}" style="background:${h}" data-hex="${h}" aria-label="${esc(n)}"></button>`;

export function roomPickerHtml(two) {
  return `<div class="kh-rooms">${roomsFor(two).map((r) => `<button type="button" data-room="${r.id}" aria-label="Edit ${r.name}">${r.emoji} ${r.name}</button>`).join('')}</div>`;
}

// One palette for walls, floor, carpet, curtains, and the selected piece. `target` is which of those the chips paint.
export function colorHtml({ roomName, target, current, recent, itemName, partList, part }) {
  const kind = TARGETS.some(([k]) => k === target) ? target : 'wall';
  const cur = hex6(current) || '';
  const rec = pushRecent(recent, '');
  const targets = TARGETS.map(([k, n]) => `<button type="button" data-target="${k}" class="${kind === k ? 'on' : ''}" aria-pressed="${kind === k ? 'true' : 'false'}"${k === 'item' && !itemName ? ' disabled' : ''}>${n}</button>`).join('');
  const families = FAMILIES.map((f) => `<div class="kh-fam"><span>${esc(f.name)}</span><div class="kh-swatches">${f.colors.map(([h, n]) => chip(h, n, cur === h)).join('')}</div></div>`).join('');
  const painting = kind === 'item' ? (itemName || 'a piece') : (TARGETS.find(([k]) => k === kind)[1]);
  const list = kind === 'item' && Array.isArray(partList) ? partList : null;
  const parts = list && list.length ? `<div class="kh-parts" role="group" aria-label="Piece parts">${list.map(([k, n]) => `<button type="button" data-part="${k}" class="${part === k ? 'on' : ''}" aria-pressed="${part === k ? 'true' : 'false'}">${esc(n)}</button>`).join('')}</div>` : '';
  const pieceTip = kind === 'item' && !itemName ? '<p class="kh-tip">Tap a piece, then pick its colour. Many pieces have parts: a TV frame and stand, a lamp base and shade, bed sheets and pillows.</p>' : '';
  const clear = kind === 'item' && !itemName ? '' : `<button type="button" data-clear="${kind}">${CLEAR[kind]}</button>`;
  return `<div class="kh-targets" role="group" aria-label="What to colour">${targets}</div>`
    + `<p class="kh-tip">${esc(roomName)} · ${esc(painting)}. The floor colour also covers carpet.</p>${pieceTip}${parts}`
    + `<div class="kh-fam"><span>Recent</span><div class="kh-swatches">${rec.map((h) => chip(h, 'Recent ' + h, cur === h)).join('')}<label class="kh-custom">Custom<input type="color" data-custom value="${cur || '#7c3aed'}" aria-label="Custom colour"></label></div></div>`
    + clear + families
    + `<label>Floor style for rooms with no colour</label><div class="kh-strip">${Object.entries(FLOORS).map(([k, F]) => `<button type="button" data-fl="${k}">${esc(F.n)}</button>`).join('')}</div>`;
}

// Compact phone version of colorHtml: one row of targets (and parts), one scrolling row of chips.
export function colorStripHtml({ target, current, recent, itemName, partList, part }) {
  const kind = TARGETS.some(([k]) => k === target) ? target : 'wall';
  const cur = hex6(current) || '';
  const rec = pushRecent(recent, '');
  const targets = TARGETS.filter(([k]) => k !== 'item' || itemName).map(([k, n]) => `<button type="button" data-target="${k}" class="${kind === k ? 'on' : ''}" aria-pressed="${kind === k ? 'true' : 'false'}">${k === 'item' ? esc(itemName) : n}</button>`).join('');
  const list = kind === 'item' && Array.isArray(partList) ? partList : null;
  const parts = list && list.length ? '<span class="kh-sep"></span>' + list.map(([k, n]) => `<button type="button" data-part="${k}" class="${part === k ? 'on' : ''}" aria-pressed="${part === k ? 'true' : 'false'}">${esc(n)}</button>`).join('') : '';
  const floors = kind === 'floor' ? '<span class="kh-sep"></span>' + Object.entries(FLOORS).map(([k, F]) => `<button type="button" data-fl="${k}">${esc(F.n)}</button>`).join('') : '';
  const seen = new Set();
  const chips = [...rec.map((h) => [h, 'Recent ' + h]), ...FAMILIES.flatMap((f) => f.colors)].filter(([h]) => !seen.has(h) && seen.add(h)).map(([h, n]) => chip(h, n, cur === h)).join('');
  return `<div class="kh-strip" role="group" aria-label="What to colour">${targets}${parts}${floors}</div>`
    + `<div class="kh-sws" aria-label="Colours"><label class="kh-custom" title="Custom colour"><input type="color" data-custom value="${cur || '#7c3aed'}" aria-label="Custom colour"></label><button type="button" data-clear="${kind}" aria-label="${CLEAR[kind]}" title="${CLEAR[kind]}">↺</button>${chips}</div>`;
}
