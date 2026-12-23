'use strict';
/* karts.js — kart state, arcade physics, drift/boost, rival AI.
   Drift model: holding SHIFT while steering drops tyre grip so velocity
   lags the nose, charge builds in tiers (sparks change colour), and
   releasing SHIFT fires a boost scaled by the tier reached. */
window.LD = window.LD || {};

LD.Karts = (function () {
  var T = LD.Track;
  var DEFS = [
    { name: 'YOU',  color: '#ffd21f', dark: '#c79a00', skill: 1.00 },
    { name: 'MEI',  color: '#e83a2e', dark: '#a51f16', skill: 0.940 },
    { name: 'KAI',  color: '#22b8e6', dark: '#0f7ea6', skill: 0.930 },
    { name: 'RINA', color: '#ff5fa2', dark: '#c22f72', skill: 0.920 },
    { name: 'BIMO', color: '#43c94e', dark: '#26802f', skill: 0.910 },
    { name: 'SARI', color: '#ff8a1e', dark: '#c25e05', skill: 0.900 },
    { name: 'DITO', color: '#9b5de5', dark: '#6a34b3', skill: 0.890 },
    { name: 'LALA', color: '#2e6be6', dark: '#1a439c', skill: 0.880 }
  ];
  var MAX_SPEED = 415;      // world units / second
  var BOOST_SPEED = 560;

  function makeKart(i) {
    var d = DEFS[i];
    return {
      id: i, name: d.name, color: d.color, dark: d.dark, skill: d.skill,
      isPlayer: i === 0,
      x: 0, y: 0, angle: 0, vx: 0, vy: 0,
      idx: T.startIdx, prog: 0, total: 0, place: i + 1,
      lane: (i % 2 ? 1 : -1) * (18 + (i * 13) % 34),
      item: null, shield: 0, boost: 0, spin: 0, spinDir: 1,
      drifting: false, driftDir: 0, driftCharge: 0, driftTier: 0,
      offTrack: false, finished: false, finishTime: 0,
      aiItemTimer: 2 + i, aiDrift: 0, wobble: i * 1.7, speed: 0
    };
  }

  /* Staggered 2-wide grid behind the finish line: front row first, each row
     stepped back and offset sideways so no two karts overlap. Player is
     P2 on the front row, pole-sitter MEI beside them. */
  function placeGrid(karts) {
    var order = [1, 0, 2, 3, 4, 5, 6, 7]; // grid slots, player second
    for (var slot = 0; slot < 8; slot++) {
      var k = karts[order[slot]];
      var row = Math.floor(slot / 2), col = slot % 2;
      var back = 9 + row * 14;                        // samples behind line (~6.6u each)
      var lateral = (col === 0 ? -46 : 46) + (row % 2 ? 9 : -9); // stagger
      var p = T.pointAt(T.startIdx - back, lateral);
      k.x = p.x; k.y = p.y; k.angle = p.angle; k.vx = 0; k.vy = 0;
      k.idx = T.wrapIdx(T.startIdx - back);
      k.total = -back + (col === 0 ? 2 : 0); k.prog = k.idx; // pole-sitter a nose ahead
      k.item = null; k.shield = 0; k.boost = 0; k.spin = 0;
      k.drifting = false; k.driftCharge = 0; k.driftTier = 0;
      k.finished = false; k.finishTime = 0; k.speed = 0;
    }
  }

  function angleDiff(a, b) {
    var d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  /* Rival AI: aim at a point up the racing line (own lane offset), lift off
     for sharp bends, drift the big ones, spend items, and rubber-band
     gently toward the player so comebacks stay possible both ways. */
  function aiInput(k, G, dt) {
    var look = (12 + k.speed * 0.024) * (k.offTrack ? 0.55 : 1);
    var lane = k.offTrack ? 0 : k.lane + Math.sin(G.time * 0.35 + k.wobble) * 14;
    var target = T.pointAt(k.idx + look, lane);
    var want = Math.atan2(target.y - k.y, target.x - k.x);
    var diff = angleDiff(want, k.angle);
    var steer = Math.max(-1, Math.min(1, diff * 2.4));
    var bend = 0;
    for (var bi = 8; bi <= 40; bi += 8)
      bend = Math.max(bend, Math.abs(T.samples[T.wrapIdx(k.idx + bi)].curv));
    var throttle = bend > 0.55 ? 0.32 : bend > 0.38 ? 0.55 : bend > 0.22 ? 0.76 : 1;
    if (Math.abs(diff) > 1.1) throttle = 0.25;
    var drift = false;
    if (bend > 0.5 && k.speed > 270 && Math.abs(steer) > 0.45) { drift = true; k.aiDrift = 0.55; }
    else if (k.aiDrift > 0) { k.aiDrift -= dt; drift = Math.abs(steer) > 0.3; }
    if (k.item) {
      k.aiItemTimer -= dt;
      if (k.aiItemTimer <= 0) { LD.Items.use(k, G); k.aiItemTimer = 2.5 + Math.random() * 4; }
    }
    return { steer: steer, throttle: throttle, brake: false, drift: drift };
  }

  function spawnSparks(G, k) {
    var tierCols = ['#ffe9a3', '#ffb84d', '#ff7a1e', '#6be3ff'];
    for (var i = 0; i < 3; i++) {
      var bx = k.x - Math.cos(k.angle) * 20, by = k.y - Math.sin(k.angle) * 20;
      G.particles.push({
        x: bx, y: by,
        vx: -k.vx * 0.25 + (Math.random() - 0.5) * 130,
        vy: -k.vy * 0.25 + (Math.random() - 0.5) * 130,
        life: 0.32 + Math.random() * 0.2, max: 0.5,
        r: 2.4 + k.driftTier * 0.9, color: tierCols[k.driftTier]
      });
    }
  }

  function updateKart(k, input, G, dt) {
    var fx = Math.cos(k.angle), fy = Math.sin(k.angle);
    var vf = k.vx * fx + k.vy * fy;               // forward speed
    var vr = -k.vx * fy + k.vy * fx;              // sideways slide
    k.speed = vf;

    if (k.spin > 0) {                              // spun out: exactly one spin
      k.spin -= dt;
      k.angle += k.spinDir * (Math.PI * 4 / 1.15) * dt;
      vf *= Math.pow(0.12, dt); vr *= Math.pow(0.12, dt);
      k.drifting = false; k.driftCharge = 0; k.driftTier = 0;
    } else {
      // steering, stronger at speed, stronger still while drifting
      var steerAuthority = 2.55 * Math.min(1, Math.abs(vf) / 190);
      var wantDrift = input.drift && Math.abs(input.steer) > 0.25 && vf > 235;
      if (wantDrift && !k.drifting) { k.drifting = true; k.driftDir = Math.sign(input.steer); k.driftCharge = 0; }
      if (k.drifting) {
        if (!input.drift || vf < 150) {            // release: fire the boost
          if (k.driftTier >= 1) {
            k.boost = Math.max(k.boost, 0.55 + k.driftTier * 0.5);
            if (k.isPlayer) G.banner('DRIFT BOOST!', '#ffd21f');
            LD.Sound.boost();
          }
          k.drifting = false; k.driftCharge = 0; k.driftTier = 0;
        } else {
          k.driftCharge += dt;
          k.driftTier = k.driftCharge > 1.15 ? 3 : k.driftCharge > 0.65 ? 2 : k.driftCharge > 0.3 ? 1 : 0;
          spawnSparks(G, k);
        }
      }
      var turn = input.steer * steerAuthority * (k.drifting ? 1.45 : 1);
      if (k.drifting) turn += k.driftDir * 0.55;
      k.angle += turn * dt * (vf < 0 ? -1 : 1);
      fx = Math.cos(k.angle); fy = Math.sin(k.angle);

      // engine / brake / boost / off-track drag
      var top = MAX_SPEED * k.skill;
      if (!k.isPlayer) {                           // mild rubber-banding
        var gap = G.player.total - k.total;        // >0 player ahead
        top *= 1 + Math.max(-0.045, Math.min(0.075, gap * 0.00016));
      }
      if (k.boost > 0) { k.boost -= dt; top = BOOST_SPEED; }
      if (k.offTrack && k.boost <= 0) top = Math.min(top, 155);
      if (input.throttle > 0 && vf < top) vf += (k.boost > 0 ? 520 : 320) * input.throttle * dt;
      if (input.brake) vf -= (vf > 12 ? 520 : 190) * dt;   // brake, then reverse
      vf -= vf * (k.offTrack ? 1.25 : 0.22) * dt;          // rolling drag
      if (vf > top) vf -= (vf - top) * 2.6 * dt;
      if (vf < -120) vf = -120;
      vr *= Math.pow(k.drifting ? 0.055 : 0.000001, dt);   // tyre grip
    }
    if (k.shield > 0) k.shield -= dt;

    k.vx = fx * vf - fy * vr;
    k.vy = fy * vf + fx * vr;
    k.x += k.vx * dt; k.y += k.vy * dt;
    k.x = Math.max(30, Math.min(T.WORLD_W - 30, k.x));
    k.y = Math.max(30, Math.min(T.WORLD_H - 30, k.y));

    // progress along the circuit (shortcut-aware), unwrapped across laps
    var loc = T.locate(k.x, k.y, k.idx);
    var delta = loc.prog - k.prog;
    if (delta > T.N / 2) delta -= T.N;
    if (delta < -T.N / 2) delta += T.N;
    // cap progress gain to distance actually travelled (no corner-cut farming)
    var maxDelta = Math.abs(vf) * dt / 6.53 * 1.18 + 1.2;
    if (Math.abs(delta) < 90) k.total += Math.max(-maxDelta, Math.min(maxDelta, delta));
    k.prog = loc.prog; k.idx = loc.idx;
    k.offTrack = loc.dist > loc.halfW + 4;
    k.onCut = loc.onCut;
  }

  function collide(karts) {
    for (var i = 0; i < karts.length; i++) for (var j = i + 1; j < karts.length; j++) {
      var a = karts[i], b = karts[j];
      var dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
      if (d2 > 42 * 42 || d2 === 0) continue;
      var d = Math.sqrt(d2), push = (42 - d) / 2, ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push;
      a.vx -= ux * 26; a.vy -= uy * 26; b.vx += ux * 26; b.vy += uy * 26;
    }
  }

  return {
    DEFS: DEFS, MAX_SPEED: MAX_SPEED,
    makeKart: makeKart, placeGrid: placeGrid,
    aiInput: aiInput, updateKart: updateKart, collide: collide,
    angleDiff: angleDiff
  };
})();
