'use strict';
// =====================================================================
//  LAB 07 튜토리얼 화면: tutor.js 의 say 를 크게 보여 주고, 실제로 눌러야 할 버튼을 빛나게 한다
// =====================================================================
const Tut = { dim: 0, sig: '', id: '', at: 0 };
const touchUI = () => matchMedia('(pointer: coarse)').matches;
// 강조할 실제 버튼. null 이면 전부 끈다
function tutorMark(say) {
  const el = say && say.key === 'item' ? 'slotFront' : say && say.key === 'main' ? 'jumpBtn' : '', sig = el + (say ? say.act || '' : '');
  if (sig === Tut.sig) return;
  Tut.sig = sig;
  for (const id of ['jumpBtn', 'slotFront']) { const b = document.getElementById(id); b.classList.toggle('tut-on', id === el); b.classList.toggle('tut-up', id === el && say.act === 'release'); }
}
function tutorReset(on) { tutorMark(null); Tut.dim = 0; document.body.classList.toggle('tutor', !!on); }

function tutorText(txt, y, px, col, k = 1) {
  ctx.save(); ctx.translate(W / 2, y); ctx.scale(k, k); ctx.textAlign = 'center';
  px = fitFont(px, txt, W * 0.86, F_KR); outlined(txt, 0, 0, col, Math.max(6, px * 0.2)); ctx.restore();
}
// 키보드 그림: press = 톡톡, hold = 눌린 채, release = 올라온 채 ▲
function drawKey(label, y, fs, act) {
  const t = View.time, h = fs * 1.15, down = act === 'hold' ? 1 : act === 'release' ? 0 : Math.sin(t * 9) > 0 ? 1 : 0;
  ctx.save(); ctx.font = `${fs * 0.62}px ${F_NUM}`; ctx.textAlign = 'center';
  const w = Math.max(h, ctx.measureText(label).width + fs * 1.5), x = W / 2 - w / 2, d = fs * 0.2, oy = down ? d : 0;
  ctx.fillStyle = '#5b3f86'; rrect(x, y + d, w, h, fs * 0.28); ctx.fill();
  ctx.fillStyle = down ? '#ffe25a' : '#ffffff'; ctx.strokeStyle = '#1a0630'; ctx.lineWidth = 4; rrect(x, y + oy, w, h, fs * 0.28); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#1a0630'; ctx.fillText(label, W / 2, y + oy + h * 0.69);
  if (act === 'release') { const b = Math.abs(Math.sin(t * 8)) * fs * 0.3; ctx.font = `${fs * 0.8}px ${F_NUM}`; outlined('▲', x + w + fs * 0.7, y + h * 0.8 - b, '#ff4fb8', 5); }
  ctx.restore();
}
const tutorKey = say => say.key === 'item' ? 'E' : isAuto() || say.act !== 'press' ? 'SPACE' : 'W';

// SCENE 00: 이게 나, 목표는 하나
function drawTutorStart(race, fs) {
  const p = race.player, t = View.time, s = View.toScreen(p.x, p.y), b = Math.abs(Math.sin(t * 5)) * fs * 0.6, r = R * View.eff(), y = s.y - r - fs * 2.8 - b, c = Math.ceil(race.countdown - 0.2);
  ctx.save(); ctx.strokeStyle = '#ffe25a'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(s.x, s.y, r * (1.7 + 0.25 * Math.sin(t * 8)), 0, TAU); ctx.stroke();
  ctx.fillStyle = '#ffe25a'; ctx.strokeStyle = '#1a0630'; ctx.lineWidth = 6; ctx.beginPath();
  for (const [dx, dy] of [[0, 1.1], [-0.7, 0], [-0.28, 0], [-0.28, -0.8], [0.28, -0.8], [0.28, 0], [0.7, 0]]) ctx.lineTo(s.x + dx * fs, y + dy * fs);
  ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
  tutorText(`${CFG.surviveRank}등 안에 들어오세요!`, H * 0.17, fs * 1.5, '#ffffff');
  tutorText(c > 0 ? String(c) : 'GO!', H * 0.17 + fs * 1.9, fs * 1.6, '#3dff7a');
}
// SCENE 03: 세 박자 중 지금 할 것
function drawTutorSteps(step, y, fs) {
  const L = ['점프', '꾹 누르기', '착지 직전 떼기'], gap = fs * 0.5, f = Math.min(fs * 0.62, W * 0.042), h = f * 1.9;
  ctx.save(); ctx.font = `${f}px ${F_KR}`; ctx.textAlign = 'left';
  const ws = L.map(s => ctx.measureText(s).width + f * 1.6); let x = W / 2 - (ws.reduce((a, b) => a + b, 0) + gap * 2) / 2;
  L.forEach((s, i) => {
    const on = step === i; ctx.fillStyle = on ? '#ffe25a' : 'rgba(26,6,48,0.7)'; ctx.strokeStyle = on ? '#ffffff' : 'rgba(255,255,255,0.4)'; ctx.lineWidth = 3;
    rrect(x, y - h * 0.68, ws[i], h, h / 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = on ? '#1a0630' : '#ffffff'; ctx.fillText(s, x + f * 0.8, y); x += ws[i] + gap;
  });
  ctx.restore();
}
function drawTutorHUD(race, fs, compact) {
  const p = race.player, t = View.time, say = race.phase === 'run' ? race.say : null;
  ctx.textBaseline = 'alphabetic';
  Tut.dim += ((say && say.key && race.scale < 0.2 ? 0.48 : 0) - Tut.dim) * 0.2;
  if (Tut.dim > 0.01) {                                     // 기다리는 동안 둘레를 어둡게 해 내 캐릭터와 버튼을 돋보이게 한다
    const s = View.toScreen(p.x, p.y), g = ctx.createRadialGradient(s.x, s.y, fs * 2, s.x, s.y, fs * 8);
    g.addColorStop(0, 'rgba(20,0,50,0)'); g.addColorStop(1, `rgba(20,0,50,${Tut.dim})`); ctx.fillStyle = g; ctx.fillRect(-200, -200, W + 400, H + 400);
  }
  drawSpeed(race, fs, compact); drawItemHUD(race, fs); drawPopsHUD(fs); tutorMark(say);
  if (race.phase === 'countdown') { drawTutorStart(race, fs); return; }
  if (!say) { drawBannersHUD(fs); return; }
  const y = H * (compact ? 0.24 : 0.22), id = say.big + (say.act || '');
  if (say.steps != null) { drawTutorSteps(say.steps, y, fs); return; }
  if (Tut.id !== id) { Tut.id = id; Tut.at = t; }
  const q = clamp((t - Tut.at) / 0.22, 0, 1), k = 0.6 + 0.4 * q + Math.sin(q * Math.PI) * 0.25;   // 뜰 때 한 번 튀어 오른다
  tutorText(say.big, y, fs * (say.small ? 1.05 : say.hearts ? 1.2 : 1.55), say.tone === 'retry' ? '#ffd08a' : say.tone === 'good' ? '#3dff7a' : say.act === 'release' ? '#ff8ad8' : '#ffffff', k);
  if (say.sub) tutorText(say.sub, y + fs * 1.15, fs * 0.8, '#ff9aac');
  if (say.key && !touchUI()) drawKey(tutorKey(say), y + fs * 0.45, fs, say.act);
  if (say.hearts && HUD.hearts) { const h = HUD.hearts, e = 6 + Math.sin(t * 9) * 5; ctx.save(); ctx.strokeStyle = '#ffe25a'; ctx.lineWidth = 5; rrect(h.x - e, h.y - e, h.w + e * 2, h.h + e * 2, 14); ctx.stroke(); ctx.restore(); }
}

Bus.on('tutor', tone => { if (tone === 'good') { sfx('good'); buzz(30); } else if (tone === 'ask') sfx('count', 1); });
Bus.on('crash', (w, l) => {                                  // 하이라이트: 맞은 쪽의 하트가 깨지는 것까지 보여 준다
  if (!LAB.race || !LAB.race.tutor || !w.isPlayer) return;
  callout(l.x, l.y - R * 5, '♥ −1', '#ff4f6a', 64, 1.6); FX.zoomKick = 0.14; FX.shake += 14;
  burst(l.x, l.y, 40, { min: 300, max: 1500, cols: ['#ff4f6a', '#ffd84a', '#fff'], type: 'star', size: 16, g: 1200, drag: 1, life: 1.1 });
});
