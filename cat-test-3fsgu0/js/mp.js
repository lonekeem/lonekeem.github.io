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

const MAX_ROOM_PLAYERS = 20;
const SEND_INTERVAL = 0.085; // ~12 Hz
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
  const MP = {
    enabled: false,
    connected: false,
    status: 'offline', // offline | connecting | connected | reconnecting
    pid,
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
    _labelsWrap: null,
  };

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
          a: hooks.getActiveId(),
          n: hooks.getSafeName(),
          cl: MP.clan ? { id: MP.clan.id, name: MP.clan.name, badgeId: MP.clan.badgeId, ico: MP.clan.ico, color: MP.clan.color } : null,
        },
      },
      ref: nextRef(),
    });
  }

  function clearRemotes() {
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
        clan: sanitizeClan(data.cl),
        cageIdx: Number.isInteger(data.cg) && data.cg >= 0 && data.cg < 8 ? data.cg : -1,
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
      const prevCage = r.cageIdx;
      r.cageIdx = Number.isInteger(data.cg) && data.cg >= 0 && data.cg < 8 ? data.cg : -1;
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

  function handleBroadcast(ev, payload) {
    if (!payload || payload.pid === MP.pid) return;
    if (ev === 'state') {
      ensureRemote(payload);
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
    } else if (ev === 'caged') {
      const r = MP.remotes.get(payload.pid);
      if (r && Number.isInteger(payload.cageIdx) && payload.cageIdx >= 0 && payload.cageIdx < 8) { r.cageIdx = payload.cageIdx; notifyCaged(r); }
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
        trackPresence();
        MP.sendStateNow();
      }
    } else if (m.event === 'presence_state') {
      MP.presence = m.payload || {};
      const count = Object.keys(MP.presence).length;
      // Automatic room overflow for public rooms at ~20 players
      if (!MP.roomCode && MP.roomId.startsWith('pub-') && count >= MAX_ROOM_PLAYERS && MP.pubIdx < 10) {
        MP.pubIdx++;
        MP.connect('pub-' + MP.pubIdx, null);
        return;
      }
      if (hooks.onStatus) hooks.onStatus(MP.status);
    } else if (m.event === 'presence_diff') {
      const p = m.payload || {};
      if (p.joins) Object.assign(MP.presence, p.joins);
      if (p.leaves) {
        for (const k of Object.keys(p.leaves)) {
          delete MP.presence[k];
          const r = MP.remotes.get(k);
          if (r) { removeRemote(r); MP.remotes.delete(k); }
        }
        rebuildKnownClans();
      }
      if (hooks.onStatus) hooks.onStatus(MP.status);
    } else if (m.event === 'broadcast' && m.payload) {
      handleBroadcast(m.payload.event, m.payload.payload);
    }
  }

  function disconnectWs() {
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
    clearRemotes();
    if (MP.localScarf && MP.localScarf.parent) MP.localScarf.parent.remove(MP.localScarf);
    MP.localScarf = null;
    setStatus('offline');
  };

  MP.sendStateNow = function () {
    if (!MP.enabled || !MP.connected) return;
    const cat = hooks.getCat();
    if (!cat || !cat.pos) return;
    broadcast('state', {
      pid: MP.pid,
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
    });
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

    // Broadcast local state at ~12 Hz
    MP.sendT -= dt;
    if (MP.sendT <= 0) {
      MP.sendT = SEND_INTERVAL;
      MP.sendStateNow();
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
        const f = Math.min(1, dt * 12);
        r.pos.x += (r.tx - r.pos.x) * f;
        r.pos.y += (r.ty - r.pos.y) * f;
        r.pos.z += (r.tz - r.pos.z) * f;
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
        if (_v.z > 1 || dist > 38) {
          r.labelEl.style.display = 'none';
        } else {
          r.labelEl.style.display = '';
          r.labelEl.style.left = ((_v.x + 1) / 2 * window.innerWidth) + 'px';
          r.labelEl.style.top = ((1 - _v.y) / 2 * window.innerHeight) + 'px';
          const isClan = !!(MP.clan && r.clan && r.clan.id === MP.clan.id);
          r.labelEl.className = 'mpLbl' + (isClan ? ' clan' : '') + (r.cageIdx >= 0 ? ' caged' : '');
          const badge = r.clan ? '<span class="mpBdg" style="background:' + r.clan.color + '">' + r.clan.ico + '</span>' : '';
          const lock = r.cageIdx >= 0 ? ' 🔒' : '';
          const txt = badge + r.name + lock;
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

  return MP;
}
