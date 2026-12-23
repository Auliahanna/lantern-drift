'use strict';
/* Lantern Drift — Night Market Kart GP
   Original top-down kart racer. Hook: hold SHIFT while steering to DRIFT;
   drifting fills the flame meter, releasing SHIFT fires a boost.
   Items: chili = instant boost, lantern = shield, oil puddle = trap.
   Race 8 karts over 3 laps of a lantern-lit night-market circuit. */
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const W = 1280, H = 800;

/* ---------- track spline ---------- */
const CTRL = [
  [240,620],[240,300],[420,170],[700,150],[980,190],[1080,360],
  [950,500],[1040,640],[760,700],[520,610],[360,690]
];
function catmull(p0,p1,p2,p3,t){
  const t2=t*t,t3=t2*t;
  return [
    0.5*((2*p1[0])+(-p0[0]+p2[0])*t+(2*p0[0]-5*p1[0]+4*p2[0]-p3[0])*t2+(-p0[0]+3*p1[0]-3*p2[0]+p3[0])*t3),
    0.5*((2*p1[1])+(-p0[1]+p2[1])*t+(2*p0[1]-5*p1[1]+4*p2[1]-p3[1])*t2+(-p0[1]+3*p1[1]-3*p2[1]+p3[1])*t3)
  ];
}
const SAMPLES = [];
for (let i=0;i<CTRL.length;i++){
  const p0=CTRL[(i-1+CTRL.length)%CTRL.length],p1=CTRL[i],
        p2=CTRL[(i+1)%CTRL.length],p3=CTRL[(i+2)%CTRL.length];
  for (let j=0;j<40;j++) SAMPLES.push(catmull(p0,p1,p2,p3,j/40));
}
const NS = SAMPLES.length;
const ROAD_HALF = 62;
function sampleAt(i){ return SAMPLES[((i%NS)+NS)%NS]; }
function tangentAt(i){
  const a=sampleAt(i-2), b=sampleAt(i+2);
  const dx=b[0]-a[0], dy=b[1]-a[1], m=Math.hypot(dx,dy)||1;
  return [dx/m,dy/m];
}
function nearestSample(x,y,hint){
  let best=hint,bd=1e18;
  for (let k=-60;k<=60;k++){
    const i=((hint+k)%NS+NS)%NS, s=SAMPLES[i];
    const d=(s[0]-x)*(s[0]-x)+(s[1]-y)*(s[1]-y);
    if (d<bd){bd=d;best=i;}
  }
  return {i:best,dist:Math.sqrt(bd)};
}

/* ---------- racers ---------- */
const NAMES=['YOU','Sari','Bimo','Rani','Dimas','Putri','Agus','Laras'];
const COLORS=['#ffcf3f','#ff5d5d','#4fc3ff','#7dff6a','#ff8ae2','#ffa53f','#b18cff','#4ff2d0'];
const LAPS=3;
let karts=[], boxes=[], oils=[], sparks=[], state='menu', countT=0, raceT=0, msg='', msgT=0, finishOrder=[], frozen=false;
const keys={};
addEventListener('keydown',e=>{ keys[e.key.toLowerCase()]=true;
  if (['arrowup','arrowdown','arrowleft','arrowright',' '].includes(e.key.toLowerCase())) e.preventDefault();
  if (e.key===' '&&state==='race') useItem(karts[0]);
  if (e.key==='Enter'&&(state==='menu'||state==='done')) startRace();
});
addEventListener('keyup',e=>{ keys[e.key.toLowerCase()]=false; });
cv.addEventListener('click',e=>{
  const r=cv.getBoundingClientRect();
  const x=(e.clientX-r.left)*W/r.width, y=(e.clientY-r.top)*H/r.height;
  if (state==='menu'||state==='done'){ if (x>490&&x<790&&y>560&&y<640) startRace(); }
  else if (state==='race'&&x>1080&&y>690) useItem(karts[0]);
});

function makeKart(i){
  const row=Math.floor(i/2), col=i%2;
  const si=NS-18-row*11, s=sampleAt(si), t=tangentAt(si);
  const nx=-t[1], ny=t[0], off=(col===0?-26:26);
  return {i,name:NAMES[i],color:COLORS[i],x:s[0]+nx*off,y:s[1]+ny*off,
    ang:Math.atan2(t[1],t[0]),vx:0,vy:0,speed:0,si,prog:si-NS,lap:1,
    drift:0,drifting:false,boost:0,shield:0,spin:0,item:null,finished:false,
    aiOff:(i%3-1)*30,aiSkill:0.86+((i*37)%10)*0.016,wob:Math.random()*6.28};
}
function resetBoxes(){
  boxes=[];
  for (let k=0;k<10;k++){
    const si=Math.floor(NS*(k+0.5)/10), s=sampleAt(si), t=tangentAt(si);
    const off=(k%2? -30:30);
    boxes.push({x:s[0]-t[1]*off,y:s[1]+t[0]*off,si,taken:0,bob:k});
  }
}
function startRace(){
  karts=[]; for (let i=0;i<8;i++) karts.push(makeKart(i));
  oils=[]; sparks=[]; finishOrder=[]; resetBoxes();
  state='count'; countT=3.6; raceT=0; msg=''; frozen=false; beep(440,0.12);
}
function useItem(k){
  if (!k||!k.item||k.finished) return;
  if (k.item==='chili'){ k.boost=Math.max(k.boost,1.5); if(k.i===0)flash('CHILI BOOST!'); }
  if (k.item==='lantern'){ k.shield=6; if(k.i===0)flash('LANTERN SHIELD!'); }
  if (k.item==='oil'){ oils.push({x:k.x-Math.cos(k.ang)*34,y:k.y-Math.sin(k.ang)*34,life:14,owner:k.i});
    if(k.i===0)flash('OIL DROPPED!'); }
  k.item=null; if (k.i===0) beep(880,0.1);
}
function flash(s){ msg=s; msgT=1.6; }

/* ---------- audio ---------- */
let AC=null;
function beep(f,d){ try{ AC=AC||new (window.AudioContext||window.webkitAudioContext)();
  const o=AC.createOscillator(),g=AC.createGain(); o.frequency.value=f; o.type='triangle';
  g.gain.setValueAtTime(0.08,AC.currentTime); g.gain.exponentialRampToValueAtTime(0.001,AC.currentTime+d);
  o.connect(g).connect(AC.destination); o.start(); o.stop(AC.currentTime+d);}catch(e){} }

/* ---------- update ---------- */
function stepKart(k,dt){
  if (k.finished){ k.speed*=0.98; k.x+=Math.cos(k.ang)*k.speed*dt; k.y+=Math.sin(k.ang)*k.speed*dt; return; }
  const near=nearestSample(k.x,k.y,k.si);
  let dProg=near.i-k.si; if (dProg>NS/2)dProg-=NS; if (dProg<-NS/2)dProg+=NS;
  k.prog+=dProg; k.si=near.i;
  const newLap=Math.floor(k.prog/NS)+1;
  if (newLap>k.lap){ k.lap=newLap;
    if (k.lap>LAPS){ k.finished=true; finishOrder.push(k.i);
      if (k.i===0){ flash('FINISH!'); beep(1180,0.4); }
      if (finishOrder.length>=8||karts[0].finished&&finishOrder.length>=4) state='done';
    } else if (k.i===0){ flash(k.lap===LAPS?'FINAL LAP!':'LAP '+k.lap); beep(760,0.15); }
  }
  const offroad=near.dist>ROAD_HALF;
  let steer=0, throttle=0, wantDrift=false;
  if (k.i===0){
    if (keys['arrowleft']||keys['a']) steer-=1;
    if (keys['arrowright']||keys['d']) steer+=1;
    if (keys['arrowup']||keys['w']) throttle=1;
    if (keys['arrowdown']||keys['s']) throttle=-0.55;
    wantDrift=!!keys['shift']&&steer!==0&&k.speed>150;
  } else {
    const look=sampleAt(k.si+26), t=tangentAt(k.si+26);
    const tx=look[0]-t[1]*(k.aiOff+Math.sin(raceT*0.7+k.wob)*10);
    const ty=look[1]+t[0]*(k.aiOff+Math.sin(raceT*0.7+k.wob)*10);
    let da=Math.atan2(ty-k.y,tx-k.x)-k.ang;
    while(da>Math.PI)da-=2*Math.PI; while(da<-Math.PI)da+=2*Math.PI;
    steer=Math.max(-1,Math.min(1,da*2.2)); throttle=1;
    wantDrift=Math.abs(da)>0.55&&k.speed>190;
    if (k.item&&Math.random()<dt*0.25) useItem(k);
  }
  if (k.spin>0){ k.spin-=dt; k.ang+=9*dt; k.speed*=Math.pow(0.25,dt); }
  else {
    const wasDrifting=k.drifting;
    k.drifting=wantDrift;
    if (k.drifting){ k.drift=Math.min(1,k.drift+dt*0.75);
      for(let s=0;s<2;s++) sparks.push({x:k.x-Math.cos(k.ang)*18,y:k.y-Math.sin(k.ang)*18,
        vx:(Math.random()-0.5)*90,vy:(Math.random()-0.5)*90,life:0.4,c:k.drift>0.6?'#ff9a3f':'#ffe27a'});
    } else if (wasDrifting&&k.drift>0.35){ k.boost=Math.max(k.boost,0.5+k.drift*1.1);
      if(k.i===0){flash('DRIFT BOOST!');beep(990,0.15);} k.drift=0;
    } else if (!k.drifting) k.drift=Math.max(0,k.drift-dt*1.4);
    const turn=(k.drifting?2.9:2.15)*(k.speed<0?-1:1);
    k.ang+=steer*turn*dt*Math.min(1,Math.abs(k.speed)/120+0.25);
    let top=(k.i===0?335:318*k.aiSkill)*(offroad?0.52:1);
    if (k.boost>0){ k.boost-=dt; top+=185;
      sparks.push({x:k.x-Math.cos(k.ang)*22,y:k.y-Math.sin(k.ang)*22,
        vx:-Math.cos(k.ang)*160,vy:-Math.sin(k.ang)*160,life:0.3,c:'#ff6a2a'}); }
    if (throttle>0) k.speed+= (k.boost>0?430:265)*dt;
    else if (throttle<0) k.speed+=300*throttle*dt;
    k.speed-=k.speed*(offroad?1.15:0.42)*dt;
    k.speed=Math.max(-110,Math.min(top,k.speed));
    if (k.drifting) k.speed-=k.speed*0.22*dt;
  }
  k.shield=Math.max(0,k.shield-dt);
  k.x+=Math.cos(k.ang)*k.speed*dt; k.y+=Math.sin(k.ang)*k.speed*dt;
  k.x=Math.max(24,Math.min(W-24,k.x)); k.y=Math.max(24,Math.min(H-24,k.y));
  for (const b of boxes){
    if (b.taken>0) continue;
    if (Math.hypot(b.x-k.x,b.y-k.y)<30&&!k.item){
      b.taken=5; k.item=['chili','lantern','oil'][Math.floor(Math.random()*3)];
      if (k.i===0){ flash('ITEM: '+k.item.toUpperCase()+' — SPACE!'); beep(660,0.1); }
    }
  }
  for (const o of oils){
    if (o.owner!==k.i&&Math.hypot(o.x-k.x,o.y-k.y)<26&&k.spin<=0){
      if (k.shield>0){ k.shield=0; o.life=0; if(k.i===0)flash('SHIELD SAVED YOU!'); }
      else { k.spin=1.1; o.life=0; if(k.i===0){flash('OIL SLIP!');beep(180,0.3);} }
    }
  }
}
function positions(){
  return [...karts].sort((a,b)=>(b.finished?1e9-finishOrder.indexOf(b.i):b.prog)-
                                 (a.finished?1e9-finishOrder.indexOf(a.i):a.prog));
}
let last=performance.now();
function frame(now){
  const dt=Math.min(0.033,(now-last)/1000); last=now;
  if (state==='count'){ countT-=dt;
    if (countT<=0){ state='race'; flash('GO!'); beep(1180,0.25); }
  } else if (state==='race'&&!frozen){
    raceT+=dt;
    for (const k of karts) stepKart(k,dt);
    for (const b of boxes) b.taken=Math.max(0,b.taken-dt);
    oils=oils.filter(o=>(o.life-=dt)>0);
    if (karts[0].finished&&state==='race'&&finishOrder.length>=1) state='done';
  }
  sparks=sparks.filter(s=>(s.life-=dt)>0);
  for (const s of sparks){ s.x+=s.vx*dt; s.y+=s.vy*dt; }
  msgT=Math.max(0,msgT-dt);
  draw();
  requestAnimationFrame(frame);
}

/* ---------- drawing ---------- */
function rr(x,y,w,h,r){ ctx.beginPath(); ctx.roundRect(x,y,w,h,r); }
function drawTrack(){
  ctx.fillStyle='#17351f'; ctx.fillRect(0,0,W,H);
  for (let i=0;i<260;i++){ const x=(i*173)%W,y=(i*291)%H;
    ctx.fillStyle=i%3?'rgba(255,255,255,0.045)':'rgba(255,210,120,0.10)';
    ctx.beginPath(); ctx.arc(x,y,i%3?2:3.4,0,7); ctx.fill(); }
  /* market stalls + lanterns around the circuit */
  for (let k=0;k<26;k++){
    const si=Math.floor(NS*k/26), s=sampleAt(si), t=tangentAt(si);
    const side=k%2?1:-1, x=s[0]-t[1]*side*(ROAD_HALF+44), y=s[1]+t[0]*side*(ROAD_HALF+44);
    if (x<30||x>W-30||y<30||y>H-30) continue;
    ctx.fillStyle=['#8a4b2a','#7a3b5e','#2a5e7a','#8a732a'][k%4];
    rr(x-24,y-15,48,30,5); ctx.fill();
    ctx.fillStyle=['#ff5d5d','#ffb03f','#4fc3ff','#7dff6a'][k%4];
    ctx.beginPath(); ctx.moveTo(x-28,y-14); ctx.lineTo(x,y-30); ctx.lineTo(x+28,y-14); ctx.closePath(); ctx.fill();
    ctx.fillStyle='#ffe9a8'; ctx.beginPath(); ctx.arc(x,y-2,5,0,7); ctx.fill();
  }
  /* road */
  const path=()=>{ ctx.beginPath(); SAMPLES.forEach((s,i)=>i?ctx.lineTo(s[0],s[1]):ctx.moveTo(s[0],s[1])); ctx.closePath(); };
  ctx.lineJoin='round';
  path(); ctx.strokeStyle='#e8e3d5'; ctx.lineWidth=ROAD_HALF*2+14; ctx.stroke();
  path(); ctx.strokeStyle='#c93b3b'; ctx.lineWidth=ROAD_HALF*2+7; ctx.setLineDash([26,26]); ctx.stroke(); ctx.setLineDash([]);
  path(); ctx.strokeStyle='#3c4257'; ctx.lineWidth=ROAD_HALF*2; ctx.stroke();
  path(); ctx.strokeStyle='rgba(255,255,255,0.5)'; ctx.lineWidth=3; ctx.setLineDash([18,30]); ctx.stroke(); ctx.setLineDash([]);
  /* start line */
  const s=sampleAt(0), t=tangentAt(0), nx=-t[1], ny=t[0];
  for (let r=0;r<4;r++) for (let c=0;c<8;c++){
    const px=s[0]+nx*(c-4)*15.5+t[0]*(r-2)*11, py=s[1]+ny*(c-4)*15.5+t[1]*(r-2)*11;
    ctx.fillStyle=(r+c)%2?'#111':'#fff'; ctx.fillRect(px-7,py-5,14,10);
  }
  /* lantern arch over start */
  ctx.strokeStyle='#7a4a21'; ctx.lineWidth=7;
  ctx.beginPath(); ctx.moveTo(s[0]+nx*(ROAD_HALF+16),s[1]+ny*(ROAD_HALF+16));
  ctx.lineTo(s[0]-nx*(ROAD_HALF+16),s[1]-ny*(ROAD_HALF+16)); ctx.stroke();
  for (let c=-3;c<=3;c++){
    const px=s[0]+nx*c*19, py=s[1]+ny*c*19;
    ctx.fillStyle=['#ff5d5d','#ffb03f','#ffe27a'][((c%3)+3)%3];
    ctx.beginPath(); ctx.ellipse(px,py,8,11,0,0,7); ctx.fill();
    ctx.fillStyle='rgba(255,220,140,0.35)'; ctx.beginPath(); ctx.arc(px,py,16,0,7); ctx.fill();
  }
}
function drawKart(k){
  ctx.save(); ctx.translate(k.x,k.y); ctx.rotate(k.ang); ctx.scale(1.28,1.28);
  ctx.fillStyle='rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(2,5,24,15,0,0,7); ctx.fill();
  if (k.boost>0){ ctx.fillStyle='#ff7a2a'; ctx.beginPath();
    ctx.moveTo(-20,-7); ctx.lineTo(-46-Math.random()*16,0); ctx.lineTo(-20,7); ctx.closePath(); ctx.fill();
    ctx.fillStyle='#ffe27a'; ctx.beginPath();
    ctx.moveTo(-20,-4); ctx.lineTo(-34-Math.random()*8,0); ctx.lineTo(-20,4); ctx.closePath(); ctx.fill(); }
  ctx.fillStyle='#15151c';
  [[-13,-15],[11,-15],[-13,9],[11,9]].forEach(w=>{ rr(w[0],w[1],13,7,3); ctx.fill(); });
  ctx.fillStyle=k.color; rr(-20,-13,42,26,9); ctx.fill();
  ctx.fillStyle='rgba(255,255,255,0.85)'; rr(8,-9,13,18,5); ctx.fill();
  ctx.fillStyle='#22283d'; rr(-9,-8,15,16,5); ctx.fill();
  ctx.fillStyle='#f2c49b'; ctx.beginPath(); ctx.arc(-2,0,7,0,7); ctx.fill();
  ctx.fillStyle=k.color; ctx.beginPath(); ctx.arc(-2,0,7,Math.PI*0.95,Math.PI*2.05); ctx.fill();
  ctx.fillStyle='#fff'; ctx.font='bold 10px Verdana'; ctx.textAlign='center';
  ctx.fillText(String(k.i+1),-15,3.5);
  ctx.restore();
  if (k.shield>0){ ctx.strokeStyle='rgba(255,226,122,0.9)'; ctx.lineWidth=3;
    ctx.beginPath(); ctx.arc(k.x,k.y,30,0,7); ctx.stroke(); }
  ctx.font='bold 12px Verdana'; ctx.textAlign='center';
  ctx.fillStyle='rgba(0,0,0,0.55)'; const wdt=ctx.measureText(k.name).width+12;
  rr(k.x-wdt/2,k.y-42,wdt,17,8); ctx.fill();
  ctx.fillStyle=k.i===0?'#ffe27a':'#fff'; ctx.fillText(k.name,k.x,k.y-29.5);
}
function drawHUD(){
  const me=karts[0], pos=positions().findIndex(k=>k.i===0)+1;
  ctx.fillStyle='rgba(8,12,32,0.78)'; rr(18,16,300,96,14); ctx.fill();
  ctx.fillStyle='#ffe27a'; ctx.font='900 44px Verdana'; ctx.textAlign='left';
  ctx.fillText(pos+(pos===1?'st':pos===2?'nd':pos===3?'rd':'th'),34,66);
  ctx.fillStyle='#fff'; ctx.font='bold 20px Verdana';
  ctx.fillText('LAP '+Math.min(me.lap,LAPS)+'/'+LAPS,140,48);
  ctx.font='16px Verdana'; ctx.fillStyle='#cdd7ff';
  ctx.fillText('TIME '+raceT.toFixed(1)+'s',140,74);
  ctx.fillText(Math.round(Math.abs(me.speed)*0.36)+' km/h',140,96);
  /* drift meter — the hook */
  ctx.fillStyle='rgba(8,12,32,0.78)'; rr(18,700,340,72,14); ctx.fill();
  ctx.fillStyle='#fff'; ctx.font='900 17px Verdana';
  ctx.fillText('DRIFT = BOOST!',34,726);
  ctx.fillStyle='#2a3358'; rr(34,736,308,18,9); ctx.fill();
  const g=ctx.createLinearGradient(34,0,342,0); g.addColorStop(0,'#ffe27a'); g.addColorStop(1,'#ff5a2a');
  ctx.fillStyle=g; if (me.drift>0.01){ rr(34,736,308*me.drift,18,9); ctx.fill(); }
  ctx.fillStyle='#cdd7ff'; ctx.font='13px Verdana';
  ctx.fillText(me.drifting?'RELEASE SHIFT TO BOOST!':'Hold SHIFT + steer in corners',34,768);
  /* item box */
  ctx.fillStyle='rgba(8,12,32,0.78)'; rr(1086,676,176,96,14); ctx.fill();
  ctx.fillStyle='#fff'; ctx.font='900 15px Verdana'; ctx.textAlign='center';
  ctx.fillText('ITEM [SPACE]',1174,700);
  ctx.font='40px Verdana';
  ctx.fillText(me.item==='chili'?'🌶':me.item==='lantern'?'🏮':me.item==='oil'?'🛢':'·',1174,744);
  ctx.font='bold 14px Verdana'; ctx.fillStyle='#ffe27a';
  ctx.fillText(me.item?me.item.toUpperCase():'empty',1174,764);
  /* standings */
  ctx.fillStyle='rgba(8,12,32,0.66)'; rr(1096,16,166,196,14); ctx.fill();
  ctx.textAlign='left'; ctx.font='bold 14px Verdana';
  positions().forEach((k,idx)=>{
    ctx.fillStyle=k.color; ctx.fillRect(1110,34+idx*22,12,12);
    ctx.fillStyle=k.i===0?'#ffe27a':'#fff';
    ctx.fillText((idx+1)+'. '+k.name+(k.finished?' 🏁':''),1130,45+idx*22);
  });
  const t=tangentAt(me.si);
  const facing=Math.cos(me.ang)*t[0]+Math.sin(me.ang)*t[1];
  if (state==='race'&&facing<-0.35&&Math.abs(me.speed)>40){
    ctx.textAlign='center'; ctx.font='900 40px Verdana';
    ctx.lineWidth=7; ctx.strokeStyle='rgba(0,0,0,0.6)';
    ctx.strokeText('⚠ WRONG WAY!',W/2,222); ctx.fillStyle='#ff5d5d';
    ctx.fillText('⚠ WRONG WAY!',W/2,222);
  }
  if (me.boost>0){ ctx.strokeStyle='rgba(255,255,255,0.35)'; ctx.lineWidth=3;
    for (let i=0;i<7;i++){ const yy=120+i*95+((performance.now()/7+i*53)%40);
      ctx.beginPath(); ctx.moveTo(60+((i*197)%180),yy);
      ctx.lineTo(150+((i*197)%180),yy); ctx.stroke(); } }
  if (msgT>0){ ctx.textAlign='center'; ctx.font='900 54px Verdana';
    ctx.lineWidth=8; ctx.strokeStyle='rgba(0,0,0,0.6)'; ctx.strokeText(msg,W/2,150);
    ctx.fillStyle='#ffe27a'; ctx.fillText(msg,W/2,150); }
}
function draw(){
  drawTrack();
  for (const o of oils){ ctx.fillStyle='rgba(18,16,28,0.85)';
    ctx.beginPath(); ctx.ellipse(o.x,o.y,24,15,0.4,0,7); ctx.fill();
    ctx.fillStyle='rgba(150,130,255,0.5)'; ctx.beginPath(); ctx.ellipse(o.x-6,o.y-4,9,5,0.4,0,7); ctx.fill(); }
  for (const b of boxes){ if (b.taken>0) continue;
    const bobY=Math.sin(performance.now()/300+b.bob)*4;
    ctx.save(); ctx.translate(b.x,b.y+bobY); ctx.rotate(performance.now()/900+b.bob);
    ctx.fillStyle='#ffcf3f'; rr(-15,-15,30,30,7); ctx.fill();
    ctx.strokeStyle='#fff'; ctx.lineWidth=3; rr(-15,-15,30,30,7); ctx.stroke();
    ctx.fillStyle='#c93b3b'; ctx.font='900 20px Verdana'; ctx.textAlign='center'; ctx.fillText('?',0,7);
    ctx.restore(); }
  for (const s of sparks){ ctx.globalAlpha=Math.max(0,s.life*2.2); ctx.fillStyle=s.c;
    ctx.beginPath(); ctx.arc(s.x,s.y,3.4,0,7); ctx.fill(); }
  ctx.globalAlpha=1;
  const order=[...karts].sort((a,b)=>a.y-b.y);
  for (const k of order) drawKart(k);
  if (state==='menu'){
    ctx.fillStyle='rgba(6,8,26,0.62)'; ctx.fillRect(0,0,W,H);
    ctx.textAlign='center';
    ctx.font='900 92px Verdana'; ctx.lineWidth=12; ctx.strokeStyle='#7a1f1f';
    ctx.strokeText('LANTERN DRIFT',W/2,240); ctx.fillStyle='#ffe27a'; ctx.fillText('LANTERN DRIFT',W/2,240);
    ctx.font='900 34px Verdana'; ctx.fillStyle='#fff';
    ctx.fillText('Night Market Kart GP — DRIFT = BOOST!',W/2,300);
    ctx.font='21px Verdana'; ctx.fillStyle='#cdd7ff';
    ctx.fillText('8 karts · 3 laps · chili boosts · lantern shields · oil traps',W/2,352);
    ctx.fillText('Drive: WASD / arrows    Drift: hold SHIFT in corners, release to boost',W/2,396);
    ctx.fillText('Item: SPACE (or click the item box)    Finish first to win the lantern cup!',W/2,432);
    ctx.fillStyle='#ff5d5d'; rr(490,560,300,80,18); ctx.fill();
    ctx.fillStyle='#fff'; ctx.font='900 36px Verdana'; ctx.fillText('▶ START RACE',W/2,612);
    ctx.font='17px Verdana'; ctx.fillStyle='#cdd7ff'; ctx.fillText('or press ENTER',W/2,676);
  }
  if (state==='count'){
    drawHUD();
    ctx.textAlign='center'; ctx.font='900 150px Verdana';
    const n=Math.ceil(countT-0.6);
    ctx.lineWidth=14; ctx.strokeStyle='rgba(0,0,0,0.6)';
    const label=n>0?String(n):'GO!';
    ctx.strokeText(label,W/2,430); ctx.fillStyle=n>0?'#fff':'#7dff6a'; ctx.fillText(label,W/2,430);
    ctx.font='bold 24px Verdana'; ctx.fillStyle='#ffe27a';
    ctx.fillText('You are the yellow kart — drift corners to charge your boost!',W/2,490);
  }
  if (state==='race') drawHUD();
  if (state==='done'){
    drawHUD();
    ctx.fillStyle='rgba(6,8,26,0.72)'; ctx.fillRect(0,0,W,H);
    ctx.textAlign='center'; ctx.font='900 72px Verdana'; ctx.fillStyle='#ffe27a';
    const pos=positions().findIndex(k=>k.i===0)+1;
    ctx.fillText(pos===1?'🏆 YOU WIN!':'FINISHED '+pos+(pos===2?'nd':pos===3?'rd':'th'),W/2,230);
    ctx.font='bold 26px Verdana'; ctx.fillStyle='#fff';
    positions().forEach((k,idx)=>{
      ctx.fillStyle=k.i===0?'#ffe27a':'#fff';
      ctx.fillText((idx+1)+'.  '+k.name,W/2,300+idx*38);
    });
    ctx.fillStyle='#ff5d5d'; rr(490,620,300,72,18); ctx.fill();
    ctx.fillStyle='#fff'; ctx.font='900 32px Verdana'; ctx.fillText('↻ RACE AGAIN',W/2,666);
  }
}
/* demo grid behind the menu so the cover shows the race */
karts=[]; for (let i=0;i<8;i++) karts.push(makeKart(i));
resetBoxes();
window.__kart={start:startRace,get state(){return state;},karts:()=>karts,
  setDemo(){ /* pose a mid-drift boost moment for screenshots */
    startRace(); state='race'; raceT=42.5; frozen=true;
    const spots=[[0,150,30],[1,138,-24],[2,166,8],[3,124,34],[4,180,-30],[5,112,-8],[6,196,18],[7,100,0]];
    for (const [i,si,off] of spots){ const k=karts[i],s=sampleAt(si),t=tangentAt(si);
      k.x=s[0]-t[1]*off; k.y=s[1]+t[0]*off; k.si=si; k.prog=si+NS; k.lap=2;
      k.ang=Math.atan2(t[1],t[0])+(i===0?0.5:0.08); k.speed=290; }
    karts[0].drift=0.85; karts[0].drifting=true; karts[0].boost=0.8; karts[0].item='chili';
    for(let s=0;s<26;s++) sparks.push({x:karts[0].x-20-Math.random()*70,y:karts[0].y+8+(Math.random()-0.5)*36,
      vx:0,vy:0,life:0.4,c:s%2?'#ff9a3f':'#ffe27a'});
    flash('DRIFT BOOST!');
  }};
requestAnimationFrame(frame);
