// Purrvale — "Minds of Their Own": autonomous life-sim brain for ALL the other sims.
// Covers: roaming NPC pets (Kitten, Puppy, Ginger Tabby, Tuxedo, Snowball, Biscuit, Cocoa), Miso the cat, Rex the dog,
// the baker, and the friendly Town Police officers (patrol stays intact; they just become more observant).
// The park girls run their own brain in girls_life.js; the sister cats already have their own life AI in npc_life.js.
// Strict rules:
// - ZERO player auto-movement: never touches the player position, yaw, velocity or input. Sims never push the player.
// - Text bubbles only (floating head bubbles). NEVER speechSynthesis.
// - Pets keep their gameplay states: fleeing catchers, carried, caged, held, rescued-exit are never overridden.
// - Police Station is role-only: non-police sims never go inside the station footprint.

const PS_KEEP_OUT = { x0: 77.6, x1: 96.4, z0: 8.2, z1: 23.0 };

const LANDMARKS = [
  { id: 'parkGate', name: 'the park', kind: 'park', x: -2, z: -23 },
  { id: 'parkPath', name: 'the park path', kind: 'park', x: -6, z: -27.2 },
  { id: 'pondEdge', name: 'the pond', kind: 'water', x: -9, z: -32.2 },
  { id: 'course', name: 'the obstacle course', kind: 'play', x: 8.5, z: -30 },
  { id: 'tower', name: 'the lookout tower', kind: 'view', x: 10, z: -41.5 },
  { id: 'parkEast', name: 'the east park lawn', kind: 'park', x: 13, z: -40 },
  { id: 'sidewalkW', name: 'the sidewalk', kind: 'street', x: -30, z: -17.6 },
  { id: 'sidewalkMid', name: 'Main Street', kind: 'street', x: 14, z: -17.6 },
  { id: 'sidewalkE', name: 'Main Street', kind: 'street', x: 56, z: -17.6 },
  { id: 'sidewalkS', name: 'the sidewalk', kind: 'street', x: -24, z: -8.6 },
  { id: 'houses', name: 'the houses', kind: 'yard', x: 33.5, z: -19.8 },
  { id: 'yard2', name: 'the front yards', kind: 'yard', x: 46, z: -20.5 },
  { id: 'townSquare', name: 'the town square', kind: 'town', lit: true, x: 93, z: -40 },
  { id: 'shops', name: 'the shops', kind: 'shop', lit: true, x: 86, z: -58.5 },
  { id: 'bakery', name: 'the bakery', kind: 'shop', lit: true, x: 100.5, z: -56.5 },
  { id: 'townNorth', name: 'the north trail', kind: 'trail', x: 93, z: -84 },
  { id: 'meadow', name: 'the meadow', kind: 'garden', x: 12, z: -74 },
  { id: 'meadowEast', name: 'the meadow', kind: 'garden', x: 24, z: -87 },
  { id: 'meadowWest', name: 'the meadow', kind: 'garden', x: -10, z: -79 },
  { id: 'lakeShore', name: 'the lake', kind: 'water', x: 0, z: -106 },
  { id: 'camp', name: 'the campsite', kind: 'camp', x: -53, z: -40 },
  { id: 'woodsTrail', name: 'the woods trail', kind: 'trail', x: -34, z: -60 },
  { id: 'woodsDeep', name: 'the woods', kind: 'trail', x: -70, z: -78 },
  { id: 'catTown', name: 'Cat Town', kind: 'yard', x: -98, z: -99 },
  { id: 'treehouseYard', name: 'the tree house yard', kind: 'yard', x: -111, z: -104 },
  { id: 'mansionYard', name: 'the mansion garden', kind: 'garden', x: -93.5, z: -108 },
];

// Each sim gets its own personality: walking tempo, curiosity (chance to stop & watch), restfulness, playfulness, favourite places.
const PET_PERSONAS = {
  kitten:      { key: 'playful kitten', walk: 1.15, curious: 0.8, rest: 0.15, play: 0.8, far: 0.5, likes: ['park', 'play', 'yard'] },
  puppy:       { key: 'bouncy puppy', walk: 1.3, curious: 0.75, rest: 0.1, play: 0.95, far: 0.6, likes: ['park', 'street', 'play'] },
  gingerTabby: { key: 'bold explorer', walk: 1.2, curious: 0.6, rest: 0.2, play: 0.6, far: 0.9, likes: ['trail', 'camp', 'yard'] },
  tuxedo:      { key: 'classy stroller', walk: 0.95, curious: 0.55, rest: 0.35, play: 0.4, far: 0.5, likes: ['town', 'shop', 'street'] },
  snowball:    { key: 'shy dreamer', walk: 0.9, curious: 0.7, rest: 0.45, play: 0.35, far: 0.4, likes: ['garden', 'water', 'park'] },
  biscuitPup:  { key: 'snack sniffer', walk: 1.05, curious: 0.85, rest: 0.25, play: 0.7, far: 0.5, likes: ['shop', 'garden', 'street'] },
  cocoaPup:    { key: 'town wanderer', walk: 1.1, curious: 0.65, rest: 0.2, play: 0.75, far: 0.7, likes: ['town', 'street', 'trail'] },
  miso:        { key: 'curious kitty', walk: 0.95, curious: 0.85, rest: 0.35, play: 0.6, far: 0.7, likes: ['yard', 'garden', 'park'] },
  rex:         { key: 'loyal explorer dog', walk: 1.25, curious: 0.7, rest: 0.2, play: 0.85, far: 0.85, likes: ['trail', 'park', 'camp'] },
};
const DEFAULT_PET = { key: 'friendly pet', walk: 1.05, curious: 0.7, rest: 0.25, play: 0.6, far: 0.5, likes: ['park'] };

const PET_LINES = {
  player: [['🐾', 'Hi friend!'], ['💖', 'Hello!'], ['😺', 'Wanna play?']],
  dog: [['🐶', 'Woof! Hi!'], ['🐾', 'Wanna play?']],
  sniff: [['👃', 'Sniff sniff...'], ['🌿', 'What is that smell?']],
  rest: [['💤', 'Nap time...'], ['😌', 'Cozy spot!']],
  play: [['🎾', 'Tag!'], ['✨', 'Zoomies!'], ['🐾', 'Play with me!']],
  water: [['💧', 'Pretty water!'], ['🐟', 'Any fishies?']],
  garden: [['🦋', 'A butterfly!'], ['🌸', 'Sniff the flowers!']],
  view: [['👀', 'I can see far!'], ['🌳', 'Nice view!']],
  jump: [['⭐', 'Whoa, nice jump!'], ['😲', 'So high!']],
  vehicle: [['😮', 'Beep beep!'], ['👀', 'Vroom!']],
  look: [['👀', '...?'], ['❓', 'What is that?']],
};
const BAKER_LINES = [['🥐', 'Fresh bread today!'], ['👋', 'Welcome to the bakery!'], ['😊', 'What a lovely day!'], ['👀', 'Oh, look at that!'], ['🐾', 'Hello, little ones!']];
const POLICE_LINES = [['👀', 'All quiet and happy!'], ['🚓', 'Keeping Purrvale safe!'], ['👋', 'Have a lovely day!'], ['🐾', 'Cute pets everywhere!'], ['😊', 'Nice day for a patrol!']];

const pick = a => a[(Math.random() * a.length) | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function normAngle(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
function lerpAngle(cur, target, k) { return cur + normAngle(target - cur) * clamp(k, 0, 1); }
const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

export function createSimsLife(ctx) {
  const { getCat, getNpcs, W, ROAM, PARKV, FOLK, headBubble, dayInfo, groundY, freeAt, playAnimOn } = ctx;
  const stats = { states: {}, bubbles: 0, socials: 0, unstuck: 0, errors: 0, humanObserves: 0 };
  const count = k => { stats.states[k] = (stats.states[k] || 0) + 1; };
  let globalBubbleCd = 0, playerSpd = 0, pcx = null, pcz = null;
  const vehPrev = new Map();

  // ---------- walkability (same rules as the girls) ----------
  function blocked(x, z, r = 0.32) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return true;
    if (x > PS_KEEP_OUT.x0 && x < PS_KEEP_OUT.x1 && z > PS_KEEP_OUT.z0 && z < PS_KEEP_OUT.z1) return true;
    try { if (freeAt && !freeAt(x, z, r)) return true; } catch (e) {}
    try { if (W.wallAt && W.wallAt(x, z, 0.28)) return true; } catch (e) {}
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
  function planPath(S, tx, tz) {
    S.path = []; S.pi = 0; S.goal = { x: tx, z: tz };
    let nav = null;
    try { nav = window.__acts && typeof window.__acts.catcherNav === 'function' ? window.__acts.catcherNav() : null; } catch (e) {}
    if (nav && typeof nav.findPath === 'function' && !clearLine(S.x, S.z, tx, tz)) {
      try {
        const res = nav.findPath(S.x, S.z, tx, tz, false, 5000);
        if (res && res.pts && res.pts.length) {
          S.path = res.pts.filter(p => !blocked(p[0], p[1], 0.28)).map(p => ({ x: p[0], z: p[1] }));
          if (res.reached && !blocked(tx, tz)) S.path.push({ x: tx, z: tz });
        }
      } catch (e) { S.path = []; }
    }
    if (!S.path.length) S.path = [{ x: tx, z: tz }];
  }

  function bubble(anchor, line, S, secs = 2.2, yOff = 1.0) {
    if (!line || !S || S.bubbleCd > 0 || globalBubbleCd > 0) return false;
    const cat = getCat();
    const ax = anchor.pos ? anchor.pos.x : anchor.x, az = anchor.pos ? anchor.pos.z : anchor.z;
    if (cat && cat.pos && dist(ax, az, cat.pos.x, cat.pos.z) > 20) return false;
    try { headBubble(anchor, line[0], line[1], secs, { kind: 'npc', yOff }); } catch (e) { return false; }
    S.bubbleCd = 9 + Math.random() * 6; globalBubbleCd = 1.4; stats.bubbles++;
    return true;
  }

  // ---------- sim registry ----------
  const sims = [];   // { kind:'roam'|'special', a?, M?, key, dog, S }
  function specialLocked(M) { return !!(M && M._prey && M._prey.state !== 'roam'); }
  function gather() {
    sims.length = 0;
    try {
      for (const a of (ROAM && ROAM.list) || []) {
        if (!a.ag || !a.ag.root) continue;
        if (a.key === (ctx.activeId ? ctx.activeId() : null)) continue;
        sims.push({ kind: 'roam', a, key: a.key, dog: a.kind === 'dog', name: a.name });
      }
    } catch (e) {}
    try { const M = window.__miso; if (M && M.ready && M.root) sims.push({ kind: 'special', M, key: 'miso', dog: false, name: 'Miso' }); } catch (e) {}
    try { const R = window.__rex; if (R && R.ready && R.root) sims.push({ kind: 'special', M: R, key: 'rex', dog: true, name: 'Rex' }); } catch (e) {}
    for (const s of sims) {
      const host = s.kind === 'roam' ? s.a : s.M;
      if (!host._mind) host._mind = { state: 'wander', t: 0, dur: 0, path: [], pi: 0, goal: null, dest: null, lastDest: null, look: null, bubbleCd: 3 + Math.random() * 6, observeCd: 2 + Math.random() * 4, socialCd: 6 + Math.random() * 8, progX: host.x, progZ: host.z, progT: 0, stuckN: 0, side: Math.random() < 0.5 ? 1 : -1, persona: PET_PERSONAS[s.key] || DEFAULT_PET, visits: {}, areas: new Set(), travel: 0, sweep: 0, hop: 0 };
      s.S = host._mind; s.host = host;
      if (s.kind === 'special' && s.S.px != null && active(s) && W.isAway()) { host.x = s.S.px; host.z = s.S.pz; }
      s.S.x = host.x; s.S.z = host.z;
    }
  }
  function active(s) {
    if (s.kind === 'roam') { const a = s.a; return a.state === 'roam' && !a.exitAC && !a.sister; }
    return !specialLocked(s.M);
  }
  function posOf(s) { return { x: s.host.x, z: s.host.z }; }

  // ---------- destinations ----------
  function chooseDest(s) {
    const S = s.S, P = S.persona; let di = { night: 0 }; try { di = dayInfo(); } catch (e) {}
    const taken = sims.filter(o => o !== s && o.S && o.S.dest).map(o => o.S.dest.id);
    const cands = [];
    for (const lm of LANDMARKS) {
      if (S.lastDest && lm.id === S.lastDest.id) continue;
      const d = dist(S.x, S.z, lm.x, lm.z);
      if (d < 6) continue;
      let w = 1;
      if (P.likes.includes(lm.kind)) w *= 2.0;
      if (taken.includes(lm.id)) w *= 0.3;
      if (d > 30) w *= 0.5 + P.far;
      if (di.night > 0.45) w *= lm.lit ? 1.8 : 1;
      w *= 1 / (1 + (S.visits[lm.id] || 0) * 0.5);
      cands.push([lm, w]);
    }
    let tot = cands.reduce((q, c) => q + c[1], 0), r = Math.random() * tot;
    for (const [lm, w] of cands) { r -= w; if (r <= 0) return lm; }
    return cands.length ? cands[0][0] : LANDMARKS[0];
  }
  function startWander(s) {
    const S = s.S;
    for (let k = 0; k < 4; k++) {
      const lm = chooseDest(s);
      const spot = snapFree(lm.x + (Math.random() - 0.5) * 2.4, lm.z + (Math.random() - 0.5) * 2.4);
      if (!spot) continue;
      S.lastDest = S.dest; S.dest = lm;
      planPath(S, spot.x, spot.z);
      S.state = 'wander'; S.t = 0; S.dur = 90; S.look = null; S.stuckN = 0;
      S.run = Math.random() < S.persona.play * 0.3;
      count('wander');
      return;
    }
    S.state = 'look'; S.t = 0; S.dur = 2.5;
  }

  // ---------- observation ----------
  function vehicles() {
    const out = [];
    const add = (kind, o) => { if (o && Number.isFinite(o.x) && Number.isFinite(o.z)) out.push({ kind, x: o.x, z: o.z, ref: o }); };
    try { const V = window.__acts && window.__acts.VAN_PATROL; if (V) add('van', V); } catch (e) {}
    try { const POL = window.__pol; if (POL && POL.car) add('policeCar', POL.car); } catch (e) {}
    try { const PC = window.__pc; if (PC && PC.vehicles) for (const k of Object.keys(PC.vehicles)) add(k, PC.vehicles[k]); } catch (e) {}
    return out;
  }
  function scan(s) {
    const S = s.S, cat = getCat(), found = [];
    const addS = (type, x, z, score, extra = {}) => { const d = dist(S.x, S.z, x, z); const range = extra.range || 8; if (d < range && d > 0.05) found.push({ type, x, z, d, score: score * (1 - d / range * 0.5), ...extra }); };
    if (cat && cat.pos) {
      const airborne = !cat.grounded && cat.pos.y > 0.45;
      if (airborne) addS('jump', cat.pos.x, cat.pos.z, 2.6);
      else addS('player', cat.pos.x, cat.pos.z, playerSpd > 3 ? 2.2 : 1.4, { range: 6.5 });
    }
    try { for (const n of getNpcs() || []) if (n.model && !n.acHeld) addS('pet', n.pos.x, n.pos.z, 1.6, { ref: n, range: 6 }); } catch (e) {}
    for (const o of sims) if (o !== s && active(o)) addS('sim', o.host.x, o.host.z, 1.5, { sim: o, range: 5.5 });
    try { for (const v of (PARKV && PARKV.list) || []) addS('girl', v.x, v.z, 1.2, { ref: v, range: 6 }); } catch (e) {}
    for (const ve of vehicles()) { const p = vehPrev.get(ve.ref); if (p && dist(p.x, p.z, ve.x, ve.z) > 0.02) addS('vehicle', ve.x, ve.z, 2.0, { range: 9 }); }
    found.sort((a, b) => b.score - a.score);
    return found;
  }

  // ---------- movement ----------
  function others() {
    const out = [];
    for (const s of sims) out.push(s.host);
    try { for (const v of (PARKV && PARKV.list) || []) out.push(v); } catch (e) {}
    try { if (FOLK) { if (FOLK.baker) out.push(FOLK.baker); for (const o of FOLK.police || []) out.push(o); } } catch (e) {}
    return out;
  }
  function stepToward(s, tx, tz, sp, dt) {
    const S = s.S, h = s.host, cat = getCat();
    const dx = tx - h.x, dz = tz - h.z, dd = Math.hypot(dx, dz);
    if (dd < 0.04) return false;
    const step = Math.min(dd, sp * dt), base = Math.atan2(dx, dz);
    for (const off of [0, 0.55 * S.side, -0.55 * S.side, 1.1 * S.side, -1.1 * S.side, 1.57 * S.side, -1.57 * S.side]) {
      const an = base + off, nx = h.x + Math.sin(an) * step, nz = h.z + Math.cos(an) * step;
      if (blocked(nx, nz) || blocked((h.x + nx) / 2, (h.z + nz) / 2)) continue;
      if (cat && cat.pos) { const dn = dist(nx, nz, cat.pos.x, cat.pos.z); if (dn < 0.7 && dn < dist(h.x, h.z, cat.pos.x, cat.pos.z)) { S.waitPlayer = true; return false; } }
      let hit = false;
      for (const o of others()) if (o !== h && Number.isFinite(o.x) && dist(nx, nz, o.x, o.z) < 0.55) { hit = true; break; }
      if (hit) continue;
      h.x = nx; h.z = nz; S.x = nx; S.z = nz; h.yaw = an; S.waitPlayer = false; S.travel += step;
      return true;
    }
    return false;
  }
  function followPath(s, sp, dt) {
    const S = s.S, h = s.host;
    if (S.detour) {
      if (dist(h.x, h.z, S.detour.x, S.detour.z) < 0.4 || S.detour.t <= 0) S.detour = null;
      else { S.detour.t -= dt; return stepToward(s, S.detour.x, S.detour.z, sp, dt) ? 'moved' : 'blocked'; }
    }
    while (S.pi < S.path.length && dist(h.x, h.z, S.path[S.pi].x, S.path[S.pi].z) < 0.45) S.pi++;
    if (S.pi >= S.path.length) return 'arrived';
    const p = S.path[S.pi];
    return stepToward(s, p.x, p.z, sp, dt) ? 'moved' : 'blocked';
  }
  function unstick(s) {
    const S = s.S, h = s.host;
    stats.unstuck++; S.side = -S.side; S.stuckN++;
    for (let k = 0; k < 10; k++) {
      const an = Math.random() * Math.PI * 2, r = 1.4 + Math.random() * 1.6, px = h.x + Math.sin(an) * r, pz = h.z + Math.cos(an) * r;
      if (!blocked(px, pz) && clearLine(h.x, h.z, px, pz)) { S.detour = { x: px, z: pz, t: 3 }; break; }
    }
    if (S.stuckN >= 3 || !S.goal) { S.detour = null; startWander(s); return; }
    planPath(S, S.goal.x, S.goal.z);
  }

  function arrive(s) {
    const S = s.S, P = S.persona, lm = S.dest;
    if (lm) { S.visits[lm.id] = (S.visits[lm.id] || 0) + 1; try { S.areas.add(W.areaOf ? W.areaOf(lm.x, lm.z) : lm.id); } catch (e) {} }
    const r = Math.random();
    S.t = 0; S.sweep = 0; S.look = lm ? { x: lm.x, z: lm.z } : null;
    if (r < P.rest) { S.state = 'rest'; S.dur = 5 + Math.random() * 6; if (Math.random() < 0.4) bubble(s.anchor, pick(PET_LINES.rest), S); }
    else if (r < P.rest + 0.35) {
      S.state = 'sniff'; S.dur = 2.5 + Math.random() * 2;
      const k = lm && lm.kind;
      bubble(s.anchor, pick(k === 'water' ? PET_LINES.water : k === 'garden' ? PET_LINES.garden : k === 'view' ? PET_LINES.view : PET_LINES.sniff), S);
    } else { S.state = 'look'; S.dur = 1.8 + Math.random() * 1.5; }
    count(S.state);
  }

  // social play: two sims that meet pause, face each other and play / greet
  function maybeSocial() {
    for (let i = 0; i < sims.length; i++) for (let j = i + 1; j < sims.length; j++) {
      const a = sims[i], b = sims[j];
      if (!active(a) || !active(b)) continue;
      const A = a.S, B = b.S;
      if (A.socialCd > 0 || B.socialCd > 0 || A.state === 'social' || B.state === 'social') continue;
      const d = dist(a.host.x, a.host.z, b.host.x, b.host.z);
      if (d < 2.4 && d > 0.4) {
        const play = Math.random() < (A.persona.play + B.persona.play) / 2;
        for (const [s, o] of [[a, b], [b, a]]) { s.S.state = 'social'; s.S.t = 0; s.S.dur = play ? 3.6 : 2.6; s.S.partner = o; s.S.play = play; s.S.socialCd = 25 + Math.random() * 20; }
        bubble(a.anchor, pick(a.dog ? PET_LINES.dog : play ? PET_LINES.play : PET_LINES.player), A);
        stats.socials++; count('social');
      }
    }
  }

  function updateSim(s, dt, todSpeed) {
    const S = s.S, h = s.host, P = S.persona, cat = getCat();
    S.t += dt; S.sweep += dt;
    for (const k of ['bubbleCd', 'observeCd', 'socialCd']) S[k] = Math.max(0, (S[k] || 0) - dt);
    let moving = false, running = false;
    S.hop = Math.max(0, (S.hop || 0) - dt);

    if (blocked(h.x, h.z, 0.22)) { const f = snapFree(h.x, h.z, 8); if (f) { h.x = f.x; h.z = f.z; startWander(s); } }
    S.x = h.x; S.z = h.z;

    // roaming-animal bookkeeping uses targets; keep them in sync so nothing yanks the pet back
    switch (S.state) {
      case 'wander': {
        const sp = P.walk * todSpeed * (S.run ? 1.6 : 1);
        const r = followPath(s, sp, dt);
        if (r === 'arrived') { arrive(s); break; }
        moving = r === 'moved'; running = moving && S.run;
        S.progT += dt;
        if (S.progT >= 1.5) {
          if (dist(h.x, h.z, S.progX, S.progZ) < 0.3 && !S.waitPlayer) unstick(s);
          S.progX = h.x; S.progZ = h.z; S.progT = 0;
        }
        if (S.t > S.dur) startWander(s);
        if (S.observeCd <= 0) {
          const f = scan(s)[0];
          if (f && Math.random() < P.curious) {
            S.state = 'observe'; S.t = 0; S.dur = 1.8 + Math.random() * 1.8; S.look = { x: f.x, z: f.z, type: f.type, ref: f.ref || null, sim: f.sim || null };
            S.observeCd = 7 + Math.random() * 6; count('observe');
            if (f.type === 'jump') { S.hop = 1.0; bubble(s.anchor, pick(PET_LINES.jump), S); }
            else if (f.type === 'player') bubble(s.anchor, pick(s.dog ? PET_LINES.dog : PET_LINES.player), S);
            else if (f.type === 'vehicle') bubble(s.anchor, pick(PET_LINES.vehicle), S);
            if (f.type === 'player' || f.type === 'jump') S.hop = Math.max(S.hop, 0.8);
          } else S.observeCd = 1.5 + Math.random() * 2 * (1.2 - P.curious);
        }
        break;
      }
      case 'observe': {
        const L = S.look;
        if (L) {
          if (L.sim) { L.x = L.sim.host.x; L.z = L.sim.host.z; }
          else if (L.ref && L.ref.pos) { L.x = L.ref.pos.x; L.z = L.ref.pos.z; }
          else if (L.ref && Number.isFinite(L.ref.x)) { L.x = L.ref.x; L.z = L.ref.z; }
          else if (L.type === 'player' || L.type === 'jump') { if (cat && cat.pos) { L.x = cat.pos.x; L.z = cat.pos.z; } }
        }
        if (S.t > S.dur) resume(s);
        break;
      }
      case 'social': {
        const o = S.partner;
        if (o && active(o)) { S.look = { x: o.host.x, z: o.host.z }; if (S.play) S.hop = Math.max(S.hop, 0.05); }
        if (!o || !active(o) || S.t > S.dur) { S.partner = null; resume(s, true); }
        break;
      }
      case 'rest': case 'sniff': case 'look': {
        if (S.observeCd <= 0) { const f = scan(s)[0]; if (f && f.score > 1.5) { S.state = 'observe'; S.t = 0; S.dur = 2; S.look = { x: f.x, z: f.z, type: f.type, ref: f.ref || null, sim: f.sim || null }; S.observeCd = 8; break; } S.observeCd = 2; }
        if (S.t > S.dur) startWander(s);
        break;
      }
      default: startWander(s);
    }

    // facing
    let want = h.yaw;
    const resting = S.state === 'rest' || S.state === 'sniff' || S.state === 'look';
    if (S.look && (S.state === 'observe' || S.state === 'social')) want = Math.atan2(S.look.x - h.x, S.look.z - h.z);
    else if (resting && S.look) want = Math.atan2(S.look.x - h.x, S.look.z - h.z) + Math.sin(S.sweep * 1.4) * 0.8;
    else if (S.waitPlayer && cat && cat.pos) want = Math.atan2(cat.pos.x - h.x, cat.pos.z - h.z);
    h.yaw = want;
    S.x = h.x; S.z = h.z;

    // write back to the 3D body
    if (s.kind === 'roam') {
      const a = s.a;
      a.tx = h.x; a.tz = h.z;          // so a later flee/return starts from where the pet really is
      a.wait = Math.max(a.wait || 0, 0.6);   // the mind drives wandering; the old short-hop picker stays paused
      a.yaw = want;
      if (a.ag && a.ag.root) {
        a.ag.root.position.set(h.x, groundY ? groundY(h.x, h.z) : 0, h.z);
        a.ag.root.rotation.y = lerpAngle(a.ag.root.rotation.y, want, dt * 6);
      }
      const anim = moving ? (running ? 'run' : 'walk') : (S.state === 'rest' ? 'sleep' : S.state === 'sniff' ? 'sniff' : (S.hop > 0 || S.state === 'social' && S.play) ? 'cute' : 'idle');
      try { playAnimOn(a.ag, a.ag.actions && a.ag.actions[anim] ? anim : (anim === 'sleep' || anim === 'sniff' || anim === 'cute' ? 'idle' : anim)); } catch (e) {}
    } else {
      const M = s.M;
      M.moving = moving; S.px = h.x; S.pz = h.z;
      if (M.root) {
        M.root.position.set(h.x, groundY ? groundY(h.x, h.z) : 0, h.z);
        M.root.rotation.y = lerpAngle(M.root.rotation.y, want, dt * 6);
      }
      const b = M.body;
      if (b) {
        M.phase = (M.phase || 0) + dt * 11;
        if (S.hop > 0 || (S.state === 'social' && S.play)) { b.position.y = Math.abs(Math.sin(S.t * 7)) * 0.12; b.rotation.z = Math.sin(S.t * 14) * 0.07; }
        else if (moving) { b.position.y = Math.abs(Math.sin(M.phase)) * 0.035; b.rotation.z = Math.sin(M.phase) * 0.045; }
        else if (S.state === 'rest') { b.position.y = -0.04; b.rotation.z *= 0.85; }
        else if (S.state === 'sniff') { b.rotation.x = 0.18 + Math.sin(S.t * 6) * 0.05; }
        else { const br = Math.sin((M.t || 0) * 2.2); b.position.y = 0; b.rotation.x = 0; b.rotation.z *= 0.85; b.scale.set(1 - br * 0.008, 1 + br * 0.015, 1 - br * 0.008); }
      }
    }
  }
  function resume(s, fresh = false) {
    const S = s.S; S.look = null;
    if (!fresh && S.goal && S.pi < S.path.length && Math.random() < 0.75) { S.state = 'wander'; return; }
    startWander(s);
  }

  // ---------- humans with jobs: baker & friendly police officers (patrol routes untouched) ----------
  function updateHumans(dt) {
    if (!FOLK || !FOLK.made) return;
    const cat = getCat();
    const observeFor = (o, S, anchorY) => {
      S.t = (S.t || 0) + dt; S.cd = Math.max(0, (S.cd || 0) - dt); S.bubbleCd = Math.max(0, (S.bubbleCd || 0) - dt);
      if (S.obsT > 0) {
        S.obsT -= dt;
        const L = S.look;
        if (L) {
          if (L.ref && L.ref.pos) { L.x = L.ref.pos.x; L.z = L.ref.pos.z; }
          else if (L.ref && Number.isFinite(L.ref.x)) { L.x = L.ref.x; L.z = L.ref.z; }
          else if (L.player && cat && cat.pos) { L.x = cat.pos.x; L.z = cat.pos.z; }
          o.yaw = lerpAngle(o.yaw != null ? o.yaw : o.root.rotation.y, Math.atan2(L.x - o.x, L.z - o.z), dt * 3);
          o.root.rotation.y = lerpAngle(o.root.rotation.y, Math.atan2(L.x - o.x, L.z - o.z), dt * 3.5);
        }
        return;
      }
      if (S.cd > 0) return;
      S.cd = 4 + Math.random() * 5;
      const cands = [];
      const add = (x, z, ref, player) => { const d = dist(o.x, o.z, x, z); if (d < 9) cands.push({ x, z, ref, player, d }); };
      if (cat && cat.pos) add(cat.pos.x, cat.pos.z, null, true);
      for (const s of sims) if (active(s)) add(s.host.x, s.host.z, s.host, false);
      try { for (const v of (PARKV && PARKV.list) || []) add(v.x, v.z, v, false); } catch (e) {}
      for (const ve of vehicles()) { const p = vehPrev.get(ve.ref); if (p && dist(p.x, p.z, ve.x, ve.z) > 0.02) add(ve.x, ve.z, ve.ref, false); }
      if (!cands.length) {
        // nothing around: glance about curiously now and then
        if (Math.random() < 0.35 && (o.wait == null || o.wait > 0)) { o.root.rotation.y += (Math.random() - 0.5) * 1.2; }
        return;
      }
      cands.sort((a, b) => a.d - b.d);
      const c = cands[0];
      S.obsT = 1.6 + Math.random() * 1.6; S.look = { x: c.x, z: c.z, ref: c.ref, player: c.player };
      stats.humanObserves++;
      bubble(o, pick(S.lines), S, 2.4, anchorY);
    };
    const B = FOLK.baker;
    if (B && B.root && B.root.visible) {
      if (!B._mind) B._mind = { lines: BAKER_LINES, bubbleCd: 6, cd: 2 };
      try { observeFor(B, B._mind, 2.1); } catch (e) { stats.errors++; }
    }
    for (const o of FOLK.police || []) {
      if (!o.P || !o.P.root || !o.P.root.visible) continue;
      if (!o._mind) o._mind = { lines: POLICE_LINES, bubbleCd: 8 + Math.random() * 6, cd: 3 + Math.random() * 3 };
      // wrap the officer record so observation turns both the stored yaw and the mesh
      const proxy = { get x() { return o.x; }, get z() { return o.z; }, get yaw() { return o.yaw; }, set yaw(v) { o.yaw = v; }, root: o.P.root, wait: o.wait, _mind: o._mind };
      try { observeFor(proxy, o._mind, 2.2); } catch (e) { stats.errors++; }
    }
  }

  function update(dt) {
    dt = clamp(dt || 0, 0, 0.1);
    globalBubbleCd = Math.max(0, globalBubbleCd - dt);
    const cat = getCat();
    if (cat && cat.pos) { if (pcx != null && dt > 0) playerSpd = playerSpd * 0.8 + dist(cat.pos.x, cat.pos.z, pcx, pcz) / dt * 0.2; pcx = cat.pos.x; pcz = cat.pos.z; }
    if (!W.isAway()) return;
    let di = { night: 0, dusk: 0 }; try { di = dayInfo(); } catch (e) {}
    const todSpeed = di.night > 0.4 ? 0.8 : 1.0;
    gather();
    for (const s of sims) s.anchor = s.kind === 'roam' ? s.a : s.M;
    maybeSocial();
    for (const s of sims) {
      if (!active(s)) { if (s.S) { s.S.state = 'busy'; s.S.partner = null; } continue; }
      if (s.S.state === 'busy') startWander(s);
      if (!s.S.started) { s.S.started = true; startWander(s); }
      try { updateSim(s, dt, todSpeed); } catch (e) { stats.errors++; if (stats.errors < 3) console.warn('sims life', e); }
    }
    updateHumans(dt);
    for (const ve of vehicles()) vehPrev.set(ve.ref, { x: ve.x, z: ve.z });
  }

  function debug() {
    gather();
    return {
      stats,
      sims: sims.map(s => ({ key: s.key, kind: s.kind, persona: s.S.persona.key, state: s.S.state, active: active(s), dest: s.S.dest && s.S.dest.id, pos: [+s.host.x.toFixed(2), +s.host.z.toFixed(2)], travel: +s.S.travel.toFixed(1), areas: [...s.S.areas], blockedHere: blocked(s.host.x, s.host.z, 0.22) })),
    };
  }
  const api = { update, debug };
  try { window.__simsLife = api; } catch (e) {}
  return api;
}
