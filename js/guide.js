'use strict';
// =====================================================================
//  LAB 07 RACER GUIDE: 아이템 · 바이옴 한두 줄 설명 + 짧은 반복 그림, 그리고 이번 판에 겪은 것 추천
//  그림은 게임의 아이템 아이콘(itemfx.js)과 바이옴 색(biomefx.js)을 그대로 쓴다
// =====================================================================
const GUIDE = {
  nitro: { mark: '🔥', tip: '폭발적인 가속! 이때 앞사람을 들이받으면 CRASH.', more: '1.5초 동안 크게 빨라지고 공격력도 오른다.' },
  bubble: { mark: '🫧', tip: '공격을 딱 한 번 막아 준다. 위험할 때 켜기.', more: '5초 안에 오는 CRASH · 미사일 · 소리폭탄 하나를 막고 터진다.' },
  missile: { mark: '🚀', tip: '땅을 따라 달려가 맞은 상대를 크게 늦춘다.', more: '나를 향해 오면 점프로 넘을 수 있다.' },
  sound: { mark: '🎶', tip: '내 주변 모두를 공중으로 날려 버린다.', more: '원이 다 조여들면 터진다. 그 전에 원 밖으로 나가면 피한다.' },
  stealth: { mark: '👻', tip: '투명해져서 부딪히지 않고 지나간다. 조금 더 빨라진다.', more: '4초 동안 CRASH를 당하지 않는다. 미사일과 소리폭탄은 맞는다.' },
  ORIGINAL: { mark: '🌿', tip: '공중에서 꾹, 착지 직전에 떼면 PERFECT 가속!', more: '특별한 규칙 없이 점프와 착지로 겨룬다.' },
  CITY: { mark: '🏙️', tip: '빨간 감속 발판은 점프로 넘고, 파란 발판은 밟기.', more: '잘 넘으면 바로 가속 발판에 내려앉는다.' },
  SPACE: { mark: '🪐', tip: '중력이 약한 곳에서는 점프! 나는 동안 계속 빨라진다.', more: '중력이 강한 곳은 몸이 무거워져 땅에서 겨룬다.' },
  VOLCANO: { mark: '🌋', tip: '붉은 분화구는 점프, 검은 분화구는 그대로 달리기.', more: '붉은 곳은 슈퍼점프 + 가속, 검은 곳에서 뛰면 폭발해 잠깐 멈춘다.' },
  SKY: { mark: '☁️', tip: '높이 솟은 뒤 결승선까지 쭉 내리막!', more: '내려오는 동안 붙은 속도로 순위를 뒤집자.' },
  ICE: { mark: '❄️', tip: '가속은 약하지만 한번 붙은 속도가 오래 간다.', more: '내리막과 PERFECT로 속도를 벌어 미끄러지자.' },
};
const guideName = id => ITEMS[id] ? ITEMS[id].label : id;

// 이번 판에 겪은 것 한 줄씩: 아이템 1 (맞은 것 우선) + 바이옴 1 (탈락한 곳 우선)
function guideTips(race) {
  const s = race.stats, L = [], used = Object.entries(s.item.used).sort((a, b) => b[1] - a[1])[0];
  if (s.item.hitBy) L.push({ id: s.item.hitBy, why: '맞았다' }); else if (used) L.push({ id: used[0], why: '써 봤다' });
  const z = race.zoneOf(race.player), ran = Object.keys(s.bio).filter(b => GUIDE[b] && b !== 'ORIGINAL');
  L.push({ id: z && z.biome !== 'ORIGINAL' ? z.biome : ran.pop() || 'ORIGINAL', why: '달려 봤다' });
  return L;
}

// ---------- 반복 그림 (2.4초 한 바퀴) ----------
function guideBall(g, x, y, r, hue, a = 1) {
  g.save(); g.globalAlpha = a; g.fillStyle = `hsl(${hue},90%,62%)`; g.strokeStyle = '#1a0630'; g.lineWidth = r * 0.16; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = '#1a0630'; for (const d of [0.1, 0.55]) { g.beginPath(); g.arc(x + r * d, y - r * 0.1, r * 0.13, 0, TAU); g.fill(); }
  g.restore();
}
function guideWord(g, s, x, y, px, col) { g.font = `${px}px ${F_NUM}`; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = px * 0.28; g.strokeStyle = '#1a0630'; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); }
// 각 장면: u = 0~1 진행, G = 땅 높이, r = 공 반지름. 돌려주는 [x, y] 에 내 공을 그린다 (null 이면 장면이 직접 그렸다)
const GUIDE_ART = {
  nitro(g, u, t, w, h, G, r) {
    const hit = u > 0.6 ? (u - 0.6) / 0.4 : 0, x = w * (u < 0.3 ? 0.12 + u * 0.3 : 0.21 + (u - 0.3) * 1.35), y = G - r;
    if (u > 0.3) { g.fillStyle = '#ff7a1f'; g.beginPath(); g.moveTo(x, y - r * 0.8); g.lineTo(x - r * (3.4 + Math.sin(t * 40) * 0.6), y); g.lineTo(x, y + r * 0.8); g.fill(); }
    guideBall(g, w * (0.68 + hit * 0.45), y - Math.sin(hit * Math.PI) * h * 0.4, r, 200); if (hit) guideWord(g, 'CRASH!', w * 0.5, h * 0.3, h * 0.17, '#ffd84a');
    return [x, y];
  },
  bubble(g, u, t, w, h, G, r) {
    const x = w * 0.5, y = G - r;
    if (u < 0.55) { drawItemIcon(g, 'missile', w * u * 0.76, y, r * 0.9, t); g.strokeStyle = '#9ff0ff'; g.fillStyle = 'rgba(120,225,255,.35)'; g.lineWidth = 4; g.beginPath(); g.arc(x, y, r * 1.7, 0, TAU); g.fill(); g.stroke(); } else guideWord(g, '막았다!', x, h * 0.36, h * 0.15, '#7ff0ff');
    return [x, y];
  },
  missile(g, u, t, w, h, G, r) {
    const y = G - r, hit = u > 0.6; if (!hit) drawItemIcon(g, 'missile', w * (0.22 + u * 0.87), y, r * 0.9, t); else guideWord(g, '느려짐', w * 0.66, h * 0.38, h * 0.15, '#ff6a7d');
    guideBall(g, w * (0.78 - (hit ? (u - 0.6) * 0.4 : 0)), y, r, 200); return [w * 0.16, y];
  },
  sound(g, u, t, w, h, G, r) {
    const x = w * 0.5, y = G - r, b = Math.max(0, u - 0.5) * 2, up = Math.sin(b * Math.PI) * h * 0.45;
    g.save(); g.globalAlpha = 1 - b; g.strokeStyle = '#c65bff'; g.lineWidth = 4; g.beginPath(); g.arc(x, y, b ? h * 0.6 * b + r : h * 0.55 * (1 - u) + r, 0, TAU); g.stroke(); g.restore();
    guideBall(g, w * 0.27, y - up, r, 200); guideBall(g, w * 0.73, y - up, r, 52); if (b) guideWord(g, '♪', x, h * 0.35, h * 0.26, '#ff9df0'); return [x, y];
  },
  stealth(g, u, t, w, h, G, r) {
    const x = w * (u * 1.1 - 0.05), y = G - r; guideBall(g, w * 0.55, y, r, 200); guideBall(g, x, y, r, 322, 0.45);
    g.setLineDash([5, 5]); g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r * 1.2, 0, TAU); g.stroke(); g.setLineDash([]); return null;
  },
  ORIGINAL(g, u, t, w, h, G, r, hop) { const s = u < 0.15 ? '점프' : u < 0.52 ? '꾹!' : u < 0.63 ? '떼기!' : 'PERFECT'; guideWord(g, s, w * 0.5, h * 0.2, h * 0.15, u < 0.52 ? '#fff' : '#ffd84a'); return [w * (u * 1.1 - 0.05), hop(0.15, 0.62, 0.48)]; },
  CITY(g, u, t, w, h, G, r, hop) {
    for (const [a, b, c] of [[0.3, 0.46, '#ff1430'], [0.6, 0.78, '#00d9ff']]) { g.fillStyle = c; g.strokeStyle = '#fff'; g.lineWidth = 3; g.fillRect(w * a, G - 7, w * (b - a), 12); g.strokeRect(w * a, G - 7, w * (b - a), 12); }
    if (u > 0.6 && u < 0.85) guideWord(g, '▶▶', w * 0.69, h * 0.36, h * 0.16, '#fff'); return [w * (u * 1.1 - 0.05), hop(0.24, 0.6, 0.42)];
  },
  SPACE(g, u, t, w, h, G, r, hop) { for (let i = 0; i < 4; i++) guideWord(g, '▲', w * (0.2 + i * 0.2), G - h * (0.08 + (t * 0.35 + i * 0.3) % 0.6), h * 0.09, '#b79bff'); return [w * (u * 1.1 - 0.05), hop(0.15, 0.95, 0.55)]; },
  VOLCANO(g, u, t, w, h, G, r, hop) {
    for (const [a, c] of [[0.28, '#ff4a1c'], [0.7, '#16131c']]) { g.fillStyle = c; g.beginPath(); g.ellipse(w * a, G + 2, w * 0.1, h * 0.07, 0, 0, TAU); g.fill(); }
    for (let i = 0; i < 3; i++) {
      const f = h * (0.14 + 0.06 * Math.sin(t * 11 + i * 2)), q = w * (0.22 + i * 0.06), k = (t * 0.5 + i / 3) % 1;
      g.fillStyle = '#ffd84a'; g.beginPath(); g.moveTo(q - 5, G); g.lineTo(q, G - f); g.lineTo(q + 5, G); g.fill();
      g.fillStyle = `rgba(30,26,36,${0.6 * (1 - k)})`; g.beginPath(); g.arc(w * (0.66 + i * 0.04), G - k * h * 0.45, h * (0.05 + k * 0.07), 0, TAU); g.fill();
    }
    guideWord(g, 'JUMP', w * 0.28, h * 0.22, h * 0.13, '#ffd84a'); guideWord(g, '✕', w * 0.7, h * 0.3, h * 0.17, '#ff3b5c'); return [w * (u * 1.1 - 0.05), hop(0.28, 0.56, 0.5)];
  },
  SKY(g, u, t, w, h, G, r, hop, ground) { const x = w * u * 1.05; return [x, ground(Math.min(x, w)) - r]; },
  ICE(g, u, t, w, h, G, r, hop, ground) {
    const x = w * (u < 0.3 ? u * u * 3.9 : 0.35 + (u - 0.3) * 0.95), y = ground(Math.min(x, w)); g.strokeStyle = '#fff'; g.lineWidth = 3;
    for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(x - r * (1 + i), y - i * 5); g.lineTo(x - r * (2.4 + i), y - i * 5); g.stroke(); }
    return [x, y - r];
  },
};
function drawGuideArt(g, id, w, h, t) {
  const u = (t % 2.4) / 2.4, r = h * 0.11, G = h * 0.8, B = ITEMS[id] ? 'ORIGINAL' : id, L = BIOME_LOOK[B], bg = g.createLinearGradient(0, 0, 0, h);
  skyOf(B, 190).forEach((c, i) => bg.addColorStop(i / 2, css(c))); g.fillStyle = bg; g.fillRect(0, 0, w, h);
  const ground = id === 'SKY' ? x => h * (x < w * 0.3 ? 0.85 - x / w * 1.5 : 0.4 + (x / w - 0.3) * 0.65) : id === 'ICE' ? x => h * Math.min(0.8, 0.4 + x / w * 1.15) : () => G;
  g.beginPath(); g.moveTo(-9, h + 9); for (let x = -9; x <= w + 9; x += 6) g.lineTo(x, ground(Math.max(0, x))); g.lineTo(w + 9, h + 9); g.closePath(); g.fillStyle = css(L.top); g.fill(); g.strokeStyle = css(L.edge); g.lineWidth = 4; g.stroke();
  const hop = (a, b, top) => { const q = clamp((u - a) / (b - a), 0, 1); return G - r - 4 * top * h * q * (1 - q); };
  const me = GUIDE_ART[id](g, u, t, w, h, G, r, hop, ground); if (me) guideBall(g, me[0], me[1], r, 322);
}

const Guide = (() => {
  const $ = id => document.getElementById(id), box = $('guide');
  let cards = [], raf = 0, back = null;
  function loop() {
    raf = requestAnimationFrame(loop); const t = performance.now() / 1000;
    for (const c of cards) { const g = c.getContext('2d'); g.setTransform(2, 0, 0, 2, 0, 0); drawGuideArt(g, c.dataset.id, c.width / 2, c.height / 2, t); }
  }
  const card = id => `<div class="gd-card" data-guide="${id}"><canvas width="360" height="180" data-id="${id}"></canvas><div><b>${GUIDE[id].mark} ${guideName(id)}</b><p>${GUIDE[id].tip}</p><small>${GUIDE[id].more}</small></div></div>`;
  function open(from, id) {                                  // from: 닫으면 돌아갈 화면, id: 바로 보여 줄 항목
    back = from; $('gdItems').innerHTML = ITEM_IDS.map(card).join(''); $('gdBiomes').innerHTML = BIOMES.map(card).join('');
    from.classList.add('hidden'); box.classList.remove('hidden'); box.scrollTop = 0; cards = [...box.querySelectorAll('canvas')]; cancelAnimationFrame(raf); loop();
    const el = id && box.querySelector(`[data-guide="${id}"]`); if (el) { el.classList.add('on'); el.scrollIntoView({ block: 'center' }); }
  }
  function close() { cancelAnimationFrame(raf); box.classList.add('hidden'); back.classList.remove('hidden'); }
  $('gdClose').addEventListener('click', close);
  return { open, close, isOpen: () => !box.classList.contains('hidden') };
})();
