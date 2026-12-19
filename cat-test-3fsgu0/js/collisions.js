// Purrvale - solid character-to-character & character-to-vehicle collisions (v=20261218sc)
// Nobody walks through anyone (player, sisters, roaming pets, Miso, Rex, girls/park people, baker,
// town police, NPC catchers, multiplayer players) or through any vehicle (Animal Control van, patrol van,
// Catcher Truck, Police Car, remote trucks).
// Runs once per frame at the very end of the game loop, after every character & vehicle has moved.
// STRICT: a stationary local player is never moved by NPCs - walking NPCs step aside around the player.
(function () {
  'use strict';
  const CHAR_H = 1.25;   // vertical gap above which characters pass over each other (jumping)
  const VEH_H = 2.1;     // vertical gap above which a character is over a vehicle
  const R_CAT = 0.42, R_DOG = 0.50, R_HUMAN = 0.52;
  let lastPX = null, lastPZ = null, frame = 0;
  const stats = { frames: 0, playerPushes: 0, npcPushes: 0, vehPushes: 0 };

  const fin = v => Number.isFinite(v);
  const vis = o => !!o && o.visible !== false;

  function W_() { const g = window.__game; return g && g.W; }
  function wallBlocked(x, z, y, r) {
    const W = W_(); if (!W) return false;
    try {
      if (W.blockAt && W.blockAt(x, z, y || 0, r)) return true;
    } catch (e) {}
    return false;
  }

  // Vehicle AABB solids (hideout van, police car) are replaced by tight oriented boxes here.
  function markVehicleSolids() {
    try { const A = window.__acts; if (A && A.HIDE && A.HIDE.vanSolid) A.HIDE.vanSolid.vehObb = true; } catch (e) {}
    try { const P = window.__pol; if (P && P.car && P.car.solid) P.car.solid.vehObb = true; } catch (e) {}
  }

  // ---------------------------------------------------------------- vehicles
  function vehicles() {
    const out = [], seen = new Set();
    const add = (x, z, yaw, hw, hl, obj, tag) => {
      if (!fin(x) || !fin(z)) return;
      if (obj) { if (seen.has(obj) || obj.visible === false) return; seen.add(obj); }
      out.push({ x, z, yaw: yaw || 0, hw, hl, tag });
    };
    const PC = window.__pc;
    if (PC && PC.vehicles) {
      for (const k of Object.keys(PC.vehicles)) {
        const V = PC.vehicles[k]; if (!V) continue;
        const o = V.obj;
        add(o ? o.position.x : V.x, o ? o.position.z : V.z, o ? o.rotation.y : V.yaw, V.hw || 1.12, V.hl || 2.4, o, k);
      }
    }
    try {
      const A = window.__acts;
      if (A && A.HIDE && A.HIDE.van && !(PC && PC.vehicles && PC.vehicles.van)) {
        const o = A.HIDE.van; add(o.position.x, o.position.z, o.rotation.y, 1.12, 2.35, o, 'van');
      }
      const V = A && A.VAN_PATROL;
      if (V && V.obj) add(V.obj.position.x, V.obj.position.z, V.obj.rotation.y, 1.05, 2.3, V.obj, 'patrolVan');
    } catch (e) {}
    const POL = window.__pol;
    if (POL && POL.car && POL.car.obj) { const c = POL.car; add(c.obj.position.x, c.obj.position.z, c.obj.rotation.y, c.hw || 1.05, c.hl || 2.2, c.obj, 'policeCar'); }
    if (PC && PC.remote && typeof PC.remote.forEach === 'function') {
      PC.remote.forEach(R => { if (R && R.truck) add(R.truck.position.x, R.truck.position.z, R.truck.rotation.y, 1.12, 2.45, R.truck, 'remoteTruck'); });
    }
    return out;
  }

  // Push a circle (px,pz,r) out of an oriented box. Returns null if not overlapping.
  function obbPush(px, pz, r, V) {
    const dx = px - V.x, dz = pz - V.z, sy = Math.sin(V.yaw), cy = Math.cos(V.yaw);
    const lx = dx * cy - dz * sy, lz = dx * sy + dz * cy;
    const inside = Math.abs(lx) < V.hw && Math.abs(lz) < V.hl;
    let nlx = 0, nlz = 0, push = 0;
    if (!inside) {
      const cx = Math.max(-V.hw, Math.min(V.hw, lx)), cz = Math.max(-V.hl, Math.min(V.hl, lz));
      const ox = lx - cx, oz = lz - cz, d = Math.hypot(ox, oz);
      if (d >= r) return null;
      if (d < 1e-6) return null;
      nlx = ox / d; nlz = oz / d; push = r - d + 0.002;
    } else {
      const dR = V.hw - lx, dL = lx + V.hw, dF = V.hl - lz, dB = lz + V.hl;
      const m = Math.min(dR, dL, dF, dB);
      if (m === dR) { nlx = 1; push = dR + r; }
      else if (m === dL) { nlx = -1; push = dL + r; }
      else if (m === dF) { nlz = 1; push = dF + r; }
      else { nlz = -1; push = dB + r; }
      push += 0.002;
    }
    const wx = nlx * cy + nlz * sy, wz = -nlx * sy + nlz * cy;
    return { x: px + wx * push, z: pz + wz * push, nx: wx, nz: wz, push, inside };
  }

  function resolveVehicle(pos, radius, opts) {
    opts = opts || {};
    const r = radius || R_CAT, y = opts.y || 0;
    let moved = false;
    const vs = vehicles();
    for (let it = 0; it < 2; it++) for (const V of vs) {
      if (opts.skip && opts.skip(V)) continue;
      const p = obbPush(pos.x, pos.z, r, V); if (!p) continue;
      if (tryPlace(pos, p.x, p.z, y, r * 0.55, p, V, r)) moved = true;
    }
    return moved;
  }
  function isBlockedByVehicle(x, z, radius, opts) {
    opts = opts || {};
    for (const V of vehicles()) { if (opts.skip && opts.skip(V)) continue; if (obbPush(x, z, radius || R_CAT, V)) return true; }
    return false;
  }
  // Place at (nx,nz) if not in a wall; otherwise slide along the hull / try the other sides.
  function tryPlace(pos, nx, nz, y, wr, p, V, r) {
    const cands = [[nx, nz]];
    if (p && V) {
      const tx = -p.nz, tz = p.nx;
      cands.push([nx + tx * 0.25, nz + tz * 0.25], [nx - tx * 0.25, nz - tz * 0.25]);
      // other exit sides when deeply inside and the nearest side is against a wall
      if (p.inside) {
        for (const s of [1, -1]) {
          const q = obbPush(pos.x + (-p.nz) * s * 0.01, pos.z + p.nx * s * 0.01, r, V);
          if (q) cands.push([q.x, q.z]);
        }
        const back = { x: pos.x - p.nx * (p.push + 0.1), z: pos.z - p.nz * (p.push + 0.1) };
        cands.push([back.x, back.z]);
      }
    }
    const here = wallBlocked(pos.x, pos.z, y, wr);
    for (const [cx, cz] of cands) {
      if (!fin(cx) || !fin(cz)) continue;
      if (!here && wallBlocked(cx, cz, y, wr)) continue;
      pos.x = cx; pos.z = cz; return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- characters
  function syncRoot(root, x, z) { if (root && root.position) { root.position.x = x; root.position.z = z; } }

  function playerExempt() {
    const g = window.__game; if (!g) return true;
    const cat = g.cat; if (!cat || !cat.pos) return true;
    if (cat.ride || cat.caught) return true;
    if (cat.root && cat.root.visible === false && !(window.__pc && window.__pc.on) && !(window.__pol && window.__pol.on)) return true;
    const PC = window.__pc, POL = window.__pol;
    if (PC && (PC.driving || PC.caughtBy || PC.inVeh || PC.cagedByCatcher)) return true;
    if (POL && POL.driving) return true;
    return false;
  }
  function playerRadius() {
    const PC = window.__pc, POL = window.__pol;
    if ((PC && PC.on) || (POL && POL.on)) return R_HUMAN;
    try { const g = window.__game; const id = g.activeId; if (id === 'puppy') return R_DOG; } catch (e) {}
    return R_CAT;
  }

  function chars() {
    const out = [];
    const g = window.__game; if (!g) return out;
    const A = window.__acts || {};
    const cat = g.cat;
    if (!playerExempt()) {
      out.push({ kind: 'player', ref: cat, x: cat.pos.x, z: cat.pos.z, y: cat.pos.y || 0, r: playerRadius(),
        set(x, z) { cat.pos.x = x; cat.pos.z = z; if (cat.root) cat.root.position.copy(cat.pos); } });
    }
    // sister cats
    for (const n of g.npcs || []) {
      if (!n || !n.model || !n.pos || n.hop || n.acHeld) continue;
      if (n.root && n.root.visible === false) continue;
      out.push({ kind: 'npc', ref: n, x: n.pos.x, z: n.pos.z, y: n.pos.y || 0, r: R_CAT,
        set(x, z) { n.pos.x = x; n.pos.z = z; if (n.root) n.root.position.copy(n.pos); } });
    }
    // roaming pets
    const ROAM = A.ROAM;
    if (ROAM && ROAM.list) for (const a of ROAM.list) {
      if (!a || a.sister || !a.ag || !a.ag.root || a.ag.root.visible === false) continue;
      if (a.state && a.state !== 'roam' && a.state !== 'flee') continue;
      if (a.key && a.key === g.activeId) continue;
      const dog = a.kind === 'dog' || /pup/i.test(a.key || '');
      out.push({ kind: 'roam', ref: a, x: a.x, z: a.z, y: a.ag.root.position.y || 0, r: dog ? R_DOG : R_CAT,
        set(x, z) { a.x = x; a.z = z; a.ag.root.position.x = x; a.ag.root.position.z = z; } });
    }
    for (const [M, dog] of [[window.__miso, false], [window.__rex, true]]) {
      if (!M || !M.ready || !M.root || M.root.visible === false) continue;
      if (M._prey && M._prey.state && M._prey.state !== 'roam') continue;
      out.push({ kind: 'special', ref: M, x: M.x, z: M.z, y: M.root.position.y || 0, r: dog ? R_DOG : R_CAT,
        set(x, z) { M.x = x; M.z = z; M.root.position.x = x; M.root.position.z = z; if (M._prey) { M._prey.x = x; M._prey.z = z; } } });
    }
    // NPC animal catchers
    const CATCH = A.CATCH;
    if (CATCH && CATCH.list) for (const c of CATCH.list) {
      if (!c || !c.P || !c.P.root || c.P.root.visible === false) continue;
      if (c.polLock) continue;                                   // locked in police car / Time-Out Jail
      if (c.npcRide && c.npcRide.phase === 'drive') continue;    // riding inside the van
      out.push({ kind: 'catcher', ref: c, x: c.x, z: c.z, y: 0, r: R_HUMAN,
        set(x, z) { c.x = x; c.z = z; c.P.root.position.x = x; c.P.root.position.z = z; } });
    }
    // park girls / visitors
    const PARKV = A.PARKV;
    if (PARKV && PARKV.list) for (const v of PARKV.list) {
      if (!v || !v.P || !v.P.root || v.P.root.visible === false) continue;
      out.push({ kind: 'girl', ref: v, x: v.x, z: v.z, y: v.P.root.position.y || 0, r: R_HUMAN,
        set(x, z) { v.x = x; v.z = z; v.P.root.position.x = x; v.P.root.position.z = z; } });
    }
    // baker, kids, town police
    const FOLK = A.FOLK;
    if (FOLK && FOLK.made) {
      const B = FOLK.baker;
      if (B && B.root && B.root.visible !== false && fin(B.x)) out.push({ kind: 'folk', ref: B, x: B.x, z: B.z, y: 0, r: R_HUMAN,
        set(x, z) { B.x = x; B.z = z; B.root.position.x = x; B.root.position.z = z; } });
      for (const k of FOLK.kids || []) if (k && k.root && k.root.visible !== false && fin(k.x)) out.push({ kind: 'folk', ref: k, x: k.x, z: k.z, y: 0, r: 0.42,
        set(x, z) { k.x = x; k.z = z; k.root.position.x = x; k.root.position.z = z; } });
      for (const o of FOLK.police || []) if (o && o.P && o.P.root && o.P.root.visible !== false) out.push({ kind: 'folk', ref: o, x: o.x, z: o.z, y: 0, r: R_HUMAN,
        set(x, z) { o.x = x; o.z = z; o.P.root.position.x = x; o.P.root.position.z = z; } });
    }
    // robo-vac boss
    try { const b = window.__actionPack && window.__actionPack.A && window.__actionPack.A.boss;
      if (b && b.alive && b.g) out.push({ kind: 'boss', ref: b, x: b.x, z: b.z, y: 0, r: 0.8,
        set(x, z) { b.x = x; b.z = z; b.g.position.x = x; b.g.position.z = z; } });
    } catch (e) {}
    // multiplayer remote players: network-owned, never moved locally (treated as solid obstacles)
    const MP = window.__mp;
    if (MP && MP.enabled && MP.remotes) for (const r of MP.remotes.values()) {
      if (!r || !r.root || r.root.visible === false || r.loading) continue;
      if (r.cageIdx >= 0 || r.pcHiddenInVeh) continue;
      if (r.pc && (r.pc.held || r.pc.caged || r.pc.driving || r.pc.inVeh || r.pc.caughtBy)) continue;
      const human = !!((r.pc && r.pc.role) || r.polRole);
      const rad = human ? R_HUMAN : (r.id === 'puppy' ? R_DOG : R_CAT);
      out.push({ kind: 'remote', ref: r, x: r.root.position.x, z: r.root.position.z, y: r.root.position.y || 0, r: rad, fixed: true, set() {} });
    }
    return out;
  }

  function moveChar(c, nx, nz) {
    if (!fin(nx) || !fin(nz)) return false;
    const wr = Math.min(0.3, c.r * 0.6);
    if (wallBlocked(nx, nz, c.y, wr) && !wallBlocked(c.x, c.z, c.y, wr)) return false;
    c.set(nx, nz); c.x = nx; c.z = nz; stats.npcPushes++;
    return true;
  }
  // try moving c by (dx,dz); if blocked by a wall, try tangential slides
  function pushChar(c, dx, dz) {
    if (moveChar(c, c.x + dx, c.z + dz)) return true;
    const d = Math.hypot(dx, dz); if (d < 1e-6) return false;
    const ux = dx / d, uz = dz / d, tx = -uz, tz = ux;
    for (const s of [1, -1]) {
      if (moveChar(c, c.x + (ux * 0.35 + tx * s * 0.95) * d, c.z + (uz * 0.35 + tz * s * 0.95) * d)) return true;
    }
    for (const s of [1, -1]) if (moveChar(c, c.x + tx * s * d, c.z + tz * s * d)) return true;
    return false;
  }

  function separatePair(A, B, playerIdle) {
    if (Math.abs(A.y - B.y) > CHAR_H) return;
    let dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz);
    const gap = A.r + B.r;
    if (d >= gap) return;
    if (d < 1e-4) { const a = ((frame * 0.37) % 6.28); dx = Math.cos(a); dz = Math.sin(a); d = 1; }
    const ux = dx / d, uz = dz / d, ov = gap - d + 0.003;   // from A toward B
    const aP = A.kind === 'player', bP = B.kind === 'player';
    if (aP || bP) {
      const P = aP ? A : B, O = aP ? B : A;
      const sx = aP ? -ux : ux, sz = aP ? -uz : uz;          // direction pushing P away from O
      if (playerIdle || O.fixed) {
        if (O.fixed) {
          if (!playerIdle) { // moving player slides around the remote player
            if (pushChar(P, sx * ov, sz * ov)) stats.playerPushes++;
          }
          return;                                            // idle player: never moved
        }
        // stationary player: only the other character steps aside
        if (!pushChar(O, -sx * ov, -sz * ov)) {
          // pinned against a wall: nudge tangentially so it can walk around the player
          const tx = -sz, tz = sx, s = (O._side || (O._side = (frame % 2) ? 1 : -1));
          moveChar(O, O.x + tx * s * Math.min(ov, 0.08) - sx * ov * 0.3, O.z + tz * s * Math.min(ov, 0.08) - sz * ov * 0.3);
        }
        return;
      }
      // moving player: player stops/slides, the other gives a little only if player is blocked
      const before = { x: P.x, z: P.z };
      if (pushChar(P, sx * ov, sz * ov)) { stats.playerPushes++; return; }
      pushChar(O, -sx * ov, -sz * ov);
      void before;
      return;
    }
    // NPC vs NPC (remote players are fixed)
    const aFix = !!A.fixed, bFix = !!B.fixed;
    if (aFix && bFix) return;
    let aShare = aFix ? 0 : (bFix ? 1 : 0.5), bShare = bFix ? 0 : (aFix ? 1 : 0.5);
    let aOk = true, bOk = true;
    if (aShare) aOk = pushChar(A, -ux * ov * aShare, -uz * ov * aShare);
    if (bShare) bOk = pushChar(B, ux * ov * bShare, uz * ov * bShare);
    if (!aOk && !bFix) pushChar(B, ux * ov * aShare, uz * ov * aShare);
    if (!bOk && !aFix) pushChar(A, -ux * ov * bShare, -uz * ov * bShare);
    // head-on deadlock: small tangential nudge for NPCs
    const nd = Math.hypot(B.x - A.x, B.z - A.z);
    if (nd < gap * 0.6) {
      const tx = -uz, tz = ux, n = 0.03;
      if (!aFix) moveChar(A, A.x + tx * n, A.z + tz * n);
      if (!bFix) moveChar(B, B.x - tx * n, B.z - tz * n);
    }
  }

  function separateVehicle(C, V, playerIdle) {
    if (C.fixed) return;
    if (C.y > VEH_H) return;
    const p = obbPush(C.x, C.z, C.r, V); if (!p) return;
    if (C.kind === 'player') {
      // a vehicle is solid for the player whether idle or moving (a driving vehicle may nudge a standing player)
      const proxy = { x: C.x, z: C.z };
      if (tryPlace(proxy, p.x, p.z, C.y, Math.min(0.3, C.r * 0.6), p, V, C.r)) { C.set(proxy.x, proxy.z); C.x = proxy.x; C.z = proxy.z; stats.vehPushes++; }
      void playerIdle;
      return;
    }
    const proxy = { x: C.x, z: C.z };
    if (tryPlace(proxy, p.x, p.z, C.y, Math.min(0.3, C.r * 0.6), p, V, C.r)) { C.set(proxy.x, proxy.z); C.x = proxy.x; C.z = proxy.z; stats.vehPushes++; }
  }

  function step() {
    const g = window.__game; if (!g || !g.cat) return;
    markVehicleSolids();
    frame++;
    const cat = g.cat;
    const movedBySelf = lastPX == null ? 0 : Math.hypot(cat.pos.x - lastPX, cat.pos.z - lastPZ);
    const playerIdle = movedBySelf < 0.003;
    const list = chars();
    const vs = vehicles();
    for (let pass = 0; pass < 3; pass++) {
      for (const C of list) for (const V of vs) separateVehicle(C, V, playerIdle);
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) separatePair(list[i], list[j], playerIdle);
    }
    lastPX = cat.pos.x; lastPZ = cat.pos.z;
    stats.frames++;
  }

  window.PURR_COLLIDE = { step, resolveVehicle, isBlockedByVehicle, vehicles, chars, stats, obbPush };
})();
