'use strict';
/* track.js — circuit geometry: closed spline, shortcut alley, static scenery.
   The whole night-market ground/track is pre-rendered once to an offscreen
   canvas; render.js just blits it under the moving karts. */
window.LD = window.LD || {};

LD.Track = (function () {
  var WORLD_W = 2240, WORLD_H = 1520;
  var WIDTH = 196;                 // main track width (world units)
  var ALLEY_W = 116;               // shortcut alley width
  var N = 720;                     // spline samples

  // Control points, driven counter-clockwise-ish: start straight along the
  // bottom heading east, right sweep up, top straight, a dip inward (the
  // bend the shortcut cuts), then down the left side back to the start.
  var CTRL = [
    [450, 1200], [950, 1200], [1450, 1200],
    [1800, 1080], [1980, 820], [1880, 560],
    [1600, 400], [1220, 340],
    [920, 560],
    [620, 340], [380, 380],
    [240, 640], [260, 950], [340, 1120]
  ];

  function catmull(p0, p1, p2, p3, t) {
    var t2 = t * t, t3 = t2 * t;
    return [
      0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
      0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
    ];
  }

  var samples = [];
  (function build() {
    var m = CTRL.length, per = Math.floor(N / m), i, j;
    for (i = 0; i < m; i++) {
      var p0 = CTRL[(i - 1 + m) % m], p1 = CTRL[i], p2 = CTRL[(i + 1) % m], p3 = CTRL[(i + 2) % m];
      for (j = 0; j < per; j++) {
        var pt = catmull(p0, p1, p2, p3, j / per);
        samples.push({ x: pt[0], y: pt[1], tx: 1, ty: 0, nx: 0, ny: 1, curv: 0 });
      }
    }
    N = samples.length;
    for (i = 0; i < N; i++) {
      var a = samples[(i - 2 + N) % N], b = samples[(i + 2) % N], s = samples[i];
      var dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
      s.tx = dx / len; s.ty = dy / len; s.nx = -s.ty; s.ny = s.tx;
    }
    for (i = 0; i < N; i++) {
      var s1 = samples[i], s2 = samples[(i + 14) % N];
      var cross = s1.tx * s2.ty - s1.ty * s2.tx;
      var dot = s1.tx * s2.tx + s1.ty * s2.ty;
      s1.curv = Math.atan2(cross, dot); // signed bend ahead
    }
  })();

  function wrapIdx(i) { return ((Math.round(i) % N) + N) % N; }

  function nearestToPoint(x, y) {
    var best = 0, bd = 1e18;
    for (var i = 0; i < N; i++) {
      var dx = samples[i].x - x, dy = samples[i].y - y, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  var startIdx = nearestToPoint(950, 1200);
  // Shortcut: straight lantern alley from the top straight, cutting the dip.
  var cutA = nearestToPoint(1240, 338);
  var cutB = nearestToPoint(600, 338);
  var cut = {
    ax: samples[cutA].x, ay: samples[cutA].y,
    bx: samples[cutB].x, by: samples[cutB].y,
    aIdx: cutA, bIdx: cutB
  };
  cut.dx = cut.bx - cut.ax; cut.dy = cut.by - cut.ay;
  cut.len = Math.hypot(cut.dx, cut.dy);
  cut.tx = cut.dx / cut.len; cut.ty = cut.dy / cut.len;
  cut.nx = -cut.ty; cut.ny = cut.tx;

  function pointAt(idxFloat, lateral) {
    var i0 = Math.floor(idxFloat), f = idxFloat - i0;
    var a = samples[wrapIdx(i0)], b = samples[wrapIdx(i0 + 1)];
    var x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
    var tx = a.tx + (b.tx - a.tx) * f, ty = a.ty + (b.ty - a.ty) * f;
    var tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    return { x: x - ty * lateral, y: y + tx * lateral, tx: tx, ty: ty, angle: Math.atan2(ty, tx) };
  }

  /* Where is (x,y) relative to the circuit? Searches a window around the
     kart's last sample (hint) so progress never teleports across the map,
     and also tests the shortcut alley, mapping alley position back onto
     spline progress so cutting the bend genuinely gains ground. */
  function locate(x, y, hint) {
    var best = hint, bd = 1e18, i, idx;
    for (i = -46; i <= 72; i++) {
      idx = wrapIdx(hint + i);
      var dx = samples[idx].x - x, dy = samples[idx].y - y, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = idx; }
    }
    var mainDist = Math.sqrt(bd);
    // distance to shortcut segment
    var t = ((x - cut.ax) * cut.dx + (y - cut.ay) * cut.dy) / (cut.len * cut.len);
    var tc = Math.max(0, Math.min(1, t));
    var px = cut.ax + cut.dx * tc, py = cut.ay + cut.dy * tc;
    var cutDist = Math.hypot(x - px, y - py);
    var span = (cut.bIdx - cut.aIdx + N) % N;
    if (cutDist < mainDist - 6 && t > -0.04 && t < 1.04) {
      return { idx: wrapIdx(cut.aIdx + tc * span), prog: cut.aIdx + tc * span,
               dist: cutDist, onCut: true, halfW: ALLEY_W / 2 };
    }
    return { idx: best, prog: best, dist: mainDist, onCut: false, halfW: WIDTH / 2 };
  }

  function distToCentreline(x, y) { // coarse, for scenery placement
    var bd = 1e18;
    for (var i = 0; i < N; i += 5) {
      var dx = samples[i].x - x, dy = samples[i].y - y, d = dx * dx + dy * dy;
      if (d < bd) bd = d;
    }
    var t = Math.max(0, Math.min(1, ((x - cut.ax) * cut.dx + (y - cut.ay) * cut.dy) / (cut.len * cut.len)));
    var cd = Math.hypot(x - (cut.ax + cut.dx * t), y - (cut.ay + cut.dy * t));
    return Math.min(Math.sqrt(bd), cd);
  }

  // ---- static scenery -----------------------------------------------------
  function rng(seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

  function strokePath(ctx, width, style, dash) {
    ctx.beginPath();
    ctx.moveTo(samples[0].x, samples[0].y);
    for (var i = 1; i < N; i++) ctx.lineTo(samples[i].x, samples[i].y);
    ctx.closePath();
    ctx.lineWidth = width; ctx.strokeStyle = style;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.setLineDash(dash || []);
    ctx.stroke(); ctx.setLineDash([]);
  }

  function drawStall(ctx, x, y, angle, rand) {
    var awnings = ['#e8452c', '#f2a03d', '#1fa8a0', '#d94f8e', '#3d7bd9', '#7ac74f'];
    var c = awnings[Math.floor(rand() * awnings.length)];
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(-44, -26, 96, 66);
    ctx.fillStyle = '#5a3d28'; ctx.fillRect(-46, -30, 92, 62);          // counter hut
    ctx.fillStyle = '#7a5535'; ctx.fillRect(-46, 14, 92, 18);           // counter front
    for (var i = 0; i < 6; i++) {                                        // striped awning
      ctx.fillStyle = i % 2 ? '#f6ead2' : c;
      ctx.fillRect(-50 + i * 17, -44, 17, 30);
    }
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(-50, -18, 100, 5);
    for (var j = 0; j < 5; j++) {                                        // goods on counter
      ctx.fillStyle = ['#ffb84d', '#ff6b6b', '#8ee06a', '#ffd93d', '#6bcbef'][j];
      ctx.beginPath(); ctx.arc(-34 + j * 17, 22, 6.5, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#ffd93d';                                           // hanging lantern
    ctx.beginPath(); ctx.ellipse(40, -6, 6, 8, 0, 0, 7); ctx.fill();
    ctx.restore();
  }

  function prerender() {
    var cv = document.createElement('canvas');
    cv.width = WORLD_W; cv.height = WORLD_H;
    var ctx = cv.getContext('2d');
    var rand = rng(20261223);
    var g = ctx.createRadialGradient(1120, 760, 200, 1120, 760, 1500);
    g.addColorStop(0, '#173d4a'); g.addColorStop(0.6, '#12303f'); g.addColorStop(1, '#0b2130');
    ctx.fillStyle = g; ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    // plaza paving speckle
    for (var i = 0; i < 2600; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,.045)' : 'rgba(0,0,0,.13)';
      ctx.fillRect(rand() * WORLD_W, rand() * WORLD_H, 5, 5);
    }
    ctx.strokeStyle = 'rgba(120,200,210,.07)'; ctx.lineWidth = 2;
    for (var gx = 0; gx <= WORLD_W; gx += 112) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, WORLD_H); ctx.stroke(); }
    for (var gy = 0; gy <= WORLD_H; gy += 112) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(WORLD_W, gy); ctx.stroke(); }

    // shortcut alley (under main track so its mouths blend in)
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cut.ax, cut.ay); ctx.lineTo(cut.bx, cut.by);
    ctx.lineWidth = ALLEY_W + 18; ctx.strokeStyle = '#8a6a44'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cut.ax, cut.ay); ctx.lineTo(cut.bx, cut.by);
    ctx.lineWidth = ALLEY_W; ctx.strokeStyle = '#a3805a'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cut.ax, cut.ay); ctx.lineTo(cut.bx, cut.by);
    ctx.lineWidth = ALLEY_W - 26; ctx.strokeStyle = '#b08d5f'; ctx.stroke();
    // cobble dashes down the alley
    ctx.strokeStyle = 'rgba(70,45,20,.5)'; ctx.lineWidth = 4; ctx.setLineDash([16, 20]);
    ctx.beginPath(); ctx.moveTo(cut.ax, cut.ay); ctx.lineTo(cut.bx, cut.by); ctx.stroke(); ctx.setLineDash([]);

    // main track: red/white curbs, asphalt, dashed centre line
    strokePath(ctx, WIDTH + 22, '#f2ede2');
    strokePath(ctx, WIDTH + 22, '#d93a2b', [42, 42]);
    strokePath(ctx, WIDTH, '#2c3550');
    strokePath(ctx, WIDTH - 34, '#323c5c');
    strokePath(ctx, 7, 'rgba(255,217,61,.85)', [34, 30]);

    // start/finish checker band
    var s = samples[startIdx];
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.atan2(s.ty, s.tx));
    var cols = 8, rows = 3, cw = WIDTH / cols, ch = 15;
    for (var r = 0; r < rows; r++) for (var c2 = 0; c2 < cols; c2++) {
      ctx.fillStyle = (r + c2) % 2 ? '#14141c' : '#f8f8f8';
      ctx.fillRect(-rows * ch / 2 + r * ch, -WIDTH / 2 + c2 * cw, ch, cw);
    }
    ctx.restore();

    // market stalls ringing the circuit (kept clear of the tarmac)
    for (i = 0; i < N; i += 15) {
      var sm = samples[i];
      var side = rand() > 0.42 ? 1 : -1;
      var off = WIDTH / 2 + 78 + rand() * 90;
      var sx = sm.x + sm.nx * side * off, sy = sm.y + sm.ny * side * off;
      if (sx < 70 || sy < 70 || sx > WORLD_W - 70 || sy > WORLD_H - 70) continue;
      if (distToCentreline(sx, sy) < WIDTH / 2 + 58) continue;
      drawStall(ctx, sx, sy, Math.atan2(sm.ty, sm.tx) + (side > 0 ? 0 : Math.PI), rand);
    }
    // crates & barrels in the gaps
    for (i = 0; i < 130; i++) {
      var cx = 60 + rand() * (WORLD_W - 120), cy = 60 + rand() * (WORLD_H - 120);
      if (distToCentreline(cx, cy) < WIDTH / 2 + 26) continue;
      if (rand() > 0.5) {
        ctx.fillStyle = '#8a6238'; ctx.fillRect(cx - 13, cy - 13, 26, 26);
        ctx.strokeStyle = '#5f4122'; ctx.lineWidth = 3; ctx.strokeRect(cx - 13, cy - 13, 26, 26);
      } else {
        ctx.fillStyle = '#2e7d8c'; ctx.beginPath(); ctx.arc(cx, cy, 13, 0, 7); ctx.fill();
        ctx.strokeStyle = '#1c5560'; ctx.lineWidth = 3; ctx.stroke();
      }
    }
    // glowing lantern dots along both track edges
    var lanternCols = ['#ffb84d', '#ff6b6b', '#ffd93d', '#6be3d8', '#ff8fd0'];
    for (i = 0; i < N; i += 9) {
      var s2 = samples[i];
      for (var sd = -1; sd <= 1; sd += 2) {
        var lx = s2.x + s2.nx * sd * (WIDTH / 2 + 20), ly = s2.y + s2.ny * sd * (WIDTH / 2 + 20);
        var col = lanternCols[(i / 9 + (sd > 0 ? 2 : 0)) % lanternCols.length | 0];
        var rg = ctx.createRadialGradient(lx, ly, 1, lx, ly, 22);
        rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(255,180,80,0)');
        ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(lx, ly, 22, 0, 7); ctx.fill();
        ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(lx, ly, 5.5, 7.5, 0, 0, 7); ctx.fill();
      }
    }
    return cv;
  }

  return {
    WORLD_W: WORLD_W, WORLD_H: WORLD_H, WIDTH: WIDTH, ALLEY_W: ALLEY_W,
    samples: samples, N: N, startIdx: startIdx, cut: cut,
    wrapIdx: wrapIdx, pointAt: pointAt, locate: locate,
    nearestToPoint: nearestToPoint, prerender: prerender
  };
})();
