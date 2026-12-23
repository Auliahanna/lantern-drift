'use strict';
/* render.js — follow camera and all world drawing: pre-rendered market
   track, item boxes, oil, karts (big and colour-coded), drift sparks,
   boost flames, lantern strings, shortcut sign and the start gantry. */
window.LD = window.LD || {};

LD.Render = (function () {
  var T = LD.Track;
  var scenery = null;

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawKart(ctx, k, time, scale) {
    scale = scale || 1;
    ctx.save(); ctx.translate(k.x, k.y); ctx.rotate(k.angle); ctx.scale(scale, scale);
    // boost flames first, behind everything
    if (k.boost > 0) {
      var flick = 36 + Math.sin(time * 42 + k.id * 3) * 11;
      [-9, 9].forEach(function (oy) {
        var fg = ctx.createLinearGradient(-20, oy, -20 - flick - 22, oy);
        fg.addColorStop(0, '#fff3b0'); fg.addColorStop(0.35, '#ffb84d');
        fg.addColorStop(0.75, '#ff5a1e'); fg.addColorStop(1, 'rgba(255,60,20,0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(-19, oy - 5.5); ctx.lineTo(-20 - flick - 30, oy); ctx.lineTo(-19, oy + 5.5);
        ctx.closePath(); ctx.fill();
      });
    }
    ctx.fillStyle = 'rgba(0,0,0,.38)';
    ctx.beginPath(); ctx.ellipse(3, 5, 27, 17, 0, 0, 7); ctx.fill();   // shadow
    // wheels
    ctx.fillStyle = '#15151d';
    [[14, -17], [14, 12], [-16, -18], [-16, 13]].forEach(function (w) {
      roundRect(ctx, w[0] - 7, w[1], 14, 7, 3); ctx.fill();
    });
    ctx.fillStyle = '#3a3a48';
    [[14, -17], [14, 12], [-16, -18], [-16, 13]].forEach(function (w) {
      ctx.beginPath(); ctx.arc(w[0], w[1] + 3.5, 2.6, 0, 7); ctx.fill();
    });
    // body: nose, hull, side pods, spoiler
    ctx.fillStyle = k.color;
    ctx.beginPath();
    ctx.moveTo(27, 0); ctx.quadraticCurveTo(24, -11, 10, -13);
    ctx.lineTo(-14, -14); ctx.quadraticCurveTo(-23, -13, -23, -6);
    ctx.lineTo(-23, 6); ctx.quadraticCurveTo(-23, 13, -14, 14);
    ctx.lineTo(10, 13); ctx.quadraticCurveTo(24, 11, 27, 0);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = k.dark;
    roundRect(ctx, -6, -16, 20, 6, 3); ctx.fill();                      // side pods
    roundRect(ctx, -6, 10, 20, 6, 3); ctx.fill();
    roundRect(ctx, -27, -16, 7, 32, 3); ctx.fill();                     // spoiler
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.beginPath(); ctx.ellipse(16, 0, 8, 5.5, 0, 0, 7); ctx.fill();   // nose stripe
    // cockpit + driver helmet
    ctx.fillStyle = '#1d2436';
    ctx.beginPath(); ctx.ellipse(-3, 0, 11, 8.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = k.color;
    ctx.beginPath(); ctx.arc(-4, 0, 6.4, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(-4, 0, 6.4, -0.7, 0.7); ctx.stroke();     // visor
    ctx.restore();

    // shield bubble + name label stay upright
    if (k.shield > 0) {
      var pulse = 40 + Math.sin(time * 5 + k.id) * 2.5;
      var sg = ctx.createRadialGradient(k.x, k.y, 8, k.x, k.y, pulse);
      sg.addColorStop(0, 'rgba(255,200,90,.10)');
      sg.addColorStop(0.8, 'rgba(255,170,60,.22)');
      sg.addColorStop(1, 'rgba(255,190,80,.75)');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.arc(k.x, k.y, pulse, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(255,210,110,.95)'; ctx.lineWidth = 2.5; ctx.stroke();
    }
    if (k.spin > 0) {                                                   // dizzy stars
      ctx.font = '15px sans-serif'; ctx.textAlign = 'center';
      for (var i = 0; i < 3; i++) {
        var a = time * 9 + i * 2.1;
        ctx.fillText('⭐', k.x + Math.cos(a) * 24, k.y - 26 + Math.sin(a) * 7);
      }
    }
    ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'center';
    var label = k.isPlayer ? '▼ YOU' : k.name;
    var w = ctx.measureText(label).width + 12;
    ctx.fillStyle = k.isPlayer ? 'rgba(255,210,31,.95)' : 'rgba(8,16,28,.72)';
    roundRect(ctx, k.x - w / 2, k.y - 47, w, 18, 9); ctx.fill();
    ctx.fillStyle = k.isPlayer ? '#231a00' : '#fff';
    ctx.fillText(label, k.x, k.y - 34);
  }

  function drawBox(ctx, b, time) {
    var bob = Math.sin(time * 3.2 + b.phase) * 4;
    var glow = ctx.createRadialGradient(b.x, b.y + bob, 2, b.x, b.y + bob, 42);
    glow.addColorStop(0, 'rgba(255,220,90,.85)'); glow.addColorStop(1, 'rgba(255,190,60,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(b.x, b.y + bob, 42, 0, 7); ctx.fill();
    ctx.save(); ctx.translate(b.x, b.y + bob); ctx.rotate(Math.sin(time * 2 + b.phase) * 0.22);
    var bg = ctx.createLinearGradient(-17, -17, 17, 17);
    bg.addColorStop(0, '#ffe066'); bg.addColorStop(1, '#ff9f1a');
    ctx.fillStyle = bg; roundRect(ctx, -17, -17, 34, 34, 8); ctx.fill();
    ctx.strokeStyle = '#fff7dd'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#7a3c00'; ctx.font = 'bold 25px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.fillText('?', 0, 9);
    ctx.restore();
  }

  function lanternString(ctx, ax, ay, bx, by, time) {
    var cols = ['#ffb84d', '#ff6b6b', '#ffd93d', '#6be3d8', '#ff8fd0'];
    ctx.strokeStyle = 'rgba(20,16,10,.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + 34, bx, by); ctx.stroke();
    for (var i = 1; i < 9; i++) {
      var t = i / 9, mt = 1 - t;
      var x = mt * mt * ax + 2 * mt * t * (ax + bx) / 2 + t * t * bx;
      var y = mt * mt * ay + 2 * mt * t * ((ay + by) / 2 + 34) + t * t * by;
      var col = cols[i % cols.length];
      var rg = ctx.createRadialGradient(x, y + 8, 1, x, y + 8, 20);
      rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(255,180,80,0)');
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(x, y + 8, 20, 0, 7); ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.ellipse(x, y + 8, 6, 8, 0, 0, 7); ctx.fill();
    }
  }

  function drawGantry(ctx, time) {
    var s = T.samples[T.startIdx];
    var ax = s.x + s.nx * (T.WIDTH / 2 + 26), ay = s.y + s.ny * (T.WIDTH / 2 + 26);
    var bx = s.x - s.nx * (T.WIDTH / 2 + 26), by = s.y - s.ny * (T.WIDTH / 2 + 26);
    ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 11; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    [[ax, ay], [bx, by]].forEach(function (p) {
      ctx.fillStyle = '#6a462a'; ctx.beginPath(); ctx.arc(p[0], p[1], 13, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffb84d'; ctx.beginPath(); ctx.ellipse(p[0], p[1], 8, 11, 0, 0, 7); ctx.fill();
    });
    // readable signboard beside the start straight (checker line stays clear)
    ctx.save(); ctx.translate(s.x, s.y + T.WIDTH / 2 + 66);
    ctx.fillStyle = '#4a3220'; ctx.fillRect(-150, 18, 10, 34); ctx.fillRect(140, 18, 10, 34);
    var bg = ctx.createLinearGradient(-175, 0, 175, 0);
    bg.addColorStop(0, '#c22f2f'); bg.addColorStop(0.5, '#e8452c'); bg.addColorStop(1, '#c22f2f');
    ctx.fillStyle = bg; roundRect(ctx, -178, -27, 356, 54, 12); ctx.fill();
    ctx.strokeStyle = '#ffd93d'; ctx.lineWidth = 3.5; ctx.stroke();
    ctx.fillStyle = '#fff8e6'; ctx.font = '900 29px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('★ LANTERN DRIFT GP ★', 0, 10);
    ctx.restore();
  }

  function drawShortcutSign(ctx, time) {
    var c = T.cut;
    // horizontal signboard north of the alley mouth, arrow pointing in
    var x = c.ax + c.tx * 74, y = c.ay - T.ALLEY_W / 2 - 42;
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = '#4a3220'; ctx.fillRect(-4, 14, 8, 26);
    var bg = ctx.createLinearGradient(-86, 0, 86, 0);
    bg.addColorStop(0, '#0f7ea6'); bg.addColorStop(1, '#22b8e6');
    ctx.fillStyle = bg; roundRect(ctx, -88, -23, 176, 44, 10); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = '900 23px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('◀ SHORTCUT', 0, 8);
    ctx.restore();
    // lantern strings over the alley mouth and exit
    lanternString(ctx,
      c.ax + c.nx * (T.ALLEY_W / 2 + 14), c.ay + c.ny * (T.ALLEY_W / 2 + 14),
      c.ax - c.nx * (T.ALLEY_W / 2 + 14), c.ay - c.ny * (T.ALLEY_W / 2 + 14), time);
    lanternString(ctx,
      c.bx + c.nx * (T.ALLEY_W / 2 + 14), c.by + c.ny * (T.ALLEY_W / 2 + 14),
      c.bx - c.nx * (T.ALLEY_W / 2 + 14), c.by - c.ny * (T.ALLEY_W / 2 + 14), time);
  }

  function draw(ctx, G) {
    if (!scenery) scenery = T.prerender();
    var cam = G.cam;
    ctx.fillStyle = '#0b2130'; ctx.fillRect(0, 0, G.W, G.H);
    ctx.save();
    ctx.translate(G.W / 2, G.H / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);
    ctx.drawImage(scenery, 0, 0);

    G.oils.forEach(function (oil) {
      var og = ctx.createRadialGradient(oil.x - 6, oil.y - 5, 2, oil.x, oil.y, 30);
      og.addColorStop(0, 'rgba(120,90,200,.85)');
      og.addColorStop(0.55, 'rgba(25,25,45,.92)');
      og.addColorStop(1, 'rgba(10,10,20,.75)');
      ctx.fillStyle = og;
      ctx.beginPath(); ctx.ellipse(oil.x, oil.y, 31, 24, 0.5, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(200,180,255,.6)'; ctx.lineWidth = 2; ctx.stroke();
    });

    G.boxes.forEach(function (b) { if (b.active) drawBox(ctx, b, G.time); });

    // rivals first, player last so the hero kart always reads on top
    G.karts.slice().sort(function (a, b) { return (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0); })
      .forEach(function (k) { drawKart(ctx, k, G.time, 1); });

    G.particles.forEach(function (p) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
    });
    ctx.globalAlpha = 1;

    // overhead dressing: strings across a few corners, sign, gantry
    [0.13, 0.36, 0.58, 0.82].forEach(function (f) {
      var s = T.samples[Math.floor(f * T.N)];
      lanternString(ctx,
        s.x + s.nx * (T.WIDTH / 2 + 24), s.y + s.ny * (T.WIDTH / 2 + 24),
        s.x - s.nx * (T.WIDTH / 2 + 24), s.y - s.ny * (T.WIDTH / 2 + 24), G.time);
    });
    drawShortcutSign(ctx, G.time);
    drawGantry(ctx, G.time);
    ctx.restore();

    // soft vignette for night-market mood
    var vg = ctx.createRadialGradient(G.W / 2, G.H / 2, G.H * 0.42, G.W / 2, G.H / 2, G.H * 0.95);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(4,10,20,.42)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, G.W, G.H);
  }

  return { draw: draw, drawKart: drawKart, roundRect: roundRect };
})();
