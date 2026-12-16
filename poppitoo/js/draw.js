/* Poppitoo drawing. Cute shapes only — no external images. */
(function () {
  'use strict';

  var COLORS = {
    red: '#e36b62',
    blue: '#6aa2e8',
    yellow: '#f2c14e',
    green: '#6cbf78',
    purple: '#b59cf0',
    orange: '#f4a15a'
  };

  var SHAPE_COLOR = {
    circle: '#6aa2e8',
    square: '#f4a15a',
    triangle: '#6cbf78',
    star: '#e3b341',
    heart: '#e989b0'
  };

  var LETTER_COLOR = {
    A: '#e36b62',
    B: '#6aa2e8',
    C: '#6cbf78',
    D: '#b59cf0',
    E: '#f4a15a'
  };

  function ell(ctx, x, y, rx, ry, rot) {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(0.2, Math.abs(rx)), Math.max(0.2, Math.abs(ry)), rot || 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function swatch(subject, value) {
    if (subject === 'colors') return COLORS[value] || '#f2c14e';
    if (subject === 'shapes') return SHAPE_COLOR[value] || '#6aa2e8';
    if (subject === 'letters') return LETTER_COLOR[value] || '#e36b62';
    return '#f7c1cf';
  }

  function traceStar(ctx, r) {
    var inner = r * 0.42;
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var rad = i % 2 === 0 ? r : inner;
      var a = -Math.PI / 2 + i * Math.PI / 5;
      var x = Math.cos(a) * rad;
      var y = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function traceHeart(ctx, r) {
    ctx.beginPath();
    ctx.moveTo(0, r * 0.35);
    ctx.bezierCurveTo(-r * 0.95, -r * 0.25, -r * 0.55, -r * 0.95, 0, -r * 0.35);
    ctx.bezierCurveTo(r * 0.55, -r * 0.95, r * 0.95, -r * 0.25, 0, r * 0.35);
    ctx.closePath();
  }

  function drawNumber(ctx, n, r) {
    ctx.fillStyle = '#3e4c55';
    ctx.font = '700 ' + Math.round(r * 0.62) + 'px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(n), 0, -r * 0.16);
    var spots = {
      1: [[0, 0]],
      2: [[-1, -1], [1, 1]],
      3: [[-1, -1], [0, 0], [1, 1]],
      4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
      5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]]
    };
    var dots = spots[n] || spots[1];
    var spread = r * 0.28;
    ctx.fillStyle = '#5b8fd6';
    for (var i = 0; i < dots.length; i++) {
      ctx.beginPath();
      ctx.arc(dots[i][0] * spread, r * 0.4 + dots[i][1] * spread * 0.62, Math.max(2.2, r * 0.075), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawShape(ctx, value, r) {
    ctx.fillStyle = SHAPE_COLOR[value] || '#6aa2e8';
    var s = r * 0.48;
    if (value === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 2, s, 0, Math.PI * 2);
      ctx.fill();
    } else if (value === 'square') {
      var w = s * 1.7;
      var x0 = -w / 2;
      var y0 = -w / 2 + 2;
      var rr = Math.min(6, w / 2);
      ctx.beginPath();
      ctx.moveTo(x0 + rr, y0);
      ctx.arcTo(x0 + w, y0, x0 + w, y0 + w, rr);
      ctx.arcTo(x0 + w, y0 + w, x0, y0 + w, rr);
      ctx.arcTo(x0, y0 + w, x0, y0, rr);
      ctx.arcTo(x0, y0, x0 + w, y0, rr);
      ctx.closePath();
      ctx.fill();
    } else if (value === 'triangle') {
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.lineTo(s, s * 0.85);
      ctx.lineTo(-s, s * 0.85);
      ctx.closePath();
      ctx.fill();
    } else if (value === 'star') {
      traceStar(ctx, s);
      ctx.fill();
    } else {
      traceHeart(ctx, s);
      ctx.fill();
    }
  }

  function content(ctx, subject, value, r) {
    if (subject === 'numbers') drawNumber(ctx, value, r);
    else if (subject === 'shapes') drawShape(ctx, value, r);
    else if (subject === 'letters') {
      ctx.fillStyle = LETTER_COLOR[value] || '#3e4c55';
      ctx.font = '800 ' + Math.round(r * 0.86) + 'px Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(value), 0, r * 0.06);
    }
  }

  function badge(ctx, subject, value, x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(80, 110, 130, 0.14)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.82, r * 0.62, r * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = subject === 'colors' ? (COLORS[value] || '#f2c14e') : 'rgba(255, 252, 248, 0.95)';
    ctx.fill();
    ctx.lineWidth = Math.max(2, r * 0.065);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.28, -r * 0.34, r * 0.24, r * 0.14, -0.7, 0, Math.PI * 2);
    ctx.fill();
    if (subject !== 'colors') content(ctx, subject, value, r);
    ctx.restore();
  }

  function bubble(ctx, subject, b, time) {
    ctx.save();
    ctx.translate(b.x, b.y);
    if (b.wobble) {
      var squash = 1 + Math.sin(time * 22) * b.wobble * 0.08;
      ctx.scale(squash, 1 / squash);
    }
    badge(ctx, subject, b.value, 0, 0, b.r);
    if (b.hint) {
      var extra = (Math.sin(time * 2.2) * 0.5 + 0.5) * 6;
      ctx.beginPath();
      ctx.arc(0, 0, b.r + 8 + extra, 0, Math.PI * 2);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.stroke();
    }
    ctx.restore();
  }

  function meadow(ctx, w, h, time) {
    var sky = ctx.createLinearGradient(0, 0, 0, h * 0.55);
    sky.addColorStop(0, '#c5e4f8');
    sky.addColorStop(1, '#f7fbff');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    var sunR = Math.min(w, h) * 0.075;
    ctx.fillStyle = 'rgba(255, 228, 170, 0.45)';
    ctx.beginPath();
    ctx.arc(w * 0.16, h * 0.16, sunR * 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe7a8';
    ctx.beginPath();
    ctx.arc(w * 0.16, h * 0.16, sunR, 0, Math.PI * 2);
    ctx.fill();

    for (var c = 0; c < 3; c++) {
      var cx = ((c * 220 + time * 10) % (w + 180)) - 90;
      var cy = h * (0.1 + c * 0.07);
      var cs = 0.8 + c * 0.15;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ell(ctx, cx, cy, 28 * cs, 16 * cs);
      ell(ctx, cx + 22 * cs, cy + 4 * cs, 20 * cs, 13 * cs);
      ell(ctx, cx - 20 * cs, cy + 5 * cs, 16 * cs, 11 * cs);
    }

    ctx.fillStyle = '#cfe8c4';
    ctx.beginPath();
    ctx.ellipse(w * 0.18, h * 0.46, w * 0.4, h * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#bddfb4';
    ctx.beginPath();
    ctx.ellipse(w * 0.82, h * 0.48, w * 0.38, h * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();

    var grass = ctx.createLinearGradient(0, h * 0.4, 0, h);
    grass.addColorStop(0, '#c6e4b4');
    grass.addColorStop(1, '#8fc48a');
    ctx.fillStyle = grass;
    ctx.fillRect(0, h * 0.4, w, h * 0.6);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.beginPath();
    ctx.ellipse(w * 0.4, h * 0.72, w * 0.28, h * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#b7d7ee';
    ctx.beginPath();
    ctx.ellipse(w * 0.78, h * 0.62, Math.min(90, w * 0.16), Math.min(32, h * 0.07), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(w * 0.74, h * 0.6, Math.min(40, w * 0.07), Math.min(10, h * 0.02), 0, 0, Math.PI * 2);
    ctx.stroke();

    var petal = ['#f2a0b8', '#f2c14e', '#fffaf3', '#d7c4f5', '#f4a15a', '#f7b7a3'];
    var flowerSpots = [[0.08, 0.7], [0.22, 0.86], [0.4, 0.74], [0.56, 0.9], [0.18, 0.58], [0.62, 0.66], [0.9, 0.78], [0.84, 0.9]];
    for (var i = 0; i < flowerSpots.length; i++) {
      var fx = flowerSpots[i][0] * w;
      var fy = flowerSpots[i][1] * h;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(Math.sin(time * 0.7 + i) * 0.08);
      ctx.strokeStyle = '#7eaa72';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 14);
      ctx.stroke();
      ctx.fillStyle = petal[i % petal.length];
      for (var p = 0; p < 5; p++) {
        var a = p / 5 * Math.PI * 2;
        ell(ctx, Math.cos(a) * 5, Math.sin(a) * 5 - 16, 3.2, 4.6);
      }
      ctx.fillStyle = '#ffe7a3';
      ell(ctx, 0, -16, 2.3, 2.3);
      ctx.restore();
    }
  }

  function face(ctx, x, y, s, sleep) {
    ctx.lineCap = 'round';
    if (sleep) {
      ctx.strokeStyle = '#5c6b74';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.arc(x - 6 * s, y, 3.2 * s, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x + 6 * s, y, 3.2 * s, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#4d5962';
      ell(ctx, x - 6.5 * s, y, 3.1 * s, 3.3 * s);
      ell(ctx, x + 6.5 * s, y, 3.1 * s, 3.3 * s);
      ctx.fillStyle = '#fff';
      ell(ctx, x - 7.6 * s, y - 1.1 * s, 1.1 * s, 1.1 * s);
      ell(ctx, x + 5.4 * s, y - 1.1 * s, 1.1 * s, 1.1 * s);
    }
    ctx.fillStyle = 'rgba(244, 170, 180, 0.7)';
    ell(ctx, x - 12 * s, y + 5 * s, 3.6 * s, 2.2 * s);
    ell(ctx, x + 12 * s, y + 5 * s, 3.6 * s, 2.2 * s);
    ctx.strokeStyle = '#6d7c86';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y + 4 * s, 5 * s, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }

  function drawProjectile(ctx, kind, x, y, spin, scale) {
    var sc = scale || 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(spin || 0);
    ctx.scale(sc, sc);
    if (kind === 'bunny') {
      ctx.fillStyle = '#f4a15a';
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(-8, -7);
      ctx.lineTo(-8, 7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#7dae6a';
      ctx.beginPath();
      ctx.moveTo(-8, -3);
      ctx.lineTo(-16, -10);
      ctx.lineTo(-6, 0);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-8, 2);
      ctx.lineTo(-15, 8);
      ctx.lineTo(-5, 3);
      ctx.fill();
    } else if (kind === 'elephant') {
      ctx.fillStyle = '#8ec8f3';
      ell(ctx, 0, 0, 6, 8);
      ell(ctx, -8, 3, 4, 5);
      ell(ctx, 7, 5, 3, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ell(ctx, -2, -3, 2, 1.6);
    } else if (kind === 'dragon') {
      ctx.fillStyle = 'rgba(255,255,255,0.62)';
      ctx.strokeStyle = 'rgba(150, 200, 220, 0.95)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ell(ctx, -2.5, -2.5, 2, 1.3);
    } else {
      ctx.fillStyle = '#ef6d62';
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff6e8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0.2, 1.15);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 8, Math.PI + 0.2, Math.PI + 1.05);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBunny(ctx, opt) {
    var step = Math.sin(opt.walk || 0);
    ctx.fillStyle = '#f0d2c4';
    ell(ctx, -12, -2, 9, 5);
    ell(ctx, 11, -2, 9, 5 + step * 0.4);
    ctx.fillStyle = '#fff';
    ell(ctx, -22, -20, 7, 6);
    ctx.fillStyle = '#f7f2eb';
    ell(ctx, 0, -26, 22, 16);
    ctx.fillStyle = '#fffdfb';
    ell(ctx, 4, -24, 12, 10);
    ctx.fillStyle = '#f7f2eb';
    ctx.save();
    ctx.translate(-4, -58);
    ctx.rotate(-0.35);
    ell(ctx, 0, 0, 6, 16);
    ctx.fillStyle = '#f4b7c8';
    ell(ctx, 1, 2, 3, 10);
    ctx.restore();
    ctx.fillStyle = '#f7f2eb';
    ctx.save();
    ctx.translate(12, -60);
    ctx.rotate(0.2);
    ell(ctx, 0, 0, 6, 16);
    ctx.fillStyle = '#f4b7c8';
    ell(ctx, 0, 2, 3, 10);
    ctx.restore();
    ctx.fillStyle = '#f7f2eb';
    ell(ctx, 10, -46, 16, 14);
    face(ctx, 12, -48, 0.95, opt.sleep);
    ctx.fillStyle = '#e9899a';
    ell(ctx, 24, -46, 2.2, 1.6);
    if (opt.hold) drawProjectile(ctx, 'bunny', 26 + (opt.wind || 0) * 12, -28, -0.5, 0.5);
  }

  function drawElephant(ctx, opt) {
    ctx.fillStyle = '#b7c4d1';
    ell(ctx, -14, -2, 8, 5);
    ell(ctx, 12, -2, 8, 5);
    ctx.fillStyle = '#d7e1ea';
    ell(ctx, -10, -46, 16, 18);
    ctx.fillStyle = '#f3c3d0';
    ell(ctx, -8, -46, 8, 10);
    ctx.fillStyle = '#c5d0dc';
    ell(ctx, 0, -28, 26, 18);
    ell(ctx, 12, -44, 18, 15);
    var reach = (opt.wind || 0) * 14;
    ctx.strokeStyle = '#b7c3d0';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(24, -38);
    ctx.quadraticCurveTo(40 + reach, -26, 32 + reach, -8);
    ctx.stroke();
    face(ctx, 14, -48, 0.8, opt.sleep);
    if (opt.hold) {
      ctx.fillStyle = '#8ec8f3';
      ell(ctx, 34 + reach, -8, 3.5, 4.5);
    }
  }

  function drawDragon(ctx, opt) {
    var flap = Math.sin((opt.time || 0) * 5) * 0.3;
    ctx.save();
    ctx.translate(-2, -40);
    ctx.rotate(-0.9 + flap);
    ctx.fillStyle = '#ddd4fb';
    ell(ctx, -14, 0, 16, 9);
    ctx.restore();
    ctx.strokeStyle = '#9fd4b4';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-16, -20);
    ctx.quadraticCurveTo(-30, -8, -24, 0);
    ctx.stroke();
    ctx.fillStyle = '#b7e2c6';
    ell(ctx, 0, -24, 20, 14);
    ctx.fillStyle = '#e9f8ee';
    ell(ctx, 4, -22, 11, 8);
    ctx.fillStyle = '#b7e2c6';
    ell(ctx, 16, -42, 15, 12);
    ell(ctx, 28, -38, 8, 6);
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath();
    ctx.moveTo(8, -50);
    ctx.lineTo(12, -64);
    ctx.lineTo(18, -48);
    ctx.closePath();
    ctx.fill();
    face(ctx, 16, -44, 0.75, opt.sleep);
    ctx.fillStyle = '#6d8f7a';
    ell(ctx, 34, -38, 1.3, 1.3);
    if (opt.hold) drawProjectile(ctx, 'dragon', 34 + (opt.wind || 0) * 8, -24, 0, 0.48);
  }

  function drawPuppy(ctx, opt) {
    var wag = Math.sin((opt.time || 0) * (opt.walk ? 10 : 6));
    ctx.save();
    ctx.translate(-20, -26);
    ctx.rotate(-0.5 + wag * 0.4);
    ctx.fillStyle = '#e0b15c';
    ell(ctx, -8, 0, 11, 5);
    ctx.restore();
    ctx.fillStyle = '#c4894a';
    ell(ctx, -12, -2, 8, 5);
    ell(ctx, 10, -2, 8, 5);
    ctx.fillStyle = '#e7b565';
    ell(ctx, 0, -24, 22, 15);
    ctx.fillStyle = '#f8e2bc';
    ell(ctx, 5, -22, 12, 9);
    ctx.fillStyle = '#c4894a';
    ell(ctx, 2, -40, 7, 12, 0.6);
    ctx.fillStyle = '#e7b565';
    ell(ctx, 14, -42, 16, 14);
    ctx.fillStyle = '#f3d7a8';
    ell(ctx, 26, -38, 8, 6);
    ctx.fillStyle = '#5c4a46';
    ell(ctx, 32, -38, 2.4, 2);
    face(ctx, 14, -46, 0.8, opt.sleep);
    if (opt.hold) drawProjectile(ctx, 'puppy', 28 + (opt.wind || 0) * 8, -20, (opt.time || 0) * 2, 0.48);
  }

  function animal(ctx, kind, x, y, opt) {
    var o = opt || {};
    var s = o.scale || 1;
    var facing = o.facing >= 0 ? 1 : -1;
    var bounce = o.bounce || 0;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(70, 110, 90, 0.16)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 20 * s * (1 - bounce * 0.2), 6.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(0, -bounce * 16 * s);
    if (o.sway) ctx.rotate(Math.sin((o.time || 0) * 6) * 0.12);
    ctx.scale(facing * s, s);
    if (kind === 'elephant') drawElephant(ctx, o);
    else if (kind === 'dragon') drawDragon(ctx, o);
    else if (kind === 'puppy') drawPuppy(ctx, o);
    else drawBunny(ctx, o);
    ctx.restore();
  }

  function ink(ghost, color) {
    return ghost ? '#c5ced6' : color;
  }

  function critter(ctx, id, x, y, opt) {
    var o = opt || {};
    var s = o.scale || 1;
    var ghost = !!o.ghost;
    ctx.save();
    ctx.translate(x, y);
    if (ghost) ctx.globalAlpha = 0.55;
    if (id === 'butterfly') {
      ctx.fillStyle = ink(ghost, '#f2a0c4');
      ell(ctx, -12 * s, -2 * s, 12 * s, 8 * s, -0.4);
      ell(ctx, -9 * s, 8 * s, 8 * s, 6 * s, 0.4);
      ctx.fillStyle = ink(ghost, '#d2c2f6');
      ell(ctx, 12 * s, -2 * s, 12 * s, 8 * s, 0.4);
      ell(ctx, 9 * s, 8 * s, 8 * s, 6 * s, -0.4);
      ctx.fillStyle = ink(ghost, '#6d5a4a');
      ell(ctx, 0, 2 * s, 2.4 * s, 12 * s);
    } else if (id === 'frog') {
      ctx.fillStyle = ink(ghost, '#7ec88a');
      ell(ctx, 0, 4 * s, 14 * s, 10 * s);
      ctx.fillStyle = ink(ghost, '#e9f8ee');
      ell(ctx, 0, 6 * s, 8 * s, 6 * s);
      ctx.fillStyle = ink(ghost, '#fff');
      ell(ctx, -7 * s, -8 * s, 5 * s, 5 * s);
      ell(ctx, 7 * s, -8 * s, 5 * s, 5 * s);
      ctx.fillStyle = ink(ghost, '#3e4c55');
      ell(ctx, -7 * s, -8 * s, 2 * s, 2 * s);
      ell(ctx, 7 * s, -8 * s, 2 * s, 2 * s);
    } else if (id === 'ladybug') {
      ctx.fillStyle = ink(ghost, '#3e4c55');
      ell(ctx, 0, -8 * s, 6 * s, 5 * s);
      ctx.fillStyle = ink(ghost, '#e36b62');
      ell(ctx, 0, 4 * s, 12 * s, 10 * s);
      ctx.fillStyle = ink(ghost, '#3e4c55');
      ell(ctx, -4 * s, 2 * s, 2.2 * s, 2.2 * s);
      ell(ctx, 5 * s, 0, 2 * s, 2 * s);
      ell(ctx, 1 * s, 8 * s, 2 * s, 2 * s);
    } else if (id === 'bird') {
      ctx.fillStyle = ink(ghost, '#7eb6e8');
      ell(ctx, 0, 2 * s, 12 * s, 9 * s);
      ell(ctx, 8 * s, -4 * s, 7 * s, 6 * s);
      ctx.fillStyle = ink(ghost, '#f4a15a');
      ctx.beginPath();
      ctx.moveTo(14 * s, -4 * s);
      ctx.lineTo(22 * s, -1 * s);
      ctx.lineTo(14 * s, 2 * s);
      ctx.fill();
      ctx.fillStyle = ink(ghost, '#d7ebfb');
      ell(ctx, -2 * s, 4 * s, 7 * s, 4 * s, -0.4);
    } else if (id === 'bee') {
      ctx.fillStyle = ink(ghost, 'rgba(255,255,255,0.9)');
      ell(ctx, -9 * s, -6 * s, 8 * s, 4.5 * s, -0.5);
      ell(ctx, 9 * s, -6 * s, 8 * s, 4.5 * s, 0.5);
      ctx.fillStyle = ink(ghost, '#f2c14e');
      ell(ctx, 0, 3 * s, 8 * s, 11 * s);
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, 3 * s, 8 * s, 11 * s, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = ink(ghost, '#5c4a32');
      ctx.fillRect(-12 * s, 1 * s, 24 * s, 2.3 * s);
      ctx.fillRect(-12 * s, 6 * s, 24 * s, 2.3 * s);
      ctx.restore();
      ctx.fillStyle = ink(ghost, '#5c4a32');
      ell(ctx, 0, -7 * s, 4.2 * s, 3.6 * s);
    } else if (id === 'snail') {
      ctx.fillStyle = ink(ghost, '#e7c48a');
      ctx.beginPath();
      ctx.arc(-2 * s, -2 * s, 10 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ghost ? '#c5ced6' : '#c4a36a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-2 * s, -2 * s, 5 * s, 0, Math.PI * 1.6);
      ctx.stroke();
      ctx.fillStyle = ink(ghost, '#b7d7a4');
      ell(ctx, 8 * s, 6 * s, 10 * s, 5 * s);
    } else if (id === 'duck') {
      ctx.fillStyle = ink(ghost, '#f6d56a');
      ell(ctx, 0, 4 * s, 12 * s, 8 * s);
      ell(ctx, 8 * s, -4 * s, 7 * s, 6 * s);
      ctx.fillStyle = ink(ghost, '#f4a15a');
      ell(ctx, 14 * s, -2 * s, 5 * s, 2.4 * s);
    } else {
      var glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 16 * s);
      glow.addColorStop(0, ghost ? 'rgba(200,210,216,0.4)' : 'rgba(255, 226, 140, 0.9)');
      glow.addColorStop(1, 'rgba(255, 226, 140, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 16 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ghost ? '#c5ced6' : 'rgba(255,255,255,0.85)';
      ell(ctx, -6 * s, -1 * s, 5 * s, 3 * s);
      ell(ctx, 6 * s, -1 * s, 5 * s, 3 * s);
      ctx.fillStyle = ink(ghost, '#6d7a48');
      ell(ctx, 0, 2 * s, 3 * s, 6 * s);
    }
    ctx.restore();
  }

  window.PopDraw = {
    meadow: meadow,
    animal: animal,
    bubble: bubble,
    badge: badge,
    projectile: drawProjectile,
    critter: critter,
    swatch: swatch
  };
})();
