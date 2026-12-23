'use strict';
/* items.js — glowing ? boxes, and the three items:
   Chili = instant boost flames, Lantern Shield = bubble that blocks one
   hit, Oil Slick = dropped trap that spins a kart exactly once.
   Odds are weighted toward the back of the field for comebacks. */
window.LD = window.LD || {};

LD.Items = (function () {
  var T = LD.Track;
  var KINDS = {
    chili:  { label: 'CHILI BOOST', icon: 'C', color: '#ff4b2e' },
    shield: { label: 'LANTERN SHIELD', icon: 'S', color: '#ffb84d' },
    oil:    { label: 'OIL SLICK', icon: 'O', color: '#8e9bb5' }
  };

  // Box rows spread around the lap, some centred, some on the racing line.
  function makeBoxes() {
    var spots = [0.06, 0.17, 0.29, 0.41, 0.52, 0.64, 0.76, 0.88];
    var boxes = [];
    spots.forEach(function (f, i) {
      [-52, 0, 52].forEach(function (lat, j) {
        if ((i + j) % 3 === 2) return; // staggered rows, not a wall
        var idx = Math.floor(f * T.N);
        var p = T.pointAt(idx, lat);
        boxes.push({ x: p.x, y: p.y, idx: idx, active: true, timer: 0, phase: i + j * 0.7 });
      });
    });
    return boxes;
  }

  function grant(k) {
    // Leaders defend (shield/oil), tail-enders get the chili comeback.
    var r = Math.random(), back = (k.place - 1) / 7; // 0 leader … 1 last
    if (r < 0.18 + back * 0.55) return 'chili';
    if (r < 0.62) return 'shield';
    return 'oil';
  }

  function use(k, G) {
    if (!k.item || k.spin > 0) return;
    var kind = k.item; k.item = null;
    if (kind === 'chili') {
      k.boost = Math.max(k.boost, 1.7);
      if (k.isPlayer) G.banner('CHILI BOOST!', '#ff7a4d');
      LD.Sound.boost();
    } else if (kind === 'shield') {
      k.shield = 14;
      if (k.isPlayer) G.banner('LANTERN SHIELD UP!', '#ffb84d');
      LD.Sound.shield();
    } else if (kind === 'oil') {
      G.oils.push({
        x: k.x - Math.cos(k.angle) * 34, y: k.y - Math.sin(k.angle) * 34,
        owner: k.id, age: 0, life: 26
      });
      if (k.isPlayer) G.banner('OIL DROPPED!', '#b9c6dd');
      LD.Sound.drop();
    }
  }

  function update(G, dt) {
    G.boxes.forEach(function (b) {
      if (!b.active) { b.timer -= dt; if (b.timer <= 0) b.active = true; return; }
      for (var i = 0; i < G.karts.length; i++) {
        var k = G.karts[i];
        if (k.item || k.spin > 0) continue;
        var dx = k.x - b.x, dy = k.y - b.y;
        if (dx * dx + dy * dy < 36 * 36) {
          k.item = grant(k); b.active = false; b.timer = 6;
          if (k.isPlayer) { G.banner('GOT: ' + KINDS[k.item].label + ' — SPACE!', KINDS[k.item].color); LD.Sound.pickup(); }
          break;
        }
      }
    });

    for (var oi = G.oils.length - 1; oi >= 0; oi--) {
      var oil = G.oils[oi];
      oil.age += dt;
      if (oil.age > oil.life) { G.oils.splice(oi, 1); continue; }
      if (oil.age < 0.8) continue; // grace for the kart that dropped it
      for (var i = 0; i < G.karts.length; i++) {
        var k = G.karts[i];
        if (k.spin > 0) continue;
        var dx = k.x - oil.x, dy = k.y - oil.y;
        if (dx * dx + dy * dy > 32 * 32) continue;
        G.oils.splice(oi, 1);
        if (k.shield > 0) {                       // shield eats the hit
          k.shield = 0;
          if (k.isPlayer) G.banner('SHIELD BLOCKED IT!', '#ffb84d');
          LD.Sound.shield();
        } else {                                  // one clean spin-out
          k.spin = 1.15; k.spinDir = Math.random() > 0.5 ? 1 : -1;
          k.boost = 0;
          if (k.isPlayer) { G.banner('SPUN OUT!', '#ff6b6b'); LD.Sound.spin(); }
          else if (oil.owner === 0) G.banner(k.name + ' HIT YOUR OIL!', '#ffd21f');
        }
        break;
      }
    }
  }

  return { KINDS: KINDS, makeBoxes: makeBoxes, grant: grant, use: use, update: update };
})();
