/* Poppitoo — a calm popping game for kids who may not read. */
(function () {
  'use strict';

  var KEY = 'poppitoo-v1';
  var ROUND = 5;
  var IDLE_SECONDS = 12;
  var CRITTERS = ['butterfly', 'frog', 'ladybug', 'bird', 'bee', 'snail', 'duck', 'firefly'];
  var CHEER = ['Yay!', 'Hooray!', 'Yes!'];
  var ANIMAL_NAME = { bunny: 'Bunny', elephant: 'Elephant', dragon: 'Dragon', puppy: 'Puppy' };
  var SUBJECTS = {
    colors: {
      label: 'Colors',
      values: ['red', 'blue', 'yellow', 'green', 'purple', 'orange'],
      phrase: function (v) { return 'Pop the ' + v + ' bubbles!'; }
    },
    numbers: {
      label: 'Numbers',
      values: [1, 2, 3, 4, 5],
      phrase: function (v) { return 'Pop the number ' + v + '!'; }
    },
    shapes: {
      label: 'Shapes',
      values: ['circle', 'square', 'triangle', 'star', 'heart'],
      phrase: function (v) {
        var names = { circle: 'circles', square: 'squares', triangle: 'triangles', star: 'stars', heart: 'hearts' };
        return 'Pop the ' + (names[v] || 'shapes') + '!';
      }
    },
    letters: {
      label: 'Letters',
      values: ['A', 'B', 'C', 'D', 'E'],
      phrase: function (v) { return 'Pop the letter ' + v + '!'; }
    }
  };
  var SCREENS = ['animals', 'subjects', 'play', 'collection', 'rest', 'gate', 'settings'];

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var view = document.getElementById('view');
  var hud = document.querySelector('.hud');
  var tray = document.getElementById('tray');
  var hand = document.getElementById('hand');
  var star = document.getElementById('star');
  var gear = document.getElementById('gear');

  var logicalW = 1;
  var logicalH = 1;
  var bubbleSeq = 1;
  var spokenLog = [];
  var pendingLine = null;
  var activeUtterance = null;
  var speakTimer = 0;
  var queuedLine = null;

  var ac = null;
  var master = null;
  var sfxGain = null;
  var musicGain = null;
  var musicTimer = 0;
  var musicStep = 0;
  var MELODY = [0, 2, 4, 6, 4, 2, 5, 4, 2, 0, 3, 5];
  var SCALE = [261.63, 293.66, 329.63, 392, 440, 493.88, 523.25];

  var keys = new Set();
  var pointerId = null;
  var pointerMode = null;
  var holdTimer = 0;
  var holdFrame = 0;
  var gateAnswer = 0;
  var gateMisses = 0;
  var resetArmed = false;
  var starting = false;

  var data = load();
  normalize();

  var state = {
    screen: 'animals',
    returnScreen: 'animals',
    kind: data.progress.lastAnimal || 'bunny',
    subject: data.progress.lastSubject || 'colors',
    goal: null,
    lastGoal: null,
    bubbles: [],
    pops: 0,
    roundCritters: [],
    fresh: [],
    projectile: null,
    shot: null,
    trail: [],
    hoppers: [],
    particles: [],
    pet: { x: 0, y: 0, tx: 0, ty: 0, facing: 1, walk: 0, moving: false },
    dancing: false,
    danceStarted: false,
    danceT: 0,
    idleT: 0,
    tutT: 0,
    restSoon: false,
    restAfter: false,
    sessionMs: 0,
    closingLine: 'You did it!',
    mark: null
  };

  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

  function today() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function defaultData() {
    return {
      settings: {
        limitMin: 20,
        sound: true,
        voice: true,
        music: false,
        volume: 0.65,
        subjects: { colors: true, numbers: true, shapes: true, letters: true }
      },
      progress: {
        collected: [],
        rounds: 0,
        seenTutorial: false,
        lastAnimal: 'bunny',
        lastSubject: 'colors'
      },
      play: { date: '', ms: 0, warned: false }
    };
  }

  function load() {
    var fresh = defaultData();
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return fresh;
      var parsed = JSON.parse(raw);
      fresh.settings = Object.assign(fresh.settings, parsed.settings || {});
      fresh.settings.subjects = Object.assign(
        { colors: true, numbers: true, shapes: true, letters: true },
        (parsed.settings && parsed.settings.subjects) || {}
      );
      fresh.progress = Object.assign(fresh.progress, parsed.progress || {});
      var collected = parsed.progress && parsed.progress.collected;
      fresh.progress.collected = Array.isArray(collected)
        ? collected.filter(function (id) { return CRITTERS.indexOf(id) !== -1; })
        : [];
      fresh.play = Object.assign(fresh.play, parsed.play || {});
    } catch (err) { /* keep defaults */ }
    return fresh;
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (err) { /* ignore */ }
  }

  function normalize() {
    var subjects = data.settings.subjects;
    var any = false;
    Object.keys(SUBJECTS).forEach(function (key) {
      if (subjects[key]) any = true;
      if (subjects[key] !== true) subjects[key] = !!subjects[key];
    });
    if (!any) subjects.colors = true;
    if (!ANIMAL_NAME[data.progress.lastAnimal]) data.progress.lastAnimal = 'bunny';
    if (!SUBJECTS[data.progress.lastSubject]) data.progress.lastSubject = 'colors';
    data.settings.volume = clamp(Number(data.settings.volume) || 0, 0, 1);
    var allowed = [0, 10, 20, 30, 60];
    if (allowed.indexOf(Number(data.settings.limitMin)) === -1) data.settings.limitMin = 20;
    data.settings.limitMin = Number(data.settings.limitMin);
  }

  function speak(text) {
    if (!data.settings.voice || !text) return;
    spokenLog.push(text);
    if (spokenLog.length > 40) spokenLog.shift();
    queuedLine = text;
    clearTimeout(speakTimer);
    speakTimer = setTimeout(flushSpeak, 60);
  }

  function flushSpeak() {
    var text = queuedLine;
    if (!text) return;
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      pendingLine = text;
      return;
    }
    try { speechSynthesis.cancel(); } catch (err) { /* ignore */ }
    speakTimer = setTimeout(function () {
      try {
        var u = new SpeechSynthesisUtterance(text);
        u.rate = 0.92;
        u.pitch = 1.08;
        u.volume = clamp(data.settings.volume, 0, 1);
        u.lang = 'en-US';
        var voice = chooseVoice();
        if (voice) u.voice = voice;
        u.onerror = function (ev) {
          if (ev && ev.error === 'not-allowed') pendingLine = text;
        };
        activeUtterance = u;
        if (speechSynthesis.paused && speechSynthesis.resume) speechSynthesis.resume();
        speechSynthesis.speak(u);
      } catch (err) {
        pendingLine = text;
      }
    }, 40);
  }

  function chooseVoice() {
    var voices = [];
    try { voices = speechSynthesis.getVoices() || []; } catch (err) { return null; }
    var en = voices.filter(function (v) { return /^en/i.test(v.lang || ''); });
    var soft = en.find(function (v) {
      return /samantha|female|zira|karen|moira|fiona|google uk english female/i.test(v.name || '');
    });
    return soft || en[0] || voices[0] || null;
  }

  function audioCtx() {
    if (ac) return ac;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ac = new AC();
      master = ac.createGain();
      sfxGain = ac.createGain();
      musicGain = ac.createGain();
      sfxGain.connect(master);
      musicGain.connect(master);
      master.connect(ac.destination);
      applyAudio();
    } catch (err) {
      ac = null;
    }
    return ac;
  }

  function applyAudio() {
    if (!ac) return;
    var vol = clamp(data.settings.volume, 0, 1);
    master.gain.value = data.settings.sound ? 1 : 0;
    sfxGain.gain.value = vol;
    musicGain.gain.value = data.settings.music ? vol * 0.45 : 0;
    if (data.settings.sound && data.settings.music) startMusic();
    else stopMusic();
  }

  function blip(opts) {
    if (!data.settings.sound) return;
    var ctx = audioCtx();
    if (!ctx || !sfxGain) return;
    try {
      if (ctx.state === 'suspended') ctx.resume();
      var now = ctx.currentTime;
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(Math.max(1, opts.from), now);
      if (opts.to && opts.to !== opts.from) {
        o.frequency.exponentialRampToValueAtTime(Math.max(1, opts.to), now + opts.dur);
      }
      var peak = Math.max(0.0002, opts.peak || 0.04);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(peak, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + opts.dur);
      o.connect(g);
      g.connect(sfxGain);
      o.start(now);
      o.stop(now + opts.dur + 0.03);
    } catch (err) { /* ignore audio glitches */ }
  }

  function sfxPop() { blip({ from: 520, to: 190, dur: 0.16, peak: 0.06 }); }
  function sfxToss() { blip({ from: 340, to: 460, dur: 0.08, peak: 0.03 }); }
  function sfxCheer() {
    [523, 659, 784].forEach(function (freq, i) {
      setTimeout(function () { blip({ from: freq, dur: 0.18, peak: 0.04 }); }, i * 90);
    });
  }

  function startMusic() {
    if (musicTimer || !ac) return;
    if (!data.settings.music || !data.settings.sound) return;
    musicTimer = window.setInterval(musicNote, 980);
  }

  function stopMusic() {
    if (musicTimer) clearInterval(musicTimer);
    musicTimer = 0;
  }

  function musicNote() {
    if (!ac || !data.settings.music || !data.settings.sound) return;
    try {
      var idx = MELODY[musicStep % MELODY.length] % SCALE.length;
      musicStep += 1;
      var now = ac.currentTime;
      var o = ac.createOscillator();
      var g = ac.createGain();
      o.type = 'sine';
      o.frequency.value = SCALE[idx];
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.045, now + 0.12);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);
      o.connect(g);
      g.connect(musicGain);
      o.start(now);
      o.stop(now + 1.5);
    } catch (err) { /* ignore */ }
  }

  function unlock() {
    var ctx = audioCtx();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(function () {});
    }
    applyAudio();
    try {
      if (window.speechSynthesis && speechSynthesis.resume) speechSynthesis.resume();
    } catch (err) { /* ignore */ }
    if (pendingLine) {
      var line = pendingLine;
      pendingLine = null;
      speak(line);
    }
  }

  function show(name) {
    state.screen = name;
    SCREENS.forEach(function (id) {
      document.getElementById('screen-' + id).hidden = id !== name;
    });
    gear.hidden = name === 'gate' || name === 'settings';
  }

  function fitCanvas(c) {
    if (!c) return false;
    var w = c.clientWidth;
    var h = c.clientHeight;
    if (w < 2 || h < 2) return false;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var bw = Math.round(w * dpr);
    var bh = Math.round(h * dpr);
    if (c.width !== bw || c.height !== bh) {
      c.width = bw;
      c.height = bh;
    }
    return true;
  }

  function paintCanvas(c, drawFn) {
    if (!fitCanvas(c)) return;
    var ctx = c.getContext('2d');
    var dpr = c.width / c.clientWidth;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, c.clientWidth, c.clientHeight);
    drawFn(ctx, c.clientWidth, c.clientHeight);
  }

  function drawMenus(time) {
    document.querySelectorAll('#screen-animals .pick').forEach(function (btn) {
      var canvas = btn.querySelector('canvas');
      paintCanvas(canvas, function (ctx, w, h) {
        PopDraw.animal(ctx, btn.dataset.animal, w * 0.42, h * 0.78, {
          scale: Math.min(w, h) / 148,
          time: time,
          facing: 1,
          hold: false
        });
        var bob = reduceMotion ? 0 : Math.sin(time * 1.6 + w) * 6;
        PopDraw.projectile(ctx, btn.dataset.animal, w * 0.75, h * 0.36 + bob, time * 0.8, 0.85);
      });
    });
  }

  function updateSubjectButtons() {
    document.querySelectorAll('#screen-subjects [data-subject]').forEach(function (btn) {
      btn.hidden = !data.settings.subjects[btn.dataset.subject];
    });
  }

  function firstSubject() {
    var keysOf = Object.keys(SUBJECTS);
    for (var i = 0; i < keysOf.length; i++) {
      if (data.settings.subjects[keysOf[i]]) return keysOf[i];
    }
    return 'colors';
  }

  function onAnimal(kind) {
    state.kind = kind;
    data.progress.lastAnimal = kind;
    save();
    updateSubjectButtons();
    show('subjects');
    speak(ANIMAL_NAME[kind] + '!');
  }

  function onSubject(subject) {
    if (starting) return;
    if (!data.settings.subjects[subject]) return;
    starting = true;
    state.subject = subject;
    data.progress.lastSubject = subject;
    save();
    startRound();
    setTimeout(function () { starting = false; }, 500);
  }

  function bubbleR() {
    return Math.max(30, Math.min(40, Math.min(logicalW, logicalH) * 0.09));
  }

  function animalScale() {
    var byW = logicalW / 480;
    var byH = logicalH / 420;
    return clamp(Math.min(byW, byH), 0.7, 1.15);
  }

  function field() {
    var top = 92;
    var bottom = logicalH - 88;
    var left = 24;
    var right = logicalW - 24;
    var c = view.getBoundingClientRect();
    if (c.width > 2 && hud && tray) {
      var hb = hud.getBoundingClientRect();
      var tb = tray.getBoundingClientRect();
      top = Math.max(64, hb.bottom - c.top + 8);
      var side = tb.width > 0 && tb.left > c.left + c.width * 0.55;
      if (side) {
        right = Math.min(right, tb.left - c.left - 12);
        bottom = logicalH - 20;
      } else if (tb.height > 0) {
        bottom = Math.min(logicalH - 20, tb.top - c.top - 18);
      }
    }
    if (bottom < top + 90) bottom = top + 90;
    if (right < left + 90) right = left + 90;
    return { left: left, top: top, right: right, bottom: bottom };
  }

  function resize() {
    if (!fitCanvas(view)) return;
    logicalW = view.clientWidth;
    logicalH = view.clientHeight;
    clampPet();
    var r = bubbleR();
    state.bubbles.forEach(function (b) {
      b.r = r;
      clampBubble(b);
    });
  }

  function clampPet() {
    if (!state.pet || logicalW < 2) return;
    var f = field();
    var pad = 30;
    state.pet.x = clamp(state.pet.x, f.left + pad, f.right - pad);
    state.pet.y = clamp(state.pet.y, f.top + pad, f.bottom - pad);
  }

  function clampBubble(b) {
    var f = field();
    b.x = clamp(b.x, f.left + b.r, f.right - b.r);
    b.anchorY = clamp(b.anchorY, f.top + b.r, f.bottom - b.r);
    b.y = clamp(b.y, f.top + b.r, f.bottom - b.r);
  }

  function centerPet() {
    var f = field();
    state.pet.x = (f.left + f.right) / 2;
    state.pet.y = (f.top + f.bottom) / 2 + 16;
    state.pet.tx = state.pet.x;
    state.pet.ty = state.pet.y;
    state.pet.facing = 1;
    state.pet.walk = 0;
    state.pet.moving = false;
  }

  function pickGoal() {
    var values = SUBJECTS[state.subject].values.slice();
    if (values.length > 1 && state.lastGoal !== null && state.lastGoal !== undefined) {
      var filtered = values.filter(function (v) { return v !== state.lastGoal; });
      if (filtered.length) values = filtered;
    }
    var value = values[Math.floor(Math.random() * values.length)];
    state.lastGoal = value;
    state.goal = value;
  }

  function spawnBubble(correct) {
    var values = SUBJECTS[state.subject].values;
    var value = state.goal;
    if (!correct) {
      var others = values.filter(function (v) { return v !== state.goal; });
      value = others.length ? others[Math.floor(Math.random() * others.length)] : state.goal;
    }
    var f = field();
    var r = bubbleR();
    var x = (f.left + f.right) / 2;
    var y = (f.top + f.bottom) / 2;
    for (var i = 0; i < 16; i++) {
      var tx = f.left + r + Math.random() * Math.max(8, f.right - f.left - r * 2);
      var ty = f.top + r + Math.random() * Math.max(8, f.bottom - f.top - r * 2);
      if (Math.hypot(tx - state.pet.x, ty - state.pet.y) > 120) {
        x = tx;
        y = ty;
        break;
      }
    }
    state.bubbles.push({
      id: bubbleSeq++,
      value: value,
      x: x,
      y: y,
      anchorY: y,
      phase: Math.random() * Math.PI * 2,
      drift: 0.55 + Math.random() * 0.5,
      kickX: 0,
      kickY: 0,
      wobble: 0,
      r: r,
      hint: false
    });
  }

  function separateBubbles() {
    var list = state.bubbles;
    for (var i = 0; i < list.length; i++) {
      for (var j = i + 1; j < list.length; j++) {
        var a = list[i];
        var b = list[j];
        var dx = b.x - a.x;
        var dy = b.y - a.y;
        var dist = Math.hypot(dx, dy) || 0.01;
        var min = a.r + b.r + 12;
        if (dist < min) {
          var push = (min - dist) / 2;
          dx /= dist;
          dy /= dist;
          a.x -= dx * push;
          b.x += dx * push;
          a.anchorY -= dy * push;
          b.anchorY += dy * push;
        }
      }
      var petDx = list[i].x - state.pet.x;
      var petDy = list[i].y - state.pet.y;
      var petD = Math.hypot(petDx, petDy) || 1;
      var petMin = list[i].r + 58;
      if (petD < petMin) {
        list[i].x += (petDx / petD) * (petMin - petD);
        list[i].anchorY += (petDy / petD) * (petMin - petD);
      }
      clampBubble(list[i]);
    }
  }

  function updateBubbles(dt) {
    var f = field();
    state.bubbles.forEach(function (b) {
      b.phase += dt * b.drift;
      b.x += Math.sin(b.phase) * 16 * dt;
      b.anchorY += Math.cos(b.phase * 0.8) * 12 * dt;
      b.x += b.kickX * dt;
      b.anchorY += b.kickY * dt;
      b.kickX *= Math.exp(-1.6 * dt);
      b.kickY *= Math.exp(-1.6 * dt);
      if (b.wobble > 0) b.wobble = Math.max(0, b.wobble - dt * 1.3);
      var pad = b.r;
      if (b.x < f.left + pad) { b.x = f.left + pad; b.kickX = Math.abs(b.kickX) * 0.3; }
      if (b.x > f.right - pad) { b.x = f.right - pad; b.kickX = -Math.abs(b.kickX) * 0.3; }
      if (b.anchorY < f.top + pad) { b.anchorY = f.top + pad; b.kickY = Math.abs(b.kickY) * 0.3; }
      if (b.anchorY > f.bottom - pad) { b.anchorY = f.bottom - pad; b.kickY = -Math.abs(b.kickY) * 0.3; }
      b.y = b.anchorY + Math.sin(b.phase * 1.3) * 7;
      b.y = clamp(b.y, f.top + pad, f.bottom - pad);
    });
    separateBubbles();
  }

  function fillBubbles() {
    state.bubbles = [];
    spawnBubble(true);
    spawnBubble(true);
    spawnBubble(false);
    spawnBubble(false);
    for (var i = 0; i < 10; i++) separateBubbles();
  }

  function ensureBubbles() {
    var guard = 0;
    while (state.bubbles.length < 4 && guard < 6) {
      guard += 1;
      var correct = state.bubbles.filter(function (b) { return b.value === state.goal; }).length;
      var wrong = state.bubbles.length - correct;
      if (correct < 1) spawnBubble(true);
      else if (wrong < 1) spawnBubble(false);
      else spawnBubble(correct < 2);
    }
    separateBubbles();
  }

  function drawGoal() {
    var canvas = document.getElementById('goal-canvas');
    paintCanvas(canvas, function (ctx, w, h) {
      PopDraw.badge(ctx, state.subject, state.goal, w / 2, h / 2 + 2, Math.min(w, h) * 0.4);
    });
  }

  function buildTray() {
    tray.textContent = '';
    for (var i = 0; i < ROUND; i++) {
      var slot = document.createElement('div');
      slot.className = 'slot';
      var canvas = document.createElement('canvas');
      slot.appendChild(canvas);
      tray.appendChild(slot);
    }
  }

  function paintSlot(i) {
    var slot = tray.children[i];
    if (!slot) return;
    var canvas = slot.querySelector('canvas');
    var id = state.roundCritters[i];
    var hopping = state.hoppers.some(function (h) { return h.slot === i; });
    paintCanvas(canvas, function (ctx, w, h) {
      if (id && !hopping) {
        PopDraw.critter(ctx, id, w / 2, h / 2 + 2, { scale: Math.min(w, h) / 68 });
      }
    });
  }

  function paintAllSlots() {
    for (var i = 0; i < ROUND; i++) paintSlot(i);
  }

  function buildNests() {
    var grid = document.getElementById('nests');
    if (grid.children.length) return;
    CRITTERS.forEach(function (id) {
      var nest = document.createElement('div');
      nest.className = 'nest';
      nest.dataset.critter = id;
      nest.appendChild(document.createElement('canvas'));
      grid.appendChild(nest);
    });
  }

  function setupRound() {
    state.dancing = false;
    state.danceStarted = false;
    state.danceT = 0;
    state.pops = 0;
    state.roundCritters = [];
    state.projectile = null;
    state.shot = null;
    state.trail = [];
    state.hoppers = [];
    state.particles = [];
    state.idleT = 0;
    state.mark = null;
    state.fresh = [];
    state.restSoon = false;
    state.closingLine = 'You did it!';
    star.hidden = true;
    star.classList.remove('show');
    pickGoal();
    centerPet();
    fillBubbles();
    drawGoal();
    paintAllSlots();
    updatePie();
    speak(SUBJECTS[state.subject].phrase(state.goal));
  }

  function startRound() {
    if (data.settings.limitMin > 0 && timeLeft() <= 0) {
      goRest();
      return;
    }
    show('play');
    view.getBoundingClientRect();
    resize();
    if (logicalW < 2) {
      requestAnimationFrame(function () {
        resize();
        setupRound();
      });
    } else {
      setupRound();
    }
  }

  function playedToday() {
    var base = data.play.date === today() ? (Number(data.play.ms) || 0) : 0;
    return base + state.sessionMs;
  }

  function timeLeft() {
    if (!data.settings.limitMin) return Infinity;
    return data.settings.limitMin * 60000 - playedToday();
  }

  function flushTime() {
    if (state.sessionMs <= 0) return;
    var day = today();
    if (data.play.date !== day) {
      data.play.date = day;
      data.play.ms = 0;
      data.play.warned = false;
    }
    data.play.ms = (Number(data.play.ms) || 0) + state.sessionMs;
    state.sessionMs = 0;
    save();
  }

  function addPlayTime(ms) {
    var day = today();
    if (data.play.date !== day) {
      data.play.date = day;
      data.play.ms = 0;
      data.play.warned = false;
      state.sessionMs = 0;
    }
    state.sessionMs += ms;
    if (state.sessionMs >= 4000) flushTime();
  }

  function updatePie() {
    var timer = document.getElementById('timer');
    if (!data.settings.limitMin) {
      timer.hidden = true;
      return;
    }
    timer.hidden = false;
    var total = data.settings.limitMin * 60000;
    var left = timeLeft();
    timer.style.setProperty('--p', String(clamp(left / total, 0, 1)));
    timer.classList.toggle('low', left <= 60000);
  }

  function goRest() {
    var already = state.screen === 'rest';
    state.restSoon = false;
    state.dancing = false;
    state.shot = null;
    state.projectile = null;
    flushTime();
    show('rest');
    if (!already) speak('Time to rest.');
  }

  function showCollection(restAfter) {
    state.restAfter = !!restAfter;
    show('collection');
    requestAnimationFrame(drawCollection);
    if (restAfter) {
      setTimeout(function () {
        if (state.screen === 'collection' && state.restAfter) goRest();
      }, 6500);
    }
  }

  function drawCollection() {
    buildNests();
    var have = data.progress.collected;
    var grid = document.getElementById('nests');
    var complete = have.length >= CRITTERS.length;
    grid.classList.toggle('complete', complete);
    document.getElementById('reward-stars').classList.toggle('complete', complete);
    Array.prototype.forEach.call(grid.children, function (nest) {
      var id = nest.dataset.critter;
      var canvas = nest.querySelector('canvas');
      var got = have.indexOf(id) !== -1;
      nest.classList.toggle('got', got);
      nest.classList.toggle('new', state.fresh.indexOf(id) !== -1);
      paintCanvas(canvas, function (ctx, w, h) {
        PopDraw.critter(ctx, id, w / 2, h / 2 + 2, {
          scale: Math.min(w, h) / 58,
          ghost: !got
        });
      });
    });
    paintCanvas(document.getElementById('again-canvas'), function (ctx, w, h) {
      PopDraw.animal(ctx, state.kind, w * 0.5, h * 0.78, {
        scale: Math.min(w, h) / 120,
        time: 0,
        facing: 1
      });
    });
    var rest = state.restAfter;
    document.getElementById('again').hidden = rest;
    document.getElementById('change-subject').hidden = rest;
    document.getElementById('change-animal').hidden = rest;
    document.getElementById('go-rest').hidden = !rest;
  }

  function nextCritter() {
    var have = data.progress.collected;
    for (var i = 0; i < CRITTERS.length; i++) {
      if (have.indexOf(CRITTERS[i]) === -1) return CRITTERS[i];
    }
    return CRITTERS[(have.length + state.pops) % CRITTERS.length];
  }

  function puff(x, y, color) {
    var count = reduceMotion ? 4 : 9;
    for (var i = 0; i < count; i++) {
      var a = Math.random() * Math.PI * 2;
      var speed = 24 + Math.random() * 46;
      state.particles.push({
        x: x,
        y: y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 16,
        life: 0.55,
        max: 0.55,
        r: 3 + Math.random() * 3,
        color: color
      });
    }
  }

  function popCorrect(b) {
    var id = nextCritter();
    var isNew = data.progress.collected.indexOf(id) === -1;
    if (isNew) {
      data.progress.collected.push(id);
      state.fresh.push(id);
    }
    if (!data.progress.seenTutorial) data.progress.seenTutorial = true;
    save();
    state.roundCritters.push(id);
    state.hoppers.push({
      critter: id,
      sx: b.x,
      sy: b.y,
      slot: state.pops,
      t: 0,
      dur: 0.72
    });
    var finalPop = state.pops + 1 >= ROUND;
    var justSet = isNew && data.progress.collected.length === CRITTERS.length;
    if (finalPop) state.closingLine = justSet ? 'All the friends!' : 'You did it!';
    else if (justSet) speak('All the friends!');
    else speak(CHEER[state.pops % CHEER.length]);
    state.pops += 1;
    state.idleT = 0;
    puff(b.x, b.y, PopDraw.swatch(state.subject, b.value));
    sfxPop();
    state.bubbles = state.bubbles.filter(function (item) { return item.id !== b.id; });
    if (state.pops < ROUND) ensureBubbles();
  }

  function bounce(b) {
    var dx = b.x - state.pet.x;
    var dy = b.y - state.pet.y;
    var f = field();
    var margin = b.r + 36;
    if (b.x < f.left + margin) dx = Math.abs(dx) + 80;
    if (b.x > f.right - margin) dx = -Math.abs(dx) - 80;
    if (b.y < f.top + margin) dy = Math.abs(dy) + 80;
    if (b.y > f.bottom - margin) dy = -Math.abs(dy) - 80;
    var dist = Math.hypot(dx, dy) || 1;
    b.kickX = (dx / dist) * 240;
    b.kickY = (dy / dist) * 180;
    b.wobble = 1;
  }

  function resolveHit(b) {
    if (!b) return;
    if (b.value === state.goal) popCorrect(b);
    else bounce(b);
  }

  function shootBubble(b) {
    if (!b || state.dancing || state.screen !== 'play') return;
    state.idleT = 0;
    if (state.projectile) return;
    state.shot = { id: b.id, wind: 0 };
    state.pet.facing = b.x >= state.pet.x ? 1 : -1;
    sfxToss();
  }

  function launch(b) {
    var sc = animalScale();
    state.projectile = {
      id: b.id,
      sx: state.pet.x + state.pet.facing * 28 * sc,
      sy: state.pet.y - 32 * sc,
      x: state.pet.x,
      y: state.pet.y - 20,
      t: 0,
      dur: 0.42,
      dest: { x: b.x, y: b.y }
    };
    state.shot = null;
    state.trail = [];
  }

  function hitBubble(x, y) {
    var best = null;
    var bestD = Infinity;
    for (var i = state.bubbles.length - 1; i >= 0; i--) {
      var b = state.bubbles[i];
      var d = Math.hypot(x - b.x, y - b.y);
      if (d <= b.r + 16 && d < bestD) {
        best = b;
        bestD = d;
      }
    }
    return best;
  }

  function canvasPos(e) {
    var r = view.getBoundingClientRect();
    if (r.width < 2 || logicalW < 2) return null;
    return {
      x: (e.clientX - r.left) * (logicalW / r.width),
      y: (e.clientY - r.top) * (logicalH / r.height)
    };
  }

  function shootNearest() {
    var best = null;
    var bestD = Infinity;
    state.bubbles.forEach(function (b) {
      var d = Math.hypot(b.x - state.pet.x, b.y - state.pet.y);
      if (d < bestD) { best = b; bestD = d; }
    });
    if (best) shootBubble(best);
  }

  function updatePet(dt) {
    var mx = 0;
    var my = 0;
    if (keys.has('l')) mx -= 1;
    if (keys.has('r')) mx += 1;
    if (keys.has('u')) my -= 1;
    if (keys.has('d')) my += 1;
    var speed = Math.max(150, Math.min(logicalW, logicalH) * 0.72);
    if (!state.dancing && (mx || my)) {
      var len = Math.hypot(mx, my);
      state.pet.x += (mx / len) * speed * dt;
      state.pet.y += (my / len) * speed * dt;
      state.pet.tx = state.pet.x;
      state.pet.ty = state.pet.y;
      if (mx) state.pet.facing = mx > 0 ? 1 : -1;
      state.pet.moving = true;
      state.idleT = 0;
    } else if (!state.dancing) {
      var dx = state.pet.tx - state.pet.x;
      var dy = state.pet.ty - state.pet.y;
      var dist = Math.hypot(dx, dy);
      if (dist > 4) {
        var step = Math.min(dist, speed * dt);
        state.pet.x += (dx / dist) * step;
        state.pet.y += (dy / dist) * step;
        if (Math.abs(dx) > 2) state.pet.facing = dx > 0 ? 1 : -1;
        state.pet.moving = true;
      } else state.pet.moving = false;
    } else state.pet.moving = false;
    clampPet();
    if (state.pet.moving) state.pet.walk += dt * 9;
  }

  function updateProjectile(dt) {
    if (state.shot && !state.projectile) {
      state.shot.wind += dt;
      var target = null;
      for (var i = 0; i < state.bubbles.length; i++) {
        if (state.bubbles[i].id === state.shot.id) target = state.bubbles[i];
      }
      if (!target) state.shot = null;
      else if (state.shot.wind >= 0.08) launch(target);
    }
    var p = state.projectile;
    if (!p) return;
    var destBubble = null;
    for (var j = 0; j < state.bubbles.length; j++) {
      if (state.bubbles[j].id === p.id) destBubble = state.bubbles[j];
    }
    var dest = destBubble ? { x: destBubble.x, y: destBubble.y } : p.dest;
    p.dest = dest;
    p.t += dt;
    var k = clamp(p.t / p.dur, 0, 1);
    var e = k * k * (3 - 2 * k);
    p.x = p.sx + (dest.x - p.sx) * e;
    p.y = p.sy + (dest.y - p.sy) * e;
    state.trail.push({ x: p.x, y: p.y, life: 0.22 });
    if (state.trail.length > 7) state.trail.shift();
    if (k >= 1) {
      state.projectile = null;
      state.trail = [];
      if (destBubble) resolveHit(destBubble);
    }
  }

  function updateHoppers(dt) {
    var keep = [];
    state.hoppers.forEach(function (h) {
      h.t += dt;
      if (h.t >= h.dur) paintSlot(h.slot);
      else keep.push(h);
    });
    state.hoppers = keep;
  }

  function updateParticles(dt) {
    var keep = [];
    state.particles.forEach(function (p) {
      p.t = (p.t || 0) + dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 18 * dt;
      p.life -= dt;
      if (p.life > 0) keep.push(p);
    });
    state.particles = keep;
  }

  function maybeStartDance() {
    if (state.danceStarted || state.pops < ROUND) return;
    if (state.hoppers.length || state.projectile || state.shot) return;
    state.danceStarted = true;
    state.dancing = true;
    state.danceT = 0;
    data.progress.rounds += 1;
    save();
    star.hidden = false;
    if (!reduceMotion) {
      star.classList.remove('show');
      void star.offsetWidth;
      star.classList.add('show');
    }
    speak(state.closingLine);
    sfxCheer();
    if (!reduceMotion) {
      for (var i = 0; i < 8; i++) {
        var a = (i / 8) * Math.PI * 2;
        state.particles.push({
          x: state.pet.x,
          y: state.pet.y - 30,
          vx: Math.cos(a) * 36,
          vy: Math.sin(a) * 28 - 20,
          life: 1,
          max: 1,
          r: 4,
          color: i % 2 ? '#f2c14e' : '#fffaf3'
        });
      }
    }
  }

  function finishDance() {
    var restAfter = !!(data.settings.limitMin && timeLeft() <= 0);
    showCollection(restAfter);
  }

  function maybeRest() {
    if (!state.restSoon || state.dancing) return;
    if (state.hoppers.length || state.projectile || state.shot) return;
    if (state.pops >= ROUND) return;
    goRest();
  }

  function tickTime(dt) {
    if (!data.settings.limitMin) {
      updatePie();
      return;
    }
    addPlayTime(dt * 1000);
    var left = timeLeft();
    updatePie();
    if (left <= 60000 && left > 0 && !data.play.warned) {
      data.play.warned = true;
      save();
      speak('One more minute. Then we rest.');
    }
    if (left <= 0) state.restSoon = true;
  }

  function slotPoint(i) {
    var slot = tray.children[i];
    var c = view.getBoundingClientRect();
    if (!slot || c.width < 2 || logicalW < 2) {
      return { x: logicalW * (0.18 + i * 0.16), y: logicalH - 36 };
    }
    var r = slot.getBoundingClientRect();
    return {
      x: (r.left + r.width / 2 - c.left) * (logicalW / c.width),
      y: (r.top + r.height / 2 - c.top) * (logicalH / c.height)
    };
  }

  function updatePlay(dt, time) {
    tickTime(dt);
    updatePet(dt);
    updateBubbles(dt);
    updateProjectile(dt);
    updateHoppers(dt);
    updateParticles(dt);
    state.idleT += dt;
    if (!state.dancing && !state.restSoon && state.idleT > IDLE_SECONDS) {
      state.idleT = 0;
      speak(SUBJECTS[state.subject].phrase(state.goal));
    }
    if (state.dancing) {
      state.danceT += dt;
      var limit = reduceMotion ? 1.1 : 2.7;
      if (state.danceT > limit) finishDance();
    } else {
      maybeStartDance();
      maybeRest();
    }
    updateHand(time, dt);
  }

  function drawPlay(time) {
    var ctx = view.getContext('2d');
    var dpr = view.width / Math.max(1, logicalW);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, logicalW, logicalH);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    PopDraw.meadow(ctx, logicalW, logicalH, time);
    if (state.mark && !state.dancing) {
      var md = Math.hypot(state.pet.x - state.mark.x, state.pet.y - state.mark.y);
      if (md > 10) {
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(state.mark.x, state.mark.y, 11, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    state.bubbles.forEach(function (b) { PopDraw.bubble(ctx, state.subject, b, time); });
    var bounce = 0;
    if (state.dancing) bounce = Math.abs(Math.sin(state.danceT * Math.PI * 2));
    var wind = state.shot ? clamp(state.shot.wind / 0.08, 0, 1) : 0;
    PopDraw.animal(ctx, state.kind, state.pet.x, state.pet.y, {
      scale: animalScale(),
      facing: state.pet.facing,
      walk: state.pet.walk,
      time: time,
      hold: !state.projectile,
      wind: wind,
      bounce: bounce,
      sway: state.dancing
    });
    state.trail.forEach(function (t) {
      ctx.globalAlpha = clamp(t.life * 3, 0, 0.45);
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 4, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    if (state.projectile) {
      PopDraw.projectile(ctx, state.kind, state.projectile.x, state.projectile.y, time * 6, 1);
    }
    state.hoppers.forEach(function (h) {
      var k = clamp(h.t / h.dur, 0, 1);
      var e = k * k * (3 - 2 * k);
      var pos = slotPoint(h.slot);
      var x = h.sx + (pos.x - h.sx) * e;
      var y = h.sy + (pos.y - h.sy) * e - Math.sin(Math.PI * k) * 64;
      PopDraw.critter(ctx, h.critter, x, y, { scale: 0.72 });
    });
    state.particles.forEach(function (p) {
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    state.trail.forEach(function (t) { t.life -= 0.016; });
  }

  function drawSleep(time) {
    paintCanvas(document.getElementById('sleep-canvas'), function (ctx, w, h) {
      var breathe = reduceMotion ? 1 : 1 + Math.sin(time * 1.3) * 0.015;
      PopDraw.animal(ctx, state.kind || data.progress.lastAnimal, w * 0.5, h * 0.78, {
        scale: (Math.min(w, h) / 150) * breathe,
        sleep: true,
        facing: 1,
        time: time,
        hold: false
      });
    });
  }

  function placeHand(x, y, scale) {
    var sc = scale || 1;
    hand.hidden = false;
    hand.style.left = (x - 31 * sc) + 'px';
    hand.style.top = (y - 8 * sc) + 'px';
    hand.style.transform = 'scale(' + sc + ')';
  }

  function awayFromBubbles() {
    var dx = 0;
    var dy = -1;
    var best = Infinity;
    state.bubbles.forEach(function (b) {
      var ddx = state.pet.x - b.x;
      var ddy = state.pet.y - b.y;
      var dist = Math.hypot(ddx, ddy);
      if (dist < best && dist > 1) {
        best = dist;
        dx = ddx / dist;
        dy = ddy / dist;
      }
    });
    if (!isFinite(best)) return { x: 0, y: -1 };
    var f = field();
    var reachX = 78;
    var reachY = 48;
    if (state.pet.y + dy * reachY > f.bottom - 24) dy = Math.min(dy, 0);
    if (state.pet.y + dy * reachY < f.top + 24) dy = Math.max(dy, 0);
    if (state.pet.x + dx * reachX > f.right - 24) dx = Math.min(dx, 0);
    if (state.pet.x + dx * reachX < f.left + 24) dx = Math.max(dx, 0);
    var len = Math.hypot(dx, dy);
    if (len < 0.2) return { x: state.pet.x < (f.left + f.right) / 2 ? 1 : -1, y: 0 };
    return { x: dx / len, y: dy / len };
  }

  function hideHand() { hand.hidden = true; }

  function centerOf(el, fx, fy) {
    if (!el) return null;
    var r = el.getBoundingClientRect();
    if (r.width < 2) return null;
    return { x: r.left + r.width * (fx || 0.55), y: r.top + r.height * (fy || 0.58) };
  }

  function updateHand(time, dt) {
    if (data.progress.seenTutorial || state.dancing) {
      hideHand();
      state.bubbles.forEach(function (b) { b.hint = false; });
      return;
    }
    if (state.screen === 'gate' || state.screen === 'settings' || state.screen === 'collection' || state.screen === 'rest') {
      hideHand();
      return;
    }
    state.tutT += dt || 0;
    if (state.screen === 'animals') {
      var animalBtn = document.querySelector('#screen-animals [data-animal="bunny"]');
      var ap = centerOf(animalBtn, 0.5, 0.9);
      if (!ap) { hideHand(); return; }
      var bob = reduceMotion ? 1 : 0.96 + Math.sin(state.tutT * 3) * 0.06;
      placeHand(ap.x, ap.y, bob < 0.94 ? 0.9 : 1);
      return;
    }
    if (state.screen === 'subjects') {
      var subBtn = document.querySelector('#screen-subjects button:not([hidden])');
      var sp = centerOf(subBtn, 0.5, 0.9);
      if (!sp) { hideHand(); return; }
      placeHand(sp.x, sp.y, 1);
      return;
    }
    if (state.screen !== 'play') { hideHand(); return; }
    state.bubbles.forEach(function (b) { b.hint = false; });
    var correct = null;
    for (var i = 0; i < state.bubbles.length; i++) {
      if (state.bubbles[i].value === state.goal) { correct = state.bubbles[i]; break; }
    }
    if (!correct) { hideHand(); return; }
    if (reduceMotion) {
      var parked = worldToClient(correct.x, correct.y);
      placeHand(parked.x, parked.y, 1);
      correct.hint = true;
      return;
    }
    var cycle = state.tutT % 5.2;
    var away = awayFromBubbles();
    if (cycle < 2.3) {
      var k = cycle / 2.3;
      var ease = k * k * (3 - 2 * k);
      var x = state.pet.x + away.x * ease * 78;
      var y = state.pet.y + away.y * ease * 48;
      var p = worldToClient(x, y);
      placeHand(p.x, p.y, k > 0.2 && k < 0.85 ? 0.9 : 1);
    } else {
      var k2 = (cycle - 2.3) / 2.9;
      var e2 = Math.min(1, k2 * 1.25);
      e2 = e2 * e2 * (3 - 2 * e2);
      var x2 = state.pet.x + (correct.x - state.pet.x) * e2;
      var y2 = state.pet.y + (correct.y - state.pet.y) * e2;
      var p2 = worldToClient(x2, y2);
      placeHand(p2.x, p2.y, k2 > 0.72 ? 0.86 : 1);
      if (k2 > 0.45) correct.hint = true;
    }
  }

  function worldToClient(x, y) {
    var r = view.getBoundingClientRect();
    return {
      x: r.left + (x / logicalW) * r.width,
      y: r.top + (y / logicalH) * r.height
    };
  }

  function newQuestion() {
    var add = Math.random() < 0.7;
    var a;
    var b;
    var ans;
    var text;
    if (add) {
      a = 1 + Math.floor(Math.random() * 5);
      b = 1 + Math.floor(Math.random() * 5);
      ans = a + b;
      text = a + ' + ' + b;
    } else {
      b = 1 + Math.floor(Math.random() * 4);
      ans = 1 + Math.floor(Math.random() * 5);
      a = ans + b;
      text = a + ' - ' + b;
    }
    gateAnswer = ans;
    document.getElementById('gate-q').textContent = text;
    var choices = [ans];
    var guard = 0;
    while (choices.length < 4 && guard < 20) {
      guard += 1;
      var n = ans + (Math.random() < 0.5 ? -1 : 1) * (1 + Math.floor(Math.random() * 4));
      if (n >= 0 && n <= 14 && choices.indexOf(n) === -1) choices.push(n);
    }
    for (var i = choices.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = choices[i];
      choices[i] = choices[j];
      choices[j] = tmp;
    }
    var box = document.getElementById('gate-answers');
    box.textContent = '';
    choices.forEach(function (n) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ans';
      btn.textContent = String(n);
      btn.addEventListener('click', function () { chooseAnswer(n); });
      box.appendChild(btn);
    });
  }

  function chooseAnswer(n) {
    if (n === gateAnswer) {
      gateMisses = 0;
      openSettings();
      return;
    }
    gateMisses += 1;
    var q = document.getElementById('gate-q');
    q.classList.remove('shake');
    void q.offsetWidth;
    q.classList.add('shake');
    if (gateMisses >= 3) {
      gateMisses = 0;
      closeGate();
      return;
    }
    setTimeout(newQuestion, 320);
  }

  function openGate() {
    if (state.screen === 'gate' || state.screen === 'settings') return;
    state.returnScreen = state.screen;
    gateMisses = 0;
    cancelHoldVisual();
    show('gate');
    newQuestion();
  }

  function closeGate() {
    resumeScreen(state.returnScreen || 'animals');
  }

  function openSettings() {
    syncSettingsForm();
    show('settings');
  }

  function closeSettings() {
    applyAudio();
    save();
    if (data.settings.limitMin > 0 && timeLeft() <= 0) {
      goRest();
      return;
    }
    if (state.returnScreen === 'rest' || state.returnScreen === 'gate') {
      show('animals');
      return;
    }
    resumeScreen(state.returnScreen || 'animals');
  }

  function resumeScreen(name) {
    if (name === 'play') {
      show('play');
      requestAnimationFrame(function () {
        resize();
        paintAllSlots();
        drawGoal();
        updatePie();
      });
      return;
    }
    if (name === 'collection') {
      show('collection');
      requestAnimationFrame(drawCollection);
      return;
    }
    if (name === 'rest') {
      show('rest');
      return;
    }
    show(name === 'subjects' ? 'subjects' : 'animals');
    if (name === 'subjects') updateSubjectButtons();
  }

  function syncSettingsForm() {
    document.querySelectorAll('#limits button').forEach(function (btn) {
      btn.classList.toggle('on', Number(btn.dataset.limit) === Number(data.settings.limitMin));
    });
    document.getElementById('tog-sound').checked = !!data.settings.sound;
    document.getElementById('tog-voice').checked = !!data.settings.voice;
    document.getElementById('tog-music').checked = !!data.settings.music;
    document.getElementById('vol').value = String(Math.round(data.settings.volume * 100));
    renderSubjectToggles();
    var resetBtn = document.getElementById('reset');
    resetBtn.textContent = 'Reset progress';
    resetArmed = false;
  }

  function renderSubjectToggles() {
    var box = document.getElementById('subj-toggles');
    box.textContent = '';
    Object.keys(SUBJECTS).forEach(function (key) {
      var row = document.createElement('label');
      row.className = 'subj-row';
      var input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = !!data.settings.subjects[key];
      input.addEventListener('change', function () {
        var next = input.checked;
        var still = Object.keys(SUBJECTS).some(function (k) {
          return k === key ? next : !!data.settings.subjects[k];
        });
        if (!still) {
          input.checked = true;
          return;
        }
        data.settings.subjects[key] = next;
        save();
        updateSubjectButtons();
      });
      var icon = document.createElement('span');
      var src = document.querySelector('#screen-subjects [data-subject="' + key + '"] svg');
      if (src) {
        var svg = src.cloneNode(true);
        svg.classList.add('mini');
        icon.appendChild(svg);
      }
      var name = document.createElement('span');
      name.textContent = SUBJECTS[key].label;
      row.appendChild(input);
      row.appendChild(icon);
      row.appendChild(name);
      box.appendChild(row);
    });
  }

  function cancelHoldVisual() {
    clearTimeout(holdTimer);
    holdTimer = 0;
    if (holdFrame) cancelAnimationFrame(holdFrame);
    holdFrame = 0;
    gear.style.setProperty('--hold', '0');
  }

  function onGearDown(e) {
    if (gear.hidden) return;
    e.preventDefault();
    try { gear.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    var start = performance.now();
    cancelHoldVisual();
    var tick = function () {
      var p = clamp((performance.now() - start) / 3000, 0, 1);
      gear.style.setProperty('--hold', String(p));
      if (p < 1) holdFrame = requestAnimationFrame(tick);
    };
    holdFrame = requestAnimationFrame(tick);
    holdTimer = setTimeout(openGate, 3000);
  }

  function wire() {
    document.querySelectorAll('#screen-animals [data-animal]').forEach(function (btn) {
      btn.addEventListener('click', function () { onAnimal(btn.dataset.animal); });
    });
    document.querySelectorAll('#screen-subjects [data-subject]').forEach(function (btn) {
      btn.addEventListener('click', function () { onSubject(btn.dataset.subject); });
    });
    document.getElementById('again').addEventListener('click', function () {
      state.fresh = [];
      startRound();
    });
    document.getElementById('change-subject').addEventListener('click', function () {
      updateSubjectButtons();
      show('subjects');
    });
    document.getElementById('change-animal').addEventListener('click', function () { show('animals'); });
    document.getElementById('go-rest').addEventListener('click', goRest);

    view.addEventListener('pointerdown', function (e) {
      if (state.screen !== 'play') return;
      if (pointerId !== null) return;
      pointerId = e.pointerId;
      try { view.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      if (state.dancing) {
        if (state.danceT > 0.45) finishDance();
        pointerMode = 'dance';
        return;
      }
      var p = canvasPos(e);
      if (!p) return;
      var b = hitBubble(p.x, p.y);
      if (b) {
        pointerMode = 'shoot';
        shootBubble(b);
      } else {
        pointerMode = 'move';
        state.pet.tx = p.x;
        state.pet.ty = p.y;
        state.mark = { x: p.x, y: p.y };
        state.idleT = 0;
      }
    });
    view.addEventListener('pointermove', function (e) {
      if (e.pointerId !== pointerId || pointerMode !== 'move') return;
      var p = canvasPos(e);
      if (!p) return;
      state.pet.tx = p.x;
      state.pet.ty = p.y;
      state.mark = { x: p.x, y: p.y };
    });
    function endPointer(e) {
      if (e.pointerId !== pointerId) return;
      pointerId = null;
      pointerMode = null;
    }
    view.addEventListener('pointerup', endPointer);
    view.addEventListener('pointercancel', endPointer);
    view.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    window.addEventListener('keydown', function (e) {
      var map = {
        ArrowUp: 'u', ArrowDown: 'd', ArrowLeft: 'l', ArrowRight: 'r',
        w: 'u', a: 'l', s: 'd', d: 'r', W: 'u', A: 'l', S: 'd', D: 'r'
      };
      if (map[e.key] && state.screen === 'play' && !state.dancing) {
        e.preventDefault();
        keys.add(map[e.key]);
        state.idleT = 0;
      }
      if ((e.key === ' ' || e.key === 'Spacebar') && state.screen === 'play' && !state.dancing && e.target === document.body) {
        e.preventDefault();
        shootNearest();
      }
    });
    window.addEventListener('keyup', function (e) {
      var map = {
        ArrowUp: 'u', ArrowDown: 'd', ArrowLeft: 'l', ArrowRight: 'r',
        w: 'u', a: 'l', s: 'd', d: 'r', W: 'u', A: 'l', S: 'd', D: 'r'
      };
      if (map[e.key]) keys.delete(map[e.key]);
    });
    window.addEventListener('blur', function () { keys.clear(); });

    gear.addEventListener('pointerdown', onGearDown);
    gear.addEventListener('pointerup', cancelHoldVisual);
    gear.addEventListener('pointercancel', cancelHoldVisual);

    document.getElementById('gate-back').addEventListener('click', closeGate);
    document.getElementById('settings-done').addEventListener('click', closeSettings);
    document.getElementById('limits').addEventListener('click', function (e) {
      var btn = e.target.closest('button');
      if (!btn) return;
      data.settings.limitMin = Number(btn.dataset.limit);
      if (timeLeft() > 60000) data.play.warned = false;
      save();
      syncSettingsForm();
      updatePie();
    });
    document.getElementById('clear-time').addEventListener('click', function () {
      data.play.date = today();
      data.play.ms = 0;
      data.play.warned = false;
      state.sessionMs = 0;
      state.restSoon = false;
      save();
      updatePie();
    });
    document.getElementById('tog-sound').addEventListener('change', function (e) {
      data.settings.sound = e.target.checked;
      audioCtx();
      applyAudio();
      save();
    });
    document.getElementById('tog-voice').addEventListener('change', function (e) {
      data.settings.voice = e.target.checked;
      save();
    });
    document.getElementById('tog-music').addEventListener('change', function (e) {
      data.settings.music = e.target.checked;
      audioCtx();
      unlock();
      applyAudio();
      save();
    });
    document.getElementById('vol').addEventListener('input', function (e) {
      data.settings.volume = Number(e.target.value) / 100;
      applyAudio();
      save();
    });
    document.getElementById('vol').addEventListener('change', function () { sfxPop(); });
    document.getElementById('reset').addEventListener('click', function () {
      var btn = document.getElementById('reset');
      if (!resetArmed) {
        resetArmed = true;
        btn.textContent = 'Tap again to reset';
        setTimeout(function () {
          if (!resetArmed) return;
          resetArmed = false;
          btn.textContent = 'Reset progress';
        }, 4000);
        return;
      }
      data.progress.collected = [];
      data.progress.rounds = 0;
      data.progress.seenTutorial = false;
      state.fresh = [];
      resetArmed = false;
      btn.textContent = 'Progress reset';
      save();
    });

    document.addEventListener('pointerdown', unlock, true);
    window.addEventListener('pagehide', flushTime);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) flushTime();
    });
    window.addEventListener('resize', function () {
      if (state.screen === 'play') resize();
    });
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function () {
        if (state.screen === 'play') resize();
      });
      ro.observe(view);
    }
    if (window.speechSynthesis && speechSynthesis.addEventListener) {
      speechSynthesis.addEventListener('voiceschanged', function () {});
    }
  }

  function boot() {
    buildTray();
    buildNests();
    wire();
    updateSubjectButtons();
    if (data.settings.limitMin > 0 && timeLeft() <= 0) goRest();
    else show('animals');
  }

  var last = performance.now();
  function loop(now) {
    var dt = (now - last) / 1000;
    last = now;
    if (dt < 0) dt = 0;
    if (dt > 0.05) dt = 0.05;
    var time = now / 1000;
    if (!document.hidden) {
      if (state.screen === 'play') updatePlay(dt, time);
      else if (state.screen === 'animals' || state.screen === 'subjects') updateHand(time, dt);
      else hideHand();
      if (state.screen === 'animals' || state.screen === 'subjects') drawMenus(time);
      else if (state.screen === 'play') drawPlay(time);
      else if (state.screen === 'rest') drawSleep(time);
    }
    requestAnimationFrame(loop);
  }

  boot();
  requestAnimationFrame(loop);

  window.poppitoo = {
    getState: function () {
      return {
        screen: state.screen,
        kind: state.kind,
        subject: state.subject,
        goal: state.goal,
        pops: state.pops,
        dancing: state.dancing,
        bubbles: state.bubbles.map(function (b) {
          return { id: b.id, x: b.x, y: b.y, r: b.r, value: b.value };
        }),
        pet: { x: state.pet.x, y: state.pet.y, facing: state.pet.facing },
        collected: data.progress.collected.slice(),
        rounds: data.progress.rounds,
        seenTutorial: data.progress.seenTutorial,
        settings: JSON.parse(JSON.stringify(data.settings)),
        spoken: spokenLog.slice(),
        warned: !!data.play.warned,
        logicalW: logicalW,
        logicalH: logicalH,
        restSoon: state.restSoon,
        fresh: state.fresh.slice(),
        playMs: playedToday()
      };
    }
  };
})();
