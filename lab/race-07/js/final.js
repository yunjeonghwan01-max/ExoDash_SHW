'use strict';
// =====================================================================
//  결승선 드라마: 접근(관중석 · 하늘 · 심장박동 · 함성) → 마지막 승부(내 순위에 맞는 한 줄) → 통과 연출
//  모두 실제 레이스 상태만 읽는다. 순위나 속도는 건드리지 않는다.
// =====================================================================
const STRETCH = 300;   // m
const heartRule = p => CFG.rankElim && !CFG.endless && !CFG.rankOut && p.dur > 1;   // 순위 밖이어도 하트 하나로 버틸 수 있다
const Final = {
  k: 0, left: 1e9, beatT: 0, round: -1, stat: null,
  reset() { this.k = 0; this.left = 1e9; this.beatT = 0; this.round = -1; this.stat = null; Sfx.crowd(0); },
  update(race, rdt) {
    const p = race.player, on = !race.tutor && CFG.finishFx && race.phase === 'run' && p.alive && LAB.state === 'play';
    this.left = on ? race.finLeft(p) : 1e9;
    const t = on ? clamp((STRETCH - this.left) / STRETCH, 0, 1) : 0;
    this.k += (t - this.k) * Math.min(1, rdt * (t > this.k ? 4 : 1.5));
    this.stat = t > 0 ? this.situation(race, p) : null;
    if (CFG.sound) Sfx.crowd(LAB.state === 'play' ? this.k * this.k : 0);
    if (t <= 0) return;
    if (this.round !== p.nextFin) { this.round = p.nextFin; this.beatT = 0; banner('FINAL STRETCH', this.stat.text, this.stat.col, 1.3); sfx('stretch'); }
    this.beatT -= rdt;
    if (this.beatT <= 0) { this.beatT = lerp(0.72, 0.3, t); sfx('heart', 0.35 + 0.5 * t * (this.stat.tense ? 1 : 0.5)); }
  },
  // 현재 순위가 뜻하는 것 한 줄
  situation(race, p) {
    const f = race.finishFor(p), L = race.racers.filter(r => r.alive && r.nextFin === f.idx).sort((a, b) => b.x - a.x);
    const i = L.indexOf(p), done = f.order.length, rank = done + i + 1, slots = Math.min(CFG.surviveRank, race.participants(f));
    const ah = L[i - 1], bh = L[i + 1], m = o => Math.max(1, Math.round(Math.abs(o.x - p.x) / PX_PER_M)) + 'm';
    if (rank > slots + 1) { const cut = L[slots - done - 1]; return { rank, text: `${rank - slots}명 더 제쳐야 ${heartRule(p) ? '하트를 지킨다' : '생존'}${cut ? ' · ' + m(cut) : ''}`, col: '#ff4f6a', o: ah, tense: true }; }
    if (rank === slots + 1) return { rank, text: ah ? `${ah.name}만 잡으면 ${heartRule(p) ? '하트를 지킨다' : '생존'}! ${m(ah)}` : heartRule(p) ? '하트 위기!' : '탈락 위기!', col: '#ff4f6a', o: ah, tense: true };
    if (rank === slots && bh) return { rank, text: `TOP ${slots} 사수! 뒤에 ${bh.name} ${m(bh)}`, col: '#ffd84a', o: bh, tense: true };
    if (rank === 1) return { rank, text: bh ? `선두를 지켜라! 뒤에 ${bh.name} ${m(bh)}` : '우승이 눈앞!', col: '#ffe14a', o: bh, tense: !!bh && p.x - bh.x < 15 * PX_PER_M };
    return { rank, text: ah ? `우승까지 ${ah.name} ${m(ah)}` : `${ordinal(rank)} 유지!`, col: '#7ff0ff', o: ah, tense: false };
  },
};

// 관중석 + 깃발 + 바닥 화살표: 결승선 앞 260m부터 실제 트랙 옆에 존재한다
function drawStands(world, vb) {
  if (!CFG.finishFx) return;
  const T = world.terrain;
  for (const f of world.finishes) {
    const a = Math.max(vb.l - 100, f.x - 260 * PX_PER_M), b = Math.min(vb.r + 100, f.x + 45 * PX_PER_M);
    if (a >= b) continue;
    ctx.save();
    const hype = f.resolved ? 0.4 : 0.35 + 0.65 * Final.k, t = View.time;
    const line = (off, w, col) => { ctx.beginPath(); for (let x = a; x <= b; x += 60) { const y = T.heightAt(x) - off; x === a ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke(); };
    ctx.globalAlpha = 0.85;
    line(150, 150, 'rgba(60,24,104,0.55)'); line(226, 8, '#ffd84a'); line(76, 6, 'rgba(255,255,255,0.75)');
    for (let row = 1; row >= 0; row--) for (let i = Math.floor(a / 52); i * 52 < b; i++) {
      const h = hash(i * 2 + row), x = i * 52 + row * 26, jump = Math.max(0, Math.sin(t * (6 + h * 5) + h * 20)) * 20 * hype;
      ctx.fillStyle = `hsl(${Math.floor(h * 360)},75%,${row ? 62 : 72}%)`;
      ctx.beginPath(); ctx.arc(x, T.heightAt(x) - 108 - row * 56 - jump, 17, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (let i = Math.floor(a / 620); i * 620 < b; i++) {
      const x = i * 620, y = T.heightAt(x) - 226, w = Math.sin(t * 7 + i) * 10;
      ctx.strokeStyle = '#1a0630'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 110); ctx.stroke();
      ctx.fillStyle = i % 2 ? '#ff4fb8' : '#ffd84a'; ctx.beginPath(); ctx.moveTo(x, y - 110); ctx.lineTo(x + 78, y - 88 + w); ctx.lineTo(x, y - 62); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}
// 바닥 화살표 + 결승 테이프 (지형 위에 그린다)
function drawFinishFloor(world, vb) {
  if (!CFG.finishFx) return;
  const T = world.terrain, t = View.time;
  for (const f of world.finishes) {
    const a = Math.max(vb.l - 100, f.x - 260 * PX_PER_M), b = Math.min(vb.r + 100, f.x);
    if (a >= b && f.x < vb.l || f.x - 260 * PX_PER_M > vb.r) continue;
    ctx.save();
    if (!f.resolved) {
      ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const sh = (t * 420) % 150;
      for (let x = Math.ceil(a / 150) * 150 + sh; x < b - 40; x += 150) {
        const y = T.heightAt(x) + 46; ctx.globalAlpha = 0.25 + 0.6 * clamp(1 - (f.x - x) / 7800, 0, 1);
        ctx.beginPath(); ctx.moveTo(x - 16, y - 18); ctx.lineTo(x + 6, y); ctx.lineTo(x - 16, y + 18); ctx.stroke();
      }
      // 아직 아무도 통과하지 않은 결승 테이프
      ctx.globalAlpha = 1;
      if (!f.order.length) { const y = T.heightAt(f.x); ctx.strokeStyle = '#ff2b55'; ctx.lineWidth = 12; ctx.beginPath(); for (let k = 0; k <= 6; k++) ctx.lineTo(f.x + Math.sin(t * 9 + k) * 7, y - k * 24); ctx.stroke(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke(); }
    }
    ctx.restore();
  }
}

// 마지막 구간 HUD: 큰 남은 거리 + 내 상황 한 줄 (결승 바 바로 아래, 시야 중앙은 비운다)
function drawFinalHUD(race, fs, compact) {
  const s = Final.stat;
  if (!s) return;
  const y = fs * (compact ? 2.5 : 2.6), left = Final.left, beat = Math.max(0, Final.beatT) * 2;
  ctx.save(); ctx.textAlign = 'center';
  if (!FX.banners.length) {
    const size = fitFont(fs * 0.62, s.text, W * 0.44, F_KR);
    const w = ctx.measureText(s.text).width + (s.o ? size * 1.3 : 0);
    ctx.fillStyle = 'rgba(26,6,48,0.62)'; rrect(W / 2 - w / 2 - 12, y - size * 0.95, w + 24, size * 1.35, size * 0.5); ctx.fill();
    if (s.o) { ctx.fillStyle = hsl(s.o.hue, 55); ctx.beginPath(); ctx.arc(W / 2 - w / 2 + size * 0.45, y - size * 0.28, size * 0.42, 0, TAU); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
    outlined(s.text, W / 2 + (s.o ? size * 0.65 : 0), y, s.col, 4);
  }
  if (left < 100) {
    const size = fs * (1.5 + 0.9 * (1 - left / 100)) * (1 + 0.08 * beat);
    ctx.globalAlpha = 0.85; ctx.font = `${size}px ${F_NUM}`;
    outlined(Math.max(1, Math.ceil(left)) + 'm', W / 2, y + fs * 0.5 + size * 0.8, left < 30 ? '#ff4f6a' : '#ffd84a', 8);
  }
  ctx.restore();
}

// ---------- 통과 순간 ----------
// 통과 카드: 순위 · 얻은 점수 · 누적 점수 · 하트. 달리는 동안 잠깐 떠 있다가 사라진다
function finishCard(race, pos, hurt) { FX.fin = { pos, pt: POINTS[pos - 1] || 0, total: race.score, dur: race.player.dur, max: race.player.maxDur, hurt, t: 0 }; FX.roundCard = null; }
function heartPath(c, x, y, s) { c.beginPath(); c.moveTo(x, y + s * 0.9); c.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.8, y - s * 1.1, x, y - s * 0.35); c.bezierCurveTo(x + s * 0.8, y - s * 1.1, x + s * 1.5, y - s * 0.1, x, y + s * 0.9); c.closePath(); }
function drawFinishCard(fs) {
  const c = FX.fin; if (!c) return;
  const a = clamp(Math.min(c.t * 6, (3 - c.t) * 4), 0, 1), h = fs * 1.15, y = H * 0.3 + fs * 1.25, hs = fs * 0.28;
  const L = [[c.pos + '위', c.hurt ? '#ff9aac' : '#ffffff', 0.72], ['+' + c.pt + ' PT', c.pt ? '#ffd84a' : '#a99ac4', 0.82], ['누적 ' + c.total + ' PT', '#7ff0ff', 0.52]];
  ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'left';
  const ws = L.map(([s, , k]) => { ctx.font = `${fs * k}px ${F_NUM}`; return ctx.measureText(s).width + fs * 0.55; }), w = ws.reduce((p, v) => p + v, 0) + c.max * hs * 2.5 + fs * 0.7;
  let x = W / 2 - w / 2; ctx.fillStyle = 'rgba(26,6,48,0.8)'; ctx.strokeStyle = c.hurt ? '#ff4f6a' : c.pos === 1 ? '#ffd84a' : '#3dff7a'; ctx.lineWidth = 3; rrect(x, y, w, h, h / 2); ctx.fill(); ctx.stroke(); x += fs * 0.5;
  L.forEach(([s, col, k], i) => { ctx.font = `${fs * k}px ${F_NUM}`; outlined(s, x, y + h * 0.5 + fs * k * 0.36, col, 4); x += ws[i]; });
  for (let i = 0; i < c.max; i++) { const lost = c.hurt && i === c.dur, on = i < c.dur || lost && c.t < 0.5, s = hs * (lost ? 1 + Math.max(0, 0.5 - c.t) * 1.6 : 1); heartPath(ctx, x + hs + i * hs * 2.5, y + h / 2, s); ctx.fillStyle = on ? lost ? '#ffffff' : '#ff4f8a' : 'rgba(255,255,255,0.16)'; ctx.fill(); ctx.strokeStyle = lost ? '#ff4f6a' : 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2; ctx.stroke(); }
  ctx.restore();
}
function confetti(x, y, n, vx, cols) { burst(x, y - 120, n, { min: 200, max: 1500, cols, type: 'shard', size: 9 * clamp(0.8 / View.eff(), 1, 2), g: 900, drag: 1.6, life: 2, vx: vx * 0.75 }); }
Bus.on('finish', (r, pos, q, f, exempt) => {
  const race = LAB.race, p = race && race.player;
  if (!p) return;
  // 내가 막 통과했는데 바로 뒤따라 들어온 경우: 얼마나 아슬아슬했는지 알려준다
  if (!r.isPlayer) {
    const me = f.order.find(o => o.isPlayer), him = f.order[pos - 1];
    if (CFG.finishFx && q && me && him && him.name === r.name && pos === f.order.indexOf(me) + 2 && him.t - me.t < 0.35) { tick(`${r.name} +${(him.t - me.t).toFixed(2)}초`, hsl(r.hue, 70)); pop(`${r.name}보다 ${(him.t - me.t).toFixed(2)}초 빨랐다!`, '#ffd84a', 28); }
    return;
  }
  if (exempt && CFG.rankElim && !CFG.endless) {      // 순위 밖: 하트 하나로 버틴다
    finishCard(race, pos, true); banner(`${pos}위 · ♥ −1`, `${CFG.surviveRank}등 밖! 남은 하트 ${p.dur}개${p.dur === 1 ? ' — 마지막 기회' : ' · 계속 달려요!'}`, '#ff4f6a', 2.4);
    flash('#ff3b5c', 0.4); FX.shake += 16; buzz([60, 40, 60]); sfx('heartLoss'); burst(r.x, r.y, 26, { min: 200, max: 900, cols: ['#ff4f6a', '#ff9aac', '#fff'], type: 'shard', size: 10, g: 1200, drag: 1, life: 1 }); return;
  }
  finishCard(race, pos, false);
  if (exempt) { banner(ordinal(pos).toUpperCase() + ' · 탈락 면제', '순위 탈락 OFF / 무한 생존 모드', '#ffd84a', 1.6); return; }
  if (!q) return;                                    // 탈락 연출은 playerOut
  const slots = Math.min(CFG.surviveRank, race.participants(f) + 1), heal = CFG.finishHeal > 0 ? ' · ♥+' + CFG.finishHeal : '';
  if (!CFG.finishFx) {
    banner(pos === 1 ? '1ST!! QUALIFIED' : ordinal(pos).toUpperCase() + ' · QUALIFIED', '다음 레이스로!' + heal, '#3dff7a', 1.8); flash('#fff8c0', 0.35); sfx('qualify', pos); FX.zoomKick = -0.08;
    burst(r.x, r.y, 40, { min: 300, max: 1100, cols: ['#fff', '#111', '#ffd84a', '#ff4fb8'], type: 'star', size: 9, life: 1 });
    return;
  }
  const me = f.order[pos - 1], prev = f.order[pos - 2], gap = prev ? me.t - prev.t : 9;
  const won = race.stats.rank150 - pos;               // 마지막 150m에서 제친 수
  const notes = [];
  if (won > 0) notes.push(`막판 ${won}명 역전!`);
  if (gap < 0.2) notes.push(`${prev.name}와 ${gap.toFixed(2)}초 차`);
  const last = pos === slots && pos > 1, clutch = won > 0 || gap < 0.2;
  const near = pos > 1 && pos >= slots - 1;             // 생존 순위 끝 두 자리: 살아남았다는 안도감
  const head = pos === 1 ? '🏆 1위! 우승!' : last ? `${pos}위! 아슬아슬 생존!` : near ? `${pos}위! 살았다!` : `${pos}위! 멋져요!`;
  banner(head, (notes.join(' · ') || (near ? '하트를 지켰다! 다음 레이스로!' : '다음 레이스로!')) + heal, pos === 1 ? '#ffd84a' : near ? '#3dff7a' : '#7ff0ff', 1.9);
  if (pos === 1) { sfx('win'); setTimeout(() => { if (LAB.race === race && r.alive) confetti(r.x, r.y, 80, r.vx, ['#ffd84a', '#fff', '#2bf0ff']); }, 500); FX.slowT = 0.4; FX.slowScale = 0.4; flash('#fff3b0', 0.5); confetti(r.x, r.y, 120, r.vx, ['#ffd84a', '#fff', '#ffb02b', '#ff4fb8', '#2bf0ff']); for (let i = 0; i < 3; i++) wave(r.x, r.y, ['#ffd84a', '#ffffff', '#ff4fb8'][i], 2400 - i * 600, 18 - i * 3); FX.shake += 12; }
  else if (near || clutch) { FX.slowT = 0.28; FX.slowScale = 0.45; flash('#d0ffe0', 0.35); confetti(r.x, r.y, 60, r.vx, ['#3dff7a', '#fff', '#ffd84a']); wave(r.x, r.y, '#3dff7a', 2000, 14); FX.shake += 8; }
  else { flash('#e0fbff', 0.28); confetti(r.x, r.y, 70, r.vx, ['#7ff0ff', '#fff', '#ff4fb8']); wave(r.x, r.y, '#7ff0ff', 1800, 12); }
  FX.zoomKick = -0.1; sfx('qualify', pos); sfx('cheer', pos === 1 ? 1 : 0.7); buzz(pos === 1 ? [40, 40, 90] : 50);
});
// 탈락: 왜, 얼마나 아깝게 떨어졌는지
Bus.on('playerOut', (r, reason) => {
  const race = LAB.race;
  let sub = '하트 0';
  if (reason === 'BREAK') { const e = [...r.mem.m.values()].filter(x => x.hitMe).sort((a, b) => b.t - a.t)[0]; if (e) sub = `${e.name}에게 부서졌다`; }
  else {
    const f = race.world.finishes.find(x => x.idx === race.curFin) || {}, cut = (f.order || []).filter(o => o.q).pop(), left = race.finLeft(r);
    sub = !cut ? '결승선 생존 순위 밖' : left < 1e8 && left > 0 ? `결승선 ${left < 10 ? left.toFixed(1) : Math.round(left)}m 앞 · 마지막 자리는 ${cut.name}` : `마지막 자리는 ${cut.name}`;
  }
  if (reason === 'RANK' && !CFG.rankOut) sub = '마지막 하트까지 잃었다 · ' + sub;
  LAB.outText = sub;
  if (reason === 'BREAK') burst(r.x, r.y, 60, { min: 200, max: 1400, cols: [hsl(r.hue, 45), hsl(r.hue, 62), '#fff'], type: 'shard', size: 15, g: 1500, drag: 1, life: 1.4 });
  banner(reason === 'BREAK' ? 'DESTROYED' : 'ELIMINATED', sub, '#ff3b5c', 2.2);
  FX.slowT = 0.6; FX.slowScale = 0.3; flash('#ff3b5c', 0.4);
  if (CFG.sound) Sfx.eliminated();
});
LAB.Final = Final;
