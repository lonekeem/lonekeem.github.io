// Purrvale Rewards: Meadow Master (eat all the grass), Play & activity rewards, 7-day Daily Login calendar.
// Kid-friendly and frustration-free: missing a day never resets daily progress; rewards are kept forever.
// Own localStorage key so parent "Reset progress" / older saves are untouched. Sounds: soft Web Audio chimes only.
import * as THREE from 'three';

const KEY = 'purrvale_rewards_v1';
const pad = n => String(n).padStart(2, '0');
export function localDay(d = new Date()) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function dayDiff(a, b) { if (!a || !b) return 99; const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number); return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000); }

// ---------------------------------------------------------------- catalog
// unlock ids: hat:<id>, trail:<id>, title:<id>, collar:<color>, fur:<id>
export const ITEMS = {
  'hat:clover': { ico: '🍀', name: 'Clover Crown' },
  'hat:star': { ico: '⭐', name: 'Star Crown' },
  'hat:leaf': { ico: '🍃', name: 'Leaf Hat' },
  'hat:sun': { ico: '👒', name: 'Sun Hat' },
  'hat:wizard': { ico: '🧙', name: 'Wizard Hat' },
  'hat:shades': { ico: '🕶️', name: 'Cool Shades' },
  'hat:scarf': { ico: '🧣', name: 'Cozy Scarf' },
  'hat:wings': { ico: '🧚', name: 'Fairy Wings' },
  'trail:sparkle': { ico: '✨', name: 'Sparkle Trail' },
  'trail:rainbow': { ico: '🌈', name: 'Rainbow Trail' },
  'trail:star': { ico: '🌟', name: 'Star Trail' },
  'trail:clover': { ico: '☘️', name: 'Clover Trail' },
  'trail:heart': { ico: '💕', name: 'Heart Trail' },
  'title:meadow': { ico: '🌿', name: 'Meadow Master' },
  'title:weekly': { ico: '🏅', name: 'Weekly Star' },
  'title:regular': { ico: '🎖️', name: 'Daily Pal' },
  'title:explorer': { ico: '🗺️', name: 'Explorer' },
  'title:brave': { ico: '🦸', name: 'Brave Kitty' },
  'title:nap': { ico: '😴', name: 'Nap Champ' },
  'title:buddy': { ico: '💞', name: 'Best Buddy' },
  'title:treehouse': { ico: '🌳', name: 'Treehouse Pal' },
  'collar:7ee0c0': { ico: '📿', name: 'Mint Collar' },
  'collar:ff8a3d': { ico: '📿', name: 'Sunset Collar' },
  'fur:peach': { ico: '🍑', name: 'Peach Fur' },
  'fur:lilac': { ico: '💜', name: 'Lilac Fur' },
};
const HAT_IDS = [['none', '🚫'], ['bow', '🎀'], ['party', '🥳'], ['flower', '🌸']];

// stat -> [icon, label]; 'areas' and 'places' are special counters
export const PLAY = [
  // playtime
  { id: 'pt1', cat: 'time', ico: '⏱️', name: 'Play 1 minute', stat: 'time', need: 60, coins: 10 },
  { id: 'pt2', cat: 'time', ico: '⏱️', name: 'Play 5 minutes', stat: 'time', need: 300, coins: 25 },
  { id: 'pt5', cat: 'time', ico: '⏰', name: 'Play 10 minutes', stat: 'time', need: 600, coins: 40, unlock: 'trail:sparkle' },
  { id: 'pt10', cat: 'time', ico: '⏰', name: 'Play 20 minutes', stat: 'time', need: 1200, coins: 60, unlock: 'hat:sun' },
  { id: 'pt20', cat: 'time', ico: '⌛', name: 'Play 30 minutes', stat: 'time', need: 1800, coins: 100, unlock: 'hat:wings' },
  // grass & nature
  { id: 'gr1', cat: 'nature', ico: '🌿', name: 'First grass nibble', stat: 'grassNibbles', need: 1, coins: 10 },
  { id: 'gr10', cat: 'nature', ico: '🌱', name: 'Eat 10 grass patches', stat: 'grassNibbles', need: 10, coins: 30, unlock: 'hat:leaf' },
  { id: 'grAll', cat: 'nature', ico: '🍀', name: 'Eat ALL grass (Meadow Master!)', stat: 'grassAll', need: 1, coins: 150, unlock: 'hat:clover', title: 'title:meadow' },
  { id: 'treat5', cat: 'nature', ico: '🐟', name: 'Eat 5 treats', stat: 'treats', need: 5, coins: 20 },
  { id: 'fish3', cat: 'nature', ico: '🎣', name: 'Catch 3 fish', stat: 'fish', need: 3, coins: 30, unlock: 'trail:heart' },
  // claw & play
  { id: 'claw10', cat: 'play', ico: '🐾', name: 'Claw swipe 10 times', stat: 'claw', need: 10, coins: 15 },
  { id: 'scratch3', cat: 'play', ico: '🛋️', name: 'Scratch the couch 3 times', stat: 'scratch', need: 3, coins: 20, unlock: 'collar:7ee0c0' },
  { id: 'knock5', cat: 'play', ico: '🥤', name: 'Knock over 5 things', stat: 'knock', need: 5, coins: 25 },
  { id: 'mouse3', cat: 'play', ico: '🐭', name: 'Play with the toy mouse 3 times', stat: 'mouse', need: 3, coins: 20 },
  { id: 'toy5', cat: 'play', ico: '🧶', name: 'Play with toys 5 times', stat: 'toy', need: 5, coins: 20 },
  { id: 'swat3', cat: 'play', ico: '💫', name: 'Cartoon boop 3 catchers', stat: 'swat', need: 3, coins: 30, unlock: 'title:brave' },
  { id: 'escape1', cat: 'play', ico: '💖', name: 'Wiggle free from a catcher', stat: 'escape', need: 1, coins: 30, unlock: 'hat:shades' },
  // exploration
  { id: 'tree1', cat: 'explore', ico: '🌳', name: 'Visit the Giant Treehouse', stat: 'treehouse', need: 1, coins: 30, unlock: 'title:treehouse' },
  { id: 'corner1', cat: 'explore', ico: '💜', name: 'Relax in the Cozy Safe-Zone Corner', stat: 'corner', need: 1, coins: 20, unlock: 'hat:scarf' },
  { id: 'bub10', cat: 'explore', ico: '🫧', name: 'Pop 10 sensory bubbles', stat: 'bubbles', need: 10, coins: 25 },
  { id: 'music1', cat: 'explore', ico: '🎵', name: 'Listen to the music box', stat: 'music', need: 1, coins: 20, unlock: 'trail:rainbow' },
  { id: 'visit4', cat: 'explore', ico: '🗺️', name: 'Visit 4 different places', stat: 'areas', need: 4, coins: 35, unlock: 'title:explorer' },
  { id: 'visit8', cat: 'explore', ico: '🌍', name: 'Visit 8 different places', stat: 'places', need: 8, coins: 60, unlock: 'hat:wizard' },
  { id: 'jump20', cat: 'explore', ico: '⬆️', name: 'Jump 20 times', stat: 'jumps', need: 20, coins: 20 },
  // cozy cat life
  { id: 'nap1', cat: 'cozy', ico: '😴', name: 'Take a cat nap', stat: 'nap', need: 1, coins: 15 },
  { id: 'nap3', cat: 'cozy', ico: '💤', name: 'Take 3 cat naps', stat: 'nap', need: 3, coins: 25, unlock: 'title:nap' },
  { id: 'purr1', cat: 'cozy', ico: '💗', name: 'Have a cozy purr', stat: 'purr', need: 1, coins: 15 },
  { id: 'meow5', cat: 'cozy', ico: '😺', name: 'Meow to say hi 5 times', stat: 'meow', need: 5, coins: 15 },
  { id: 'boop3', cat: 'cozy', ico: '💞', name: 'Boop your sisters 3 times', stat: 'boop', need: 3, coins: 20, unlock: 'title:buddy' },
  { id: 'zoom3', cat: 'cozy', ico: '💨', name: 'Get zoomies 3 times', stat: 'zoomies', need: 3, coins: 20, unlock: 'fur:peach' },
  { id: 'door1', cat: 'cozy', ico: '🚪', name: 'Meow the door open', stat: 'door', need: 1, coins: 10 },
];
const CATS = [['time', '⏱️ Playtime'], ['nature', '🌿 Grass & Nature'], ['play', '🐾 Claw & Play'], ['explore', '🗺️ Exploring'], ['cozy', '💗 Cozy Cat Life']];

export const DAILY = [
  { day: 1, ico: '🪙', name: 'Welcome Coins', coins: 25 },
  { day: 2, ico: '🎀', name: 'Cute Wearable', coins: 10, unlock: 'collar:ff8a3d' },
  { day: 3, ico: '💰', name: 'Big Coin Bundle', coins: 60 },
  { day: 4, ico: '✨', name: 'Fun Trail', coins: 15, unlock: 'trail:star' },
  { day: 5, ico: '🐠', name: 'Super Treat Bundle', coins: 90 },
  { day: 6, ico: '🧚', name: 'Special Accessory', coins: 20, unlock: 'fur:lilac' },
  { day: 7, ico: '👑', name: 'Grand Weekly Prize', coins: 200, unlock: 'hat:star', title: 'title:weekly' },
];

// ---------------------------------------------------------------- state
function fresh() { return { v: 1, stats: {}, grass: { eaten: [], cycle: 0, cyclesDone: 0 }, claimed: {}, unlocks: [], trail: 'none', title: 'none', daily: { next: 0, week: 1, last: '', days: 0, streak: 0 } }; }
let S = fresh();
try { const raw = JSON.parse(localStorage.getItem(KEY) || 'null'); if (raw && typeof raw === 'object') { S = { ...fresh(), ...raw }; S.stats = S.stats || {}; S.grass = { ...fresh().grass, ...(S.grass || {}) }; S.claimed = S.claimed || {}; S.unlocks = S.unlocks || []; S.daily = { ...fresh().daily, ...(S.daily || {}) }; } } catch (e) {}
function persistR() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

let A = null;   // game api
let started = false;

// ---------------------------------------------------------------- sounds (soft, mute-aware, Web Audio only)
function chime(notes, gap = 0.11, vol = 0.09) { if (!A) return; notes.forEach((f, i) => { try { A.tone(f, 0.32, 'sine', vol, 0, i * gap); A.tone(f * 2, 0.2, 'triangle', vol * 0.25, 0, i * gap); } catch (e) {} }); }
const sndClaim = () => chime([659, 784, 988, 1319], 0.09);
const sndDone = () => chime([523, 659, 784, 1046], 0.1, 0.08);
const sndFanfare = () => { chime([523, 659, 784, 1046, 784, 1046, 1319], 0.13, 0.1); setTimeout(() => chime([1319, 1568, 2093], 0.16, 0.06), 950); };

// ---------------------------------------------------------------- helpers
const $ = id => document.getElementById(id);
function giveCoins(n) { if (!n || !A) return; A.save.coins = (A.save.coins || 0) + n; A.persist(); try { A.updateCoins(); } catch (e) {} }
function unlock(id) { if (id && !S.unlocks.includes(id)) S.unlocks.push(id); }
function rewardText(r) { const p = []; if (r.coins) p.push('🪙 ' + r.coins); for (const u of [r.unlock, r.title]) if (u && ITEMS[u]) p.push(ITEMS[u].ico + ' ' + ITEMS[u].name); return p.join('  '); }
function statVal(stat) {
  if (stat === 'areas') return (S.stats.areas || []).length;
  if (stat === 'places') return (S.stats.areas || []).length + ((S.stats.areas || []).includes('treehouse') ? 0 : (S.stats.treehouse ? 1 : 0));
  if (stat === 'grassAll') return S.grass.cyclesDone > 0 ? 1 : 0;
  return S.stats[stat] || 0;
}

// ---------------------------------------------------------------- toasts + celebration
let toastQ = [], toastBusy = false;
function toast(html, cls = '') {
  toastQ.push({ html, cls }); if (!toastBusy) nextToast();
}
function nextToast() {
  const t = toastQ.shift(); if (!t) { toastBusy = false; return; }
  toastBusy = true;
  const el = $('rwToast'); el.innerHTML = t.html; el.className = 'show ' + t.cls;
  clearTimeout(nextToast._t);
  nextToast._t = setTimeout(() => { el.className = ''; setTimeout(nextToast, 220); }, t.cls.includes('big') ? 3200 : 1900);
}
function confetti(n = 70) {
  const box = $('rwConfetti'); if (!box) return;
  const cols = ['#ff7ab8', '#ffd34d', '#7ed957', '#6ec6ff', '#c79bff', '#ff9f5a', '#ffffff'];
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    const emo = i % 5 === 0 ? ['⭐', '🐾', '🍀', '💖', '✨'][(i / 5) % 5 | 0] : '';
    if (emo) { p.textContent = emo; p.className = 'emo'; } else p.style.background = cols[i % cols.length];
    p.style.left = Math.random() * 100 + '%';
    p.style.animationDelay = Math.random() * 0.6 + 's';
    p.style.animationDuration = 2.2 + Math.random() * 1.4 + 's';
    p.style.setProperty('--dx', (Math.random() * 120 - 60) + 'px');
    box.appendChild(p); setTimeout(() => p.remove(), 4800);
  }
}

// ---------------------------------------------------------------- progress events
function bump(stat, n = 1) { S.stats[stat] = (S.stats[stat] || 0) + n; }
function addArea(a) { S.stats.areas = S.stats.areas || []; if (a && !S.stats.areas.includes(a)) S.stats.areas.push(a); }

function checkMilestones() {
  let any = false;
  for (const m of PLAY) {
    if (S.claimed[m.id]) continue;
    if (statVal(m.stat) >= m.need) {
      S.claimed[m.id] = true; any = true;
      giveCoins(m.coins); unlock(m.unlock); unlock(m.title);
      if (m.id !== 'grAll') { toast('<span class="tIco">🎁</span><span><b>' + m.name + '</b><small>Reward: ' + rewardText(m) + '</small></span>', 'big'); sndDone(); confetti(18); }
    }
  }
  if (any) { persistR(); refreshBadge(); if (modalOpen()) renderModal(); refreshCloset(); }
}
export function rwEvent(name, n = 1) {
  if (!name) return;
  const map = { treats: 'treats', fish: 'fish', mouse: 'mouse', couch: 'scratch', scratch: 'scratch', nap: 'nap', door: 'door', zoomies: 'zoomies', yarn: 'toy', play: 'toy', cups: 'knock', knock: 'knock', claw: 'claw', clawhit: 'knock', swat: 'swat', escape: 'escape', meow: 'meow', boop: 'boop', jumps: 'jumps', treasure: 'toy', pet: 'purr' };
  const st = map[name]; if (!st) return;
  bump(st, n);
  if (st === 'nap') bump('purr', n);
  persistR(); checkMilestones();
}

// ---------------------------------------------------------------- grass
function grassList() { return (A && A.interact.grass) || []; }
function grassKey(g, i) { return g.rwId || ('g' + i); }
function applyGrassLook() {
  grassList().forEach((g, i) => {
    const eaten = S.grass.eaten.includes(grassKey(g, i));
    g.g.children.forEach(c => { if (c !== g.ring) c.visible = !eaten; });
    if (g.ring) { g.ring.material.opacity = eaten ? 0.22 : 0.8; g.ring.material.color.set(eaten ? '#bfe8a8' : '#fff3a0'); }
    g.rwEaten = eaten;
  });
}
export function rwGrassEaten(g) {
  const list = grassList(); const i = list.indexOf(g); if (i < 0) return;
  const k = grassKey(g, i);
  bump('grassNibbles', 1);
  if (!S.grass.eaten.includes(k)) {
    S.grass.eaten.push(k);
    applyGrassLook();
    const n = S.grass.eaten.length, N = list.length;
    if (n >= N) { meadowMaster(); }
    else toast('🌿 ' + n + ' / ' + N + ' Grass Eaten!');
  }
  persistR(); checkMilestones();
  if (modalOpen()) renderModal();
}
function meadowMaster() {
  S.grass.cyclesDone = (S.grass.cyclesDone || 0) + 1;
  const first = S.grass.cyclesDone === 1;
  if (!first) giveCoins(40);
  persistR();
  confetti(first ? 90 : 50); sndFanfare();
  const cel = $('rwCelebrate');
  cel.querySelector('.rcTitle').textContent = first ? 'Meadow Master!' : 'All Grass Eaten Again!';
  cel.querySelector('.rcSub').innerHTML = first ? '🍀 You ate all the grass in Purrvale! 🌿<br>🪙 150 &nbsp; 🍀 Clover Crown &nbsp; 🌿 Meadow Master badge' : '🌿 Great job! Bonus 🪙 40<br>Your Clover Crown and badge are yours forever!';
  cel.classList.remove('hidden');
  clearTimeout(meadowMaster._t); meadowMaster._t = setTimeout(() => cel.classList.add('hidden'), 5200);
  try { for (let i = 0; i < 8; i++) setTimeout(() => A.sparkle(A.cat.pos.x + (Math.random() - .5) * 1.5, 1 + Math.random(), A.cat.pos.z + (Math.random() - .5) * 1.5, ['🍀', '⭐', '✨', '🌿'][i % 4]), i * 130); } catch (e) {}
}
function regrowGrass() {
  S.grass.eaten = []; S.grass.cycle = (S.grass.cycle || 0) + 1; persistR(); applyGrassLook();
  toast('🌱 Grass grew back! Yummy!'); try { A.tone(660, 0.2, 'sine', 0.08, 200); } catch (e) {}
  if (modalOpen()) renderModal();
}

// extra grass patches around the valley so "eat all the grass" is a real little adventure
const EXTRA_GRASS = [
  ['home', -6.6, 8.6], ['home', 6.6, 8.8], ['home', -7.2, 13.4], ['home', 7.0, 13.2],
  ['park', -10, -30], ['park', 10, -32], ['park', -6, -44], ['park', 7, -42],
  ['meadow', 4, -72], ['meadow', 22, -70], ['meadow', 12, -88], ['meadow', 34, -84],
  ['houses', 30, -24], ['houses', 48, -24],
  ['town', 80, -30], ['town', 104, -36],
  ['woods', -50, -40], ['woods', -62, -70],
  ['cattown', -88, -104], ['cattown', -112, -100],
  ['lake', -18, -112], ['lake', 20, -114],
];
async function addExtraGrass() {
  const list = grassList();
  list.forEach((g, i) => { g.rwId = 'yard' + i; });
  for (const [area, x, z] of EXTRA_GRASS) {
    try {
      if (A.W.areaOf && A.W.areaOf(x, z) !== area) continue;
      if (A.blocked(x, z, 0) || A.W.inBuilding(x, z) || A.inTreehouseKeepOut(x, z, 0.5)) continue;
      if (list.some(g => Math.hypot(g.x - x, g.z - z) < 2.2)) continue;
      const g = new THREE.Group();
      for (const [dx, dz, r] of [[0, 0, 0], [0.35, 0.2, 1], [-0.3, 0.25, 2], [0.1, -0.35, 1.5]]) await A.place(A.N('grass_large'), dx, dz, { s: 2.4, ry: r, parent: g, shadow: false });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.9, 32), new THREE.MeshBasicMaterial({ color: '#fff3a0', transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; g.add(ring);
      const y = A.groundY(x, z);
      g.position.set(x, y, z); A.scene.add(g);
      list.push({ g, x, z, ring, eaten: 0, rwId: area + '_' + x + '_' + z });
    } catch (e) { console.warn('[rewards] grass', e); }
  }
  // drop saved ids that no longer exist
  const ids = new Set(list.map((g, i) => grassKey(g, i)));
  S.grass.eaten = S.grass.eaten.filter(k => ids.has(k));
  applyGrassLook();
}

// ---------------------------------------------------------------- daily login
function dailyAvailable() { return S.daily.last !== localDay(); }
function claimDaily() {
  if (!dailyAvailable()) return false;
  const today = localDay();
  const idx = S.daily.next % 7;
  const d = DAILY[idx];
  const diff = dayDiff(S.daily.last, today);
  S.daily.streak = S.daily.last ? (diff === 1 ? S.daily.streak + 1 : S.daily.streak) : 1;   // forgiving: a missed day never lowers the streak
  S.daily.last = today; S.daily.days = (S.daily.days || 0) + 1;
  S.daily.next = idx + 1; if (S.daily.next >= 7) { S.daily.next = 0; S.daily.week = (S.daily.week || 1) + 1; }
  giveCoins(d.coins); unlock(d.unlock); unlock(d.title);
  if (S.daily.days >= 7) unlock('title:regular');
  persistR();
  sndClaim(); confetti(idx === 6 ? 80 : 36);
  refreshBadge(); refreshCloset();
  return d;
}

// ---------------------------------------------------------------- wearables (new hats, trails, title badge)
function lam(c, o = {}) { return new THREE.MeshLambertMaterial({ color: c, ...o }); }
function buildWearables() {
  const hats = A.accessories.hat; if (!hats || hats.userData.rwDone) return;
  hats.userData.rwDone = true;
  const add = (name, g) => { g.name = name; g.visible = false; hats.add(g); };
  // clover crown
  { const g = new THREE.Group();
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.009, 8, 24), lam('#3fae4a')); band.rotation.x = Math.PI / 2; g.add(band);
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5; const cx = Math.cos(a) * 0.06, cz = Math.sin(a) * 0.06;
      for (let k = 0; k < 3; k++) { const b = k / 3 * Math.PI * 2; const l = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 6), lam('#5fd35f')); l.scale.set(1, 0.45, 1); l.position.set(cx + Math.cos(b) * 0.014, 0.028, cz + Math.sin(b) * 0.014); g.add(l); } }
    add('clover', g); }
  // star crown
  { const g = new THREE.Group();
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.066, 0.03, 20, 1, true), lam('#ffd34d', { side: THREE.DoubleSide })); band.position.y = 0.012; g.add(band);
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; const p = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.04, 5), lam('#ffe27a')); p.position.set(Math.cos(a) * 0.062, 0.045, Math.sin(a) * 0.062); g.add(p);
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), lam(i % 2 ? '#ff7ab8' : '#6ec6ff')); s.position.set(Math.cos(a + 0.6) * 0.066, 0.012, Math.sin(a + 0.6) * 0.066); g.add(s); }
    add('star', g); }
  // leaf hat
  { const g = new THREE.Group();
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), lam('#6cc24a')); l.scale.set(1.3, 0.28, 0.8); l.rotation.z = 0.35; l.position.y = 0.012; g.add(l);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.05, 6), lam('#4a8a2a')); st.position.set(-0.07, 0.0, 0); st.rotation.z = 1.1; g.add(st);
    add('leaf', g); }
  // sun hat
  { const g = new THREE.Group();
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.125, 0.01, 24), lam('#ffe08a')); g.add(brim);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.055, 20), lam('#fff1b8')); top.position.y = 0.03; g.add(top);
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.067, 0.016, 20), lam('#ff7ab8')); rib.position.y = 0.012; g.add(rib);
    add('sun', g); }
  // wizard hat
  { const g = new THREE.Group();
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.11, 0.01, 24), lam('#6a4bd1')); g.add(brim);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.19, 18), lam('#7d5cf0')); cone.position.set(0.012, 0.1, 0); cone.rotation.z = -0.15; g.add(cone);
    for (const [x, y, z] of [[0.03, 0.07, 0.04], [-0.02, 0.12, 0.035], [0.02, 0.15, -0.03]]) { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.011), lam('#ffe27a')); s.position.set(x, y, z); g.add(s); }
    add('wizard', g); }
  // cool shades (sit in front of the eyes)
  { const g = new THREE.Group();
    const m = lam('#2b2b3a');
    for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.032, 0.012), m); l.position.set(s * 0.034, -0.1, 0.15); g.add(l); }
    const br = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.008, 0.01), m); br.position.set(0, -0.095, 0.152); g.add(br);
    add('shades', g); }
  // cozy scarf (around the neck, lower than the head)
  { const g = new THREE.Group();
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.02, 10, 24), lam('#ff5a6e')); band.rotation.x = Math.PI / 2; band.position.set(0, -0.2, -0.05); g.add(band);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.09, 0.014), lam('#ff7a8a')); tail.position.set(0.03, -0.25, 0.02); g.add(tail);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.037, 0.014, 0.016), lam('#fff3f3')); stripe.position.set(0.03, -0.285, 0.02); g.add(stripe);
    add('scarf', g); }
  // fairy wings (behind the shoulders)
  { const g = new THREE.Group();
    const m = new THREE.MeshLambertMaterial({ color: '#bfe8ff', transparent: true, opacity: 0.72, side: THREE.DoubleSide, emissive: '#6ec6ff', emissiveIntensity: 0.25 });
    for (const s of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), m); w.scale.set(0.55, 1.25, 0.12); w.position.set(s * 0.07, -0.2, -0.2); w.rotation.z = s * 0.55; g.add(w);
      const w2 = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), m); w2.scale.set(0.55, 1.0, 0.12); w2.position.set(s * 0.06, -0.31, -0.2); w2.rotation.z = s * 0.35; g.add(w2);
    }
    add('wings', g); }
}
function refreshCloset() {
  try {
    const h = $('optHat'); if (!h) return;
    const want = HAT_IDS.concat(S.unlocks.filter(u => u.startsWith('hat:')).map(u => [u.slice(4), ITEMS[u].ico]));
    const have = [...h.querySelectorAll('.opt')].map(b => b.dataset.rwHat || b.textContent);
    if (want.length !== have.length || !h.dataset.rw) { A.buildCloset(); return; }
    const c = $('optCollar');
    for (const u of S.unlocks.filter(u => u.startsWith('collar:'))) { const col = u.slice(7); if (c && !c.querySelector('[data-rw-col="' + col + '"]')) A.buildCloset(); }
  } catch (e) {}
}
export function rwExtendCloset() {
  const h = $('optHat'); if (!h) return;
  h.dataset.rw = '1';
  [...h.querySelectorAll('.opt')].forEach((b, i) => { if (HAT_IDS[i]) b.dataset.rwHat = HAT_IDS[i][1]; });
  for (const u of S.unlocks.filter(u => u.startsWith('hat:'))) {
    const id = u.slice(4); const b = document.createElement('button');
    b.className = 'opt rwHat' + (A.save.hat === id ? ' sel' : ''); b.textContent = ITEMS[u].ico; b.dataset.rwHat = ITEMS[u].ico; b.setAttribute('aria-label', ITEMS[u].name); b.title = ITEMS[u].name;
    b.onclick = () => { A.save.hat = id; A.persist(); A.applyLook(); A.buildCloset(); try { A.sfxPop(); } catch (e) {} };
    h.appendChild(b);
  }
  const c = $('optCollar');
  if (c) for (const u of S.unlocks.filter(u => u.startsWith('collar:'))) {
    const col = u.slice(7); if (c.querySelector('[data-rw-col="' + col + '"]')) continue;
    const b = document.createElement('button'); b.className = 'opt' + (A.save.collar === col ? ' sel' : ''); b.dataset.rwCol = col; b.title = ITEMS[u].name;
    b.innerHTML = '<span class="swatch" style="background:' + col + '"></span>';
    b.onclick = () => { A.save.collar = col; A.persist(); A.applyLook(); A.buildCloset(); try { A.sfxPop(); } catch (e) {} };
    c.appendChild(b);
  }
}
function equipHat(id) { A.save.hat = id; A.persist(); A.applyLook(); refreshCloset(); }

// trails: soft little sprites dropped behind the moving cat
const TRAIL_COL = { sparkle: ['#ffffff', '#fff3a0', '#ffe6a8'], rainbow: ['#ff6b6b', '#ffa94d', '#ffe066', '#69db7c', '#4dabf7', '#b197fc'], star: ['#ffd43b', '#fff3a0'], clover: ['#69db7c', '#b2f2bb'], heart: ['#ff8fc0', '#ffc0da'] };
let trailParts = [], trailT = 0, lastTrailPos = new THREE.Vector3();
function trailTex() {
  if (trailTex.t) return trailTex.t;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30); grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.45, 'rgba(255,255,255,.75)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  trailTex.t = new THREE.CanvasTexture(c); return trailTex.t;
}
function updateTrail(dt) {
  const kind = S.trail;
  trailT -= dt;
  const p = A.cat.pos;
  if (kind && kind !== 'none' && TRAIL_COL[kind] && A.isPlaying() && trailT <= 0 && p.distanceTo(lastTrailPos) > 0.28) {
    trailT = 0.07; lastTrailPos.copy(p);
    let s = trailParts.find(x => x.life <= 0);
    if (!s && trailParts.length < 40) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: trailTex(), transparent: true, depthWrite: false })); A.scene.add(m); s = { m, life: 0 }; trailParts.push(s); }
    if (s) {
      const cols = TRAIL_COL[kind]; s.m.material.color.set(cols[Math.floor(Math.random() * cols.length)]);
      s.m.position.set(p.x + (Math.random() - .5) * 0.3, p.y + 0.15 + Math.random() * 0.35, p.z + (Math.random() - .5) * 0.3);
      s.max = kind === 'rainbow' ? 1.3 : 0.9; s.life = s.max; s.size = kind === 'star' ? 0.34 : 0.26; s.m.visible = true;
    }
  }
  for (const s of trailParts) { if (s.life <= 0) { if (s.m.visible) s.m.visible = false; continue; } s.life -= dt; const k = Math.max(0, s.life / s.max); s.m.material.opacity = k * 0.9; s.m.scale.setScalar(s.size * (0.5 + k * 0.7)); s.m.position.y += dt * 0.25; }
}

// title badge under the cat card
function updateTitleBadge() {
  const el = $('rwTitleBadge'); if (!el) return;
  const t = S.title && S.title !== 'none' ? ITEMS[S.title] : null;
  const want = t ? t.ico + ' ' + t.name : '';
  if (el.textContent !== want) el.textContent = want;
  el.classList.toggle('hidden', !t || $('hud').classList.contains('hidden'));
}

// ---------------------------------------------------------------- UI
let tab = 'daily';
function modalOpen() { const m = $('rwModal'); return m && !m.classList.contains('hidden'); }
function refreshBadge() { const b = $('btnRewards'); if (b) b.classList.toggle('dot', dailyAvailable()); }

function bar(v, need, fmt) { const k = Math.max(0, Math.min(1, v / need)); return '<div class="rwBar"><i style="width:' + Math.round(k * 100) + '%"></i><span>' + (fmt ? fmt(Math.min(v, need)) : Math.min(v, need)) + ' / ' + (fmt ? fmt(need) : need) + '</span></div>'; }
const fmtMin = s => (s >= 60 ? Math.floor(s / 60) + 'm' : Math.floor(s) + 's');

function renderDaily() {
  const d = S.daily, avail = dailyAvailable(), cur = d.next % 7;
  let h = '<div class="rwDailyHead"><span>📅 Week ' + (d.week || 1) + '</span><span>🔥 Streak: ' + (d.streak || 0) + '</span><span>🌞 Days played: ' + (d.days || 0) + '</span></div><div class="rwDays">';
  DAILY.forEach((x, i) => {
    const claimed = i < cur || (!avail && i === (cur + 6) % 7 && d.last);
    const today = avail && i === cur;
    h += '<div class="rwDay' + (claimed ? ' got' : '') + (today ? ' today' : '') + (i === 6 ? ' grand' : '') + '"><div class="rwDayN">Day ' + x.day + '</div><div class="rwDayIco">' + x.ico + '</div><div class="rwDayName">' + x.name + '</div><div class="rwDayRew">' + rewardText(x) + '</div>' +
      (claimed ? '<div class="rwDayTag">✅ Got it!</div>' : today ? '<button class="rwClaim" data-daily="1">🎁 Claim!</button>' : '<div class="rwDayTag soon">🔒 Soon</div>') + '</div>';
  });
  h += '</div><div class="rwNote">💛 Miss a day? No problem! Your next gift is waiting for you.</div>';
  return h;
}
function renderPlay() {
  let h = '';
  for (const [cid, label] of CATS) {
    h += '<div class="rwCat">' + label + '</div><div class="rwGrid">';
    for (const m of PLAY.filter(x => x.cat === cid)) {
      const v = statVal(m.stat), done = !!S.claimed[m.id];
      const fmt = m.stat === 'time' ? fmtMin : null;
      h += '<div class="rwItem' + (done ? ' got' : '') + '"><div class="rwIco">' + m.ico + '</div><div class="rwInfo"><div class="rwName">' + m.name + '</div>' + bar(v, m.need, fmt) + '<div class="rwRew">🎁 ' + rewardText(m) + '</div></div><div class="rwState">' + (done ? '✅' : '⏳') + '</div></div>';
    }
    h += '</div>';
  }
  return h;
}
function wearRow(kind, none) {
  const list = S.unlocks.filter(u => u.startsWith(kind + ':'));
  if (!list.length) return '';
  const cur = kind === 'trail' ? S.trail : S.title;
  let h = '<div class="rwWear"><span class="rwWearL">' + (kind === 'trail' ? '🌈 Trails' : '🏅 Titles') + '</span><button class="rwW' + (cur === 'none' ? ' sel' : '') + '" data-wear="' + kind + ':none">🚫</button>';
  for (const u of list) h += '<button class="rwW' + (cur === u ? ' sel' : '') + '" data-wear="' + u + '">' + ITEMS[u].ico + ' <small>' + ITEMS[u].name + '</small></button>';
  return h + '</div>';
}
function renderGrass() {
  const list = grassList(), N = list.length, n = Math.min(N, S.grass.eaten.length);
  const all = N > 0 && n >= N;
  let h = '<div class="rwGrassTop"><div class="rwGrassBig">🌿</div><div class="rwGrassInfo"><div class="rwGrassT">Grass Eaten: ' + n + ' / ' + N + '</div>' + bar(n, N) + '<div class="rwGrassSub">Find the tall grass patches with yellow rings all around Purrvale and nibble them!</div></div></div>';
  h += '<div class="rwPrize' + (S.grass.cyclesDone ? ' got' : '') + '"><div class="rwPrizeIco">🍀</div><div class="rwInfo"><div class="rwName">Meadow Master Prize</div><div class="rwRew">🎁 🪙 150 &nbsp; 🍀 Clover Crown (wear it!) &nbsp; 🌿 Meadow Master badge</div></div><div class="rwState">' + (S.grass.cyclesDone ? '✅' : '🔒') + '</div></div>';
  if (S.grass.cyclesDone) h += '<div class="rwWear"><button class="rwW" data-equip="clover">🍀 Wear Clover Crown</button><button class="rwW" data-equip="none">🚫 No hat</button></div>';
  if (all || S.grass.cyclesDone) h += '<div class="rwWear"><button class="rwW regrow" data-regrow="1">🌱 Regrow Grass' + (all ? '' : ' (new patches)') + '</button><span class="rwNote">Grass cycles done: ' + (S.grass.cyclesDone || 0) + ' · replays give 🪙 40</span></div>';
  h += wearRow('trail') + wearRow('title');
  return h;
}
function renderModal() {
  const body = $('rwBody'); if (!body) return;
  document.querySelectorAll('#rwModal .rwTab').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  body.innerHTML = tab === 'daily' ? renderDaily() : tab === 'play' ? renderPlay() : renderGrass();
  body.scrollTop = 0;
}
function openModal(t) { if (t) tab = t; $('rwModal').classList.remove('hidden'); renderModal(); try { A.sfxPop(); } catch (e) {} }
function closeModal() { $('rwModal').classList.add('hidden'); }

function showDailyPopup() {
  if (!dailyAvailable()) return;
  const d = DAILY[S.daily.next % 7];
  const p = $('rwDailyPop');
  p.querySelector('.dpIco').textContent = d.ico;
  p.querySelector('.dpDay').textContent = 'Day ' + d.day + ' · Week ' + (S.daily.week || 1);
  p.querySelector('.dpName').textContent = d.name;
  p.querySelector('.dpRew').textContent = rewardText(d);
  p.querySelector('.dpClaim').classList.remove('hidden'); p.querySelector('.dpGot').classList.add('hidden');
  p.classList.remove('hidden');
}
function maybeDailyPopup() {
  if (dailyPopupDone || !started) return;
  if ($('hud').classList.contains('hidden')) return;
  const tut = $('tutorial'); if (tut && !tut.classList.contains('hidden')) return;
  dailyPopupDone = true;
  if (dailyAvailable()) showDailyPopup();
}
let dailyPopupDone = false;

function buildUI() {
  const btn = document.createElement('button'); btn.id = 'btnRewards'; btn.className = 'round'; btn.setAttribute('aria-label', 'rewards'); btn.innerHTML = '🎁';
  $('topbtns').insertBefore(btn, $('btnPause'));
  btn.onclick = () => openModal();
  const wrap = document.createElement('div'); wrap.id = 'rwRoot';
  wrap.innerHTML =
    '<div id="rwTitleBadge" class="hidden"></div>' +
    '<div id="rwToast"></div><div id="rwConfetti"></div>' +
    '<div id="rwModal" class="screen hidden"><div class="rwCard">' +
      '<div class="rwHead"><div class="rwTitle">🎁 Rewards</div><div class="rwTabs"><button class="rwTab" data-tab="daily">📅 Daily</button><button class="rwTab" data-tab="play">⭐ Play</button><button class="rwTab" data-tab="grass">🌿 Grass</button></div><button id="rwClose" class="rwClose" aria-label="close">✖️</button></div>' +
      '<div id="rwBody"></div></div></div>' +
    '<div id="rwDailyPop" class="screen hidden"><div class="dpCard"><button class="dpClose" aria-label="close">✖️</button><div class="dpTop">📅 Daily Reward</div><div class="dpDay"></div><div class="dpIco"></div><div class="dpName"></div><div class="dpRew"></div>' +
      '<button class="dpClaim">🎁 Claim!</button><div class="dpGot hidden">✅ Yay! See you tomorrow!</div></div></div>' +
    '<div id="rwCelebrate" class="hidden"><div class="rcCard"><div class="rcCrown">🍀👑</div><div class="rcTitle">Meadow Master!</div><div class="rcSub"></div></div></div>';
  document.body.appendChild(wrap);
  $('rwClose').onclick = closeModal;
  $('rwModal').addEventListener('click', e => {
    const t = e.target.closest('.rwTab'); if (t) { tab = t.dataset.tab; renderModal(); try { A.sfxPop(); } catch (e2) {} return; }
    if (e.target.closest('[data-daily]')) { const d = claimDaily(); if (d) { renderModal(); toast('<span class="tIco">' + d.ico + '</span><span><b>Day ' + d.day + ' reward!</b><small>' + rewardText(d) + '</small></span>', 'big'); } return; }
    const w = e.target.closest('[data-wear]'); if (w) { const [k, id] = w.dataset.wear.split(':'); const u = id === 'none' ? 'none' : k + ':' + id; if (k === 'trail') S.trail = u; else S.title = u; persistR(); renderModal(); try { A.sfxPop(); } catch (e2) {} return; }
    const eq = e.target.closest('[data-equip]'); if (eq) { equipHat(eq.dataset.equip); try { A.sfxPop(); } catch (e2) {} return; }
    if (e.target.closest('[data-regrow]')) { regrowGrass(); return; }
  });
  const pop = $('rwDailyPop');
  pop.querySelector('.dpClose').onclick = () => pop.classList.add('hidden');
  pop.querySelector('.dpClaim').onclick = () => {
    const d = claimDaily(); if (!d) { pop.classList.add('hidden'); return; }
    pop.querySelector('.dpClaim').classList.add('hidden'); pop.querySelector('.dpGot').classList.remove('hidden');
    pop.querySelector('.dpRew').textContent = 'You got: ' + rewardText(d);
    setTimeout(() => pop.classList.add('hidden'), 1800);
  };
  $('rwCelebrate').onclick = () => $('rwCelebrate').classList.add('hidden');
}

// ---------------------------------------------------------------- per-frame tracking
let pollT = 0, saveT = 0, lastBubbles = null, wasPlaying = false;
export function rwTick(dt) {
  if (!started) return;
  const playing = A.isPlaying();
  if (playing && !document.hidden) { S.stats.time = (S.stats.time || 0) + dt; saveT += dt; }
  pollT -= dt;
  if (pollT <= 0) {
    pollT = 0.5;
    try {
      const c = A.cat.pos;
      if (playing) {
        let a = A.W.areaOf(c.x, c.z); if (A.W.inBuilding && A.W.inBuilding(c.x, c.z)) a = a + '_inside';
        addArea(a);
        if (A.inTreehouse(c.x, c.z)) { S.stats.treehouse = 1; addArea('treehouse'); }
        if (A.inSafeCorner(c.x, c.z)) S.stats.corner = 1;
        if (A.TH.musicOn) S.stats.music = 1;
        const bp = A.TH.bubblesPopped || 0; if (lastBubbles !== null && bp > lastBubbles) bump('bubbles', bp - lastBubbles); lastBubbles = bp;
        if (A.napOn()) S.stats.purr = Math.max(S.stats.purr || 0, 1);
      }
      maybeDailyPopup();
      checkMilestones();
      refreshBadge();
    } catch (e) {}
    if (saveT > 10) { saveT = 0; persistR(); }
  }
  try { updateTrail(dt); updateTitleBadge(); } catch (e) {}
}

// ---------------------------------------------------------------- init
export async function initRewards(api) {
  A = api;
  buildUI();
  while (!grassList().length) await new Promise(r => setTimeout(r, 200));
  buildWearables(); try { A.applyLook(); } catch (e) {}
  await addExtraGrass();
  // new session: if the last grass cycle was fully eaten, grow fresh grass so the world never stays bare
  const N = grassList().length;
  if (N && S.grass.eaten.length >= N) { S.grass.eaten = []; S.grass.cycle = (S.grass.cycle || 0) + 1; persistR(); applyGrassLook(); }
  started = true;
  refreshBadge();
  window.__rewards = { S: () => S, event: rwEvent, grass: rwGrassEaten, open: openModal, list: () => grassList().map((g, i) => ({ id: grassKey(g, i), x: g.x, z: g.z, eaten: !!g.rwEaten })), eatAll: () => { for (const g of grassList()) rwGrassEaten(g); }, regrow: regrowGrass, dailyAvailable, key: KEY, PLAY, DAILY };
}
