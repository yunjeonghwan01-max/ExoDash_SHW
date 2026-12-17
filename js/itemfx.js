'use strict';
// =====================================================================
//  아이템 연출 — 물리(items.js)의 상태를 보고 그린다. 원칙: 색이나 글자를 몰라도 '모양과 움직임'으로 구분된다.
//   니트로 = 뒤로 뿜는 불기둥 / 버블 = 출렁이는 막 / 미사일 = 등에서 솟아 앞을 겨누는 로켓
//   소리폭탄 = 네 박자로 조여 오는 원 + 이퀄라이저 + 음표 / 은신 = 유령 꼬리와 눈만 남은 몸
// =====================================================================
const IFX = { booms: [], beat: new Map(), icons: {}, warnAt: 0 };
const INK = '#1a0630';

// ---------------- 그림 부품 (g = 2D 컨텍스트, 원점 기준, s = 반지름) ----------------
function drawRocket(g, s, t = 0, flame = 1) {       // +x 방향
  g.lineJoin = 'round'; g.lineWidth = s * 0.13; g.strokeStyle = INK;
  if (flame > 0) for (const [k, c] of [[1, '#ff5a1f'], [0.62, '#ffd23c'], [0.32, '#ffffff']]) {
    const L = s * (1.25 + 0.28 * Math.sin(t * 47)) * flame * k, w = s * 0.36 * (0.5 + k * 0.5);
    g.fillStyle = c; g.beginPath(); g.moveTo(-s * 0.85, -w);
    g.quadraticCurveTo(-s * 1.1 - L * 0.4, -w * 1.15, -s * 0.95 - L, s * 0.06 * Math.sin(t * 31));
    g.quadraticCurveTo(-s * 1.1 - L * 0.4, w * 1.15, -s * 0.85, w); g.closePath(); g.fill();
  }
  g.fillStyle = '#ffc93c';                          // 날개
  for (const d of [-1, 1]) { g.beginPath(); g.moveTo(-s * 0.35, d * s * 0.4); g.lineTo(-s * 1.05, d * s * 0.92); g.lineTo(-s * 0.9, d * s * 0.3); g.closePath(); g.fill(); g.stroke(); }
  g.fillStyle = '#4a3a66'; g.beginPath(); g.rect(-s * 0.98, -s * 0.3, s * 0.2, s * 0.6); g.fill(); g.stroke();
  const body = new Path2D(); body.moveTo(-s * 0.8, -s * 0.42); body.lineTo(s * 0.35, -s * 0.46); body.quadraticCurveTo(s * 1.05, -s * 0.36, s * 1.28, 0);
  body.quadraticCurveTo(s * 1.05, s * 0.36, s * 0.35, s * 0.46); body.lineTo(-s * 0.8, s * 0.42); body.closePath();
  g.fillStyle = '#f7f4ff'; g.fill(body);
  g.save(); g.clip(body);
  g.fillStyle = '#ff3b4e'; g.fillRect(s * 0.52, -s, s, s * 2); g.fillRect(-s * 0.62, -s, s * 0.2, s * 2);
  g.fillStyle = 'rgba(60,20,90,0.22)'; g.fillRect(-s, s * 0.14, s * 3, s);
  g.restore(); g.stroke(body);
  g.fillStyle = '#5fe0ff'; g.beginPath(); g.arc(s * 0.12, -s * 0.06, s * 0.21, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(s * 0.06, -s * 0.13, s * 0.07, 0, TAU); g.fill();
}
function drawNote(g, s, col, two) {                  // 8분음표 / 이은 음표
  const p = new Path2D();
  const head = (x, y) => { p.moveTo(x + s * 0.4, y); p.ellipse(x, y, s * 0.4, s * 0.29, -0.4, 0, TAU); };
  if (two) {
    head(-s * 0.55, s * 0.6); head(s * 0.5, s * 0.4); p.rect(-s * 0.3, -s * 0.75, s * 0.16, s * 1.3); p.rect(s * 0.75, -s * 0.95, s * 0.16, s * 1.3);
    p.moveTo(-s * 0.3, -s * 0.75); p.lineTo(s * 0.91, -s); p.lineTo(s * 0.91, -s * 0.6); p.lineTo(-s * 0.3, -s * 0.35); p.closePath();
  } else {
    head(-s * 0.2, s * 0.6); p.rect(s * 0.04, -s * 0.95, s * 0.16, s * 1.5);
    p.moveTo(s * 0.04, -s * 0.95); p.quadraticCurveTo(s * 0.35, -s * 0.5, s * 0.75, -s * 0.35); p.quadraticCurveTo(s * 0.8, 0, s * 0.55, s * 0.25); p.quadraticCurveTo(s * 0.55, -s * 0.15, s * 0.1, -s * 0.35); p.closePath();
  }
  g.lineJoin = 'round'; g.lineWidth = s * 0.34; g.strokeStyle = INK; g.stroke(p); g.fillStyle = col; g.fill(p);
}
function flamePath(g, s) {
  g.beginPath(); g.moveTo(0, s); g.bezierCurveTo(-s * 1.15, s * 0.85, -s * 0.9, -s * 0.1, -s * 0.35, -s * 0.45); g.bezierCurveTo(-s * 0.35, -s * 0.1, -s * 0.12, 0, -s * 0.02, -s * 0.1);
  g.bezierCurveTo(s * 0.1, -s * 0.5, -s * 0.12, -s * 0.8, s * 0.12, -s * 1.12); g.bezierCurveTo(s * 0.3, -s * 0.6, s * 1.15, -s * 0.2, s * 0.85, s * 0.5); g.bezierCurveTo(s * 0.72, s * 0.85, s * 0.35, s, 0, s); g.closePath();
}
function ghostPath(g, s, t = 0) {
  g.beginPath(); g.moveTo(-s * 0.75, s * 0.8); g.lineTo(-s * 0.75, -s * 0.15); g.bezierCurveTo(-s * 0.75, -s * 1.2, s * 0.75, -s * 1.2, s * 0.75, -s * 0.15); g.lineTo(s * 0.75, s * 0.8);
  for (let i = 0; i < 3; i++) { const x = s * 0.75 - s * 0.5 * i; g.quadraticCurveTo(x - s * 0.12, s * (1.12 + 0.08 * Math.sin(t * 9 + i)), x - s * 0.25, s * 0.78); g.quadraticCurveTo(x - s * 0.38, s * 0.55, x - s * 0.5, s * 0.8); }
  g.closePath();
}
function drawItemIcon(g, id, x, y, s, t = 0) {
  g.save(); g.translate(x, y); g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = s * 0.14;
  if (id === 'nitro') {
    flamePath(g, s * 0.95); g.fillStyle = '#ff4a1c'; g.fill(); g.stroke();
    g.translate(0, s * 0.3); g.scale(0.62, 0.62); flamePath(g, s * 0.95); g.fillStyle = '#ffb01f'; g.fill();
    g.translate(0, s * 0.28); g.scale(0.58, 0.58); flamePath(g, s * 0.95); g.fillStyle = '#fff3b8'; g.fill();
  } else if (id === 'bubble') {
    const b = g.createRadialGradient(-s * 0.3, -s * 0.35, s * 0.1, 0, 0, s * 0.95); b.addColorStop(0, '#f4ffff'); b.addColorStop(0.55, '#8fe9ff'); b.addColorStop(1, '#2f9fe8');
    g.fillStyle = b; g.beginPath(); g.arc(-s * 0.06, s * 0.06, s * 0.86, 0, TAU); g.fill(); g.stroke();
    g.strokeStyle = '#ff9df0'; g.lineWidth = s * 0.1; g.beginPath(); g.arc(-s * 0.06, s * 0.06, s * 0.62, 0.35, 1.5); g.stroke();
    g.strokeStyle = '#fff'; g.lineWidth = s * 0.16; g.beginPath(); g.arc(-s * 0.06, s * 0.06, s * 0.58, 3.6, 4.5); g.stroke();
    g.fillStyle = '#bff4ff'; g.strokeStyle = INK; g.lineWidth = s * 0.11; g.beginPath(); g.arc(s * 0.76, -s * 0.72, s * 0.24, 0, TAU); g.fill(); g.stroke();
  } else if (id === 'missile') { g.rotate(-0.72); drawRocket(g, s * 0.82, t, 0.75); }
  else if (id === 'sound') {
    g.fillStyle = '#5b2a9d'; g.beginPath(); g.arc(-s * 0.1, s * 0.16, s * 0.78, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = '#8b55dd'; g.beginPath(); g.arc(-s * 0.2, s * 0.02, s * 0.5, 0, TAU); g.fill();
    g.beginPath(); g.moveTo(s * 0.42, -s * 0.42); g.quadraticCurveTo(s * 0.6, -s * 0.85, s * 0.9, -s * 0.72); g.lineWidth = s * 0.2; g.stroke(); g.strokeStyle = '#e8c98a'; g.lineWidth = s * 0.09; g.stroke();
    g.fillStyle = '#ffd23c'; g.strokeStyle = INK; g.lineWidth = s * 0.08; g.beginPath();
    for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + t * 5, rr = s * (i % 2 ? 0.13 : 0.3); g.lineTo(s * 0.9 + Math.cos(a) * rr, -s * 0.74 + Math.sin(a) * rr); }
    g.closePath(); g.fill(); g.stroke();
    g.translate(-s * 0.1, s * 0.16); drawNote(g, s * 0.5, '#ffffff', true);
  } else if (id === 'stealth') {
    ghostPath(g, s * 0.92, t); g.fillStyle = '#dfe6ff'; g.fill(); g.stroke();
    g.fillStyle = INK; for (const d of [-1, 1]) { g.beginPath(); g.ellipse(d * s * 0.27 + s * 0.08, -s * 0.15, s * 0.12, s * 0.2, 0, 0, TAU); g.fill(); }
    g.fillStyle = '#ff9dd6'; for (const d of [-1, 1]) { g.beginPath(); g.ellipse(d * s * 0.47 + s * 0.08, s * 0.17, s * 0.12, s * 0.07, 0, 0, TAU); g.fill(); }
    g.strokeStyle = INK; g.lineWidth = s * 0.09; g.beginPath(); g.arc(s * 0.08, s * 0.1, s * 0.13, 0.2, Math.PI - 0.2); g.stroke();
  }
  g.restore();
}
// 버튼용 그림 (DOM 배경 이미지)
function itemIconURL(id) {
  if (!IFX.icons[id]) { const c = document.createElement('canvas'); c.width = c.height = 128; drawItemIcon(c.getContext('2d'), id, 64, 66, 48, 0.1); IFX.icons[id] = `url(${c.toDataURL()})`; }
  return IFX.icons[id];
}
// 머리 위 시전 표지가 차지하는 높이 (이름표와 NOW! 가 그만큼 올라간다)
const itemTagH = r => r.cast && r.alive ? (r.cast.id === 'sound' ? 72 : 46) * itemZs() : r.fx.bubble ? 26 : 0;
const itemZs = (lo = 1, hi = 1.8) => clamp(0.75 / View.eff(), lo, hi);   // 축소된 화면에서도 알아볼 크기

// Prism gate. Its x coordinate is the pickup plane, even above the track.
const PRISM = ['#ff579a','#ff9657','#fff06b','#55ffbc','#38edff','#7773ff','#e77aff'];
function prismStar(x,y,w,h,col) {
  ctx.beginPath();ctx.moveTo(x,y-h);
  ctx.quadraticCurveTo(x+w*.08,y-h*.08,x+w,y);
  ctx.quadraticCurveTo(x+w*.08,y+h*.08,x,y+h);
  ctx.quadraticCurveTo(x-w*.08,y+h*.08,x-w,y);
  ctx.quadraticCurveTo(x-w*.08,y-h*.08,x,y-h);
  ctx.fillStyle=col;ctx.fill();
}
function drawCubes(race, vb) {
  const T=race.world.terrain, t=View.time, p=race.player;
  const k=itemZs(1,1.55), alpha=p.bag.length>=BAG_MAX?.39:1;
  for(const group of race.items.groups) for(const gate of group.list){
    const x=gate.x;
    if(x<vb.l-140 || x>vb.r+140 || gate.taken.has(p.id)) continue;
    const ground=T.heightAt(x), top=vb.t-60, bottom=Math.min(vb.b+70,ground);
    if(bottom<=top)continue;
    const phase=t*2.4+x*.015, w=(26+2*Math.sin(phase))*k;
    const rainbow=ctx.createLinearGradient(x-w,0,x+w,0);
    PRISM.forEach((col,i)=>rainbow.addColorStop(i/6,col));
    const aura=ctx.createLinearGradient(x-w*4,0,x+w*4,0);
    aura.addColorStop(0,'#ff89ce00'); aura.addColorStop(.35,'#ffcee5c2');
    aura.addColorStop(.5,'#fffcecdd'); aura.addColorStop(.68,'#baffffd0');aura.addColorStop(1,'#9069ff00');
    ctx.save();ctx.globalAlpha=alpha;
    ctx.fillStyle=aura;ctx.fillRect(x-4*w,top,8*w,bottom-top);
    ctx.fillStyle=rainbow;ctx.fillRect(x-w,top,w*2,bottom-top);
    const core=ctx.createLinearGradient(x-w,0,x+w,0);
    core.addColorStop(0,'#ffffff00');core.addColorStop(.35,'#fffff69c');
    core.addColorStop(.5,'#ffffff');core.addColorStop(.65,'#ffffff9c');core.addColorStop(1,'#ffffff00');
    ctx.fillStyle=core;ctx.fillRect(x-w,top,w*2,bottom-top);
    ctx.fillStyle='#fff';ctx.fillRect(x-5*k,top,10*k,bottom-top);
    ctx.fillStyle='#ffffffda';
    for(const side of [-1,1])ctx.fillRect(x+side*w*1.47,top,1.6*k,bottom-top);
    // Particles use world-anchored rows, so the camera doesn't drag stars along.
    const pitch=84*k, drift=t*67;
    for(let i=Math.floor((top+drift)/pitch);i<=(bottom+drift)/pitch;i++){
      const y=i*pitch-drift, a=phase+i*13.73, s=(.55+.45*Math.sin(a))*k;
      const X=x+(i%2?1:-1)*w*(1.53+.7*Math.sin(a*.62));
      ctx.globalAlpha=alpha*Math.min(1,(bottom-y)/42);
      prismStar(X,y,s*11,s*20,'#fffef6');
      prismStar(2*x-X,y-24,s*4,s*8,PRISM[Math.abs(i)%7]);
    }
    ctx.globalAlpha=alpha;
    if(ground<=bottom){
      ctx.save();ctx.translate(x,ground-3);ctx.rotate(Math.atan(T.slopeAt(x)));
      ctx.beginPath();ctx.ellipse(0,0,49*k,9*k,0,0,TAU);
      ctx.strokeStyle='#fff';ctx.lineWidth=5*k;ctx.stroke();ctx.restore();
    }
    const y=Math.max(top+112*k,Math.min(gate.y,ground-68*k,bottom-117*k))+Math.sin(phase)*7*k;
    const halo=ctx.createRadialGradient(x,y,0,x,y,81*k);
    halo.addColorStop(0,'#fffffff0');halo.addColorStop(1,'#fff4ec00');
    ctx.fillStyle=halo;ctx.fillRect(x-81*k,y-81*k,162*k,162*k);
    ctx.save();ctx.translate(x,y);ctx.scale(k,k);
    ctx.beginPath();ctx.ellipse(0,0,54,13,-.23+.12*Math.sin(phase),0,TAU);
    ctx.lineWidth=2.4;ctx.strokeStyle='#fff';ctx.stroke();ctx.restore();
    prismStar(x,y,45*k,83*k,rainbow);prismStar(x,y,33*k,64*k,'#fff');
    prismStar(x,y,8*k,21*k,'#8766ff');
    ctx.restore();
  }
}

// ---------------- 레이서 뒤쪽 (몸보다 먼저) ----------------
function drawItemUnder(r, race) {
  const t = View.time, y = r.y + racerVisual(r).lift;
  if (r.cast && r.cast.id === 'sound') drawSoundRange(r, y, t);
  if (r.cast && r.cast.id === 'missile') drawAim(r, race);
  if (r.fx.nitro) {
    const e = r.fx.nitro, k = Math.min(1, e.t * 8, (e.T - e.t) * 4), z = itemZs(1, 1.5);
    ctx.save(); ctx.translate(r.x, y); ctx.rotate(Math.atan2(r.vy, r.vx));
    for (const off of [-11, 11]) for (const [m, c] of [[1, '#ff4a1c'], [0.66, '#ffb01f'], [0.34, '#fffbe0']]) {
      const L = (150 + 34 * Math.sin(t * 53 + off) + 16 * Math.sin(t * 97)) * m * k * z, w = 19 * (0.45 + m * 0.55) * z;
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(-R * 0.55, off - w); ctx.quadraticCurveTo(-R - L * 0.35, off - w * 1.25, -R - L, off * 1.5 + 5 * Math.sin(t * 41 + off)); ctx.quadraticCurveTo(-R - L * 0.35, off + w * 1.25, -R * 0.55, off + w); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}
// 소리폭탄 예고: 실제 판정 범위의 원 + 춤추는 이퀄라이저 + 발동 순간에 정확히 닫히는 고리
function drawSoundRange(r, y, t) {
  const k = r.cast.t / r.cast.T, rad = CFG.soundRad * PX_PER_M, pulse = 1 - (k * 4) % 1, hue = 285;
  ctx.save(); ctx.translate(r.x, y);
  ctx.fillStyle = `hsla(${hue},90%,60%,${0.10 + 0.12 * pulse * k})`; ctx.beginPath(); ctx.arc(0, 0, rad, 0, TAU); ctx.fill();
  const z = itemZs(1, 1.6), N = 48; ctx.lineCap = 'round';
  ctx.strokeStyle = INK; ctx.lineWidth = 11 * z; ctx.stroke(); ctx.strokeStyle = '#ff8df2'; ctx.lineWidth = 5 * z; ctx.stroke();
  for (let i = 0; i < N; i++) {
    const a = i / N * TAU + t * 0.4, h = (16 + 52 * Math.abs(Math.sin(t * 9 + i * 1.7)) * (0.35 + 0.65 * pulse)) * z;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad); ctx.lineTo(Math.cos(a) * (rad - h), Math.sin(a) * (rad - h));
    ctx.strokeStyle = INK; ctx.lineWidth = 13 * z; ctx.stroke(); ctx.strokeStyle = `hsl(${(hue + i * 360 / N) % 360},100%,66%)`; ctx.lineWidth = 8 * z; ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(0, 0, lerp(rad, R * 1.6, k), 0, TAU);
  ctx.strokeStyle = INK; ctx.lineWidth = 12 * z; ctx.stroke(); ctx.strokeStyle = '#ffe25a'; ctx.lineWidth = 6 * z; ctx.stroke();
  ctx.restore();
}
// 미사일 예고: 바닥에 앞으로 흐르는 화살표 = 로켓이 지나갈 길
function drawAim(r, race) {
  const T = race.world.terrain, k = r.cast.t / r.cast.T, z = itemZs(1, 1.5);
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let i = 0; i < 9; i++) {
    const x = r.x + (110 + i * 105 + (View.time * 420) % 105) * z;
    ctx.save(); ctx.globalAlpha = clamp((1 - i / 9) * (0.5 + k), 0, 1); ctx.translate(x, T.heightAt(x) - 24 * z); ctx.rotate(Math.atan(T.slopeAt(x)));
    ctx.beginPath(); ctx.moveTo(-12 * z, -17 * z); ctx.lineTo(8 * z, 0); ctx.lineTo(-12 * z, 17 * z);
    ctx.strokeStyle = INK; ctx.lineWidth = 15 * z; ctx.stroke(); ctx.strokeStyle = Math.sin(View.time * (12 + 26 * k)) > 0 ? '#ff3b4e' : '#ffd9dd'; ctx.lineWidth = 8 * z; ctx.stroke(); ctx.restore();
  }
  ctx.restore();
}

// ---------------- 레이서 앞쪽 (몸 위) ----------------
function drawItemOver(r, race) {
  const t = View.time, y = r.y + racerVisual(r).lift, z = itemZs();
  ctx.save(); ctx.translate(r.x, y); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (r.fx.stealth) drawGhost(r, t);
  if (r.fx.bubble) drawBubble(r.fx.bubble, t);
  if (race.items.safe(r) && !r.fx.stun && !r.fx.slow) {           // 연속 피격 방지 중: 점선 고리
    ctx.beginPath(); ctx.arc(0, 0, R * 1.6 * z, 0, TAU); ctx.setLineDash([14, 10]); ctx.lineDashOffset = -t * 60; ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.stroke(); ctx.strokeStyle = '#8dfff0'; ctx.lineWidth = 4; ctx.stroke(); ctx.setLineDash([]);
  }
  if (r.fx.slow || r.fx.stun) {                                   // 미사일에 맞음: 빙글 도는 별 = 지금 느리다 (들이받을 기회)
    for (let i = 0; i < 4; i++) {
      const a = t * 6 + i * Math.PI / 2;
      ctx.save(); ctx.translate(Math.cos(a) * R * 1.5 * z, -R * 1.5 * z + Math.sin(a) * 9); ctx.rotate(t * 4 + i); ctx.beginPath();
      for (let q = 0; q < 10; q++) { const rr = (q % 2 ? 5 : 11) * z, b = q * Math.PI / 5; ctx.lineTo(Math.cos(b) * rr, Math.sin(b) * rr); }
      ctx.closePath(); ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke(); ctx.fillStyle = '#ffe25a'; ctx.fill(); ctx.restore();
    }
  }
  // 즉발 아이템과 발동 순간: 무엇을 썼는지 머리 위로 잠깐 떠오른다
  const age = r.signId ? t - r.signAt : 9;
  if (!r.cast && age < 0.8) {
    const yy = -R * 3.1 * Math.max(1, z * 0.9) - (r.isPlayer ? 46 : 24) - hatH(r) - age * 26, rr = 25 * z * Math.min(1, age / 0.12);
    ctx.globalAlpha = clamp((0.8 - age) * 4, 0, 1); ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, yy, rr, 0, TAU); ctx.fill(); ctx.stroke();
    drawItemIcon(ctx, r.signId, 0, yy, rr * 0.68, t);
  }
  ctx.restore();
}
// 은신: 몸은 비치지만 윤곽 · 눈 · 유령 꼬리는 또렷하게. 끝나기 직전에는 깜빡인다
function drawGhost(r, t) {
  const s = r.fx.stealth, left = s.T - s.t, on = left > 0.9 || Math.sin(t * 26) > 0, me = r.isPlayer;
  ctx.globalAlpha = (me ? 1 : 0.5) * (on ? 1 : 0.35);
  ctx.save(); ctx.rotate(Math.atan2(r.vy, r.vx)); ctx.lineWidth = 5; ctx.strokeStyle = '#e9edff';
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    for (let q = 0; q <= 70; q += 7) ctx.lineTo(-R * 0.9 - q, i * 14 * (1 - q / 110) + Math.sin(q * 0.11 - t * 14 + i) * 5 * (q / 50));
    ctx.stroke();
  }
  ctx.restore();
  ctx.setLineDash([13, 8]); ctx.lineDashOffset = -t * 70; ctx.beginPath(); ctx.arc(0, 0, R * 1.14, 0, TAU);
  ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.stroke(); ctx.strokeStyle = me ? '#ffffff' : '#b9c6ff'; ctx.lineWidth = 4.5; ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = INK; for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(d * 8 + 4, -4, 4, 7, 0, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1;
}
// 버블: 무지갯빛 막. 끝나기 직전에는 깜빡인다
function drawBubble(b, t) {
  const g0 = Math.min(1, b.t / 0.28), rr = R * 1.95 * (1 - (1 - g0) * 0.6 + Math.sin(g0 * Math.PI) * 0.35), left = b.T - b.t;
  ctx.globalAlpha = left < 1 && Math.sin(t * 24) > 0.1 ? 0.35 : 1;
  const gr = ctx.createRadialGradient(-rr * 0.3, -rr * 0.35, rr * 0.15, 0, 0, rr); gr.addColorStop(0, 'rgba(255,255,255,0.06)'); gr.addColorStop(0.72, 'rgba(120,225,255,0.14)'); gr.addColorStop(1, 'rgba(70,190,255,0.5)');
  const ring = new Path2D();
  for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU, q = rr * (1 + 0.035 * Math.sin(a * 3 + t * 7) + 0.025 * Math.sin(a * 5 - t * 9)); ring.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
  ring.closePath();
  ctx.fillStyle = gr; ctx.fill(ring); ctx.strokeStyle = 'rgba(16,60,120,0.65)'; ctx.lineWidth = 8; ctx.stroke(ring); ctx.strokeStyle = '#a9f0ff'; ctx.lineWidth = 4; ctx.stroke(ring);
  ctx.lineWidth = 5; for (const [a0, c] of [[0.4, '#ff9df0'], [1.1, '#ffe98a'], [1.8, '#9dffc8']]) { const a = a0 + Math.sin(t * 2) * 0.2; ctx.strokeStyle = c; ctx.beginPath(); ctx.arc(0, 0, rr * 0.86, a, a + 0.55); ctx.stroke(); }
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(0, 0, rr * 0.8, 3.7, 4.4); ctx.stroke();
  ctx.globalAlpha = 1;
}
// 시전 표지는 모든 레이서를 그린 다음에 그린다 → 다른 구체에 가려져도 누가 쓰는지 보인다
function drawCasts(vis, race) {
  for (const r of vis) if (r.alive && r.cast) { ctx.save(); ctx.translate(r.x, r.y + racerVisual(r).lift); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; drawCast(r, race, View.time, itemZs()); ctx.restore(); }
}
function drawCast(r, race, t, z) {
  const k = r.cast.t / r.cast.T;
  ctx.translate(0, -hatH(r) * 0.8);                  // 왕관 · 고양이 귀 위로
  if (r.cast.id === 'missile') {                     // 로켓이 등에서 솟아올라 앞으로 눕는다. 발사 직전에는 떨린다
    const up = smooth(clamp(k * 2.4, 0, 1)), tip = smooth(clamp((k - 0.3) / 0.5, 0, 1)), sh = k > 0.6 ? (k - 0.6) * 14 : 0;
    ctx.save(); ctx.translate(Math.sin(t * 90) * sh + lerp(-R * 0.3, R * 0.5, tip), -R * lerp(0.2, 1.75, up) * Math.max(1, z * 0.85));
    ctx.rotate(lerp(-Math.PI / 2, Math.atan(race.world.terrain.slopeAt(r.x)), tip)); drawRocket(ctx, 25 * z * (0.5 + 0.5 * up), t, k > 0.55 ? (k - 0.55) * 1.6 : 0); ctx.restore();
  } else if (r.cast.id === 'sound') {                // 스피커가 박자마다 부푼다
    const q = 1 - (k * 4) % 1, w = 27 * z * (1 + 0.28 * q);
    ctx.save(); ctx.translate(0, -R * 1.15 - w); ctx.rotate(Math.sin(k * 4 * Math.PI) * 0.13); ctx.strokeStyle = INK; ctx.lineWidth = 4 * z;
    ctx.beginPath(); ctx.moveTo(-w * 0.7, -w * 0.68); ctx.quadraticCurveTo(0, -w * 1.3, w * 0.7, -w * 0.68); ctx.stroke();
    ctx.fillStyle = '#5b2a9d'; rrect(-w * 1.25, -w * 0.7, w * 2.5, w * 1.4, w * 0.25); ctx.fill(); ctx.stroke();
    for (const d of [-1, 1]) { ctx.fillStyle = '#ffd23c'; ctx.beginPath(); ctx.arc(d * w * 0.65, 0, w * (0.42 + 0.1 * q), 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(d * w * 0.65, 0, w * (0.16 + 0.07 * q), 0, TAU); ctx.fill(); }
    ctx.restore();
  }
}

// ---------------- 투사체 · 폭발 · 음표 ----------------
function drawMissiles(race, vb) {
  const T = race.world.terrain, z = itemZs(1, 1.5);
  for (const m of race.items.missiles) {
    if (m.x < vb.l - 200 || m.x > vb.r + 200) continue;
    ctx.save(); ctx.translate(m.x, m.y - 5 * z); ctx.rotate(Math.atan(T.slopeAt(m.x)) + Math.sin(View.time * 34) * 0.05); ctx.scale(1.12, 1); drawRocket(ctx, 30 * z, View.time, 1.15); ctx.restore();
  }
}
function drawBooms() {
  ctx.save();
  for (const b of IFX.booms) {
    const k = b.t / 0.75;
    for (let i = 0; i < 4; i++) {
      const q = clamp(k * 1.7 - i * 0.16, 0, 1); if (q <= 0) continue;
      ctx.globalAlpha = (1 - k) * 0.95; ctx.strokeStyle = `hsl(${(285 + i * 75 + b.t * 300) % 360},100%,66%)`; ctx.lineWidth = (26 - i * 4) * (1 - k * 0.7);
      ctx.beginPath(); ctx.arc(b.r.x, b.r.y, b.rad * (1 - (1 - q) ** 3), 0, TAU); ctx.stroke();
    }
  }
  ctx.restore();
}
function drawNotes() {
  for (const q of FX.parts) if (q.type === 'note') { ctx.save(); ctx.globalAlpha = Math.min(1, q.life / q.max * 2.2); ctx.translate(q.x, q.y); ctx.rotate(Math.sin(q.rot) * 0.4); drawNote(ctx, q.size, q.col, q.two); ctx.restore(); }
}
const NOTE_COLS = ['#ff6ad5', '#ffe25a', '#5ff2ff', '#8dff8a', '#ffffff'];
function spawnNote(x, y, vx, vy, size, life = 0.9) { spawnP({ x, y, vx, vy, life, size: size * itemZs(1, 1.6), col: pick(NOTE_COLS), type: 'note', two: Math.random() < 0.5, g: -120, drag: 2.2 }); }

// 매 프레임: 시전 박자 · 꼬리 입자
function updateItemFX(race, dt) {
  for (let i = IFX.booms.length - 1; i >= 0; i--) { IFX.booms[i].t += dt; if (IFX.booms[i].t > 0.75) IFX.booms.splice(i, 1); }
  if (!race || dt <= 0) return;
  for (const r of race.racers) {
    if (!r.alive || !View.visible(r.x, r.y, 700)) continue;
    const v = r.isPlayer ? 1 : vol(r.x, r.y);
    if (r.cast) {
      const k = r.cast.t / r.cast.T, n = Math.floor(r.cast.id === 'sound' ? k * 4 : k * k * 4 + k * 4);
      if (IFX.beat.get(r.id) !== n) {
        IFX.beat.set(r.id, n);
        if (r.cast.id === 'sound') { sfx('beat', n, v); r.jelly.impulse(0, 1, 6); for (let i = 0; i < 4; i++) spawnNote(r.x, r.y - R, rand(-260, 260) + r.vx, rand(-420, -160), 17); if (r.isPlayer) FX.shake += 2; }
        else sfx('missileTick', k, v);
      }
    } else IFX.beat.delete(r.id);
    if (r.fx.nitro && Math.random() < dt * 90) { const f = r.forwardDir(); spawnP({ x: r.x - f.x * R * 2.4, y: r.y - f.y * R * 2.4, vx: r.vx * 0.35 - f.x * 300, vy: r.vy * 0.35 + rand(-150, 150), life: rand(0.2, 0.5), size: rand(4, 9), col: pick(['#ff7a1f', '#ffd23c']), type: 'spark', drag: 2 }); }
    if (r.fx.slow && Math.random() < dt * 30) spawnP({ x: r.x + rand(-12, 12), y: r.y - R, vx: r.vx * 0.5, vy: rand(-200, -80), life: rand(0.3, 0.7), size: rand(8, 15), col: '#4a4058', type: 'shard', drag: 3 });
  }
  for (const m of race.items.missiles) if (View.visible(m.x, m.y, 300) && Math.random() < dt * 80) spawnP({ x: m.x - 40, y: m.y, vx: m.v * 0.25, vy: rand(-180, 20), life: rand(0.2, 0.5), size: rand(3, 8), col: pick(['#ff7a1f', '#ffd23c', '#fff']), type: 'spark', g: 500, drag: 2 });
}

// ---------------- 사건 → 연출 · 소리 ----------------
const itemVol = r => r.isPlayer ? 1 : vol(r.x, r.y);
Bus.on('cubes', () => { pop('아이템 빛기둥!', '#a2faff', 30); sfx('cube'); });
Bus.on('cubeTake', (r, c) => {
  if (!r.isPlayer && !View.visible(c.x, r.y, 100)) return;
  burst(c.x, r.y, r.isPlayer ? 18 : 6, { min: 150, max: 620, type: 'shard', size: 9, life: .43, cols: PRISM, vx: r.vx * .55, g: 400 });
  if (r.isPlayer) wave(c.x, r.y, '#dcffff', 620, 6);
});
Bus.on('itemGet', (r, id) => { if (r.isPlayer) { pop(ITEMS[id].label + ' 획득', ITEMS[id].color, 30); sfx('itemGet'); } });
Bus.on('itemSwap', r => { if (r.isPlayer) sfx('itemSwap'); });
Bus.on('itemCancel', r => { if (r.isPlayer) pop('시전 취소!', '#ff9aac', 28); sfx('itemCancel', itemVol(r)); });
Bus.on('itemFire', (r, id) => {
  r.signId = id; r.signAt = View.time;
  const v = itemVol(r), me = r.isPlayer; if (v <= 0) return;
  if (me) buzz(id === 'sound' ? [30, 40, 30, 40, 60] : 30);
  if (id === 'nitro') {
    sfx('nitro', v); wave(r.x, r.y, '#ff9a3d', 1300, 12); burst(r.x - R, r.y, 30, { angle: Math.PI, spread: 0.6, min: 300, max: 1300, cols: ['#ff7a1f', '#ffd23c', '#fff'], type: 'spark', life: 0.6 });
    if (me) { FX.boostVis = 1; FX.zoomKick = -0.08; FX.shake += 9; }
  } else if (id === 'bubble') { sfx('bubble', v); r.jelly.poke(8); }
  else if (id === 'stealth') {
    sfx('stealth', v); wave(r.x, r.y, '#dfe6ff', 500, 6);
    for (let i = 0; i < 14; i++) spawnP({ x: r.x, y: r.y, vx: r.vx * 0.7 + rand(-260, 260), vy: rand(-320, 160), life: rand(0.3, 0.8), size: rand(6, 13), col: pick(['#dfe6ff', '#9fb0ff', '#ffffff']), type: 'shard', drag: 3 });
  } else if (id === 'missile') {
    sfx('missileGo', v); burst(r.x - R, r.y, 20, { angle: Math.PI, spread: 0.8, min: 200, max: 800, cols: ['#fff', '#ffd23c', '#ff7a1f'], type: 'spark', life: 0.5 });
    if (me) { FX.shake += 7; FX.zoomKick = 0.04; }
  }
});
Bus.on('itemEnd', (r, id, why) => {
  const v = itemVol(r); if (v <= 0) return;
  if (id === 'bubble' && why !== 'block') { sfx('bubblePop', v * 0.6); burst(r.x, r.y, 12, { min: 150, max: 420, cols: ['#a9f0ff', '#fff'], size: 5, life: 0.4, vx: r.vx }); }
  if (id === 'stealth') { sfx('stealthEnd', v * 0.8); wave(r.x, r.y, '#ffffff', 400, 5); if (r.isPlayer && why === 'attack') pop('은신 해제', '#b9c6ff', 26); }
});
Bus.on('block', (r, by, kind) => {
  const v = itemVol(r); if (v <= 0) return;
  sfx('bubblePop', v, true); wave(r.x, r.y, '#7ff0ff', 1500, 16); wave(r.x, r.y, '#ff9df0', 1000, 10);
  burst(r.x, r.y, 34, { min: 300, max: 1100, cols: ['#a9f0ff', '#fff', '#ff9df0'], type: 'star', size: 9, life: 0.7, vx: r.vx * 0.8 });
  callout(r.x, r.y - R * 3.2, 'BLOCK!', '#7ff0ff', 34, 1);
  if (r.isPlayer) { banner('BLOCK!', by.name + '의 ' + ({ crash: 'CRASH', missile: '미사일', sound: '소리폭탄' })[kind] + ' 방어', '#7ff0ff', 1); FX.shake += 8; FX.hitstop = Math.max(FX.hitstop, 0.05); buzz(40); }
});
Bus.on('missileEnd', m => burst(m.x, m.y, 10, { min: 100, max: 400, cols: ['#fff', '#ffd23c'], size: 5, life: 0.4 }));
Bus.on('itemHit', (w, o) => {
  const me = w.isPlayer || o.isPlayer, v = me ? 1 : vol(o.x, o.y);
  if (me) tick((w.isPlayer ? 'YOU' : w.name) + ' 🚀 ' + (o.isPlayer ? 'YOU' : o.name), w.isPlayer ? '#ffd84a' : '#ff3b5c');
  if (o.isPlayer) pop('🚀 ' + w.name + '의 미사일에 맞음!', '#ff6a7d', 28);
  if (w.isPlayer) pop('🚀 ' + o.name + ' 명중! 들이받을 기회', '#ffd84a', 28);
  if (v <= 0) return;
  sfx('missileHit', v); wave(o.x, o.y, '#ffb02b', 1700, 20); wave(o.x, o.y, '#ff3b4e', 1100, 14);
  burst(o.x, o.y, 30, { min: 250, max: 1200, cols: ['#ff5a1f', '#ffd23c', '#fff'], type: 'spark', size: 9, life: 0.7 });
  burst(o.x, o.y, 18, { min: 120, max: 600, cols: ['#4a4058', '#6a5a80', '#ff5a1f'], type: 'shard', size: 18, life: 0.9, vx: o.vx * 0.5 });
  callout(o.x, o.y - R * 3, 'BOOM!', '#ff6a3d', 36, 1); o.jelly.poke(11); o.hitFlash = 1;
  if (me) { FX.shake += 9; buzz(50); }
});
Bus.on('boom', (r, rad, hits) => {
  const v = itemVol(r); if (v <= 0) return;
  IFX.booms.push({ r, rad, t: 0 });   // 고리는 달리는 시전자를 따라간다
  sfx('drop', v);
  for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, q = rand(500, 1500); spawnNote(r.x, r.y, Math.cos(a) * q + r.vx, Math.sin(a) * q, rand(17, 27), 1.2); }
  for (const o of hits) { callout(o.x, o.y - R * 2.6, '♪', pick(NOTE_COLS), 44, 0.9); o.jelly.poke(10); for (let i = 0; i < 3; i++) spawnNote(o.x, o.y, o.vx + rand(-200, 200), rand(-500, -200), 18); }
  if (r.isPlayer) { if (hits.length) { pop('🎶 ' + hits.length + '명 명중!', '#ff9df0', 34); tick('YOU 🎶 ' + hits.map(h => h.name).join(', '), '#ff9df0'); } else pop('🎶 범위 안에 아무도 없음', '#e6dcff', 24); }
  else if (hits.some(h => h.isPlayer)) { pop('🎶 ' + r.name + '의 소리폭탄에 맞음!', '#ff6a7d', 28); tick(r.name + ' 🎶 YOU', '#ff3b5c'); }
  if (r.isPlayer || hits.some(h => h.isPlayer)) { FX.shake += 10; FX.zoomKick = 0.07; }
});

// ---------------- 나를 향한 공격 경고 ----------------
// 눈에 보이는 신호만 모은다: 뒤에서 날아오는 미사일 · 나를 겨누는 시전 · 나를 덮은 소리폭탄 원. t = 맞기까지 남은 초
function itemThreats(race) {
  const p = race.player, L = []; if (!CFG.items || !p.alive || p.shielded || race.phase !== 'run') return L;
  const reach = (x, v) => Math.max(0, p.x - x - R - MISSILE_R) / Math.max(200, v - p.vx);
  for (const m of race.items.missiles) { const t = reach(m.x, m.v); if (m.owner !== p && m.x < p.x && t < CFG.missileLife - m.t) L.push({ kind: 'missile', by: m.owner, x: m.x, y: m.y, t, T: 1.2 }); }
  for (const o of race.racers) {
    if (o === p || !o.alive || !o.cast) continue;
    const left = o.cast.T - o.cast.t;
    if (o.cast.id === 'missile' && o.x < p.x && p.x - o.x < 70 * PX_PER_M && ItemAI.firstAhead(o, race) === p) L.push({ kind: 'aim', by: o, x: o.x, y: o.y, t: left + reach(o.x, Math.max(2400, o.vx + 1100) * CFG.missileSpd), T: 2 });
    if (o.cast.id === 'sound' && Math.hypot(o.x - p.x, o.y - p.y) < CFG.soundRad * PX_PER_M + R) L.push({ kind: 'sound', by: o, x: o.x, y: o.y, t: left, T: o.cast.T });
  }
  return L.sort((a, b) => a.t - b.t).slice(0, 2);
}
// 내 구체 바로 아래: 무엇이 · 누구에게서 · 얼마나 남았고 · 어떻게 피하나. 화면 밖 미사일은 왼쪽 끝에 로켓으로도 알린다
function drawItemWarn(race, fs) {
  const L = itemThreats(race); if (!L.length) return;
  const p = race.player, s = View.toScreen(p.x, p.y), on = Math.sin(View.time * 22) > 0, h = clamp(fs * 0.72, 24, 38);
  L.forEach((q, i) => {
    const tip = p.fx.bubble ? '버블이 막는다' : q.kind !== 'sound' ? (p.bag.includes('bubble') ? '버블!' : !p.grounded ? '착지 조심!' : CFG.manualJump ? '점프!' : '조심!') : p.bag.includes('bubble') ? '버블!' : '범위 안!';
    ctx.font = `${h * 0.5}px ${F_KR}`; ctx.textAlign = 'left';
    const txt = q.by.name + ' · ' + tip, w = ctx.measureText(txt).width + h * 1.6, x = clamp(s.x - w / 2, 8, W - w - 8), y = Math.min(H - 70, s.y + R * View.eff() + h * 0.9) + i * (h + 6);
    ctx.fillStyle = 'rgba(26,6,48,0.85)'; rrect(x, y, w, h, h / 2); ctx.fill();
    ctx.save(); rrect(x, y, w, h, h / 2); ctx.clip(); ctx.fillStyle = p.fx.bubble ? 'rgba(79,216,255,0.5)' : q.kind === 'sound' ? 'rgba(198,91,255,0.65)' : 'rgba(255,59,78,0.65)'; ctx.fillRect(x, y, w * clamp(q.t / q.T, 0, 1), h); ctx.restore();
    ctx.strokeStyle = on ? '#fff' : ITEMS[q.kind === 'sound' ? 'sound' : 'missile'].color; ctx.lineWidth = 3; rrect(x, y, w, h, h / 2); ctx.stroke();
    drawItemIcon(ctx, q.kind === 'sound' ? 'sound' : 'missile', x + h * 0.62, y + h / 2, h * 0.36, View.time);
    ctx.fillStyle = '#fff'; ctx.fillText(txt, x + h * 1.15, y + h * 0.68);
    const e = View.toScreen(q.x, q.y);
    if (q.kind !== 'sound' && e.x < 0) {
      const r = h * (0.75 + (on ? 0.1 : 0)), ey = clamp(e.y, H * 0.3, H * 0.7);
      ctx.fillStyle = on ? '#ff3b4e' : '#7a1030'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(r + 8, ey, r, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.save(); ctx.translate(r + 8, ey); drawRocket(ctx, r * 0.55, View.time, 1); ctx.restore();
    }
  });
  const m = L.find(q => q.kind !== 'sound');         // 가까울수록 잦고 높은 경고음
  if (m && !p.fx.bubble && LAB.state === 'play' && View.time - IFX.warnAt > lerp(0.09, 0.3, clamp(m.t / 1.5, 0, 1))) { IFX.warnAt = View.time; sfx('missileTick', 1 - clamp(m.t / 1.5, 0, 1), 1); }
}

// ---------------- HUD ----------------
// 지속 효과 남은 시간 (슬롯 위) + 화면 밖 큐브까지의 거리
function drawItemHUD(race, fs) {
  if (!CFG.items) return;
  const p = race.player, sl = HUD.slots || { x: W - 120, y: H - 100 };   // main.js 가 잰 슬롯 묶음의 가운데 · 위쪽
  let i = 0;
  for (const id of Object.keys(p.fx)) {
    if (!ITEMS[id]) continue;
    const e = p.fx[id], k = 1 - e.t / e.T, w = 118, h = 22, x = sl.x - w / 2, y = sl.y - 12 - i++ * (h + 5);
    ctx.fillStyle = 'rgba(26,6,48,0.65)'; rrect(x, y - h, w, h, h / 2); ctx.fill();
    ctx.fillStyle = ITEMS[id].color; rrect(x + 26, y - h + 7, Math.max(8, (w - 36) * k), h - 14, (h - 14) / 2); ctx.fill();
    drawItemIcon(ctx, id, x + 13, y - h / 2, 10, View.time);
  }
  drawItemWarn(race, fs);
  const c = p.alive && race.items.nextCube(p); if (!c) return;
  const s = View.toScreen(c.x, p.y); if (s.x < W - 30) return;
  const x = W * 0.72, y = H * 0.4, q = 15 + Math.sin(View.time * 8) * 2;
  prismStar(x,y,q*1.2,q*1.64,'#593399'); prismStar(x,y,q*.91,q*1.35,'#9bffff');
  prismStar(x,y,q*.56,q,'#fff');ctx.textAlign='center';
  ctx.font = `${fs * 0.36}px ${F_NUM}`; outlined(Math.round((c.x - p.x) / PX_PER_M) + 'm ▶', x, y + q + fs * 0.42, '#ffe25a', 4);
}
LAB.IFX = IFX;
