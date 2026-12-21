// Multiplayer + Clans + Co-op Cage Rescues (Supabase Realtime Broadcast + Presence, zero DB tables, zero free typing)
import * as THREE from 'three';

const SB_WS = 'wss://wwdwbnhswynjcxeerdgz.supabase.co/realtime/v1/websocket?apikey=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind3ZHdibmhzd3luamN4ZWVyZGd6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMwNjIyMjEsImV4cCI6MjEwODYzODIyMX0.f6eeihQmytwgDiJOFZjgHLeKq5GGFRZ0X9RqgP7bu_Q&vsn=1.0.0';

export const CODE_ICONS = ['🐱', '🐶', '🦊', '🐰', '⭐', '🌈', '🐟', '🧶'];

export const CLAN_BADGES = [
  { id: 'paw', ico: '🐾', color: '#ff5f9e' },
  { id: 'star', ico: '⭐', color: '#ffb800' },
  { id: 'moon', ico: '🌙', color: '#7b68ee' },
  { id: 'bolt', ico: '⚡', color: '#ff7b29' },
  { id: 'crown', ico: '👑', color: '#f5a623' },
  { id: 'heart', ico: '💖', color: '#ff4d6d' },
  { id: 'leaf', ico: '🌿', color: '#38b764' },
  { id: 'sun', ico: '☀️', color: '#29a9ff' },
];

export const CLAN_NAMES = [
  'Star Paws', 'Moon Cats', 'Sunny Tails', 'Cozy Claws',
  'Rainbow Paws', 'Lucky Whiskers', 'Berry Paws', 'Sky Flyers',
];

export const CLAN_QUESTS = [
  { id: 'fish', ico: '🐟', label: 'Catch 5 Fish', goal: 5, reward: 30 },
  { id: 'treasure', ico: '💎', label: 'Find 3 Treasures', goal: 3, reward: 30 },
  { id: 'cups', ico: '🥤', label: 'Knock 5 Cups', goal: 5, reward: 25 },
  { id: 'rescue', ico: '🔓', label: 'Rescue a Friend', goal: 1, reward: 40 },
];

const MAX_ROOM_PLAYERS = 30;
export const MAX_PUBLIC_ROOMS = 99; // pub-1 .. pub-99 (automatic overflow rooms)
const SEND_MOVE_INTERVAL = 0.13;  // ~7.5 Hz while moving (smooth on phones with 30 players)
const SEND_DRIVE_INTERVAL = 0.068; // ~15 Hz while driving vehicles for silky-smooth passenger/remote sync
const SEND_IDLE_INTERVAL = 1.5;  // slow heartbeat while standing still
const LOBBY_TOPIC = 'realtime:cat-game-mp:lobby';
const STALE_SEC = 10;

// Per-species neck bone fit parameters so the 3D Clan Collar/Scarf sits cleanly on the real neck bone
const NECK_FIT = {
  luna:     { scale: 1.00, dz: -0.028, dy: -0.036 },
  lexie:    { scale: 1.00, dz: -0.028, dy: -0.036 },
  lavender: { scale: 0.96, dz: -0.020, dy: -0.030 },
  kitten:   { scale: 0.82, dz: -0.018, dy: -0.024 },
  puppy:    { scale: 1.12, dz: -0.022, dy: -0.034 },
  ginger:   { scale: 1.00, dz: -0.028, dy: -0.036 },
  shadow:   { scale: 1.00, dz: -0.028, dy: -0.036 },
  snowy:    { scale: 1.00, dz: -0.028, dy: -0.036 },
};

const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();

function makeScarfMesh(colorHex) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.55, metalness: 0.05 });
  // Fitted collar band around the neck
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.019, 10, 26), mat);
  band.rotation.x = Math.PI / 2 - 0.22;
  g.add(band);
  // Triangular bandana / scarf front drape
  const drapeGeo = new THREE.ConeGeometry(0.072, 0.115, 4);
  drapeGeo.scale(1.15, 1.0, 0.35);
  const drape = new THREE.Mesh(drapeGeo, mat);
  drape.rotation.x = Math.PI + 0.25;
  drape.rotation.y = Math.PI / 4;
  drape.position.set(0, -0.052, 0.088);
  g.add(drape);
  // Small golden clan medallion at the front knot
  const med = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.022, 0.01, 14),
    new THREE.MeshStandardMaterial({ color: '#ffd84d', roughness: 0.3, metalness: 0.5 })
  );
  med.rotation.x = Math.PI / 2;
  med.position.set(0, -0.022, 0.106);
  g.add(med);
  g.userData = { mat, color: colorHex };
  return g;
}

function findNeckBone(agent) {
  if (!agent || !agent.bones) return null;
  const bn = (agent.cfg && agent.cfg.bones && agent.cfg.bones.neck) || 'head_01';
  if (agent.bones[bn]) return agent.bones[bn];
  for (const k of Object.keys(agent.bones)) {
    if (/neck|head_01/i.test(k)) return agent.bones[k];
  }
  return null;
}

export function sanitizeClan(cl) {
  if (!cl || typeof cl !== 'object' || typeof cl.id !== 'string') return null;
  const b = CLAN_BADGES.find(x => x.id === cl.badgeId);
  const ni = CLAN_NAMES.indexOf(cl.name);
  if (!b || ni < 0) return null;
  const id = 'cl_' + b.id + '_' + ni;
  const qi = Math.max(0, Math.min(CLAN_QUESTS.length - 1, (cl.questIdx | 0)));
  const qn = Math.max(0, Math.min(CLAN_QUESTS[qi].goal, (cl.questN | 0)));
  return { id, name: CLAN_NAMES[ni], badgeId: b.id, ico: b.ico, color: b.color, questIdx: qi, questN: qn };
}

export function updateClanScarf(agent, scarf, colorHex) {
  if (!agent || !agent.root) return null;
  if (!colorHex) {
    if (scarf && scarf.parent) scarf.parent.remove(scarf);
    return null;
  }
  if (!scarf) {
    scarf = makeScarfMesh(colorHex);
    agent.root.add(scarf);
  } else {
    if (scarf.parent !== agent.root) agent.root.add(scarf);
    if (scarf.userData.color !== colorHex) {
      scarf.userData.mat.color.set(colorHex);
      scarf.userData.color = colorHex;
    }
  }
  const h1 = findNeckBone(agent);
  if (!h1) { scarf.visible = false; return scarf; }
  scarf.visible = true;
  h1.getWorldPosition(_v);
  h1.getWorldQuaternion(_q);
  agent.root.worldToLocal(scarf.position.copy(_v));
  agent.root.getWorldQuaternion(_q2).invert().multiply(_q);
  scarf.quaternion.copy(_q2);
  const fit = NECK_FIT[agent.id] || { scale: 1.0, dz: -0.025, dy: -0.032 };
  scarf.scale.setScalar(fit.scale);
  scarf.translateZ(fit.dz);
  scarf.translateY(fit.dy);
  return scarf;
}

export function createMultiplayer(hooks) {
  // hooks: { scene, camera, getCat, getActiveId, getSafeName, getAnim, getCageIdx, buildBody, attachBody, playAnimOn,
  //          headBubble, canTalk, say, animalSound, spawnHeart, sfx, openCage, getHide, worldCoin, addActXp,
  //          findWheelItem, wheelLine, openWheel, chip, onStatus }
  const pid = 'p_' + Math.random().toString(36).slice(2, 10);
  // Stable friend ID: saved in the game save (save.mpPlayerId), so friends recognise this player across sessions.
  // (MP.pid above stays per-session and is used for rooms / hosting.)
  const fid = (() => {
    try {
      if (hooks.getSave) {
        const sv = hooks.getSave();
        if (sv) {
          if (typeof sv.mpPlayerId !== 'string' || !/^f_[a-z0-9]{6,24}$/.test(sv.mpPlayerId)) {
            sv.mpPlayerId = 'f_' + Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 8);
            if (hooks.persist) hooks.persist();
          }
          return sv.mpPlayerId;
        }
      }
    } catch (e) {}
    return 'f_' + Math.random().toString(36).slice(2, 12);
  })();
  const MP = {
    enabled: false,
    connected: false,
    status: 'offline', // offline | connecting | connected | reconnecting
    pid,
    fid,
    roomId: 'pub-1',
    roomCode: null, // array of 4 indices into CODE_ICONS when in a picture-code room
    pubIdx: 1,
    ws: null,
    ref: 1,
    hbTimer: null,
    reconnTimer: null,
    reconnDelay: 1200,
    sendT: 0,
    remotes: new Map(), // pid -> remote player object
    presence: {},       // raw presence keys
    clan: null,         // { id, name, badgeId, ico, color, questIdx, questN }
    knownClans: new Map(), // clanId -> { id, name, badgeId, ico, color, members: Set, questIdx, questN }
    clanChat: [],       // [{ from, ico, label, badge, ts }]
    localScarf: null,
    lastCagedAlert: {},
    worldSeen: {},     // pid -> last time we heard from that player (state or world message)
    worldClaim: null,  // pid of a player that took over hosting after a failover (keeps hosting)
    _labelsWrap: null,
  };
  // Session clock: { room, seq, off, by } — game time = ((serverNow + off) mod cycle) / cycle
  const clockKey = room => 'catGameMpClock:' + room;
  function loadClock(room) {
    try { const c = JSON.parse(localStorage.getItem(clockKey(room)) || 'null'); if (c && Number.isFinite(c.off) && Number.isFinite(c.seq)) return c; } catch (e) {}
    return null;
  }
  function saveClock(room, c) { try { localStorage.setItem(clockKey(room), JSON.stringify({ seq: c.seq, off: c.off, by: c.by })); } catch (e) {} }
  MP.clock = null;

  function ensureLabelsWrap() {
    if (MP._labelsWrap) return MP._labelsWrap;
    const d = document.createElement('div');
    d.id = 'mpLabels';
    const hud = document.getElementById('hud');
    if (hud) hud.appendChild(d);
    MP._labelsWrap = d;
    return d;
  }

  function setStatus(st) {
    MP.status = st;
    MP.connected = (st === 'connected');
    if (hooks.onStatus) hooks.onStatus(st);
  }

  function nextRef() { return String(MP.ref++); }

  function topic() { return 'realtime:cat-game-mp:' + MP.roomId; }

  function sendRaw(obj) {
    if (MP.ws && MP.ws.readyState === 1) {
      try { MP.ws.send(JSON.stringify(obj)); } catch (e) {}
    }
  }

  function broadcast(event, payload) {
    if (!MP.enabled || !MP.connected) return;
    sendRaw({
      topic: topic(),
      event: 'broadcast',
      payload: { type: 'broadcast', event, payload },
      ref: nextRef(),
    });
  }

  function trackPresence() {
    if (!MP.connected) return;
    sendRaw({
      topic: topic(),
      event: 'presence',
      payload: {
        type: 'presence',
        event: 'track',
        payload: {
          pid: MP.pid,
          fid: MP.fid,
          a: hooks.getActiveId(),
          n: hooks.getSafeName(),
          role: (() => { try { const x = hooks.getExtraState && hooks.getExtraState(); return x && x.pcr === 1 ? 'catcher' : 'pet'; } catch (e) { return 'pet'; } })(),
          cl: MP.clan ? { id: MP.clan.id, name: MP.clan.name, badgeId: MP.clan.badgeId, ico: MP.clan.ico, color: MP.clan.color } : null,
          ...(MP.clock && MP.clock.room === MP.roomId ? { ck: { s: MP.clock.seq, o: Math.round(MP.clock.off), b: MP.clock.by } } : {}),
        },
      },
      ref: nextRef(),
    });
  }

  function clearRemotes() {
    MP.presence = {};
    MP.worldSeen = {};
    MP.worldClaim = null;
    for (const r of MP.remotes.values()) removeRemote(r);
    MP.remotes.clear();
    MP.knownClans.clear();
    if (MP.clan) registerClan(MP.clan, MP.pid);
  }

  function removeRemote(r) {
    if (!r) return;
    if (r.root && r.root.parent) r.root.parent.remove(r.root);
    if (r.labelEl && r.labelEl.parentNode) r.labelEl.parentNode.removeChild(r.labelEl);
    if (r.mixer) try { r.mixer.stopAllAction(); } catch (e) {}
  }

  function registerClan(cl, memberPid) {
    if (!cl || !cl.id) return;
    let entry = MP.knownClans.get(cl.id);
    if (!entry) {
      entry = {
        id: cl.id, name: cl.name, badgeId: cl.badgeId, ico: cl.ico, color: cl.color,
        members: new Set(), questIdx: cl.questIdx || 0, questN: cl.questN || 0,
      };
      MP.knownClans.set(cl.id, entry);
    }
    if (memberPid) entry.members.add(memberPid);
  }

  function rebuildKnownClans() {
    const prevQ = new Map();
    for (const [k, v] of MP.knownClans) prevQ.set(k, [v.questIdx, v.questN]);
    MP.knownClans.clear();
    if (MP.clan) registerClan(MP.clan, MP.pid);
    for (const r of MP.remotes.values()) {
      if (r.clan) registerClan(r.clan, r.pid);
    }
    for (const [k, v] of MP.knownClans) {
      if (prevQ.has(k) && (!MP.clan || MP.clan.id !== k)) {
        const [qi, qn] = prevQ.get(k);
        v.questIdx = qi; v.questN = qn;
      }
    }
  }

  async function ensureRemote(data) {
    if (!data || typeof data.pid !== 'string' || data.pid === MP.pid) return null;
    for (const k of ['x', 'y', 'z', 'yaw']) if (data[k] != null && !Number.isFinite(data[k])) return null;
    if (!['idle', 'walk', 'run', 'jump', 'sleep', 'cute', 'sniff', 'attack', 'getup', 'idle1', 'idle2'].includes(data.an)) data.an = 'idle';
    let r = MP.remotes.get(data.pid);
    const animalId = hooks.validAnimal(data.a) ? data.a : 'luna';
    if (!r) {
      const root = new THREE.Group();
      hooks.scene.add(root);
      const wrap = ensureLabelsWrap();
      const labelEl = document.createElement('div');
      labelEl.className = 'mpLbl';
      wrap.appendChild(labelEl);
      r = {
        pid: data.pid,
        id: animalId,
        cfg: null,
        root,
        model: null,
        mixer: null,
        actions: {},
        bones: {},
        current: null,
        pos: new THREE.Vector3(data.x || 0, data.y || 0, data.z || 0),
        tx: data.x || 0, ty: data.y || 0, tz: data.z || 0,
        yaw: data.yaw || 0, tyaw: data.yaw || 0,
        anim: data.an || 'idle',
        name: hooks.sanitizeName(data.n),
        fid: cleanFid(data.fid),
        role: data.pcr === 1 || data.role === 'catcher' ? 'catcher' : 'pet',
        clan: sanitizeClan(data.cl),
        cageIdx: Number.isInteger(data.cg) && data.cg >= 0 && data.cg < 24 ? data.cg : -1,
        scarf: null,
        labelEl,
        seenAt: performance.now(),
        loading: true,
      };
      root.position.copy(r.pos);
      root.rotation.y = r.yaw;
      MP.remotes.set(data.pid, r);
      hooks.buildBody(animalId).then(body => {
        if (!MP.remotes.has(r.pid)) return;
        hooks.attachBody(r, body);
        r.loading = false;
        hooks.playAnimOn(r, r.anim || 'idle', 0);
      }).catch(() => { r.loading = false; });
    } else {
      if (r.id !== animalId && !r.loading) {
        r.id = animalId;
        r.loading = true;
        hooks.buildBody(animalId).then(body => {
          if (!MP.remotes.has(r.pid)) return;
          hooks.attachBody(r, body);
          r.loading = false;
          hooks.playAnimOn(r, r.anim || 'idle', 0);
        }).catch(() => { r.loading = false; });
      }
      r.tx = data.x ?? r.tx;
      r.ty = data.y ?? r.ty;
      r.tz = data.z ?? r.tz;
      r.tyaw = data.yaw ?? r.tyaw;
      r.anim = data.an || 'idle';
      r.name = hooks.sanitizeName(data.n);
      if (cleanFid(data.fid)) r.fid = cleanFid(data.fid);
      if (data.pcr === 1 || data.role === 'catcher') r.role = 'catcher'; else if (data.pcr === 0) r.role = 'pet';
      const prevCage = r.cageIdx;
      r.cageIdx = Number.isInteger(data.cg) && data.cg >= 0 && data.cg < 24 ? data.cg : -1;
      const prevClanId = r.clan && r.clan.id;
      r.clan = sanitizeClan(data.cl);
      if (r.clan && MP.clan && r.clan.id === MP.clan.id && r.clan.questIdx === MP.clan.questIdx && r.clan.questN > (MP.clan.questN || 0)) {
        MP.clan.questN = r.clan.questN;
        if (hooks.onClanUi) hooks.onClanUi();
      }
      if ((r.clan && r.clan.id) !== prevClanId) rebuildKnownClans();
      if (r.cageIdx >= 0 && prevCage < 0) {
        notifyCaged(r);
      }
      r.seenAt = performance.now();
    }
    return r;
  }

  function notifyCaged(r) {
    const now = performance.now();
    if (now - (MP.lastCagedAlert[r.pid] || 0) < 10000) return;
    MP.lastCagedAlert[r.pid] = now;
    const isClan = !!(MP.clan && r.clan && r.clan.id === MP.clan.id);
    hooks.chip((isClan ? '🛡️ ' : '🚨 ') + r.name + ' 🔒 🔓');
    setTimeout(() => { if (hooks.unchipIf) hooks.unchipIf(r.name); }, 5500);
  }


  // ---------- session day/night clock ----------
  // Every player in a room derives the time of day from a shared server clock plus a shared offset:
  //   gameTime = ((serverNow + off) mod DAY_CYCLE_MS) / DAY_CYCLE_MS
  // The offset lives in each player's presence (ck) and in localStorage, so late joiners read it straight
  // from presence_state and a room keeps its time even after everyone leaves. Manual changes bump seq.
  MP.serverNow = function () {
    // Date header of this site (same origin) (1 s resolution) + half the round trip; fallback: local clock
    return Date.now() + (MP.srvOff || 0);
  };
  function sampleServerClock() {
    const t0 = Date.now();
    // Same-origin request: browsers only expose the Date header to scripts on same-origin responses.
    const url = new URL('./manifest.webmanifest', location.href).href;
    return fetch(url, { method: 'HEAD', cache: 'no-store' }).then(res => {
      const d = Date.parse(res.headers.get('date') || '');
      if (!Number.isFinite(d)) return;
      const t1 = Date.now();
      const off = d + 500 - (t0 + t1) / 2; // Date is truncated to the second: +500 ms centres it
      // keep the sample with the smallest round trip (least uncertainty)
      if (MP.srvRtt == null || (t1 - t0) <= MP.srvRtt) { MP.srvOff = off; MP.srvRtt = t1 - t0; }
    }).catch(() => {});
  }
  MP.sampleServerClock = sampleServerClock;

  function clockBeats(a, b) { // deterministic winner between two clocks: higher seq, then smaller author pid
    if (!b) return true;
    if (a.seq !== b.seq) return a.seq > b.seq;
    return String(a.by) < String(b.by);
  }
  function setClock(c, why) {
    const room = MP.roomId;
    const changed = !MP.clock || MP.clock.room !== room || MP.clock.seq !== c.seq || MP.clock.off !== c.off || MP.clock.by !== c.by;
    MP.clock = { room, seq: c.seq, off: c.off, by: c.by };
    saveClock(room, MP.clock);
    if (changed) { trackPresence(); if (hooks.onClock) hooks.onClock(MP.clock, why); }
  }
  function presenceClocks() {
    const out = [];
    for (const [k, v] of Object.entries(MP.presence || {})) {
      const metas = v && Array.isArray(v.metas) ? v.metas : [];
      for (const m of metas) if (m && m.ck && Number.isFinite(m.ck.o) && Number.isFinite(m.ck.s)) out.push({ seq: m.ck.s, off: m.ck.o, by: m.ck.b || k });
    }
    return out;
  }
  function reconcileClock(why) {
    if (!MP.enabled) return;
    const room = MP.roomId;
    if (!MP.clock || MP.clock.room !== room) {
      const saved = loadClock(room);
      MP.clock = saved ? { room, seq: saved.seq, off: saved.off, by: saved.by } : null;
    }
    let best = MP.clock;
    for (const c of presenceClocks()) if (!best || clockBeats(c, best)) best = { room, seq: c.seq, off: c.off, by: c.by };
    if (!best) {
      // Nobody in this room has a clock yet: keep the natural rhythm (offset 0) and claim it.
      best = { room, seq: 0, off: 0, by: MP.pid };
    }
    setClock(best, why);
  }
  MP.reconcileClock = reconcileClock;
  // Change the shared time of day (manual day/night toggle). Everyone adopts the new offset.
  MP.setClockOffset = function (off) {
    if (!MP.enabled) return;
    const cur = MP.clock && MP.clock.room === MP.roomId ? MP.clock : { seq: 0 };
    const c = { seq: (cur.seq || 0) + 1, off, by: MP.pid };
    setClock(c, 'local');
    broadcast('clock', { pid: MP.pid, s: c.seq, o: Math.round(c.off), b: c.by });
  };
  MP.getClock = function () { return MP.enabled && MP.clock && MP.clock.room === MP.roomId ? MP.clock : null; };

  function handleBroadcast(ev, payload) {
    if (!payload) return;
    if (ev === 'clock') {
      if (payload.pid === MP.pid || !Number.isFinite(payload.o) || !Number.isFinite(payload.s)) return;
      const c = { seq: payload.s, off: payload.o, by: payload.b || payload.pid };
      const cur = MP.clock && MP.clock.room === MP.roomId ? MP.clock : null;
      if (!cur || clockBeats(c, cur)) setClock(c, 'remote');
      return;
    }
    if (payload.pid === MP.pid) return;
    if (ev === 'friend_req' || ev === 'friend_acc') { handleFriendEvent(ev, payload); return; }
    if (ev === 'state') {
      if (typeof payload.pid === 'string') MP.worldSeen[payload.pid] = performance.now();
      const prev = MP.remotes.get(payload.pid);
      const tnow = performance.now();
      ensureRemote(payload).then(r => {
        if (!r) return;
        if (prev === r && r.rxAt) {
          const gap = (tnow - r.rxAt) / 1000;
          if (gap > 0.03 && gap < 0.6) {
            r.vx = (r.tx - r.rx) / gap; r.vz = (r.tz - r.rz) / gap;
            const sp = Math.hypot(r.vx, r.vz);
            if (sp > 9) { r.vx *= 9 / sp; r.vz *= 9 / sp; }
          } else { r.vx = 0; r.vz = 0; }
          r.rx = r.tx; r.rz = r.tz;
        } else { r.vx = 0; r.vz = 0; r.rx = r.tx; r.rz = r.tz; }
        r.rxAt = tnow;
        if (typeof payload.role === 'string') r.polRole = payload.role === 'police';
        if (hooks.onRemoteState) { try { hooks.onRemoteState(r, payload); } catch (e) {} }
      }).catch(() => {});
      if (!prev && hooks.onRemoteState) setTimeout(() => { const rr = MP.remotes.get(payload.pid); if (rr) { try { hooks.onRemoteState(rr, payload); } catch (e) {} } }, 0);
    } else if (ev === 'chat') {
      const r = MP.remotes.get(payload.pid);
      const it = hooks.findWheelItem(payload.itemId);
      if (!it) return;
      if (r) {
        const line = hooks.wheelLineFor(it, r.id);
        hooks.headBubble(r, it.icon, it.label);
        const cat = hooks.getCat();
        const near = cat && Math.hypot(cat.pos.x - r.pos.x, cat.pos.z - r.pos.z) < 14;
        if (near) {
          if (hooks.canTalk(r.id) && line) hooks.say(line, r.id);
          else hooks.animalSound(r.id, 'auto');
        }
      }
      if (MP.clan && payload.clanId && payload.clanId === MP.clan.id) {
        pushClanChat(hooks.sanitizeName(payload.name), it.icon, it.label, MP.clan.ico);
      }
    } else if (ev === 'clan_quest') {
      if (!MP.clan || payload.clanId !== MP.clan.id) return;
      applyClanQuestDelta(payload.questId, payload.n || 1, false);
    } else if (ev === 'rescue') {
      if (payload.targetPid === MP.pid) {
        hooks.onRescuedByFriend(hooks.sanitizeName(payload.byName));
      }
    } else if (/^pol_/.test(ev || '')) {
      // Purrvale Pet Police: role, Police Car, arrests and Time-Out Jail state
      if (hooks.onWorldEvent) { try { hooks.onWorldEvent(ev, payload); } catch (e) { console.warn('police sync', e); } }
    } else if (/^boss_/.test(ev || '')) {
      // Multiplayer Team Boss Fights (Big Robo-Vac): host snapshots, hits, combos, rally, victory
      if (typeof payload.pid === 'string') MP.worldSeen[payload.pid] = performance.now();
      if (hooks.onWorldEvent) { try { hooks.onWorldEvent(ev, payload); } catch (e) { console.warn('team boss sync', e); } }
    } else if (ev === 'ac_snap' || ev === 'ac_act' || ev === 'ac_claim') {
      // Shared Animal Catchers / van world state (host snapshots + player actions)
      if (typeof payload.pid === 'string') MP.worldSeen[payload.pid] = performance.now();
      if (hooks.onWorldEvent) { try { hooks.onWorldEvent(ev, payload); } catch (e) { console.warn('world sync', e); } }
    } else if (hooks.onEvent && /^pc_/.test(ev || '')) {
      try { hooks.onEvent(ev, payload); } catch (e) {}
    } else if (ev === 'caged') {
      const r = MP.remotes.get(payload.pid);
      if (r && Number.isInteger(payload.cageIdx) && payload.cageIdx >= 0 && payload.cageIdx < 24) { r.cageIdx = payload.cageIdx; notifyCaged(r); }
    }
  }

  function pushClanChat(from, ico, label, badge) {
    MP.clanChat.push({ from, ico, label, badge: badge || '🐾', ts: Date.now() });
    if (MP.clanChat.length > 20) MP.clanChat.shift();
    if (hooks.onClanUi) hooks.onClanUi();
  }

  function handleMessage(raw) {
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    if (m.event === 'phx_reply' && m.topic === topic()) {
      if (m.payload && m.payload.status === 'ok' && !MP.connected) {
        setStatus('connected');
        MP.reconnDelay = 1200;
        sampleServerClock().then(() => { if (hooks.onClock && MP.clock) hooks.onClock(MP.clock, 'server'); });
        reconcileClock('join');
        trackPresence();
        MP.sendStateNow();
      }
    } else if (m.event === 'presence_state') {
      MP.presence = m.payload || {};
      reconcileClock('presence');
      // Automatic room overflow for public rooms: if 30 others were already here, move to the next open world
      const others = Object.keys(MP.presence).filter(k => k !== MP.pid).length;
      if (!MP.roomCode && MP.roomId.startsWith('pub-') && others >= MAX_ROOM_PLAYERS) {
        const next = MP.nextOverflowRoom(MP.pubIdx);
        if (next && next !== MP.roomId) {
          MP.pubIdx = parseInt(next.slice(4), 10) || MP.pubIdx;
          MP.connect(next, null);
          if (hooks.onRoomChange) hooks.onRoomChange(MP.roomId);
          return;
        }
      }
      syncLobbyTrack();
      friendsUiSoon();
      if (hooks.onStatus) hooks.onStatus(MP.status);
    } else if (m.event === 'presence_diff') {
      const p = m.payload || {};
      if (p.joins) Object.assign(MP.presence, p.joins);
      if (p.joins) reconcileClock('presence');
      if (p.leaves) {
        for (const k of Object.keys(p.leaves)) {
          delete MP.presence[k];
          const r = MP.remotes.get(k);
          if (r) { removeRemote(r); MP.remotes.delete(k); }
        }
        rebuildKnownClans();
      }
      friendsUiSoon();
      if (hooks.onStatus) hooks.onStatus(MP.status);
    } else if (m.event === 'broadcast' && m.payload) {
      handleBroadcast(m.payload.event, m.payload.payload);
    }
  }

  // ---- Lobby presence (live room counts BEFORE joining) : channel cat-game-mp:lobby ----
  // Separate lightweight socket; players only track themselves while inside a public room pub-N.
  const LB = { ws: null, joined: false, want: false, ref: 1, hb: null, reconn: null, delay: 1500, state: {}, trackedRoom: null };
  MP.lobby = { counts: {}, total: 0, ready: false };

  function lbSend(obj) {
    if (LB.ws && LB.ws.readyState === 1) { try { LB.ws.send(JSON.stringify(obj)); } catch (e) {} }
  }
  function lbRef() { return 'L' + (LB.ref++); }

  function lobbyTrackPayload() {
    let role = 'pet';
    try { const x = hooks.getExtraState && hooks.getExtraState(); if (x && x.pcr === 1) role = 'catcher'; } catch (e) {}
    let a = 'luna'; try { a = hooks.getActiveId() || 'luna'; } catch (e) {}
    let n = 'Sunny'; try { n = hooks.getSafeName() || 'Sunny'; } catch (e) {}
    return { pid: MP.pid, room: MP.roomId, fid: MP.fid, n, a, role };
  }
  // Re-track lobby presence when our name / animal / role changes (keeps friends' list accurate)
  MP.refreshLobbyIdentity = function () {
    if (!LB.joined || !LB.trackedRoom) return;
    const pl = lobbyTrackPayload();
    const key = JSON.stringify(pl);
    if (LB._identKey === key) return;
    LB._identKey = key;
    lbSend({ topic: LOBBY_TOPIC, event: 'presence', payload: { type: 'presence', event: 'track', payload: pl }, ref: lbRef() });
  };

  function lobbyCountsChanged() {
    const counts = {};
    let total = 0;
    for (const k of Object.keys(LB.state)) {
      const metas = (LB.state[k] && LB.state[k].metas) || [];
      const m = metas[metas.length - 1];
      const room = m && typeof m.room === 'string' ? m.room : null;
      if (!room || !/^pub-\d{1,3}$/.test(room)) continue;
      counts[room] = (counts[room] || 0) + 1;
      total++;
    }
    MP.lobby = { counts, total, ready: LB.joined };
    if (hooks.onLobby) hooks.onLobby(MP.lobby);
    friendsUiSoon();
  }

  function syncLobbyTrack() {
    if (!LB.joined) return;
    const inPublic = MP.enabled && MP.connected && !MP.roomCode && /^pub-\d{1,3}$/.test(MP.roomId);
    if (inPublic) {
      if (LB.trackedRoom === MP.roomId) return;
      LB.trackedRoom = MP.roomId;
      lbSend({ topic: LOBBY_TOPIC, event: 'presence', payload: { type: 'presence', event: 'track', payload: lobbyTrackPayload() }, ref: lbRef() });
    } else if (LB.trackedRoom) {
      LB.trackedRoom = null;
      lbSend({ topic: LOBBY_TOPIC, event: 'presence', payload: { type: 'presence', event: 'untrack', payload: {} }, ref: lbRef() });
    }
  }
  function syncLobbyTrackSoon() { setTimeout(syncLobbyTrack, 0); }

  function lbHandle(raw) {
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (m.event === 'phx_reply' && m.topic === LOBBY_TOPIC) {
      if (m.payload && m.payload.status === 'ok' && !LB.joined) {
        LB.joined = true; LB.delay = 1500; LB.trackedRoom = null;
        syncLobbyTrack();
      }
    } else if (m.topic !== LOBBY_TOPIC) {
      return;
    } else if (m.event === 'presence_state') {
      LB.state = m.payload || {};
      lobbyCountsChanged();
    } else if (m.event === 'presence_diff') {
      const p = m.payload || {};
      if (p.joins) Object.assign(LB.state, p.joins);
      if (p.leaves) for (const k of Object.keys(p.leaves)) {
        const cur = LB.state[k];
        if (!cur) continue;
        const gone = new Set(((p.leaves[k] && p.leaves[k].metas) || []).map(x => x.phx_ref));
        const left = (cur.metas || []).filter(x => !gone.has(x.phx_ref));
        if (left.length) cur.metas = left; else delete LB.state[k];
      }
      lobbyCountsChanged();
    }
  }

  function lbClose() {
    if (LB.hb) { clearInterval(LB.hb); LB.hb = null; }
    if (LB.reconn) { clearTimeout(LB.reconn); LB.reconn = null; }
    if (LB.ws) { try { LB.ws.onclose = null; LB.ws.onerror = null; LB.ws.onmessage = null; LB.ws.close(); } catch (e) {} LB.ws = null; }
    LB.joined = false; LB.trackedRoom = null;
  }

  MP.watchLobby = function () {
    LB.want = true;
    if (LB.ws && (LB.ws.readyState === 0 || LB.ws.readyState === 1)) return;
    lbClose();
    try {
      const ws = new WebSocket(SB_WS);
      LB.ws = ws;
      ws.onopen = () => {
        lbSend({ topic: LOBBY_TOPIC, event: 'phx_join', payload: { config: { broadcast: { self: false, ack: false }, presence: { key: MP.pid } } }, ref: lbRef() });
        LB.hb = setInterval(() => lbSend({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: lbRef() }), 25000);
      };
      ws.onmessage = e => lbHandle(e.data);
      ws.onclose = () => {
        LB.joined = false; LB.trackedRoom = null;
        if (LB.hb) { clearInterval(LB.hb); LB.hb = null; }
        if (!LB.want) return;
        LB.reconn = setTimeout(() => { if (LB.want) { LB.ws = null; MP.watchLobby(); } }, LB.delay);
        LB.delay = Math.min(15000, LB.delay * 1.5);
      };
    } catch (e) {}
  };

  MP.roomCount = function () {
    const n = Object.keys(MP.presence || {}).length;
    return Math.max(1, n, MP.remotes.size + 1);
  };

  MP.lobbyRoomCount = function (roomId) {
    const lob = MP.lobby.counts[roomId] || 0;
    if (MP.enabled && MP.connected && MP.roomId === roomId && !MP.roomCode) return Math.max(MP.roomCount(), lob);
    return lob;
  };

  // Rooms shown in the picker: at least Worlds 1-3, every world that has players, and always one open world at the end
  MP.publicRoomList = function () {
    let maxN = 3;
    for (const k of Object.keys(MP.lobby.counts)) {
      const n = parseInt(k.slice(4), 10);
      if (n > maxN && MP.lobby.counts[k] > 0) maxN = n;
    }
    if (MP.enabled && !MP.roomCode && MP.roomId.startsWith('pub-')) maxN = Math.max(maxN, MP.pubIdx);
    const list = [];
    for (let n = 1; n <= Math.min(MAX_PUBLIC_ROOMS, maxN); n++) {
      const id = 'pub-' + n;
      list.push({ id, n, count: Math.min(MAX_ROOM_PLAYERS, MP.lobbyRoomCount(id)) });
    }
    while (list.length && list[list.length - 1].count >= MAX_ROOM_PLAYERS && list.length < MAX_PUBLIC_ROOMS) {
      const n = list.length + 1;
      list.push({ id: 'pub-' + n, n, count: Math.min(MAX_ROOM_PLAYERS, MP.lobbyRoomCount('pub-' + n)) });
    }
    return list;
  };

  // Quick Join: most active open world (under 30), or World 1 if all are empty; never a full world
  MP.bestPublicRoom = function () {
    const list = MP.publicRoomList();
    let best = null;
    for (const r of list) {
      if (r.count > 0 && r.count < MAX_ROOM_PLAYERS && (!best || r.count > best.count)) best = r;
    }
    if (best) return best;
    for (const r of list) if (r.count < MAX_ROOM_PLAYERS) return r;
    const n = Math.min(MAX_PUBLIC_ROOMS, list.length + 1);
    return { id: 'pub-' + n, n, count: 0 };
  };

  MP.nextOverflowRoom = function (fromIdx) {
    for (let n = fromIdx + 1; n <= MAX_PUBLIC_ROOMS; n++) {
      if (MP.lobbyRoomCount('pub-' + n) < MAX_ROOM_PLAYERS) return 'pub-' + n;
    }
    for (let n = 1; n < fromIdx; n++) if (MP.lobbyRoomCount('pub-' + n) < MAX_ROOM_PLAYERS) return 'pub-' + n;
    return null;
  };

  MP.publicWorldName = function (roomId = MP.roomId) {
    const m = /^pub-(\d+)$/.exec(roomId || '');
    return m ? 'World ' + m[1] : '';
  };

  MP.maxRoomPlayers = MAX_ROOM_PLAYERS;

  function disconnectWs() {
    syncLobbyTrackSoon();

    if (MP.hbTimer) { clearInterval(MP.hbTimer); MP.hbTimer = null; }
    if (MP.reconnTimer) { clearTimeout(MP.reconnTimer); MP.reconnTimer = null; }
    if (MP.ws) {
      try { MP.ws.onclose = null; MP.ws.onerror = null; MP.ws.onmessage = null; MP.ws.close(); } catch (e) {}
      MP.ws = null;
    }
    MP.connected = false;
  }

  MP.connect = function (roomId, codeArr = null) {
    disconnectWs();
    clearRemotes();
    MP.enabled = true;
    MP.roomId = roomId || 'pub-1';
    if (/^pub-\d+$/.test(MP.roomId)) MP.pubIdx = parseInt(MP.roomId.slice(4), 10) || 1;
    MP.presence = {};
    { const saved = loadClock(MP.roomId); MP.clock = saved ? { room: MP.roomId, seq: saved.seq, off: saved.off, by: saved.by } : null; }
    MP.roomCode = codeArr ? codeArr.slice(0, 4) : null;
    setStatus('connecting');
    try {
      const ws = new WebSocket(SB_WS);
      MP.ws = ws;
      ws.onopen = () => {
        sendRaw({
          topic: topic(),
          event: 'phx_join',
          payload: { config: { broadcast: { self: false, ack: false }, presence: { key: MP.pid } } },
          ref: nextRef(),
        });
        MP.hbTimer = setInterval(() => {
          sendRaw({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: nextRef() });
        }, 25000);
      };
      ws.onmessage = e => handleMessage(e.data);
      ws.onerror = () => {
        if (MP.enabled) setStatus('reconnecting');
      };
      ws.onclose = () => {
        if (!MP.enabled) return;
        setStatus('reconnecting');
        if (MP.hbTimer) { clearInterval(MP.hbTimer); MP.hbTimer = null; }
        MP.reconnTimer = setTimeout(() => {
          if (MP.enabled) MP.connect(MP.roomId, MP.roomCode);
        }, MP.reconnDelay);
        MP.reconnDelay = Math.min(12000, MP.reconnDelay * 1.5);
      };
    } catch (e) {
      setStatus('offline');
    }
  };

  MP.disconnect = function () {
    MP.enabled = false;
    disconnectWs();
    syncLobbyTrackSoon();
    clearRemotes();
    if (MP.localScarf && MP.localScarf.parent) MP.localScarf.parent.remove(MP.localScarf);
    MP.localScarf = null;
    setStatus('offline');
  };

  MP.sendStateNow = function () {
    if (!MP.enabled || !MP.connected) return;
    const cat = hooks.getCat();
    if (!cat || !cat.pos) return;
    const st = {
      pid: MP.pid,
      fid: MP.fid,
      a: hooks.getActiveId(),
      n: hooks.getSafeName(),
      x: +cat.pos.x.toFixed(2),
      y: +cat.pos.y.toFixed(2),
      z: +cat.pos.z.toFixed(2),
      yaw: +cat.yaw.toFixed(2),
      an: hooks.getAnim() || 'idle',
      cl: MP.clan ? {
        id: MP.clan.id, name: MP.clan.name, badgeId: MP.clan.badgeId,
        ico: MP.clan.ico, color: MP.clan.color,
        questIdx: MP.clan.questIdx, questN: MP.clan.questN,
      } : null,
      cg: hooks.getCageIdx(),
      role: (() => { try { const P = typeof window !== 'undefined' && window.__pol; return P && P.on ? 'police' : 'pet'; } catch (e) { return 'pet'; } })(),
    };
    try { if (hooks.getExtraState) Object.assign(st, hooks.getExtraState() || {}); } catch (e) {}
    try { if (typeof window !== 'undefined' && window.__pol && window.__pol.on) st.role = 'police'; } catch (e) {}
    broadcast('state', st);
  };

  // ---- Shared world (Animal Catchers) sync transport ----
  MP.sendWorld = function (event, payload) {
    if (!MP.enabled || !MP.connected) return false;
    broadcast(event, Object.assign({ pid: MP.pid }, payload || {}));
    return true;
  };

  // Players currently in this room: self + presence members we have heard from recently.
  // A member that stopped sending (crashed tab / lost network before presence leave) counts as stale.
  MP.roomPlayers = function () {
    const now = performance.now();
    const ids = new Set([MP.pid]);
    const add = (k) => {
      if (typeof k !== 'string' || !k) return;
      const r = MP.remotes.get(k);
      const seen = Math.max(MP.worldSeen[k] || 0, r ? r.seenAt : 0);
      if (seen && now - seen > 7000) return; // stale
      ids.add(k);
    };
    for (const k of Object.keys(MP.presence || {})) add(k);
    for (const k of MP.remotes.keys()) add(k);
    return [...ids].sort();
  };

  // Deterministic host: lowest active player id, unless a failover claimant (still present) keeps the role,
  // so a lower-id player joining later never yanks the simulation away from the current host.
  MP.worldHostId = function () {
    if (!MP.enabled || !MP.connected) return MP.pid;
    const ids = MP.roomPlayers();
    if (MP.worldClaim && ids.includes(MP.worldClaim)) return MP.worldClaim;
    return ids[0] || MP.pid;
  };
  MP.isWorldHost = function () { return MP.worldHostId() === MP.pid; };

  MP.sendEvent = function (ev, payload) {
    if (!MP.enabled || !MP.connected || !/^pc_/.test(ev)) return false;
    broadcast(ev, Object.assign({ pid: MP.pid }, payload || {}));
    return true;
  };

  MP.sendChat = function (itemId) {
    if (!MP.enabled || !MP.connected) return;
    const it = hooks.findWheelItem(itemId);
    if (!it) return;
    broadcast('chat', {
      pid: MP.pid,
      itemId,
      name: hooks.getSafeName(),
      clanId: MP.clan ? MP.clan.id : null,
    });
    if (MP.clan) pushClanChat(hooks.getSafeName(), it.icon, it.label, MP.clan.ico);
  };

  MP.sendCaged = function (cageIdx) {
    if (!MP.enabled || !MP.connected) return;
    broadcast('caged', { pid: MP.pid, cageIdx, name: hooks.getSafeName() });
    MP.sendStateNow();
  };

  MP.sendRescue = function (targetPid, cageIdx) {
    if (!MP.enabled || !MP.connected) return;
    broadcast('rescue', { pid: MP.pid, targetPid, cageIdx, byName: hooks.getSafeName() });
    MP.addClanQuestProgress('rescue', 1);
  };

  MP.remoteInCage = function (cageIdx) {
    for (const r of MP.remotes.values()) {
      if (r.cageIdx === cageIdx) return r;
    }
    return null;
  };

  // ---- Clans ----
  MP.createClan = function (badgeId, nameIdx) {
    const badge = CLAN_BADGES.find(b => b.id === badgeId) || CLAN_BADGES[0];
    const name = CLAN_NAMES[nameIdx % CLAN_NAMES.length] || CLAN_NAMES[0];
    const id = 'cl_' + badge.id + '_' + (nameIdx % CLAN_NAMES.length);
    MP.clan = { id, name, badgeId: badge.id, ico: badge.ico, color: badge.color, questIdx: 0, questN: 0 };
    MP.clanChat = [];
    registerClan(MP.clan, MP.pid);
    trackPresence();
    MP.sendStateNow();
    if (hooks.onClanUi) hooks.onClanUi();
    return MP.clan;
  };

  MP.joinClan = function (clanId) {
    const c = MP.knownClans.get(clanId);
    if (!c) return null;
    MP.clan = {
      id: c.id, name: c.name, badgeId: c.badgeId, ico: c.ico, color: c.color,
      questIdx: c.questIdx || 0, questN: c.questN || 0,
    };
    c.members.add(MP.pid);
    trackPresence();
    MP.sendStateNow();
    if (hooks.onClanUi) hooks.onClanUi();
    return MP.clan;
  };

  MP.leaveClan = function () {
    if (!MP.clan) return;
    const oldId = MP.clan.id;
    MP.clan = null;
    const c = MP.knownClans.get(oldId);
    if (c) c.members.delete(MP.pid);
    if (MP.localScarf && MP.localScarf.parent) MP.localScarf.parent.remove(MP.localScarf);
    MP.localScarf = null;
    trackPresence();
    MP.sendStateNow();
    if (hooks.onClanUi) hooks.onClanUi();
  };

  function applyClanQuestDelta(questId, n, sendNet) {
    if (!MP.clan) return;
    const q = CLAN_QUESTS[MP.clan.questIdx % CLAN_QUESTS.length];
    if (!q || q.id !== questId) return;
    MP.clan.questN = Math.min(q.goal, (MP.clan.questN || 0) + n);
    if (sendNet) broadcast('clan_quest', { pid: MP.pid, clanId: MP.clan.id, questId, n });
    if (MP.clan.questN >= q.goal) {
      const cat = hooks.getCat();
      if (cat && cat.pos) {
        hooks.worldCoin(q.reward, cat.pos.x, cat.pos.y + 0.8, cat.pos.z);
        hooks.spawnHeart(cat.pos.x, cat.pos.y + 1.2, cat.pos.z, '🏆');
      }
      hooks.addActXp(1);
      try { hooks.sfx.fanfare && hooks.sfx.fanfare(); } catch (e) {}
      MP.clan.questIdx = (MP.clan.questIdx + 1) % CLAN_QUESTS.length;
      MP.clan.questN = 0;
    }
    if (hooks.onClanUi) hooks.onClanUi();
  }

  MP.addClanQuestProgress = function (questId, n = 1) {
    if (!MP.enabled || !MP.clan) return;
    applyClanQuestDelta(questId, n, true);
  };

  // ---- Per-frame update ----
  MP.update = function (dt) {
    if (!MP.enabled) return;
    const cat = hooks.getCat();
    // Update local player's fitted 3D Clan Collar / Scarf
    MP.localScarf = updateClanScarf(cat, MP.localScarf, MP.clan ? MP.clan.color : null);

    // Broadcast local state at ~7.5 Hz while moving, slow heartbeat while still (keeps 30-player rooms light)
    // Wall-clock timing (not frame dt) so heartbeats keep real-time pace even when a phone renders slowly
    const wallNow = performance.now();
    if (wallNow >= (MP.sendNextAt || 0)) {
      const drivingNow = !!((typeof window !== 'undefined' && window.__pc && window.__pc.driving) || (typeof window !== 'undefined' && window.__pol && window.__pol.driving));
      MP.sendNextAt = wallNow + (drivingNow ? SEND_DRIVE_INTERVAL : SEND_MOVE_INTERVAL) * 1000;
      if (cat && cat.pos) {
        const an = hooks.getAnim() || 'idle';
        const moved = !MP._lastSent || Math.abs(cat.pos.x - MP._lastSent.x) > 0.01 || Math.abs(cat.pos.y - MP._lastSent.y) > 0.01 ||
          Math.abs(cat.pos.z - MP._lastSent.z) > 0.01 || Math.abs(cat.yaw - MP._lastSent.yaw) > 0.01 || an !== MP._lastSent.an ||
          hooks.getCageIdx() !== MP._lastSent.cg || hooks.getActiveId() !== MP._lastSent.a;
        if (moved || wallNow - (MP.lastSentAt || 0) >= SEND_IDLE_INTERVAL * 1000) {
          MP._lastSent = { x: cat.pos.x, y: cat.pos.y, z: cat.pos.z, yaw: cat.yaw, an, cg: hooks.getCageIdx(), a: hooks.getActiveId() };
          MP.lastSentAt = wallNow;
          MP.sendStateNow();
        }
      }
    }

    const now = performance.now();
    const cam = hooks.camera;
    const hide = hooks.getHide();

    for (const [k, r] of MP.remotes) {
      if (now - r.seenAt > STALE_SEC * 1000) {
        removeRemote(r);
        MP.remotes.delete(k);
        rebuildKnownClans();
        continue;
      }
      // If caged, snap cleanly to that kennel cage
      if (r.cageIdx >= 0 && hide && hide.cages && hide.cages[r.cageIdx]) {
        const cg = hide.cages[r.cageIdx];
        r.pos.set(cg.x, 0.06, cg.z);
        r.yaw = 0;
      } else {
        // dead reckoning: extrapolate a little past the last packet (max ~0.3 s) so motion stays smooth between updates
        const age = Math.min(0.3, Math.max(0, (now - (r.rxAt || now)) / 1000 - SEND_MOVE_INTERVAL));
        const gx = r.tx + (r.vx || 0) * age, gz = r.tz + (r.vz || 0) * age;
        const jump = Math.hypot(gx - r.pos.x, gz - r.pos.z) > 6; // teleport / respawn: snap
        const f = jump ? 1 : Math.min(1, dt * 10);
        r.tx2 = gx; r.tz2 = gz;
        r.pos.x += (gx - r.pos.x) * f;
        r.pos.y += (r.ty - r.pos.y) * f;
        r.pos.z += (gz - r.pos.z) * f;
        let da = r.tyaw - r.yaw;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        r.yaw += da * f;
      }
      r.root.position.copy(r.pos);
      r.root.rotation.y = r.yaw;
      if (r.mixer) {
        r.mixer.update(dt);
        hooks.playAnimOn(r, r.cageIdx >= 0 ? 'idle' : (r.anim || 'idle'), 0.16);
      }
      // Fitted 3D Clan Collar / Scarf on remote animal's neck bone
      r.scarf = updateClanScarf(r, r.scarf, r.clan ? r.clan.color : null);

      // Project floating name + clan badge pill
      if (r.labelEl && cam) {
        _v.set(r.pos.x, r.pos.y + 0.98, r.pos.z).project(cam);
        const dist = cat ? Math.hypot(cat.pos.x - r.pos.x, cat.pos.z - r.pos.z) : 0;
        if (r.pcHiddenInVeh || _v.z > 1 || dist > 38) {
          r.labelEl.style.display = 'none';
        } else {
          r.labelEl.style.display = '';
          r.labelEl.style.left = ((_v.x + 1) / 2 * window.innerWidth) + 'px';
          r.labelEl.style.top = ((1 - _v.y) / 2 * window.innerHeight) + 'px';
          const isClan = !!(MP.clan && r.clan && r.clan.id === MP.clan.id);
          r.labelEl.className = 'mpLbl' + (isClan ? ' clan' : '') + (r.cageIdx >= 0 ? ' caged' : '');
          const badge = r.clan ? '<span class="mpBdg" style="background:' + r.clan.color + '">' + r.clan.ico + '</span>' : '';
          const lock = r.cageIdx >= 0 ? ' 🔒' : '';
          const heart = isFriendRemote(r) ? '<span class="mpFrHeart">💛</span> ' : '';
          const txt = heart + badge + r.name + lock;
          if (r.labelEl._txt !== txt) { r.labelEl.innerHTML = txt; r.labelEl._txt = txt; }
        }
      }
    }
  };

  // Minimap markers for remote players, clanmates, and caged friends
  MP.minimapDots = function () {
    const out = [];
    for (const r of MP.remotes.values()) {
      const isClan = !!(MP.clan && r.clan && r.clan.id === MP.clan.id);
      out.push({
        x: r.pos.x,
        z: r.pos.z,
        friend: isFriendRemote(r),
        clan: isClan,
        color: isClan ? MP.clan.color : '#5fc4ff',
        caged: r.cageIdx >= 0,
      });
    }
    return out;
  };

  MP.playerCount = function () {
    return Math.max(1, MP.remotes.size + 1);
  };

  MP.codeString = function (arr = MP.roomCode) {
    if (!arr || arr.length !== 4) return '';
    return arr.map(i => CODE_ICONS[i % CODE_ICONS.length]).join(' ');
  };

  MP.codeToRoomId = function (arr) {
    return 'code-' + arr.map(i => i % CODE_ICONS.length).join('-');
  };


  // ===================== Kid-safe Friends list (zero typing, zero personal info) =====================
  // Friends live in save.friends: [{ id, name, animal, role, addedAt }]. Guests keep them in localStorage;
  // signed-in accounts get them cloud-saved automatically because accounts.js syncs the whole game save.
  function cleanFid(v) { return (typeof v === 'string' && /^f_[a-z0-9]{6,24}$/.test(v)) ? v : null; }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  const ANIMAL_PICS = { luna: 1, lexie: 1, lavender: 1, kitten: 1, puppy: 1 };
  function animalPic(a) { return (typeof a === 'string' && ANIMAL_PICS[a]) ? '<img class="mpFrPic" src="assets/pics/' + a + '.webp" alt="" draggable="false">' : '<span class="mpFrPic mpFrPicFallback">🐾</span>'; }
  function cleanAnimal(a) { return (typeof a === 'string' && /^[a-z_]{2,20}$/.test(a)) ? a : 'luna'; }
  function cleanRole(r) { return r === 'catcher' ? 'catcher' : 'pet'; }
  function safeName(n) { try { return hooks.sanitizeName(n); } catch (e) { return 'Sunny'; } }
  function myName() { try { return hooks.getSafeName() || 'Sunny'; } catch (e) { return 'Sunny'; } }
  function myAnimal() { try { return cleanAnimal(hooks.getActiveId()); } catch (e) { return 'luna'; } }
  function myRole() { try { const x = hooks.getExtraState && hooks.getExtraState(); return x && x.pcr === 1 ? 'catcher' : 'pet'; } catch (e) { return 'pet'; } }

  function friendsArr() {
    let sv = null; try { sv = hooks.getSave && hooks.getSave(); } catch (e) {}
    if (!sv) { MP._memFriends = MP._memFriends || []; return MP._memFriends; }
    if (!Array.isArray(sv.friends)) sv.friends = [];
    const seen = new Set();
    sv.friends = sv.friends.filter(f => {
      if (!f || !cleanFid(f.id) || f.id === MP.fid || seen.has(f.id)) return false;
      seen.add(f.id); return true;
    }).slice(0, 60);
    return sv.friends;
  }
  function saveFriends() { try { if (hooks.persist) hooks.persist(); } catch (e) {} }
  function isFriendId(id) { return !!id && friendsArr().some(f => f.id === id); }
  function presenceMeta(pid) {
    const v = MP.presence && MP.presence[pid];
    const metas = v && Array.isArray(v.metas) ? v.metas : [];
    return metas.length ? metas[metas.length - 1] : null;
  }
  function isFriendRemote(r) {
    if (!r) return false;
    let id = r.fid;
    if (!id) { const pm = presenceMeta(r.pid); id = pm && cleanFid(pm.fid); }
    return isFriendId(id);
  }
  function addFriend(info) {
    const id = cleanFid(info && info.id);
    if (!id || id === MP.fid) return false;
    const arr = friendsArr();
    const ex = arr.find(f => f.id === id);
    if (ex) { if (info.name) ex.name = safeName(info.name); if (info.animal) ex.animal = cleanAnimal(info.animal); return false; }
    arr.push({ id, name: safeName(info.name), animal: cleanAnimal(info.animal), role: cleanRole(info.role), addedAt: Date.now() });
    saveFriends();
    return true;
  }
  function removeFriend(id) {
    const arr = friendsArr();
    const i = arr.findIndex(f => f.id === id);
    if (i < 0) return false;
    arr.splice(i, 1);
    saveFriends();
    return true;
  }

  const FR = { sent: new Map(), incoming: [], toastEl: null, toastTimer: null, uiTimer: null, built: false };

  // Players in this room (not me) with their stable friend id
  function roomPeers() {
    const out = [];
    const ids = new Set();
    for (const k of Object.keys(MP.presence || {})) ids.add(k);
    for (const k of MP.remotes.keys()) ids.add(k);
    ids.delete(MP.pid);
    for (const pid of ids) {
      const r = MP.remotes.get(pid);
      const m = presenceMeta(pid) || {};
      const id = cleanFid(m.fid) || (r && r.fid) || null;
      if (!id || id === MP.fid) continue;
      out.push({
        pid, id,
        name: safeName(m.n != null ? m.n : (r ? r.name : '')),
        animal: cleanAnimal(m.a || (r && r.id)),
        role: cleanRole(m.role === 'catcher' || (r && r.role === 'catcher') ? 'catcher' : 'pet'),
      });
    }
    out.sort((a, b) => a.name.localeCompare(b.name));
    return out;
  }

  // Online friends from lobby presence: fid -> { room, name, animal, role } (public rooms only)
  function onlineFriends() {
    const map = new Map();
    const st = LB.state || {};
    for (const k of Object.keys(st)) {
      const metas = (st[k] && st[k].metas) || [];
      const m = metas[metas.length - 1];
      if (!m) continue;
      const id = cleanFid(m.fid);
      if (!id || id === MP.fid) continue;
      const room = (typeof m.room === 'string' && /^pub-\d{1,3}$/.test(m.room)) ? m.room : null;
      if (!room) continue;
      map.set(id, { room, name: m.n, animal: m.a, role: m.role });
    }
    // friends in my own room are online even if lobby presence lags
    if (MP.enabled && MP.connected) {
      for (const p of roomPeers()) if (isFriendId(p.id) && !map.has(p.id)) {
        map.set(p.id, { room: (!MP.roomCode && /^pub-\d{1,3}$/.test(MP.roomId)) ? MP.roomId : null, name: p.name, animal: p.animal, role: p.role });
      }
    }
    return map;
  }

  function friendToast(html, ms, cls) {
    let el = FR.toastEl;
    if (!el) {
      el = document.createElement('div');
      el.id = 'mpFriendToast';
      document.body.appendChild(el);
      FR.toastEl = el;
    }
    el.className = 'show' + (cls ? ' ' + cls : '');
    el.innerHTML = html;
    if (FR.toastTimer) clearTimeout(FR.toastTimer);
    FR.toastTimer = setTimeout(() => { el.classList.remove('show'); FR.toastTimer = null; showNextIncoming(); }, ms || 4000);
    return el;
  }

  function showNextIncoming() {
    if (FR.toastTimer && FR.toastEl && FR.toastEl.classList.contains('req')) return; // a request card is showing
    while (FR.incoming.length) {
      const q = FR.incoming.shift();
      if (isFriendId(q.fromId)) continue;
      const el = friendToast(
        '<div class="mfTxt">💛 <b>' + esc(q.fromName) + '</b> wants to be friends!</div>' +
        '<div class="mfActs"><button type="button" class="mfYes" aria-label="yes friends">✅ Yes</button><button type="button" class="mfNo" aria-label="no thanks">❌ No</button></div>',
        20000, 'req');
      el.querySelector('.mfYes').onclick = () => {
        addFriend({ id: q.fromId, name: q.fromName, animal: q.fromAnimal, role: q.fromRole });
        broadcast('friend_acc', { pid: MP.pid, type: 'friend_acc', fromId: MP.fid, fromName: myName(), fromAnimal: myAnimal(), fromRole: myRole(), toId: q.fromId });
        if (FR.toastTimer) clearTimeout(FR.toastTimer);
        friendToast('<div class="mfTxt">💛 You and <b>' + esc(q.fromName) + '</b> are now friends!</div>', 4000);
        renderFriendsUi();
      };
      el.querySelector('.mfNo').onclick = () => {
        if (FR.toastTimer) clearTimeout(FR.toastTimer);
        el.classList.remove('show'); FR.toastTimer = null;
        showNextIncoming();
      };
      return;
    }
  }

  function handleFriendEvent(ev, p) {
    const fromId = cleanFid(p.fromId), toId = cleanFid(p.toId);
    if (!fromId || toId !== MP.fid || fromId === MP.fid) return;
    const fromName = safeName(p.fromName);
    if (ev === 'friend_req') {
      if (isFriendId(fromId)) {
        // already friends: confirm back so their list catches up too
        broadcast('friend_acc', { pid: MP.pid, type: 'friend_acc', fromId: MP.fid, fromName: myName(), fromAnimal: myAnimal(), fromRole: myRole(), toId: fromId });
        return;
      }
      if (FR.incoming.some(q => q.fromId === fromId)) return;
      FR.incoming.push({ fromId, fromName, fromAnimal: cleanAnimal(p.fromAnimal), fromRole: cleanRole(p.fromRole) });
      showNextIncoming();
    } else if (ev === 'friend_acc') {
      const wasPending = FR.sent.has(fromId);
      FR.sent.delete(fromId);
      const added = addFriend({ id: fromId, name: fromName, animal: p.fromAnimal, role: p.fromRole });
      if (added || wasPending) friendToast('<div class="mfTxt">💛 You and <b>' + esc(fromName) + '</b> are now friends!</div>', 4500);
      FR.incoming = FR.incoming.filter(q => q.fromId !== fromId);
      renderFriendsUi();
    }
  }

  MP.sendFriendRequest = function (peer) {
    if (!peer || !cleanFid(peer.id) || !MP.enabled || !MP.connected) return false;
    if (isFriendId(peer.id)) return false;
    FR.sent.set(peer.id, Date.now());
    broadcast('friend_req', { pid: MP.pid, type: 'friend_req', fromId: MP.fid, fromName: myName(), fromAnimal: myAnimal(), fromRole: myRole(), toId: peer.id });
    friendToast('<div class="mfTxt">📨 Friend request sent to <b>' + esc(peer.name) + '</b>!</div>', 3000);
    renderFriendsUi();
    return true;
  };
  MP.removeFriend = function (id) { const ok = removeFriend(id); renderFriendsUi(); return ok; };
  MP.isFriend = isFriendId;
  MP.friendsList = function () { return friendsArr().map(f => Object.assign({}, f)); };
  MP.roomPeers = roomPeers;
  MP.onlineFriends = onlineFriends;
  MP._friendDebug = { handle: handleFriendEvent, FR };

  function friendsUiSoon() {
    if (FR.uiTimer) return;
    FR.uiTimer = setTimeout(() => { FR.uiTimer = null; renderFriendsUi(); }, 150);
  }
  MP.refreshFriendsUi = friendsUiSoon;

  function ensureFriendsBoxes() {
    if (FR.built) return;
    const lobby = document.getElementById('mpLobby');
    const rooms = document.getElementById('mpRoomsModal');
    if (lobby && !document.getElementById('mpLobbyFriends')) {
      const d = document.createElement('div'); d.id = 'mpLobbyFriends'; d.className = 'mpFrBox';
      const anchor = lobby.querySelector('#btnMpFriendToggle');
      if (anchor) anchor.parentNode.insertBefore(d, anchor); else lobby.querySelector('.card').appendChild(d);
    }
    if (rooms && !document.getElementById('mpRoomsFriends')) {
      const card = rooms.querySelector('.card');
      const pl = document.createElement('div'); pl.id = 'mpRoomsPlayers'; pl.className = 'mpFrBox';
      const f = document.createElement('div'); f.id = 'mpRoomsFriends'; f.className = 'mpFrBox';
      const anchor = rooms.querySelector('#btnMpRoomsFriend');
      if (anchor) { anchor.parentNode.insertBefore(pl, anchor); anchor.parentNode.insertBefore(f, anchor); }
      else if (card) { card.appendChild(pl); card.appendChild(f); }
    }
    FR.built = true;
  }

  function friendsSectionHtml() {
    const list = friendsArr();
    const on = onlineFriends();
    const here = MP.enabled && MP.connected && !MP.roomCode ? MP.roomId : null;
    let h = '<div class="mpFrHead">💛 Friends' + (list.length ? ' <small>(' + list.length + ')</small>' : '') + '</div>';
    if (!list.length) return h + '<div class="mpFrEmpty">No friends yet! 🐾<br><small>Play Together in a world and tap ➕ Add Friend.</small></div>';
    const rows = list.map(f => {
      const o = on.get(f.id);
      const online = !!o;
      const nm = esc(o && o.name ? safeName(o.name) : f.name);
      const an = (o && o.animal) || f.animal;
      let status, join = '';
      if (online) {
        const wn = o.room ? (MP.publicWorldName(o.room) || '') : '';
        status = '<span class="mpFrPill on">🟢 Online' + (wn ? ' · ' + esc(wn) : '') + '</span>';
        if (o.room && o.room !== here) join = '<button type="button" class="mpFrBtn join" data-fr-join="' + esc(o.room) + '" aria-label="join ' + nm + '">🚀 Join</button>';
        else if (o.room && o.room === here) join = '<span class="mpFrPill here">📍 Here</span>';
      } else {
        status = '<span class="mpFrPill off">⚪ Offline</span>';
      }
      return { online, html: '<div class="mpFrRow' + (online ? ' online' : '') + '">' + animalPic(an) +
        '<span class="mpFrName">' + nm + '</span>' + status + join +
        '<button type="button" class="mpFrBtn rm" data-fr-rm="' + esc(f.id) + '" aria-label="remove friend ' + nm + '">🗑️</button></div>' };
    });
    rows.sort((a, b) => (b.online ? 1 : 0) - (a.online ? 1 : 0));
    return h + '<div class="mpFrList">' + rows.map(r => r.html).join('') + '</div>';
  }

  function playersSectionHtml() {
    let h = '<div class="mpFrHead">👥 Players Here</div>';
    if (!MP.enabled || !MP.connected) return h + '<div class="mpFrEmpty"><small>Connecting… 📡</small></div>';
    const peers = roomPeers();
    if (!peers.length) return h + '<div class="mpFrEmpty"><small>No other players here yet. Invite a friend! 🐾</small></div>';
    return h + '<div class="mpFrList">' + peers.map(p => {
      let btn;
      if (isFriendId(p.id)) btn = '<span class="mpFrPill friend">💛 Friend</span>';
      else if (FR.sent.has(p.id) && Date.now() - FR.sent.get(p.id) < 60000) btn = '<span class="mpFrPill sent">⏳ Sent</span>';
      else btn = '<button type="button" class="mpFrBtn add" data-fr-add="' + esc(p.id) + '" aria-label="add friend ' + esc(p.name) + '">➕ Add Friend</button>';
      return '<div class="mpFrRow">' + animalPic(p.animal) + '<span class="mpFrName">' + esc(p.name) + (p.role === 'catcher' ? ' 🚓' : '') + '</span>' + btn + '</div>';
    }).join('') + '</div>';
  }

  function wireFriendsBox(el, inGame) {
    el.querySelectorAll('[data-fr-add]').forEach(b => { b.onclick = () => {
      const p = roomPeers().find(x => x.id === b.dataset.frAdd);
      if (p) MP.sendFriendRequest(p);
    }; });
    el.querySelectorAll('[data-fr-rm]').forEach(b => { b.onclick = () => { MP.removeFriend(b.dataset.frRm); }; });
    el.querySelectorAll('[data-fr-join]').forEach(b => { b.onclick = () => {
      const room = b.dataset.frJoin;
      if (!/^pub-\d{1,3}$/.test(room)) return;
      if (hooks.joinFriendRoom) hooks.joinFriendRoom(room, inGame);
    }; });
  }

  function renderFriendsUi() {
    try {
      ensureFriendsBoxes();
      if (MP.refreshLobbyIdentity) MP.refreshLobbyIdentity();
      const vis = id => { const l = document.getElementById(id); return !!l && !l.classList.contains('hidden'); };
      const lf = document.getElementById('mpLobbyFriends');
      if (lf && vis('mpLobby')) { const h = friendsSectionHtml(); if (lf._h !== h) { lf.innerHTML = h; lf._h = h; wireFriendsBox(lf, false); } }
      if (vis('mpRoomsModal')) {
        const rp = document.getElementById('mpRoomsPlayers');
        if (rp) { const h = playersSectionHtml(); if (rp._h !== h) { rp.innerHTML = h; rp._h = h; wireFriendsBox(rp, true); } }
        const rf = document.getElementById('mpRoomsFriends');
        if (rf) { const h = friendsSectionHtml(); if (rf._h !== h) { rf.innerHTML = h; rf._h = h; wireFriendsBox(rf, true); } }
      }
    } catch (e) { console.warn('friends ui', e); }
  }
  MP.renderFriendsUi = renderFriendsUi;

  return MP;
}
