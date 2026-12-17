'use strict';
// =====================================================================
//  HUD: 순위 · 결승선 바 · 실시간 순위표 · 속도/내구도 · 위협 표시 · 티커 · 배너
//  모두 safe 영역 안 (노치·홈 바 피함). 모바일 가로 화면 기준으로 버튼과 겹치지 않게 배치.
// =====================================================================
const HUD = { coinBottom: 0, threat: null, lock: null, lastLockSfx: 0, fps: 60, frameAcc: 0, frameN: 0, lastThreatSfx: 0 };
function hudFs() { return clamp(Math.min(W * 0.05, H * 0.075), 18, 52); }
function outlined(text, x, y, fill, lw, stroke = '#1a0630') { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.strokeText(text, x, y); ctx.fillStyle = fill; ctx.fillText(text, x, y); }
function rrect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function fitFont(px, text, maxW, fam = F_NUM) { ctx.font = `${px}px ${fam}`; const w = ctx.measureText(text).width; if (w > maxW && w > 0) { px = Math.max(8, px * maxW / w); ctx.font = `${px}px ${fam}`; } return px; }

function computeThreat(race) {
  const p = race.player;
  HUD.threat = null; HUD.lock = null;
  if (!p.alive || p.shielded || CFG.crashMode === 'OFF') return;
  let best = null;
  for (const o of race.racers) {
    if (o === p || !o.alive || o.shielded || o.x >= p.x) continue;
    const gap = p.x - o.x, closing = o.vx - p.vx;
    if (closing <= 0 || gap > 2500 || !race.canCrash(o, p)) continue;
    const tc = (gap - 2 * R) / closing;
    if (!best || tc < best.tc) best = { o, tc, dv: closing * KMH, gap };
  }
  // 공격 직전: 지금 궤적이면 곧 부딪혀 내가 이기는 상대 (k = 임박한 정도 0~1)
  let lk = null;
  for (const o of race.racers) {
    if (o === p || !o.alive || o.shielded || o.x <= p.x || !race.canCrash(p, o)) continue;
    const tc = (o.x - p.x - 2 * R) / (p.vx - o.vx);
    if (tc > 0 && tc < 1.1 && Math.abs(o.y - p.y) < 260 && (!lk || tc < lk.tc)) lk = { o, tc, k: 1 - tc / 1.1 };
  }
  HUD.lock = lk;
  if (best) { best.close = best.tc < 0.9; HUD.threat = best; }
}

function drawHUD(race, rdt) {
  const p = race.player, fs = hudFs(), compact = W < 700 || H < 430;
  if (race.tutor) { drawTutorHUD(race, fs, compact); return; }
  computeThreat(race);
  if (HUD.threat && HUD.threat.close && LAB.state === 'play' && View.time - HUD.lastThreatSfx > 0.7) { HUD.lastThreatSfx = View.time; if (CFG.sound) Sfx.threat(); }
  if (HUD.lock && LAB.state === 'play' && View.time - HUD.lastLockSfx > lerp(0.2, 0.07, HUD.lock.k)) { HUD.lastLockSfx = View.time; sfx('lock', HUD.lock.k); }
  ctx.textBaseline = 'alphabetic';
  drawRank(race, fs, compact);
  drawCoinHUD(race, fs, compact);
  drawFinishBar(race, fs, compact);
  drawStandings(race, fs, compact);
  drawSpeed(race, fs, compact);
  drawEdges(race, fs);
  drawItemHUD(race, fs);
  drawTicker(fs, compact);
  drawRoundCard(fs); drawFinishCard(fs);
  drawFinalHUD(race, fs, compact);
  drawBannersHUD(fs);
  drawPopsHUD(fs);
  if (race.phase === 'countdown') drawCountdown(race, fs);
  if (CFG.debug) drawDebugHUD(race, fs);
}

function drawRank(race, fs, compact) {
  const p = race.player, x = 16, y = 12;
  const n = race.ranked.length;
  const locked = p.lockRank > 0;
  const rank = locked ? p.lockRank : p.rank;
  const safe = locked || rank <= Math.min(CFG.surviveRank, n);
  const big = fs * (compact ? 1.7 : 2.1);
  ctx.textAlign = 'left';
  ctx.font = `${big}px ${F_NUM}`;
  const col = !p.alive ? '#bbb' : locked ? '#3dff7a' : safe ? '#ffffff' : '#ff4f6a';
  outlined(String(rank), x, y + big * 0.86, col, 8);
  let cx = x + ctx.measureText(String(rank)).width + 4;
  ctx.font = `${big * 0.42}px ${F_NUM}`;
  outlined(ordinal(rank).replace(/^\d+/, ''), cx, y + big * 0.42, col, 5);
  ctx.font = `${big * 0.46}px ${F_NUM}`;
  outlined('/' + n, cx, y + big * 0.86, '#e6dcff', 5);
  cx += ctx.measureText('/' + n).width + fs * 0.4; ctx.font = `${fs * 0.62}px ${F_NUM}`; outlined(race.score + ' PT', cx, y + big * 0.86, '#ffd84a', 5);
  // 상태
  ctx.font = `${fs * 0.46}px ${F_NUM}`;
  let st, sc;
  if (!p.alive) { st = p.outReason === 'BREAK' ? 'DESTROYED' : 'ELIMINATED'; sc = '#ff4f6a'; }
  else if (locked) { st = '✔ QUALIFIED'; sc = '#3dff7a'; }
  else if (safe) { st = '안전 · ' + CFG.surviveRank + '등 안'; sc = '#bfffd6'; }
  else { st = heartRule(p) ? '▼ ' + CFG.surviveRank + '등 밖 · ♥ −1' : '▼ 위험! ' + CFG.surviveRank + '등 안에 못 들면 탈락'; sc = Math.sin(View.time * 10) > 0 ? '#ff4f6a' : '#ffb0bd'; }
  outlined(st, x + 2, y + big + fs * 0.34, sc, 4);
  if (p.alive && (!CFG.rankElim || CFG.endless)) { ctx.font = `${fs * 0.34}px ${F_KR}`; outlined(CFG.endless ? '무한 생존 테스트' : '순위 벌칙 OFF', x + 2, y + big + fs * 0.8, '#ffd84a', 3); }
}

function drawFinishBar(race, fs, compact) {
  const p = race.player, f = race.finishFor(p);
  const fx = f ? f.x : race.gen.nextFin, from = f ? f.from : START_X;
  const bw = Math.min(W * (compact ? 0.36 : 0.4), 470), x0 = (W - bw) / 2, y = 10;
  const left = Math.max(0, (fx - p.x) / PX_PER_M);
  const sz = fs * (compact ? 0.5 : 0.56);
  ctx.textAlign = 'left'; ctx.font = `${sz}px ${F_NUM}`;
  outlined('ROUND ' + (p.nextFin + 1), x0, y + sz, '#ffffff', 4);
  ctx.textAlign = 'right'; ctx.font = `${sz * 1.25}px ${F_NUM}`;
  const lt = p.alive ? (left >= 1000 ? (left / 1000).toFixed(2) + 'km' : Math.round(left) + 'm') : '—';
  outlined('🏁 ' + lt, x0 + bw, y + sz * 1.15, left < 150 ? '#ffd84a' : '#ffffff', 5);
  ctx.textAlign = 'center'; ctx.font = `${sz * 0.75}px ${F_NUM}`;
  const zn = race.zoneOf(p), zl = zn && BIOME_LOOK[zn.biome];
  outlined(zl ? zl.name : '✔ ' + p.finishes, x0 + bw / 2, y + sz, zl ? zl.col : '#bfffd6', 3);
  // 진행 바: 이번 라운드 구간 위에 모든 레이서
  const by = y + sz * 1.6, bh = Math.max(8, sz * 0.42);
  ctx.fillStyle = 'rgba(26,6,48,0.55)'; rrect(x0 - 4, by - 4, bw + 8, bh + 8, (bh + 8) / 2); ctx.fill();
  const prog = clamp((p.x - from) / Math.max(1, fx - from), 0, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; rrect(x0, by, bw, bh, bh / 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,79,184,0.55)'; rrect(x0, by, Math.max(bh, bw * prog), bh, bh / 2); ctx.fill();
  // 결승 체커
  for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) { ctx.fillStyle = (i + j) % 2 ? '#111' : '#fff'; ctx.fillRect(x0 + bw - 8 + i * 5, by - 3 + j * (bh + 6) / 3, 5, (bh + 6) / 3); }
  // Q 라인: 지금 이 위치보다 앞에 있어야 생존
  if (f && p.alive) {
    const rest = race.racers.filter(r => r.alive && r.nextFin === f.idx).sort((a, b) => b.x - a.x);
    const slotsLeft = Math.min(CFG.surviveRank, race.participants(f)) - f.order.length;
    if (slotsLeft > 0 && rest.length > slotsLeft) {
      const q = rest[slotsLeft - 1];
      const qx = x0 + bw * clamp((q.x - from) / Math.max(1, fx - from), 0, 1);
      ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(qx, by - 7); ctx.lineTo(qx, by + bh + 7); ctx.stroke();
      ctx.font = `${sz * 0.5}px ${F_NUM}`; ctx.textAlign = 'center'; outlined('CUT', qx, by + bh + 7 + sz * 0.55, '#ffd84a', 3);
    }
  }
  const dr = Math.max(4, bh * 0.62);
  for (const r of race.racers) {
    if (!r.alive || r.isPlayer) continue;
    const k = r.nextFin > p.nextFin ? 1 : r.nextFin < p.nextFin ? 0 : clamp((r.x - from) / Math.max(1, fx - from), 0, 1);
    const dx = x0 + bw * k, dy = by + bh / 2;
    ctx.globalAlpha = r.shielded ? 0.55 : 1;
    ctx.fillStyle = `hsl(${r.hue},90%,55%)`; ctx.beginPath(); ctx.arc(dx, dy, dr, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#1a0630'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (p.alive) {
    const dx = x0 + bw * prog, dy = by + bh / 2;
    ctx.fillStyle = '#ff4fb8'; ctx.beginPath(); ctx.arc(dx, dy, dr * 1.45, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3.5; ctx.stroke();
  }
}

function drawStandings(race, fs, compact) {
  const p = race.player, list = race.ranked;
  const rowH = clamp(fs * 0.5, 15, 23), font = rowH * 0.68;
  const w = clamp(rowH * 8.6, 132, 205), x = W - w - 10;
  const top = (compact ? 50 : 60) + 6;
  const maxRows = Math.max(4, Math.min(10, Math.floor((H - top - (compact ? 150 : 190)) / rowH - 0.8)));
  let rows = list.slice();
  if (rows.length > maxRows) {
    const pi = rows.indexOf(p);
    let s = clamp(pi - Math.floor(maxRows / 2), 0, rows.length - maxRows);
    rows = rows.slice(s, s + maxRows);
  }
  // 안전(위)과 하트 −1(아래)을 띠로 갈라 놓는다
  const cut = rows.findIndex(r => r.rank > CFG.surviveRank), band = cut > 0 ? rowH * 0.78 : 0, yOf = i => top + i * rowH + (cut >= 0 && i >= cut ? band : 0), tall = rows.length * rowH + band;
  ctx.fillStyle = 'rgba(26,6,48,0.5)'; rrect(x - 6, top - 4, w + 12, tall + 8, 8); ctx.fill();
  if (cut >= 0) { ctx.fillStyle = 'rgba(255,40,80,0.3)'; rrect(x - 6, yOf(cut) - band, w + 12, tall + top + 4 - (yOf(cut) - band), 8); ctx.fill(); }
  if (band) { const by = yOf(cut) - band; ctx.fillStyle = '#ff3b5c'; ctx.fillRect(x - 6, by, w + 12, band - 2); ctx.font = `${band * 0.72}px ${F_KR}`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(`▲ 안전   ▼ ${CFG.rankOut ? '탈락' : '하트 −1'}`, x + w / 2, by + band * 0.7); }
  HUD.standBottom = top + tall + 4;
  ctx.font = `${font}px ${F_NUM}`;
  rows.forEach((r, i) => {
    const y = yOf(i), rank = r.rank;
    if (r.isPlayer) { ctx.fillStyle = 'rgba(255,79,184,0.55)'; rrect(x - 4, y, w + 8, rowH, 5); ctx.fill(); }
    const ty = y + rowH * 0.74;
    ctx.textAlign = 'right'; ctx.fillStyle = rank <= CFG.surviveRank ? '#fff' : '#ff9aac'; ctx.fillText(String(rank), x + rowH * 0.9, ty);
    ctx.fillStyle = `hsl(${r.hue},90%,55%)`; ctx.beginPath(); ctx.arc(x + rowH * 1.4, y + rowH / 2, rowH * 0.3, 0, TAU); ctx.fill();
    if (r.isPlayer) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.textAlign = 'left';
    ctx.globalAlpha = r.state === 'race' ? 1 : 0.55;
    ctx.fillStyle = r.isPlayer ? '#fff' : `hsl(${r.hue},100%,85%)`;
    let nm = r.isPlayer ? 'YOU' : r.name; if (CFG.debug && r.role) nm = r.role[0] + '·' + nm;
    ctx.fillText(nm.slice(0, 7), x + rowH * 1.9, ty);
    ctx.globalAlpha = 1;
    // 오른쪽: 확정 순위 / 거리 차 / 내구도
    ctx.textAlign = 'right';
    if (r.lockRank) { ctx.fillStyle = '#3dff7a'; ctx.fillText('✔' + r.lockRank, x + w, ty); }
    else if (!r.isPlayer && p.alive) { const g = (r.x - p.x) / PX_PER_M; ctx.fillStyle = g > 0 ? '#ffd0d8' : '#d0ffe0'; ctx.fillText((g > 0 ? '+' : '') + Math.round(g), x + w, ty); }
    else if (r.isPlayer) { ctx.fillStyle = '#fff'; ctx.fillText('♥' + r.dur, x + w, ty); }
    // 내구도 점 (작게)
    if (!r.isPlayer) {
      ctx.textAlign = 'left';
      const px = x + rowH * 1.9 + ctx.measureText(nm.slice(0, 7)).width + 5, pr = Math.max(1.6, rowH * 0.09);
      for (let k = 0; k < r.maxDur; k++) { ctx.fillStyle = k < r.dur ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.arc(px + k * pr * 2.8, y + rowH / 2, pr, 0, TAU); ctx.fill(); }
    }
  });
}

function drawSpeed(race, fs, compact) {
  const p = race.player, f = View.focus || p;
  const x = 16, yb = H - 14;
  const big = fs * (compact ? 1.15 : 1.4);
  ctx.textAlign = 'left';
  ctx.font = `${big}px ${F_NUM}`;
  const kmh = Math.round(f.kmh);
  const sc = f.boostT > 0 ? '#ffb02b' : '#ffffff';
  outlined(String(kmh), x, yb, sc, 7);
  const w1 = ctx.measureText(String(kmh)).width;
  ctx.font = `${big * 0.38}px ${F_NUM}`; outlined('km/h', x + w1 + 6, yb, '#e6dcff', 4);
  // 내구도
  const hy = yb - big - 6, hs = Math.max(9, fs * 0.3);
  HUD.speedTop = hy - hs * 1.6; HUD.hearts = { x: x + 6, y: hy - hs * 1.5, w: p.maxDur * hs * 2.5 + hs * 0.4, h: hs * 3 };
  for (let i = 0; i < p.maxDur; i++) {
    const hx = x + 6 + i * hs * 2.5, on = i < p.dur;
    ctx.save(); ctx.translate(hx + hs, hy); heartPath(ctx, 0, 0, hs * 1.05);
    ctx.fillStyle = on ? (p.dur === 1 ? (Math.sin(View.time * 10) > 0 ? '#ff3b5c' : '#ff9aa8') : '#ff4fb8') : 'rgba(30,0,40,0.45)';
    ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#1a0630'; ctx.stroke();
    if (!on) { ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-hs * 0.5, -hs * 0.5); ctx.lineTo(hs * 0.5, hs * 0.5); ctx.stroke(); }
    ctx.restore();
  }
  let bx = x + 10 + p.maxDur * hs * 2.5;
  ctx.font = `${fs * 0.42}px ${F_NUM}`;
  if (p.boostT > 0) { outlined('⚡ CRASH POWER', bx, hy + fs * 0.15, '#ffb02b', 4); bx += ctx.measureText('⚡ CRASH POWER').width + 10; }
  else if (p.invT > 0 && p.alive) { outlined('SHIELD ' + p.invT.toFixed(1), bx, hy + fs * 0.15, '#7ff0ff', 4); bx += ctx.measureText('SHIELD 0.0').width + 10; }
  // 수동 점프 쿨다운
  if (CFG.manualJump && p.alive && !document.body.classList.contains('slots-left')) {   // 왼쪽 아이템 배치에서는 메인 버튼이 점프 준비를 보여 준다
    const ready = p.jumpCd <= 0 && p.grounded && p.state === 'race';
    const k = CFG.jumpCd > 0 ? 1 - clamp(p.jumpCd / CFG.jumpCd, 0, 1) : 1;
    const jw = fs * 1.5, jh = fs * 0.4, jy = hy - jh * 0.5;
    ctx.fillStyle = 'rgba(26,6,48,0.6)'; rrect(bx, jy, jw, jh, jh / 2); ctx.fill();
    ctx.fillStyle = ready ? '#3dff7a' : '#8a7aa8'; rrect(bx, jy, Math.max(jh, jw * k), jh, jh / 2); ctx.fill();
    ctx.font = `${jh * 0.72}px ${F_NUM}`; ctx.textAlign = 'center'; ctx.fillStyle = '#1a0630'; ctx.fillText('JUMP', bx + jw / 2, jy + jh * 0.78); ctx.textAlign = 'left';
    bx += jw + 8;
  } else if (!CFG.manualJump && p.alive) { ctx.font = `${fs * 0.32}px ${F_NUM}`; outlined('JUMP OFF', bx, hy + fs * 0.12, '#9a8ab8', 3); bx += ctx.measureText('JUMP OFF').width + 10; }
  // 슬립스트림 표시
  if (CFG.slip && p.alive && p.slip > 0.15) {
    ctx.font = `${fs * 0.36}px ${F_NUM}`;
    ctx.globalAlpha = 0.55 + 0.45 * p.slip;
    outlined('≋ SLIP ' + Math.round(p.slip * CFG.slipStr * 100) + '%', bx, hy + fs * 0.13, '#7ff0ff', 3);
    ctx.globalAlpha = 1;
  }
  // 상세: 앞뒤 경쟁자와 속도차
  if (CFG.hudDetail && p.alive && !race.tutor) {
    let ahead = null, behind = null;
    for (const o of race.racers) {
      if (o === p || !o.alive) continue;
      const d = o.x - p.x;
      if (d > 0 && (!ahead || d < ahead.x - p.x)) ahead = o;
      if (d <= 0 && (!behind || d > behind.x - p.x)) behind = o;
    }
    ctx.font = `${fs * 0.36}px ${F_NUM}`;
    let ly = hy - fs * 0.75;
    const line = (o, lbl, mine) => {
      if (!o) return;
      const dv = Math.round((p.vx - o.vx) * KMH), gap = Math.abs(o.x - p.x) / PX_PER_M;
      const can = mine ? race.canCrash(p, o) && !o.shielded && !p.shielded : race.canCrash(o, p) && !o.shielded && !p.shielded;
      const col = can ? (mine ? '#ffd84a' : '#ff4f6a') : '#e6dcff';
      const need = mine ? race.crashNeed(p, o) : race.crashNeed(o, p);
      const tail = CFG.crashMode === 'OFF' ? '' : can ? (mine ? ' ⚡CRASH' : ' ⚠') : (Number.isFinite(need) ? ' (+' + Math.max(0, Math.round(need)) + ')' : '');
      outlined(`${lbl} ${o.name} ${gap.toFixed(0)}m Δ${dv >= 0 ? '+' : ''}${dv}${tail}`, x, ly, col, 3.5);
      ly -= fs * 0.46;
    };
    line(behind, '▼', false); line(ahead, '▲', true);
    HUD.speedTop = ly + fs * 0.1;
  }
}

// 화면 밖 경쟁자 화살표 (앞 = 오른쪽, 뒤 = 왼쪽). 위협은 빨갛게.
// 왼쪽은 속도/내구도 HUD 위, 오른쪽은 순위표 아래 ~ 점프 버튼 위 구간에만 쌓는다.
function drawEdges(race, fs) {
  const p = race.player, f = View.focus || p, th = HUD.threat;
  const items = [];
  for (const o of race.racers) {
    if (o === f || !o.alive) continue;
    const s = View.toScreen(o.x, o.y);
    if (s.x > 10 && s.x < W - 10 && s.y > 0 && s.y < H) continue;
    const gap = (o.x - f.x) / PX_PER_M;
    if (Math.abs(gap) > 160) continue;
    items.push({ o, s, gap, right: gap > 0 });
  }
  const sp = fs * 0.5;
  const ranges = { true: [HUD.standBottom + 10, H - (HUD.jumpH || 120) - (CFG.items ? 56 : 14)], false: [CFG.coins ? Math.max(H * 0.26, HUD.coinBottom + fs * 0.45) : H * 0.26, Math.min(H - fs * 3.6, (HUD.speedTop || H) - fs * 0.5)] };
  for (const side of [true, false]) {
    const [lo, hi] = ranges[side];
    const cap = Math.max(1, Math.floor((hi - lo) / sp));
    const L = items.filter(i => i.right === side).sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap)).slice(0, Math.min(4, cap));
    L.sort((a, b) => a.s.y - b.s.y);
    let prev = -1e9;
    L.forEach(it => {
      const ey = Math.max(prev + sp, clamp(it.s.y, lo, hi));
      it.ey = Math.min(ey, hi); prev = it.ey;
    });
    for (let i = L.length - 2; i >= 0; i--) if (L[i].ey > L[i + 1].ey - sp) L[i].ey = L[i + 1].ey - sp;
    L.forEach(it => {
      const threat = th && th.o === it.o;
      const ex = side ? W - 12 : 12, ey = it.ey;
      const sz = fs * (threat ? 0.5 : 0.36);
      ctx.save(); ctx.translate(ex, ey); if (!side) ctx.scale(-1, 1);
      ctx.fillStyle = threat ? (Math.sin(View.time * 18) > 0 ? '#ff3b5c' : '#ffd0d8') : `hsl(${it.o.hue},90%,58%)`;
      ctx.strokeStyle = '#1a0630'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-sz, -sz * 0.75); ctx.lineTo(-sz, sz * 0.75); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      ctx.font = `${fs * 0.3}px ${F_NUM}`; ctx.textAlign = side ? 'right' : 'left';
      const tx = side ? ex - sz - 5 : ex + sz + 5;
      const label = threat ? `⚠ ${it.o.name} Δ+${Math.round(th.dv)}` : `${it.o.name} ${it.gap > 0 ? '+' : ''}${Math.round(it.gap)}m`;
      outlined(label, tx, ey + fs * 0.11, threat ? '#ff4f6a' : '#ffffff', 3);
    });
  }
  // 위협이 화면 안이어도 왼쪽에 경고
  if (th && th.close && !items.some(i => i.o === th.o)) {
    ctx.font = `${fs * 0.42}px ${F_NUM}`; ctx.textAlign = 'left';
    outlined(`⚠ ${th.o.name} Δ+${Math.round(th.dv)}`, 14, CFG.coins ? Math.max(H * 0.24, HUD.coinBottom + fs * 0.45) : H * 0.24, Math.sin(View.time * 18) > 0 ? '#ff3b5c' : '#ffd0d8', 4);
  }
}
function drawTicker(fs, compact) {
  if (!FX.ticker.length) return;
  // 하단 가운데 (속도 HUD와 점프 버튼 사이)
  ctx.font = `${fs * 0.3}px ${F_NUM}`; ctx.textAlign = 'center';
  const lh = fs * 0.4, y0 = H - 12 - (CFG.items && CFG.itemBar ? 52 : 0); // 테스트 바 위
  FX.ticker.slice(0, 3).forEach((t, i) => { ctx.globalAlpha = clamp(t.life, 0, 1) * (1 - i * 0.22); outlined(t.text, W / 2, y0 - i * lh, t.col, 3); });
  ctx.globalAlpha = 1;
}
function drawRoundCard(fs) {
  const c = FX.roundCard;
  if (!c) return;
  const a = clamp(Math.min(c.t * 5, (3.4 - c.t) * 3), 0, 1);
  const res = c.result, chip = clamp(fs * 0.62, 18, 30);
  const n = Math.min(res.length, 12), w = n * (chip + 6) + 20;
  const x0 = (W - w) / 2, y0 = fs * 2.6;
  ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(26,6,48,0.7)'; rrect(x0, y0, w, chip + fs * 0.9, 10); ctx.fill();
  ctx.font = `${fs * 0.34}px ${F_NUM}`; ctx.textAlign = 'center';
  outlined('ROUND ' + (c.idx + 1) + ' RESULT', W / 2, y0 + fs * 0.4, '#ffd84a', 3);
  res.slice(0, n).forEach((r, i) => {
    const cx = x0 + 10 + i * (chip + 6) + chip / 2, cy = y0 + fs * 0.6 + chip / 2;
    ctx.fillStyle = `hsl(${r.hue},90%,52%)`; ctx.beginPath(); ctx.arc(cx, cy, chip / 2, 0, TAU); ctx.fill();
    ctx.lineWidth = r.isPlayer ? 4 : 2; ctx.strokeStyle = r.isPlayer ? '#fff' : '#1a0630'; ctx.stroke();
    ctx.font = `${chip * 0.5}px ${F_NUM}`;
    outlined(r.q ? String(r.pos) : r.exempt ? '♥' : '✕', cx, cy + chip * 0.18, r.q ? '#fff' : '#ff4f6a', 3);
  });
  ctx.globalAlpha = 1;
}
function drawBannersHUD(fs) {
  FX.banners.forEach((b, i) => {
    const k = b.life / b.max, t = 1 - k;
    const sc = t < 0.12 ? 0.6 + t / 0.12 * 0.5 : t < 0.2 ? 1.1 - (t - 0.12) / 0.08 * 0.1 : 1;
    ctx.save(); ctx.globalAlpha = clamp(k * 4, 0, 1) * (i ? 0.5 : 1);
    const y = H * 0.3 + i * fs * 1.5;
    ctx.translate(W / 2, y); ctx.scale(sc, sc); ctx.textAlign = 'center';
    const size = fitFont(fs * 1.25, b.text, W * 0.8);
    const col = b.col || `hsl(${(View.time * 400) % 360},100%,65%)`;
    outlined(b.text, 0, 0, col, Math.max(6, size * 0.16));
    if (b.sub) { fitFont(fs * 0.42, b.sub, W * 0.8, F_KR); outlined(b.sub, 0, size * 0.62, '#ffffff', 4); }
    ctx.restore();
  });
}
function drawPopsHUD(fs) {
  FX.pops.forEach((q, i) => {
    const k = q.life / q.max;
    ctx.save(); ctx.globalAlpha = clamp(k * 3, 0, 1); ctx.textAlign = 'center';
    const size = q.size * clamp(H / 700, 0.6, 1);
    ctx.font = `${size}px ${F_NUM}`;
    outlined(q.text, W / 2, H * 0.52 + q.y + i * size * 1.05, q.col, 6);
    ctx.restore();
  });
}
function drawCountdown(race, fs) {
  const c = Math.ceil(race.countdown - 0.2);
  const t = race.countdown - Math.floor(race.countdown);
  ctx.save(); ctx.textAlign = 'center';
  const s = fs * 3 * (0.8 + t * 0.4);
  ctx.font = `${s}px ${F_NUM}`;
  outlined(c > 0 ? String(c) : 'GO', W / 2, H * 0.5 + s * 0.35, c > 0 ? '#ffffff' : '#3dff7a', 10);
  ctx.font = `${fs * 0.48}px ${F_KR}`;
  outlined(race.tutor ? '' : `${CFG.surviveRank}등 안에 들어오세요!` + (CFG.rankOut ? '' : ` ${CFG.surviveRank + 1}등부터 하트 −1`), W / 2, H * 0.5 + s * 0.35 + fs * 0.9, '#fff', 4);
  ctx.restore();
}
function drawDebugHUD(race, fs) {
  ctx.font = '12px monospace'; ctx.textAlign = 'left';
  const p = race.player;
  const lines = [
    `fps ${HUD.fps.toFixed(0)}  racers ${race.racers.length}  contacts ${race.contacts.size}  parts ${FX.parts.length}`,
    `t ${race.time.toFixed(1)}  curFin ${race.curFin}  finishes ${race.world.finishes.length}  pads ${race.world.pads.length}  terrain ${race.world.terrain.ys.length}`,
    `player vx ${Math.round(p.vx * KMH)} |v| ${Math.round(p.kmh)} ${p.state} inv ${p.invT.toFixed(1)} ghost ${p.ghostT.toFixed(1)} boost ${p.boostT.toFixed(1)} air ${p.airTime.toFixed(2)} chg ${p.charge.toFixed(2)}`,
    `역할 ${Object.entries(race.roles.holder).map(([k, h]) => k[0] + ':' + (h ? h.name : '-')).join(' ')}  내 주행수준 ${race.paceLv.toFixed(2)}  선택LV ${race.stats.ai.sel}  실행 ${race.stats.ai.exec}`,
    `seed ${race.seed} preset ${CFG.preset} mode ${CFG.crashMode} build ${LAB.BUILD}`,
  ];
  const y0 = H * 0.62;
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(10, y0 - 14, Math.min(W - 20, 620), lines.length * 15 + 8);
  ctx.fillStyle = '#9fffb0'; lines.forEach((l, i) => ctx.fillText(l, 16, y0 + i * 15));
}
LAB.HUD = HUD;
