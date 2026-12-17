'use strict';
// =====================================================================
//  연출 · 효과음: 물리 이벤트(Bus)를 받아 파티클 · 충격파 · 문구 · 소리로 바꾼다.
//  원칙: 플레이어가 관련된 것만 크게. 화면 밖 AI 사건은 화면/소리를 흔들지 않는다 (티커에만).
// =====================================================================
const FX = {
  shake: 0, flashA: 0, flashCol: '#fff', zoomKick: 0, boostVis: 0, hitstop: 0, slowT: 0, slowScale: 1,
  parts: [], waves: [], pops: [], banners: [], callouts: [], ticker: [], roundCard: null, fin: null,
  reset() {
    this.shake = 0; this.flashA = 0; this.zoomKick = 0; this.boostVis = 0; this.hitstop = 0; this.slowT = 0;
    this.parts = []; this.waves = []; this.pops = []; this.banners = []; this.callouts = []; this.ticker = []; this.roundCard = this.fin = null;
  },
};
function spawnP(o) { if (FX.parts.length > 900) return; o.max = o.life; o.g = o.g || 0; o.drag = o.drag == null ? 2 : o.drag; o.rot = rand(0, TAU); o.vr = rand(-12, 12); FX.parts.push(o); }
function burst(x, y, n, o) {
  for (let i = 0; i < n; i++) {
    const a = o.angle != null ? o.angle + rand(-o.spread, o.spread) : rand(0, TAU);
    const s = rand(o.min || 100, o.max || 600);
    spawnP({ x, y, vx: Math.cos(a) * s + (o.vx || 0), vy: Math.sin(a) * s, life: rand(0.25, o.life || 0.8), size: rand(2, o.size || 6), col: o.cols ? pick(o.cols) : '#fff', type: o.type || 'dot', g: o.g || 0, drag: o.drag });
  }
}
function wave(x, y, col, vr = 1000, w = 10) { FX.waves.push({ x, y, r: R, vr, life: 0.45, max: 0.45, col, w }); }
function flash(col, a) { FX.flashCol = col; FX.flashA = Math.max(FX.flashA, a); }
function pop(text, col, size = 30) {
  FX.pops.push({ text, col, size, life: 1.1, max: 1.1, y: 0 });
  if (FX.pops.length > 4) FX.pops.shift();
}
function banner(text, sub, col, life = 1.5) {
  FX.banners.unshift({ text, sub, col, life, max: life });
  if (FX.banners.length > 2) FX.banners.pop();
  if (FX.banners[1]) FX.banners[1].life = Math.min(FX.banners[1].life, 0.35);
}
// 월드 좌표에 붙는 짧은 문구 (AI의 PERFECT, CRASH 등)
function callout(x, y, text, col, size = 26, life = 0.9) { FX.callouts.push({ x, y, text, col, size, life, max: life }); if (FX.callouts.length > 14) FX.callouts.shift(); }
function tick(text, col) { FX.ticker.unshift({ text, col, life: 4.5 }); if (FX.ticker.length > 4) FX.ticker.pop(); }
function hsl(h, l = 55) { return `hsl(${h},90%,${l}%)`; }
// 거리 감쇠 볼륨 (플레이어 기준). 화면 밖이면 0
function vol(x, y) {
  if (!View.visible(x, y, 200)) return 0;
  const p = LAB.race && LAB.race.player;
  if (!p) return 0.5;
  return clamp(1 - Math.abs(x - p.x) / 2600, 0.15, 1);
}
// 모바일 진동 (지원 기기만, 설정 ON, 플레이 중)
function buzz(ms) { if (CFG.vibrate && LAB.state === 'play' && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) { /* 무시 */ } }
function sfx(name, ...a) { if (CFG.sound && LAB.state === 'play') Sfx[name](...a); }

function updateFX(dt, rdt) {
  const P = FX.parts;
  for (let i = P.length - 1; i >= 0; i--) {
    const q = P[i]; q.life -= dt;
    if (q.life <= 0) { P[i] = P[P.length - 1]; P.pop(); continue; }
    const k = Math.exp(-q.drag * dt);
    q.vx *= k; q.vy = q.vy * k + q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt;
  }
  updateItemFX(LAB.race, dt); updateCoinFX(LAB.race, dt);
  for (let i = FX.waves.length - 1; i >= 0; i--) { const w = FX.waves[i]; w.life -= dt; w.r += w.vr * dt; w.vr *= Math.exp(-3 * dt); if (w.life <= 0) FX.waves.splice(i, 1); }
  for (let i = FX.pops.length - 1; i >= 0; i--) { const q = FX.pops[i]; q.life -= rdt; q.y -= 30 * rdt; if (q.life <= 0) FX.pops.splice(i, 1); }
  for (let i = FX.banners.length - 1; i >= 0; i--) { FX.banners[i].life -= rdt; if (FX.banners[i].life <= 0) FX.banners.splice(i, 1); }
  for (let i = FX.callouts.length - 1; i >= 0; i--) { const c = FX.callouts[i]; c.life -= rdt; c.y -= 60 * rdt; if (c.life <= 0) FX.callouts.splice(i, 1); }
  for (let i = FX.ticker.length - 1; i >= 0; i--) { FX.ticker[i].life -= rdt; if (FX.ticker[i].life <= 0) FX.ticker.splice(i, 1); }
  if (FX.fin && (FX.fin.t += rdt) > 1.9 && FX.fin.next) { FX.fin.next(); FX.fin.next = null; }
  if (FX.fin && FX.fin.t > 3) FX.fin = null;
  if (FX.roundCard) { FX.roundCard.t += rdt; if (FX.roundCard.t > 3.4) FX.roundCard = null; }
  FX.shake = Math.min(40, Math.max(0, FX.shake - rdt * (FX.shake * 7 + 3)));
  FX.flashA = Math.max(0, FX.flashA - rdt * 2.4);
  FX.zoomKick *= Math.exp(-rdt * 5);
  FX.boostVis = Math.max(0, FX.boostVis - rdt * 1.4);
}
function updateJellies(race, dt) {
  for (const r of race.racers) {
    if (!View.visible(r.x, r.y, 300)) continue;
    const sp = r.speed, va = Math.atan2(r.vy, r.vx);
    const charge = (!r.grounded && r.airHeld && r.holding) ? clamp(r.charge / 1.1, 0, 1) : 0;
    r.jelly.update(dt, va, Math.min(0.3, sp / 8500), r.grounded && r.holding ? 1 : 0, r.nx, r.ny, charge);
    if (sp > 1500) r.jelly.poke((sp - 1500) / 3000 * 0.8);
    // 점프 추진 (화산 · 저중력)
    if (!r.grounded && Math.random() < 0.7 && r.airPush() > 0) spawnP({ x: r.x - R * 0.8, y: r.y + rand(-10, 14), vx: r.vx * 0.55 - rand(150, 500), vy: r.vy * 0.5 + rand(-70, 70), life: rand(0.25, 0.5), size: rand(4, r.isPlayer ? 9 : 6), col: r.env.g < 1 ? (Math.random() < 0.5 ? '#7ff0ff' : '#c9a8ff') : (Math.random() < 0.5 ? '#ff7a2b' : '#ffd84a'), type: 'spark' });
    // ICE: 힘을 쓰지 않아도 미끄러지며 얼음 가루를 길게 남긴다 → 속도가 그대로 남아 있다는 표시
    if (r.grounded && r.env.roll < 0.6 && sp > 900 && Math.random() < (r.isPlayer ? 0.9 : 0.35)) spawnP({ x: r.x - r.nx * R, y: r.y - r.ny * R, vx: r.vx * rand(0.1, 0.5), vy: r.vy * 0.2 - rand(40, 260), life: rand(0.4, 0.9), size: rand(3, 7), col: pick(['#ffffff', '#b8f6ff', '#6fdcff']), type: Math.random() < 0.3 ? 'star' : 'dot', g: 500, drag: 1.2 });
    // 바닥 불꽃
    if (r.grounded && sp > 1200 && r.state === 'race' && Math.random() < (sp - 1200) / 1400 * (r.isPlayer ? 1 : 0.4)) {
      const cx = r.x - r.nx * R, cy = r.y - r.ny * R;
      spawnP({ x: cx, y: cy, vx: -r.vx * rand(0.1, 0.45) + rand(-60, 60), vy: -r.vy * 0.2 - rand(100, 380), life: rand(0.2, 0.45), size: rand(2, 4), col: pick(['#ffcf2b', '#ff7a2b', '#fff']), type: 'spark', g: 1600, drag: 1 });
    }
  }
}
function drawParticles() {
  ctx.save();
  for (const q of FX.parts) {
    if (q.type !== 'shard') continue;
    const k = q.life / q.max;
    ctx.globalAlpha = Math.min(1, k * 1.5); ctx.fillStyle = q.col;
    ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot);
    ctx.beginPath(); ctx.moveTo(0, -q.size); ctx.lineTo(q.size * 0.8, q.size * 0.6); ctx.lineTo(-q.size * 0.8, q.size * 0.6); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(20,0,30,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (const q of FX.parts) {
    const k = q.life / q.max;
    if (q.type === 'spark') { ctx.globalAlpha = k; ctx.strokeStyle = q.col; ctx.lineWidth = q.size * (0.4 + k); ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.vx * 0.035, q.y - q.vy * 0.035); ctx.stroke(); }
    else if (q.type === 'dot') { ctx.globalAlpha = k; ctx.fillStyle = q.col; ctx.beginPath(); ctx.arc(q.x, q.y, q.size * k, 0, TAU); ctx.fill(); }
    else if (q.type === 'star') {
      ctx.globalAlpha = k; ctx.fillStyle = q.col; ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot);
      const s = q.size * (0.5 + k); ctx.beginPath();
      for (let i = 0; i < 8; i++) { const rr = i % 2 ? s * 0.35 : s, a = i * Math.PI / 4; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill(); ctx.restore();
    }
  }
  ctx.restore();
}
function drawWaves() {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const w of FX.waves) { const k = w.life / w.max; ctx.globalAlpha = k; ctx.strokeStyle = w.col; ctx.lineWidth = w.w * k + 1; ctx.beginPath(); ctx.arc(w.x, w.y, w.r, 0, TAU); ctx.stroke(); }
  ctx.restore();
}
function drawCallouts() {
  ctx.save(); ctx.textAlign = 'center';
  for (const c of FX.callouts) {
    const k = c.life / c.max, s = c.size * (k > 0.8 ? 1 + (k - 0.8) * 2 : 1);
    ctx.globalAlpha = Math.min(1, k * 2.5);
    ctx.font = `${s}px ${F_NUM}`; ctx.lineWidth = 6; ctx.strokeStyle = '#1a0630';
    ctx.strokeText(c.text, c.x, c.y); ctx.fillStyle = c.col; ctx.fillText(c.text, c.x, c.y);
  }
  ctx.restore();
}

// ---------------- 이벤트 → 연출 ----------------
Bus.on('go', () => { const tut = LAB.race && LAB.race.tutor; banner('GO!!', tut ? '' : CFG.surviveRank + '등 안에 들어오세요!', '#3dff7a', 1.1); sfx('count', 0); FX.zoomKick = -0.06; });
Bus.on('jump', r => {
  const v = r.isPlayer ? 1 : vol(r.x, r.y) * 0.35;
  if (v <= 0) return;
  burst(r.x - r.nx * R, r.y - r.ny * R, r.isPlayer ? 12 : 6, { angle: Math.atan2(-r.ny, -r.nx), spread: 1.1, min: 100, max: 380, cols: ['#fff', `hsl(${r.hue},90%,80%)`], type: 'dot', size: 6, g: 600 });
  sfx('jump', v);
});
Bus.on('land', (r, q, info) => {
  const v = r.isPlayer ? 1 : vol(r.x, r.y);
  if (v <= 0) return;
  const { cx, cy, nx, ny } = info;
  if (r.isPlayer) {
    burst(cx, cy, 14, { angle: Math.atan2(ny, nx), spread: 1.4, min: 150, max: 500, cols: ['#fff', '#ffe9ff'], type: 'dot', size: 6, g: 900 });
    if (q === 'perfect') {
      const red = info.manual && info.airT < BIG_AIR && CFG.jumpLandMul < 1;
      banner('PERFECT!!', (r.streak > 1 ? r.streak + ' STREAK · ' : '') + (r.boostT > 0 ? '⚡ CRASH POWER' : '') + (red ? ' (JUMP ×' + CFG.jumpLandMul + ')' : ''), null, 1.2);
      wave(cx, cy, '#ffffff', 1800, 16); wave(cx, cy, '#ff2bd6', 1300, 12); wave(cx, cy, '#2bf0ff', 900, 10);
      burst(cx, cy, 50, { min: 300, max: 1400, type: 'spark', life: 0.7, cols: ['#fff', '#ff4fb8', '#2bf0ff', '#ffd84a'] });
      burst(cx, cy, 14, { min: 100, max: 600, type: 'star', size: 10, life: 0.9, cols: ['#fff', '#ffd84a'] });
      flash('#ffffff', 0.35); FX.shake += 10; FX.slowT = 0.12; FX.slowScale = 0.35; FX.zoomKick = 0.08; FX.boostVis = 0.9;
      sfx('perfect', r.streak);
    } else if (q === 'great') {
      pop('GREAT!', '#2bffb4', 38); wave(cx, cy, '#2bffb4', 900, 10);
      burst(cx, cy, 20, { min: 200, max: 700, cols: ['#2bffb4', '#fff', '#2bf0ff'], type: 'spark' });
      FX.shake += 5; sfx('great');
    } else if (info.lost > 0) {
      pop((q === 'late' ? 'LATE! ' : 'EARLY! ') + '−' + Math.round(info.lost * 100) + '% SPEED', '#ff9a3d', 32);
      FX.shake += 6; sfx('wobble');
    } else { FX.shake += Math.min(8, info.impact / 400); sfx('land', 0.22); }
    return;
  }
  // AI 착지: 화면 안에서 PERFECT 만 작게 알려준다 (⚡ 위협 신호)
  if (q === 'perfect') {
    callout(r.x, r.y - R * 3, 'PERFECT', `hsl(${r.hue},100%,75%)`, 20, 0.8);
    wave(cx, cy, `hsl(${r.hue},100%,70%)`, 700, 6);
    sfx('great', v * 0.4);
  } else if (info.lost > 0) callout(r.x, r.y - R * 3, 'WOBBLE', '#ffb27a', 17, 0.7);
});
Bus.on('pad', (r, pd) => {
  if (pd.type === 'slow') {                            // 감속 발판: 뒤로 끌리는 불꽃 + 끼익
    if (!CFG.gimCity) return;
    const v = r.isPlayer ? 1 : vol(r.x, r.y) * 0.25; if (v <= 0) return;
    burst(r.x, r.y + R, r.isPlayer ? 26 : 8, { angle: -0.4, spread: 0.5, min: 300, max: 1100, cols: ['#ff3020', '#ffb02b', '#fff'], type: 'spark', vx: r.vx * 0.3 }); sfx('slow', v);
    if (r.isPlayer) { pop('SLOW ▼', '#ff6a5a', 38); FX.shake += 9; FX.zoomKick = 0.06; r.jelly.poke(5); }
    return;
  }
  if (r.isPlayer) {
    if (pd.type === 'speed') { pop('BOOST! ⚡', '#2bf0ff', 40); FX.boostVis = 0.8; FX.shake += 6; FX.zoomKick = -0.06; wave(r.x, r.y, '#2bf0ff', 1300, 10); }
    else { pop('JUMP!', '#ff2bd6', 40); wave(r.x, r.y + R, '#ff2bd6', 1100, 12); FX.shake += 6; }
    burst(r.x, r.y + R, 22, { angle: pd.type === 'speed' ? Math.PI : -Math.PI / 2, spread: 0.6, min: 300, max: 1000, cols: ['#2bf0ff', '#fff', '#ff2bd6'], type: 'spark' });
    sfx('pad', pd.type);
  } else { const v = vol(r.x, r.y); if (v > 0) sfx('pad', pd.type, v * 0.25); }
});
Bus.on('touch', (fast, slow, dv) => {
  if (!fast.isPlayer && !slow.isPlayer) return;
  const o = fast.isPlayer ? slow : fast;
  burst((fast.x + slow.x) / 2, (fast.y + slow.y) / 2, 6, { min: 80, max: 260, cols: ['#fff', `hsl(${o.hue},90%,75%)`], type: 'dot', size: 4 });
  if (CFG.hudDetail) callout((fast.x + slow.x) / 2, Math.min(fast.y, slow.y) - R * 2.5, `SAFE Δ${Math.round(dv)}`, '#dfe8ff', 17, 0.7);
  sfx('touch');
});
// 몸싸움: 젤리 눌림 + 불꽃 + 둔탁한 소리. 히트스톱 없이 짧은 흔들림만 (속도감 유지)
Bus.on('bump', (rear, front, kmh, pop, cx, cy, nx, ny) => {
  const pl = rear.isPlayer || front.isPlayer;
  const v = pl ? 1 : vol(cx, cy) * 0.5;
  if (v <= 0) return;
  const s = clamp(kmh / 90, 0.1, 1);
  rear.jelly.impulse(nx, ny, 3 + 7 * s); front.jelly.impulse(nx, ny, 3 + 7 * s);
  if (!CFG.bodyFx) return;
  const ex = cx, ey = cy;
  burst(ex, ey, Math.round((pl ? 6 : 3) + 12 * s), { angle: Math.atan2(-ny, -nx) - Math.PI / 2, spread: 2.6, min: 150, max: 450 + 700 * s, cols: ['#fff', '#ffe68a', hsl(rear.hue, 75), hsl(front.hue, 75)], type: 'spark', life: 0.35, vx: (rear.vx + front.vx) * 0.25 });
  if (s > 0.35) wave(ex, ey, '#ffffff', 260 + 260 * s, pl ? 4 : 2);
  sfx('bump', v, s);
  if (pl) {
    FX.shake += 2 + 6 * s;
    buzz(Math.round(10 + 25 * s));
    const me = rear.isPlayer ? rear : front;
    if (pop > 380 && rear.isPlayer) callout(me.x, me.y - R * 2.6, 'OVER!', '#ffd84a', 20, 0.6);
    else if (s > 0.45) callout(cx, cy - R * 2.4, 'BUMP!', '#ffffff', 18, 0.5);
  }
});
// 근접 통과: 플레이어가 닿지 않고 아슬아슬하게 추월하거나 추월당함
Bus.on('nearMiss', (passer, passed, gapPx, dvKmh) => {
  if (!CFG.nearMiss) return;
  const me = passer.isPlayer ? passer : passed, o = me === passer ? passed : passer;
  sfx('whoosh', clamp(0.5 + dvKmh / 150, 0.5, 1));
  burst(o.x, o.y, 6, { angle: Math.PI, spread: 0.25, min: 500, max: 1100, cols: ['#ffffff', hsl(o.hue, 80)], type: 'spark', life: 0.3, vx: me.vx * 0.6 });
  if (gapPx < 40) callout(me.x, me.y - R * 2.6, passer.isPlayer ? 'CLOSE!' : 'WHOOSH', passer.isPlayer ? '#7ff0ff' : '#ff9aac', 18, 0.55);
  FX.shake += 2;
});
// CRASH: 이름 · 색으로 '누구를' 부쉈는지 남긴다. 화면 밖 AI끼리는 티커만, 카메라·시간은 플레이어 관련일 때만
Bus.on('crash', (w, l, dv, res, cx, cy) => {
  const pl = w.isPlayer || l.isPlayer, big = res === 'break', K = CFG.crashFx ? CFG.crashFxStr : 0;
  if (pl) buzz(big ? [40, 30, 80] : l.isPlayer ? 60 : 35);
  const v = pl ? 1 : vol(cx, cy);
  if (pl) tick((w.isPlayer ? 'YOU' : w.name) + ' ⚡ ' + (l.isPlayer ? 'YOU' : l.name) + (big ? ' · BREAK' : ' · CRASH'), w.isPlayer ? '#ffd84a' : '#ff3b5c');
  else if (big) tick(w.name + ' ⚡ ' + l.name + ' · BREAK', '#ff9a3d');
  if (v <= 0) return;
  const lc = [hsl(l.hue, 42), hsl(l.hue, 55), hsl(l.hue, 68), hsl(l.hue, 82), '#fff'];
  const dir = Math.atan2(w.vy * 0.6, w.vx), amp = pl ? 1 : 0.45, zs = clamp(0.8 / View.eff(), 1, 2.2); // zs: 작은 화면(축소)에서도 파편이 보이는 크기
       // 파편은 때린 방향으로 쏟아진다
  if (K > 0) {
    const n = K * amp;
    burst(cx, cy, Math.round((big ? 60 : 34) * n), { angle: dir - 0.25, spread: big ? 1.5 : 0.95, min: 350, max: big ? 1900 : 1500, cols: lc, type: 'shard', size: (big ? 19 : 14) * zs, g: 1700, drag: 1, life: big ? 1.4 : 1, vx: w.vx * 0.55 });
    if (big) burst(cx, cy, Math.round(12 * n), { min: 150, max: 800, cols: lc.slice(0, 3), type: 'shard', size: 30 * zs, g: 1500, drag: 0.8, life: 1.5, vx: w.vx * 0.45 });
    burst(cx, cy, Math.round(34 * n), { angle: dir, spread: 0.35, min: 700, max: 2300, cols: ['#fff', '#ffe68a', hsl(w.hue, 75)], type: 'spark', life: 0.45, size: 6 * zs });
    burst(cx, cy, Math.round(14 * n), { angle: dir + Math.PI, spread: 0.8, min: 300, max: 900, cols: ['#fff', '#ffb02b'], type: 'spark', life: 0.35 });
    wave(cx, cy, '#ffffff', big ? 2600 : 1800, pl ? 20 : 8);
    wave(cx, cy, hsl(l.hue, 65), big ? 1800 : 1200, pl ? 16 : 6);
    l.jelly.impulse(Math.cos(dir), Math.sin(dir), 12 * K); w.jelly.impulse(Math.cos(dir), Math.sin(dir), 7 * K);
  } else burst(cx, cy, 8, { min: 100, max: 400, cols: lc, type: 'dot' });
  if (!pl) {
    callout(cx, cy - R * 3, big ? l.name + ' BREAK' : 'CRASH', big ? '#ff9a3d' : '#ffffff', big ? 26 : 18, 0.8);
    sfx('crash', v * 0.3); if (big) sfx('shatter', v * 0.4);
    return;
  }
  const o = w.isPlayer ? l : w, e = LAB.race.player.mem.of(o, LAB.race.time), oc = hsl(o.hue, 66);
  const foe = e.iPassed + e.passedMe >= 4 || (w.isPlayer ? e.hitMe >= 1 : e.hitMe >= 2 || e.iHit >= 1); // 이미 얽힌 사이
  FX.banners.length = 0;
  if (w.isPlayer) {
    // 공격 성공: 짧게 멈췄다가 속도 그대로 뚫고 나간다
    FX.hitstop = Math.max(FX.hitstop, (big ? 0.15 : 0.085) * K); FX.shake += (big ? 24 : 15) * K; FX.zoomKick = -0.1 * K; FX.boostVis = 1;
    if (big && K) { FX.slowT = 0.22; FX.slowScale = 0.4; }
    flash(big ? oc : '#ffffff', 0.3 * K + 0.08);
    banner(big ? o.name + ' 격파!!' : 'CRASH!', big ? (foe ? `추월전 ${e.iPassed + e.passedMe}번 · CRASH ${e.iHit}:${e.hitMe} — 맞수 격파` : 'BREAK · 완전 탈락') : o.name + (e.hitMe ? ' 에게 되갚았다!' : ' ♥−1'), big ? oc : '#ffd84a', big ? 1.6 : 1);
    sfx('crash', 1); sfx('pierce', 0.9); if (big) sfx('shatter', 1);
  } else {
    FX.hitstop = Math.max(FX.hitstop, (big ? 0.15 : 0.07) * K); FX.shake += (big ? 26 : 17) * K; FX.zoomKick = 0.06 * K;
    flash('#ff3b5c', 0.35 * K + 0.1);
    if (!big) banner('HIT! ♥−1', w.name + (foe ? ' — 또 너냐!' : ' 에게 맞았다'), oc, 1.1);
    sfx('crash', 0.9); sfx('hurt', 1); if (big) sfx('shatter', 1);
  }
});
// 나와의 추월: 같은 상대와 반복될수록 이름을 남긴다
const passSaid = new Map();
Bus.on('pass', (a, b, n) => {
  if (!a.isPlayer && !b.isPlayer || b.state !== 'race') return;
  const o = a.isPlayer ? b : a, t = View.time, last = passSaid.get(o.id) || -9;
  if (n < 2 || t - last < 2.5) return;
  passSaid.set(o.id, t); if (passSaid.size > 60) passSaid.clear();
  callout(o.x, o.y - R * 4, (a.isPlayer ? '▲ ' : '▼ ') + o.name + (n >= 3 ? ' ×' + n : ''), hsl(o.hue, 72), n >= 4 ? 30 : 24, 1);
  sfx('pass', a.isPlayer);
});
Bus.on('finish', (r, pos, q) => {
  if (r.isPlayer) return;                            // 플레이어 통과 연출은 final.js
  if (q) { const v = vol(r.x, r.y); if (v > 0) { callout(r.x, r.y - R * 3.2, ordinal(pos).toUpperCase(), hsl(r.hue, 80), 26, 1); burst(r.x, r.y, 14, { min: 200, max: 800, cols: [hsl(r.hue, 70), '#fff'], type: 'star', size: 8, life: 0.7, vx: r.vx * 0.5 }); sfx('finishOther', v); } }
  else tick(r.name + ' OUT · ' + ordinal(pos), '#ff8aa0');
});
Bus.on('roundEnd', (f, result) => { const me = result.find(x => x.isPlayer); FX.roundCard = { t: FX.fin ? FX.fin.t - 3.1 : 0, idx: f.idx, result }; });
Bus.on('spawn', r => {
  tick(r.back ? r.name + ' 복귀!' : 'NEW · ' + r.name, hsl(r.hue, 75));
  const v = vol(r.x, r.y);
  if (v > 0) { wave(r.x, r.y, hsl(r.hue, 70), 900, 8); callout(r.x, r.y - R * 3, r.back ? 'BACK' : 'NEW', '#fff', 20, 1.2); sfx('spawn', v * 0.6); }
});
Bus.on('role', (r, k) => { if (CFG.debug) tick(k + ' → ' + r.name, ROLE_COL[k]); });   // 역할은 디버그에서만 공개
LAB.FX = FX;
