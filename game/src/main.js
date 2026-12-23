'use strict';
/* main.js — game state machine (menu → countdown → race → results),
   input, follow camera, standings/laps, tiny WebAudio bleeps, and the
   deterministic demo states used for screenshots (window.__kart). */
window.LD = window.LD || {};

LD.Sound = (function () {
  var ctx = null;
  function beep(freq, dur, type, gain) {
    try {
      if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'square'; o.frequency.value = freq;
      g.gain.setValueAtTime(gain || 0.05, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + dur);
    } catch (e) { /* sound is optional */ }
  }
  return {
    count: function () { beep(440, 0.14); },
    go: function () { beep(880, 0.34, 'square', 0.07); },
    pickup: function () { beep(990, 0.1, 'sine', 0.06); },
    boost: function () { beep(220, 0.3, 'sawtooth', 0.045); },
    shield: function () { beep(660, 0.18, 'sine', 0.06); },
    drop: function () { beep(300, 0.12, 'sine', 0.05); },
    spin: function () { beep(160, 0.4, 'sawtooth', 0.06); },
    win: function () { beep(784, 0.4, 'triangle', 0.07); }
  };
})();

(function () {
  var T = LD.Track;
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');

  var G = {
    W: 1280, H: 800, time: 0, raceTime: 0,
    state: 'menu', count: 3, frozen: false, autopilot: false,
    karts: [], player: null, boxes: [], oils: [], particles: [],
    standings: [], cam: { x: 800, y: 1150, zoom: 1.3 },
    bannerText: '', bannerColor: '#ffd21f', bannerUntil: 0,
    wrongWay: false, lastLap: 1, lastCountShown: 4
  };
  LD.G = G;
  G.banner = function (text, color) {
    G.bannerText = text; G.bannerColor = color || '#ffd21f';
    G.bannerUntil = G.time + 1.8;
  };
  G.lapOf = function (k) {
    return Math.max(1, Math.min(3, Math.floor(k.total / T.N) + 1));
  };

  for (var i = 0; i < 8; i++) G.karts.push(LD.Karts.makeKart(i));
  G.player = G.karts[0];

  function resetRace() {
    LD.Karts.placeGrid(G.karts);
    G.boxes = LD.Items.makeBoxes();
    G.oils = []; G.particles = [];
    G.raceTime = 0; G.lastLap = 1; G.wrongWay = false;
    G.bannerText = ''; G.frozen = false;
    updateStandings();
    var p = T.pointAt(T.startIdx - 24, 0);
    G.cam = { x: p.x, y: p.y, zoom: 1.32 };
  }

  function updateStandings() {
    G.standings = G.karts.slice().sort(function (a, b) {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.total - a.total;
    });
    G.standings.forEach(function (k, i) { k.place = i + 1; });
  }

  function startRace() {
    resetRace();
    G.state = 'countdown'; G.count = 3.0; G.lastCountShown = 4;
  }

  function finishRace() {
    G.state = 'results';
    G.karts.forEach(function (k) {
      if (!k.finished) { // projected time for karts still out on track
        var remain = Math.max(0, 3 * T.N - k.total) * 6.6;
        k.finishTime = G.raceTime + remain / Math.max(190, Math.abs(k.speed));
      }
    });
    updateStandings();
    var prev = 0; // keep projected times in standings order
    G.standings.forEach(function (k) {
      if (!k.finished && k.finishTime <= prev) k.finishTime = prev + 0.3;
      prev = k.finishTime;
    });
    if (G.player.place === 1) LD.Sound.win();
  }

  // ---- input --------------------------------------------------------------
  var keys = {};
  window.addEventListener('keydown', function (e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].indexOf(e.key) >= 0) e.preventDefault();
    keys[e.key.toLowerCase()] = true;
    if (e.repeat) return;
    if (e.key === 'Enter' && (G.state === 'menu' || G.state === 'results')) startRace();
    if (e.key === ' ' && G.state === 'race') LD.Items.use(G.player, G);
  });
  window.addEventListener('keyup', function (e) { keys[e.key.toLowerCase()] = false; });

  canvas.addEventListener('click', function (e) {
    var r = canvas.getBoundingClientRect();
    var mx = (e.clientX - r.left) * G.W / r.width;
    var my = (e.clientY - r.top) * G.H / r.height;
    function hit(b) { return b && mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h; }
    if (G.state === 'menu' && hit(LD.HUD.buttons.start)) startRace();
    else if (G.state === 'results' && hit(LD.HUD.buttons.again)) startRace();
    else if (G.state === 'race' && hit(LD.HUD.buttons.item)) LD.Items.use(G.player, G);
  });

  function playerInput() {
    var steer = 0;
    if (keys['a'] || keys['arrowleft']) steer -= 1;
    if (keys['d'] || keys['arrowright']) steer += 1;
    return {
      steer: steer,
      throttle: (keys['w'] || keys['arrowup']) ? 1 : 0,
      brake: !!(keys['s'] || keys['arrowdown']),
      drift: !!keys['shift']
    };
  }

  // ---- simulation ---------------------------------------------------------
  function step(dt) {
    G.time += dt;
    if (G.frozen) { G.bannerUntil += dt; return; }

    if (G.state === 'countdown') {
      G.count -= dt;
      var shown = Math.ceil(G.count);
      if (shown !== G.lastCountShown && shown > 0) { G.lastCountShown = shown; LD.Sound.count(); }
      if (G.count <= -0.65) { G.state = 'race'; }
      else if (G.count <= 0 && G.bannerText !== 'GO!') { G.banner('GO!', '#5ee06a'); LD.Sound.go(); }
      updateCamera(dt);
      return;
    }
    if (G.state !== 'race') return;

    G.raceTime += dt;
    G.karts.forEach(function (k) {
      var input = (k.isPlayer && !G.autopilot)
        ? playerInput()
        : LD.Karts.aiInput(k, G, dt);
      LD.Karts.updateKart(k, input, G, dt);
      if (!k.finished && k.total >= 3 * T.N) {
        k.finished = true; k.finishTime = G.raceTime;
        if (k.isPlayer) finishRace();
      }
    });
    LD.Karts.collide(G.karts);
    LD.Items.update(G, dt);
    updateStandings();

    var lap = G.lapOf(G.player);
    if (lap > G.lastLap && G.state === 'race') {
      G.lastLap = lap;
      G.banner(lap === 3 ? 'FINAL LAP!' : 'LAP ' + lap + ' / 3', '#9fd8e8');
    }
    var s = T.samples[G.player.idx];
    G.wrongWay = (G.player.vx * s.tx + G.player.vy * s.ty) < -70;

    for (var i = G.particles.length - 1; i >= 0; i--) {
      var p = G.particles[i];
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.life <= 0) G.particles.splice(i, 1);
    }
    updateCamera(dt);
  }

  function updateCamera(dt) {
    var p = G.player;
    var tx = p.x + p.vx * 0.30, ty = p.y + p.vy * 0.30;
    var tz = p.boost > 0 ? 1.64 : 1.86;
    if (G.state === 'countdown' || G.state === 'menu') {
      var gp = T.pointAt(T.startIdx - 22, 0);
      tx = gp.x; ty = gp.y; tz = 1.32;
    }
    var a = 1 - Math.exp(-dt * 4.2);
    G.cam.x += (tx - G.cam.x) * a;
    G.cam.y += (ty - G.cam.y) * a;
    G.cam.zoom += (tz - G.cam.zoom) * (1 - Math.exp(-dt * 2.4));
  }

  function draw() {
    LD.Render.draw(ctx, G);
    if (G.state === 'menu') LD.HUD.drawMenu(ctx, G);
    else if (G.state === 'countdown') LD.HUD.drawCountdown(ctx, G);
    else if (G.state === 'results') LD.HUD.drawResults(ctx, G);
    else LD.HUD.drawRace(ctx, G);
  }

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    step(dt);
    draw();
    requestAnimationFrame(frame);
  }

  // ---- deterministic demo states for screenshots --------------------------
  function totalFor(idx, lap) {
    return (lap - 1) * T.N + ((idx - T.startIdx) % T.N + T.N) % T.N;
  }
  function put(k, idx, lateral, lap, angleOffset) {
    var p = T.pointAt(idx, lateral);
    k.x = p.x; k.y = p.y; k.angle = p.angle + (angleOffset || 0);
    k.vx = Math.cos(p.angle) * 380; k.vy = Math.sin(p.angle) * 380;
    k.idx = T.wrapIdx(idx); k.prog = k.idx;
    k.total = totalFor(k.idx, lap); k.speed = 380;
    k.spin = 0; k.shield = 0; k.boost = 0; k.drifting = false;
    k.driftCharge = 0; k.driftTier = 0; k.finished = false;
    return p;
  }
  function seedSparks(k, n) {
    var cols = ['#ffb84d', '#ff7a1e', '#ffe9a3'];
    for (var i = 0; i < n; i++) {
      G.particles.push({
        x: k.x - Math.cos(k.angle) * (18 + Math.random() * 46) + (Math.random() - 0.5) * 30,
        y: k.y - Math.sin(k.angle) * (18 + Math.random() * 46) + (Math.random() - 0.5) * 30,
        vx: 0, vy: 0, life: 0.5, max: 0.5,
        r: 2.6 + Math.random() * 3, color: cols[i % 3]
      });
    }
  }
  function demoBase(state) {
    resetRace();
    G.state = state; G.frozen = true;
    G.raceTime = 22.8;
  }

  function setDemo() { // cover: player mid drift-boost through the right sweep
    demoBase('race');
    var idx = T.nearestToPoint(1925, 700);
    put(G.player, idx, -18, 2, -0.42);
    G.player.boost = 1.2; G.player.drifting = true;
    G.player.driftCharge = 0.95; G.player.driftTier = 2;
    G.player.item = 'chili'; G.player.speed = 520;
    put(G.karts[1], idx - 14, 52, 2, -0.2);  G.karts[1].item = 'shield';
    put(G.karts[2], idx - 25, -50, 2, -0.1);
    put(G.karts[3], idx + 4, 58, 2, -0.3);   // rival just ahead-right, being caught
    G.karts[3].total = G.player.total - 6;   // …but player already leads on progress
    put(G.karts[4], idx - 60, 10, 2, 0);
    put(G.karts[5], idx - 74, -30, 2, 0);
    put(G.karts[6], idx - 88, 34, 2, 0);
    put(G.karts[7], idx - 102, -8, 2, 0);
    seedSparks(G.player, 26);
    G.banner('DRIFT BOOST!', '#ffd21f');
    updateStandings();
    G.cam = { x: G.player.x + 40, y: G.player.y - 6, zoom: 1.74 };
    draw();
  }

  function setGrid() { // staggered grid under the gantry, countdown running
    demoBase('countdown');
    G.count = 2.4; G.raceTime = 0;
    G.player.item = null;
    updateStandings();
    var p = T.pointAt(T.startIdx - 20, 0);
    G.cam = { x: p.x + 30, y: p.y, zoom: 1.34 };
    draw();
  }

  function setItems() { // shield up, rival spinning on oil, shortcut alley
    demoBase('race');
    var c = T.cut;
    function onAlley(t, lateral) {
      return { x: c.ax + c.dx * t + c.nx * lateral, y: c.ay + c.dy * t + c.ny * lateral };
    }
    var pp = onAlley(0.30, 6);
    G.player.x = pp.x; G.player.y = pp.y;
    G.player.angle = Math.atan2(c.ty, c.tx) + 0.06;
    G.player.vx = c.tx * 360; G.player.vy = c.ty * 360; G.player.speed = 360;
    G.player.shield = 10; G.player.item = 'chili';
    G.player.idx = T.wrapIdx(c.aIdx + 0.30 * ((c.bIdx - c.aIdx + T.N) % T.N));
    G.player.prog = G.player.idx; G.player.total = totalFor(G.player.idx, 2);

    var mei = G.karts[1], mp = onAlley(0.55, 26);
    mei.x = mp.x; mei.y = mp.y; mei.angle = Math.atan2(c.ty, c.tx) + 2.3;
    mei.spin = 0.85; mei.speed = 40; mei.vx = 0; mei.vy = 0;
    mei.idx = T.wrapIdx(c.aIdx + 0.55 * ((c.bIdx - c.aIdx + T.N) % T.N));
    mei.prog = mei.idx; mei.total = G.player.total + 26; // still ahead, spinning
    G.oils.push({ x: mp.x + 8, y: mp.y + 16, owner: 0, age: 2, life: 26 });

    var kai = G.karts[2], kp = onAlley(0.13, -26); // chasing into the alley, boosting
    kai.x = kp.x; kai.y = kp.y; kai.angle = Math.atan2(c.ty, c.tx);
    kai.boost = 1; kai.speed = 520; kai.vx = c.tx * 520; kai.vy = c.ty * 520;
    kai.idx = T.wrapIdx(c.aIdx + 0.13 * ((c.bIdx - c.aIdx + T.N) % T.N));
    kai.prog = kai.idx; kai.total = G.player.total - 30;
    put(G.karts[3], c.aIdx - 30, 40, 2, 0); G.karts[3].total = G.player.total - 52;
    put(G.karts[4], c.bIdx + 26, -20, 2, 0); G.karts[4].total = G.player.total - 90;
    put(G.karts[5], c.aIdx - 52, -10, 2, 0); G.karts[5].total = G.player.total - 120;
    put(G.karts[6], c.aIdx - 70, 26, 2, 0); G.karts[6].total = G.player.total - 150;
    put(G.karts[7], c.aIdx - 88, -36, 2, 0); G.karts[7].total = G.player.total - 182;

    // bring three item boxes into frame, hide the rest for a clean shot
    G.boxes.forEach(function (b) { b.active = false; });
    [[0.10, -32], [0.44, -34], [0.72, 30]].forEach(function (spec, i) {
      var bp = onAlley(spec[0], spec[1]);
      G.boxes[i].x = bp.x; G.boxes[i].y = bp.y; G.boxes[i].active = true;
    });
    G.banner('SHIELD UP!', '#ffb84d');
    updateStandings();
    var camP = onAlley(0.34, 0);
    G.cam = { x: camP.x, y: camP.y + 2, zoom: 1.5 };
    draw();
  }

  function setFinish() { // podium results, player wins
    demoBase('results');
    G.raceTime = 42.6;
    var times = [42.6, 43.4, 44.3, 45.5, 46.8, 48.1, 49.8, 52.2];
    var order = [0, 1, 2, 3, 4, 5, 6, 7];
    order.forEach(function (id, i) {
      var k = G.karts[id];
      k.finished = true; k.finishTime = times[i];
      k.total = 3 * T.N - i * 14; k.item = null;
    });
    put(G.player, T.startIdx + 6, 0, 3, 0);
    G.player.finished = true; G.player.finishTime = times[0];
    updateStandings();
    var p = T.pointAt(T.startIdx, 0);
    G.cam = { x: p.x, y: p.y, zoom: 1.3 };
    draw();
  }

  resetRace();
  G.state = 'menu';
  draw();
  requestAnimationFrame(frame);

  window.__kart = {
    G: G, start: startRace, step: step, draw: draw,
    setDemo: setDemo, setGrid: setGrid, setItems: setItems, setFinish: setFinish,
    setMenu: function () { resetRace(); G.state = 'menu'; draw(); }
  };
})();
