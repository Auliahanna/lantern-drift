'use strict';
/* hud.js — screen-space interface: position/lap, live standings tower,
   minimap, item slot, banners, menu, countdown and podium results. */
window.LD = window.LD || {};

LD.HUD = (function () {
  var T = LD.Track;
  var buttons = {}; // filled each frame: {start:{x,y,w,h}, again:…, item:…}

  function rr(ctx, x, y, w, h, r) { LD.Render.roundRect(ctx, x, y, w, h, r); }
  function panel(ctx, x, y, w, h) {
    ctx.fillStyle = 'rgba(7,17,30,.78)'; rr(ctx, x, y, w, h, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(255,200,100,.45)'; ctx.lineWidth = 2; ctx.stroke();
  }
  function fmtTime(t) {
    var m = Math.floor(t / 60), s = t - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  }
  function ordinal(n) { return n + (['th', 'st', 'nd', 'rd'][((n % 100) > 10 && (n % 100) < 14) ? 0 : Math.min(n % 10, 4)] || 'th'); }

  function drawMinimap(ctx, G) {
    var w = 238, h = 164, x = 18, y = G.H - h - 18;
    panel(ctx, x, y, w, h);
    ctx.fillStyle = '#ffd98a'; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('NIGHT MARKET CIRCUIT', x + 12, y + 20);
    var sx = (w - 28) / T.WORLD_W, sy = (h - 40) / T.WORLD_H, sc = Math.min(sx, sy);
    var ox = x + (w - T.WORLD_W * sc) / 2, oy = y + 28 + (h - 40 - T.WORLD_H * sc) / 2;
    function mx(wx) { return ox + wx * sc; }
    function my(wy) { return oy + wy * sc; }
    ctx.beginPath();
    T.samples.forEach(function (s, i) { i ? ctx.lineTo(mx(s.x), my(s.y)) : ctx.moveTo(mx(s.x), my(s.y)); });
    ctx.closePath();
    ctx.strokeStyle = '#5b6f92'; ctx.lineWidth = 9; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.strokeStyle = '#dfe9ff'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.strokeStyle = '#6be3ff'; ctx.lineWidth = 3; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(mx(T.cut.ax), my(T.cut.ay)); ctx.lineTo(mx(T.cut.bx), my(T.cut.by)); ctx.stroke();
    ctx.setLineDash([]);
    var st = T.samples[T.startIdx];
    ctx.fillStyle = '#fff'; ctx.fillRect(mx(st.x) - 4, my(st.y) - 4, 8, 8);
    G.karts.forEach(function (k) {
      ctx.fillStyle = k.color;
      ctx.beginPath(); ctx.arc(mx(k.x), my(k.y), k.isPlayer ? 6 : 4.5, 0, 7); ctx.fill();
      if (k.isPlayer) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke(); }
    });
  }


  // Hand-drawn item icons (emoji glyphs render too small/inconsistent).
  function drawItemIcon(ctx, kind, x, y) {
    ctx.save(); ctx.translate(x, y);
    if (kind === 'chili') {
      ctx.fillStyle = '#e83a1e';
      ctx.beginPath();
      ctx.moveTo(-6, -20); ctx.quadraticCurveTo(26, -12, 20, 16);
      ctx.quadraticCurveTo(14, 34, -16, 30); ctx.quadraticCurveTo(6, 18, 2, -2);
      ctx.quadraticCurveTo(-2, -14, -6, -20); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#8f1d08'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#43c94e';
      ctx.beginPath(); ctx.ellipse(-8, -22, 12, 6, -0.5, 0, 7); ctx.fill();
      ctx.strokeStyle = '#26802f'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(-12, -24); ctx.quadraticCurveTo(-20, -34, -12, -38); ctx.stroke();
    } else if (kind === 'shield') {
      var lg = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
      lg.addColorStop(0, '#ffe9a3'); lg.addColorStop(1, '#ff9f1a');
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.ellipse(0, 0, 27, 31, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = '#c25e05'; ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = 'rgba(160,80,10,.65)'; ctx.lineWidth = 2;
      [-16, -8, 0, 8, 16].forEach(function (ox) {
        ctx.beginPath(); ctx.ellipse(0, 0, Math.abs(ox) + 3, 31, 0, 0, 7); ctx.stroke();
      });
      ctx.fillStyle = '#7a3c00'; ctx.fillRect(-11, -38, 22, 8); ctx.fillRect(-11, 30, 22, 8);
    } else { // oil barrel
      ctx.fillStyle = '#39445c'; rr(ctx, -22, -30, 44, 62, 8); ctx.fill();
      ctx.strokeStyle = '#141a28'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#232c40'; ctx.fillRect(-22, -14, 44, 8); ctx.fillRect(-22, 10, 44, 8);
      ctx.fillStyle = '#aebdd6';
      ctx.beginPath(); ctx.moveTo(0, -6); ctx.quadraticCurveTo(11, 8, 0, 14);
      ctx.quadraticCurveTo(-11, 8, 0, -6); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function drawRace(ctx, G) {
    var p = G.player;
    // position + lap, top-left, big enough to read at thumbnail size
    panel(ctx, 18, 16, 252, 104);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd21f'; ctx.font = '900 54px system-ui, sans-serif';
    var placeW = ctx.measureText(ordinal(p.place)).width;
    ctx.fillText(ordinal(p.place), 34, 74);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 21px system-ui, sans-serif';
    ctx.fillText('/ 8', 34 + placeW + 8, 74);
    ctx.fillStyle = '#9fd8e8'; ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('LAP ' + G.lapOf(p) + ' / 3', 34, 108);

    // timer + speed, top-right
    panel(ctx, G.W - 252, 16, 234, 76);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff'; ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(fmtTime(G.raceTime), G.W - 36, 52);
    ctx.fillStyle = '#9fd8e8'; ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText(Math.round(Math.abs(p.speed) * 0.32) + ' km/h', G.W - 36, 80);

    // live standings tower, right side
    var tx = G.W - 196, ty = 106;
    panel(ctx, tx, ty, 178, 8 * 31 + 14);
    G.standings.forEach(function (k, i) {
      var ry = ty + 12 + i * 31;
      if (k.isPlayer) { ctx.fillStyle = 'rgba(255,210,31,.22)'; rr(ctx, tx + 6, ry - 3, 166, 27, 8); ctx.fill(); }
      ctx.fillStyle = k.color; rr(ctx, tx + 12, ry + 2, 17, 17, 5); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 16px system-ui, sans-serif'; ctx.textAlign = 'left';
      ctx.fillText((i + 1) + '. ' + k.name, tx + 38, ry + 17);
      if (k.item) {
        ctx.fillStyle = LD.Items.KINDS[k.item].color;
        ctx.beginPath(); ctx.arc(tx + 152, ry + 10, 10, 0, 7); ctx.fill();
        ctx.fillStyle = '#14100a'; ctx.font = '900 12px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(LD.Items.KINDS[k.item].icon, tx + 152, ry + 14);
      }
    });

    drawMinimap(ctx, G);

    // item slot, bottom-right (clickable)
    var ix = G.W - 158, iy = G.H - 158;
    buttons.item = { x: ix, y: iy, w: 140, h: 140 };
    ctx.fillStyle = p.item ? 'rgba(60,32,4,.88)' : 'rgba(7,17,30,.78)';
    rr(ctx, ix, iy, 140, 140, 18); ctx.fill();
    ctx.strokeStyle = p.item ? LD.Items.KINDS[p.item].color : 'rgba(255,255,255,.35)';
    ctx.lineWidth = 4; ctx.stroke();
    ctx.textAlign = 'center';
    if (p.item) {
      drawItemIcon(ctx, p.item, ix + 70, iy + 46);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillText(LD.Items.KINDS[p.item].label, ix + 70, iy + 102);
      ctx.fillStyle = '#ffd21f'; ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillText('[ SPACE ]', ix + 70, iy + 126);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.font = 'bold 44px system-ui, sans-serif';
      ctx.fillText('?', ix + 70, iy + 72);
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillText('ITEM — hit a ? box', ix + 70, iy + 104);
    }

    // drift charge meter, bottom-centre, only while drifting
    if (p.drifting) {
      var mw = 330, mx0 = G.W / 2 - mw / 2, my0 = G.H - 74;
      panel(ctx, mx0 - 14, my0 - 34, mw + 28, 66);
      ctx.fillStyle = '#fff'; ctx.font = '900 19px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('DRIFTING… release SHIFT to BOOST!', G.W / 2, my0 - 8);
      ctx.fillStyle = 'rgba(255,255,255,.18)'; rr(ctx, mx0, my0 + 4, mw, 16, 8); ctx.fill();
      var tierCols = ['#ffe9a3', '#ffb84d', '#ff7a1e', '#6be3ff'];
      ctx.fillStyle = tierCols[p.driftTier];
      rr(ctx, mx0, my0 + 4, mw * Math.min(1, p.driftCharge / 1.3), 16, 8); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('WASD / arrows drive · SHIFT+steer drift = boost · SPACE item', G.W / 2, G.H - 20);
    }

    if (G.wrongWay) {
      ctx.fillStyle = '#ff5252'; ctx.font = '900 34px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('⚠ WRONG WAY!', G.W / 2, 150);
    }
    if (p.onCut) {
      ctx.fillStyle = '#6be3ff'; ctx.font = '900 24px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('SHORTCUT ALLEY!', G.W / 2, 118);
    }
    drawBanner(ctx, G);
  }

  function drawBanner(ctx, G) {
    if (!G.bannerText || G.time > G.bannerUntil) return;
    var remain = G.bannerUntil - G.time;
    var scale = remain > 1.55 ? 1 + (remain - 1.55) * 1.4 : 1;
    ctx.save(); ctx.translate(G.W / 2, 162); ctx.scale(scale, scale);
    ctx.font = '900 52px system-ui, sans-serif'; ctx.textAlign = 'center';
    var w = ctx.measureText(G.bannerText).width + 56;
    ctx.fillStyle = 'rgba(10,10,24,.72)'; rr(ctx, -w / 2, -46, w, 72, 18); ctx.fill();
    ctx.strokeStyle = G.bannerColor; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = G.bannerColor;
    ctx.fillText(G.bannerText, 0, 8);
    ctx.restore();
  }

  function bigButton(ctx, id, x, y, w, h, text, fill) {
    buttons[id] = { x: x, y: y, w: w, h: h };
    ctx.fillStyle = fill; rr(ctx, x, y, w, h, 16); ctx.fill();
    ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#231a00'; ctx.font = '900 30px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(text, x + w / 2, y + h / 2 + 11);
  }

  function drawMenu(ctx, G) {
    ctx.fillStyle = 'rgba(5,12,24,.72)'; ctx.fillRect(0, 0, G.W, G.H);
    ctx.fillStyle = 'rgba(9,20,36,.97)'; rr(ctx, G.W / 2 - 430, 92, 860, 560, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(255,200,100,.45)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd21f'; ctx.font = '900 76px system-ui, sans-serif';
    ctx.fillText('★ LANTERN DRIFT ★', G.W / 2, 196);
    ctx.fillStyle = '#ff8a5c'; ctx.font = '900 34px system-ui, sans-serif';
    ctx.fillText('NIGHT MARKET KART GP', G.W / 2, 244);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 23px system-ui, sans-serif';
    ctx.fillText('8 karts · 3 laps · drift corners to charge your boost!', G.W / 2, 298);
    ctx.fillStyle = '#cfe6f2'; ctx.font = '20px system-ui, sans-serif';
    [
      'Drive:  WASD or arrow keys',
      'Drift = Boost:  hold SHIFT + steer, release to fire the flames',
      'Items:  hit a ? box, press SPACE — chili boost · lantern shield · oil slick',
      'Find the lantern-lit SHORTCUT alley — faster, but narrow!'
    ].forEach(function (line, i) { ctx.fillText(line, G.W / 2, 352 + i * 38); });
    bigButton(ctx, 'start', G.W / 2 - 190, 524, 380, 78, '▶  START RACE', '#ffd21f');
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('or press ENTER', G.W / 2, 634);
  }

  function drawCountdown(ctx, G) {
    drawRace(ctx, G);
    var label = G.count > 0 ? String(Math.ceil(G.count)) : 'GO!';
    ctx.textAlign = 'center';
    ctx.font = '900 150px system-ui, sans-serif';
    ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(8,14,26,.85)';
    ctx.strokeText(label, G.W / 2, 230);
    ctx.fillStyle = label === 'GO!' ? '#5ee06a' : '#ffd21f';
    ctx.fillText(label, G.W / 2, 230);
  }

  function drawResults(ctx, G) {
    ctx.fillStyle = 'rgba(5,12,24,.78)'; ctx.fillRect(0, 0, G.W, G.H);
    ctx.fillStyle = 'rgba(9,20,36,.97)'; rr(ctx, G.W / 2 - 470, 48, 940, 704, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(255,200,100,.45)'; ctx.lineWidth = 2; ctx.stroke();
    var p = G.player, won = p.place === 1;
    ctx.textAlign = 'center';
    ctx.fillStyle = won ? '#ffd21f' : '#fff';
    ctx.font = '900 62px system-ui, sans-serif';
    ctx.fillText(won ? '🏆 YOU WIN!' : 'FINISH — ' + ordinal(p.place).toUpperCase(), G.W / 2, 128);
    ctx.fillStyle = '#9fd8e8'; ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('Night Market Kart GP · final standings', G.W / 2, 164);

    // podium: 2nd, 1st, 3rd blocks with the karts on top
    var top3 = G.standings.slice(0, 3);
    var slots = [
      { kart: top3[1], x: G.W / 2 - 265, h: 112, medal: '🥈' },
      { kart: top3[0], x: G.W / 2, h: 156, medal: '🥇' },
      { kart: top3[2], x: G.W / 2 + 265, h: 86, medal: '🥉' }
    ];
    var baseY = 468;
    slots.forEach(function (s) {
      if (!s.kart) return;
      ctx.fillStyle = s.kart.color; rr(ctx, s.x - 88, baseY - s.h, 176, s.h, 10); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.28)'; rr(ctx, s.x - 88, baseY - s.h, 176, 16, 8); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '900 30px system-ui, sans-serif';
      ctx.fillText(s.medal, s.x, baseY - 44);
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText(s.kart.name, s.x, baseY - 14);
      var ghost = Object.assign({}, s.kart, { x: s.x, y: baseY - s.h - 42, angle: -Math.PI / 2, boost: 0, shield: 0, spin: 0 });
      LD.Render.drawKart(ctx, ghost, G.time, 1.55);
    });

    // full standings with times
    G.standings.forEach(function (k, i) {
      var colX = i < 4 ? G.W / 2 - 400 : G.W / 2 + 40;
      var ry = 522 + (i % 4) * 40;
      if (k.isPlayer) { ctx.fillStyle = 'rgba(255,210,31,.25)'; rr(ctx, colX - 12, ry - 26, 380, 36, 9); ctx.fill(); }
      ctx.fillStyle = k.color; rr(ctx, colX, ry - 20, 20, 20, 6); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 21px system-ui, sans-serif'; ctx.textAlign = 'left';
      ctx.fillText((i + 1) + '. ' + k.name, colX + 32, ry);
      ctx.textAlign = 'right'; ctx.fillStyle = '#cfe6f2';
      ctx.fillText(fmtTime(k.finishTime || G.raceTime), colX + 356, ry);
    });

    bigButton(ctx, 'again', G.W / 2 - 190, 676, 380, 62, '↻  RACE AGAIN', '#5ee06a');
  }

  return {
    buttons: buttons, fmtTime: fmtTime, ordinal: ordinal,
    drawRace: drawRace, drawMenu: drawMenu,
    drawCountdown: drawCountdown, drawResults: drawResults
  };
})();
