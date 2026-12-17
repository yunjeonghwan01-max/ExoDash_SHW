'use strict';
// =====================================================================
//  LAB 05 화면 · 소리: 바이옴 배색 · 배경 모듈(ExoWorldArt) 연결 · 기믹 · 코인 · 약탈 연출
//  수치와 판정은 biome.js / coins.js 에 있다. 여기서는 그리기만 한다.
// =====================================================================
// sky: 위·중간·아래, far: 산, top/low: 트랙 표면→바닥, edge: 가장자리 (ART_HANDOFF.md 의 트랙 제안 색)
const BIOME_LOOK = {
  ORIGINAL: { name: 'ORIGINAL', col: '#7dffc0', tip: '기본기: 점프와 착지', sky: null, top: [148, 82, 77], low: [185, 48, 53], edge: [155, 55, 54] },
  CITY: { name: 'CITY', col: '#ff7a80', tip: '빨간 감속 발판은 뛰어넘어 가속 발판에 내려라', sky: [[212, 80, 62], [198, 85, 74], [188, 70, 86]], far: [214, 30, 64], top: [219, 26, 61], low: [221, 38, 32], edge: [358, 87, 62] },
  SPACE: { name: 'SPACE', col: '#b79bff', tip: '▲ 저중력은 점프하면 계속 가속 · ▼ 고중력은 부딪혀라', sky: [[250, 60, 10], [262, 55, 17], [285, 50, 27]], far: [255, 35, 24], top: [148, 82, 77], low: [185, 48, 53], edge: [155, 55, 54] },
  VOLCANO: { name: 'VOLCANO', col: '#ff9a4d', tip: '붉은 분화구는 점프! 검은 분화구는 그대로 달리기', sky: [[255, 45, 24], [330, 50, 38], [20, 85, 58]], far: [258, 35, 24], top: [253, 34, 59], low: [249, 37, 34], edge: [36, 100, 64] },
  SKY: { name: 'SKY', col: '#ffb27a', tip: '끝까지 치솟고, 결승선까지 쏟아져 내린다', sky: [[214, 80, 60], [202, 85, 76], [190, 80, 90]], far: [205, 60, 90], top: [31, 100, 70], low: [351, 81, 66], edge: [17, 100, 64] },
  ICE: { name: 'ICE', col: '#8af0ff', tip: '한번 붙은 속도가 오래 간다', sky: [[214, 70, 48], [198, 75, 70], [185, 70, 88]], far: [205, 45, 78], top: [176, 100, 86], low: [206, 82, 61], edge: [192, 96, 67] },
};
const css = (c, a = 1) => `hsla(${c[0]},${c[1]}%,${c[2]}%,${a})`;
const mixH = (a, b, k) => { const d = ((b[0] - a[0] + 540) % 360) - 180; return [(a[0] + d * k + 360) % 360, lerp(a[1], b[1], k), lerp(a[2], b[2], k)]; };
const VIEW_FADE = 3000;   // 결승선 이만큼 앞에서부터 다음 바이옴 배경으로 바뀌기 시작한다(px)

// ---------- 지금 화면의 바이옴 상태 (배경 모듈에 그대로 넘긴다) ----------
const Art = {
  dt: 0, dead: false, on: false, size: '', state: {},
  read(race, speed) {
    const s = this.state, E = race && race.world.env, f = race && (View.focus || race.player), z = E && E.zoneAt(f.x), next = z && z.x1 < Infinity ? race.world.zones.find(q => q.idx === z.idx + 1) : null;
    const left = z ? z.x1 - f.x : Infinity, fade = next && next.biome !== z.biome ? clamp(1 - left / VIEW_FADE, 0, 1) : 0, g = E ? E.sub(f.x) : null, fin = race && race.finishFor(f);
    s.biome = z ? z.biome : 'ORIGINAL'; s.nextBiome = fade > 0 ? next.biome : null; s.transition = fade;
    s.width = FW; s.height = FH; s.dpr = DPR; s.time = race ? race.time : View.time; s.dt = this.dt; s.paused = LAB.state === 'pause' || LAB.state === 'panel';
    s.cameraX = View.cam.x; s.cameraY = View.cam.y; s.zoom = View.eff(); s.speedKmh = speed * KMH;
    s.round = race ? f.nextFin + 1 : 1; s.progress = fin ? clamp((f.x - fin.from) / (fin.x - fin.from), 0, 1) : 0; s.altitude = E ? E.altitude(f.x, f.y) : 0;
    s.gravityMode = CFG.gimSpace && g && (g.kind === 'LOW' || g.kind === 'HIGH') ? g.kind : 'NORMAL'; s.gravityScale = f ? f.env.g : 1;
    s.seed = race ? race.seed : 1; s.quality = CFG.artQuality === 'AUTO' ? ('ontouchstart' in window ? 'MEDIUM' : 'HIGH') : CFG.artQuality;
    return s;
  },
  // 모듈이 없거나 오류를 내면 조용히 기본 배경으로 돌아간다 (게임은 계속된다)
  call(fn) {
    const m = window.ExoWorldArt;
    if (!m || !CFG.art || this.dead) { if (this.on) { this.on = false; try { m.dispose(); } catch (e) { /* 이미 멈춘 모듈 */ } } return false; }
    ctx.save();
    try {
      if (!this.on) { m.init(); this.on = true; this.size = ''; }
      const sz = [FW, FH, DPR].join(); if (sz !== this.size) { this.size = sz; m.resize(FW, FH, DPR); }
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0); m[fn](ctx, this.state); return true;
    } catch (e) { this.dead = true; console.warn('ExoWorldArt 오류 → 기본 배경', e); return false; } finally { ctx.restore(); }
  },
};
LAB.Art = Art;

// ---------- 배색 ----------
function skyOf(b, hue) { return BIOME_LOOK[b].sky || [[hue, 70, 80], [(hue + 30) % 360, 80, 86], [(hue + 60) % 360, 90, 90]]; }
function farOf(b, hue, i) { const L = [{ l: 82, hs: 20 }, { l: 76, hs: 70 }, { l: 70, hs: 130 }][i], f = BIOME_LOOK[b].far; return f ? [f[0], f[1], f[2] + (1 - i) * 6] : [(hue + L.hs * 0.3) % 360, 55, L.l]; }
// 기본 배경의 색: 바이옴과 전환 정도로 섞는다
function blendLook(fn, hue, i) { const s = Art.state, a = fn(s.biome, hue, i); if (!s.nextBiome) return a; const b = fn(s.nextBiome, hue, i), k = s.transition; return Array.isArray(a[0]) ? a.map((c, j) => mixH(c, b[j], k)) : mixH(a, b, k); }
// 트랙 색은 결승선 '위치'에서 바뀐다 → 어디부터 새 바이옴인지 눈으로 보인다
function groundGrad(world, vb, key, a = 1) {
  const z = world.env.zoneAt((vb.l + vb.r) / 2), g = ctx.createLinearGradient(vb.l, 0, vb.r, 0), at = x => BIOME_LOOK[world.env.zoneAt(x).biome][key];
  g.addColorStop(0, css(at(vb.l), a));
  for (const q of world.zones) { const k = (q.x0 - vb.l) / (vb.r - vb.l); if (k > 0.02 && k < 0.98) { g.addColorStop(k - 0.015, css(at(q.x0 - 1), a)); g.addColorStop(k + 0.015, css(at(q.x0 + 1), a)); } }
  g.addColorStop(1, css(at(vb.r), a)); return z && g;
}

// ---------- 월드: 중력 구간 · 상승 · 분화구 ----------
function surfPath(T, a, b, off) { ctx.beginPath(); for (let x = a; x <= b; x += 20) { const y = T.heightAt(x) - off; x === a ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } }
function chevrons(T, vb, a, b, dir, col, t) {                        // dir: -1 위로(저중력) · 1 아래로(고중력)
  ctx.strokeStyle = col; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const sp = 260, p = (t * 0.7) % 1;
  for (let k = Math.ceil(Math.max(a, vb.l) / sp); k * sp < Math.min(b, vb.r); k++) for (let j = 0; j < 2; j++) {
    const x = k * sp, u = (p + j * 0.5 + (k % 2) * 0.25) % 1, y = T.heightAt(x) + (dir < 0 ? -40 - 230 * u : 60 + 190 * u);
    ctx.globalAlpha = Math.sin(u * Math.PI) * 0.75; ctx.beginPath(); ctx.moveTo(x - 20, y - dir * 12); ctx.lineTo(x, y); ctx.lineTo(x + 20, y - dir * 12); ctx.stroke();
  }
}
function gate(T, x, text, sub, col) {
  const y = T.heightAt(x); ctx.globalAlpha = 1; ctx.fillStyle = css([260, 60, 12], 0.82); ctx.strokeStyle = col; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 300); ctx.stroke(); ctx.beginPath(); ctx.rect(x - 190, y - 400, 380, 104); ctx.fill(); ctx.stroke();
  ctx.textAlign = 'center'; ctx.fillStyle = col; ctx.font = `40px ${F_NUM}`; ctx.fillText(text, x, y - 352); ctx.fillStyle = '#fff'; ctx.font = `24px ${F_KR}`; ctx.fillText(sub, x, y - 314);
}
function drawZones(world, vb) {
  if (!world.zones) return;
  const T = world.terrain, t = View.time;
  ctx.save();
  for (const z of world.zones) for (const s of z.subs) {
    if (s.x2 < vb.l - 200 || s.x1 > vb.r + 200) continue;
    const a = Math.max(vb.l, s.x1), b = Math.min(vb.r, s.x2);
    if (s.kind === 'LIFT') { if (!CFG.gimSky) continue; ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = 8; ctx.lineCap = 'round'; for (let x = Math.ceil(a / 150) * 150; x < b; x += 150) { const q = x + (t * 600) % 150, sl = Math.atan(T.slopeAt(q)); ctx.save(); ctx.globalAlpha = 0.7; ctx.translate(q, T.heightAt(q) + 46); ctx.rotate(sl); ctx.beginPath(); ctx.moveTo(-14, -16); ctx.lineTo(8, 0); ctx.lineTo(-14, 16); ctx.stroke(); ctx.restore(); } continue; }
    if (!CFG.gimSpace) continue;
    const lo = s.kind === 'LOW', col = lo ? '#5fe9ff' : '#ff5d8f';
    if (a < b) { ctx.globalAlpha = 0.55; ctx.strokeStyle = col; ctx.lineWidth = 16; ctx.lineCap = 'butt'; surfPath(T, a, b, -12); ctx.stroke(); chevrons(T, vb, s.x1, s.x2, lo ? -1 : 1, col, t); }
    gate(T, s.x1, lo ? '▲ LOW GRAVITY' : '▼ HIGH GRAVITY', lo ? '높이 · 멀리 난다' : '땅에 붙는다 · 몸싸움 주의', col);
  }
  for (const c of world.craters) {
    if (c.x2 < vb.l - 200 || c.x1 > vb.r + 200) continue;
    const mx = (c.x1 + c.x2) / 2, my = T.heightAt(mx), w = c.x2 - c.x1, dim = CFG.gimVolcano ? 1 : 0.35; ctx.lineCap = 'round';
    if (c.hot) {                                                     // 붉은 분화구: 빛기둥 + 끓는 용암
      const g = ctx.createLinearGradient(0, my - 300, 0, my); g.addColorStop(0, 'rgba(255,90,20,0)'); g.addColorStop(1, `rgba(255,110,30,${0.5 + 0.12 * Math.sin(t * 7)})`);
      ctx.globalAlpha = dim; ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(c.x1 + 20, T.heightAt(c.x1)); ctx.lineTo(c.x1 - 30, my - 300); ctx.lineTo(c.x2 + 30, my - 300); ctx.lineTo(c.x2 - 20, T.heightAt(c.x2)); ctx.fill();
      for (const [lw, col] of [[44, '#7a1410'], [32, '#ff3b1f'], [16, '#ffb02b'], [5, '#fff3b0']]) { surfPath(T, c.x1, c.x2, -8); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke(); }
      ctx.fillStyle = '#ffd84a'; for (let i = 0; i < 7; i++) { const u = (t * (0.6 + (i % 3) * 0.2) + i * 0.37) % 1, x = c.x1 + w * ((i * 0.618) % 1); ctx.globalAlpha = dim * (1 - u); ctx.beginPath(); ctx.arc(x, T.heightAt(x) - 20 - u * 170, 8 * (1 - u) + 2, 0, TAU); ctx.fill(); }
      for (let i = 0; i < 6; i++) { const x = c.x1 + w * (i + 0.5) / 6, y = T.heightAt(x), k = 70 + 45 * Math.sin(t * 9 + i * 2.1), s = Math.sin(t * 6 + i) * 12; for (const [q, col] of [[1, '#ff4a1c'], [0.55, '#ffd84a']]) { ctx.globalAlpha = dim * 0.85; ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x - 26 * q, y + 4); ctx.quadraticCurveTo(x - 22 * q, y - k * 0.5 * q, x + s, y - k * q); ctx.quadraticCurveTo(x + 22 * q, y - k * 0.5 * q, x + 26 * q, y + 4); ctx.fill(); } }   // 치솟는 불꽃
      ctx.globalAlpha = dim; ctx.textAlign = 'center'; ctx.font = `30px ${F_NUM}`; ctx.lineWidth = 7; ctx.strokeStyle = '#5a0d08'; const ty = my - 150 - 10 * Math.abs(Math.sin(t * 6)); ctx.strokeText('JUMP ▲', mx, ty); ctx.fillStyle = '#ffe25a'; ctx.fillText('JUMP ▲', mx, ty);
    } else {                                                         // 검은 분화구: 굳은 껍질 + 실금 + 잿빛 연기
      ctx.globalAlpha = dim;
      for (const [lw, col] of [[44, '#0c0a12'], [30, '#2a2633'], [12, '#15121c']]) { surfPath(T, c.x1, c.x2, -8); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke(); }
      ctx.strokeStyle = `rgba(255,70,40,${0.35 + 0.2 * Math.sin(t * 3)})`; ctx.lineWidth = 3; ctx.beginPath(); for (let i = 0; i < 6; i++) { const x = c.x1 + w * (i + 0.5) / 6, y = T.heightAt(x); ctx.moveTo(x - 20, y - 8); ctx.lineTo(x - 4, y + 6); ctx.lineTo(x + 8, y - 4); ctx.lineTo(x + 22, y + 14); } ctx.stroke();
      ctx.fillStyle = '#4b4656'; for (let i = 0; i < 4; i++) { const u = (t * 0.35 + i * 0.25) % 1, x = c.x1 + w * (i + 0.5) / 4; ctx.globalAlpha = dim * 0.55 * (1 - u); ctx.beginPath(); ctx.arc(x + u * 60, T.heightAt(x) - 24 - u * 150, 20 + 40 * u, 0, TAU); ctx.fill(); }
      // 경고: 노랑 · 검정 빗금 울타리 + 깜빡이는 금지 표지 (색을 몰라도 모양으로 구분된다)
      ctx.globalAlpha = dim; for (const x of [c.x1, c.x2]) for (let k = 0; k < 5; k++) { ctx.fillStyle = k % 2 ? '#15121c' : '#ffd400'; ctx.fillRect(x - 9, T.heightAt(x) - 20 * (k + 1), 18, 20); }
      const wy = my - 190, on = Math.sin(t * 8) > -0.3; ctx.globalAlpha = dim * (on ? 1 : 0.55); ctx.lineWidth = 9; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.moveTo(mx, wy + 18); ctx.lineTo(mx, wy - 16); ctx.moveTo(mx - 14, wy - 3); ctx.lineTo(mx, wy - 18); ctx.lineTo(mx + 14, wy - 3); ctx.stroke();
      ctx.strokeStyle = '#ff2b45'; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(mx, wy, 38, 0, TAU); ctx.moveTo(mx - 27, wy - 27); ctx.lineTo(mx + 27, wy + 27); ctx.stroke();
      ctx.textAlign = 'center'; ctx.font = `30px ${F_KR}`; ctx.lineWidth = 8; ctx.strokeStyle = '#0c0a12'; ctx.strokeText('점프 금지', mx, wy + 78); ctx.fillStyle = '#ffd400'; ctx.fillText('점프 금지', mx, wy + 78);
    }
  }
  // 결승선 너머에 무엇이 있는지 문 아래에 적어 둔다
  ctx.globalAlpha = 1; ctx.textAlign = 'center';
  for (const z of world.zones) { if (!z.prev || z.x0 < vb.l - 300 || z.x0 > vb.r + 300) continue; const L = BIOME_LOOK[z.biome], y = T.heightAt(z.x0) - 480; ctx.font = `32px ${F_NUM}`; ctx.lineWidth = 8; ctx.strokeStyle = '#1a0630'; ctx.strokeText('▶ ' + L.name, z.x0, y); ctx.fillStyle = L.col; ctx.fillText('▶ ' + L.name, z.x0, y); }
  ctx.restore();
}

// ---------- 코인 ----------
const coinGlow = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,205,60,0.75)'); q.addColorStop(0.45, 'rgba(255,170,30,0.28)'); q.addColorStop(1, 'rgba(255,150,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return c; })();
const coinSprite = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.translate(32, 32);
  for (const [r, col] of [[30, '#7a3d00'], [27, '#ffc21f'], [20, '#e89400'], [18, '#ffd84a']]) { g.fillStyle = col; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); }
  g.fillStyle = '#fff6c4'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? 5.5 : 13; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.fill();
  g.globalAlpha = 0.8; g.beginPath(); g.ellipse(-13, -15, 7, 3.5, -0.8, 0, TAU); g.fill(); return c;
})();
function drawCoin(x, y, r, ph) { const w = Math.max(0.16, Math.abs(Math.cos(ph))) * r; ctx.drawImage(coinSprite, x - w, y - r, w * 2, r * 2); }
// suck: 먹은 코인이 구체로 빨려 들어가는 짧은 연출 · loot: 약탈한 코인 (사방으로 튀었다가 승자에게)
const CoinFX = { suck: [], loot: [], combo: 0, last: -9, bump: 0, reset() { this.suck.length = this.loot.length = 0; this.combo = 0; this.last = -9; this.bump = 0; } };
function drawCoins(race, vb) {
  if (!CFG.coins) return;
  const C = race.coins, L = C.list, id = race.player.id, t = View.time, rr = COIN_R * clamp(0.62 / View.eff(), 1, 1.7) * 1.5;   // 작은 화면에서도 보이게
  // 뒤에서 은은하게 번지는 금빛 + 차례로 번쩍이는 별 → 코인 길이 멀리서도 한 줄로 이어져 보인다
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = C.index(vb.l - 60); i < L.length && L[i].x < vb.r + 60; i++) { const c = L[i]; if (!(c.t && c.t.has(id))) { const s = rr * (2.5 + 0.35 * Math.sin(t * 5 - c.x * 0.006)); ctx.drawImage(coinGlow, c.x - s, c.y - s, s * 2, s * 2); } }
  ctx.restore();
  const art = RAon() && RA.coins(ctx, race, vb, rr);
  for (let i = C.index(vb.l - 60); i < L.length && L[i].x < vb.r + 60; i++) {
    const c = L[i]; if (c.t && c.t.has(id)) continue;
    const k = Math.max(0, Math.sin(t * 6 - c.x * 0.0075)) ** 6; if (k > 0.05) prismStar(c.x + rr * 0.55, c.y - rr * 0.6, rr * 0.95 * k, rr * 1.25 * k, '#ffffff');
  }
  if (art) return;
  ctx.save();
  for (let i = C.index(vb.l - 40); i < L.length && L[i].x < vb.r + 40; i++) { const c = L[i]; if (c.t && c.t.has(id)) continue; drawCoin(c.x, c.y + Math.sin(t * 4 + c.x * 0.01) * 3, rr, t * 4 + c.x * 0.008); }
  const p = race.player;
  for (const q of CoinFX.suck) { const k = q.t / 0.14; drawCoin(lerp(q.x, p.x, k * k), lerp(q.y, p.y, k * k), rr * (1 - 0.5 * k), t * 9); }
  for (const q of CoinFX.loot) if (q.t > 0) drawCoin(q.x, q.y, rr * q.s, t * 11 + q.ph);
  ctx.restore();
}
function updateCoinFX(race, dt) {
  CoinFX.bump = Math.max(0, CoinFX.bump - dt * 5);
  for (let i = CoinFX.suck.length - 1; i >= 0; i--) if ((CoinFX.suck[i].t += dt) > 0.14) CoinFX.suck.splice(i, 1);
  for (let i = CoinFX.loot.length - 1; i >= 0; i--) {
    const q = CoinFX.loot[i]; q.t += dt;
    if (q.t < q.hold) { const k = Math.exp(-3.2 * dt); q.vx = q.w.vx * 0.88 + (q.vx - q.w.vx * 0.88) * k;   // 화면 밖으로 밀려나지 않게 승자를 거의 따라간다
      q.vy = q.vy * k + 900 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.bx = q.x; q.by = q.y; continue; }
    const k = Math.min(1, (q.t - q.hold) / q.T), e = k * k * (3 - 2 * k) * k, u = 1 - e, w = q.w;   // 처음엔 머뭇, 끝에 확 빨려 들어간다. 저마다 다른 곡선
    const cx = (q.bx + w.x) / 2 + q.cx, cy = (q.by + w.y) / 2 + q.cy; q.x = u * u * q.bx + 2 * u * e * cx + e * e * w.x; q.y = u * u * q.by + 2 * u * e * cy + e * e * w.y;
    if (k < 1) continue;
    CoinFX.loot.splice(i, 1);
    if (q.loud) { sfx('coin', q.n + 2, 0.9); if (w.isPlayer) CoinFX.bump = 1; w.jelly.poke(1.2); if (q.n % 3 === 0 && !RAon()) wave(w.x, w.y, '#ffd84a', 420, 5); } else sfx('coin', q.n, vol(w.x, w.y) * 0.18);
  }
}
Bus.on('coin', (r, c) => {
  if (!r.isPlayer) return;
  CoinFX.combo = race5Time() - CoinFX.last < 0.9 ? CoinFX.combo + 1 : 0; CoinFX.last = race5Time(); CoinFX.bump = 1;
  CoinFX.suck.push({ x: c.x, y: c.y, t: 0 }); const n = CoinFX.combo + 1, hot = Math.min(1, n / 12);
  // 이어서 먹을수록 별가루가 많아지고, 5개마다 크게 터진다
  burst(c.x, c.y, 7 + Math.round(7 * hot), { min: 140, max: 620, cols: ['#ffe68a', '#ffffff', '#ffc21f', '#fff6c8'], type: 'star', size: 9 + 5 * hot, life: 0.55, vx: r.vx * 0.75, g: 500 });
  wave(c.x, c.y, '#ffe25a', 420 + 260 * hot, 6); sfx('coin', CoinFX.combo, 1.5);
  if (n % 5 === 0) {
    callout(r.x, r.y - R * 3.4, '🪙 ×' + n + '!', '#ffe25a', Math.min(62, 38 + n), 1); wave(r.x, r.y, '#fff3b0', 1200, 12); r.jelly.poke(3);
    burst(r.x, r.y, 22, { min: 260, max: 1100, cols: ['#ffd84a', '#ffffff', '#ff9df0', '#7ff0ff'], type: 'star', size: 15, life: 0.8, vx: r.vx * 0.85, g: 600 }); sfx('coinBig', n / 5 - 1);
  }
});
const race5Time = () => LAB.race ? LAB.race.time : 0;
Bus.on('steal', (w, l, n, broke) => {
  const mine = w.isPlayer || l.isPlayer; if (!mine && !View.visible(l.x, l.y, 200)) return;
  const k = mine ? clamp(n, 4, 26) : Math.min(5, n), room = 60 - CoinFX.loot.length;       // 보이는 개수는 실제 수량과 다를 수 있다
  for (let i = 0; i < Math.min(k, room); i++) {
    const a = TAU * (i + Math.random() * 0.8) / k, s = rand(500, 1250);
    CoinFX.loot.push({ w, n: i, loud: mine, x: l.x, y: l.y, vx: w.vx * 0.88 + Math.cos(a) * s, vy: Math.sin(a) * s - 250, t: -0.02, hold: 0.26 + i * (mine ? 0.034 : 0.05), T: rand(0.32, 0.5), cx: rand(-160, 160), cy: rand(-330, 200), s: rand(0.85, 1.25), ph: rand(0, 6) });
  }
  if (mine) { if (!RAon()) burst(l.x, l.y, 18, { min: 300, max: 1100, cols: ['#ffe68a', '#ffc21f', '#fff'], type: 'spark', size: 5, life: 0.5 }); sfx('loot', broke); }
  if (w.isPlayer) pop(`+${n} 코인 ${broke ? '전부 ' : ''}약탈!`, '#ffd84a', 32); else if (l.isPlayer) pop(`−${n} 코인`, '#ff9aa8', 30);
});

// ---------- 바이옴 · 기믹 사건 ----------
Bus.on('biome', (z, first) => { const L = BIOME_LOOK[z.biome]; if (first && z.biome === 'ORIGINAL') return; const show = () => banner(L.name, L.tip, L.col, 2.2); if (FX.fin && FX.fin.t < 1) FX.fin.next = show; else show();   // 결승선 결과를 먼저 다 보여 준다
  if (!first) { sfx('biome'); flash(L.col, 0.16); FX.zoomKick = -0.05; } });
Bus.on('crater', (r, c) => {
  const pl = r.isPlayer, v = pl ? 1 : vol(r.x, r.y) * 0.4; if (v <= 0) return;
  if (c.hot) {
    burst(r.x, r.y + R, pl ? 46 : 18, { angle: -Math.PI / 2, spread: 0.55, min: 500, max: 2000, cols: ['#ff3b1f', '#ffb02b', '#fff3b0'], type: 'spark', size: 8, life: 0.7, vx: r.vx * 0.4 }); wave(r.x, r.y + R, '#ff7a2b', 2000, pl ? 18 : 8);
    if (pl) { pop('SUPER JUMP! ⚡', '#ffb02b', 44); FX.shake += 16; FX.boostVis = 1; FX.zoomKick = 0.08; buzz(40); }
  } else {
    burst(r.x, r.y + R, pl ? 34 : 14, { angle: -Math.PI / 2, spread: 1.2, min: 200, max: 1100, cols: ['#2a2633', '#4b4656', '#ff5a3b'], type: 'shard', size: 15, g: 1700, drag: 1, life: 0.9, vx: r.vx * 0.5 }); wave(r.x, r.y, '#8a8496', 1300, pl ? 16 : 7);
    if (pl) { pop('검은 분화구! 펑', '#ff8a7a', 38); FX.shake += 18; flash('#1a0f14', 0.35); buzz(80); } else callout(r.x, r.y - R * 3, '펑!', '#ff8a7a', 22, 0.8);
  }
  sfx('crater', c.hot, v);
});
let lastGrav = null;
function watchGravity(race) {                                        // 중력이 바뀌는 순간을 알린다
  const m = race.player.alive ? Art.state.gravityMode : 'NORMAL'; if (m === lastGrav) return;
  if (m !== 'NORMAL') { pop(m === 'LOW' ? '▲ 저중력' : '▼ 고중력', m === 'LOW' ? '#5fe9ff' : '#ff5d8f', 42); sfx('gravity', m === 'LOW'); FX.zoomKick = m === 'LOW' ? 0.06 : -0.06; }
  lastGrav = m;
}

// ---------- HUD: 보유 코인 ----------
function drawCoinHUD(race, fs, compact) {
  if (!CFG.coins) return;
  const p = race.player, big = fs * (compact ? 1.7 : 2.1), r = fs * 0.5, x = 18, y = 12 + big + fs * (CFG.rankElim && !CFG.endless ? 0.8 : 1.2), full = p.coins >= COIN_CAP;
  HUD.coinBottom = y + r * 1.6;
  ctx.save(); ctx.translate(x + r, y + r * 0.6); const s = 1 + 0.45 * CoinFX.bump; if (CoinFX.bump > 0) { const q = r * 3.2; ctx.globalAlpha = CoinFX.bump; ctx.drawImage(coinGlow, -q, -q, q * 2, q * 2); ctx.globalAlpha = 1; } ctx.scale(s, s); if (RAon()) window.ExoRacerArt.coin(ctx, 0, 0, r, 0); else ctx.drawImage(coinSprite, -r, -r, r * 2, r * 2); ctx.restore();
  ctx.textAlign = 'left'; ctx.font = `${fs * (0.86 + 0.16 * CoinFX.bump)}px ${F_NUM}`; outlined(String(p.coins), x + r * 2.5, y + r * 1.2, full || CoinFX.bump > 0.2 ? '#ffd84a' : '#ffffff', 6);
  const w = ctx.measureText(String(p.coins)).width; ctx.font = `${fs * 0.42}px ${F_NUM}`; outlined((full ? 'MAX ' : '') + '+' + (CFG.coinBonus * p.coins).toFixed(1) + '%', x + r * 2.5 + w + 8, y + r * 1.1, '#ffe9a0', 3);
}
