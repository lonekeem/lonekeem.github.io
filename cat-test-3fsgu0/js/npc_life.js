// Purrvale — Self-aware NPC cats, park visitors, roaming animals & critters
// Strict rules:
// - ZERO player auto-movement (never mutates player cat position, yaw, velocity, or input).
// - Kid-safe & calm: friendly visual thought/emote bubbles, distance-culled & rate-limited.
// - Audio rules: NO speechSynthesis, NO synthetic meows/purrs, NO spoken "Meow!", eating NEVER meows.
// - Grounded & collision-safe: respects walls, doorways, safe zones, catchers/cages, and cat switching.

const SISTER_PROFILES = {
  luna: {
    style: 'explorer',
    greetIcons: ['👋', '🐾', '👀'],
    greetWords: ['Hi!', 'Ooh!', 'Explore?'],
    cheerIcons: ['✨', '⭐', '👏'],
    cheerWords: ['Nice jump!', 'Whoa!', 'Cool!'],
    meowIcons: ['🐾', '😺', '💕'],
    meowWords: ['Meow~', 'Hi!', 'Over here?'],
    sprintIcons: ['👀', '💨'],
    sprintWords: ['Zoom!', 'Ooh?'],
    napBias: 1.0,
    playBias: 1.35,
    exploreBias: 1.5,
  },
  lexie: {
    style: 'cozy',
    greetIcons: ['💕', '🥰', '🐾'],
    greetWords: ['Hi~', 'Cozy!', 'Purr~'],
    cheerIcons: ['✨', '💖', '⭐'],
    cheerWords: ['Yay~', 'So high!', 'Wow!'],
    meowIcons: ['💕', '🐾', '🥰'],
    meowWords: ['Hi~', 'Purr~', 'Sweet!'],
    sprintIcons: ['👀', '❓'],
    sprintWords: ['Whoa~', 'Fast!'],
    napBias: 1.8,
    playBias: 0.85,
    exploreBias: 0.9,
  },
  lavender: {
    style: 'bouncy',
    greetIcons: ['⚡', '🎉', '🐾'],
    greetWords: ['Hi, hi!', 'Play!', 'Race?'],
    cheerIcons: ['🎉', '⭐', '⚡'],
    cheerWords: ['Woohoo!', 'Awesome!', 'Zoom!'],
    meowIcons: ['🐾', '⚡', '😺'],
    meowWords: ['Play!', 'Yay!', 'Tag?'],
    sprintIcons: ['⚡', '💨'],
    sprintWords: ['Race!', 'Zoomies!'],
    napBias: 0.7,
    playBias: 1.75,
    exploreBias: 1.4,
  },
};

const DEFAULT_PROFILE = SISTER_PROFILES.luna;

const PARKV_CAT_LINES = [
  ['💖', 'Aww, cute kitty!'],
  ['👋', 'Hey little friend!'],
  ['✨', 'So fluffy!'],
  ['🐾', 'Look at them play!'],
  ['😊', 'Sweet kitty!'],
];

const PARKV_PUP_LINES = [
  ['💖', 'Good puppy!'],
  ['👋', 'Hey little pup!'],
  ['🐾', 'So cute!'],
  ['😊', 'Happy pup!'],
];

const PARKV_CHAT_PAIRS = [
  [['👋', 'Nice day!'], ['😊', 'Sure is!']],
  [['☀️', 'Lovely park!'], ['💖', 'See the kitties?']],
  [['👋', 'Hi neighbor!'], ['✨', 'So peaceful!']],
];

// ---------- spoken voice lines (ElevenLabs clips under voice/) ----------
// Sisters keep their existing cast voices (Luna = Aria, Lexie = Alice, Lavender = Jessica).
// Human NPCs each get their own friendly ElevenLabs voice. Spoken lines are friendly English only:
// never a spoken "Meow"/"purr" (real cat sounds stay SFX), and eating never triggers any meow.
const SISTER_VOICE = {
  luna: {
    greet: 'Hi there! Want to explore with me?', cheer: 'Wow, nice jump!', sprint: 'Ooh, where are you zooming off to?',
    heard: 'I heard you! Here I come!', play: 'Tag! Catch me if you can!', boop: 'Boop! Hello, sister!',
    friend: 'Hi there, little friend!', catcher: 'Uh-oh, watch out for the catcher!', sleepy: 'Time for a cozy little nap.',
  },
  lexie: {
    greet: 'Hi... it is so nice to see you.', cheer: 'Yay... that was a lovely jump!', sprint: 'Oh... you are so fast!',
    heard: 'I heard you. Hello!', play: 'Hehe... you cannot catch me!', boop: 'Boop... hello, sister.',
    friend: 'Hi, little friend.', catcher: 'Oh no... watch out for the catcher.', sleepy: 'So cozy... time for a little nap.',
  },
  lavender: {
    greet: 'Hi, hi! Want to play?', cheer: 'Woohoo! Awesome jump!', sprint: 'Zoom! Race you!',
    heard: 'I heard that! Coming!', play: "Tag, you're it! Zoom!", boop: 'Boop! Hi, sister!',
    friend: 'Hi, little friend! Want to race?', catcher: 'Uh-oh! Watch out for the catcher!', sleepy: 'Okay... maybe a tiny nap.',
  },
};
const PARK_VOICE = {
  park1: {   // Park Person #1 — ElevenLabs "Lily"
    cat: [['cat1', 'Hey there, sweet kitty!'], ['cat2', 'Aww, look how cute you are!'], ['cat3', 'Hi little friend, want to play?']],
    npcCat: [['cat4', 'Look at them play! So sweet!'], ['cat2', 'Aww, look how cute you are!']],
    pup: [['pup1', 'Aww, what a happy pup!'], ['pup2', 'Hey there, little puppy!']],
    chat: [['chat1', 'What a lovely day in Purrvale!'], ['chat2', 'Hey! Did you see those cute cats?'], ['chat3', 'The park is so nice today!']],
    day: ['day', 'Such a sunny afternoon!'], dusk: ['dusk', 'The evening sky looks so pretty!'], night: ['night', 'What a peaceful, cozy night.'],
  },
  park2: {   // Park Person #2 (pink hoodie, PR #130) — ElevenLabs "Matilda"
    cat: [['cat1', 'Hello, little kitty!'], ['cat2', 'You are so fluffy and sweet!'], ['cat3', 'Hi there! Want to say hi?']],
    npcCat: [['cat4', 'Look at the kitties playing! So cute!'], ['cat2', 'You are so fluffy and sweet!']],
    pup: [['pup1', 'Oh, what a happy little puppy!'], ['pup2', 'Hi, puppy! You are adorable!']],
    chat: [['chat3', 'Yes, it is a beautiful day!'], ['chat1', 'Hi! It is so nice to see you!'], ['chat2', 'I love watching the cats play!']],
    day: ['day', 'What a pretty, sunny day!'], dusk: ['dusk', 'The sunset is so lovely tonight!'], night: ['night', 'The stars are coming out. So cozy!'],
  },
};
const FOLK_VOICE = {
  bakerTreat: ['voice/npc/baker/treat.mp3', 'Here is a yummy treat for you!'],
  bakerHi: ['voice/npc/baker/hi.mp3', 'Hello, sweet friend! Welcome to the bakery!'],
  police_female: [['voice/npc/police_female/hi1.mp3', 'Hello there, little friend!'], ['voice/npc/police_female/hi2.mp3', 'Have a lovely day in Purrvale!']],
  police_male: [['voice/npc/police_male/hi1.mp3', 'Hi there! Enjoy your day in town!'], ['voice/npc/police_male/hi2.mp3', 'What a nice day for a walk!']],
  kidHi: ['voice/npc/kid/hi.mp3', 'Hi, kitty! Want to play?'],
  kidPet: ['voice/npc/kid/pet.mp3', 'You are such a good kitty!'],
};

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function normAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(cur, target, k) {
  return cur + normAngle(target - cur) * Math.min(1, k);
}

import { createGirlsLife } from './girls_life.js?v=20261218gl';
import { createSimsLife } from './sims_life.js?v=20261218gl';

export function createNpcLife(ctx) {
  const {
    THREE,
    getCat,
    getNpcs,
    W,
    ROAM,
    PARKV,
    CRIT,
    ACTIVITIES,
    yarn,
    interact,
    headBubble,
    spawnHeart,
    dayInfo,
    groundY,
    freeAt,
    npcBlocked,
    npcInside,
    roamSafe,
    roamPickSpot,
    nearestChaserTo,
    finishTask,
    startTask,
    tagalongTask,
    playAnimOn,
    personAnim,
    personUpdate,
    mumble,
    socialBusy,
    playVoiceClip,
    voiceBusy,
    FOLK,
  } = ctx;

  const stats = {
    sisterReactions: 0,
    sisterSocials: 0,
    sisterActivities: {},
    parkvReactions: 0,
    parkvChats: 0,
    roamerActivities: {},
    roamerSocials: 0,
    bubblesShown: 0,
    recentEvents: [],
  };

  function logEvt(type, who, detail) {
    stats.recentEvents.push({ t: +(performance.now() / 1000).toFixed(1), type, who, detail });
    if (stats.recentEvents.length > 30) stats.recentEvents.shift();
  }

  let prevCatX = null, prevCatZ = null, prevCatY = 0;
  let playerSpeed = 0;
  let wasAirborne = false;
  let scanT = 0;

  // One NPC voice at a time, never interrupting the narrator / cat talk already playing in the shared
  // single-voice player (VQ), with a global pause between NPC lines and a per-NPC cooldown.
  const voice = { why: { earshot: 0, zone: 0, cooldown: 0, npcBusy: 0, otherBusy: 0, noplay: 0 }, globalCd: 0, cur: null, curT: 0, log: [], started: 0, skipped: 0 };
  function sameZoneAsPlayer(ax, az) {
    const cat = getCat();
    if (!cat || !cat.pos) return false;
    const playerInside = !W.isAway();
    const anchorInside = !!(W.inHome && W.inHome(ax, az));
    return playerInside === anchorInside;
  }
  function npcSpeak(anchor, url, perCd = 18, opts = {}) {
    if (!anchor || !url || typeof playVoiceClip !== 'function') return false;
    const cat = getCat();
    const ax = anchor.pos ? anchor.pos.x : anchor.x;
    const az = anchor.pos ? anchor.pos.z : anchor.z;
    if (!Number.isFinite(ax) || !Number.isFinite(az) || !cat || !cat.pos) return false;
    if (Math.hypot(ax - cat.pos.x, az - cat.pos.z) > (opts.earshot || 9.5)) { voice.skipped++; voice.why.earshot++; return false; }
    if (!sameZoneAsPlayer(ax, az)) { voice.skipped++; voice.why.zone++; return false; }
    if (voice.globalCd > 0 || (anchor._voiceCd || 0) > 0) { voice.skipped++; voice.why.cooldown++; return false; }
    if (voice.cur && !voice.cur.ended && !voice.cur.paused && voice.curT < 6) { voice.skipped++; voice.why.npcBusy++; return false; }
    try { if (typeof voiceBusy === 'function' && voiceBusy()) { voice.skipped++; voice.why.otherBusy++; return false; } } catch (e) {}
    let el = null;
    try { el = playVoiceClip(url); } catch (e) { el = null; }
    if (!el) { voice.skipped++; voice.why.noplay++; return false; }
    voice.cur = el; voice.curT = 0;
    voice.globalCd = opts.gap || 5.5;
    anchor._voiceCd = perCd * (0.85 + Math.random() * 0.4);
    voice.started++;
    voice.log.push({ t: +(performance.now() / 1000).toFixed(1), url });
    if (voice.log.length > 40) voice.log.shift();
    return true;
  }
  function sisterVoice(n, key) {
    if (!n || !SISTER_VOICE[n.id]) return false;
    return npcSpeak(n, 'voice/' + n.id + '/life-' + key + '.mp3', 16);
  }
  function parkVoiceOf(v) {
    const i = PARKV.list.indexOf(v);
    return i % 2 === 1 ? 'park2' : 'park1';
  }

  function showNpcBubble(anchor, icon, label = '', secs = 2.4, opts = {}) {
    if (!anchor) return false;
    const cat = getCat();
    const ax = anchor.pos ? anchor.pos.x : anchor.x;
    const az = anchor.pos ? anchor.pos.z : anchor.z;
    if (ax == null || az == null || !Number.isFinite(ax) || !Number.isFinite(az)) return false;
    if (cat && cat.pos) {
      // Never leak outdoor street/park bubbles through the house walls while the player is indoors
      const catInHouse = !W.isAway() && W.inHome && W.inHome(cat.pos.x, cat.pos.z);
      const anchorInHouse = W.inHome && W.inHome(ax, az);
      if (catInHouse && !anchorInHouse) return false;
      const maxD = opts.maxDist || 22;
      if (Math.hypot(ax - cat.pos.x, az - cat.pos.z) > maxD) return false;
    }
    headBubble(anchor, icon, label, secs, { kind: 'npc', ...opts });
    stats.bubblesShown++;
    return true;
  }

  function getProfile(id) {
    return SISTER_PROFILES[id] || DEFAULT_PROFILE;
  }

  function isSisterBusy(n) {
    return !n || !n.model || n.acHeld || n.social || n.hop;
  }

  function isSleeping(n) {
    return !!(n && n.phase === 'do' && n.task && n.task.pose === 'sleep');
  }

  function safeTimeOfDay() {
    try { return dayInfo(); } catch (e) { return { night: 0, dusk: 0 }; }
  }

  // ---------- Enhanced indoor & outdoor activities for sister cats ----------
  function makeYarnPlayTask(n) {
    if (!yarn || !yarn.obj || W.isAway() || !npcInside(n)) return null;
    const yx = yarn.obj.position.x, yz = yarn.obj.position.z;
    if (!Number.isFinite(yx) || !Number.isFinite(yz)) return null;
    const dx = yx - n.pos.x, dz = yz - n.pos.z, d = Math.hypot(dx, dz) || 1;
    const tx = yx - (dx / d) * 0.45, tz = yz - (dz / d) * 0.45;
    if (npcBlocked({ pos: new THREE.Vector3(tx, 0, tz) }, tx, tz)) return null;
    return {
      kind: 'yarnPlay',
      x: tx, z: tz, h: 0,
      run: n.id === 'lavender',
      dur: 2.4,
      pose: 'cute',
      fx: '🧶',
    };
  }

  function makeEatTask(n) {
    const b = interact && interact.bowlsBox;
    if (!b || W.isAway() || !npcInside(n)) return null;
    // Eat/drink at the bowls — NEVER triggers meowing!
    return {
      kind: 'eatBowl',
      x: b.min.x - 0.34,
      z: (b.min.z + b.max.z) / 2 + (Math.random() - 0.5) * 0.28,
      h: 0,
      face: Math.PI / 2,
      dur: 3.2 + Math.random() * 2.0,
      pose: 'eat',
      fx: '🥣',
    };
  }

  function makeGroomTask(n) {
    return {
      kind: 'groom',
      x: n.pos.x, z: n.pos.z, h: n.pos.y,
      here: true,
      dur: 3.2 + Math.random() * 2.0,
      pose: 'idle2',
      fx: '✨',
    };
  }

  function findFreeOutdoorPoint(cx, cz, minR, maxR, tries = 14) {
    const tmp = { pos: new THREE.Vector3() };
    for (let i = 0; i < tries; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = minR + Math.random() * (maxR - minR);
      const x = cx + Math.sin(a) * r;
      const z = cz + Math.cos(a) * r;
      if (W.inBuilding && W.inBuilding(x, z)) continue;
      if (W.areaOf && W.areaOf(x, z) === 'lake') continue;
      const y = W.inStruct && W.inStruct(x, z) ? W.groundAt(x, z, 0.2) : 0;
      tmp.pos.set(x, y, z);
      if (!npcBlocked(tmp, x, z) && freeAt(x, z, 0.35)) return { x, z, h: y };
    }
    return null;
  }

  function chooseOutdoorTask(n) {
    const cat = getCat();
    const npcs = getNpcs();
    const prof = getProfile(n.id);
    const di = safeTimeOfDay();
    const dPlayer = Math.hypot(n.pos.x - cat.pos.x, n.pos.z - cat.pos.z);

    // If far from player, naturally trot closer first (never teleport)
    if (dPlayer > 14 && dPlayer < 55) {
      return tagalongTask(n);
    }

    const candidates = [];

    // 1. Cozy outdoor nap (boosted at dusk/night, especially Lexie)
    const nightBoost = (di.night > 0.35 || di.dusk > 0.35) ? 2.4 : 0.7;
    candidates.push(['parkNap', 0.7 * prof.napBias * nightBoost, () => {
      const p = findFreeOutdoorPoint(n.pos.x, n.pos.z, 0.5, 4.0);
      if (!p) return null;
      return { kind: 'parkNap', x: p.x, z: p.z, h: p.h, dur: 6 + Math.random() * 6, pose: 'sleep', fx: '💤' };
    }]);

    // 2. Chase a nearby butterfly in CRIT
    const nearBfly = CRIT.find(c => c.kind === 'butterfly' && c.away <= 0 && Math.hypot(c.x - n.pos.x, c.z - n.pos.z) < 15);
    if (nearBfly) {
      candidates.push(['chaseButterfly', 1.4 * prof.playBias, () => {
        const tx = nearBfly.x + (Math.random() - 0.5) * 1.2;
        const tz = nearBfly.z + (Math.random() - 0.5) * 1.2;
        if (!freeAt(tx, tz, 0.35) || npcBlocked({ pos: new THREE.Vector3(tx, 0, tz) }, tx, tz)) return null;
        return { kind: 'chaseButterfly', x: tx, z: tz, h: 0, run: true, dur: 2.2, pose: 'cute', fx: '🦋' };
      }]);
    }

    // 3. Sniff grass / flowers / bushes
    candidates.push(['parkSniff', 1.3 * prof.exploreBias, () => {
      const p = findFreeOutdoorPoint(n.pos.x, n.pos.z, 1.5, 6.5);
      if (!p) return null;
      return { kind: 'parkSniff', x: p.x, z: p.z, h: p.h, dur: 2.6 + Math.random() * 2.0, pose: 'sniff', fx: Math.random() < 0.5 ? '🌸' : '🌿' };
    }]);

    // 4. Groom / stretch / look around
    candidates.push(['parkGroom', 0.9 * prof.napBias, () => ({
      kind: 'parkGroom', x: n.pos.x, z: n.pos.z, h: n.pos.y, here: true, dur: 3.0 + Math.random() * 1.8, pose: 'idle2', fx: '✨',
    })]);

    // 5. Playful mini-chase / greet with another sister
    const otherSis = npcs.filter(o => o !== n && o.model && !o.acHeld && !isSleeping(o) && Math.hypot(o.pos.x - n.pos.x, o.pos.z - n.pos.z) < 14);
    if (otherSis.length) {
      candidates.push(['parkPlay', 1.2 * prof.playBias, () => {
        const o = pick(otherSis);
        return { kind: 'playwith', friend: o, x: o.pos.x, z: o.pos.z, h: 0, run: n.id === 'lavender' || Math.random() < 0.5, dur: 3.0, pose: 'cute', fx: '🐾' };
      }]);
    }

    // 6. Visit a nearby roaming animal or park visitor
    const nearRoam = ROAM.list.filter(r => r.state === 'roam' && Math.hypot(r.x - n.pos.x, r.z - n.pos.z) < 12);
    if (nearRoam.length) {
      candidates.push(['visitAnimal', 1.0 * prof.exploreBias, () => {
        const r = pick(nearRoam);
        const a = Math.atan2(n.pos.x - r.x, n.pos.z - r.z);
        const tx = r.x + Math.sin(a) * 1.2, tz = r.z + Math.cos(a) * 1.2;
        if (!freeAt(tx, tz, 0.35)) return null;
        return { kind: 'visitAnimal', x: tx, z: tz, h: 0, dur: 2.5, pose: 'sniff', fx: '💕' };
      }]);
    }

    const nearVisitor = PARKV.list.filter(v => Math.hypot(v.x - n.pos.x, v.z - n.pos.z) < 12);
    if (nearVisitor.length) {
      candidates.push(['visitPerson', 0.85 * prof.exploreBias, () => {
        const v = pick(nearVisitor);
        const a = Math.atan2(n.pos.x - v.x, n.pos.z - v.z);
        const tx = v.x + Math.sin(a) * 1.8, tz = v.z + Math.cos(a) * 1.8;
        if (!freeAt(tx, tz, 0.35)) return null;
        return { kind: 'visitPerson', x: tx, z: tz, h: 0, dur: 2.4, pose: 'cute', fx: '👋' };
      }]);
    }

    // 7. Explore nearby park / yard spot (bouncy hop for Lavender/Luna)
    candidates.push(['parkExplore', 1.1 * prof.exploreBias, () => {
      const p = findFreeOutdoorPoint(cat.pos.x, cat.pos.z, 2.0, 8.5);
      if (!p) return null;
      return { kind: 'parkExplore', x: p.x, z: p.z, h: p.h, run: n.id === 'lavender' && Math.random() < 0.6, dur: 2.0 + Math.random() * 2.0, pose: 'idle1', fx: '🐾' };
    }]);

    // 8. Gentle tagalong near player
    candidates.push(['tagalong', 0.75, () => tagalongTask(n)]);

    // Weighted pick with variety penalty
    const weighted = candidates.map(([k, wt, fn]) => [k, n.lastKind === k ? wt * 0.3 : wt, fn]);
    for (let tries = 0; tries < 5; tries++) {
      const tot = weighted.reduce((s, e) => s + e[1], 0);
      let r = Math.random() * tot;
      let picked = weighted[0];
      for (const e of weighted) { r -= e[1]; if (r <= 0) { picked = e; break; } }
      const task = picked[2]();
      if (task) {
        n.lastKind = task.kind;
        stats.sisterActivities[task.kind] = (stats.sisterActivities[task.kind] || 0) + 1;
        return task;
      }
    }
    return tagalongTask(n);
  }

  // ---------- React to player actions (meow, jump, zoomies) ----------
  function onPlayerEvent(kind) {
    const cat = getCat();
    const npcs = getNpcs();
    if (!cat || !cat.pos) return;

    if (kind === 'meow') {
      for (const n of npcs) {
        if (isSisterBusy(n) || isSleeping(n)) continue;
        const d = Math.hypot(n.pos.x - cat.pos.x, n.pos.z - cat.pos.z);
        if (d > 7.5) continue;
        if ((n._meowReactCd || 0) > 0) continue;
        n._meowReactCd = 6;
        const prof = getProfile(n.id);
        n.yaw = Math.atan2(cat.pos.x - n.pos.x, cat.pos.z - n.pos.z);
        if (sisterVoice(n, 'heard')) showNpcBubble(n, pick(prof.meowIcons), SISTER_VOICE[n.id].heard, 2.6);
        else showNpcBubble(n, pick(prof.meowIcons), pick(prof.meowWords), 2.2);
        spawnHeart(n.pos.x, n.pos.y + 0.95, n.pos.z, '🐾');
        stats.sisterReactions++;
        logEvt('sister_meow_react', n.id, 'heard player meow');
        // If comfortably far and idle/thinking, trot partway over (stopping ~1.6m away so never crowding)
        if (d > 2.4 && d < 6.5 && (n.phase === 'think' || (n.task && ['wander', 'tagalong', 'parkExplore'].includes(n.task.kind)))) {
          const ang = Math.atan2(n.pos.x - cat.pos.x, n.pos.z - cat.pos.z);
          const tx = cat.pos.x + Math.sin(ang) * 1.65;
          const tz = cat.pos.z + Math.cos(ang) * 1.65;
          if (!npcBlocked({ pos: new THREE.Vector3(tx, 0, tz) }, tx, tz)) {
            finishTask(n);
            startTask(n, { kind: 'comeGreet', x: tx, z: tz, h: 0, run: n.id === 'lavender', dur: 1.8, pose: 'cute', fx: '💕' });
          }
        }
      }
      // Roaming animals also hear the player's meow
      for (const a of ROAM.list) {
        if (a.state !== 'roam' || (a._meowReactCd || 0) > 0) continue;
        const d = Math.hypot(a.x - cat.pos.x, a.z - cat.pos.z);
        if (d > 7.0) continue;
        a._meowReactCd = 8;
        a.yaw = Math.atan2(cat.pos.x - a.x, cat.pos.z - a.z);
        a.wait = Math.max(a.wait || 0, 1.6);
        a.lifeAct = 'look';
        showNpcBubble(a, a.kind === 'dog' ? '🐶' : '🐾', '', 2.0, { yOff: 0.95 });
        logEvt('roamer_meow_react', a.key, 'heard player meow');
      }
    } else if (kind === 'jump' || kind === 'climb') {
      for (const n of npcs) {
        if (isSisterBusy(n) || isSleeping(n)) continue;
        const d = Math.hypot(n.pos.x - cat.pos.x, n.pos.z - cat.pos.z);
        if (d > 6.5 || (n._cheerCd || 0) > 0) continue;
        n._cheerCd = 11 + Math.random() * 6;
        const prof = getProfile(n.id);
        if (n.phase !== 'go') n.yaw = Math.atan2(cat.pos.x - n.pos.x, cat.pos.z - n.pos.z);
        if (sisterVoice(n, 'cheer')) showNpcBubble(n, pick(prof.cheerIcons), SISTER_VOICE[n.id].cheer, 2.6);
        else showNpcBubble(n, pick(prof.cheerIcons), pick(prof.cheerWords), 2.1);
        stats.sisterReactions++;
        logEvt('sister_cheer', n.id, kind);
      }
    } else if (kind === 'zoomies') {
      for (const n of npcs) {
        if (isSisterBusy(n) || isSleeping(n)) continue;
        const d = Math.hypot(n.pos.x - cat.pos.x, n.pos.z - cat.pos.z);
        if (d > 7.5 || (n._sprintCd || 0) > 0) continue;
        n._sprintCd = 12;
        const prof = getProfile(n.id);
        if (sisterVoice(n, 'sprint')) showNpcBubble(n, pick(prof.sprintIcons), SISTER_VOICE[n.id].sprint, 2.6);
        else showNpcBubble(n, pick(prof.sprintIcons), pick(prof.sprintWords), 2.0);
        stats.sisterReactions++;
        logEvt('sister_zoomies_react', n.id, 'zoomies');
      }
    }
  }

  // ---------- Sister continuous awareness & yarn batting ----------
  function updateSistersLife(dt) {
    const cat = getCat();
    const npcs = getNpcs();
    const di = safeTimeOfDay();

    for (const n of npcs) {
      if (!n.model) continue;
      n._greetPlayerCd = Math.max(0, (n._greetPlayerCd || 0) - dt);
      n._cheerCd = Math.max(0, (n._cheerCd || 0) - dt);
      n._sprintCd = Math.max(0, (n._sprintCd || 0) - dt);
      n._meowReactCd = Math.max(0, (n._meowReactCd || 0) - dt);
      n._catcherAlertCd = Math.max(0, (n._catcherAlertCd || 0) - dt);
      n._socialLifeCd = Math.max(0, (n._socialLifeCd || 0) - dt);
      n._bubbleCd = Math.max(0, (n._bubbleCd || 0) - dt);
      n._voiceCd = Math.max(0, (n._voiceCd || 0) - dt);

      if (isSisterBusy(n)) continue;

      // Track activity counts on task transitions
      if (n.task && n._trackedTask !== n.task) {
        n._trackedTask = n.task;
        stats.sisterActivities[n.task.kind] = (stats.sisterActivities[n.task.kind] || 0) + 1;
        // Show subtle initial thought bubble for interesting autonomous activities
        if (n._bubbleCd <= 0 && !isSleeping(n)) {
          const icoMap = {
            eatBowl: ['🥣', 'Yum!'],
            drink: ['💧', ''],
            yarnPlay: ['🧶', ''],
            chaseButterfly: ['🦋', ''],
            parkSniff: ['🌸', ''],
            groom: ['✨', ''],
            parkGroom: ['✨', ''],
            parkNap: ['💤', ''],
            nap: ['💤', ''],
          };
          const b = icoMap[n.task.kind];
          if (b && Math.random() < 0.75) {
            showNpcBubble(n, b[0], b[1], 2.0);
            n._bubbleCd = 7;
          }
          if ((n.task.kind === 'nap' || n.task.kind === 'parkNap') && SISTER_VOICE[n.id]) {
            const dd = safeTimeOfDay();
            if ((dd.night > 0.35 || dd.dusk > 0.4) && sisterVoice(n, 'sleepy')) showNpcBubble(n, '💤', SISTER_VOICE[n.id].sleepy, 2.8);
          }
        }
      }

      // Yarn ball physical bat when sister is doing yarnPlay!
      if (n.phase === 'do' && n.task && n.task.kind === 'yarnPlay' && !n.task._batted && yarn && yarn.obj) {
        n.task._batted = true;
        const dx = yarn.obj.position.x - n.pos.x;
        const dz = yarn.obj.position.z - n.pos.z;
        const l = Math.hypot(dx, dz) || 1;
        yarn.vx = (dx / l) * 2.4 + (Math.random() - 0.5) * 0.6;
        yarn.vz = (dz / l) * 2.4 + (Math.random() - 0.5) * 0.6;
        spawnHeart(yarn.obj.position.x, 0.5, yarn.obj.position.z, '🧶');
        logEvt('sister_yarn_bat', n.id, 'batted yarn');
      }

      // Catcher self-awareness alert when outside
      if (!roamSafe(n.pos.x, n.pos.z) && n._catcherAlertCd <= 0) {
        const ch = nearestChaserTo({ x: n.pos.x, z: n.pos.z }, 8.5);
        if (ch) {
          n._catcherAlertCd = 9;
          if (sisterVoice(n, 'catcher')) showNpcBubble(n, '❗', SISTER_VOICE[n.id].catcher, 2.8);
          else showNpcBubble(n, '❗', 'Uh-oh!', 2.0);
          logEvt('sister_catcher_alert', n.id, 'spotted catcher');
        }
      }

      if (isSleeping(n)) continue;

      const dCat = Math.hypot(n.pos.x - cat.pos.x, n.pos.z - cat.pos.z);
      const prof = getProfile(n.id);

      // Gently face player when idling/thinking nearby so sisters feel attentive
      if (dCat < 4.5 && (n.phase === 'think' || (n.phase === 'do' && n.task && ['wander', 'tagalong', 'parkExplore', 'comeGreet'].includes(n.task.kind)))) {
        const want = Math.atan2(cat.pos.x - n.pos.x, cat.pos.z - n.pos.z);
        n.yaw = lerpAngle(n.yaw, want, dt * 3.5);
      }

      // Approach greeting when player walks near
      const humanRole = !!(window.__humanRoleOn && window.__humanRoleOn());   // player is a Catcher / Police Officer: no sister banter at them
    if (!humanRole && dCat < 3.6 && n._greetPlayerCd <= 0 && n._bubbleCd <= 0) {
        n._greetPlayerCd = 18 + Math.random() * 10;
        n._bubbleCd = 5;
        if (sisterVoice(n, 'greet')) showNpcBubble(n, pick(prof.greetIcons), SISTER_VOICE[n.id].greet, 2.8);
        else showNpcBubble(n, pick(prof.greetIcons), pick(prof.greetWords), 2.3);
        stats.sisterReactions++;
        logEvt('sister_greet_player', n.id, 'greeted player');
      }

      // Player fast sprint past reaction
      if (!humanRole && dCat < 4.2 && playerSpeed > 3.2 && n._sprintCd <= 0 && n._bubbleCd <= 0) {
        n._sprintCd = 14 + Math.random() * 6;
        n._bubbleCd = 5;
        if (n.phase !== 'go') n.yaw = Math.atan2(cat.pos.x - n.pos.x, cat.pos.z - n.pos.z);
        if (sisterVoice(n, 'sprint')) showNpcBubble(n, pick(prof.sprintIcons), SISTER_VOICE[n.id].sprint, 2.6);
        else showNpcBubble(n, pick(prof.sprintIcons), pick(prof.sprintWords), 2.0);
        stats.sisterReactions++;
        logEvt('sister_sprint_react', n.id, 'noticed sprint');
      }

      // Dusk/night cozy wind-down reminder
      if ((di.night > 0.55 || di.dusk > 0.65) && n.id === 'lexie' && n.phase === 'think' && Math.random() < dt * 0.25) {
        if (!W.isAway() && ACTIVITIES.nap) {
          const napTask = ACTIVITIES.nap(n);
          if (napTask) { finishTask(n); startTask(n, napTask); }
        }
      }
    }

    // Periodic social scan (every 0.6s): sister <-> sister and sister <-> roamer
    scanT -= dt;
    if (scanT <= 0) {
      scanT = 0.6;
      // Sister <-> Sister mini playful tag or nose-boop
      if (!socialBusy() && npcs.length >= 2) {
        for (let i = 0; i < npcs.length; i++) {
          for (let j = i + 1; j < npcs.length; j++) {
            const a = npcs[i], b = npcs[j];
            if (isSisterBusy(a) || isSisterBusy(b) || isSleeping(a) || isSleeping(b)) continue;
            if ((a._socialLifeCd || 0) > 0 || (b._socialLifeCd || 0) > 0) continue;
            if (Math.abs(a.pos.y - b.pos.y) > 0.3) continue;
            const d = Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
            if (d > 4.2 || d < 0.4) continue;
            a._socialLifeCd = 24 + Math.random() * 10;
            b._socialLifeCd = 24 + Math.random() * 10;
            if (Math.random() < 0.45 && (a.id === 'lavender' || b.id === 'lavender' || Math.random() < 0.5)) {
              // Playful mini chase/tag!
              const chaser = a.id === 'lavender' ? a : b;
              const runner = chaser === a ? b : a;
              if (sisterVoice(chaser, 'play')) showNpcBubble(chaser, '🐾', SISTER_VOICE[chaser.id].play, 2.8);
              else showNpcBubble(chaser, '🐾', 'Tag!', 2.0);
              showNpcBubble(runner, '⚡', 'Hehe!', 2.0);
              finishTask(chaser);
              startTask(chaser, { kind: 'playwith', friend: runner, x: runner.pos.x, z: runner.pos.z, h: 0, run: true, dur: 3.2, pose: 'cute', fx: '🐾' });
              stats.sisterSocials++;
              logEvt('sister_mini_tag', chaser.id + '->' + runner.id, 'playful chase');
            } else {
              // Cute nose-boop greeting
              a.yaw = Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z);
              b.yaw = Math.atan2(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
              if (sisterVoice(a, 'boop')) showNpcBubble(a, '💕', SISTER_VOICE[a.id].boop, 2.6);
              else showNpcBubble(a, '💕', '', 2.0);
              showNpcBubble(b, '🐾', '', 2.0);
              spawnHeart((a.pos.x + b.pos.x) / 2, a.pos.y + 0.95, (a.pos.z + b.pos.z) / 2, '💕');
              stats.sisterSocials++;
              logEvt('sister_nose_boop', a.id + '+' + b.id, 'nose boop');
            }
          }
        }
      }

      // Sister <-> Roaming animal greeting outdoors
      if (W.isAway()) {
        for (const n of npcs) {
          if (isSisterBusy(n) || isSleeping(n) || (n._socialLifeCd || 0) > 0) continue;
          for (const r of ROAM.list) {
            if (r.state !== 'roam' || (r._socialCd || 0) > 0) continue;
            const d = Math.hypot(n.pos.x - r.x, n.pos.z - r.z);
            if (d > 3.2) continue;
            n._socialLifeCd = 22;
            r._socialCd = 22;
            n.yaw = Math.atan2(r.x - n.pos.x, r.z - n.pos.z);
            r.yaw = Math.atan2(n.pos.x - r.x, n.pos.z - r.z);
            r.wait = Math.max(r.wait || 0, 2.4);
            r.lifeAct = 'greet';
            if (sisterVoice(n, 'friend')) showNpcBubble(n, '🐾', SISTER_VOICE[n.id].friend, 2.6);
            else showNpcBubble(n, '🐾', 'Hi friend!', 2.2);
            showNpcBubble(r, '💕', '', 2.2, { yOff: 0.95 });
            spawnHeart((n.pos.x + r.x) / 2, groundY(r.x, r.z) + 0.9, (n.pos.z + r.z) / 2, '💕');
            stats.sisterSocials++;
            stats.roamerSocials++;
            logEvt('sister_roamer_greet', n.id + '+' + r.key, 'greeted');
            break;
          }
        }
      }
    }
  }

  // ---------- Self-Aware Park Visitors (generic over ALL entries in PARKV.list) ----------
  // Alive-girls life-sim (js/girls_life.js): whole-map roaming, observing & spontaneous activities.
  let simsLife = null;
  try { simsLife = createSimsLife(ctx); } catch (e) { console.warn('sims life init', e); }
  let girlsLife = null;
  try { girlsLife = createGirlsLife(ctx); } catch (e) { console.warn('girls life init', e); }

  function updateParkVisitors(dt) {
    if (!PARKV.made) return;
    if (girlsLife) { girlsLife.update(dt); return; }
    const away = W.isAway();
    const cat = getCat();
    const npcs = getNpcs();
    const di = safeTimeOfDay();

    // Time-of-day pace & vibe
    const todSpeed = di.night > 0.4 ? 0.78 : di.dusk > 0.4 ? 0.9 : 1.05;
    const todWaitMul = di.night > 0.4 ? 1.55 : di.dusk > 0.4 ? 1.25 : 1.0;

    // Visitor-to-visitor social chat check (works whenever 2+ visitors exist in PARKV.list!)
    if (away && PARKV.list.length >= 2) {
      for (let i = 0; i < PARKV.list.length; i++) {
        for (let j = i + 1; j < PARKV.list.length; j++) {
          const a = PARKV.list[i], b = PARKV.list[j];
          if ((a.chatCd || 0) > 0 || (b.chatCd || 0) > 0) continue;
          if (a.waveT > 0 || b.waveT > 0 || (a.chatT || 0) > 0 || (b.chatT || 0) > 0) continue;
          const d = Math.hypot(a.x - b.x, a.z - b.z);
          if (d < 4.2 && d > 0.5) {
            a.chatT = 3.2; b.chatT = 3.2;
            a.chatWith = b; b.chatWith = a;
            a.chatCd = 28 + Math.random() * 12;
            b.chatCd = 28 + Math.random() * 12;
            a.waveT = 1.6;
            const pair = pick(PARKV_CHAT_PAIRS);
            const va = PARK_VOICE[parkVoiceOf(a)], vb = PARK_VOICE[parkVoiceOf(b)];
            const la = pick(va.chat), lb = pick(vb.chat);
            if (npcSpeak(a, 'voice/npc/' + parkVoiceOf(a) + '/' + la[0] + '.mp3', 26)) showNpcBubble(a, pair[0][0], la[1], 3.0, { yOff: 2.15 });
            else showNpcBubble(a, pair[0][0], pair[0][1], 2.8, { yOff: 2.15 });
            showNpcBubble(b, pair[1][0], pair[1][1], 2.8, { yOff: 2.15 });
            // the second visitor answers a moment later (only if no other voice is playing by then)
            b._replyIn = 3.1; b._reply = ['voice/npc/' + parkVoiceOf(b) + '/' + lb[0] + '.mp3', lb[1], pair[1][0]];
            stats.parkvChats++;
            logEvt('parkv_chat', 'visitors', pair[0][1]);
          }
        }
      }
    }

    for (const v of PARKV.list) {
      v.P.root.visible = away;
      if (!away) continue;
      v.greetCd = Math.max(0, (v.greetCd || 0) - dt);
      v.animalGreetCd = Math.max(0, (v.animalGreetCd || 0) - dt);
      v.chatCd = Math.max(0, (v.chatCd || 0) - dt);
      v.vibeCd = Math.max(0, (v.vibeCd || 0) - dt);
      v._voiceCd = Math.max(0, (v._voiceCd || 0) - dt);
      if (v._replyIn > 0) {
        v._replyIn -= dt;
        if (v._replyIn <= 0 && v._reply) {
          if (npcSpeak(v, v._reply[0], 26)) showNpcBubble(v, v._reply[2], v._reply[1], 3.0, { yOff: 2.15 });
          v._reply = null;
        }
      }

      const dc = Math.hypot(cat.pos.x - v.x, cat.pos.z - v.z);
      let moving = false, waving = false;

      // 1. Visitor-to-visitor chat state
      if ((v.chatT || 0) > 0) {
        v.chatT -= dt;
        if (v.waveT > 0) { v.waveT -= dt; waving = true; }
        if (v.chatWith) v.yaw = Math.atan2(v.chatWith.x - v.x, v.chatWith.z - v.z);
      } else {
        v.chatWith = null;

        // 2. React to player cat approaching
        if (v.waveT <= 0 && dc < 4.0 && v.greetCd <= 0 && !cat.caught) {
          v.waveT = 2.6; v.greetCd = 15; v.pauseT = 0; v.lookTarget = { x: cat.pos.x, z: cat.pos.z };
          mumble(0.05);
          spawnHeart(v.x, 2.0, v.z, '👋');
          const line = pick(PARKV_CAT_LINES);
          const vk = parkVoiceOf(v), vl = pick(PARK_VOICE[vk].cat);
          if (npcSpeak(v, 'voice/npc/' + vk + '/' + vl[0] + '.mp3', 20)) showNpcBubble(v, line[0], vl[1], 3.0, { yOff: 2.15 });
          else showNpcBubble(v, line[0], line[1], 2.6, { yOff: 2.15 });
          stats.parkvReactions++;
          logEvt('parkv_greet_player', 'visitor', line[1]);
        }

        // 3. Notice & react to OTHER NPC cats (sisters) and roaming animals!
        if (v.waveT <= 0 && v.pauseT <= 0 && v.animalGreetCd <= 0) {
          let target = null, targetIsDog = false, targetRef = null;
          for (const n of npcs) {
            if (!n.model || n.acHeld) continue;
            if (Math.hypot(n.pos.x - v.x, n.pos.z - v.z) < 4.6) { target = { x: n.pos.x, z: n.pos.z }; targetRef = n; break; }
          }
          if (!target) {
            for (const r of ROAM.list) {
              if (r.state !== 'roam') continue;
              if (Math.hypot(r.x - v.x, r.z - v.z) < 4.6) { target = { x: r.x, z: r.z }; targetIsDog = r.kind === 'dog'; targetRef = r; break; }
            }
          }
          if (target) {
            v.animalGreetCd = 14 + Math.random() * 8;
            v.waveT = 2.2;
            v.pauseT = 1.0;
            v.lookTarget = target;
            const line = pick(targetIsDog ? PARKV_PUP_LINES : PARKV_CAT_LINES);
            const vk = parkVoiceOf(v), vl = pick(targetIsDog ? PARK_VOICE[vk].pup : PARK_VOICE[vk].npcCat);
            if (npcSpeak(v, 'voice/npc/' + vk + '/' + vl[0] + '.mp3', 20)) showNpcBubble(v, line[0], vl[1], 3.0, { yOff: 2.15 });
            else showNpcBubble(v, line[0], line[1], 2.6, { yOff: 2.15 });
            spawnHeart(v.x, 2.0, v.z, '💖');
            // The noticed NPC cat or roamer reacts back gently!
            if (targetRef && (targetRef._bubbleCd || 0) <= 0) {
              targetRef._bubbleCd = 6;
              showNpcBubble(targetRef, '🐾', '', 2.0, { yOff: targetRef.pos ? 1.2 : 0.95 });
            }
            stats.parkvReactions++;
            logEvt('parkv_greet_npc', (targetRef && (targetRef.id || targetRef.key)) || 'animal', line[1]);
          }
        }

        if (v.waveT > 0) {
          v.waveT -= dt; waving = true;
          const lt = v.lookTarget || (dc < 5 ? { x: cat.pos.x, z: cat.pos.z } : null);
          if (lt) v.yaw = Math.atan2(lt.x - v.x, lt.z - v.z);
        } else if (v.pauseT > 0) {
          v.pauseT -= dt;
          const lt = v.lookTarget || (dc < 5 ? { x: cat.pos.x, z: cat.pos.z } : null);
          if (lt) v.yaw = Math.atan2(lt.x - v.x, lt.z - v.z);
        } else if (v.wait > 0) {
          v.wait -= dt;
          // Occasional time-of-day vibe bubble while resting/pausing at a waypoint
          if (v.vibeCd <= 0 && dc < 14 && Math.random() < dt * 0.25) {
            v.vibeCd = 28 + Math.random() * 14;
            const vk = parkVoiceOf(v), pv = PARK_VOICE[vk];
            const tod = di.night > 0.45 ? 'night' : di.dusk > 0.45 ? 'dusk' : 'day';
            const spoke = npcSpeak(v, 'voice/npc/' + vk + '/' + pv[tod][0] + '.mp3', 40);
            if (spoke) showNpcBubble(v, tod === 'night' ? '🌙' : tod === 'dusk' ? '🌅' : '☀️', pv[tod][1], 2.9, { yOff: 2.15 });
            else if (tod === 'night') showNpcBubble(v, '🌙', 'Peaceful night...', 2.5, { yOff: 2.15 });
            else if (tod === 'dusk') showNpcBubble(v, '🌅', 'Pretty sunset!', 2.5, { yOff: 2.15 });
            else showNpcBubble(v, '☀️', 'Lovely day!', 2.4, { yOff: 2.15 });
          }
        } else {
          v.lookTarget = null;
          const [tx, tz] = v.route[v.wp];
          const dx = tx - v.x, dz = tz - v.z, dd = Math.hypot(dx, dz);
          if (dd < 0.4) {
            v.wp = (v.wp + 1) % v.route.length;
            v.wait = (2.2 + Math.random() * 1.8) * todWaitMul;
          } else {
            const nx = v.x + (dx / dd) * todSpeed * dt;
            const nz = v.z + (dz / dd) * todSpeed * dt;
            v.yaw = Math.atan2(dx, dz);
            if (freeAt(nx, nz, 0.35) && Math.hypot(nx - cat.pos.x, nz - cat.pos.z) > 0.85) {
              v.x = nx; v.z = nz; moving = true;
            } else {
              v.wait = 1.0;
            }
          }
        }
      }

      const gy = groundY(v.x, v.z);
      v.P.root.position.set(v.x, gy, v.z);
      v.P.root.rotation.y = lerpAngle(v.P.root.rotation.y, v.yaw, dt * 6);
      const w = v.P.actions && v.P.actions.wave;
      if (w && !w.userData_once) { w.setLoop(THREE.LoopOnce, 1); w.clampWhenFinished = true; w.userData_once = true; }
      personAnim(v.P, waving ? 'wave' : moving ? 'walk' : 'idle');
      personUpdate(v.P, dt, moving);
    }
  }

  // ---------- Self-Aware Roaming Animals & Critters ----------
  function updateRoamerLife(dt) {
    const cat = getCat();
    const npcs = getNpcs();
    const di = safeTimeOfDay();

    for (const a of ROAM.list) {
      if (!a.ag || !a.ag.root) continue;
      a._greetCd = Math.max(0, (a._greetCd || 0) - dt);
      a._socialCd = Math.max(0, (a._socialCd || 0) - dt);
      a._alertCd = Math.max(0, (a._alertCd || 0) - dt);
      a._meowReactCd = Math.max(0, (a._meowReactCd || 0) - dt);
      a._bubbleCd = Math.max(0, (a._bubbleCd || 0) - dt);

      // Catcher flee alert bubble
      if (a.state === 'flee' && a._prevState !== 'flee' && a._alertCd <= 0) {
        a._alertCd = 8;
        showNpcBubble(a, '❗', '', 1.8, { yOff: 0.95 });
        logEvt('roamer_flee_alert', a.key, 'spotted catcher');
      }
      a._prevState = a.state;

      if (a.state !== 'roam' || a.exitAC) { a.lifeAct = null; continue; }

      // Autonomous idle activity selection when pausing at a waypoint
      if (a.wait > 0.1) {
        if (!a.lifeAct) {
          const r = Math.random();
          const restCutoff = (di.night > 0.4 || di.dusk > 0.4) ? 0.55 : 0.25;
          if (r < restCutoff) a.lifeAct = 'rest';
          else if (r < restCutoff + 0.35) a.lifeAct = 'sniff';
          else if (r < restCutoff + 0.55) a.lifeAct = 'playHop';
          else a.lifeAct = 'look';
          stats.roamerActivities[a.lifeAct] = (stats.roamerActivities[a.lifeAct] || 0) + 1;
          if (a._bubbleCd <= 0) {
            if (a.lifeAct === 'rest') { showNpcBubble(a, '💤', '', 2.2, { yOff: 0.95 }); a._bubbleCd = 10; }
            else if (a.lifeAct === 'sniff') { showNpcBubble(a, Math.random() < 0.5 ? '🌸' : '🌿', '', 1.9, { yOff: 0.95 }); a._bubbleCd = 10; }
            else if (a.lifeAct === 'playHop') { showNpcBubble(a, '✨', '', 1.8, { yOff: 0.95 }); a._bubbleCd = 10; }
          }
        }
        // Apply cute idle animation for the chosen activity
        const animName = a.lifeAct === 'rest' ? 'sleep'
          : a.lifeAct === 'sniff' ? 'sniff'
          : (a.lifeAct === 'playHop' || a.lifeAct === 'greet') ? 'cute'
          : 'idle';
        try { playAnimOn(a.ag, a.ag.actions && a.ag.actions[animName] ? animName : 'idle'); } catch (e) {}
      } else {
        a.lifeAct = null;
      }

      // React to player cat nearby
      const dCat = Math.hypot(a.x - cat.pos.x, a.z - cat.pos.z);
      if (dCat < 2.3 && playerSpeed > 3.5 && a.kind !== 'dog' && a._greetCd <= 0) {
        // Shy kitten does a cute little scurry away when player sprints right up
        a._greetCd = 10;
        const [tx, tz] = roamPickSpot(a.x, a.z, { x: cat.pos.x, z: cat.pos.z });
        a.tx = tx; a.tz = tz; a.wait = 0; a.lifeAct = null;
        showNpcBubble(a, '❗', 'Whoa!', 1.8, { yOff: 0.95 });
        logEvt('roamer_shy_scurry', a.key, 'scurried from fast player');
      } else if (dCat < 3.8 && a._greetCd <= 0) {
        a._greetCd = 16 + Math.random() * 8;
        a.yaw = Math.atan2(cat.pos.x - a.x, cat.pos.z - a.z);
        a.ag.root.rotation.y = a.yaw;
        a.wait = Math.max(a.wait || 0, 1.8);
        a.lifeAct = 'greet';
        showNpcBubble(a, a.kind === 'dog' ? '🐶' : '🐾', '', 2.0, { yOff: 0.95 });
        logEvt('roamer_greet_player', a.key, 'greeted player');
      }
    }

    // Roamer <-> Roamer social nose-boop / greeting
    for (let i = 0; i < ROAM.list.length; i++) {
      const a = ROAM.list[i];
      if (a.state !== 'roam' || (a._socialCd || 0) > 0) continue;
      for (let j = i + 1; j < ROAM.list.length; j++) {
        const b = ROAM.list[j];
        if (b.state !== 'roam' || (b._socialCd || 0) > 0) continue;
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        if (d < 3.2 && d > 0.3) {
          a._socialCd = 24 + Math.random() * 10;
          b._socialCd = 24 + Math.random() * 10;
          a.yaw = Math.atan2(b.x - a.x, b.z - a.z);
          b.yaw = Math.atan2(a.x - b.x, a.z - b.z);
          if (a.ag && a.ag.root) a.ag.root.rotation.y = a.yaw;
          if (b.ag && b.ag.root) b.ag.root.rotation.y = b.yaw;
          a.wait = Math.max(a.wait || 0, 2.5);
          b.wait = Math.max(b.wait || 0, 2.5);
          a.lifeAct = 'greet'; b.lifeAct = 'greet';
          showNpcBubble(a, '💕', '', 2.0, { yOff: 0.95 });
          showNpcBubble(b, '🐾', '', 2.0, { yOff: 0.95 });
          spawnHeart((a.x + b.x) / 2, groundY(a.x, a.z) + 0.85, (a.z + b.z) / 2, '💕');
          stats.roamerSocials++;
          logEvt('roamer_social', a.key + '+' + b.key, 'nose boop');
          break;
        }
      }
    }

    // Critters (mice & butterflies) also react to NPC sisters and roaming animals!
    if (W.isAway() && CRIT.length) {
      const npcPts = [];
      for (const n of npcs) if (n.model && !n.acHeld) npcPts.push({ x: n.pos.x, z: n.pos.z });
      for (const r of ROAM.list) if (r.state === 'roam') npcPts.push({ x: r.x, z: r.z });
      for (const c of CRIT) {
        if (!c.obj || !c.obj.visible || c.away > 0) continue;
        for (const p of npcPts) {
          const d = Math.hypot(c.x - p.x, c.z - p.z);
          if (c.kind === 'mouse' && d < 2.6) {
            const ang = Math.atan2(c.x - p.x, c.z - p.z);
            c.tx = c.x + Math.sin(ang) * 2.2;
            c.tz = c.z + Math.cos(ang) * 2.2;
            break;
          } else if (c.kind === 'butterfly' && d < 1.5) {
            c.obj.position.y = Math.min(2.2, c.obj.position.y + 0.45);
            break;
          }
        }
      }
    }
  }

  // ---------- Townsfolk voices (baker, friendly police officers, park kid) ----------
  // Watches the existing townsfolk timers for the moments they already greet / toss a treat / pet a cat,
  // and adds a spoken line + matching bubble. Never changes their behaviour.
  function updateFolkVoices(dt) {
    if (!FOLK || !FOLK.made || !W.isAway()) return;
    const B = FOLK.baker;
    if (B) {
      B._voiceCd = Math.max(0, (B._voiceCd || 0) - dt);
      if (B._prevBakerT != null && FOLK.bakerT > B._prevBakerT + 5) {
        const L = FOLK_VOICE.bakerTreat;
        if (npcSpeak(B, L[0], 22)) showNpcBubble(B, '🍪', L[1], 2.8, { yOff: 2.1 });
      } else if (Math.hypot(cat0().pos.x - B.x, cat0().pos.z - B.z) < 6 && (B._hiCd || 0) <= 0) {
        B._hiCd = 45;
        const L = FOLK_VOICE.bakerHi;
        if (npcSpeak(B, L[0], 30)) showNpcBubble(B, '👋', L[1], 3.0, { yOff: 2.1 });
      }
      B._hiCd = Math.max(0, (B._hiCd || 0) - dt);
      B._prevBakerT = FOLK.bakerT;
    }
    for (const o of FOLK.police || []) {
      o._voiceCd = Math.max(0, (o._voiceCd || 0) - dt);
      if (o._prevGreetT != null && o.greetT > o._prevGreetT + 5) {
        const list = FOLK_VOICE[o.slot] || FOLK_VOICE.police_male;
        const L = pick(list);
        if (npcSpeak(o, L[0], 24)) showNpcBubble(o, '👮', L[1], 2.9, { yOff: 2.2 });
      }
      o._prevGreetT = o.greetT;
    }
    for (const k of FOLK.kids || []) {
      k._voiceCd = Math.max(0, (k._voiceCd || 0) - dt);
      const petting = k.pet > 0;
      if (petting && !k._wasPetting) {
        const L = FOLK_VOICE.kidPet;
        if (npcSpeak(k, L[0], 20)) showNpcBubble(k, '💖', L[1], 2.7, { yOff: 1.6 });
      } else if (!petting && Math.hypot(cat0().pos.x - k.x, cat0().pos.z - k.z) < 4 && (k._hiCd || 0) <= 0) {
        k._hiCd = 30;
        const L = FOLK_VOICE.kidHi;
        if (npcSpeak(k, L[0], 24)) showNpcBubble(k, '👋', L[1], 2.7, { yOff: 1.6 });
      }
      k._hiCd = Math.max(0, (k._hiCd || 0) - dt);
      k._wasPetting = petting;
    }
  }
  function cat0() { return getCat(); }

  // ---------- Main per-frame update ----------
  function update(dt) {
    const cat = getCat();
    if (!cat || !cat.pos) return;
    if (prevCatX == null) { prevCatX = cat.pos.x; prevCatZ = cat.pos.z; prevCatY = cat.pos.y; }
    const distMoved = Math.hypot(cat.pos.x - prevCatX, cat.pos.z - prevCatZ);
    playerSpeed = dt > 0.001 ? distMoved / dt : 0;
    const airborne = !cat.grounded && cat.pos.y > 0.35;
    if (airborne && !wasAirborne) onPlayerEvent('jump');
    else if (cat.pos.y > 0.85 && prevCatY <= 0.85) onPlayerEvent('climb');
    wasAirborne = airborne;
    prevCatX = cat.pos.x; prevCatZ = cat.pos.z; prevCatY = cat.pos.y;

    voice.globalCd = Math.max(0, voice.globalCd - dt); voice.ticks = (voice.ticks || 0) + 1; voice.dtSum = (voice.dtSum || 0) + dt;
    if (voice.curT != null) voice.curT += dt;
    updateSistersLife(dt);
    updateRoamerLife(dt);
    try { updateFolkVoices(dt); } catch (e) {}
    // All other sims (roaming pets, Miso, Rex, baker, town police) get minds of their own (js/sims_life.js).
    try { if (simsLife) simsLife.update(dt); } catch (e) {}
  }

  function debug() {
    const npcs = getNpcs();
    const nanCheck = [];
    for (const n of npcs) if (!Number.isFinite(n.pos.x) || !Number.isFinite(n.pos.y) || !Number.isFinite(n.pos.z)) nanCheck.push('sis:' + n.id);
    for (const r of ROAM.list) if (!Number.isFinite(r.x) || !Number.isFinite(r.z)) nanCheck.push('roam:' + r.key);
    for (const v of PARKV.list) if (!Number.isFinite(v.x) || !Number.isFinite(v.z)) nanCheck.push('parkv');
    return {
      stats,
      voice: { ticks: voice.ticks, dtSum: voice.dtSum, why: voice.why, gcd: voice.globalCd, started: voice.started, skipped: voice.skipped, log: voice.log.slice(-20) },
      nanCheck,
      sisters: npcs.map(n => ({
        id: n.id,
        style: getProfile(n.id).style,
        phase: n.phase,
        task: n.task ? n.task.kind : null,
        pos: [+n.pos.x.toFixed(2), +n.pos.y.toFixed(2), +n.pos.z.toFixed(2)],
      })),
      roamers: ROAM.list.map(r => ({
        key: r.key,
        state: r.state,
        lifeAct: r.lifeAct || null,
        pos: [+r.x.toFixed(2), +r.z.toFixed(2)],
      })),
      parkVisitors: PARKV.list.map((v, i) => ({
        i,
        wp: v.wp,
        waveT: +((v.waveT || 0).toFixed(2)),
        chatT: +((v.chatT || 0).toFixed(2)),
        pos: [+v.x.toFixed(2), +v.z.toFixed(2)],
      })),
    };
  }

  return {
    update,
    updateParkVisitors,
    chooseOutdoorTask,
    makeYarnPlayTask,
    makeEatTask,
    makeGroomTask,
    onPlayerEvent,
    debug,
  };
}
