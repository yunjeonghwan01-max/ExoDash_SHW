'use strict';
// =====================================================================
//  화면 · 카메라 · 월드 그리기 (전시판 하늘/산/트랙/구체 표현을 다중 레이서용으로 옮김)
// =====================================================================
const canvas = document.getElementById('game');
let ctx = canvas.getContext('2d');
let W = 0, H = 0, DPR = 1, FW = 0, FH = 0, safeOn = false;
const SAFE = { l: 0, t: 0, r: 0, b: 0 };
const safeProbe = document.createElement('div');
safeProbe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
  'padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
document.body.appendChild(safeProbe);
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  const vv = window.visualViewport;
  W = Math.max(320, Math.round(vv ? Math.min(window.innerWidth, vv.width) : window.innerWidth));
  H = Math.max(240, Math.round(vv ? Math.min(window.innerHeight, vv.height) : window.innerHeight));
  FW = W; FH = H;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  const cs = getComputedStyle(safeProbe);
  SAFE.t = parseFloat(cs.paddingTop) || 0; SAFE.r = parseFloat(cs.paddingRight) || 0;
  SAFE.b = parseFloat(cs.paddingBottom) || 0; SAFE.l = parseFloat(cs.paddingLeft) || 0;
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 250));
if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
resize();
function withSafe(fn) {
  ctx.save(); ctx.translate(SAFE.l, SAFE.t);
  W = FW - SAFE.l - SAFE.r; H = FH - SAFE.t - SAFE.b; safeOn = true;
  try { fn(); } finally { safeOn = false; W = FW; H = FH; ctx.restore(); }
}

const STREAMS = (() => {
  const out = [];
  for (const c of [0.16, 0.42, 0.78, 1.25, 1.85]) {
    const pts = []; let y0 = 0;
    for (let x = 3.4; x >= -5.5; x -= 0.12) {
      let lo = 0.0001, hi = c + 3;
      for (let k = 0; k < 32; k++) { const m = (lo + hi) / 2; if (m - m / (x * x + m * m) - c > 0) hi = m; else lo = m; }
      let y = (lo + hi) / 2;
      if (x >= 0) y0 = y; else y = lerp(y, y0, clamp(-x / 2, 0, 1) * 0.75);
      pts.push(x, y);
    }
    out.push(pts);
  }
  return out;
})();
const STARS = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random() * 0.65, s: rand(0.6, 2.2), tw: rand(0, TAU) }));
const LINES = Array.from({ length: 60 }, () => ({ x: rand(-1.5, 1.5), y: rand(-1, 1), len: rand(0.08, 0.35), w: rand(1, 3.2), sp: rand(0.6, 1.5) }));
const SKY_HUE = 250;

// ---------------- 카메라 ----------------
const View = {
  cam: { x: 0, y: 0, zoom: 1, lead: 300, rot: 0 }, time: 0, bgOff: [0, 0, 0, 0, 0], bgRefY: 0, lastCamX: 0, lineAng: 0, focus: null,
  baseZoom() { return Math.min(H / 820, W / 1350); },
  eff() { return this.cam.zoom * (1 + FX.zoomKick); },
  bounds(margin = 60) {
    const z = this.eff(), hw = (W / 2) / z, hh = (H / 2) / z, cam = this.cam;
    const c = Math.abs(Math.cos(cam.rot)), s = Math.abs(Math.sin(cam.rot));
    const ew = hw * c + hh * s, eh = hw * s + hh * c;
    return { l: cam.x - ew - margin, r: cam.x + ew + margin, t: cam.y - eh - margin, b: cam.y + eh + margin };
  },
  visible(x, y, m = 120) { const b = this.bounds(m); return x > b.l && x < b.r && y > b.t && y < b.b; },
  toScreen(x, y) {
    const z = this.eff(), cam = this.cam, dx = (x - cam.x) * z, dy = (y - cam.y) * z;
    const c = Math.cos(cam.rot), s = Math.sin(cam.rot);
    const ox = safeOn ? SAFE.l : 0, oy = safeOn ? SAFE.t : 0;
    return { x: FW / 2 + dx * c - dy * s - ox, y: FH / 2 + dx * s + dy * c - oy };
  },
  reset(r) {
    this.cam.x = r.x + 300; this.cam.y = r.y; this.cam.zoom = this.baseZoom(); this.cam.lead = 300; this.cam.rot = 0;
    this.lastCamX = this.cam.x; this.bgRefY = this.cam.y;
  },
  update(dt, race) {
    const p = race.player;
    const f = p.alive || race.overT < 1.2 ? p : (race.ranked && race.ranked[0]) || p;
    this.focus = f;
    const cam = this.cam, sp = f.speed;
    let zt = this.baseZoom() * lerp(1.1, 0.66, clamp((sp - 250) / 3000, 0, 1));
    // 가까운 경쟁자가 화면 밖에 걸리면 조금 줌아웃 (최대 22%)
    let need = 0;
    for (const o of race.racers) {
      if (!o.alive || o === f) continue;
      const dx = o.x - f.x;
      if (dx > -1100 && dx < 1500) need = Math.max(need, Math.abs(dx - cam.lead * 0.5) + 160);
    }
    if (need > 0) zt = Math.max(zt * 0.78, Math.min(zt, (W / 2) / need));
    cam.zoom += (zt - cam.zoom) * Math.min(1, dt * 2.2);
    const z = cam.zoom;
    const leadT = race.look != null ? race.look : clamp(f.vx * 0.3, -150, 700) * (f.alive ? 1 : 0) + (W / z) * 0.06;
    cam.lead += (leadT - cam.lead) * Math.min(1, dt * 2.5);
    cam.x = f.x + cam.lead;
    const ty = f.y - (H / z) * (f.env.lift ? 0.3 : 0.06) + clamp(f.vy * 0.14, -200, 260);   // SKY 상승: 하늘이 보이게 올려다본다
    cam.y += (ty - cam.y) * Math.min(1, dt * 5);
    const lim = (H / z) * 0.34;
    if (f.y - cam.y > lim) cam.y = f.y - lim;
    if (cam.y - f.y > lim) cam.y = f.y + lim;
    const rt = clamp(Math.atan2(f.vy, Math.max(200, f.vx)) * 0.1, -0.09, 0.09);
    cam.rot += (rt - cam.rot) * Math.min(1, dt * 3);
    this.bgRefY += (cam.y - this.bgRefY) * Math.min(1, dt * 0.6);
    const dx = cam.x - this.lastCamX; this.lastCamX = cam.x;
    const fs = [0.05, 0.12, 0.25, 0.42, 0.7];
    for (let i = 0; i < 5; i++) this.bgOff[i] += dx * z * fs[i];
    const ta = Math.atan2(f.vy, Math.max(f.vx, 50));
    this.lineAng += (ta - this.lineAng) * Math.min(1, dt * 6);
    const sn = clamp((sp - 500) / 2500, 0, 1.4) + FX.boostVis * 0.6;
    for (const l of LINES) { l.x -= dt * (0.4 + sn * 4.2) * l.sp; if (l.x < -1.6) { l.x = 1.5 + rand(0, 0.4); l.y = rand(-1, 1); l.len = rand(0.08, 0.35); } }
  },
};

// ---------------- 배경 ----------------
function drawSky(hue) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  blendLook(skyOf, hue).forEach((c, i) => g.addColorStop([0, 0.55, 1][i], css(c)));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff';
  for (const s of STARS) {
    const x = ((s.x * W - View.bgOff[0] * 0.3) % W + W) % W;
    ctx.globalAlpha = 0.3 + 0.6 * Math.abs(Math.sin(View.time * 2 + s.tw));
    ctx.fillRect(x, s.y * H, s.s + 0.6, s.s + 0.6);
  }
  ctx.globalAlpha = 1;
  const sr = Math.min(W, H) * 0.2, sx = W * 0.72, sy = H * 0.38 - (View.cam.y - View.bgRefY) * 0.02;
  const sg = ctx.createLinearGradient(0, sy - sr, 0, sy + sr);
  sg.addColorStop(0, '#fff6a8'); sg.addColorStop(0.5, '#ffb38a'); sg.addColorStop(1, `hsl(${(hue + 320) % 360},90%,76%)`);
  ctx.save(); ctx.beginPath(); ctx.rect(sx - sr, sy - sr, sr * 2, sr);
  for (let yy = sy; yy < sy + sr; yy += 22) { const hg = 22 - ((yy - sy) / sr) * 14; ctx.rect(sx - sr, yy + (22 - hg), sr * 2, hg); }
  ctx.clip(); ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, TAU); ctx.fill(); ctx.restore();
}
function ridge(x, seed) { return Math.sin(x * 0.0021 + seed) * 0.5 + Math.sin(x * 0.0053 + seed * 2.3) * 0.3 + Math.sin(x * 0.013 + seed * 4.1) * 0.2; }
function drawParallax(hue) {
  const vOff = (View.cam.y - View.bgRefY) * View.eff();
  const layers = [{ i: 0, base: 0.58, amp: 0.2, seed: 1.3, l: 82, hs: 20 }, { i: 1, base: 0.67, amp: 0.16, seed: 4.1, l: 76, hs: 70 }, { i: 2, base: 0.77, amp: 0.12, seed: 7.7, l: 70, hs: 130 }];
  for (const L of layers) {
    const f = [0.05, 0.12, 0.25][L.i], yo = -vOff * f * 0.7;
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let sx = 0; sx <= W + 24; sx += 24) ctx.lineTo(sx, H * L.base + ridge(sx + View.bgOff[L.i], L.seed) * H * L.amp + yo);
    ctx.lineTo(W, H); ctx.closePath();
    ctx.fillStyle = css(blendLook(farOf, hue, L.i)); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2; ctx.stroke();
  }
}

// ---------------- 트랙 ----------------
function drawTerrain(T, vb, hue, world) {          // world: 바이옴이 켜져 있으면 위치마다 다른 색
  const ys = T.ys, lo = T.offset;
  const i0 = Math.max(lo, Math.floor(vb.l / STEP) - 1), i1 = Math.min(lo + ys.length - 1, Math.ceil(vb.r / STEP) + 1);
  if (i1 <= i0) return;
  const surf = new Path2D();
  let minY = 1e9, maxY = -1e9;
  surf.moveTo(i0 * STEP, ys[i0 - lo]);
  for (let i = i0 + 1; i <= i1; i++) { const y = ys[i - lo]; surf.lineTo(i * STEP, y); if (y < minY) minY = y; if (y > maxY) maxY = y; }
  const bottom = Math.max(vb.b, maxY) + 600;
  const gh = (hue + 275) % 360;
  const fill = new Path2D(surf);
  fill.lineTo(i1 * STEP, bottom); fill.lineTo(i0 * STEP, bottom); fill.closePath();
  const gr = ctx.createLinearGradient(vb.l, 0, vb.r, 0);
  for (let k = 0; k <= 6; k++) { const x = vb.l + (vb.r - vb.l) * k / 6; gr.addColorStop(k / 6, `hsl(${(gh + Math.sin(x * 0.0015) * 20 + 360) % 360},55%,${72 + Math.sin(x * 0.0021) * 4}%)`); }
  const B = world.env;
  ctx.fillStyle = B ? groundGrad(world, vb, 'top') : gr; ctx.fill(fill);
  if (B) { const d = ctx.createLinearGradient(0, minY, 0, Math.max(minY + 700, Math.min(bottom, vb.b))), c = BIOME_LOOK[B.zoneAt((vb.l + vb.r) / 2).biome].low; d.addColorStop(0, css(c, 0)); d.addColorStop(1, css(c, 0.95)); ctx.fillStyle = d; ctx.fill(fill); }
  ctx.save(); ctx.clip(fill);
  ctx.fillStyle = B ? 'rgba(255,255,255,0.13)' : 'rgba(255,255,255,0.2)';
  const sw = 180, k0 = Math.floor((vb.l - 600) / sw), k1 = Math.ceil(vb.r / sw);
  ctx.beginPath();
  for (let k = k0; k <= k1; k += 2) { const x = k * sw; ctx.moveTo(x, minY - 60); ctx.lineTo(x + 80, minY - 60); ctx.lineTo(x + 80 - 600, bottom); ctx.lineTo(x - 600, bottom); ctx.closePath(); }
  ctx.fill();
  ctx.lineJoin = 'round';
  ctx.translate(0, 34); ctx.strokeStyle = B ? 'rgba(255,255,255,0.32)' : `hsla(${gh},70%,90%,0.6)`; ctx.lineWidth = 20; ctx.stroke(surf);
  ctx.translate(0, 44); ctx.strokeStyle = B ? groundGrad(world, vb, 'low', 0.4) : `hsla(${gh},45%,55%,0.3)`; ctx.lineWidth = 12; ctx.stroke(surf);
  ctx.restore();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = B ? groundGrad(world, vb, 'edge', 0.25) : `hsla(${gh},80%,70%,0.25)`; ctx.lineWidth = 30; ctx.stroke(surf);
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = B ? groundGrad(world, vb, 'edge') : `hsl(${gh},60%,48%)`; ctx.lineWidth = 9; ctx.stroke(surf);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke(surf);
  const ps = 240, p0 = Math.floor(vb.l / ps), p1 = Math.ceil(vb.r / ps);
  for (let k = p0; k <= p1; k++) {
    const x = k * ps;
    if (Math.abs(T.slopeAt(x)) > 1.5) continue;
    const y = T.heightAt(x), c = k % 2 ? '#ffffff' : '#ffd84a';
    ctx.strokeStyle = c; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x, y - 2); ctx.lineTo(x, y - 40); ctx.stroke();
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y - 44, 7, 0, TAU); ctx.fill();
  }
}
// 발판: 멀리서도 보이게 높이 세운다. 색뿐 아니라 화살표 방향 · 표지판으로도 구분된다
const PAD_LOOK = {
  speed: { col: '#00d9ff', arrow: '#ffffff', glow: '0,217,255', label: '▶▶ BOOST', dir: 1 },
  slow: { col: '#ff1430', arrow: '#ffe600', glow: '255,20,48', label: '◀ SLOW', dir: -1 },
  jump: { col: '#ff2bd6', arrow: '#ffffff', glow: '255,43,214', label: 'JUMP', dir: 0 },
};
function drawPads(world, vb, playerId) {
  const T = world.terrain, INK = '#12042a';
  for (const pd of world.pads) {
    if (pd.x2 < vb.l - 260 || pd.x1 > vb.r + 260) continue;
    if (pd.type === 'slow' && !CFG.gimCity) continue;
    const L = PAD_LOOK[pd.type], used = pd.used.has(playerId), a = used ? 0.4 : 1, up = 120;
    const edge = (off, rev) => { const N = Math.max(1, Math.ceil((pd.x2 - pd.x1) / STEP)); for (let i = 0; i <= N; i++) { const x = lerp(pd.x1, pd.x2, (rev ? N - i : i) / N); ctx.lineTo(x, T.heightAt(x) - off); } };
    ctx.save(); ctx.globalAlpha = a; ctx.lineCap = ctx.lineJoin = 'round';
    // 위로 솟는 빛의 벽
    const yt = Math.min(T.heightAt(pd.x1), T.heightAt(pd.x2)), yb = Math.max(T.heightAt(pd.x1), T.heightAt(pd.x2)), g = ctx.createLinearGradient(0, yb, 0, yt - up);
    g.addColorStop(0, `rgba(${L.glow},0.75)`); g.addColorStop(1, `rgba(${L.glow},0)`);
    ctx.fillStyle = g; ctx.beginPath(); edge(up); edge(0, true); ctx.fill();
    // 두꺼운 판
    ctx.beginPath(); edge(22); edge(-10, true); ctx.closePath(); ctx.strokeStyle = INK; ctx.lineWidth = 10; ctx.stroke(); ctx.fillStyle = L.col; ctx.fill();
    ctx.beginPath(); edge(19); ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.stroke();
    // 큰 화살표 (감속은 거꾸로 흐른다)
    const gap = 90, sh = L.dir * ((View.time * (L.dir > 0 ? 300 : 90)) % gap);
    ctx.beginPath();
    for (let x = pd.x1 + 45 + sh; x < pd.x2 - 14; x += gap) {
      if (x < pd.x1 + 18) continue;
      const y = T.heightAt(x) - 58, s = T.slopeAt(x) * 20, d = (L.dir || 0) * 20;
      if (L.dir) { ctx.moveTo(x - d, y - 28 - s * L.dir); ctx.lineTo(x + d, y + s * L.dir); ctx.lineTo(x - d, y + 28 - s * L.dir); }
      else { ctx.moveTo(x - 24, y + 16); ctx.lineTo(x, y - 16); ctx.lineTo(x + 24, y + 16); }
    }
    ctx.strokeStyle = INK; ctx.lineWidth = 24; ctx.stroke(); ctx.strokeStyle = L.arrow; ctx.lineWidth = 13; ctx.stroke();
    // 표지판
    const sx = (pd.x1 + pd.x2) / 2, sy = T.heightAt(sx) - 182 + Math.sin(View.time * 6) * 5;
    ctx.font = `34px ${F_NUM}`; ctx.textAlign = 'center'; const w = ctx.measureText(L.label).width + 36;
    ctx.fillStyle = L.col; ctx.strokeStyle = INK; ctx.lineWidth = 8; rrect(sx - w / 2, sy - 36, w, 50, 14); ctx.stroke(); ctx.fill();
    ctx.lineWidth = 7; ctx.strokeText(L.label, sx, sy); ctx.fillStyle = L.arrow; ctx.fillText(L.label, sx, sy);
    // 감속 발판 앞: 여기서 뛰면 넘는다
    if (pd.type === 'slow' && !used && CFG.manualJump) {
      const jx = pd.x1 - 170, jy = T.heightAt(jx), b = Math.abs(Math.sin(View.time * 5)) * 16;
      ctx.beginPath(); ctx.moveTo(jx, jy - 26 - b); ctx.lineTo(jx, jy - 92 - b); ctx.moveTo(jx - 26, jy - 66 - b); ctx.lineTo(jx, jy - 94 - b); ctx.lineTo(jx + 26, jy - 66 - b);
      ctx.strokeStyle = INK; ctx.lineWidth = 22; ctx.stroke(); ctx.strokeStyle = '#3dff7a'; ctx.lineWidth = 12; ctx.stroke();
      ctx.font = `30px ${F_KR}`; ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.strokeText('점프!', jx, jy - 118 - b); ctx.fillStyle = '#3dff7a'; ctx.fillText('점프!', jx, jy - 118 - b);
    }
    ctx.restore();
  }
}
function drawSigns(world, vb) {
  const T = world.terrain;
  for (const s of world.signs) {
    if (s.x < vb.l - 100 || s.x > vb.r + 100) continue;
    const y = T.heightAt(s.x);
    ctx.save();
    ctx.strokeStyle = '#1a0630'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(s.x, y); ctx.lineTo(s.x, y - 120); ctx.stroke();
    ctx.fillStyle = '#1a0630'; ctx.fillRect(s.x - 56, y - 170, 112, 52);
    ctx.fillStyle = '#ffd84a'; ctx.fillRect(s.x - 50, y - 164, 100, 40);
    ctx.font = `28px ${F_NUM}`; ctx.textAlign = 'center'; ctx.fillStyle = '#1a0630'; ctx.fillText(s.text, s.x, y - 133);
    ctx.restore();
  }
}
// 결승선 게이트: 체커 기둥 + 현수막 + 지면 체커
function drawFinish(world, vb, race) {
  const T = world.terrain;
  for (const f of world.finishes) {
    if (f.x < vb.l - 400 || f.x > vb.r + 400) continue;
    const y = T.heightAt(f.x), Hh = 520, a = f.resolved ? 0.45 : 1;
    ctx.save(); ctx.globalAlpha = a;
    // 지면 체커 띠
    const sq = 22;
    for (let i = -3; i < 3; i++) for (let j = 0; j < 2; j++) {
      ctx.fillStyle = (i + j) % 2 ? '#111' : '#fff';
      const x = f.x + i * sq; ctx.fillRect(x, T.heightAt(x) - 6 + j * sq - 4, sq, sq);
    }
    // 빛 기둥
    const lg = ctx.createLinearGradient(f.x - 60, 0, f.x + 60, 0);
    lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, f.resolved ? 'rgba(255,255,255,0.18)' : 'rgba(255,240,140,0.45)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = lg; ctx.fillRect(f.x - 60, y - Hh, 120, Hh);
    // 기둥
    for (let k = 0; k < Hh; k += 26) { ctx.fillStyle = (k / 26) % 2 ? '#111' : '#fff'; ctx.fillRect(f.x - 9, y - k - 26, 18, 26); }
    ctx.strokeStyle = '#1a0630'; ctx.lineWidth = 4; ctx.strokeRect(f.x - 9, y - Hh, 18, Hh);
    // 현수막
    const bw = 300, bh = 70, by = y - Hh - bh;
    ctx.fillStyle = '#1a0630'; ctx.fillRect(f.x - bw / 2 - 6, by - 6, bw + 12, bh + 12);
    for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) { ctx.fillStyle = (i + j) % 2 ? '#111' : '#fff'; ctx.fillRect(f.x - bw / 2 + i * bw / 12, by + j * 12, bw / 12, 12); }
    ctx.fillStyle = '#ff2bd6'; ctx.fillRect(f.x - bw / 2, by + 24, bw, bh - 24);
    ctx.font = `30px ${F_NUM}`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
    ctx.fillText(f.label || f.resolved ? f.label || 'ROUND ' + (f.idx + 1) + ' ✔' : 'FINISH · R' + (f.idx + 1), f.x, by + 60);
    // 통과 순서 표시
    if (f.order.length && !f.resolved) {
      ctx.font = `22px ${F_NUM}`;
      f.order.slice(0, 6).forEach((o, i) => {
        const ox = f.x - bw / 2 + 24 + i * 50, oy = by - 26;
        ctx.fillStyle = `hsl(${o.hue},85%,50%)`; ctx.beginPath(); ctx.arc(ox, oy, 16, 0, TAU); ctx.fill();
        ctx.strokeStyle = o.isPlayer ? '#fff' : '#1a0630'; ctx.lineWidth = o.isPlayer ? 5 : 3; ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.fillText(String(i + 1), ox, oy + 8);
      });
    }
    ctx.restore();
  }
}

// ---------------- 구체 ----------------
const coreSpk = sp => clamp((sp - 300) / 3200, 0, 1);
function racerCracks(r) {
  if (r._cracks) return r._cracks;
  const rng = mulberry32(r.id * 7919);
  const sets = [];
  for (let s = 0; s < 6; s++) {
    const a = rng() * TAU, pts = [[Math.cos(a) * R * 0.95, Math.sin(a) * R * 0.95]];
    let x = pts[0][0], y = pts[0][1], ang = a + Math.PI + rng.range(-0.5, 0.5);
    for (let k = 0; k < 4; k++) { const l = R * rng.range(0.22, 0.38); ang += rng.range(-0.7, 0.7); x += Math.cos(ang) * l; y += Math.sin(ang) * l; pts.push([x, y]); }
    sets.push(pts);
  }
  return (r._cracks = sets);
}
function racerVisual(r) {
  // 탈선: 트랙 바깥(뒤쪽 레인)으로 튕겨 나간 것처럼 작고 흐리게, 복귀하며 원래대로
  let alpha = 1, scale = 1, lift = 0;
  if (r.state === 'derail') { const k = 1 - r.derailT / Math.max(0.01, CFG.derailT); scale = 0.78; alpha = 0.55; lift = -Math.sin(Math.min(1, k) * Math.PI) * 26 - 10; }
  else if (r.state === 'recover') { const k = 1 - r.recoverT / 0.7; scale = lerp(0.78, 1, k); alpha = lerp(0.55, 1, k); lift = -10 * (1 - k); }
  else if (r.state === 'out') { alpha = clamp(1 - r.outT / 1.4, 0, 1); scale = 1 + r.outT * 0.4; }
  if (r.fx.stealth) alpha *= r.isPlayer ? 0.4 : 0.26;
  if (r.ghostT > 0) alpha *= 0.5 + 0.12 * Math.sin(View.time * 20);
  else if (r.invT > 0 && r.state === 'race') alpha *= Math.sin(View.time * 28) > 0 ? 0.95 : 0.45;
  return { alpha, scale, lift };
}
function ballPath(r, sc, lift, T) {
  const n = r.jelly.n, pts = new Array(n * 2);
  for (let i = 0; i < n; i++) {
    const rr = R * sc * (1 + (r.jelly.r[i] - 1) * 0.5);
    const x = r.x + r.jelly.cs[i] * rr;
    let y = r.y + lift + r.jelly.sn[i] * rr;
    if (r.grounded && r.state === 'race') { const gh = T.heightAt(x) - 1; if (y > gh) y = gh; }
    pts[i * 2] = x; pts[i * 2 + 1] = y;
  }
  const path = new Path2D();
  path.moveTo((pts[(n - 1) * 2] + pts[0]) / 2, (pts[(n - 1) * 2 + 1] + pts[1]) / 2);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; path.quadraticCurveTo(pts[i * 2], pts[i * 2 + 1], (pts[i * 2] + pts[j * 2]) / 2, (pts[i * 2 + 1] + pts[j * 2 + 1]) / 2); }
  return path;
}
function drawTrail(r) {
  const t = r.trail, n = t.length / 2;
  if (n < 2 || r.state === 'out') return;
  const sp = r.speed, spk = coreSpk(sp);
  // 밝은 배경에서 'lighter'로 겹치면 무슨 색이든 하얗게 타므로 일반 합성으로 구체 색을 그대로 칠한다
  // (선 끝이 둥글면 겹친 자리마다 구슬처럼 얼룩져서 butt)
  ctx.save(); ctx.lineCap = 'butt';
  const a = clamp((sp - 200) / 1400, 0.15, 1) * (r.state === 'race' ? 1 : 0.4), wMul = r.isPlayer ? 1 : 0.75;
  for (let i = 1; i < n; i++) {
    const k = i / n;
    ctx.strokeStyle = `hsla(${r.hue},95%,56%,${k * 0.85 * a})`;
    ctx.lineWidth = R * (1.3 + 0.7 * spk) * k * wMul;
    ctx.beginPath(); ctx.moveTo(t[(i - 1) * 2], t[(i - 1) * 2 + 1]); ctx.lineTo(t[i * 2], t[i * 2 + 1]); ctx.stroke();
  }
  // ⚡ 강화 상태: 불꽃 잔상
  if (r.boostT > 0) {
    const cols = ['rgba(255,170,30,0.75)', 'rgba(255,110,30,0.55)', 'rgba(255,200,60,0.4)'];
    [4, 8, 13].forEach((j, idx) => { if (j >= n) return; const i = n - 1 - j; ctx.fillStyle = cols[idx]; ctx.beginPath(); ctx.arc(t[i * 2], t[i * 2 + 1], R * (0.5 - idx * 0.1), 0, TAU); ctx.fill(); });
  }
  ctx.restore();
}
function drawWind(r) {
  const sp = r.speed, a = clamp((sp - 600) / 1500, 0, 1);
  if (a <= 0.01) return;
  ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(Math.atan2(r.vy, r.vx));
  const S = R * 1.15;
  ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.setLineDash([24, 30]);
  ctx.lineDashOffset = -((View.time * sp * 0.4) % 54);
  STREAMS.forEach((pts, i) => {
    ctx.strokeStyle = `rgba(220,245,255,${a * (0.55 - i * 0.09)})`; ctx.lineWidth = 2.8 - i * 0.35;
    for (const sg of [1, -1]) { ctx.beginPath(); for (let k = 0; k < pts.length; k += 2) { const x = pts[k] * S, y = pts[k + 1] * S * sg; k === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke(); }
  });
  ctx.setLineDash([]); ctx.restore();
}
// 슬립스트림: 앞차가 만든 공기 흐름에 올라탄 표시 — 공 주변을 감싸며 뒤로 흐르는 선
function drawSlip(r) {
  const k = r.slip, t = View.time * 9;
  ctx.save();
  ctx.strokeStyle = r.isPlayer ? '#bff8ff' : '#ffffff';
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const ph = (t + i * 0.37) % 1, off = (i % 2 ? 1 : -1) * R * (0.75 + 0.25 * (i >> 1));
    const x1 = r.x + R * 1.6 - ph * R * 5, len = R * (1.4 + 1.6 * k);
    ctx.globalAlpha = k * (r.isPlayer ? 0.75 : 0.4) * Math.sin(ph * Math.PI);
    ctx.lineWidth = r.isPlayer ? 3 : 2;
    ctx.beginPath(); ctx.moveTo(x1, r.y + off); ctx.lineTo(x1 - len, r.y + off * 1.15); ctx.stroke();
  }
  ctx.restore();
}

// 이스터에그: 1등은 왕관, 꼴찌는 고양이 귀 (나도 AI도). 엎치락뒤치락할 때 깜빡이지 않게 0.25초 유지된 순위만 반영
const Hat = { crown: null, ears: null, next: {}, at: {} };
// 캐릭터 · 코인 그림 모듈 (art/racer.js). 없거나 · 오류가 났거나 · OFF면 아래 기존 그림을 쓴다
const RA = window.installRacerArt ? window.installRacerArt(Bus) : null;
const RAon = () => !!(RA && RA.enabled && CFG.racerArt);
function updateHats(race) {
  const L = race.ranked, on = race.time > 3 && L.length > 1, want = { crown: on ? L[0] : null, ears: on ? L[L.length - 1] : null };
  for (const k of ['crown', 'ears']) {
    if (Hat.next[k] !== want[k]) { Hat.next[k] = want[k]; Hat.at[k] = race.time; }
    if (!Hat[k] || !L.includes(Hat[k]) || !on || race.time - Hat.at[k] > 0.25) Hat[k] = want[k];
  }
}
function hatScale() { return clamp(0.75 / View.eff(), 1, 1.15); }
function hatH(r) { return r.alive && (r === Hat.crown || r === Hat.ears) ? 28 * hatScale() : 0; }
// 고양이: 귀와 꼬리는 몸통 뒤(몸에서 자라난 것처럼), 수염은 몸통 앞
function drawCatBack(r, cx, cy, rr) {
  if (r !== Hat.ears || !hatH(r)) return;
  const s = hatScale() * rr / R, t = View.time;
  ctx.save(); ctx.translate(cx, cy); ctx.lineJoin = ctx.lineCap = 'round';
  // 살랑거리는 꼬리
  const w = Math.sin(t * 4) * 7;
  ctx.beginPath(); ctx.moveTo(-rr * 0.7, rr * 0.45); ctx.bezierCurveTo(-rr - 16 * s, rr * 0.7, -rr - 20 * s + w, -4 * s, -rr - 11 * s + w * 1.5, -20 * s);
  ctx.strokeStyle = '#1a0630'; ctx.lineWidth = 12 * s; ctx.stroke(); ctx.strokeStyle = `hsl(${r.hue},88%,52%)`; ctx.lineWidth = 7 * s; ctx.stroke();
  for (const sx of [-1, 1]) {
    const twitch = Math.max(0, Math.sin(t * 2.6 + sx * 1.3)) ** 16 * 0.3; // 가끔 쫑긋
    ctx.save(); ctx.scale(sx, 1); ctx.rotate(0.6 + twitch); ctx.translate(0, -rr + 9 * s); ctx.scale(s, s);
    const g = ctx.createLinearGradient(-12, -30, 12, 4); g.addColorStop(0, `hsl(${r.hue},100%,74%)`); g.addColorStop(1, `hsl(${r.hue},85%,42%)`);
    ctx.beginPath(); ctx.moveTo(-15, 4); ctx.bezierCurveTo(-15, -12, -8, -26, -1, -33); ctx.quadraticCurveTo(2, -36, 4, -32); ctx.bezierCurveTo(11, -22, 15, -10, 14, 4); ctx.closePath();
    ctx.strokeStyle = '#1a0630'; ctx.lineWidth = 5; ctx.stroke(); ctx.fillStyle = g; ctx.fill();
    const p = ctx.createLinearGradient(0, -26, 0, 2); p.addColorStop(0, '#ff8fc0'); p.addColorStop(1, '#ffe3ef');
    ctx.beginPath(); ctx.moveTo(-8, 4); ctx.bezierCurveTo(-8, -8, -4, -18, 1, -25); ctx.bezierCurveTo(7, -17, 9, -8, 8, 4); ctx.closePath(); ctx.fillStyle = p; ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}
function drawHat(r, cx, cy, rr) {
  if (!hatH(r)) return;
  const s = hatScale() * rr / R, t = View.time;
  ctx.save(); ctx.lineJoin = ctx.lineCap = 'round';
  if (r === Hat.ears && r !== Hat.crown) {
    ctx.translate(cx, cy + rr * 0.3); ctx.scale(s, s);
    for (const [c, lw] of [['#1a0630', 4.5], ['#fff', 2]]) {
      ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath();
      for (const sx of [-1, 1]) for (const k of [-1, 1]) { ctx.moveTo(sx * 17, k * 3); ctx.quadraticCurveTo(sx * 27, k * 4, sx * 36, k * 9 - 2 + Math.sin(t * 7 + k) * 1.2); }
      ctx.stroke();
    }
    ctx.restore(); return;
  }
  ctx.translate(cx, cy - rr + 5); ctx.rotate(0.1 + Math.sin(t * 4) * 0.05); ctx.scale(s * 1.08, s * 1.08);
  const tips = [[-27, -20], [-14, -27], [0, -33], [14, -27], [27, -20]], dips = [[-19, -10], [-7, -13], [7, -13], [19, -10]];
  // 뒤쪽 테 (안쪽이 보이는 왕관)
  ctx.fillStyle = '#9c5a00'; ctx.strokeStyle = '#1a0630'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(0, -11, 20, 6, 0, 0, TAU); ctx.stroke(); ctx.fill();
  const g = ctx.createLinearGradient(-24, 0, 24, 0); g.addColorStop(0, '#f29a00'); g.addColorStop(0.3, '#fff2a0'); g.addColorStop(0.5, '#ffd02a'); g.addColorStop(1, '#e07c00');
  ctx.beginPath(); ctx.moveTo(-21, 0); tips.forEach((p, i) => { ctx.lineTo(p[0], p[1]); if (dips[i]) ctx.lineTo(dips[i][0], dips[i][1]); }); ctx.lineTo(21, 0); ctx.quadraticCurveTo(0, 10, -21, 0); ctx.closePath();
  ctx.lineWidth = 5; ctx.stroke(); ctx.fillStyle = g; ctx.fill();
  // 아래 띠 + 보석
  ctx.beginPath(); ctx.moveTo(-21, -6); ctx.quadraticCurveTo(0, 4, 21, -6); ctx.strokeStyle = '#b86400'; ctx.lineWidth = 1.8; ctx.stroke();
  const gem = (x, y, q, c) => { ctx.fillStyle = c; ctx.strokeStyle = '#1a0630'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y - q); ctx.lineTo(x + q * 0.85, y); ctx.lineTo(x, y + q); ctx.lineTo(x - q * 0.85, y); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(x - q * 0.25, y - q * 0.3, q * 0.22, 0, TAU); ctx.fill(); };
  gem(-12, -5, 4.5, '#27c7ff'); gem(0, -6, 7, '#ff2f6e'); gem(12, -5, 4.5, '#27c7ff');
  for (const [x, y] of tips) { ctx.fillStyle = '#fff3b0'; ctx.strokeStyle = '#1a0630'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(x, y, 3.6, 0, TAU); ctx.stroke(); ctx.fill(); }
  // 꼭짓점을 옮겨 다니는 반짝임
  const n = Math.floor(t * 1.4), k = Math.sin((t * 1.4 % 1) * Math.PI), q = tips[n * 2 % 5];
  ctx.translate(q[0], q[1]); ctx.rotate(t); ctx.fillStyle = '#fff'; ctx.beginPath(); for (let i = 0; i < 8; i++) { const d = (i % 2 ? 2.2 : 11) * k, an = i * Math.PI / 4; ctx.lineTo(Math.cos(an) * d, Math.sin(an) * d); } ctx.closePath(); ctx.fill();
  ctx.restore();
}
function drawRacer(r, race, focus, visible) {
  const T = race.world.terrain, vis = racerVisual(r);
  if (vis.alpha <= 0.01) return;
  const sp = r.speed, spk = coreSpk(sp), sp2 = spk * spk;
  const path = ballPath(r, vis.scale, vis.lift, T);
  const cx = r.x, cy = r.y + vis.lift, rr = R * vis.scale;
  const hue = r.hue, p = race.player;
  ctx.save();
  ctx.globalAlpha = vis.alpha;
  // 플레이어 바닥 표식 (겹쳐도 내 위치를 놓치지 않게)
  if (r.isPlayer && r.alive) {
    const gy = T.heightAt(r.x);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.ellipse(r.x, gy - 2, R * 1.5, 7, Math.atan(T.slopeAt(r.x)), 0, TAU); ctx.fill();
  }
  // 오라
  ctx.globalCompositeOperation = 'lighter';
  const ar = rr * (1.9 + spk * (r.isPlayer ? 1.6 : 0.9) + (r.boostT > 0 ? 0.6 : 0));
  const ag = ctx.createRadialGradient(cx, cy, rr * 0.6, cx, cy, ar);
  const auraHue = r.boostT > 0 ? 30 : hue;
  ag.addColorStop(0, `hsla(${auraHue},100%,60%,${(r.boostT > 0 ? 0.6 : 0.28) + 0.3 * sp2})`); ag.addColorStop(1, `hsla(${auraHue},100%,60%,0)`);
  ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(cx, cy, ar, 0, TAU); ctx.fill();
  if (r.boostT > 0) {
    ctx.strokeStyle = `rgba(255,170,40,${0.7 + 0.3 * Math.sin(View.time * 18)})`; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(cx, cy, rr * 1.38, 0, TAU); ctx.stroke();
  }
  // ⚡ 공격 가능 상태: 진행 방향 앞에 충격파 활 — 누가 위험한지 실루엣만으로 보인다
  if (r.boostT > 0 && r.state === 'race') {
    const va = Math.atan2(r.vy, r.vx), bk = Math.min(1, r.boostT * 2);
    ctx.lineCap = 'round';
    for (let i = 0; i < 2; i++) { ctx.strokeStyle = `rgba(255,${200 - i * 70},${90 - i * 40},${bk * (0.95 - i * 0.35)})`; ctx.lineWidth = (r.isPlayer ? 9 : 6) - i * 2; ctx.beginPath(); ctx.arc(cx - Math.cos(va) * i * 9, cy - Math.sin(va) * i * 9, rr * (1.75 + i * 0.28) + Math.sin(View.time * 30 + i) * 2, va - 0.75, va + 0.75); ctx.stroke(); }
  }
  ctx.globalCompositeOperation = 'source-over';
  const z = race.zoneOf(r);
  drawCatBack(r, cx, cy, rr);
  if (!RAon() || !RA.body(ctx, r, rr, path, vis.lift, visible, { biome: z ? z.biome : 'ORIGINAL', terrain: T })) {
  // 몸통 (셀 셰이딩)
  const flash = r.hitFlash;
  ctx.fillStyle = flash > 0 ? `hsl(${hue},40%,${34 + 50 * flash}%)` : `hsl(${hue},85%,34%)`; ctx.fill(path);
  ctx.save(); ctx.clip(path);
  ctx.fillStyle = `hsl(${hue},95%,58%)`; ctx.beginPath(); ctx.arc(cx - rr * 0.12, cy - rr * 0.12, rr * 0.92, 0, TAU); ctx.fill();
  const ringPh = r.rot * 0.8 + View.time * (1 + sp2 * 22);
  ctx.strokeStyle = `hsl(${hue},100%,88%)`; ctx.lineWidth = rr * 0.13;
  ctx.beginPath(); ctx.ellipse(cx, cy, rr * 0.78, rr * 0.78 * Math.max(0.08, Math.abs(Math.cos(ringPh))), r.rot * 0.25 + 0.5, 0, TAU); ctx.stroke();
  const core = rr * (0.26 + 0.26 * spk);
  ctx.fillStyle = `hsl(${hue},100%,${78 + 12 * spk}%)`; ctx.beginPath(); ctx.arc(cx, cy, core, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx, cy, core * (0.55 + 0.25 * spk), 0, TAU); ctx.fill();
  // 내구도 손상: 잃은 내구도만큼 균열
  const dmg = r.state === 'out' ? r.maxDur : r.maxDur - r.dur;
  if (dmg > 0) {
    const sets = racerCracks(r), nset = Math.min(sets.length, Math.round(dmg * 6 / Math.max(1, r.maxDur)));
    ctx.translate(cx, cy); ctx.rotate(r.rot * 0.3); ctx.scale(vis.scale, vis.scale);
    ctx.strokeStyle = 'rgba(20,0,30,0.85)'; ctx.lineWidth = 3.2; ctx.lineJoin = 'round';
    for (let s = 0; s < nset; s++) { const pts = sets[s]; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.2;
    for (let s = 0; s < nset; s++) { const pts = sets[s]; ctx.beginPath(); ctx.moveTo(pts[0][0] + 1.5, pts[0][1] + 1.5); for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0] + 1.5, pts[k][1] + 1.5); ctx.stroke(); }
  }
  ctx.restore();
  // 하이라이트 + 외곽선
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath(); ctx.ellipse(cx - rr * 0.42, cy - rr * 0.5, rr * 0.2, rr * 0.11, -0.6, 0, TAU); ctx.fill();
  ctx.lineJoin = 'round';
  if (r.isPlayer) { ctx.lineWidth = 9; ctx.strokeStyle = '#ffffff'; ctx.stroke(path); ctx.lineWidth = 3.5; ctx.strokeStyle = '#1a0630'; ctx.stroke(path); }
  else { ctx.lineWidth = 4; ctx.strokeStyle = `hsl(${hue},80%,18%)`; ctx.stroke(path); }
  }
  drawHat(r, cx, cy, rr);
  // 무적/보호 실드
  if ((r.invT > 0 || r.ghostT > 0) && r.alive) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = r.ghostT > 0 ? 'rgba(255,255,255,0.5)' : 'rgba(127,240,255,0.75)'; ctx.lineWidth = r.ghostT > 0 ? 2 : 4;
    ctx.setLineDash(r.ghostT > 0 ? [6, 8] : []);
    ctx.beginPath(); ctx.arc(cx, cy, rr + 12 + Math.sin(View.time * 8) * 2, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
  r.hitFlash = Math.max(0, r.hitFlash - 0.05); r.winFlash = Math.max(0, r.winFlash - 0.04);
}
// 이름표: 중요한 상대부터 자리를 차지하고, 겹치면 덜 중요한 쪽을 생략한다 (플레이어가 항상 1순위)
function tagWeight(r, race) {
  const p = race.player;
  if (r.isPlayer) return 1e9;
  const d = Math.abs(r.x - p.x) / PX_PER_M, e = p.mem.m.get(r.id);
  let w = Math.max(0, 40 - d) + (e ? Math.min(30, Memory.weight(e) * 4) : 0);
  if (HUD.threat && HUD.threat.o === r || HUD.lock && HUD.lock.o === r) w += 100;
  return w;
}
function drawTags(vis, race) {
  const boxes = [], z = View.eff();
  for (const r of vis.filter(r => r.state !== 'out').sort((a, b) => tagWeight(b, race) - tagWeight(a, race))) {
    const y = r.y + racerVisual(r).lift - R * racerVisual(r).scale - hatH(r) - itemTagH(r), big = !r.isPlayer && tagWeight(r, race) > 45;
    const b = { l: r.x - 62, r: r.x + 62, t: y - 58, b: y - 8 };
    const hit = !r.isPlayer && boxes.some(q => b.l < q.r && b.r > q.l && b.t < q.b && b.b > q.t);
    if (!hit) boxes.push(b);
    drawTag(r, race, hit, big, z);
  }
}
function drawTag(r, race, hideName, big, z) {
  const vis = racerVisual(r), p = race.player, y0 = r.y + vis.lift - R * vis.scale - hatH(r) - itemTagH(r);
  ctx.save(); ctx.textAlign = 'center'; ctx.globalAlpha = Math.max(0.35, vis.alpha);
  if (r.isPlayer) {
    const by = y0 - 34 + Math.sin(View.time * 6) * 3;
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#1a0630'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(r.x, by + 16); ctx.lineTo(r.x - 13, by); ctx.lineTo(r.x + 13, by); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.font = `26px ${F_NUM}`; ctx.lineWidth = 7; ctx.strokeText('YOU', r.x, by - 6); ctx.fillStyle = '#ff4fb8'; ctx.fillText('YOU', r.x, by - 6);
    ctx.restore(); return;
  }
  const by = y0 - 16;
  if (!hideName) {
    // 작은 화면에서도 읽히는 최소 크기 (화면 픽셀 기준 12px / 중요한 상대 15px)
    const fs = Math.min(40, Math.max(big ? 27 : 20, (big ? 15 : 12) / z));
    ctx.font = `${fs}px ${F_NUM}`; ctx.lineWidth = fs * 0.28; ctx.strokeStyle = '#1a0630';
    const label = (CFG.debug && r.role ? r.role[0] + '·' : '') + r.name;
    ctx.strokeText(label, r.x, by - 12); ctx.fillStyle = `hsl(${r.hue},100%,${big ? 72 : 82}%)`; ctx.fillText(label, r.x, by - 12);
    for (let i = 0; i < r.maxDur; i++) {
      const x = r.x + (i - (r.maxDur - 1) / 2) * 12;
      ctx.fillStyle = i < r.dur ? '#fff' : 'rgba(30,0,40,0.5)'; ctx.strokeStyle = '#1a0630'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, by - 2, 4, 0, TAU); ctx.fill(); ctx.stroke();
    }
  }
  // 위협: 뒤에서 나를 부술 수 있는 속도로 접근 중 / 기회: 앞에 있고 내가 부술 수 있음 (충돌이 임박하면 조준선이 조여든다)
  if (p.alive && r.state === 'race' && CFG.crashMode !== 'OFF') {
    const dx = r.x - p.x;
    if (dx < 0 && dx > -1500 && !r.shielded && !p.shielded && race.canCrash(r, p)) {
      ctx.strokeStyle = `rgba(255,40,70,${0.65 + 0.35 * Math.sin(View.time * 20)})`; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(r.x, r.y + vis.lift, R + 18, 0, TAU); ctx.stroke();
      ctx.font = `30px ${F_NUM}`; ctx.lineWidth = 6; ctx.strokeStyle = '#300'; ctx.strokeText('!', r.x, by - 40); ctx.fillStyle = '#ff3b5c'; ctx.fillText('!', r.x, by - 40);
    } else if (dx > 0 && dx < 1600 && !r.shielded && !p.shielded && race.canCrash(p, r)) {
      const L = HUD.lock && HUD.lock.o === r ? HUD.lock.k : 0;
      const s = R + lerp(34, 8, L) + Math.sin(View.time * 14) * 3 * (1 - L), c = 12 + 8 * L;
      ctx.strokeStyle = L > 0.6 ? '#ff7a2b' : '#ffd84a'; ctx.lineWidth = 5 + 4 * L;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.beginPath(); ctx.moveTo(r.x + sx * s, r.y + vis.lift + sy * (s - c)); ctx.lineTo(r.x + sx * s, r.y + vis.lift + sy * s); ctx.lineTo(r.x + sx * (s - c), r.y + vis.lift + sy * s); ctx.stroke();
      }
    }
  }
  ctx.restore();
}
// 착지 타이밍 링 (전시판 그대로, 플레이어만)
function drawCue(r, T) {
  const pr = r.pred;
  if (!pr || !r.airHeld || !r.holding || r.airTime < 0.12 || r.state !== 'race') return;
  // 링은 실제로 떼는 순간 기준(중력 1배)이어야 하므로 다시 계산
  const p1 = r.predictLanding(T, 1) || pr;
  const t = p1.t, pw = CFG.perfectWin;
  const col = t <= pw ? '#3dff7a' : t <= pw * 2.1 ? '#ffe14a' : 'rgba(255,255,255,0.85)';
  ctx.save();
  const gy = T.heightAt(p1.x);
  ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.lineCap = 'round';
  const m = 18 + Math.sin(View.time * 18) * 4;
  ctx.beginPath(); ctx.moveTo(p1.x - m, gy - m); ctx.lineTo(p1.x + m, gy + m); ctx.moveTo(p1.x + m, gy - m); ctx.lineTo(p1.x - m, gy + m); ctx.stroke();
  ctx.setLineDash([10, 10]); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath(); ctx.arc(r.x, r.y, R * 1.35, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  const lw = t <= pw ? 9 : 5;
  ctx.beginPath(); ctx.arc(r.x, r.y, R * 1.35 + Math.min(t, 1.4) * 170, 0, TAU);
  ctx.lineWidth = lw + 5; ctx.strokeStyle = 'rgba(20,0,40,0.75)'; ctx.stroke();
  ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.stroke();
  if (r.airTime + t >= BIG_AIR && t > pw && Math.sin(View.time * 20) > 0) {
    ctx.font = `24px ${F_NUM}`; ctx.textAlign = 'center'; ctx.lineWidth = 7; ctx.strokeStyle = '#300';
    ctx.strokeText('⚠ BIG AIR', p1.x, gy - 46); ctx.fillStyle = '#ff9a3d'; ctx.fillText('⚠ BIG AIR', p1.x, gy - 46);
  }
  if (t <= pw) {
    ctx.font = `40px ${F_NUM}`; ctx.textAlign = 'center'; ctx.lineWidth = 8; ctx.strokeStyle = '#06260f';
    const ny = r.y - R * 3.6 - itemTagH(r); ctx.strokeText('NOW!', r.x, ny); ctx.fillStyle = '#3dff7a'; ctx.fillText('NOW!', r.x, ny);
  }
  ctx.restore();
}
function drawDebugWorld(race) {
  const u = 11 / View.eff(); // 화면 기준 11px
  ctx.save(); ctx.lineWidth = 2; ctx.font = `${u}px monospace`; ctx.textAlign = 'center';
  for (const r of race.racers) {
    if (!r.alive) continue;
    ctx.strokeStyle = r.shielded ? 'rgba(0,200,255,0.8)' : 'rgba(255,0,0,0.8)';
    ctx.beginPath(); ctx.arc(r.x, r.y, R, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(r.x0, r.y0); ctx.lineTo(r.x, r.y); ctx.stroke();
    ctx.fillStyle = '#000';
    const b = r.brain, it = b && b.intent, top = r.mem.top();
    const lines = [`${Math.round(r.vx * KMH)} ${r.state[0]}${b ? ` ${b.mode} 능력${(b.sk || 0).toFixed(2)} 추력${r.thrustMul.toFixed(2)}` : ''}`];
    if (b) lines.push(`${r.role || 'NORMAL'} · ${b.p.label} · 위험${(b.risk || 0).toFixed(1)}`, it ? `LV${it.want}→${it.lv} ${it.why || it.act}${it.fired && it.act !== 'drive' ? '!' : ''}${it.target ? ' → ' + it.target.name : ''}` : '계획 없음');
    if (b && top) lines.push(`기억 ${top.name}: 추월${top.iPassed}/${top.passedMe} 격${top.iHit}/${top.hitMe} 원한${r.mem.of(top, race.time).grudge.toFixed(1)}`);
    lines.forEach((l, i) => { const w = ctx.measureText(l).width; ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(r.x - w / 2 - 3, r.y + R + 6 + i * u * 1.15, w + 6, u * 1.15); ctx.fillStyle = r.role ? '#a00030' : '#000'; ctx.fillText(l, r.x, r.y + R + 6 + u * 0.9 + i * u * 1.15); });
  }
  ctx.restore();
}

// ---------------- 화면 효과 ----------------
function drawSpeedLines(sp) {
  const s = clamp((sp - 700) / 2200, 0, 1) + FX.boostVis * 0.5;
  if (s <= 0.02) return;
  const D = Math.hypot(W, H) / 2;
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(View.lineAng); ctx.globalCompositeOperation = 'lighter';
  for (const l of LINES) {
    if (Math.abs(l.y) < 0.2) continue;
    ctx.fillStyle = `rgba(255,255,255,${Math.min(0.75, s * (0.25 + Math.abs(l.y) * 0.6)) * 0.85})`;
    ctx.fillRect(l.x * D, l.y * D, l.len * D * (0.6 + s * 1.4), l.w);
  }
  ctx.restore();
}
function drawOverlays(sp, danger) {
  const v = clamp((sp - 800) / 2600, 0, 1);
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * (0.45 - v * 0.15), W / 2, H / 2, Math.hypot(W, H) * 0.6);
  let edge = `rgba(70,20,110,${0.12 + v * 0.28})`;
  if (danger) edge = `rgba(255,20,50,${0.3 + 0.2 * Math.sin(View.time * 12)})`;
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, edge);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (FX.flashA > 0) { ctx.globalAlpha = FX.flashA; ctx.fillStyle = FX.flashCol; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
}

function renderWorld(race) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const f = View.focus || race.player, sp = f.speed;
  const hue = (SKY_HUE + Math.sin(View.time * 0.05 + f.x * 0.00001) * 20 + 70 * Final.k + 360) % 360; // 결승선이 가까우면 노을빛으로
  Art.read(race, sp); watchGravity(race);
  if (!Art.call('drawBackground')) { drawSky(hue); drawParallax(hue); }
  const z = View.eff(), sh = FX.shake;
  ctx.save();
  ctx.translate(W / 2 + (Math.random() - 0.5) * sh, H / 2 + (Math.random() - 0.5) * sh);
  ctx.rotate(View.cam.rot); ctx.scale(z, z); ctx.translate(-View.cam.x, -View.cam.y);
  const vb = View.bounds();
  const W0 = race.world;
  drawStands(W0, vb);
  drawTerrain(W0.terrain, vb, hue, W0);
  drawPads(W0, vb, race.player.id);
  drawZones(W0, vb);
  drawSigns(W0, vb);
  drawFinish(W0, vb, race);
  drawFinishFloor(W0, vb);
  drawCubes(race, vb);
  drawCoins(race, vb);
  // 그리기 순서: 탈선(뒤 레인) → 다른 레이서 → 플레이어 (어떤 상황에서도 맨 위)
  updateHats(race);
  const vis = race.racers.filter(r => r.x > vb.l - 200 && r.x < vb.r + 200);
  vis.sort((a, b) => (a.isPlayer - b.isPlayer) || ((b.state === 'derail') - (a.state === 'derail')));
  for (const r of vis) drawTrail(r);
  for (const r of vis) if (r.slip > 0.15 && r.state === 'race') drawSlip(r);
  drawWaves();
  for (const r of vis) if (r.alive) drawItemUnder(r, race);
  for (const r of vis) { if (r.isPlayer && r.state === 'race') drawWind(r); drawRacer(r, race, f, vis); if (r.alive) drawItemOver(r, race); }
  drawCasts(vis, race); drawMissiles(race, vb); drawBooms(); drawNotes();
  drawParticles();
  drawTags(vis, race);
  if (race.player.alive) drawCue(race.player, W0.terrain);
  drawCallouts();
  if (CFG.debug) drawDebugWorld(race);
  ctx.restore();
  Art.call('drawForeground');
  drawSpeedLines(sp);
  drawOverlays(sp, HUD.threat && HUD.threat.close);
}
LAB.View = View;
