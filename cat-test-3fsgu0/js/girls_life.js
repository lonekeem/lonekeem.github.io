// Purrvale — "Alive Girls" life-sim brain for the human girl NPCs (Park Person #1 & Park Person #2).
// Strict rules:
// - ZERO player auto-movement: never touches the player cat / human role position, yaw, velocity or input.
// - Text bubbles only (floating head bubbles). NEVER speechSynthesis. Optional existing ElevenLabs park clips via the game's own player.
// - Collision-safe: freeAt + W.wallAt + water checks, A* paths from the game's catcher nav when available, stuck detection.
// - Police Station is role-only: non-police girls never enter the station interior (whole footprint kept out).

const PS_KEEP_OUT = { x0: 77.6, x1: 96.4, z0: 8.2, z1: 23.0 };   // Police Station footprint (x 78.5..95.5, z 9..22) + margin

// Real outdoor landmarks across the whole Purrvale map. kind drives which scenery lines / activities fit.
const LANDMARKS = [
  { id: 'parkGate', name: 'the park', kind: 'park', x: -2, z: -23 },
  { id: 'parkPath', name: 'the park path', kind: 'park', x: -6, z: -27.2 },
  { id: 'parkBench', name: 'the park bench', kind: 'bench', x: -14, z: -28.6 },
  { id: 'pondEdge', name: 'the pond', kind: 'water', x: -9, z: -32.2 },
  { id: 'pondWest', name: 'the pond', kind: 'water', x: -14.6, z: -38 },
  { id: 'course', name: 'the obstacle course', kind: 'play', x: 8.5, z: -30 },
  { id: 'tower', name: 'the lookout tower', kind: 'view', x: 10, z: -41.5 },
  { id: 'parkEast', name: 'the east park lawn', kind: 'park', x: 13, z: -40 },
  { id: 'sidewalkW', name: 'the sidewalk', kind: 'street', x: -30, z: -17.6 },
  { id: 'sidewalkMid', name: 'Main Street', kind: 'street', x: 14, z: -17.6 },
  { id: 'sidewalkE', name: 'Main Street', kind: 'street', x: 56, z: -17.6 },
  { id: 'sidewalkS', name: 'the south sidewalk', kind: 'street', x: -24, z: -8.6 },
  { id: 'houses', name: 'the houses', kind: 'yard', x: 33.5, z: -19.8 },
  { id: 'yard1', name: 'the front yards', kind: 'yard', x: 27, z: -20.5 },
  { id: 'yard2', name: 'the front yards', kind: 'yard', x: 46, z: -20.5 },
  { id: 'townSquare', name: 'the town square', kind: 'town', lit: true, x: 93, z: -40 },
  { id: 'townBench', name: 'a town bench', kind: 'bench', lit: true, x: 86, z: -40 },
  { id: 'shops', name: 'the shops', kind: 'shop', lit: true, x: 86, z: -58.5 },
  { id: 'bakery', name: 'the bakery', kind: 'shop', lit: true, x: 100.5, z: -56.5 },
  { id: 'townNorth', name: 'the north trail', kind: 'trail', x: 93, z: -84 },
  { id: 'meadowBench', name: 'the meadow', kind: 'garden', x: 4, z: -61 },
  { id: 'meadow', name: 'the meadow flowers', kind: 'garden', x: 12, z: -74 },
  { id: 'meadowEast', name: 'the meadow bench', kind: 'bench', x: 24, z: -87 },
  { id: 'meadowWest', name: 'the meadow bench', kind: 'bench', x: -10, z: -79 },
  { id: 'lakeShore', name: 'the lake', kind: 'water', x: 0, z: -106 },
  { id: 'camp', name: 'the campsite', kind: 'camp', x: -53, z: -40 },
  { id: 'woodsTrail', name: 'the woods trail', kind: 'trail', x: -34, z: -60 },
  { id: 'woodsDeep', name: 'the deep woods', kind: 'trail', x: -70, z: -78 },
  { id: 'catTown', name: 'Cat Town', kind: 'yard', x: -98, z: -99 },
  { id: 'treehouseYard', name: 'the tree house yard', kind: 'yard', x: -111, z: -104 },
  { id: 'mansionYard', name: 'the mansion garden', kind: 'garden', x: -93.5, z: -108 },
  { id: 'policeFront', name: 'the Police Station', kind: 'police', x: 87, z: 5.6 },
];

const PERSONAS = [
  { key: 'explorer', label: 'curious explorer', walk: 1.25, jog: 0.35, likes: ['trail', 'view', 'yard', 'camp'], hangout: 0.12, scenery: 0.35, petFan: 0.6 },
  { key: 'cozy', label: 'cozy park lover', walk: 1.0, jog: 0.08, likes: ['park', 'bench', 'water', 'garden'], hangout: 0.42, scenery: 0.5, petFan: 0.55 },
  { key: 'petfan', label: 'playful pet fan', walk: 1.15, jog: 0.25, likes: ['park', 'play', 'yard'], hangout: 0.2, scenery: 0.3, petFan: 0.95 },
  { key: 'chatty', label: 'friendly chatterbox', walk: 1.08, jog: 0.15, likes: ['street', 'town', 'shop'], hangout: 0.25, scenery: 0.3, petFan: 0.6 },
];

const LINES = {
  arrive: [['👀', "Let's see what's here!"], ['🌼', 'Ooh, what a nice spot!'], ['🚶‍♀️', 'Where to next?']],
  bakeryGo: [['🥐', "Let's see what's by the bakery!"], ['🛍️', "Maybe I'll peek at the shops!"]],
  sceneryWater: [['💧', 'The pond looks so pretty today!'], ['🦆', 'So calm by the water!'], ['✨', 'Sparkly water!']],
  sceneryGarden: [['🌸', 'These flowers are lovely!'], ['🦋', 'Look at the pretty flowers!']],
  sceneryShop: [['🥐', 'Something smells yummy!'], ['🛍️', 'Cute things in the window!']],
  scenerySky: [['☁️', 'What a pretty sky!'], ['🌤️', 'Lovely day for a walk!']],
  sceneryNight: [['🌙', 'The lights look so cozy!'], ['⭐', 'So many stars tonight!']],
  sceneryPolice: [['🚓', "That's the Police Station!"], ['👮', 'The officers work so hard!']],
  sceneryView: [['🏞️', 'What a great view!'], ['👀', 'I can see so far!']],
  hangout: [['😌', 'Nice place to relax.'], ['👀', 'People-watching is fun!'], ['🪑', 'Time for a little rest.']],
  playerCat: [['👋', 'Hi there, little buddy!'], ['💖', 'Hello, sweet kitty!'], ['🐾', 'Hi, cutie!']],
  playerHuman: [['👋', 'Hi there, officer!'], ['😊', 'Hello! Have a nice day!']],
  playerFast: [['💨', 'Ooh, that kitty is super fast!'], ['😲', 'Zoom zoom!'], ['🏃‍♀️', 'Look at Luna go!']],
  jump: [['🤸', 'Whoa, nice jump!'], ['⭐', 'What a big jump!'], ['👏', 'Yay, great jump!']],
  pet: [['🐾', 'Aww, look at the kitty!'], ['💖', 'So fluffy!'], ['🐶', 'What a happy pup!'], ['🐱', 'Hi, little friend!']],
  chase: [['👀', 'Ooh, a chase! Go, go!'], ['😮', 'So exciting!']],
  yarn: [['🧶', 'Ooh, yarn!'], ['🎈', 'Fun toy!']],
  robo: [['🤖', 'Whoa, a big Robo-Vac!'], ['😲', 'Look at that robot!']],
  policeCar: [['🚓', "That's a cool police car!"], ['🚨', 'Beep beep, police car!']],
  van: [['🚐', 'Here comes the van!'], ['👋', 'Beep beep!']],
  truck: [['🚚', 'A big truck!'], ['👋', 'Vroom vroom!']],
  waveGirl: [['👋', 'Hi, friend!'], ['😊', 'Hey there!']],
  chatA: [['👋', 'Hi! How is your day?'], ['😊', 'Lovely walk today!'], ['🐾', 'Seen any cute kitties?']],
  chatB: [['💖', 'So nice! See you later!'], ['✨', 'Yes, beautiful day!'], ['👋', 'Bye, have fun!']],
};

const VOICE = {
  park1: { cat: ['cat1', 'cat2', 'cat3'], npcCat: ['cat4', 'cat2'], pup: ['pup1', 'pup2'], chat: ['chat1', 'chat2', 'chat3'], day: 'day', dusk: 'dusk', night: 'night' },
  park2: { cat: ['cat1', 'cat2', 'cat3'], npcCat: ['cat4', 'cat2'], pup: ['pup1', 'pup2'], chat: ['chat1', 'chat2', 'chat3'], day: 'day', dusk: 'dusk', night: 'night' },
};

const pick = a => a[(Math.random() * a.length) | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function normAngle(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
function lerpAngle(cur, target, k) { return cur + normAngle(target - cur) * clamp(k, 0, 1); }
const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

export function createGirlsLife(ctx) {
  const { THREE, getCat, getNpcs, W, ROAM, PARKV, yarn, headBubble, spawnHeart, dayInfo, groundY, freeAt, personAnim, personUpdate, mumble, playVoiceClip } = ctx;

  const stats = { states: {}, bubbles: 0, chats: 0, unstuck: 0, replans: 0, arrives: 0, observes: 0, vehicleSteps: 0, voice: 0, maxStuck: 0, errors: 0 };
  const count = (k) => { stats.states[k] = (stats.states[k] || 0) + 1; };
  let globalBubbleCd = 0, globalVoiceCd = 0, clock = 0;
  const vehPrev = new Map();

  // ---------- walkability ----------
  function blocked(x, z, r = 0.36) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return true;
    if (x > PS_KEEP_OUT.x0 && x < PS_KEEP_OUT.x1 && z > PS_KEEP_OUT.z0 && z < PS_KEEP_OUT.z1) return true;
    try { if (freeAt && !freeAt(x, z, r)) return true; } catch (e) {}
    try { if (W.wallAt && W.wallAt(x, z, 0.3)) return true; } catch (e) {}
    try { if (W.waterAt && W.waterAt(x, z)) return true; } catch (e) {}
    try { if (W.inHome && W.inHome(x, z)) return true; } catch (e) {}
    try { if (W.inBuilding && W.inBuilding(x, z)) return true; } catch (e) {}
    return false;
  }
  function clearLine(x0, z0, x1, z1) {
    const d = dist(x0, z0, x1, z1), n = Math.max(1, Math.ceil(d / 0.3));
    for (let s = 1; s <= n; s++) if (blocked(x0 + (x1 - x0) * s / n, z0 + (z1 - z0) * s / n)) return false;
    return true;
  }
  function snapFree(x, z, maxR = 6) {
    if (!blocked(x, z)) return { x, z };
    for (let r = 0.8; r <= maxR; r += 0.8) for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2 + r, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (!blocked(px, pz)) return { x: px, z: pz };
    }
    return null;
  }
  function planPath(L, tx, tz) {
    L.path = []; L.pi = 0;
    let nav = null;
    try { nav = window.__acts && typeof window.__acts.catcherNav === 'function' ? window.__acts.catcherNav() : null; } catch (e) { nav = null; }
    if (nav && typeof nav.findPath === 'function' && !clearLine(L.x, L.z, tx, tz)) {
      try {
        const res = nav.findPath(L.x, L.z, tx, tz, false, 6000);
        if (res && res.pts && res.pts.length) {
          // keep only points that are safe for a girl (nav may route through water / police station)
          L.path = res.pts.filter(p => !blocked(p[0], p[1], 0.3)).map(p => ({ x: p[0], z: p[1] }));
          if (res.reached && !blocked(tx, tz)) { const last = L.path[L.path.length - 1]; if (!last || dist(last.x, last.z, tx, tz) > 0.3) L.path.push({ x: tx, z: tz }); }
        }
      } catch (e) { L.path = []; }
    }
    if (!L.path.length) L.path = [{ x: tx, z: tz }];
    L.goal = { x: tx, z: tz };
  }

  // ---------- bubbles / voice (text only; never speechSynthesis) ----------
  function bubble(v, line, secs = 2.6, force = false) {
    if (!line) return false;
    const L = v.life;
    if (!force && (L.bubbleCd > 0 || globalBubbleCd > 0)) return false;
    const cat = getCat();
    if (cat && cat.pos && dist(v.x, v.z, cat.pos.x, cat.pos.z) > 24) return false;
    try { headBubble(v, line[0], line[1], secs, { kind: 'npc', yOff: 2.15 }); } catch (e) { return false; }
    L.bubbleCd = 7 + Math.random() * 4; globalBubbleCd = 1.6;
    stats.bubbles++;
    return true;
  }
  function voice(v, key, kind) {
    if (typeof playVoiceClip !== 'function' || globalVoiceCd > 0 || v.life.voiceCd > 0) return false;
    const cat = getCat();
    if (!cat || !cat.pos || dist(v.x, v.z, cat.pos.x, cat.pos.z) > 9.5) return false;
    const V = VOICE[key]; if (!V) return false;
    const c = V[kind]; const clip = Array.isArray(c) ? pick(c) : c; if (!clip) return false;
    try { const el = playVoiceClip('voice/npc/' + key + '/' + clip + '.mp3'); if (!el) return false; } catch (e) { return false; }
    globalVoiceCd = 7; v.life.voiceCd = 24 + Math.random() * 10; stats.voice++;
    return true;
  }
  const voiceKey = v => (PARKV.list.indexOf(v) % 2 === 1 ? 'park2' : 'park1');

  // ---------- setup ----------
  function ensure(v, i) {
    if (v.life) return v.life;
    const persona = PERSONAS[i === 0 ? 0 : i === 1 ? 1 : (i % PERSONAS.length)];
    const L = v.life = {
      persona, state: 'explore', t: 0, dur: 0, path: [], pi: 0, goal: null, dest: null, lastDest: null,
      look: null, lookSweep: 0, anim: 'idle', lean: 0, bounce: 0, wave: false, jog: false,
      bubbleCd: 2 + i * 3, voiceCd: 5 + i * 6, observeCd: 2 + i * 2, chatCd: 8 + i * 5, petCd: 3, reactCd: 0,
      stuckT: 0, progX: v.x, progZ: v.z, progT: 0, side: i % 2 ? 1 : -1, detour: null, chatWith: null, speed: 0,
      visits: {}, travel: 0, seenAreas: new Set(),
    };
    // start by heading somewhere new instead of the old tiny loop
    startExplore(v, true);
    return L;
  }

  // ---------- destinations ----------
  function chooseDest(v) {
    const L = v.life, P = L.persona;
    let di = { night: 0 }; try { di = dayInfo(); } catch (e) {}
    const others = PARKV.list.filter(o => o !== v && o.life && o.life.dest).map(o => o.life.dest.id);
    const cands = [];
    for (const lm of LANDMARKS) {
      if (L.lastDest && lm.id === L.lastDest.id) continue;
      const d = dist(v.x, v.z, lm.x, lm.z);
      if (d < 7) continue;
      let w = 1;
      if (P.likes.includes(lm.kind)) w *= 2.2;
      if (others.includes(lm.id)) w *= 0.15;               // girls spread out instead of clumping
      if (d > 25) w *= P.key === 'explorer' ? 1.8 : P.key === 'cozy' ? 0.7 : 1.1;
      if (d > 90 && P.key !== 'explorer') w *= 0.5;
      if (di.night > 0.45) w *= lm.lit || lm.kind === 'street' ? 2.4 : 0.6;   // cozy lit places at night
      w *= 1 / (1 + (L.visits[lm.id] || 0) * 0.6);
      cands.push([lm, w]);
    }
    let tot = cands.reduce((s, c) => s + c[1], 0), r = Math.random() * tot;
    for (const [lm, w] of cands) { r -= w; if (r <= 0) return lm; }
    return cands.length ? cands[cands.length - 1][0] : LANDMARKS[0];
  }
  function startExplore(v, first = false) {
    const L = v.life;
    for (let tries = 0; tries < 4; tries++) {
      const lm = chooseDest(v);
      const spot = snapFree(lm.x + (Math.random() - 0.5) * 2.2, lm.z + (Math.random() - 0.5) * 2.2);
      if (!spot) continue;
      L.lastDest = L.dest; L.dest = lm;
      planPath(L, spot.x, spot.z);
      L.state = 'explore'; L.t = 0; L.dur = 75; L.look = null;
      L.jog = Math.random() < L.persona.jog;
      L.tripT = 0;
      if (!first && Math.random() < 0.45) {
        if (lm.kind === 'shop') bubble(v, pick(LINES.bakeryGo));
        else bubble(v, ['🚶‍♀️', "Let's go to " + lm.name + '!']);
      }
      count('explore');
      return;
    }
    L.state = 'scenery'; L.t = 0; L.dur = 3;
  }

  // ---------- observation scanning ----------
  function vehicles() {
    const out = [];
    const add = (kind, o) => { if (!o) return; const x = o.x != null ? o.x : o.obj && o.obj.position ? o.obj.position.x : o.position && o.position.x; const z = o.z != null ? o.z : o.obj && o.obj.position ? o.obj.position.z : o.position && o.position.z; if (Number.isFinite(x) && Number.isFinite(z)) out.push({ kind, key: kind + out.length, x, z, ref: o }); };
    try { const V = window.__acts && window.__acts.VAN_PATROL; if (V && V.made !== false) add('van', V); } catch (e) {}
    try { const POL = window.__pol; if (POL && POL.car) add('policeCar', POL.car); if (POL && POL.remoteCar) add('policeCar', POL.remoteCar); } catch (e) {}
    try { const PC = window.__pc; if (PC && PC.vehicles) for (const k of Object.keys(PC.vehicles)) add(k === 'truck' ? 'truck' : 'van', PC.vehicles[k]); } catch (e) {}
    return out;
  }
  function scan(v) {
    const cat = getCat();
    const found = [];
    const addS = (type, x, z, score, extra) => { const d = dist(v.x, v.z, x, z); if (d < (extra && extra.range || 11)) found.push({ type, x, z, d, score: score * (1 - d / ((extra && extra.range) || 11) * 0.5), ...(extra || {}) }); };
    // player (cat, catcher or police)
    if (cat && cat.pos) {
      let human = false; try { human = !!((window.__pc && window.__pc.on) || (window.__pol && window.__pol.on)); } catch (e) {}
      const airborne = !cat.grounded && cat.pos.y > 0.45;
      const sp = playerSpd;
      if (airborne) addS('jump', cat.pos.x, cat.pos.z, human ? 1 : 3.2);
      else if (!human && sp > 3.2) addS('playerFast', cat.pos.x, cat.pos.z, 2.6);
      else addS(human ? 'playerHuman' : 'playerCat', cat.pos.x, cat.pos.z, 1.3, { range: 7 });
    }
    // NPC cats & dogs
    try { for (const n of getNpcs() || []) { if (!n.model || n.acHeld) continue; addS('pet', n.pos.x, n.pos.z, 2.0, { ref: n, range: 9 }); } } catch (e) {}
    try { for (const r of (ROAM && ROAM.list) || []) { if (r.state && r.state !== 'roam' && r.state !== 'flee') continue; addS('pet', r.x, r.z, r.kind === 'dog' ? 1.9 : 1.7, { ref: r, dog: r.kind === 'dog', range: 9 }); } } catch (e) {}
    // yarn / balloon throws
    try { if (yarn && yarn.obj && yarn.obj.visible !== false && Math.hypot(yarn.vx || 0, yarn.vz || 0) > 0.8) addS('yarn', yarn.obj.position.x, yarn.obj.position.z, 2.2); } catch (e) {}
    // Robo-Vac boss
    try { const b = window.__actionPack && window.__actionPack.A && window.__actionPack.A.boss; if (b && b.alive) addS('robo', b.x, b.z, 3.0, { range: 18 }); } catch (e) {}
    // chases: a catcher close to the player
    try {
      const acts = window.__acts; const CL = acts && acts.CATCH && acts.CATCH.list;
      if (CL && cat && cat.pos) for (const c of CL) if (c.state === 'chase' && dist(c.x, c.z, v.x, v.z) < 14) { addS('chase', c.x, c.z, 2.4, { range: 14 }); break; }
    } catch (e) {}
    // vehicles (moving ones are more interesting)
    for (const ve of vehicles()) {
      const p = vehPrev.get(ve.ref); const moving = p ? dist(p.x, p.z, ve.x, ve.z) > 0.02 : false;
      addS(ve.kind, ve.x, ve.z, moving ? 2.8 : 0.8, { range: moving ? 12 : 7, ref: ve.ref, vehicle: true });
    }
    // other girls
    for (const o of PARKV.list) if (o !== v) addS('girl', o.x, o.z, 0.9, { ref: o, range: 6 });
    found.sort((a, b) => b.score - a.score);
    return found;
  }

  function beginObserve(v, s) {
    const L = v.life;
    L.state = (s.type === 'pet' && s.d < 5.5 && L.petCd <= 0 && Math.random() < L.persona.petFan) ? 'admire_pet' : 'observe';
    L.t = 0; L.dur = L.state === 'admire_pet' ? 3.2 + Math.random() * 1.5 : 2.4 + Math.random() * 1.8;
    L.subject = s; L.look = { x: s.x, z: s.z, ref: s.ref || null, type: s.type };
    L.observeCd = 6 + Math.random() * 5;
    if (L.state === 'admire_pet') L.petCd = 16 + Math.random() * 8;
    stats.observes++; count(L.state);
    const key = voiceKey(v);
    if (s.type === 'jump') bubble(v, pick(LINES.jump));
    else if (s.type === 'playerFast') bubble(v, pick(LINES.playerFast));
    else if (s.type === 'playerCat') { bubble(v, pick(LINES.playerCat)); voice(v, key, 'cat'); }
    else if (s.type === 'playerHuman') bubble(v, pick(LINES.playerHuman));
    else if (s.type === 'pet') { const ln = s.dog ? LINES.pet[2] : pick(LINES.pet.filter((_, i) => i !== 2)); bubble(v, ln); voice(v, key, s.dog ? 'pup' : 'npcCat'); }
    else if (s.type === 'chase') bubble(v, pick(LINES.chase));
    else if (s.type === 'yarn') bubble(v, pick(LINES.yarn));
    else if (s.type === 'robo') bubble(v, pick(LINES.robo));
    else if (s.vehicle) bubble(v, pick(LINES[s.type] || LINES.van));
    else if (s.type === 'girl') bubble(v, pick(LINES.waveGirl));
    if (s.type === 'playerCat' || s.type === 'girl') { try { mumble && mumble(0.04); } catch (e) {} }
  }

  function subjectPos(L) {
    const s = L.look; if (!s) return null;
    const r = s.ref;
    if (r) {
      if (r.pos) return { x: r.pos.x, z: r.pos.z };
      if (Number.isFinite(r.x) && Number.isFinite(r.z)) return { x: r.x, z: r.z };
      if (r.obj && r.obj.position) return { x: r.obj.position.x, z: r.obj.position.z };
      if (r.position) return { x: r.position.x, z: r.position.z };
    }
    if (s.type && s.type.startsWith('player')) { const c = getCat(); if (c && c.pos) return { x: c.pos.x, z: c.pos.z }; }
    return { x: s.x, z: s.z };
  }

  // ---------- movement ----------
  // Moves the girl toward (tx,tz). Returns true if she moved. Slides along obstacles. Never touches the player.
  function stepToward(v, tx, tz, sp, dt) {
    const L = v.life, cat = getCat();
    const dx = tx - v.x, dz = tz - v.z, dd = Math.hypot(dx, dz);
    if (dd < 0.05) return false;
    const step = Math.min(dd, sp * dt);
    const base = Math.atan2(dx, dz);
    const tries = [0, 0.55 * L.side, -0.55 * L.side, 1.1 * L.side, -1.1 * L.side, 1.57 * L.side, -1.57 * L.side];
    for (const off of tries) {
      const a = base + off;
      const nx = v.x + Math.sin(a) * step, nz = v.z + Math.cos(a) * step;
      if (blocked(nx, nz) || blocked((v.x + nx) / 2, (v.z + nz) / 2)) continue;
      // keep a polite distance from the player: stop & wait instead of pushing (player is never moved)
      if (cat && cat.pos && dist(nx, nz, cat.pos.x, cat.pos.z) < 0.85 && dist(nx, nz, cat.pos.x, cat.pos.z) < dist(v.x, v.z, cat.pos.x, cat.pos.z)) { L.waitingForPlayer = true; return false; }
      // don't walk through the other girl
      let hitGirl = false;
      for (const o of PARKV.list) if (o !== v && dist(nx, nz, o.x, o.z) < 0.6) hitGirl = true;
      if (hitGirl) continue;
      v.x = nx; v.z = nz; L.waitingForPlayer = false;
      L.faceYaw = Math.atan2(nx - (v.x - Math.sin(a) * step), nz - (v.z - Math.cos(a) * step));
      v.yaw = a;
      L.travel += step;
      return true;
    }
    return false;
  }

  function followPath(v, sp, dt) {
    const L = v.life;
    if (L.detour) {
      if (dist(v.x, v.z, L.detour.x, L.detour.z) < 0.4 || L.detour.t <= 0) L.detour = null;
      else { L.detour.t -= dt; return stepToward(v, L.detour.x, L.detour.z, sp, dt); }
    }
    while (L.pi < L.path.length && dist(v.x, v.z, L.path[L.pi].x, L.path[L.pi].z) < 0.45) L.pi++;
    if (L.pi >= L.path.length) return 'arrived';
    const p = L.path[L.pi];
    return stepToward(v, p.x, p.z, sp, dt) ? 'moved' : 'blocked';
  }

  function unstick(v) {
    const L = v.life;
    stats.unstuck++;
    L.stuckT = 0; L.side = -L.side;
    // 1) try a short clear sidestep/backstep detour
    for (let k = 0; k < 10; k++) {
      const a = Math.random() * Math.PI * 2, r = 1.6 + Math.random() * 1.6;
      const px = v.x + Math.sin(a) * r, pz = v.z + Math.cos(a) * r;
      if (!blocked(px, pz) && clearLine(v.x, v.z, px, pz)) { L.detour = { x: px, z: pz, t: 3.0 }; break; }
    }
    // 2) if stuck repeatedly or the goal is unreachable, choose a new landmark
    L.stuckCount = (L.stuckCount || 0) + 1;
    if (L.stuckCount >= 3 || !L.goal) { L.stuckCount = 0; L.detour = null; startExplore(v); return; }
    stats.replans++;
    planPath(L, L.goal.x, L.goal.z);
  }

  // ---------- state decisions ----------
  function arrive(v) {
    const L = v.life, lm = L.dest;
    stats.arrives++; L.stuckCount = 0;
    if (lm) L.visits[lm.id] = (L.visits[lm.id] || 0) + 1;
    try { if (lm) L.seenAreas.add(W.areaOf ? W.areaOf(lm.x, lm.z) : lm.id); } catch (e) {}
    const r = Math.random();
    const hang = L.persona.hangout + (lm && lm.kind === 'bench' ? 0.3 : 0);
    if (r < hang) {
      L.state = 'hangout'; L.dur = 6 + Math.random() * 6;
      if (lm && lm.kind === 'bench') bubble(v, pick(LINES.hangout));
    } else if (r < hang + L.persona.scenery + 0.15) {
      L.state = 'scenery'; L.dur = 3.2 + Math.random() * 2.5;
    } else {
      L.state = 'look'; L.dur = 2.0 + Math.random() * 1.2;
      if (Math.random() < 0.5) bubble(v, pick(LINES.arrive));
    }
    L.t = 0; L.lookSweep = 0; count(L.state);
    // face the landmark itself while looking
    if (lm) L.look = { x: lm.x, z: lm.z, type: 'landmark' };
  }
  function sceneryLine(v) {
    const L = v.life, lm = L.dest; let di = { night: 0 }; try { di = dayInfo(); } catch (e) {}
    if (di.night > 0.45) { bubble(v, pick(LINES.sceneryNight)); voice(v, voiceKey(v), 'night'); return; }
    const k = lm ? lm.kind : '';
    if (k === 'water') bubble(v, pick(LINES.sceneryWater));
    else if (k === 'garden') bubble(v, pick(LINES.sceneryGarden));
    else if (k === 'shop') bubble(v, pick(LINES.sceneryShop));
    else if (k === 'police') bubble(v, pick(LINES.sceneryPolice));
    else if (k === 'view') bubble(v, pick(LINES.sceneryView));
    else { bubble(v, pick(LINES.scenerySky)); voice(v, voiceKey(v), di.dusk > 0.45 ? 'dusk' : 'day'); }
  }

  function maybeChat(dt) {
    if (PARKV.list.length < 2) return;
    for (let i = 0; i < PARKV.list.length; i++) for (let j = i + 1; j < PARKV.list.length; j++) {
      const a = PARKV.list[i], b = PARKV.list[j];
      if (!a.life || !b.life) continue;
      if (a.life.chatCd > 0 || b.life.chatCd > 0 || a.life.state === 'chat' || b.life.state === 'chat') continue;
      const d = dist(a.x, a.z, b.x, b.z);
      if (d < 3.6 && d > 0.5) {
        for (const [g, o] of [[a, b], [b, a]]) { g.life.state = 'chat'; g.life.t = 0; g.life.dur = 4.2; g.life.chatWith = o; g.life.chatCd = 35 + Math.random() * 20; g.life.look = null; }
        bubble(a, pick(LINES.chatA), 2.4, true);
        b.life.replyIn = 2.0;
        voice(a, voiceKey(a), 'chat');
        stats.chats++; count('chat');
      }
    }
  }

  // vehicle close by -> step aside politely and watch it pass
  function vehicleCheck(v) {
    const L = v.life;
    for (const ve of vehicles()) {
      const d = dist(v.x, v.z, ve.x, ve.z);
      if (d > 4.6) continue;
      const p = vehPrev.get(ve.ref);
      const moving = p ? dist(p.x, p.z, ve.x, ve.z) > 0.015 : false;
      if (!moving) continue;
      if (L.state !== 'stepaside') {
        // perpendicular to the line from vehicle to girl
        const ax = v.x - ve.x, az = v.z - ve.z, l = Math.hypot(ax, az) || 1;
        let best = null;
        for (const s of [L.side, -L.side]) {
          const px = v.x + (-az / l) * s * 2.0 + (ax / l) * 0.6, pz = v.z + (ax / l) * s * 2.0 + (az / l) * 0.6;
          if (!blocked(px, pz) && clearLine(v.x, v.z, px, pz)) { best = { x: px, z: pz }; break; }
        }
        L.state = 'stepaside'; L.t = 0; L.dur = 3.0; L.aside = best; L.look = { x: ve.x, z: ve.z, ref: ve.ref, type: ve.kind };
        stats.vehicleSteps++; count('stepaside');
        bubble(v, pick(LINES[ve.kind] || LINES.van));
      }
      return true;
    }
    return false;
  }

  // ---------- per-girl update ----------
  function updateGirl(v, i, dt, todSpeed) {
    const L = ensure(v, i), P = L.persona;
    L.t += dt;
    for (const k of ['bubbleCd', 'voiceCd', 'observeCd', 'chatCd', 'petCd', 'reactCd']) L[k] = Math.max(0, (L[k] || 0) - dt);
    let moving = false, sp = P.walk * todSpeed * (L.jog && L.state === 'explore' ? 1.55 : 1);
    L.wave = false; L.lean = 0; L.bounce = 0; L.anim = 'idle';

    // safety: never inside the police station / inside a wall
    if (blocked(v.x, v.z, 0.25)) { const s = snapFree(v.x, v.z, 8); if (s) { v.x = s.x; v.z = s.z; startExplore(v, true); } }

    if (L.state !== 'stepaside') vehicleCheck(v);

    switch (L.state) {
      case 'explore': {
        const r = followPath(v, sp, dt);
        if (r === 'arrived') { arrive(v); break; }
        moving = r === 'moved';
        L.anim = moving ? (L.jog ? 'run' : 'walk') : 'idle';
        // stuck detection (progress over 1.5 s windows)
        L.progT += dt;
        if (L.progT >= 1.5) {
          const prog = dist(v.x, v.z, L.progX, L.progZ);
          if (prog < 0.35 && !L.waitingForPlayer) { L.stuckT += L.progT; stats.maxStuck = Math.max(stats.maxStuck, L.stuckT); unstick(v); }
          else L.stuckT = 0;
          L.progX = v.x; L.progZ = v.z; L.progT = 0;
        }
        if (L.waitingForPlayer) { L.anim = 'idle'; if (L.reactCd <= 0) { const c = getCat(); if (c) L.look = { x: c.pos.x, z: c.pos.z, type: 'playerCat' }; } }
        else if (moving) L.look = null;
        if (L.t > L.dur) startExplore(v);   // trip took too long: pick somewhere else
        // glance at interesting things while walking (slow down handled by observe state)
        if (L.observeCd <= 0) {
          const s = scan(v)[0];
          if (s && s.score > 1.2 && s.type !== 'girl') beginObserve(v, s);
          else L.observeCd = 1.5;
        }
        break;
      }
      case 'observe': case 'admire_pet': {
        const sp2 = subjectPos(L);
        if (sp2) L.look = { ...(L.look || {}), x: sp2.x, z: sp2.z };
        const type = L.look && L.look.type;
        if (L.state === 'admire_pet') { L.lean = 1; L.anim = 'sneak'; }
        else if (type === 'jump') { L.bounce = 1; L.wave = L.t > 0.6; }
        else if (type === 'playerCat' || type === 'playerHuman' || type === 'girl') L.wave = L.t < 1.8;
        else if (type === 'playerFast' || type === 'chase' || type === 'robo') L.bounce = L.t < 1.2 ? 0.6 : 0;
        if (L.t > L.dur) resume(v);
        break;
      }
      case 'chat': {
        const o = L.chatWith;
        if (o) L.look = { x: o.x, z: o.z, type: 'chat' };
        L.wave = L.t < 1.4 || (L.replyIn == null && L.t > 2.0 && L.t < 3.2);
        if (L.replyIn != null) { L.replyIn -= dt; if (L.replyIn <= 0) { L.replyIn = null; bubble(v, pick(LINES.chatB), 2.2, true); voice(v, voiceKey(v), 'chat'); } }
        if (!o || L.t > L.dur) { L.chatWith = null; L.replyIn = undefined; resume(v, true); }
        break;
      }
      case 'hangout': {
        // relax: slow look around, occasional people-watching glance at whoever is nearby
        L.lookSweep += dt;
        if (L.observeCd <= 0) { const s = scan(v)[0]; if (s && s.score > 1.3) { beginObserve(v, s); break; } L.observeCd = 2; }
        if (L.t > L.dur) startExplore(v);
        break;
      }
      case 'scenery': case 'look': {
        L.lookSweep += dt;
        if (L.state === 'scenery' && !L.saidScenery) { L.saidScenery = true; sceneryLine(v); }
        if (L.observeCd <= 0) { const s = scan(v)[0]; if (s && s.score > 1.6 && s.type !== 'girl') { beginObserve(v, s); break; } L.observeCd = 1.5; }
        if (L.t > L.dur) { L.saidScenery = false; startExplore(v); }
        break;
      }
      case 'stepaside': {
        if (L.aside && L.t < 1.6 && dist(v.x, v.z, L.aside.x, L.aside.z) > 0.3) { moving = stepToward(v, L.aside.x, L.aside.z, 1.3, dt); L.anim = moving ? 'walk' : 'idle'; }
        const lp = subjectPos(L); if (lp) L.look = { ...(L.look || {}), x: lp.x, z: lp.z };
        L.wave = L.t > 1.2 && L.t < 2.4;
        if (L.t > L.dur) { L.aside = null; resume(v); }
        break;
      }
      default: startExplore(v);
    }

    // facing: look target first, otherwise walking direction
    let wantYaw = v.yaw;
    const sweeping = L.state === 'look' || L.state === 'scenery' || L.state === 'hangout';
    if (L.look && !sweeping && (L.state !== 'explore' || L.waitingForPlayer)) {
      wantYaw = Math.atan2(L.look.x - v.x, L.look.z - v.z);
    } else if (sweeping && L.look) {
      wantYaw = Math.atan2(L.look.x - v.x, L.look.z - v.z) + Math.sin(L.lookSweep * 1.6) * 0.75;   // curious left/right head/body turns
    }
    if ((L.state === 'look' || L.state === 'scenery' || L.state === 'hangout') && !L.look) wantYaw = v.yaw + Math.sin(L.lookSweep * 1.6) * 0.02;
    v.yaw = wantYaw;

    // apply to the 3D mesh
    const gy = groundY ? groundY(v.x, v.z) : 0;
    v.P.root.position.set(v.x, gy, v.z);
    const turnRate = L.state === 'explore' && moving ? 6 : 4.2;
    v.P.root.rotation.y = lerpAngle(v.P.root.rotation.y, wantYaw, dt * turnRate);
    const m = v.P.model;
    if (m) {
      const targetLean = L.lean ? 0.42 : 0;
      m.rotation.x += (targetLean - m.rotation.x) * clamp(dt * 5, 0, 1);
      const sq = L.lean ? 0.9 : 1;
      m.scale.y += (sq * (m.userData.baseSY || (m.userData.baseSY = m.scale.y)) - m.scale.y) * clamp(dt * 5, 0, 1);
      m.position.y = (m.userData.baseY ?? (m.userData.baseY = m.position.y)) + (L.bounce ? Math.abs(Math.sin(L.t * 9)) * 0.16 * L.bounce : 0) + (L.state === 'hangout' ? 0 : 0);
    }
    const w = v.P.actions && v.P.actions.wave;
    if (w && !w.userData_once && typeof w.setLoop === 'function') { w.setLoop(THREE.LoopOnce, 1); w.clampWhenFinished = true; w.userData_once = true; }
    let anim = L.anim;
    if (L.wave && v.P.actions && v.P.actions.wave) anim = 'wave';
    else if (L.wave) anim = 'idle';
    if (L.lean && !(v.P.actions && v.P.actions.sneak)) anim = 'idle';
    if (anim === 'run' && !(v.P.actions && v.P.actions.run)) anim = 'walk';
    try { personAnim(v.P, anim); personUpdate(v.P, dt, moving); } catch (e) {}
    if (L.lean && m && !(v.P.mixer)) m.scale.y *= 0.85;
  }

  function resume(v, away = false) {
    const L = v.life;
    L.look = null; L.saidScenery = false;
    if (!away && L.goal && L.pi < L.path.length && L.state !== 'chat' && Math.random() < 0.7) { L.state = 'explore'; L.t = Math.min(L.t, 30); return; }
    startExplore(v);
  }

  // player speed estimate (read-only)
  let pcx = null, pcz = null, playerSpd = 0;
  function update(dt) {
    if (!PARKV || !PARKV.made) return;
    dt = clamp(dt || 0, 0, 0.1);
    clock += dt;
    globalBubbleCd = Math.max(0, globalBubbleCd - dt); globalVoiceCd = Math.max(0, globalVoiceCd - dt);
    const cat = getCat();
    if (cat && cat.pos) {
      if (pcx != null && dt > 0) { const s = dist(cat.pos.x, cat.pos.z, pcx, pcz) / dt; playerSpd = playerSpd * 0.8 + s * 0.2; }
      pcx = cat.pos.x; pcz = cat.pos.z;
    }
    const away = W.isAway();
    let di = { night: 0, dusk: 0 }; try { di = dayInfo(); } catch (e) {}
    const todSpeed = di.night > 0.4 ? 0.82 : di.dusk > 0.4 ? 0.92 : 1.0;
    if (away) maybeChat(dt);
    PARKV.list.forEach((v, i) => {
      v.P.root.visible = away;
      if (!away) return;
      try { updateGirl(v, i, dt, todSpeed); } catch (e) { stats.errors++; if (stats.errors < 3) console.warn('girls life', e); }
    });
    // remember vehicle positions for movement detection
    for (const ve of vehicles()) vehPrev.set(ve.ref, { x: ve.x, z: ve.z });
  }

  function debug() {
    return {
      stats,
      girls: PARKV.list.map((v, i) => v.life ? {
        i, slot: v.P && v.P.slot, persona: v.life.persona.key, state: v.life.state, dest: v.life.dest && v.life.dest.id,
        pos: [+v.x.toFixed(2), +v.z.toFixed(2)], pathLeft: v.life.path.length - v.life.pi, travel: +v.life.travel.toFixed(1),
        areas: [...v.life.seenAreas], blockedHere: blocked(v.x, v.z, 0.25),
        inPolice: v.x > PS_KEEP_OUT.x0 && v.x < PS_KEEP_OUT.x1 && v.z > PS_KEEP_OUT.z0 && v.z < PS_KEEP_OUT.z1,
      } : { i, life: null }),
    };
  }

  const api = { update, debug, blocked, LANDMARKS };
  try { window.__girlsLife = api; } catch (e) {}
  return api;
}
