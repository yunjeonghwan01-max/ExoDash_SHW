'use strict';
(() => {
// =====================================================================
//  ExoDASH — 속도와 도파민 (구 BALL RUSH · MOCHI RUSH. 세이브 키·디버그 객체 이름은 호환을 위해 유지)
// =====================================================================
const $ = id => document.getElementById(id);
const canvas = $('game');
let ctx = canvas.getContext('2d'); // fxLayer 가 잠깐 오프스크린으로 바꿔 그린다
let W = 0, H = 0, DPR = 1;
// FW/FH = 캔버스 전체 크기. HUD는 노치·홈 바(safe area)를 피한 영역(withSafe) 안에 그린다
// withSafe 안에서는 W/H 가 safe 영역 크기로 바뀌고 원점이 safe 영역 왼쪽 위로 옮겨진다
let FW = 0, FH = 0, safeOn = false;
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
// 화면 전체 채우기 (safe 영역 안에서 호출해도 노치 쪽까지 덮음)
function fillScreen() { if (safeOn) ctx.fillRect(-SAFE.l, -SAFE.t, FW, FH); else ctx.fillRect(0, 0, W, H); }
// 글자가 maxW 보다 넓으면 글꼴을 줄인다. 실제 사용한 크기를 돌려준다
function fitFont(px, text, maxW, fam = F_NUM) {
  ctx.font = `${px}px ${fam}`;
  const w = ctx.measureText(text).width;
  if (w > maxW && w > 0) { px = Math.max(8, px * maxW / w); ctx.font = `${px}px ${fam}`; }
  return px;
}
// HUD 기본 글자 크기: 가로가 좁거나 세로가 낮으면(가로 모드 폰) 작아진다
function hudFs() { return clamp(Math.min(W * 0.05, H * 0.075), 22, 58); }

// ---------- utils ----------
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const smooth = t => t * t * (3 - 2 * t);
function hash(i) {
  let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function fmtComma(n) { return Math.floor(n).toLocaleString('en-US'); }
// 1억 2345만 처럼 한국식 단위
// 인게임용 짧은 영어 단위: 12,345 / 1.23M / 4.5B ...
function fmtShort(n) {
  n = Math.floor(n);
  if (n < 100000) return fmtComma(n);
  const u = [['Qa', 1e15], ['T', 1e12], ['B', 1e9], ['M', 1e6], ['K', 1e3]];
  for (const [k, v] of u) if (n >= v) { const q = n / v; return (q >= 100 ? q.toFixed(0) : q >= 10 ? q.toFixed(1) : q.toFixed(2)) + k; }
  return fmtComma(n);
}
function fmtKR(n) {
  n = Math.floor(n);
  if (n < 10000) return fmtComma(n);
  const units = [['경', 1e16], ['조', 1e12], ['억', 1e8], ['만', 1e4]];
  const out = [];
  let rest = n;
  for (const [u, v] of units) {
    if (rest >= v) {
      const q = Math.floor(rest / v);
      rest -= q * v;
      out.push(q.toLocaleString('en-US') + u);
      if (out.length >= 2) break;
    } else if (out.length) break;
  }
  return out.join(' ');
}
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const cx = ax + dx * t - px, cy = ay + dy * t - py;
  return Math.sqrt(cx * cx + cy * cy);
}

// ---------- tuning ----------
const STEP = 10;          // 지형 점 간격(px)
const G = 2300;           // 중력
const R = 26;             // 공 반지름
const THRUST = 1300;      // 꾹 눌렀을 때 가속
const DRAG = 0.00034;     // 공기저항 (속도^2)
const ROLL = 140;         // 손 뗐을 때 구름 마찰
const KMH = 0.12;         // px/s → km/h 표시 배율
const MAX_SPEED = 5600;
const PX_PER_M = 30;
const START_X = 200;
const JUMP_VY = 1750;
const PERFECT_WIN = 0.2;  // 떼고 나서 이 시간 안에 착지하면 PERFECT
const GREAT_WIN = 0.42;
const MIN_AIR = 0.32;
const BIG_AIR = 0.9;       // 이 이상 떠 있던 점프는 LATE = 전복, EARLY = 휘청     // 이 이상 떠 있어야 착지 판정
const COIN_SPACING = 1.7;  // 자석으로 거의 다 먹으니 맵 코인 간격을 넓혀 경제 유지
const MAGNET_R = 170;     // 평소 코인 자석 반경
const MAGNET_GOLD = 260;   // GOLD RUSH 중
const MAGNET_FEVER = 380;  // FEVER 중
const AIR_PTS = 15000;    // 체공 점수 기본값 (x 체공시간^1.7 x 배율)
const SPEED_MILESTONES = [200, 250, 300, 350, 400, 450, 500, 600];
const SAFE_PX = 500 * PX_PER_M;  // 초반 안전 구간 (500m)
const NEAR_PAD = 50;       // 이 거리 안으로 스쳐 지나가면 NEAR MISS
const REVIVE_BASE = 60;    // 부활 비용 (코인)
const REVIVE_WAIT = 4;     // 부활 선택 대기 시간(초)
const PERK_EVERY = 1000;   // 이 거리(m)마다 퍼크 선택
const BIOME_LEN = 2000;    // 바이옴 길이(m)
// 추격하는 붕괴 벽 (VOID): 시간이 지날수록 빨라져서 모든 판이 언젠가 끝난다
const VOID_GRACE = 5;      // 시작 후 정지 시간(초)
const VOID_V0 = 650;       // 출발 속도(px/s)
const VOID_ACC = 10;       // 초당 속도 증가(px/s²)
const VOID_MAX_GAP = 3500; // 이보다 멀어지면 끌려온다 (항상 뒤에 붙어 있음)
const VOID_WARN = 900;     // 이 거리 안이면 경고 연출
// 템포 이벤트 (세트 피스): 일정 거리마다 지형 대신 특별 구간이 나온다
const EV_FIRST = 1500;     // 첫 이벤트 거리(m)
const EV_EVERY = 2500;     // 이후 간격(m)
// 판 중 챌린지: 짧은 제한 시간 목표 (랭킹전 제외)
const CH_FIRST = 22;       // 첫 챌린지 시각(초, playT)
const CH_GAP = [14, 22];   // 챌린지 사이 쉬는 시간(초)
const CH_INTRO = 1.6;      // 인트로 연출(실시간 초) — 이 동안은 타이머가 돌지 않는다
const CH_FLY = 0.35;       // 인트로 카드가 패널로 날아가는 시간
const F_NUM = "'Bungee','Arial Black',sans-serif";
const F_KR = "'Black Han Sans','Malgun Gothic',sans-serif";

// =====================================================================
//  Biomes: BIOME_LEN(m)마다 순환. hue = 배경 색 오프셋, w = 지형 가중치 배수
// =====================================================================
const BIOMES = [
  { name: 'CANDY PLAINS', kr: '캔디 평원', hint: 'SWEET START', hue: 0, dark: 0, col: '#ff9ae8', w: {} },
  { name: 'NEON CITY', kr: '네온 시티', hint: 'BOOSTERS & SWARMS', hue: 40, dark: 0.32, col: '#2bf0ff', w: { speedway: 2.6, gauntlet: 1.8, enemyrush: 2, rollers: 0.6 } },
  { name: 'CLOUD ISLES', kr: '구름 섬', hint: 'LOW GRAVITY & BIG AIR', hue: -60, dark: 0, col: '#bff8ff', w: { lowgrav: 3, jumppad: 2.2, mega: 1.6, coinfall: 1.8, gauntlet: 0.5 } },
  { name: 'LAVA CANYON', kr: '용암 협곡', hint: 'CLIFFS & HUGE DROPS', hue: 115, dark: 0.12, col: '#ff7a2b', w: { bigdrop: 2.6, valley: 2.2, mega: 1.6, stairs: 1.4 } },
];
function biomeIndexAt(m) { return Math.floor(Math.max(0, m) / BIOME_LEN) % BIOMES.length; }

// =====================================================================
//  Terrain: x 간격이 일정한 높이맵 (y는 아래로 +)
// =====================================================================
class Terrain {
  constructor() { this.ys = []; this.offset = 0; this._c = { d: 0, nx: 0, ny: -1 }; }
  get endX() { return (this.offset + this.ys.length - 1) * STEP; }
  push(y) { this.ys.push(y); }
  heightAt(x) {
    const ys = this.ys, n = ys.length;
    const f = x / STEP - this.offset;
    if (f <= 0) return ys[0];
    if (f >= n - 1) return ys[n - 1];
    const i = f | 0, t = f - i;
    return ys[i] + (ys[i + 1] - ys[i]) * t;
  }
  slopeAt(x) {
    const ys = this.ys, n = ys.length;
    let i = Math.floor(x / STEP) - this.offset;
    if (i < 0) i = 0; if (i > n - 2) i = n - 2;
    return (ys[i + 1] - ys[i]) / STEP;
  }
  // 원 중심에서 가장 가까운 지형 위의 점까지 거리와 법선
  closest(px, py, r) {
    const ys = this.ys, lo = this.offset, hi = lo + ys.length - 1;
    let i0 = Math.floor((px - r) / STEP) - 1, i1 = Math.ceil((px + r) / STEP) + 1;
    if (i0 < lo) i0 = lo; if (i1 > hi) i1 = hi;
    let bd = 1e18, bx = px, by = py + 1e9;
    for (let i = i0; i < i1; i++) {
      const ax = i * STEP, ay = ys[i - lo], dx = STEP, dy = ys[i + 1 - lo] - ay;
      let t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const cx = ax + dx * t, cy = ay + dy * t;
      const d = (px - cx) * (px - cx) + (py - cy) * (py - cy);
      if (d < bd) { bd = d; bx = cx; by = cy; }
    }
    const c = this._c, d = Math.sqrt(bd);
    c.d = d;
    if (d > 1e-6) { c.nx = (px - bx) / d; c.ny = (py - by) / d; } else { c.nx = 0; c.ny = -1; }
    return c;
  }
  trim(minX) {
    const k = Math.floor(minX / STEP) - this.offset;
    if (k > 3000) { this.ys.splice(0, k); this.offset += k; }
  }
}

// =====================================================================
//  Track generator: 도파민 지형 조각들을 무한히 이어 붙인다
// =====================================================================
class TrackGen {
  constructor(w) {
    this.w = w; this.T = w.terrain; this.y = 0; this.s = 0; this.last = '';
    this.evNext = START_X + EV_FIRST * PX_PER_M; this.evBag = [];
    this.T.offset = -300; // 출발점 왼쪽에도 땅이 보이도록
    for (let i = 0; i <= 300; i++) this.T.push(0);
  }
  get x() { return this.T.endX; }
  // 처음 ~500m 는 난이도 0 (안전 구간) → 이후 서서히 상승
  diff() { return clamp((this.x - START_X - SAFE_PX) / 120000, 0, 1); }
  early() { return this.x < START_X + SAFE_PX; }
  gy(x) { return this.T.heightAt(x); }

  // 기울기를 부드럽게 to 까지 바꾸며 len 만큼 진행
  seg(len, to) {
    const n = Math.max(1, Math.round(len / STEP)), s0 = this.s;
    for (let k = 1; k <= n; k++) { const s = s0 + (to - s0) * smooth(k / n); this.y += s * STEP; this.T.push(this.y); }
    this.s = to;
  }
  hold(len) {
    const n = Math.max(1, Math.round(len / STEP));
    for (let k = 0; k < n; k++) { this.y += this.s * STEP; this.T.push(this.y); }
  }
  drop(d, ns) { this.y += d; this.T.push(this.y); this.s = ns; }
  ensure(x) { let g = 0; while (this.x < x && g++ < 60) this.next(); }

  start() {
    this.hold(700);
    this.seg(400, 0.3);
    const a = this.x; this.hold(1500);
    this.coinWave(a + 100, this.x - 100, 12, 70);
    this.seg(400, 0.04); this.hold(200);
    this.kicker(0, false);
  }

  next() {
    const d = this.diff();
    const early = this.early();
    // 템포 이벤트: 셋을 섞은 주머니에서 하나씩 (같은 이벤트가 연달아 나오지 않게)
    if (this.x >= this.evNext) {
      this.evNext = this.x + EV_EVERY * PX_PER_M;
      if (!this.evBag.length) {
        this.evBag = ['dive', 'bullet', 'titan'];
        for (let i = this.evBag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [this.evBag[i], this.evBag[j]] = [this.evBag[j], this.evBag[i]]; }
        if (this.evBag[this.evBag.length - 1] === this.lastEv) this.evBag.reverse();
      }
      const t = this.evBag.pop();
      this.lastEv = t; this.last = 'event';
      this['ev_' + t](d);
      return;
    }
    const table = [
      ['kicker', 4], ['mega', 1.4 + d * 2], ['rollers', 3], ['downhill', 2.4], ['valley', 2],
      ['stairs', 1.6], ['bigdrop', 1.2], ['jumppad', 2], ['gauntlet', early ? 0 : 0.9 + d * 3], ['lowgrav', 1.3], ['speedway', 1.2],
      ['coinfall', early ? 0 : 0.5], ['enemyrush', d < 0.1 ? 0 : 0.35 + d * 0.5],
    ];
    const bw = BIOMES[biomeIndexAt((this.x - START_X) / PX_PER_M)].w;
    for (const row of table) if (bw[row[0]] != null) row[1] *= bw[row[0]];
    let tot = 0;
    for (const [n, w] of table) if (n !== this.last) tot += w;
    let r = Math.random() * tot, name = 'kicker';
    for (const [n, w] of table) { if (n === this.last) continue; r -= w; if (r <= 0) { name = n; break; } }
    this.last = name;
    if (name === 'mega') this.kicker(d, true); else this[name](d);
  }

  // ---- objects ----
  coin(x, y, big = false) { this.w.coins.push({ x, y, big, taken: false, t: 0, ph: Math.random() * TAU }); }
  coinLine(x1, x2, n, off = 55) {
    n = Math.max(2, Math.round(n / COIN_SPACING));
    for (let i = 0; i < n; i++) { const x = lerp(x1, x2, n === 1 ? 0.5 : i / (n - 1)); this.coin(x, this.gy(x) - R - off); }
  }
  coinWave(x1, x2, n, amp) {
    n = Math.max(3, Math.round(n / COIN_SPACING));
    for (let i = 0; i < n; i++) {
      const x = lerp(x1, x2, i / (n - 1));
      this.coin(x, this.gy(x) - R - 45 - Math.abs(Math.sin(i / n * TAU * 1.5)) * amp);
    }
  }
  enemy(x, kind = 'ground') {
    const size = rand(46, 56);
    let y = this.gy(x) - size * 0.42;
    if (kind === 'float') y -= rand(30, 70);
    const e = {
      x, y, baseY: y, size, kind, alive: true, ph: rand(0, TAU), dead: 0, rot: 0,
      bob: kind === 'float' ? rand(16, 30) : 0,
      spin: kind === 'spin' ? rand(2.5, 4.5) * (Math.random() < 0.5 ? -1 : 1) : 0,
    };
    this.w.enemies.push(e);
    return e;
  }
  sign(x, text, col) { this.w.signs.push({ x, text, col }); }
  pad(x1, x2, type) { this.w.pads.push({ x1, x2, type, used: false }); }
  ring(x, y) { this.w.rings.push({ x, y, h: 90, taken: false, t: 0 }); }
  traj(x, y, vx, vy, gs, cb) {
    const h = 1 / 60;
    let t = 0, i = 0;
    while (t < 4.5) {
      const sp = Math.hypot(vx, vy);
      vx -= vx * sp * DRAG * 0.45 * h;
      vy += (G * gs - vy * sp * DRAG * 0.45) * h;
      x += vx * h; y += vy * h; t += h; i++;
      if (y + R >= this.T.heightAt(x)) return;
      cb(x, y, t, i);
    }
  }
  // 발사 궤적을 따라 코인/링 배치
  arcObjects(x, y, v, ang, gs, opt) {
    let apex = null;
    const pts = [];
    this.traj(x, y, Math.cos(ang) * v, -Math.sin(ang) * v, gs, (px, py) => {
      pts.push([px, py]);
      if (!apex || py < apex[1]) apex = [px, py];
    });
    const every = Math.round((opt.every || 5) * COIN_SPACING);
    for (let i = every; i < pts.length - 2; i += every) this.coin(pts[i][0], pts[i][1]);
    if (apex && opt.ring) this.ring(apex[0], apex[1]);
    return { apex, pts };
  }

  // ---- features ----
  kicker(d, big) {
    const rise = big ? rand(450, 560) : rand(250, 340);
    const sl = big ? -rand(1.0, 1.2) : -rand(0.62, 0.85);
    this.seg(220, 0);
    const a = this.x; this.hold(rand(280, 460));
    if (Math.random() < 0.55) this.pad(a + 60, a + 210, 'speed'); else this.coinLine(a + 40, this.x - 30, 5);
    this.seg(rise, sl); this.hold(30);
    const lx = this.x, ly = this.y;
    this.drop(big ? rand(350, 600) : rand(100, 220), 0.5);
    this.seg(160, 0.55); this.hold(big ? 3800 : 2700);
    const landEnd = this.x;
    this.seg(700, 0.06);
    const r = this.arcObjects(lx, ly - R - 2, big ? 2200 : 1750, Math.atan(-sl), 1, { ring: Math.random() < 0.6, every: 5 });
    if (big && r.apex && Math.random() < 0.6) this.coin(r.apex[0], r.apex[1] - 140, true);
    if (d > 0.05 && Math.random() < 0.3 + d * 0.4) this.enemy(landEnd - rand(100, 600), Math.random() < 0.3 ? 'float' : 'ground');
  }
  rollers(d) {
    this.seg(200, 0.05);
    const n = randi(3, 6), amp = rand(55, 140), P = rand(480, 720), tilt = 0.06;
    const x0 = this.x, y0 = this.y, N = Math.round(n * P / STEP);
    for (let i = 1; i <= N; i++) { const u = i * STEP; this.T.push(y0 - amp * (1 - Math.cos(TAU * u / P)) / 2 + tilt * u); }
    this.y = this.T.ys[this.T.ys.length - 1]; this.s = tilt;
    for (let j = 0; j < n; j++) {
      const cx = x0 + P * (j + 0.5);
      this.coin(cx, this.gy(cx) - R - 75);
      if (Math.random() < 0.25) { this.coin(cx - 70, this.gy(cx - 70) - R - 60); this.coin(cx + 70, this.gy(cx + 70) - R - 60); }
    }
    if (d > 0.2 && Math.random() < 0.45) this.enemy(x0 + P * randi(1, n - 1));
    this.seg(200, 0.05);
  }
  downhill(d) {
    const s = rand(0.3, 0.55);
    this.seg(380, s);
    const a = this.x, L = rand(1300, 2300);
    this.hold(L);
    if (Math.random() < 0.6) this.pad(a + 100, a + 260, 'speed');
    this.coinWave(a + 350, a + L - 100, randi(8, 14), rand(40, 110));
    const ne = this.early() ? 0 : d < 0.1 ? (Math.random() < 0.5 ? 1 : 0) : randi(1, 1 + Math.floor(d * 3));
    for (let i = 0; i < ne; i++) {
      const k = Math.random();
      this.enemy(a + L * rand(0.45, 0.95), k < 0.3 ? 'float' : k < 0.55 ? 'spin' : 'ground');
    }
    this.seg(450, 0.04);
  }
  valley(d) {
    this.seg(260, 0.05); this.hold(150);
    this.seg(420, rand(0.75, 0.95));
    const vb = this.x; this.hold(rand(200, 380));
    this.seg(rand(480, 620), -rand(1.0, 1.3)); this.hold(30);
    const lx = this.x, ly = this.y, sl = this.s;
    this.drop(rand(250, 450), 0.5); this.seg(160, 0.55); this.hold(4000);
    const le = this.x; this.seg(700, 0.05);
    this.coinLine(vb - 200, vb + 150, 5, 40);
    const r = this.arcObjects(lx, ly - R - 2, 2300, Math.atan(-sl), 1, { ring: true, every: 5 });
    if (r.apex && Math.random() < 0.5) this.coin(r.apex[0], r.apex[1] - 130, true);
    if (d > 0.1 && Math.random() < 0.5) this.enemy(le - rand(200, 800));
  }
  stairs(d) {
    this.seg(220, 0.08);
    const n = randi(3, 5);
    for (let i = 0; i < n; i++) {
      this.hold(rand(140, 220));
      this.seg(160, -rand(0.45, 0.65)); this.hold(20);
      const lx = this.x, ly = this.y, sl = this.s;
      this.drop(rand(140, 240), 0.35); this.seg(120, 0.4); this.hold(rand(750, 950)); this.seg(160, 0.08);
      this.arcObjects(lx, ly - R - 2, 1700, Math.atan(-sl), 1, { every: 6 });
      if (d > 0.25 && Math.random() < 0.25) this.enemy(this.x - rand(80, 200));
    }
  }
  bigdrop(d) {
    this.seg(240, 0); this.hold(260);
    const lx = this.x, ly = this.y;
    this.drop(rand(650, 1000), 0.62); this.seg(140, 0.62); this.hold(3600);
    const le = this.x; this.seg(700, 0.05);
    this.coinLine(lx - 200, lx - 20, 3);
    this.arcObjects(lx, ly - R - 2, 1700, 0, 1, { every: 4 });
    if (d > 0.1 && Math.random() < 0.5) this.enemy(le - rand(100, 600));
  }
  jumppad(d) {
    this.seg(220, 0);
    const a = this.x; this.hold(320);
    this.pad(a + 110, a + 230, 'jump');
    this.hold(1900); this.seg(300, 0.35); this.hold(1300); this.seg(400, 0.04);
    this.arcObjects(a + 170, this.gy(a + 170) - R - 2, Math.hypot(1300, JUMP_VY), Math.atan2(JUMP_VY, 1300), 1, { ring: true, every: 4 });
    if (d > 0.2 && Math.random() < 0.4) this.enemy(this.x - rand(300, 700));
  }
  gauntlet(d) {
    this.seg(320, 0.22);
    const a = this.x;
    this.pad(a + 40, a + 200, 'speed');
    const L = rand(1700, 2400); this.hold(L); this.seg(450, 0.04);
    const n = 2 + Math.floor(d * 4 + Math.random() * 1.5);
    for (let i = 0; i < n; i++) {
      const x = a + 450 + (L - 500) * (i + 0.5) / n + rand(-60, 60);
      const k = Math.random();
      this.enemy(x, k < 0.25 ? 'spin' : k < 0.5 ? 'float' : 'ground');
    }
    this.coinLine(a + 300, a + L - 100, randi(10, 16), 95);
  }
  lowgrav(d) {
    this.seg(220, 0);
    const a = this.x; this.hold(330);
    this.pad(a + 80, a + 240, 'lowgrav');
    this.hold(150);
    this.seg(380, -0.85); this.hold(30);
    const lx = this.x, ly = this.y;
    this.drop(rand(200, 320), 0.45); this.seg(150, 0.48); this.hold(5200); this.seg(700, 0.05);
    this.arcObjects(lx, ly - R - 2, 1700, Math.atan(0.85), 0.42, { ring: true, every: 6 });
  }
  speedway(d) {
    this.seg(260, 0.12);
    const a = this.x; this.hold(2200);
    for (let i = 0; i < 3; i++) { const x = a + 150 + i * 650; this.pad(x, x + 150, 'speed'); }
    this.coinWave(a + 100, a + 2100, 16, 60);
    this.seg(300, 0.02);
    if (d > 0.15) this.enemy(a + 2000);
  }
  // ---- 보너스 이벤트 ----
  // 코인 폭포: 긴 내리막에 코인 3줄
  coinfall() {
    this.sign(this.x + 40, '🪙 COIN FALL', '#ffd84a');
    this.seg(300, 0.42);
    const a = this.x, L = rand(2400, 3000);
    this.hold(L);
    this.pad(a + 60, a + 220, 'speed');
    for (const off of [45, 125, 205]) this.coinLine(a + 250, a + L - 100, 34, off);
    this.coin(a + L * 0.5, this.gy(a + L * 0.5) - R - 300, true);
    this.seg(450, 0.04);
  }
  // 적 러시: 부스터 2개 후 적 떼 → 전부 부수면 RUSH CLEAR 보너스
  enemyrush(d) {
    this.sign(this.x + 40, '⚔ ENEMY RUSH', '#ff4060');
    this.seg(300, 0.2);
    const a = this.x, L = rand(2400, 2900);
    this.hold(L);
    this.pad(a + 60, a + 220, 'speed'); this.pad(a + 520, a + 680, 'speed');
    const n = randi(8, 11 + Math.floor(d * 3)), rush = { total: n, killed: 0, done: false };
    for (let i = 0; i < n; i++) {
      const x = a + 950 + (L - 1050) * (i + 0.5) / n + rand(-30, 30);
      this.enemy(x, Math.random() < 0.25 ? 'spin' : 'ground').rush = rush;
    }
    this.seg(450, 0.04);
  }

  // ---- 템포 이벤트 (세트 피스) ----
  // world.events 에 구간 정보를 남기고, 게임 쪽(updateEvents)에서 연출·판정을 맡는다
  // DIVE: 지면에 달라붙는 긴 급경사 → 바닥 게이트에서 속도 보너스 → 메가 점프
  ev_dive() {
    this.sign(this.x + 60, '⬇ DIVE ZONE', '#2bf0ff');
    this.seg(260, 0);
    const a = this.x; this.hold(500);
    this.pad(a + 120, a + 280, 'speed');
    this.seg(700, 0.7); this.seg(500, 1.35);
    const d0 = this.x; this.hold(rand(2600, 3200));
    for (const off of [50, 140]) this.coinLine(d0 + 100, this.x - 100, 26, off);
    this.seg(900, 0.25); this.seg(500, 0);
    const gate = this.x; this.hold(350);
    this.seg(480, -1.05); this.hold(30);
    const lx = this.x, ly = this.y, sl = this.s;
    this.drop(rand(500, 700), 0.5); this.seg(160, 0.55); this.hold(4800);
    const end = this.x; this.seg(700, 0.05);
    const r = this.arcObjects(lx, ly - R - 2, 2900, Math.atan(-sl), 1, { ring: true, every: 4 });
    if (r.apex) this.coin(r.apex[0], r.apex[1] - 150, true);
    this.w.events.push({ type: 'dive', x: a, glue0: a + 300, gate, lip: lx, end, state: 'idle' });
  }
  // BULLET TIME: 부스터 2개 → 큰 발사대. 떠오르는 순간 실제 궤적 위에 링이 생기고 시간이 느려진다
  ev_bullet() {
    this.sign(this.x + 60, '⏱ BULLET TIME', '#ffcf2b');
    this.seg(260, 0.06);
    const a = this.x; this.hold(900);
    this.pad(a + 100, a + 260, 'speed'); this.pad(a + 520, a + 680, 'speed');
    this.seg(500, -1.0); this.hold(30);
    const lx = this.x;
    this.drop(rand(650, 850), 0.5); this.seg(160, 0.55); this.hold(6200);
    const end = this.x; this.seg(700, 0.05);
    this.w.events.push({ type: 'bullet', x: a, lip: lx, end, state: 'idle' });
  }
  // TITAN CHASE: 완만한 내리막 아레나. 거대한 적이 앞에서 도망친다 (3번 들이받으면 격파)
  ev_titan() {
    this.sign(this.x + 60, '☠ TITAN CHASE', '#ff3b5c');
    this.seg(300, 0.12);
    const a = this.x; this.hold(500);
    this.pad(a + 100, a + 260, 'speed');
    for (let i = 0; i < 4; i++) {
      this.seg(600, rand(0.22, 0.32)); const b = this.x; this.hold(rand(1100, 1500));
      this.coinWave(b + 100, this.x - 100, 10, 60);
      this.seg(600, 0.06); this.hold(rand(500, 800));
    }
    const end = this.x;
    this.seg(400, 0.04);
    this.w.events.push({ type: 'titan', x: a + 300, end, state: 'idle' });
  }
}

// =====================================================================
//  Jelly: 쫀득한 공의 외곽선 (스프링 연결 정점들)
// =====================================================================
class Jelly {
  constructor(n = 24) {
    this.n = n;
    this.r = new Float32Array(n).fill(1);
    this.v = new Float32Array(n);
    this.cs = new Float32Array(n); this.sn = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = i / n * TAU; this.cs[i] = Math.cos(a); this.sn[i] = Math.sin(a); }
  }
  update(dt, velAng, stretch, press, nx, ny, charge) {
    if (dt <= 0) return;
    const n = this.n, sub = 2, h = dt / sub;
    const vc = Math.cos(velAng), vs = Math.sin(velAng);
    for (let s = 0; s < sub; s++) {
      for (let i = 0; i < n; i++) {
        const c = this.cs[i], sn = this.sn[i];
        const along = c * vc + sn * vs;                 // cos(a - velAng)
        let tgt = 1 + stretch * (2 * along * along - 1) - stretch * 0.3;
        if (press) { const d = c * nx + sn * ny; tgt += press * (0.08 * (1 - d * d) - 0.1 * d * d); }
        tgt *= 1 - 0.13 * charge;
        const lap = this.r[(i + n - 1) % n] + this.r[(i + 1) % n] - 2 * this.r[i];
        this.v[i] += (420 * (tgt - this.r[i]) - 10 * this.v[i] + 260 * lap) * h;
      }
      for (let i = 0; i < n; i++) this.r[i] = clamp(this.r[i] + this.v[i] * h, 0.5, 1.7);
    }
  }
  impulse(nx, ny, amt) {
    for (let i = 0; i < this.n; i++) {
      const d = this.cs[i] * nx + this.sn[i] * ny;
      this.v[i] += amt * ((1 - d * d) * 0.9 - d * d * 1.4);
    }
  }
  poke(amt) { for (let i = 0; i < this.n; i++) this.v[i] += (Math.random() - 0.5) * amt; }
}

// 원기둥 주위 공기 흐름(포텐셜 유동) 유선 — 공기를 가르는 연출용
const STREAMS = (() => {
  const out = [];
  for (const c of [0.16, 0.42, 0.78, 1.25, 1.85]) {
    const pts = [];
    let y0 = 0;
    for (let x = 3.4; x >= -5.5; x -= 0.12) {
      let lo = 0.0001, hi = c + 3;
      for (let k = 0; k < 32; k++) {
        const m = (lo + hi) / 2;
        if (m - m / (x * x + m * m) - c > 0) hi = m; else lo = m;
      }
      let y = (lo + hi) / 2;
      if (x >= 0) y0 = y; else y = lerp(y, y0, clamp(-x / 2, 0, 1) * 0.75); // 뒤쪽은 와류처럼 퍼진 채로
      pts.push(x, y);
    }
    out.push(pts);
  }
  return out;
})();

const STARS = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random() * 0.65, s: rand(0.6, 2.2), tw: rand(0, TAU) }));
const LINES = Array.from({ length: 70 }, () => ({ x: rand(-1.5, 1.5), y: rand(-1, 1), len: rand(0.08, 0.35), w: rand(1, 3.2), sp: rand(0.6, 1.5), hue: rand(0, 360) }));

// =====================================================================
//  State
// =====================================================================
let mode = 'menu'; // demo | play | pause | dead
let world, gen, p, jelly, st, cam, skill;
let time = 0, shake = 0, flashA = 0, flashCol = '#fff', slowT = 0, slowScale = 1, hitstop = 0;
let zoomKick = 0, scorePunch = 0, multPunch = 0, boostVis = 0, perfectFlash = 0, boomCd = 0;
let parts = [], waves = [], pops = [], banners = [], trail = [], dust = [];
let reviveShown = false, roulette = null;
// 전시회 랭킹전: 모두 같은 조건 (스킬 Lv1, 부활·코인·미션 없음)
let ranked = false, rankSkill = 'nitro';
let lastInputT = 0, goShownT = 0;
const KIOSK_IDLE = 30; // 결과 화면에서 이 시간(초) 동안 입력이 없으면 메뉴로
let pred = null, deathT = 0, goShown = false, cleanT = 0, saveT = 0, lineAng = 0, lastCamX = 0;
const bgOff = [0, 0, 0, 0, 0];
let bgRefY = 0;
const frameFlags = { invincible: false, noDrag: false, thrust: 0, gold: false };
let goldVis = 0, coinPunch = 0, coinRain = [], flyCoins = [], odPunch = 0;
const GOLD = () => goldVis > 0.5;
let cheatNoCd = false; // 치트: 스킬 쿨타임 0 (` + 1 토글)
const holdPointers = new Set();
let keyHold = false;
const input = { get down() { return holdPointers.size > 0 || keyHold; } };

function baseZoom() { return Math.min(H / 820, W / 1350); }
function speed() { return Math.hypot(p.vx, p.vy); }
// 이번 판 동안 유지되는 보정치 (성장형 스킬 등)
const mods = {};
function resetMods() {
  Object.assign(mods, {
    thrust: 1, drag: 1, limitKm: 0, orbs: 0, // 스킬(OVERDRIVE)용
    // 퍼크용
    magnet: 1, perfectWin: 0, cdMul: 1, coinVal: 0, feverAdd: 0, landBoost: 1, perkThrust: 1, perks: {},
  });
}
resetMods();
function limitKm() { return st.breakKm + mods.limitKm; }
// 폭주 스택별 불꽃 트레일: 1~4 붉은 불꽃(점점 커짐) → 5~7 파란 불꽃 → 8(최대) 검은 불꽃
function flameStyle(n) {
  if (n <= 0) return null;
  if (n <= 4) return { tier: 0, scale: 0.55 + 0.2 * n, power: 0.35 + 0.15 * n, add: true, cols: ['#ffe2a0', '#ff6a2b', '#c4142e'] };
  if (n <= 7) { const k = n - 4; return { tier: 1, scale: 1.35 + 0.18 * k, power: 0.9 + 0.1 * k, add: true, cols: ['#f0fcff', '#3dc8ff', '#1640ff'] }; }
  const k = Math.min(n - 7, 6);
  return { tier: 2, scale: 1.9 + 0.12 * k, power: 1, add: false, cols: ['#000000', '#140320', '#6a0fa0'] };
}
function breakSpeed() { return limitKm() / KMH; }
function sfx(name, ...a) { if (mode === 'play') Sfx[name](...a); }

function newRun(demo) {
  world = { terrain: new Terrain(), coins: [], enemies: [], pads: [], rings: [], signs: [], events: [], sky: null };
  gen = new TrackGen(world);
  gen.start();
  gen.ensure(START_X + 9000);
  const y = world.terrain.heightAt(START_X) - R;
  p = {
    x: START_X, y, vx: 250, vy: 0, grounded: true, airTime: 0, nx: 0, ny: -1, tx: 1, ty: 0,
    rot: 0, spin: 0, charge: 0, airHeld: false, releaseT: -1, lowGravT: 0, noSnapT: 0,
    alive: true, breaker: false, wasBreaker: false, eyeHappy: 0, blinkT: 2, holding: false, hue: lookHue('ball'),
  };
  jelly = new Jelly(24);
  st = {
    score: 0, disp: 0, mult: 1, streak: 0, perfects: 0, kills: 0, coins: 0, maxSpeed: 0, dist: 0,
    feverT: 0, maxMult: 1, coinChain: 0, coinChainT: 0, milestone: 0, distMark: 1000, breakKm: 100, airPts: 0, danger: false,
    feverMax: 7, nearMiss: 0, revives: 0, perkMark: PERK_EVERY, pickPending: false,
    startBest: Save.data.best, startBestDist: Save.data.bestDist || 0, passedBest: false,
    biome: 0, biomeHue: 0, biomeDark: 0,
    scoreBy: {}, wipeWarned: false, playT: 0, voidX: START_X - 1800, voidV: 0, voidEma: 0, voidDanger: 0, beatT: 0, deathReason: null,
    ch: null, chNext: CH_FIRST, chTier: 0, chStreak: 0, chLast: null, ev: null, bullet: false, boss: null,
  };
  chFx = []; confetti = []; warnFx = null; cine = null; lbK = 0; bulletK = 1; chPanelPunch = 0;
  p.shieldT = 0;
  cam = { x: p.x + 300, y: p.y, zoom: baseZoom(), lead: 300, rot: 0 };
  lastCamX = cam.x; bgRefY = cam.y;
  parts = []; waves = []; pops = []; banners = []; trail = []; dust = [];
  coinRain = []; flyCoins = []; goldVis = 0; frameFlags.gold = false;
  resetMods();
  reviveShown = false; roulette = null; $('revive').classList.add('hidden');
  shake = 0; flashA = 0; slowT = 0; hitstop = 0; zoomKick = 0; boostVis = 0; perfectFlash = 0;
  pred = null; deathT = 0; goShown = false;
  const rk = ranked && !demo;
  const def = skillDef(rk ? rankSkill : Save.data.equipped);
  skill = def ? { def, stats: def.stats(rk ? {} : Save.level(def.id)), cd: 0, active: 0 } : null;
  mode = demo ? 'demo' : 'play';
  holdPointers.clear(); keyHold = false;
  updateSkillButton();
}

// =====================================================================
//  Skill API (skills.js 에서 사용)
// =====================================================================
function forwardDir() {
  if (p.grounded) return { x: p.tx, y: p.ty };
  const a = clamp(Math.atan2(p.vy, Math.max(p.vx, 1)), -0.6, 0.6);
  return { x: Math.cos(a), y: Math.sin(a) };
}
const skillApi = {
  get player() { return p; },
  addSpeed(v) { const f = forwardDir(); p.vx += f.x * v; p.vy += f.y * v; },
  addThrust(a) { frameFlags.thrust += a; },
  setInvincible() { frameFlags.invincible = true; },
  setNoDrag() { frameFlags.noDrag = true; },
  setGold() { frameFlags.gold = true; },
  // 점수 배율 추가 (GOLD RUSH 등)
  addMult(v) { st.mult += v; st.maxMult = Math.max(st.maxMult, st.mult); multPunch = Math.max(multPunch, 0.5); },
  // VOID를 뒤로 밀어냄 (NITRO)
  pushVoid(px) {
    if (mode !== 'play' || st.playT < VOID_GRACE) return;
    st.voidX -= px;
    if (st.voidDanger > 0.05) pop('VOID PUSHED BACK!', '#ff2bd6', 30, true);
  },
  get mods() { return mods; },
  // 하늘길 (SKYWAY)
  skyway: {
    open(s) { skyOpen(s); },
    close() { skyClose(); },
    get riding() { return !!world.sky && world.sky.phase === 'ride'; },
  },
  // 앞쪽 하늘에서 진짜 코인을 떨어뜨린다 (공이 곧 지나갈 자리 근처)
  dropCoin() {
    const x = p.x + Math.max(300, p.vx) * rand(0.3, 1.6) + rand(-150, 250);
    const gy = world.terrain.heightAt(x);
    world.coins.push({
      x, y: Math.min(gy, p.y) - rand(450, 750), big: false, taken: false, t: 0, ph: Math.random() * TAU,
      fall: true, vy: rand(100, 300), ty: gy - R - rand(15, 240),
    });
  },
  // 스킬로 코인 지급 (한 번에 1개씩 — 화폐 가치 보호)
  giveCoins(n) {
    st.coins += n;
    if (mode === 'play' && !ranked) Save.addCoins(n);
    mtrack('coins', n);
    addScore(1500 * n * st.mult, 'coin');
    const s = worldToScreen(p.x, p.y);
    flyCoins.push({ x0: s.x, y0: s.y - 20, t: 0, dur: rand(0.45, 0.65), side: rand(-1, 1) });
    st.coinChain++; st.coinChainT = 0.8;
    sfx('coin', st.coinChain);
  },
  fx: {
    overdrive(n, e) {
      odPunch = 1;
      wave(p.x, p.y, '#ff3b5c', 1300 + n * 120, 12 + n);
      wave(p.x, p.y, '#b02bff', 900, 8);
      if (mode === 'play') banner(`OVERDRIVE x${n}`, `SPEED +${e.speedPct}% · LIMIT ${limitKm()} km/h`, '#ff3b5c');
      flash('#ff1a4a', 0.3 + Math.min(0.3, n * 0.03));
      shake += 10 + n * 2; zoomKick = -0.08;
      hitstop = 0.05;
      sfx('overdrive', n);
      burst(p.x, p.y, 30 + n * 6, { min: 300, max: 900 + n * 80, cols: ['#ff3b5c', '#b02bff', '#ffb02b', '#fff'], type: 'spark', life: 0.7 });
      if (mode === 'play' && limitKm() > 400) pop('⚠ KEEP YOUR SPEED UP!', '#ff3b5c', 30, true);
      if (mode === 'play' && n === 5) { banner('BLUE FLAME!!', 'AWAKENED', '#3dc8ff'); wave(p.x, p.y, '#3dc8ff', 1800, 18); flash('#3dc8ff', 0.4); }
      if (mode === 'play' && n === 8) { banner('BLACK FLAME!!', 'PITCH BLACK', '#b02bff'); wave(p.x, p.y, '#6a0fa0', 2000, 22); flash('#000000', 0.55); shake += 10; }
    },
    overdriveMax() {
      odPunch = 0.6;
      wave(p.x, p.y, '#b02bff', 1100, 10);
      if (mode === 'play') pop('OVERDRIVE MAX', '#b02bff', 30, true);
      sfx('boost');
    },
    overdriveTick(n, dt) {
      if (!p.alive) return;
      const fl = flameStyle(n);
      const rate = 6 + fl.power * 18 + fl.tier * 10;
      let cnt = Math.floor(dt * rate + Math.random());
      while (cnt-- > 0) {
        const a = rand(0, TAU);
        spawn({
          x: p.x + Math.cos(a) * R * 0.8, y: p.y + Math.sin(a) * R * 0.8,
          vx: -p.vx * 0.3 + rand(-50, 50), vy: -rand(100, 260) * fl.scale,
          life: rand(0.25, 0.5) + fl.tier * 0.1, size: rand(5, 9) * fl.scale,
          col: pick(fl.cols), type: fl.add ? 'flame' : 'bflame', drag: 3,
        });
      }
    },
    goldStart() {
      wave(p.x, p.y, '#ffd84a', 1500, 16);
      wave(p.x, p.y, '#ffffff', 900, 8);
      if (mode === 'play') banner('GOLD RUSH!!', 'COIN RAIN · 16s', '#ffc21a');
      flash('#ffd84a', 0.4);
      shake += 10; zoomKick = -0.06;
      sfx('goldStart');
      for (let i = 0; i < 40; i++) coinRain.push(newRainCoin(true));
      burst(p.x, p.y, 40, { min: 200, max: 900, cols: ['#ffd84a', '#fff6b0', '#ffb300'], type: 'star', size: 9, life: 0.9 });
    },
    // GOLD RUSH 코인 가속: 공 뒤로 금빛 불꽃 + 살짝 줌
    goldCoinBoost() {
      boostVis = Math.max(boostVis, 0.45);
      zoomKick = Math.min(zoomKick, -0.02);
      const f = forwardDir();
      for (let i = 0; i < 3; i++) spawn({ x: p.x - f.x * R, y: p.y - f.y * R, vx: -f.x * rand(250, 600) + rand(-60, 60), vy: -f.y * rand(250, 600) + rand(-60, 60), life: rand(0.2, 0.4), size: rand(6, 12), col: pick(['#ffd84a', '#fff6b0', '#ffb300']), type: 'flame', drag: 3 });
    },
    goldTick(dt) {
      if (coinRain.length < 160 && Math.random() < dt * 30) coinRain.push(newRainCoin(false));
      if (Math.random() < dt * 25) spawn({ x: p.x + rand(-R, R), y: p.y + rand(-R, R), vx: -p.vx * 0.2 + rand(-60, 60), vy: rand(-120, 40), life: rand(0.4, 0.8), size: rand(4, 8), col: pick(['#ffd84a', '#fff6b0']), type: 'star', drag: 2 });
    },
    skywayStart(s) {
      wave(p.x, p.y, '#7ff0ff', 1500, 14);
      wave(p.x, p.y, '#c9a8ff', 950, 8);
      if (mode === 'play') banner('SKYWAY!!', `SKY ROAD OPEN · ${+s.duration.toFixed(1)}s`, '#7ff0ff');
      flash('#9ff6ff', 0.35);
      shake += 10; zoomKick = -0.08;
      sfx('skyStart');
      jelly.impulse(0, -1, 7);
      burst(p.x, p.y + R, 36, { angle: Math.PI / 2, spread: 0.9, min: 250, max: 900, cols: ['#7ff0ff', '#ffffff', '#c9a8ff'], type: 'spark', life: 0.6 });
    },
    skywayLand() {
      const y = p.y + R;
      wave(p.x, y, '#bff8ff', 1300, 12);
      wave(p.x, y, '#ffffff', 800, 6);
      if (mode === 'play') pop('SKY RIDE!', '#bff8ff', 40);
      shake += 9; flash('#bff8ff', 0.18);
      sfx('skyLand');
      burst(p.x, y, 30, { angle: -Math.PI / 2, spread: 1.5, min: 200, max: 700, cols: ['#bff8ff', '#ffffff', '#7ff0ff'], type: 'star', size: 8, life: 0.7 });
    },
    skywayTick() {
      if (!world.sky || world.sky.phase !== 'ride' || !p.alive) return;
      if (Math.random() < 0.6) spawn({
        x: p.x - rand(0, R), y: p.y + R - 2, vx: -p.vx * rand(0.1, 0.3), vy: rand(-140, -20),
        life: rand(0.3, 0.6), size: rand(3, 7), col: pick(['#bff8ff', '#7ff0ff', '#ffffff', '#c9a8ff']), type: 'star', drag: 2,
      });
    },
    // 하늘길 종료 시 콤보 정산
    skyCombo(n) {
      st.lastSkyCombo = n; // 하늘길 끝 PERFECT 착지 보너스용
      sfx('skyEnd');
      if (n < 2) return;
      const pts = 5000 * n * (1 + n * 0.02) * st.mult;
      addScore(pts, 'skyway');
      if (mode === 'play') banner(`SKY COMBO ${n}!`, '+' + fmtShort(pts), '#7ff0ff');
      wave(p.x, p.y, '#7ff0ff', 1600, 14);
      flash('#7ff0ff', 0.25); shake += 8;
      sfx('skyCombo', n);
    },
    nitroStart() {
      boostVis = 1;
      wave(p.x, p.y, '#ff2bd6', 1400, 14);
      wave(p.x, p.y, '#2bf0ff', 900, 8);
      if (mode === 'play') banner('NITRO!!', 'FULL THROTTLE', '#ff2bd6');
      flash('#ff2bd6', 0.35);
      shake += 16; zoomKick = -0.14;
      sfx('boost');
      const f = forwardDir();
      burst(p.x, p.y, 40, { angle: Math.atan2(-f.y, -f.x), spread: 0.9, min: 300, max: 1100, cols: ['#ff2bd6', '#ffcf2b', '#2bf0ff', '#fff'], type: 'spark', life: 0.6 });
    },
    nitroTick() {
      boostVis = Math.max(boostVis, 0.75);
      const f = forwardDir();
      for (let i = 0; i < 4; i++) {
        spawn({
          x: p.x - f.x * R * 0.8 + rand(-8, 8), y: p.y - f.y * R * 0.8 + rand(-8, 8),
          vx: p.vx * 0.3 - f.x * rand(300, 800) + rand(-80, 80), vy: p.vy * 0.3 - f.y * rand(300, 800) + rand(-80, 80),
          life: rand(0.2, 0.45), size: rand(10, 22), col: pick(['#ff2bd6', '#ff7a2b', '#ffcf2b', '#fff']), type: 'flame', drag: 3,
        });
      }
    },
  },
};

// =====================================================================
//  Skyway: SKYWAY 스킬의 완전 수평 공중 트랙
//  phase: rise(튕겨 오르는 중) → ride(트랙에 붙어 달림) → fall(끝에서 낙하)
// =====================================================================
const SKY_CLEAR = 350;      // 구간 내 가장 높은 지형보다 이만큼 위
const SKY_MIN_GAP = 160;    // 연장할 때 지형이 이보다 가까워지면 더 늘리지 않음
const SKY_MAX_RISE = 1500;  // 한 번에 올라가는 최대 높이
const SKY_RISE_T = 0.6;     // 튕겨 올라 착지까지 걸리는 시간

function skyOpen(o) {
  const T = world.terrain, x0 = p.x;
  const want = x0 + (Math.max(speed(), 1500) + 1000) * o.duration + 1500;
  gen.ensure(want + 400);
  let top = Math.min(T.heightAt(x0), p.y + R), x2 = x0 + 600;
  for (let x = x0; x <= want; x += STEP) {
    const t = Math.min(top, T.heightAt(x));
    if (x > x0 + 3000 && p.y - (t - SKY_CLEAR) > SKY_MAX_RISE) break;
    top = t; x2 = x;
  }
  const y = Math.min(top - SKY_CLEAR, p.y - 250);
  // 이전 하늘길 잔해 정리
  world.enemies = world.enemies.filter(e => !e.sky);
  const landX = x0 + Math.max(p.vx, 600) * SKY_RISE_T;
  world.sky = {
    x1: x0 + 80, x2, y, phase: 'rise', t: 0, y0: p.y, born: time, closing: false, blocked: false,
    crumble: x0 + 80, alpha: 0, pads: [], gap: o.gap, padEvery: o.padEvery, padBoost: o.padBoost, filled: landX + 450, nextPad: landX + 250, fade: 0,
  };
  skyFill(world.sky);
}
// 하늘길 위에 적과 부스터 발판을 깐다 (filled ~ x2-300)
function skyFill(sk) {
  const end = sk.x2 - 300;
  while (sk.filled < end) {
    const x = sk.filled;
    if (x >= sk.nextPad) {
      sk.pads.push({ x1: x, x2: x + 170, used: false });
      sk.nextPad = x + sk.padEvery * rand(0.85, 1.15);
      sk.filled = x + 170 + sk.gap * 0.6;
      continue;
    }
    const size = rand(46, 56), r = Math.random();
    const kind = r < 0.7 ? 'ground' : r < 0.9 ? 'spin' : 'float';
    let ey = sk.y - size * 0.42;
    if (kind === 'float') ey -= rand(30, 60);
    world.enemies.push({
      x, y: ey, baseY: ey, size, kind, alive: true, ph: rand(0, TAU), dead: 0, rot: 0, sky: true,
      bob: kind === 'float' ? rand(12, 22) : 0,
      spin: kind === 'spin' ? rand(2.5, 4.5) * (Math.random() < 0.5 ? -1 : 1) : 0,
    });
    sk.filled = x + sk.gap * rand(0.85, 1.15);
  }
}
// 스킬 종료: 지금 위치 조금 앞에서 트랙을 끊는다 → 끝에서 낙하
function skyClose() {
  const sk = world.sky;
  if (!sk || sk.closing) return;
  sk.closing = true;
  const cut = p.x + Math.max(250, p.vx * 0.2);
  // 남은 적은 모두 사라진다 (콤보는 이미 정산됨)
  for (const e of world.enemies) if (e.sky && e.alive && e.x > p.x) { e.alive = false; e.dead = 0; }
  if (cut < sk.x2) {
    sk.x2 = cut;
    sk.pads = sk.pads.filter(pd => pd.x1 < cut - 40);
    for (const pd of sk.pads) pd.x2 = Math.min(pd.x2, cut);
  }
  if (mode === 'play' && sk.phase === 'ride') pop('SKY ROAD END · GET READY', '#bff8ff', 28, true);
}
function updateSkyway(dt) {
  const sk = world.sky;
  if (!sk) return;
  sk.alpha = Math.min(1, sk.alpha + dt * 4);
  // 계속 달리는 중이면 앞으로 연장 (지형과 겹치면 중단)
  if (!sk.closing && !sk.blocked && sk.phase !== 'fall' && p.x > sk.x2 - 5000) {
    const T = world.terrain, to = sk.x2 + 4000;
    gen.ensure(to + 400);
    let x = sk.x2;
    while (x < to) { if (T.heightAt(x + STEP) < sk.y + SKY_MIN_GAP) { sk.blocked = true; break; } x += STEP; }
    sk.x2 = x;
    skyFill(sk);
  }
  // 지나간 자리는 부서진다
  const cr = p.x - 650;
  if (cr > sk.crumble) {
    for (let x = sk.crumble; x < cr; x += 70) {
      if (x < sk.x1 || x > sk.x2) continue;
      spawn({ x: x + rand(0, 60), y: sk.y + rand(0, 16), vx: rand(-60, 60), vy: rand(0, 160), life: rand(0.6, 1.1), size: rand(8, 16), col: pick(['#bff8ff', '#7ff0ff', '#ffffff', '#c9a8ff']), type: 'shard', g: 1500, drag: 0.4 });
    }
    sk.crumble = cr;
  }
  if (sk.phase === 'ride') {
    for (const pd of sk.pads) {
      if (pd.used || p.x < pd.x1 - R || p.x > pd.x2 + R) continue;
      pd.used = true;
      applyPad({ type: 'speed' }, sk.padBoost);
    }
  }
  if (sk.phase === 'fall' || sk.crumble > sk.x2) {
    sk.fade += dt;
    if (sk.fade > 2.5 || sk.crumble > sk.x2 + 200) { world.sky = null; world.enemies = world.enemies.filter(e => !e.sky || !e.alive); }
  }
}
// substep 에서 호출. true 를 돌려주면 지형 충돌을 건너뛴다
function skySubstep(h) {
  const sk = world.sky;
  if (!sk) return false;
  if (sk.phase === 'rise') {
    sk.t += h;
    const u = Math.min(1, sk.t / SKY_RISE_T), yL = sk.y - R, H0 = Math.max(1, sk.y0 - yL);
    const o = Math.max(0.12, 80 / H0), k = 0.7;
    const f = u < k ? (1 + o) * (1 - (1 - u / k) ** 2) : 1 + o - o * ((u - k) / (1 - k)) ** 2;
    const ny = sk.y0 + (yL - sk.y0) * f;
    p.vx = Math.max(p.vx, 600);
    p.x += p.vx * h;
    p.vy = (ny - p.y) / h; p.y = ny;
    p.grounded = false; p.airTime = 0; p.spin = 14;
    if (u >= 1) {
      const impact = Math.max(0, p.vy);
      sk.phase = 'ride';
      p.y = yL; p.vy = 0;
      p.grounded = true; p.nx = 0; p.ny = -1; p.tx = 1; p.ty = 0;
      resetAir();
      jelly.impulse(0, -1, Math.min(7, impact / 220 + 3));
      skillApi.fx.skywayLand();
    }
    return true;
  }
  if (sk.phase === 'ride') {
    if (p.x > sk.x2 + R * 0.3) {
      sk.phase = 'fall';
      p.grounded = false; p.airTime = 0.01; p.noSnapT = 0.25;
      return false;
    }
    if (sk.closing) p.vx = Math.max(p.vx, 350); // 멈춰서 갇히지 않게
    p.y = sk.y - R; p.vy = 0;
    p.grounded = true; p.nx = 0; p.ny = -1; p.tx = 1; p.ty = 0; p.airTime = 0;
    return true;
  }
  return false;
}

function useSkill() {
  if (!skill || !p || !p.alive) return;
  if (mode !== 'play' && mode !== 'demo') return;
  if (skill.cd > 0) { sfx('deny'); return; }
  skill.active = skill.stats.duration;
  skill.cd = cheatNoCd ? 0 : skill.stats.cooldown * mods.cdMul + skill.stats.duration;
  skill.def.activate(skillApi, skill.stats);
  mtrack('skill', 1);
}
function updateSkill(dt) {
  if (!skill) return;
  skill.cd = Math.max(0, skill.cd - dt);
  if (skill.active > 0) {
    skill.def.update(skillApi, skill.stats, dt);
  }
  if (skill.def.passive) skill.def.passive(skillApi, skill.stats, dt);
  if (skill.active > 0) {
    skill.active -= dt;
    if (skill.active <= 0 && skill.def.end) skill.def.end(skillApi, skill.stats);
  }
}

// =====================================================================
//  Simulation
// =====================================================================
function aiHold() {
  if (p.grounded || p.airTime < 0.1) return true;
  if (!pred) return true;
  return pred.t > 0.1;
}

function step(dt) {
  frameFlags.invincible = false; frameFlags.noDrag = false; frameFlags.thrust = 0; frameFlags.gold = false;
  const demo = mode === 'demo';
  const holding = demo ? aiHold() : input.down;
  p.holding = holding;
  if (demo && skill && skill.cd <= 0 && p.grounded && Math.random() < 0.004) useSkill();
  updateSkill(dt);
  if (st.feverT > 0) { st.feverT -= dt; if (st.feverT <= 0) { st.feverT = 0; if (!demo) pop('FEVER END', '#ffffff', 26, true); } }
  if (p.lowGravT > 0) p.lowGravT -= dt;
  if (p.noSnapT > 0) p.noSnapT -= dt;
  if (p.eyeHappy > 0) p.eyeHappy -= dt;
  if (p.shieldT > 0) p.shieldT -= dt;
  if (boomCd > 0) boomCd -= dt;
  st.coinChainT -= dt; if (st.coinChainT <= 0) st.coinChain = 0;

  const x0 = p.x, y0 = p.y;
  const n = clamp(Math.ceil(speed() * dt / (R * 0.35)), 2, 16);
  const h = dt / n;
  for (let i = 0; i < n && p.alive; i++) substep(h, holding);
  if (!p.alive) return; // 착지 전복 등으로 이번 프레임에 사망
  if (!demo) { updateVoid(dt); if (!p.alive) return; }

  const sp = speed();
  if (p.grounded) p.spin = (p.vx * p.tx + p.vy * p.ty) / R;
  else if (holding && p.airTime > 0.08) p.spin += 30 * dt;
  p.rot += p.spin * dt;

  // 거리 점수: 속도가 빠를수록 기하급수적으로
  const dx = p.x - x0;
  if (dx > 0) addScore(dx * 1.5 * st.mult * Math.pow(Math.max(sp, 300) / 1000, 1.5), 'dist');
  st.dist = Math.max(st.dist, (p.x - START_X) / PX_PER_M);
  st.maxSpeed = Math.max(st.maxSpeed, sp);
  st.airPts = p.grounded ? 0 : AIR_PTS * Math.pow(p.airTime, 1.7) * st.mult;

  // 격파 기준 속도 (거리에 따라 상승)
  const km = Math.min(280, 100 + Math.floor(st.dist / 300) * 10);
  if (km > st.breakKm) { st.breakKm = km; if (!demo) pop(`LIMIT ▲ ${km} km/h`, '#ff6a3d', 30, true); }
  p.wasBreaker = p.breaker;
  p.breaker = demo || frameFlags.invincible || st.feverT > 0 || p.shieldT > 0 || sp >= breakSpeed();
  if (p.breaker && !p.wasBreaker && sp >= breakSpeed() && boomCd <= 0 && !demo) sonicBoom();

  if (!demo) {
    const kmh = sp * KMH;
    if (st.milestone < SPEED_MILESTONES.length && kmh >= SPEED_MILESTONES[st.milestone]) {
      while (st.milestone + 1 < SPEED_MILESTONES.length && kmh >= SPEED_MILESTONES[st.milestone + 1]) st.milestone++;
      banner(`${SPEED_MILESTONES[st.milestone]} km/h!!`, 'SPEED RECORD', '#2bf0ff');
      st.milestone++; sfx('milestone'); wave(p.x, p.y, '#2bf0ff', 1600, 10);
    }
    if (st.dist >= st.distMark) { pop(`${fmtComma(st.distMark)} m`, '#b6ff2b', 34, true); st.distMark += 1000; }
    if (st.dist >= st.perkMark) { st.perkMark += PERK_EVERY; st.pickPending = true; }
    // 내 최고 거리 돌파
    if (!st.passedBest && st.startBestDist > 50 && st.dist > st.startBestDist) {
      st.passedBest = true;
      banner('NEW RECORD!', `PASSED ${fmtComma(st.startBestDist)}m`, '#ffd84a');
      wave(p.x, p.y, '#ffd84a', 1600, 14); flash('#ffd84a', 0.25); sfx('milestone');
      burst(p.x, p.y, 50, { min: 300, max: 1000, cols: ['#ffd84a', '#ff4fa8', '#2bf0ff', '#fff'], type: 'star', size: 9, life: 1 });
    }
    mtrack('speed', kmh);
    mtrack('dist', st.dist);
  }
  // 바이옴 전환
  const bi = biomeIndexAt(st.dist);
  if (bi !== st.biome) {
    st.biome = bi;
    const b = BIOMES[bi];
    if (!demo) { banner(b.name, b.hint, b.col); sfx('milestone'); }
  }
  if (bi === 3 && Math.random() < dt * 14) spawn({ x: p.x + rand(-500, 1100), y: p.y + rand(50, 350), vx: rand(-40, 40), vy: -rand(80, 220), life: rand(0.8, 1.6), size: rand(3, 6), col: pick(['#ff7a2b', '#ffcf2b', '#ff3b2b']), type: 'spark', drag: 0.3 });

  // 적 움직임
  for (const e of world.enemies) {
    if (!e.alive || Math.abs(e.x - p.x) > 3000) continue;
    // 현상금 표적은 다가오는 공의 높이로 천천히 떠오른다 (빠른 공이 머리 위로 지나쳐 버리지 않게)
    if (e.bounty && e.x > p.x && e.x < p.x + 2200) {
      const ground = world.terrain.heightAt(e.x) - e.size * 0.42;
      // 공이 이 x에 닿을 때의 높이를 예측해서 그쪽으로 (공중이면 포물선, 땅이면 지면)
      const tt = (e.x - p.x) / Math.max(300, p.vx);
      const py = p.grounded ? ground : p.y + p.vy * tt + 0.5 * G * tt * tt;
      const ty = Math.min(ground, py);
      e.baseY += clamp(ty - e.baseY, -1500 * dt, 1500 * dt);
      if (!e.bob) e.y = e.baseY;
    }
    if (e.bob) e.y = e.baseY + Math.sin(time * 2.4 + e.ph) * e.bob;
    e.rot += e.spin * dt;
  }
  st.danger = false;
  if (!p.breaker) for (const e of world.enemies) if (e.alive && !e.bounty && e.x > p.x && e.x < p.x + 1800) { st.danger = true; break; }

  collideObjects(x0, y0, dt);
  if (!p.alive) return;
  checkPads();
  updateSkyway(dt);
  updateEvents(dt);
  updateChallenge(dt);

  pred = (!p.grounded && p.airTime > 0.05 && !(world.sky && world.sky.phase === 'rise')) ? predictLanding() : null;

  gen.ensure(p.x + 9000);
  cleanT -= dt; if (cleanT <= 0) { cleanT = 0.5; cleanup(); }

  trail.push(p.x, p.y);
  if (trail.length > 60) trail.splice(0, 2);

  // 바닥 불꽃
  if (p.grounded && sp > 1100 && Math.random() < (sp - 1100) / 1400) {
    const cx = p.x - p.nx * R, cy = p.y - p.ny * R;
    for (let i = 0; i < 2; i++) spawn({
      x: cx, y: cy, vx: -p.vx * rand(0.1, 0.45) + rand(-60, 60), vy: -p.vy * 0.2 - rand(100, 380),
      life: rand(0.2, 0.45), size: rand(2, 4), col: pick(['#ffcf2b', '#ff7a2b', '#fff']), type: 'spark', g: 1600, drag: 1,
    });
  }
  if (p.lowGravT > 0 && Math.random() < 0.5) spawn({ x: p.x + rand(-40, 40), y: p.y + rand(-40, 40), vx: rand(-30, 30), vy: -rand(40, 120), life: 0.8, size: rand(3, 7), col: '#b6ff2b', type: 'dot', drag: 0.5 });
  if (mode === 'play') Sfx.wind(clamp(sp / 3200, 0, 1.3));
}

function substep(h, holding) {
  const T = world.terrain;
  if (world.sky && world.sky.phase === 'rise') { skySubstep(h); return; }
  let g = G * (p.lowGravT > 0 ? 0.42 : 1);
  if (!p.grounded && diveGlue()) g *= 2.5; // DIVE: 떠 있으면 경사로 빨려 내려간다
  if (!p.grounded && p.airTime > 0.08) {
    if (holding) { g *= 1.3; p.airHeld = true; p.charge = Math.min(1.5, p.charge + h); p.releaseT = -1; }
    else if (p.airHeld) { if (p.releaseT < 0) p.releaseT = 0; p.releaseT += h; }
  }
  let ax = 0, ay = g;
  const sp = Math.hypot(p.vx, p.vy);
  const glue = diveGlue();
  if (p.grounded) {
    const gT = g * p.ty;
    if (holding) {
      let th = THRUST * mods.thrust * mods.perkThrust * (st.feverT > 0 ? 1.35 : 1);
      th += Math.max(0, -gT) * 0.85; // 오르막 보조
      ax += p.tx * th; ay += p.ty * th;
    } else if (sp > 5) { ax -= p.vx / sp * ROLL; ay -= p.vy / sp * ROLL; }
    const grip = glue ? 6000 : 600;
    ax -= p.nx * grip; ay -= p.ny * grip; // 접지력 (DIVE 구간에서는 레일처럼 달라붙음)
  }
  if (frameFlags.thrust) { const f = forwardDir(); ax += f.x * frameFlags.thrust; ay += f.y * frameFlags.thrust; }
  if (!frameFlags.noDrag) { const k = DRAG * mods.drag * (p.grounded ? 1 : 0.45); ax -= p.vx * sp * k; ay -= p.vy * sp * k; }
  p.vx += ax * h; p.vy += ay * h;
  const s2 = Math.hypot(p.vx, p.vy);
  if (s2 > MAX_SPEED) { p.vx *= MAX_SPEED / s2; p.vy *= MAX_SPEED / s2; }
  p.x += p.vx * h; p.y += p.vy * h;
  if (skySubstep(h)) return; // 하늘길 위에서는 트랙에 붙어 달린다

  // 지형 충돌
  const hgt = T.heightAt(p.x);
  let hit = false, nx = 0, ny = -1;
  if (p.y > hgt) {
    const s = T.slopeAt(p.x), L = Math.hypot(1, s);
    nx = s / L; ny = -1 / L;
    const push = (p.y - hgt) / L + R;
    p.x += nx * push; p.y += ny * push; hit = true;
  } else {
    const snap = p.grounded && p.noSnapT <= 0 ? (glue ? 70 : 3.5) : 0;
    const c = T.closest(p.x, p.y, R + snap + 4);
    if (c.d < R + snap) {
      nx = c.nx; ny = c.ny;
      const push = R - c.d;
      p.x += nx * push; p.y += ny * push; hit = true;
    }
  }
  if (hit) {
    const vn = p.vx * nx + p.vy * ny;
    const wasAir = !p.grounded, airT = p.airTime;
    if (vn < 0) {
      const before = Math.hypot(p.vx, p.vy);
      p.vx -= vn * nx; p.vy -= vn * ny;
      if (wasAir && airT > 0.1) onLanding(-vn, nx, ny, airT, holding);
      else {
        // 지형 꺾임에서 속도 보존 (스피드감 유지)
        const after = Math.hypot(p.vx, p.vy);
        if (after > 1) { const k = (after + (before - after) * 0.96) / after; p.vx *= k; p.vy *= k; }
      }
    }
    // DIVE: 바깥으로 튀어 나가려는 속도는 경사 방향으로 돌려 속도를 유지한다
    if (glue && vn > 0) {
      const before = Math.hypot(p.vx, p.vy);
      p.vx -= vn * nx; p.vy -= vn * ny;
      const after = Math.hypot(p.vx, p.vy);
      if (after > 1) { p.vx *= before / after; p.vy *= before / after; }
    }
    if (ny < -0.35) { p.grounded = true; p.nx = nx; p.ny = ny; p.tx = -ny; p.ty = nx; p.airTime = 0; }
    else { p.grounded = false; p.airTime += h; }
  } else { p.grounded = false; p.airTime += h; }
}

function resetAir() { p.airHeld = false; p.charge = 0; p.releaseT = -1; }

function onLanding(impact, nx, ny, airT, holding) {
  jelly.impulse(nx, ny, Math.min(7, impact / 220));
  if (airT < MIN_AIR) { resetAir(); return; }
  const demo = mode === 'demo';
  const tx = -ny, ty = nx;
  if (p.vx * tx + p.vy * ty > 0) { const add = impact * 0.22; p.vx += tx * add; p.vy += ty * add; }
  let q = 'normal';
  if (p.airHeld) {
    if (holding) q = 'late';
    else if (p.releaseT >= 0 && p.releaseT <= PERFECT_WIN + mods.perfectWin) q = 'perfect';
    else if (p.releaseT >= 0 && p.releaseT <= GREAT_WIN + mods.perfectWin) q = 'great';
    else q = 'early';
  }
  // 큰 점프에서 착지 순간까지 누르고 있으면 전복
  // NITRO 발동 중(무적)에는 전복하지 않는다
  if (q === 'late' && airT >= BIG_AIR && !demo && !frameFlags.invincible && !diveGlue()) {
    // 판마다 첫 번째는 경고만 (처음 하는 사람이 규칙을 배우도록)
    if (!st.wipeWarned) {
      st.wipeWarned = true;
      p.vx *= 0.5; p.vy *= 0.5; jelly.poke(8); shake += 10; flash('#ff3b5c', 0.25);
      banner('ALMOST WIPED OUT!', 'RELEASE BEFORE YOU LAND', '#ff3b5c');
      sfx('deny'); resetAir(); return;
    }
    jelly.impulse(nx, ny, 7); die('WIPEOUT'); return;
  }
  const base = AIR_PTS * Math.pow(airT, 1.7) * st.mult;
  const cx = p.x - nx * R, cy = p.y - ny * R;
  burst(cx, cy, 16, { angle: Math.atan2(ny, nx), spread: 1.4, min: 150, max: 500, cols: ['#fff', '#ffe9ff'], type: 'dot', size: 6, g: 900 });

  const skyCombo = st.lastSkyCombo; st.lastSkyCombo = 0; // 하늘길 끝 착지 보너스는 첫 착지에서만
  if (q === 'perfect') {
    st.streak++; st.perfects++;
    const boost = (380 + p.charge * 420 + Math.min(st.streak, 8) * 45) * mods.landBoost;
    mtrack('perfect', 1); mtrack('streak', st.streak);
    chAdd('perfect', 1);
    p.vx += tx * boost; p.vy += ty * boost;
    const pts = base * 3 * (1 + p.charge * 0.6);
    st.mult += 1 + 0.5 * Math.min(st.streak, 10);
    addScore(pts, 'air');
    if (!demo) { banner('PERFECT!!', (st.streak > 1 ? `${st.streak} STREAK · ` : '') + '+' + fmtShort(pts), null); multPunch = 1; }
    fxPerfect(cx, cy);
    sfx('perfect', st.streak);
    p.eyeHappy = 0.8;
    if (st.streak >= 3) startFever();
    // SKYWAY 끝에서 떨어지며 PERFECT 착지 → 콤보만큼 배율 보너스 (실력 보상)
    if (skyCombo > 1) {
      const add = 0.6 * skyCombo;
      p.vx += tx * 500; p.vy += ty * 500; // 착지 가속
      st.mult += add; st.maxMult = Math.max(st.maxMult, st.mult);
      if (!demo) banner('SKY LANDING!!', `MULTIPLIER +${add.toFixed(1)}`, '#7ff0ff');
      wave(cx, cy, '#7ff0ff', 1600, 16);
    }
  } else if (q === 'great') {
    st.streak = 0;
    p.vx += tx * 190; p.vy += ty * 190;
    const pts = base * 1.6;
    st.mult += 0.5; addScore(pts, 'air');
    if (!demo) pop('GREAT! +' + fmtShort(pts), '#2bffb4', 40);
    wave(cx, cy, '#2bffb4', 900, 10);
    burst(cx, cy, 24, { min: 200, max: 700, cols: ['#2bffb4', '#fff', '#2bf0ff'], type: 'spark' });
    shake += 6; sfx('great'); multPunch = 0.6;
  } else {
    st.streak = 0;
    addScore(base, 'air'); st.mult += 0.1;
    if (q === 'early' && airT >= BIG_AIR) {
      // 큰 점프에서 너무 일찍 떼면 휘청: 속도 손실
      p.vx *= 0.65; p.vy *= 0.65;
      jelly.poke(6);
      if (!demo) pop('WOBBLE! -35% SPEED', '#ff9a3d', 34);
    } else if (!demo) pop((q === 'late' ? 'LATE.. ' : q === 'early' ? 'EARLY.. ' : 'AIR ') + '+' + fmtShort(base), q === 'normal' ? '#ffffff' : '#bbb', 28);
    shake += Math.min(10, impact / 350);
    sfx('land', 0.25);
  }
  st.maxMult = Math.max(st.maxMult, st.mult);
  resetAir();
}

// ---------- VOID ----------
function updateVoid(dt) {
  st.playT += dt;
  if (st.playT < VOID_GRACE) return;
  st.voidV = VOID_V0 + VOID_ACC * (st.playT - VOID_GRACE);
  // VOID DANCER 챌린지 중: VOID가 공의 최근 평균 속도로 사냥한다 (속도가 처지면 붙고, 가속하면 떨어진다)
  const hunt = st.ch && st.ch.def.id === 'edge';
  st.voidEma += (Math.max(p.vx, 0) - st.voidEma) * Math.min(1, dt / 2.2);
  // 사냥은 EDGE 구간까지만 끌고 온다 (CH_EDGE_MIN 안쪽에서는 평소 속도 → 사냥 때문에 억울하게 잡히지 않게)
  if (hunt && p.x - R - st.voidX > CH_EDGE_MIN) st.voidV = Math.max(st.voidV, st.voidEma * CH_EDGE_PACE);
  st.voidX += st.voidV * dt;
  const maxGap = hunt ? CH_EDGE_GAP : VOID_MAX_GAP;
  if (p.x - st.voidX > maxGap) st.voidX = p.x - maxGap;
  const gap = p.x - R - st.voidX;
  st.voidDanger = clamp(1 - gap / VOID_WARN, 0, 1);
  if (st.voidDanger > 0) {
    st.beatT -= dt;
    if (st.beatT <= 0) { st.beatT = lerp(0.75, 0.32, st.voidDanger); sfx('heartbeat'); }
  }
  // 가장자리에서 빨려 들어가는 파편
  if (Math.random() < dt * 30) {
    const y = cam.y + rand(-H, H) / cam.zoom * 0.6;
    spawn({ x: st.voidX + rand(0, 140), y, vx: -rand(150, 500), vy: rand(-80, 80), life: rand(0.3, 0.7), size: rand(4, 10), col: pick(['#b02bff', '#6a0fa0', '#ff2bd6', '#1a0630']), type: 'shard', drag: 0.3 });
  }
  if (gap < 0) die('CONSUMED');
}
function drawVoid(vb) {
  if (mode === 'demo' || st.voidX < vb.l - 400) return;
  const x = st.voidX, top = vb.t - 200, bot = vb.b + 200;
  ctx.save();
  // 지글거리는 가장자리
  ctx.beginPath();
  ctx.moveTo(vb.l - 400, top);
  for (let y = top; y <= bot; y += 28) {
    const j = Math.sin(y * 0.031 + time * 9) * 26 + Math.sin(y * 0.013 - time * 5) * 18 + (hash(Math.floor(y / 28) + Math.floor(time * 20)) - 0.5) * 22;
    ctx.lineTo(x + j, y);
  }
  ctx.lineTo(vb.l - 400, bot);
  ctx.closePath();
  const g = ctx.createLinearGradient(x - 700, 0, x + 40, 0);
  g.addColorStop(0, '#05000c'); g.addColorStop(0.7, '#1a0630'); g.addColorStop(1, '#6a0fa0');
  ctx.fillStyle = g; ctx.fill();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = `rgba(255,43,214,${0.55 + Math.sin(time * 14) * 0.25})`; ctx.lineWidth = 7; ctx.stroke();
  ctx.strokeStyle = 'rgba(176,43,255,0.5)'; ctx.lineWidth = 22; ctx.stroke();
  ctx.restore();
}

function startFever() {
  if (st.feverT <= 0) {
    if (mode === 'play') banner('FEVER!!', 'SCORE x2 · UNSTOPPABLE · MAGNET', null);
    sfx('fever');
    st.feverMax = 7 + mods.feverAdd;
    st.feverT = st.feverMax;
    mtrack('fever', 1);
  } else st.feverT = Math.min(st.feverMax * 2, st.feverT + 2.5);
}

// src: 점수 출처 (밸런스 분석용 st.scoreBy 집계)
function addScore(n, src = 'other') {
  if (mode !== 'play') return;
  const v = n * (st.feverT > 0 ? 2 : 1);
  st.score += v;
  st.scoreBy[src] = (st.scoreBy[src] || 0) + v;
  if (v > 2e4 && v > st.score * 0.04) scorePunch = Math.min(1, scorePunch + 0.35);
}

function sonicBoom() {
  boomCd = 1.5;
  wave(p.x, p.y, '#ffffff', 1500, 8);
  wave(p.x, p.y, '#ffb02b', 1000, 12);
  pop('BREAK MODE!', '#ffb02b', 30);
  shake += 7; zoomKick = Math.min(zoomKick, -0.05);
  sfx('boom');
}

function predictLanding() {
  const T = world.terrain;
  let x = p.x, y = p.y, vx = p.vx, vy = p.vy;
  const g = G * (p.lowGravT > 0 ? 0.42 : 1), h = 1 / 60;
  for (let t = 0; t < 4; t += h) {
    const sp = Math.hypot(vx, vy);
    vx -= vx * sp * DRAG * mods.drag * 0.45 * h;
    vy += (g - vy * sp * DRAG * mods.drag * 0.45) * h;
    x += vx * h; y += vy * h;
    if (y + R * 0.95 >= T.heightAt(x)) return { t, x, y };
  }
  return null;
}

function collideObjects(ax, ay, dt) {
  const bx = p.x, by = p.y;
  const minX = Math.min(ax, bx) - 200, maxX = Math.max(ax, bx) + 200;
  const fever = st.feverT > 0;
  // 자석: 반경 안에 들어온 코인은 공을 쫓아온다 (공보다 빠르게)
  const magR = (fever ? MAGNET_FEVER : GOLD() ? MAGNET_GOLD : MAGNET_R) * mods.magnet;
  const chase = (speed() + 1600) * dt;
  for (const c of world.coins) {
    if (c.taken) { c.t += dt; continue; }
    if (c.fall) {
      c.vy += 900 * dt; c.y += c.vy * dt;
      if (c.y >= c.ty) { c.y = c.ty; c.fall = false; }
    }
    if (c.x < minX - 400 || c.x > maxX + 400) continue;
    const dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy);
    if (!c.mag && d < magR) c.mag = true;
    if (c.mag) {
      c.fall = false;
      if (d <= chase + R) { takeCoin(c); continue; }
      c.x += dx / d * chase; c.y += dy / d * chase;
    }
    if (segDist(c.x, c.y, ax, ay, bx, by) < R + (c.big ? 28 : 22)) takeCoin(c);
  }
  for (const e of world.enemies) {
    if (!e.alive) { e.dead += dt; continue; }
    // 아슬아슬하게 스쳐 지나감 → NEAR MISS
    if (e.close && !e.nearDone && p.x > e.x + e.size) { e.nearDone = true; if (!p.breaker && !e.bounty) nearMiss(e); }
    if (e.x < minX || e.x > maxX) continue;
    const d = segDist(e.x, e.y, ax, ay, bx, by), hitR = R + e.size * 0.36;
    if (d < hitR) {
      if (p.breaker || e.bounty) smash(e);
      else { die('SMASHED'); return; }
    } else if (d < hitR + NEAR_PAD && !p.breaker) e.close = true;
  }
  for (const r of world.rings) {
    if (r.taken) { r.t += dt; continue; }
    if (ax < r.x && bx >= r.x) {
      const t = (r.x - ax) / (bx - ax), y = ay + (by - ay) * t;
      if (Math.abs(y - r.y) < r.h * 0.85) takeRing(r);
    }
  }
}

function nearMiss(e) {
  st.nearMiss++;
  const pts = 8000 * st.mult;
  addScore(pts, 'near'); st.mult += 0.15;
  st.maxMult = Math.max(st.maxMult, st.mult);
  mtrack('near', 1);
  if (mode !== 'play') return;
  pop('NEAR MISS! +' + fmtShort(pts), '#c9a8ff', 34);
  slowT = 0.22; slowScale = 0.35;
  wave(e.x, e.y, '#c9a8ff', 900, 8);
  burst(p.x, p.y, 14, { min: 150, max: 500, cols: ['#c9a8ff', '#fff'], type: 'spark', life: 0.4 });
  shake += 4;
  sfx('great');
}

function takeCoin(c) {
  c.taken = true; c.t = 0;
  const v = c.big ? 10 : 1 + mods.coinVal;
  st.coins += v;
  if (mode === 'play' && !ranked) Save.addCoins(v);
  mtrack('coins', v);
  chAdd('coins', v);
  // 스킬의 코인 획득 훅 (예: GOLD RUSH 코인 가속)
  if (skill && skill.active > 0 && skill.def.onCoin) skill.def.onCoin(skillApi, skill.stats, v);
  st.coinChain++; st.coinChainT = 0.8;
  addScore(1500 * v * st.mult, 'coin');
  st.mult += 0.02 * v;
  burst(c.x, c.y, c.big ? 18 : 6, { min: 80, max: c.big ? 500 : 260, cols: c.big ? ['#2bf0ff', '#fff', '#b98bff'] : ['#ffd84a', '#fff6b0'], type: 'star', size: c.big ? 9 : 6, life: 0.5 });
  if (c.big) { sfx('gem'); if (mode === 'play') pop('+10 GEM', '#2bf0ff', 30); } else sfx('coin', st.coinChain);
}

function takeRing(r) {
  r.taken = true; r.t = 0;
  const s = speed() || 1;
  p.vx += p.vx / s * 280; p.vy += p.vy / s * 280;
  const pts = 20000 * st.mult;
  addScore(pts, 'ring'); st.mult += 0.3;
  mtrack('rings', 1);
  if (r.bullet && st.ev && st.ev.type === 'bullet') {
    const ev = st.ev; ev.got++;
    const bp = 40000 * ev.got * st.mult;
    addScore(bp, 'event'); st.mult += 0.3;
    if (mode === 'play') {
      pop(`RING ${ev.got} / ${ev.rings}!! +${fmtShort(pts + bp)}`, '#ffcf2b', 40);
      flash('#ffcf2b', 0.2); shake += 6;
      wave(r.x, r.y, '#ffffff', 1500, 14);
      Sfx.chProg(ev.got / ev.rings);
    }
  } else if (mode === 'play') pop('RING! +' + fmtShort(pts), '#ffcf2b', 32);
  wave(r.x, r.y, '#ffcf2b', 900, 10);
  burst(r.x, r.y, 20, { min: 200, max: 700, type: 'star', size: 7 });
  sfx('ring');
}

function smash(e) {
  e.alive = false; e.dead = 0;
  st.kills++;
  // 스킬의 격파 훅 (예: SKYWAY 연속 격파 콤보) → 점수 배율
  const bonus = skill && skill.def.onSmash ? skill.def.onSmash(skillApi, skill.stats, e) || 1 : 1;
  // 하늘길 적은 수가 아주 많아서(한 번에 수십 마리) 점수·배율 상승을 낮춘다
  const pts = (e.sky ? 6500 : 30000) * st.mult * bonus;
  addScore(pts, 'smash'); st.mult += e.sky ? 0.03 : 0.25;
  if (mode === 'play') pop((bonus > 1 ? `SMASH x${+bonus.toFixed(1)}! +` : 'SMASH! +') + fmtShort(pts), bonus > 1 ? '#7ff0ff' : '#ff4060', 36);
  for (let i = 0; i < 16; i++) {
    const a = rand(0, TAU), s = rand(300, 1100);
    spawn({ x: e.x, y: e.y, vx: Math.cos(a) * s + p.vx * 0.5, vy: Math.sin(a) * s + p.vy * 0.3 - 200, life: rand(0.5, 1.1), size: rand(8, 18), col: pick(['#ff2440', '#ff6a7a', '#a0001c', '#fff']), type: 'shard', g: 1800, drag: 0.6 });
  }
  burst(e.x, e.y, 26, { min: 200, max: 900, cols: ['#ffcf2b', '#ff7a2b', '#fff'], type: 'spark' });
  wave(e.x, e.y, '#ff4060', 1200, 14);
  // 하늘길 위 적은 촘촘하게 연달아 부수므로 히트스톱/흔들림을 가볍게
  if (e.sky) { hitstop = Math.max(hitstop, 0.02); shake += 5; flash('#ff3355', 0.1); }
  else { hitstop = 0.055; shake += 13; flash('#ff3355', 0.22); }
  jelly.poke(5);
  sfx('smash');
  mtrack('kills', 1);
  if (e.bounty) {
    chAdd('bounty', 1);
    burst(e.x, e.y, 30, { min: 200, max: 1000, cols: ['#ffd84a', '#fff6b0', '#ffffff'], type: 'star', size: 10, life: 0.8 });
    wave(e.x, e.y, '#ffd84a', 1500, 16);
  }
  // ENEMY RUSH 전멸 보너스
  const rush = e.rush;
  if (rush && !rush.done && ++rush.killed >= rush.total) {
    rush.done = true;
    const rp = 150000 * st.mult;
    addScore(rp, 'smash'); st.mult += 1;
    st.maxMult = Math.max(st.maxMult, st.mult);
    if (mode === 'play') banner('RUSH CLEAR!!', `${rush.total} WIPED OUT · +${fmtShort(rp)}`, '#ff4060');
    wave(p.x, p.y, '#ffcf2b', 1800, 16); flash('#ffcf2b', 0.3);
    sfx('fever');
  }
}

// reason: 'SMASHED'(느린 속도로 적과 충돌) / 'WIPEOUT'(착지 실패) / 'CONSUMED'(VOID에 잡힘)
const DEATH_TEXT = {
  SMASHED: (r) => ['SMASHED!', `${Math.round(speed() * KMH)} km/h < ${limitKm()} km/h`],
  WIPEOUT: () => ['WIPEOUT!', 'HELD THROUGH THE LANDING'],
  CONSUMED: () => ['CONSUMED!', 'THE VOID CAUGHT YOU'],
};
function die(reason = 'SMASHED') {
  if (!p.alive) return;
  p.alive = false;
  st.deathReason = reason;
  mode = 'dead'; deathT = 0; goShown = false;
  holdPointers.clear(); keyHold = false;
  for (let i = 0; i < 46; i++) {
    const a = rand(0, TAU), s = rand(150, 900);
    spawn({ x: p.x, y: p.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 250, life: rand(0.7, 1.6), size: rand(6, 16), col: pick([`hsl(${p.hue},95%,62%)`, `hsl(${p.hue},100%,78%)`, `hsl(${p.hue},100%,90%)`, '#fff']), type: 'shard', g: 1600, drag: 1 }); // 공 파편 (구체 색)
  }
  burst(p.x, p.y, 30, { min: 200, max: 1100, cols: ['#fff', '#ff2440', '#ffcf2b'], type: 'spark' });
  wave(p.x, p.y, '#ff2440', 1600, 18);
  wave(p.x, p.y, '#ffffff', 900, 8);
  shake = 30; flash('#ff1a3a', 0.6);
  const [dt1, dt2] = DEATH_TEXT[reason]();
  banner(dt1, dt2, reason === 'CONSUMED' ? '#b02bff' : '#ff2b55');
  Sfx.death(); Sfx.silenceWind(); Sfx.bgm(false);
  commitRun();
  if (ranked && !window.__dryRun) {
    st.rankResult = Board.add({
      name: Save.data.rankName || 'PLAYER', score: Math.floor(st.score), dist: Math.floor(st.dist),
      kmh: Math.round(st.maxSpeed * KMH), skill: skill ? skill.def.id : null,
    });
  }
}

function commitRun() {
  if (ranked) { Save.save(); return; } // 랭킹전 기록은 리더보드에만
  st.newBest = st.score > st.startBest;
  if (st.score > Save.data.best) Save.data.best = Math.floor(st.score);
  if (st.dist > (Save.data.bestDist || 0)) Save.data.bestDist = Math.floor(st.dist);
  Save.save();
}

// ---------- 부활 ----------
function reviveCost() { return REVIVE_BASE * (st.revives + 1); }
function canRevive() { return mode === 'dead' && !ranked && st.revives < 1 && Save.data.coins >= reviveCost(); }
function showRevive() {
  reviveShown = true;
  $('reviveCost').textContent = fmtComma(reviveCost());
  $('reviveHave').textContent = fmtComma(Save.data.coins);
  $('hud').classList.add('hidden');
  show('revive');
}
function doRevive() {
  if (!canRevive() || !Save.spend(reviveCost())) { Sfx.deny(); return; }
  st.revives++;
  show(null); $('hud').classList.remove('hidden');
  p.alive = true; mode = 'play'; deathT = 0; reviveShown = false;
  Sfx.bgm(true);
  p.shieldT = 2.5;
  // 앞쪽 적을 치우고 다시 달릴 속도를 준다
  for (const e of world.enemies) if (e.alive && e.x > p.x - 200 && e.x < p.x + 1600) { e.alive = false; e.dead = 0; }
  const f = forwardDir(), want = Math.max(speed(), 1400);
  p.vx = f.x * want; p.vy = f.y * want;
  jelly.impulse(0, -1, 6);
  banner('REVIVE!', 'INVINCIBLE 2.5s', '#7ff0ff');
  wave(p.x, p.y, '#7ff0ff', 1600, 16); flash('#ffffff', 0.4);
  Sfx.fever();
}
function declineRevive() {
  if (!reviveShown || goShown) return;
  showGameOver();
}

function checkPads() {
  for (const pd of world.pads) {
    if (pd.used || p.x < pd.x1 - R || p.x > pd.x2 + R) continue;
    if (world.terrain.heightAt(p.x) - (p.y + R) > 16) continue;
    pd.used = true;
    applyPad(pd);
  }
}
function applyPad(pd, power = 800) {
  const f = forwardDir(), play = mode === 'play';
  if (pd.type === 'speed') {
    p.vx += f.x * power; p.vy += f.y * power;
    if (play) pop('BOOST!', '#2bf0ff', 42);
    boostVis = Math.max(boostVis, 0.8); shake += 6; zoomKick = Math.min(zoomKick, -0.07);
    wave(p.x, p.y, '#2bf0ff', 1300, 10);
    burst(p.x, p.y + R, 26, { angle: Math.PI, spread: 0.6, min: 300, max: 1000, cols: ['#2bf0ff', '#fff', '#2b6bff'], type: 'spark' });
  } else if (pd.type === 'jump') {
    p.vx = Math.max(p.vx, 1150); p.vy = -JUMP_VY;
    p.grounded = false; p.noSnapT = 0.25; p.y -= 6; p.airTime = 0.01;
    if (play) pop('JUMP!', '#ff2bd6', 46);
    jelly.impulse(0, -1, 6);
    wave(p.x, p.y + R, '#ff2bd6', 1100, 12);
    burst(p.x, p.y + R, 30, { angle: -Math.PI / 2, spread: 0.7, min: 300, max: 1000, cols: ['#ff2bd6', '#fff', '#ffcf2b'], type: 'spark' });
    shake += 8;
  } else {
    p.lowGravT = 5.5;
    if (play) pop('LOW GRAVITY', '#b6ff2b', 36);
    wave(p.x, p.y, '#b6ff2b', 900, 12);
    burst(p.x, p.y, 30, { min: 60, max: 260, cols: ['#b6ff2b', '#fff'], type: 'dot', size: 7, life: 1.2, drag: 1 });
  }
  sfx('pad', pd.type);
}

function cleanup() {
  const left = cam.x - viewHalfW() - 1500;
  world.coins = world.coins.filter(c => c.x > left && !(c.taken && c.t > 0.5));
  world.enemies = world.enemies.filter(e => e.x > left && (e.alive || e.dead < 1));
  world.pads = world.pads.filter(pd => pd.x2 > left);
  world.rings = world.rings.filter(r => r.x > left && !(r.taken && r.t > 0.7));
  world.signs = world.signs.filter(s => s.x > left);
  world.events = world.events.filter(ev => ev.state === 'active' || ev.end > left);
  world.terrain.trim(left - 500);
}

// =====================================================================
//  판 중 챌린지: 20초 남짓마다 짧은 제한 시간 목표가 뜬다 (랭킹전 제외)
//  흐름: intro(슬로모·레터박스·도장 연출, 타이머 정지) → active(왼쪽 패널 + 화면 위 타이머 바)
//        → 성공(CLEAR 도장·보상 목록·꽃가루) / 실패(FAILED 도장)
//  성공할 때마다 tier가 올라 목표와 보상이 함께 커진다
// =====================================================================
const CHALLENGES = [
  { id: 'perfect', icon: '🎯', title: 'PERFECT HUNT', col: '#ffcf2b',
    goal: t => 2 + Math.min(t, 3), time: t => 14 + Math.min(t, 3) * 2, text: g => `LAND ${g} PERFECTS` },
  { id: 'bounty', icon: '💀', title: 'BOUNTY HUNT', col: '#ff4060',
    goal: t => 3 + Math.min(t, 2), time: () => 13, text: g => `SMASH ${g} GOLD TARGETS`, setup: chSpawnBounty },
  { id: 'coins', icon: '🪙', title: 'COIN FRENZY', col: '#ffd84a',
    goal: t => 30 + 12 * Math.min(t, 4), time: () => 10, text: g => `GRAB ${g} COINS`, setup: chSpawnCoins },
  { id: 'air', icon: '☁️', title: 'SKY HIGH', col: '#7ff0ff', dec: true,
    goal: t => 4 + Math.min(t, 4), time: () => 15, text: g => `${g}s TOTAL AIR TIME` },
  { id: 'speed', icon: '⚡', title: 'TOP SPEED', col: '#2bf0ff', max: true,
    goal: t => Math.min(600, Math.round((Math.max(limitKm(), speed() * KMH) + 60 + 15 * Math.min(t, 4)) / 10) * 10),
    time: () => 8, text: g => `HIT ${g} km/h` },
  { id: 'edge', icon: '🌀', title: 'VOID DANCER', col: '#ff2bd6', dec: true,
    goal: t => 2 + 0.5 * Math.min(t, 3), time: () => 15, text: g => `THE VOID HUNTS · RIDE ITS EDGE ${g}s`,
    ok: () => st.playT > VOID_GRACE + 5, setup: chVoidSurge },
];
const CH_EDGE = 0.05;       // VOID 위험도가 이 이상이면 EDGE 구간 (약 30m 이내)
const CH_EDGE_GAP = 1200;  // VOID DANCER 중 VOID 최대 거리(px) — 평소 3500
const CH_EDGE_PACE = 1.0;  // VOID DANCER 중 VOID 속도 = 공의 최근 평균 속도 × 이 값
const CH_EDGE_MIN = 360;   // 이 거리(px) 안쪽에서는 사냥 가속을 멈춘다
let chFx = [], confetti = [], warnFx = null, cine = null, lbK = 0, bulletK = 1, chPanelPunch = 0;

function chEnabled() { return mode === 'play' && !ranked && p.alive; }
function chFmt(def, v) { return def.dec ? v.toFixed(1) : def.max ? String(Math.floor(v)) : String(Math.floor(v)); }

function updateChallenge(dt) {
  if (!chEnabled()) return;
  const c = st.ch;
  if (!c) {
    if (st.playT < st.chNext) return;
    // 이벤트 구간이나 룰렛과 겹치지 않게 미룬다
    if (st.ev || evIncoming() || roulette) { st.chNext = st.playT + 2; return; }
    chStart();
    return;
  }
  if (c.phase !== 'active') return;
  if (c.def.id === 'air' && !p.grounded && p.airTime > 0.1) chAdd('air', dt);
  else if (c.def.id === 'edge' && st.voidDanger > CH_EDGE) chAdd('edge', dt);
  else if (c.def.id === 'speed') chMax('speed', speed() * KMH);
  if (!st.ch) return; // 방금 성공
  c.left -= dt;
  const sec = Math.ceil(c.left);
  if (sec <= 3 && sec >= 1 && sec !== c.lastSec) { c.lastSec = sec; Sfx.chTick(sec); chPanelPunch = 1; shake += 3; }
  if (c.left <= 0) chFail();
}

function chStart() {
  const pool = CHALLENGES.filter(d => d.id !== st.chLast && (!d.ok || d.ok()));
  const def = pick(pool), tier = st.chTier;
  st.chLast = def.id;
  const goal = def.goal(tier), dur = def.time(tier);
  st.ch = { def, goal, dur, left: dur, prog: 0, phase: 'intro', t: 0, lastSec: 99, tier, step: 0 };
  if (def.setup) def.setup(st.ch);
  // 과하게: 슬로모 + 플래시 + 줌 + 사이렌
  slowT = 0.75; slowScale = 0.3;
  flash(def.col, 0.2); shake += 14; zoomKick = Math.min(zoomKick, -0.1);
  wave(p.x, p.y, def.col, 1800, 18); wave(p.x, p.y, '#ffffff', 1100, 8);
  Sfx.chStart();
}

// 진행 (sum 형)
function chAdd(id, v) {
  const c = st.ch;
  if (!c || c.phase !== 'active' || c.def.id !== id) return;
  const before = c.prog;
  c.prog = Math.min(c.goal, c.prog + v);
  chProgFx(c, before);
  if (c.prog >= c.goal) chClear();
}
// 진행 (최고값 형)
function chMax(id, v) {
  const c = st.ch;
  if (!c || c.phase !== 'active' || c.def.id !== id || v <= c.prog) return;
  const before = c.prog;
  c.prog = Math.min(c.goal, v);
  chProgFx(c, before);
  if (c.prog >= c.goal) chClear();
}
// 진행 연출: 정수 칸(연속형은 0.5초·속도형은 10km/h 단위)을 넘을 때마다 패널 펀치 + 음
function chProgFx(c, before) {
  const unit = c.def.dec ? 0.5 : c.def.max ? 10 : c.def.id === 'coins' ? 5 : 1;
  const st0 = Math.floor(before / unit), st1 = Math.floor(c.prog / unit);
  if (st1 <= st0) return;
  chPanelPunch = 1;
  if (c.def.max && st0 === 0 && before === 0) return; // 속도형 첫 측정은 조용히
  Sfx.chProg(c.prog / c.goal);
  if (!c.def.dec && !c.def.max && c.def.id !== 'coins') {
    pop(`${c.def.icon} ${Math.floor(c.prog)} / ${c.goal}`, c.def.col, 40);
    wave(p.x, p.y, c.def.col, 1100, 10);
    flash(c.def.col, 0.15);
  }
}

function chClear() {
  const c = st.ch;
  st.ch = null;
  st.chTier++; st.chStreak++;
  st.chNext = st.playT + rand(CH_GAP[0], CH_GAP[1]);
  const tier = c.tier;
  const multAdd = 1.5 + 0.5 * Math.min(tier, 6);
  const pts = 120000 * (1 + tier) * st.mult;
  st.mult += multAdd; st.maxMult = Math.max(st.maxMult, st.mult);
  addScore(pts, 'challenge');
  const coins = 10 + 5 * Math.min(tier, 6);
  st.coins += coins; Save.addCoins(coins);
  const lines = [`SCORE +${fmtShort(pts)}`, `MULTIPLIER +${multAdd.toFixed(1)}`, `🪙 +${coins} COINS`];
  if (skill) { skill.cd = 0; lines.push('SKILL READY!'); }
  // 조용한 FEVER (FEVER 배너가 CLEAR 도장을 가리지 않게)
  if (st.feverT <= 0) { st.feverMax = 7 + mods.feverAdd; st.feverT = st.feverMax; mtrack('fever', 1); }
  else st.feverT = Math.min(st.feverMax * 2, st.feverT + 4);
  lines.push('FEVER!');
  // 과한 연출
  hitstop = 0.13; slowT = 0.5; slowScale = 0.35;
  flash('#fff6b0', 0.3); shake += 24; zoomKick = 0.14;
  for (const [col, v, w] of [['#ffffff', 2200, 20], [c.def.col, 1600, 16], ['#ffd84a', 1100, 12]]) wave(p.x, p.y, col, v, w);
  burst(p.x, p.y, 70, { min: 300, max: 1500, cols: ['#ffd84a', '#ffffff', c.def.col, '#ff4fa8', '#2bf0ff'], type: 'star', size: 11, life: 1.1 });
  const s = worldToScreen(p.x, p.y);
  for (let i = 0; i < Math.min(coins, 24); i++) flyCoins.push({ x0: s.x + rand(-30, 30), y0: s.y - 20, t: -i * 0.03, dur: rand(0.5, 0.8), side: rand(-1.5, 1.5) });
  confettiCannon(0, H, -0.95, 90); confettiCannon(W, H, -Math.PI + 0.95, 90);
  jelly.impulse(0, -1, 7); p.eyeHappy = 1.5;
  Sfx.chClear();
  banners.length = 0;
  chFx.push({ type: 'clear', t: 0, dur: 2.6, col: c.def.col, icon: c.def.icon, title: c.def.title, lines, streak: st.chStreak, said: 0 });
}

function chFail() {
  const c = st.ch;
  st.ch = null; st.chStreak = 0;
  st.chNext = st.playT + rand(CH_GAP[0], CH_GAP[1]);
  flash('#1a0630', 0.35); shake += 10;
  Sfx.chFail();
  chFx.push({ type: 'fail', t: 0, dur: 1.7, col: c.def.col, icon: c.def.icon, title: c.def.title, txt: `${chFmt(c.def, c.prog)} / ${chFmt(c.def, c.goal)}` });
}

// BOUNTY: 앞쪽에 황금 표적을 깐다 (속도와 무관하게 부술 수 있다 · 닿아도 죽지 않음)
function chSpawnBounty(c) {
  const n = c.goal + 2;
  const sp = Math.max(speed(), 900);
  const span = clamp(sp * c.dur * 0.5, 3200, 9000), gap = span / n;
  gen.ensure(p.x + 1500 + span + 600);
  for (let i = 0; i < n; i++) {
    const x = p.x + 1500 + gap * (i + 0.5) + rand(-gap * 0.2, gap * 0.2);
    const e = gen.enemy(x, Math.random() < 0.35 ? 'float' : 'ground');
    e.bounty = true; e.size *= 1.15;
  }
}
// VOID DANCER: VOID가 확 다가온다 (EDGE 구간에 들어가려면 속도를 늦춰야 한다)
function chVoidSurge() {
  if (st.voidX < p.x - CH_EDGE_GAP) st.voidX = p.x - CH_EDGE_GAP;
  pop('THE VOID IS HUNTING YOU!', '#ff2bd6', 36);
  wave(p.x, p.y, '#b02bff', 1600, 16);
  Sfx.heartbeat();
}
// COIN FRENZY: 앞쪽 땅 위로 출렁이는 코인 길을 깐다
function chSpawnCoins(c) {
  const sp = Math.max(speed(), 900), span = clamp(sp * c.dur * 0.55, 3000, 10000);
  gen.ensure(p.x + 700 + span + 300);
  const n = Math.ceil(c.goal * 1.1);
  for (let i = 0; i < n; i++) {
    const x = p.x + 700 + span * i / n;
    const y = world.terrain.heightAt(x) - R - 50 - Math.abs(Math.sin(i * 0.3)) * 90;
    world.coins.push({ x, y, big: false, taken: false, t: 0, ph: Math.random() * TAU, ch: true });
  }
}

// 꽃가루 (화면 좌표)
function confettiCannon(x, y, ang, n) {
  for (let i = 0; i < n; i++) {
    const a = ang + rand(-0.35, 0.35), v = rand(700, 1600);
    confetti.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: rand(0, TAU), vr: rand(-14, 14),
      w: rand(7, 14), h: rand(4, 8), life: rand(1.6, 2.6), max: 2.6,
      col: pick(['#ffd84a', '#ff4fa8', '#2bf0ff', '#b6ff2b', '#ffffff', '#ff7a2b', '#b98bff']),
    });
  }
  if (confetti.length > 500) confetti.splice(0, confetti.length - 500);
}

// =====================================================================
//  템포 이벤트 (세트 피스): EV_EVERY(m)마다 하나씩
//    DIVE   : 땅에 달라붙는 급경사 → 바닥 게이트에서 속도 보너스 → 메가 점프
//    BULLET : 메가 발사대 → 실제 궤적 위에 링 5개 + 슬로모
//    TITAN  : 거대 적 추격전. 3번 들이받으면 격파
//  idle → warned(경고 띠) → active(타이틀 카드·레터박스) → done
// =====================================================================
const EVENTS = {
  dive: { title: 'DIVE ZONE', sub: 'HOLD TO DIVE · HIT THE GATE FAST', col: '#2bf0ff', warn: 'STEEP DROP AHEAD' },
  bullet: { title: 'BULLET TIME', sub: "DON'T HOLD · FLY THROUGH THE RINGS", col: '#ffcf2b', warn: 'MEGA LAUNCH AHEAD' },
  titan: { title: 'TITAN CHASE', sub: 'RAM IT 3 TIMES ABOVE THE LIMIT', col: '#ff3b5c', warn: 'TITAN APPROACHING' },
};
const BULLET_SCALE = 0.3;
function evIncoming() { return world.events.some(ev => ev.state === 'warned'); }
function evWarnDist() { return Math.max(2600, speed() * 2.8); }

function updateEvents(dt) {
  const play = mode === 'play';
  for (const ev of world.events) {
    if (ev.state === 'done') continue;
    if (ev.state === 'idle' && p.x > ev.x - evWarnDist()) {
      ev.state = 'warned';
      if (play) { warnFx = { t: 0, dur: 2.0, def: EVENTS[ev.type] }; Sfx.evWarn(); }
    }
    if (ev.state === 'warned' && p.x >= ev.x) evEnter(ev);
    if (ev.state === 'active') EV_UPDATE[ev.type](ev, dt);
  }
}
function evEnter(ev) {
  ev.state = 'active'; ev.t = 0;
  st.ev = ev;
  if (mode !== 'play') return;
  const def = EVENTS[ev.type];
  cine = { t: 0, dur: 1.6, def }; warnFx = null;
  flash(def.col, 0.22); shake += 16; zoomKick = Math.min(zoomKick, -0.1);
  wave(p.x, p.y, def.col, 2000, 18); wave(p.x, p.y, '#ffffff', 1200, 8);
  Sfx.evStart();
}
function evEnd(ev) {
  ev.state = 'done';
  if (st.ev === ev) st.ev = null;
  st.bullet = false;
}
// DIVE 활강 중에는 땅에 달라붙는다 (급경사에서 붕 떠서 착지 판정이 생기지 않게)
function diveGlue() { const ev = st.ev; return !!ev && ev.type === 'dive' && p.x > ev.glue0 && p.x < ev.gate; }

const EV_UPDATE = {
  dive(ev, dt) {
    ev.t += dt;
    const play = mode === 'play';
    if (!ev.gated && p.x < ev.gate && play) {
      boostVis = Math.max(boostVis, 0.35 + clamp(speed() / 4000, 0, 0.5));
      if (p.x > ev.glue0 && Math.random() < 0.7) spawn({ x: p.x - R, y: p.y + R * 0.6, vx: -p.vx * 0.3 + rand(-80, 80), vy: -rand(150, 400), life: rand(0.2, 0.4), size: rand(3, 6), col: pick(['#2bf0ff', '#ffffff', '#7ff0ff']), type: 'spark', g: 1500, drag: 1 });
    }
    if (!ev.gated && p.x >= ev.gate) {
      ev.gated = true;
      if (!play) return;
      const kmh = Math.round(speed() * KMH);
      const add = Math.max(0.5, (kmh - 150) / 60);
      const pts = 2500 * kmh * st.mult;
      st.mult += add; st.maxMult = Math.max(st.maxMult, st.mult);
      addScore(pts, 'event');
      banner(`DIVE ${kmh} km/h!!`, `+${fmtShort(pts)} · MULT +${add.toFixed(1)}`, '#2bf0ff');
      for (const [col, v, w] of [['#ffffff', 2000, 18], ['#2bf0ff', 1500, 14]]) wave(p.x, p.y, col, v, w);
      burst(p.x, p.y, 50, { min: 400, max: 1400, cols: ['#2bf0ff', '#ffffff', '#7ff0ff', '#ffd84a'], type: 'spark', life: 0.8 });
      flash('#bff8ff', 0.3); shake += 18; hitstop = 0.08; zoomKick = 0.1;
      Sfx.milestone(); Sfx.boost();
    }
    if (p.x > ev.end) evEnd(ev);
  },
  bullet(ev, dt) {
    if (!ev.launched && p.x > ev.lip + 4 && !p.grounded) { ev.launched = true; bulletRings(ev); }
    if (ev.launched && !ev.over) {
      ev.real = (ev.real || 0) + dt / Math.max(0.05, bulletK);
      const on = !p.grounded && p.x < ev.ringEnd + 150 && ev.real < 5;
      if (on && !st.bullet && mode === 'play') { Sfx.bulletIn(); flash('#ffffff', 0.3); zoomKick = 0.12; cine = null; }
      st.bullet = on && mode === 'play';
      if (!on) {
        ev.over = true; st.bullet = false;
        if (mode === 'play') {
          Sfx.bulletOut();
          if (ev.got >= ev.rings) {
            const pts = 250000 * st.mult; st.mult += 2; st.maxMult = Math.max(st.maxMult, st.mult);
            addScore(pts, 'event');
            banner('ALL RINGS!!', `+${fmtShort(pts)} · MULT +2.0`, '#ffcf2b');
            confettiCannon(0, H, -0.9, 60); confettiCannon(W, H, -Math.PI + 0.9, 60);
            flash('#ffcf2b', 0.4); shake += 12; Sfx.chClear();
          } else if (ev.got > 0) pop(`RINGS ${ev.got} / ${ev.rings}`, '#ffcf2b', 40, true);
          else pop('NO RINGS.. DON\'T HOLD!', '#ffffff', 32, true);
        }
      }
    }
    if (p.x > ev.end || (ev.over && p.grounded)) evEnd(ev);
  },
  titan(ev, dt) {
    if (mode !== 'play') { evEnd(ev); return; }
    if (!ev.boss) spawnTitan(ev);
    const b = ev.boss;
    ev.t += dt; b.t += dt;
    b.flash = Math.max(0, b.flash - dt * 4);
    b.inv -= dt; b.dash = Math.max(0, b.dash - dt);
    if (b.dead) { b.deadT += dt; if (b.deadT > 1.0) evEnd(ev); return; }
    const pv = Math.max(p.vx, 400);
    // 평소엔 공보다 조금 느리게 도망 → 따라잡을 수 있다. 맞으면 앞으로 돌진해서 거리를 벌린다
    let v;
    if (b.escape) v = pv + 2600;
    else if (b.dash > 0) v = pv + 900;
    else if (b.x < p.x - 150) v = pv + 700;     // 공이 뛰어넘어 버렸으면 다시 앞질러 간다
    else v = Math.max(450, pv - 650);
    b.vx += (v - b.vx) * Math.min(1, dt * 6);
    b.x += b.vx * dt;
    const hop = Math.abs(Math.sin(b.t * 3.3)) * (b.dash > 0 ? 40 : 120);
    b.y = world.terrain.heightAt(b.x) - b.size * 0.5 - hop;
    if (hop < 8 && b.lastHop >= 8) { shake += 4; burst(b.x, b.y + b.size * 0.5, 10, { angle: -Math.PI / 2, spread: 1.4, min: 100, max: 400, cols: ['#ffffff', '#c9a8ff'], type: 'dot', size: 7, g: 900 }); }
    b.lastHop = hop;
    // 앞길의 잡몹은 밟아 부순다
    for (const e of world.enemies) {
      if (!e.alive || e.bounty || Math.abs(e.x - b.x) > b.size * 0.6) continue;
      e.alive = false; e.dead = 0;
      burst(e.x, e.y, 16, { min: 200, max: 700, cols: ['#ff2440', '#fff', '#ffcf2b'], type: 'shard', g: 1500, drag: 0.6 });
    }
    if (b.inv <= 0 && p.alive && Math.hypot(p.x - b.x, p.y - b.y) < R + b.size * 0.5) titanHit(ev, b);
    if (!b.escape && ev.t > 26) {
      b.escape = true;
      banner('TITAN ESCAPED', `${b.maxHp - b.hp} / ${b.maxHp} HITS`, '#c9a8ff');
      Sfx.chFail();
    }
    if (b.escape && b.x > p.x + 5000) evEnd(ev);
  },
};

function spawnTitan(ev) {
  const x = p.x + 1500;
  gen.ensure(x + 3000);
  ev.boss = { x, y: world.terrain.heightAt(x) - 110, vx: Math.max(p.vx, 400), size: 190, hp: 3, maxHp: 3, inv: 0.5, dash: 0, t: 0, flash: 0, dead: false, deadT: 0, escape: false, lastHop: 0 };
  st.boss = ev.boss;
  Sfx.titanRoar();
  shake += 26;
  wave(x, ev.boss.y, '#ff3b5c', 2400, 22); wave(x, ev.boss.y, '#1a0630', 1600, 14);
}
function titanHit(ev, b) {
  b.inv = 0.7;
  // 공은 위로 튕겨 오른다 (BIG_AIR 미만 체공이라 전복 위험 없이 PERFECT 를 노릴 수 있다)
  p.vy = -1000; p.grounded = false; p.noSnapT = 0.25; p.airTime = 0.01; p.y -= 6; resetAir();
  jelly.impulse(0, -1, 7);
  if (!p.breaker) {
    p.vx *= 0.55; b.dash = 0.9;
    pop(`BLOCKED! NEED ${limitKm()}+ km/h`, '#ff3b5c', 36, true);
    shake += 12; flash('#ff3b5c', 0.25); Sfx.deny(); Sfx.titanHit();
    return;
  }
  b.hp--; b.flash = 1; b.dash = 0.9;
  p.vx += 300;
  const pts = 60000 * st.mult;
  addScore(pts, 'event'); st.mult += 0.5; st.maxMult = Math.max(st.maxMult, st.mult);
  hitstop = 0.15; shake += 26; flash('#ffffff', 0.3); zoomKick = 0.15;
  wave(b.x, b.y, '#ffffff', 2000, 18); wave(b.x, b.y, '#ff3b5c', 1400, 14);
  for (let i = 0; i < 26; i++) {
    const a = rand(0, TAU), s = rand(300, 1200);
    spawn({ x: b.x, y: b.y, vx: Math.cos(a) * s + p.vx * 0.4, vy: Math.sin(a) * s - 300, life: rand(0.6, 1.3), size: rand(10, 24), col: pick(['#ff2440', '#a0001c', '#5a0010', '#fff']), type: 'shard', g: 1800, drag: 0.6 });
  }
  Sfx.titanHit();
  if (b.hp > 0) {
    banner(`HIT ${b.maxHp - b.hp} / ${b.maxHp}!!`, `+${fmtShort(pts)}`, '#ff3b5c');
    return;
  }
  // 격파
  b.dead = true; b.deadT = 0;
  const big = 300000 * st.mult;
  addScore(big, 'event'); st.mult += 3; st.maxMult = Math.max(st.maxMult, st.mult);
  banner('TITAN DOWN!!', `+${fmtShort(big)} · MULT +3`, '#ff3b5c');
  slowT = 0.7; slowScale = 0.25; hitstop = 0.2;
  flash('#ffffff', 0.45); shake += 30;
  for (const [col, v, w] of [['#ffffff', 3000, 26], ['#ff3b5c', 2200, 20], ['#ffd84a', 1500, 14]]) wave(b.x, b.y, col, v, w);
  burst(b.x, b.y, 90, { min: 300, max: 1800, cols: ['#ffd84a', '#ff3b5c', '#ffffff', '#ff7a2b'], type: 'spark', life: 1.1 });
  for (let i = 0; i < 40; i++) {
    const a = rand(0, TAU), s = rand(300, 1500);
    spawn({ x: b.x, y: b.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 400, life: rand(0.8, 1.6), size: rand(12, 30), col: pick(['#ff2440', '#a0001c', '#5a0010', '#2a0008']), type: 'shard', g: 1800, drag: 0.5 });
  }
  // 코인 분수: 진짜 코인이 앞쪽으로 쏟아진다
  for (let i = 0; i < 30; i++) {
    const x = b.x + rand(100, 2200), gy = world.terrain.heightAt(x);
    world.coins.push({ x, y: b.y - rand(200, 700), big: i < 3, taken: false, t: 0, ph: Math.random() * TAU, fall: true, vy: rand(-300, 100), ty: gy - R - rand(15, 160) });
  }
  confettiCannon(0, H, -0.95, 80); confettiCannon(W, H, -Math.PI + 0.95, 80);
  Sfx.titanDown();
}

// 발사 순간 공의 실제 속도로 궤적을 계산해 링 5개를 그 위에 놓는다
function bulletRings(ev) {
  const T = world.terrain, h = 1 / 120, g = G * (p.lowGravT > 0 ? 0.42 : 1), k = DRAG * mods.drag * 0.45;
  let x = p.x, y = p.y, vx = p.vx, vy = p.vy;
  const pts = [];
  for (let t = 0; t < 6; t += h) {
    const sp = Math.hypot(vx, vy);
    vx -= vx * sp * k * h; vy += (g - vy * sp * k) * h;
    x += vx * h; y += vy * h;
    if (y + R >= T.heightAt(x)) break;
    pts.push(x, y);
  }
  const n = pts.length / 2, N = 5;
  ev.rings = 0; ev.got = 0; ev.ringEnd = p.x;
  if (n < 30) { ev.ringEnd = p.x; return; }
  for (let i = 0; i < N; i++) {
    const j = Math.floor(n * (0.12 + i * 0.13));
    world.rings.push({ x: pts[j * 2], y: pts[j * 2 + 1], h: 100, taken: false, t: 0, bullet: true, idx: i });
    ev.ringEnd = pts[j * 2]; ev.rings++;
  }
}

// =====================================================================
//  FX
// =====================================================================
function spawn(o) { if (parts.length > 1400) return; o.max = o.life; o.g = o.g || 0; o.drag = o.drag == null ? 2 : o.drag; o.rot = rand(0, TAU); o.vr = rand(-12, 12); parts.push(o); }
function burst(x, y, n, o) {
  for (let i = 0; i < n; i++) {
    const a = o.angle != null ? o.angle + rand(-o.spread, o.spread) : rand(0, TAU);
    const s = rand(o.min || 100, o.max || 600);
    spawn({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.25, o.life || 0.8), size: rand(2, o.size || 6),
      col: o.cols ? pick(o.cols) : `hsl(${rand(0, 360)},100%,62%)`, type: o.type || 'dot', g: o.g || 0, drag: o.drag,
    });
  }
}
function wave(x, y, col, vr = 1000, w = 10) { waves.push({ x, y, r: R, vr, life: 0.45, max: 0.45, col, w }); }
function flash(col, a) { flashCol = col; flashA = Math.max(flashA, a); }
// 골드 러시: 화면 위에서 쏟아지는 동전 (연출용, 화면 좌표)
function newRainCoin(initial) {
  return { x: rand(0, W), y: initial ? rand(-H * 0.8, -20) : -30, vx: rand(-60, 60), vy: rand(150, 450), rot: rand(0, TAU), vr: rand(4, 10), s: rand(0.6, 1.4) };
}
function hudCoinPos() {
  // safe 영역 기준 좌표. safe 밖(전체 화면 좌표)에서 부르면 safe 여백만큼 더해 준다
  const w = safeOn ? W : FW - SAFE.l - SAFE.r, h = safeOn ? H : FH - SAFE.t - SAFE.b;
  const fs = clamp(Math.min(w * 0.05, h * 0.075), 22, 58);
  const ox = safeOn ? 0 : SAFE.l, oy = safeOn ? 0 : SAFE.t;
  return { x: 28 + ox, y: (w < 640 ? 14 + fs + fs * 2.6 + 40 : 34) + oy };
}
function drawCoinIcon(x, y, r, sx = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(sx, 1);
  ctx.fillStyle = '#b8860b'; ctx.beginPath(); ctx.arc(0, r * 0.15, r, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fff6b0'; ctx.beginPath(); ctx.arc(0, 0, r * 0.55, 0, TAU); ctx.fill();
  ctx.restore();
}
function drawGoldLayer() {
  if (goldVis > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255,170,30,${0.1 * goldVis})`;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
  ctx.save();
  for (const c of coinRain) {
    ctx.globalAlpha = 0.9;
    drawCoinIcon(c.x, c.y, 11 * c.s, Math.max(0.15, Math.abs(Math.cos(c.rot))));
  }
  ctx.globalAlpha = 1;
  const hp = hudCoinPos();
  for (const c of flyCoins) {
    const k = smooth(clamp(c.t / c.dur, 0, 1));
    const x = lerp(c.x0, hp.x, k) + Math.sin(k * Math.PI) * 80 * c.side;
    const y = lerp(c.y0, hp.y, k) - Math.sin(k * Math.PI) * 60;
    drawCoinIcon(x, y, 12 * (1 - k * 0.3));
  }
  ctx.restore();
}
function pop(text, col, size = 32, top = false) {
  // 공 위에 띄우면 다음 착지 지점을 가리므로, 연출 띠의 바깥쪽(공에서 먼 쪽) 줄에 띄운다
  const z = zoneGeom(fxZone.side), topSide = fxZone.side === 'top';
  const ox = safeOn ? SAFE.l : 0, oy = safeOn ? SAFE.t : 0;
  let x = FW / 2;
  if (!top && p) x = clamp(worldToScreen(p.x, p.y).x + ox + 60, 120, FW - 120);
  size *= clamp(z.h / 170, 0.65, 1); // 낮은 화면(가로 모드 폰)에서는 작게
  // 최근 팝업이 있으면 위아래로 쌓지 않고 옆으로 비켜 놓는다 (공 쪽으로 내려오지 않게)
  const recent = pops.filter(q => q.max - q.life < 0.45).length;
  if (recent) x = clamp(x + (recent % 2 ? 1 : -1) * Math.ceil(recent / 2) * FW * 0.22, 100, FW - 100);
  const y = topSide ? z.y0 + size * 0.55 : z.y1 - size * 0.35;
  pops.push({ text, col, size, x: x - ox, y: y - oy, vy: topSide ? -15 : 12, life: 1.1, max: 1.1 });
  if (pops.length > 8) pops.shift();
}
function banner(text, sub, col) {
  banners.unshift({ text, sub, col, life: 1.5, max: 1.5 });
  if (banners.length > 2) banners.pop();
  if (banners[1]) banners[1].life = Math.min(banners[1].life, 0.4);
}
function fxPerfect(cx, cy) {
  wave(cx, cy, '#ffffff', 1800, 16);
  wave(cx, cy, '#ff2bd6', 1300, 12);
  wave(cx, cy, '#2bf0ff', 900, 10);
  burst(cx, cy, 60, { min: 300, max: 1500, type: 'spark', life: 0.7 });
  burst(cx, cy, 20, { min: 100, max: 600, type: 'star', size: 10, life: 0.9 });
  flash('#ffffff', 0.45);
  shake += 12;
  slowT = 0.14; slowScale = 0.3;
  zoomKick = 0.1;
  perfectFlash = 1; boostVis = Math.max(boostVis, 0.9);
}

function updateFX(fxDt, rdt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const q = parts[i];
    q.life -= fxDt;
    if (q.life <= 0) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
    const k = Math.exp(-q.drag * fxDt);
    q.vx *= k; q.vy = q.vy * k + q.g * fxDt;
    q.x += q.vx * fxDt; q.y += q.vy * fxDt; q.rot += q.vr * fxDt;
  }
  for (let i = waves.length - 1; i >= 0; i--) {
    const w = waves[i]; w.life -= fxDt; w.r += w.vr * fxDt; w.vr *= Math.exp(-3 * fxDt);
    if (w.life <= 0) waves.splice(i, 1);
  }
  for (let i = pops.length - 1; i >= 0; i--) { const q = pops[i]; q.life -= rdt; q.y += (q.vy ?? -50) * rdt; if (q.life <= 0) pops.splice(i, 1); }
  for (let i = banners.length - 1; i >= 0; i--) { banners[i].life -= rdt; if (banners[i].life <= 0) banners.splice(i, 1); }
  shake = Math.min(40, Math.max(0, shake - rdt * (shake * 7 + 3)));
  flashA = Math.max(0, flashA - rdt * 2.4);
  zoomKick *= Math.exp(-rdt * 5);
  scorePunch = Math.max(0, scorePunch - rdt * 2.5);
  multPunch = Math.max(0, multPunch - rdt * 2.5);
  boostVis = Math.max(0, boostVis - rdt * 1.4);
  perfectFlash = Math.max(0, perfectFlash - rdt * 2.2);
  coinPunch = Math.max(0, coinPunch - rdt * 4);
  odPunch = Math.max(0, odPunch - rdt * 1.5);
  goldVis = clamp(goldVis + ((frameFlags.gold && mode !== 'dead') ? rdt * 4 : -rdt * 2), 0, 1);
  for (let i = coinRain.length - 1; i >= 0; i--) {
    const c = coinRain[i];
    c.vy += 500 * fxDt; c.y += c.vy * fxDt; c.x += c.vx * fxDt; c.rot += c.vr * fxDt;
    if (c.y > H + 40) coinRain.splice(i, 1);
  }
  for (let i = confetti.length - 1; i >= 0; i--) {
    const q = confetti[i];
    q.life -= rdt;
    if (q.life <= 0 || q.y > H + 60) { confetti[i] = confetti[confetti.length - 1]; confetti.pop(); continue; }
    const k = Math.exp(-2.2 * rdt);
    q.vx *= k; q.vy = q.vy * k + 900 * rdt;
    q.x += q.vx * rdt + Math.sin(q.rot * 0.7) * 30 * rdt; q.y += q.vy * rdt; q.rot += q.vr * rdt;
  }
  for (let i = flyCoins.length - 1; i >= 0; i--) {
    const c = flyCoins[i];
    c.t += rdt;
    if (c.t >= c.dur) { flyCoins.splice(i, 1); coinPunch = 1; }
  }

  if (p) {
    const sp = speed();
    const va = Math.atan2(p.vy, p.vx);
    const stretch = Math.min(0.3, sp / 8500) + boostVis * 0.06;
    const charge = (!p.grounded && p.airHeld && p.holding) ? clamp(p.charge / 1.1, 0, 1) : 0;
    jelly.update(fxDt, va, stretch, p.grounded && p.holding ? 1 : 0, p.nx, p.ny, charge);
    if (sp > 1500) jelly.poke((sp - 1500) / 3000 * 0.8);
    if (charge > 0.5) jelly.poke(charge * 0.6);
    p.blinkT -= rdt; if (p.blinkT < -0.12) p.blinkT = rand(1.5, 4);
    updateDust(fxDt, sp);
    // 스크린 스피드라인
    const sn = clamp((sp - 500) / 2500, 0, 1.4) + boostVis * 0.6;
    for (const l of LINES) {
      l.x -= fxDt * (0.4 + sn * 4.2) * l.sp;
      if (l.x < -1.6) { l.x = 1.5 + rand(0, 0.4); l.y = rand(-1, 1); l.len = rand(0.08, 0.35); l.hue = rand(0, 360); }
    }
    const ta = Math.atan2(p.vy, Math.max(p.vx, 50));
    lineAng += (ta - lineAng) * Math.min(1, rdt * 6);
  }
}

function updateDust(dt, sp) {
  const vb = viewBounds();
  while (dust.length < 130) dust.push(newDust(vb, true));
  const ux = sp > 1 ? p.vx / sp : 1, uy = sp > 1 ? p.vy / sp : 0;
  const RR = R * 4.5;
  for (const d of dust) {
    const k = Math.exp(-dt * 2.2);
    d.vx *= k; d.vy *= k;
    d.x += d.vx * dt; d.y += d.vy * dt;
    if (p.alive && sp > 400) {
      const rx = d.x - p.x, ry = d.y - p.y, dist = Math.hypot(rx, ry);
      if (dist < RR) {
        const along = rx * ux + ry * uy;
        let px = rx - along * ux, py = ry - along * uy;
        const pl = Math.hypot(px, py) || 1;
        const f = (1 - dist / RR) * sp * 4 * dt;
        d.vx += px / pl * f + ux * f * 0.4; d.vy += py / pl * f + uy * f * 0.4;
        d.hit = 1;
      }
    }
    d.hit = Math.max(0, d.hit - dt * 1.5);
    if (d.x < vb.l - 300 || d.y < vb.t - 500 || d.y > vb.b + 500 || d.x > vb.r + 2200) Object.assign(d, newDust(vb, false));
  }
}
function newDust(vb, initial) {
  return { x: initial ? rand(vb.l, vb.r) : rand(vb.r, vb.r + 1400), y: rand(vb.t - 100, vb.b + 100), vx: 0, vy: 0, s: rand(0.6, 1.6), hit: 0, hue: Math.random() < 0.5 ? -1 : rand(0, 360) };
}

// =====================================================================
//  Camera
// =====================================================================
function effZoom() { return cam.zoom * (1 + zoomKick); }
function viewHalfW() { return (W / 2) / effZoom() * 1.12 + 80; }
function viewBounds() {
  const z = effZoom(), hw = (W / 2) / z, hh = (H / 2) / z;
  const c = Math.abs(Math.cos(cam.rot)), s = Math.abs(Math.sin(cam.rot));
  const ew = hw * c + hh * s, eh = hw * s + hh * c;
  return { l: cam.x - ew - 60, r: cam.x + ew + 60, t: cam.y - eh - 60, b: cam.y + eh + 60 };
}
function worldToScreen(x, y) {
  const z = effZoom(), dx = (x - cam.x) * z, dy = (y - cam.y) * z;
  const c = Math.cos(cam.rot), s = Math.sin(cam.rot);
  const ox = safeOn ? SAFE.l : 0, oy = safeOn ? SAFE.t : 0;
  return { x: FW / 2 + dx * c - dy * s - ox, y: FH / 2 + dx * s + dy * c - oy };
}
function updateCamera(dt) {
  if (!p) return;
  const sp = speed();
  const skyOut = world.sky && world.sky.phase !== 'fall' ? 0.86 : 1; // 하늘길 위에서는 살짝 줌아웃
  const zt = baseZoom() * lerp(1.1, 0.66, clamp((sp - 250) / 3000, 0, 1)) * skyOut;
  cam.zoom += (zt - cam.zoom) * Math.min(1, dt * 2.2);
  const z = cam.zoom;
  const leadT = (p.alive ? clamp(p.vx * 0.3, -150, 700) : 0) + (W / z) * 0.1;
  cam.lead += (leadT - cam.lead) * Math.min(1, dt * 2.5);
  cam.x = p.x + cam.lead;
  const ty = p.y - (H / z) * 0.06 + (p.alive ? clamp(p.vy * 0.14, -200, 260) : 0);
  cam.y += (ty - cam.y) * Math.min(1, dt * 5);
  const lim = (H / z) * 0.36;
  if (p.y - cam.y > lim) cam.y = p.y - lim;
  if (cam.y - p.y > lim) cam.y = p.y + lim;
  const rt = p.alive ? clamp(Math.atan2(p.vy, Math.max(200, p.vx)) * 0.1, -0.09, 0.09) : 0;
  cam.rot += (rt - cam.rot) * Math.min(1, dt * 3);
  bgRefY += (cam.y - bgRefY) * Math.min(1, dt * 0.6);
  const dx = cam.x - lastCamX; lastCamX = cam.x;
  const f = [0.05, 0.12, 0.25, 0.42, 0.7];
  for (let i = 0; i < 5; i++) bgOff[i] += dx * z * f[i];
}

// =====================================================================
//  Render
// =====================================================================
function render(rdt) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (!p) return;
  if (Save.data.look.shuffle && !$('custom').classList.contains('hidden')) paintPreview();
  const sp = speed();
  // 배경 핵심 색(꾸미기)을 중심으로 천천히 ±20 흔들린다. 하늘·산·트랙 색이 모두 이 hue 에서 나온다
  const hue = ((lookHue('sky') + st.biomeHue + Math.sin(time * 0.05 + st.dist * 0.0004) * 20 + (st.feverT > 0 ? Math.sin(time * 3) * 20 : 0)) % 360 + 360) % 360;
  drawSky(hue);
  if (st.biomeDark > 0.01) { ctx.fillStyle = `rgba(16,0,40,${st.biomeDark.toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
  drawParallax(hue);

  const z = effZoom();
  const shx = (Math.random() - 0.5) * shake, shy = (Math.random() - 0.5) * shake;
  ctx.save();
  ctx.translate(W / 2 + shx, H / 2 + shy);
  ctx.rotate(cam.rot);
  ctx.scale(z, z);
  ctx.translate(-cam.x, -cam.y);
  const vb = viewBounds();
  drawDust(sp, z);
  drawTerrain(vb, hue);
  drawPads(vb);
  drawSigns(vb);
  drawEventSigns(vb);
  drawBestFlag(vb);
  drawSkyway(vb);
  drawRings(vb);
  drawCoins(vb);
  drawEnemies(vb);
  drawTitan(vb);
  if (p.alive) { drawTrail(sp); drawWind(sp); drawBall(sp); drawCue(); if (p.shieldT > 0) drawShield(); }
  drawParticles();
  drawWaves();
  drawVoid(vb);
  drawEdgeZone(vb);
  ctx.restore();

  drawSpeedLines(sp);
  drawFocusLines();
  drawOverlays(sp);
  drawEventOverlay();
  drawGoldLayer();
  updateFxZone(rdt);
  // HUD 와 큰 문구는 노치·홈 바를 피한 safe 영역 안에 (큰 문구는 공과 먼 연출 띠에)
  withSafe(() => {
    if (mode !== 'demo' && mode !== 'menu') drawHUD(sp, rdt);
    fxLayer(fxZone.a, () => {
      drawEventHUD();
      drawBanners();
      drawWarn();
      drawCine();
      drawChIntro();
      drawChFx();
    });
  });
  drawPops();
  drawConfetti();
}

function drawSky(hue) {
  // 파스텔 하늘: 라벤더 → 핑크 → 피치 (hue 가 천천히 돌며 색감이 바뀐다)
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, `hsl(${hue},70%,80%)`);
  g.addColorStop(0.55, `hsl(${(hue + 30) % 360},80%,86%)`);
  g.addColorStop(1, `hsl(${(hue + 60) % 360},90%,90%)`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // 반짝이 (파스텔 위라 흰 별 + 은은하게)
  ctx.fillStyle = '#fff';
  for (const s of STARS) {
    const x = ((s.x * W - bgOff[0] * 0.3) % W + W) % W;
    ctx.globalAlpha = 0.3 + 0.6 * Math.abs(Math.sin(time * 2 + s.tw));
    ctx.fillRect(x, s.y * H, s.s + 0.6, s.s + 0.6);
  }
  ctx.globalAlpha = 1;
  // 줄무늬 해 (신스웨이브 → 파스텔)
  const sr = Math.min(W, H) * 0.2, sx = W * 0.72, sy = H * 0.38 - (cam.y - bgRefY) * 0.02;
  const sg = ctx.createLinearGradient(0, sy - sr, 0, sy + sr);
  sg.addColorStop(0, '#fff6a8'); sg.addColorStop(0.5, '#ffb38a'); sg.addColorStop(1, `hsl(${(hue + 320) % 360},90%,76%)`);
  ctx.save();
  ctx.beginPath();
  ctx.rect(sx - sr, sy - sr, sr * 2, sr * 1.0);
  for (let yy = sy; yy < sy + sr; yy += 22) {
    const hgt = 22 - ((yy - sy) / sr) * 14;
    ctx.rect(sx - sr, yy + (22 - hgt), sr * 2, hgt);
  }
  ctx.clip();
  ctx.fillStyle = sg;
  ctx.beginPath(); ctx.arc(sx, sy, sr, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(sx, sy, sr * 0.6, sx, sy, sr * 2.2);
  glow.addColorStop(0, 'rgba(255,170,210,0.22)'); glow.addColorStop(1, 'rgba(255,170,210,0)');
  ctx.fillStyle = glow; ctx.fillRect(sx - sr * 2.2, sy - sr * 2.2, sr * 4.4, sr * 4.4);
  ctx.globalCompositeOperation = 'source-over';
}

function ridge(x, seed) {
  return Math.sin(x * 0.0021 + seed) * 0.5 + Math.sin(x * 0.0053 + seed * 2.3) * 0.3 + Math.sin(x * 0.013 + seed * 4.1) * 0.2;
}
function drawParallax(hue) {
  const vOff = (cam.y - bgRefY) * effZoom();
  // 파스텔 산: 먼 산일수록 옅게
  const layers = [
    { i: 0, base: 0.58, amp: 0.2, seed: 1.3, l: 82, hs: 20 },
    { i: 1, base: 0.67, amp: 0.16, seed: 4.1, l: 76, hs: 70 },
    { i: 2, base: 0.77, amp: 0.12, seed: 7.7, l: 70, hs: 130 },
  ];
  for (const L of layers) {
    const f = [0.05, 0.12, 0.25][L.i];
    const yo = -vOff * f * 0.7;
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let sx = 0; sx <= W + 24; sx += 24) ctx.lineTo(sx, H * L.base + ridge(sx + bgOff[L.i], L.seed) * H * L.amp + yo);
    ctx.lineTo(W, H); ctx.closePath();
    ctx.fillStyle = `hsl(${(hue + L.hs * 0.3) % 360},55%,${L.l}%)`;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2; ctx.stroke();
  }
  // 떠다니는 도형들
  ctx.lineWidth = 3;
  for (const [li, cell, alpha, scale] of [[3, 300, 0.3, 1], [4, 480, 0.15, 1.9]]) {
    const off = bgOff[li], yo = -vOff * (li === 3 ? 0.42 : 0.7);
    const i0 = Math.floor(off / cell) - 1, i1 = Math.floor((off + W) / cell) + 1;
    for (let i = i0; i <= i1; i++) {
      const r1 = hash(i * 7 + li), r2 = hash(i * 13 + 5), r3 = hash(i * 17 + 9), r4 = hash(i * 23 + 3);
      const x = i * cell - off + r1 * cell * 0.7, y = H * (0.08 + r2 * 0.6) + yo;
      const s = (12 + r3 * 34) * scale, rot = time * (r4 - 0.5) * 3 + r1 * 6;
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
      ctx.strokeStyle = `hsla(${(hue + (r1 < 0.5 ? -30 : 40) + 360) % 360},80%,98%,${alpha * 2})`;
      ctx.beginPath();
      const k = Math.floor(r4 * 4);
      if (k === 0) { ctx.moveTo(0, -s); ctx.lineTo(s * 0.87, s * 0.5); ctx.lineTo(-s * 0.87, s * 0.5); ctx.closePath(); }
      else if (k === 1) ctx.arc(0, 0, s * 0.8, 0, TAU);
      else if (k === 2) ctx.rect(-s * 0.7, -s * 0.7, s * 1.4, s * 1.4);
      else { ctx.moveTo(-s, 0); ctx.lineTo(s, 0); ctx.moveTo(0, -s); ctx.lineTo(0, s); }
      ctx.stroke();
      ctx.restore();
    }
  }
}

function drawDust(sp, z) {
  const a = clamp((sp - 250) / 1400, 0.12, 0.85);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  const k = 0.035;
  for (const d of dust) {
    let ex = (p.vx - d.vx) * k, ey = (p.vy - d.vy) * k;
    const l = Math.hypot(ex, ey);
    if (l > 300) { ex *= 300 / l; ey *= 300 / l; }
    ctx.strokeStyle = GOLD() ? `rgba(255,214,90,${a * (0.5 + d.hit * 0.5)})` : `rgba(255,255,255,${a * (0.5 + d.hit * 0.5)})`;
    ctx.lineWidth = (1.6 + d.s + d.hit * 2) / z;
    ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + ex + 0.5, d.y + ey); ctx.stroke();
  }
  ctx.restore();
}

function drawTerrain(vb, hue) {
  const T = world.terrain, ys = T.ys, lo = T.offset;
  const i0 = Math.max(lo, Math.floor(vb.l / STEP) - 1), i1 = Math.min(lo + ys.length - 1, Math.ceil(vb.r / STEP) + 1);
  if (i1 <= i0) return;
  const surf = new Path2D();
  let minY = 1e9, maxY = -1e9;
  surf.moveTo(i0 * STEP, ys[i0 - lo]);
  for (let i = i0 + 1; i <= i1; i++) { const y = ys[i - lo]; surf.lineTo(i * STEP, y); if (y < minY) minY = y; if (y > maxY) maxY = y; }
  const bottom = Math.max(vb.b, maxY) + 600;
  const gold = GOLD();
  const gh = (hue + 275) % 360; // 트랙 hue: 하늘(라벤더) 보다 85도 앞 → 민트~아쿠아
  const fill = new Path2D(surf);
  fill.lineTo(i1 * STEP, bottom); fill.lineTo(i0 * STEP, bottom); fill.closePath();

  const gr = ctx.createLinearGradient(vb.l, 0, vb.r, 0);
  for (let k = 0; k <= 6; k++) {
    const x = vb.l + (vb.r - vb.l) * k / 6;
    gr.addColorStop(k / 6, gold
      ? `hsl(${42 + Math.sin(x * 0.003 + time * 3) * 6},90%,${46 + Math.sin(x * 0.004) * 8}%)`
      : `hsl(${(gh + Math.sin(x * 0.0015) * 20 + 360) % 360},55%,${72 + Math.sin(x * 0.0021) * 4}%)`); // 파스텔 민트~아쿠아 트랙
  }
  ctx.fillStyle = gr; ctx.fill(fill);

  ctx.save();
  ctx.clip(fill);
  // 사선 줄무늬 (월드에 붙어서 지나감 → 속도 기준점)
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  const sw = 180, k0 = Math.floor((vb.l - 600) / sw), k1 = Math.ceil(vb.r / sw);
  ctx.beginPath();
  for (let k = k0; k <= k1; k += 2) {
    const x = k * sw;
    ctx.moveTo(x, minY - 60); ctx.lineTo(x + 80, minY - 60); ctx.lineTo(x + 80 - 600, bottom); ctx.lineTo(x - 600, bottom); ctx.closePath();
  }
  ctx.fill();
  // 내부 띠
  ctx.lineJoin = 'round';
  ctx.translate(0, 34);
  ctx.strokeStyle = gold ? 'rgba(255,246,176,0.45)' : `hsla(${gh},70%,90%,0.6)`; ctx.lineWidth = 20; ctx.stroke(surf);
  ctx.translate(0, 44);
  ctx.strokeStyle = gold ? 'rgba(150,90,0,0.45)' : `hsla(${gh},45%,55%,0.3)`; ctx.lineWidth = 12; ctx.stroke(surf);
  ctx.restore();

  const dg = ctx.createLinearGradient(0, cam.y - 200, 0, vb.b + 300);
  dg.addColorStop(0, 'rgba(90,40,130,0)'); dg.addColorStop(1, 'rgba(90,40,130,0.25)');
  ctx.fillStyle = dg; ctx.fill(fill);

  // 표면 네온
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = gold ? 'rgba(255,200,40,0.45)' : `hsla(${gh},80%,70%,0.25)`; ctx.lineWidth = gold ? 44 : 30; ctx.stroke(surf);
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = gold ? '#ffd84a' : `hsl(${gh},60%,48%)`; ctx.lineWidth = 9; ctx.stroke(surf);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke(surf);

  // 지면 기둥 (휙휙 지나가는 기준점)
  const ps = 240, p0 = Math.floor(vb.l / ps), p1 = Math.ceil(vb.r / ps);
  for (let k = p0; k <= p1; k++) {
    const x = k * ps;
    if (Math.abs(T.slopeAt(x)) > 1.5) continue;
    const y = T.heightAt(x);
    const c = gold ? (k % 2 ? '#fff6b0' : '#ffb300') : k % 2 ? '#ffffff' : '#ffd84a';
    ctx.strokeStyle = c; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x, y - 2); ctx.lineTo(x, y - 40); ctx.stroke();
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.arc(x, y - 44, 7, 0, TAU); ctx.fill();
  }
}

function drawPads(vb) {
  const T = world.terrain;
  for (const pd of world.pads) {
    if (pd.x2 < vb.l || pd.x1 > vb.r) continue;
    const col = pd.type === 'speed' ? '#2bf0ff' : pd.type === 'jump' ? '#ff2bd6' : '#b6ff2b';
    const a = pd.used ? 0.4 : 1;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let x = pd.x1; x <= pd.x2; x += STEP) { const y = T.heightAt(x) - 4; x === pd.x1 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = col; ctx.globalAlpha = a * 0.35; ctx.lineWidth = 40; ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = a; ctx.lineWidth = 14; ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
    // 화살표
    ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = 6;
    const shift = (time * (pd.type === 'speed' ? 260 : 120)) % 40;
    for (let x = pd.x1 + shift; x < pd.x2; x += 40) {
      const y = T.heightAt(x), ang = Math.atan(T.slopeAt(x));
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.beginPath();
      if (pd.type === 'speed') { ctx.moveTo(-8, -30); ctx.lineTo(6, -20); ctx.lineTo(-8, -10); }
      else if (pd.type === 'jump') { const b = (x - pd.x1 - shift) / 40 % 2 ? 0 : 6; ctx.moveTo(-10, -14 - b); ctx.lineTo(0, -28 - b); ctx.lineTo(10, -14 - b); }
      else { ctx.arc(0, -22 - Math.sin(time * 4 + x) * 6, 6, 0, TAU); }
      ctx.stroke();
      ctx.restore();
    }
    const cx = (pd.x1 + pd.x2) / 2, cy = T.heightAt(cx) - 70 + Math.sin(time * 6) * 6;
    ctx.font = `26px ${F_NUM}`; ctx.textAlign = 'center';
    ctx.lineWidth = 6; ctx.strokeStyle = '#1a0630';
    const label = pd.type === 'speed' ? 'BOOST' : pd.type === 'jump' ? 'JUMP' : 'LOW-G';
    ctx.strokeText(label, cx, cy); ctx.fillStyle = col; ctx.fillText(label, cx, cy);
    ctx.restore();
  }
}

// 하늘길: 반투명 네온 유리 발판 (앞으로 쭉 펼쳐지고, 지나간 뒤로는 부서진다)
function drawSkyway(vb) {
  const sk = world.sky;
  if (!sk) return;
  const grow = sk.x1 + (time - sk.born) * 14000; // 발동 직후 앞으로 쭉 펼쳐지는 연출
  const xa = Math.max(sk.x1, sk.crumble, vb.l - 50), xb = Math.min(sk.x2, grow, vb.r + 50);
  if (xb <= xa) return;
  const y = sk.y, th = 20;
  const a = sk.alpha * (1 - clamp(sk.fade / 2.5, 0, 1));
  ctx.save();
  ctx.globalAlpha = a;
  // 판 본체 (반투명)
  const gr = ctx.createLinearGradient(xa, 0, xb, 0);
  for (let k = 0; k <= 4; k++) {
    const x = lerp(xa, xb, k / 4);
    gr.addColorStop(k / 4, `hsla(${185 + Math.sin(x * 0.0018 + time * 2) * 30},100%,75%,0.22)`);
  }
  ctx.fillStyle = gr; ctx.fillRect(xa, y, xb - xa, th);
  // 아래로 비치는 빛
  const lg = ctx.createLinearGradient(0, y + th, 0, y + th + 160);
  lg.addColorStop(0, 'rgba(127,240,255,0.16)'); lg.addColorStop(1, 'rgba(127,240,255,0)');
  ctx.fillStyle = lg; ctx.fillRect(xa, y + th, xb - xa, 160);
  // 유리 격자 (월드 고정 → 속도감)
  ctx.strokeStyle = 'rgba(220,252,255,0.45)'; ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = Math.ceil(xa / 120) * 120; x < xb; x += 120) { ctx.moveTo(x, y + 2); ctx.lineTo(x - 14, y + th); }
  ctx.stroke();
  // 윗면 네온
  ctx.lineCap = 'round';
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(127,240,255,0.35)'; ctx.lineWidth = 34;
  ctx.beginPath(); ctx.moveTo(xa, y); ctx.lineTo(xb, y); ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = '#7ff0ff'; ctx.lineWidth = 8; ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = 'rgba(201,168,255,0.7)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(xa, y + th); ctx.lineTo(xb, y + th); ctx.stroke();
  // 끝 표시 (끊긴 지점)
  if (xb >= sk.x2 - 1 && sk.x2 < vb.r + 50) {
    const pulse = 0.6 + 0.4 * Math.sin(time * 12);
    ctx.fillStyle = `rgba(255,255,255,${pulse})`;
    ctx.fillRect(sk.x2 - 6, y - 4, 6, th + 8);
  }
  // 부스터 발판
  for (const pd of sk.pads) {
    if (pd.x2 < xa || pd.x1 > xb) continue;
    const x1 = Math.max(pd.x1, xa), x2 = Math.min(pd.x2, xb), pa = pd.used ? 0.4 : 1;
    ctx.globalAlpha = a * pa;
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = '#2bf0ff'; ctx.globalAlpha = a * pa * 0.35; ctx.lineWidth = 40;
    ctx.beginPath(); ctx.moveTo(x1, y - 4); ctx.lineTo(x2, y - 4); ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = a * pa; ctx.lineWidth = 14; ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = '#2bf0ff'; ctx.lineWidth = 6;
    const shift = (time * 260) % 40;
    ctx.beginPath();
    for (let x = x1 + shift; x < x2; x += 40) { ctx.moveTo(x - 8, y - 30); ctx.lineTo(x + 6, y - 20); ctx.lineTo(x - 8, y - 10); }
    ctx.stroke();
    if (!pd.used) {
      ctx.font = `26px ${F_NUM}`; ctx.textAlign = 'center';
      const cx = (pd.x1 + pd.x2) / 2, cy = y - 70 + Math.sin(time * 6) * 6;
      ctx.lineWidth = 6; ctx.strokeStyle = '#1a0630'; ctx.strokeText('BOOST', cx, cy);
      ctx.fillStyle = '#2bf0ff'; ctx.fillText('BOOST', cx, cy);
    }
  }
  ctx.restore();
}

function drawSigns(vb) {
  const T = world.terrain, every = 100 * PX_PER_M;
  const k0 = Math.max(1, Math.floor((vb.l - START_X) / every)), k1 = Math.ceil((vb.r - START_X) / every);
  ctx.font = `22px ${F_NUM}`; ctx.textAlign = 'center';
  for (let k = k0; k <= k1; k++) {
    const x = START_X + k * every, y = T.heightAt(x);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 130); ctx.stroke();
    ctx.fillStyle = '#ff4fa8';
    ctx.beginPath(); ctx.moveTo(x, y - 130); ctx.lineTo(x + 90, y - 112); ctx.lineTo(x, y - 94); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.lineWidth = 5; ctx.strokeStyle = '#1a0630';
    ctx.strokeText(`${k * 100}m`, x + 6, y - 146); ctx.fillText(`${k * 100}m`, x + 6, y - 146);
  }
}

// 이벤트 구간 입구 표지판
function drawEventSigns(vb) {
  const T = world.terrain;
  ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  for (const s of world.signs) {
    if (s.x < vb.l - 300 || s.x > vb.r + 300) continue;
    const y = T.heightAt(s.x), bob = Math.sin(time * 4 + s.x) * 4;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(s.x - 70, y); ctx.lineTo(s.x - 70, y - 150); ctx.moveTo(s.x + 70, y); ctx.lineTo(s.x + 70, y - 150); ctx.stroke();
    ctx.fillStyle = 'rgba(20,0,40,0.85)'; ctx.strokeStyle = s.col; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.roundRect(s.x - 130, y - 215 + bob, 260, 68, 14); ctx.fill(); ctx.stroke();
    ctx.font = `26px ${F_NUM}`;
    outlined(s.text, s.x, y - 170 + bob, s.col, 6);
  }
}
// 내 최고 거리 깃발 (고스트 목표)
function drawBestFlag(vb) {
  const bd = st.startBestDist;
  if (bd < 50) return;
  const x = START_X + bd * PX_PER_M;
  if (x < vb.l - 200 || x > vb.r + 200) return;
  const y = world.terrain.heightAt(x), wv = Math.sin(time * 6) * 8;
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 260); ctx.stroke();
  ctx.fillStyle = st.passedBest ? '#b6ff2b' : '#ffd84a';
  ctx.beginPath(); ctx.moveTo(x, y - 260); ctx.quadraticCurveTo(x + 70, y - 250 + wv, x + 140, y - 232); ctx.lineTo(x, y - 196); ctx.closePath(); ctx.fill();
  ctx.font = `24px ${F_NUM}`; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  outlined('★ BEST', x + 10, y - 282, '#ffd84a', 6);
  ctx.font = `18px ${F_NUM}`;
  outlined(`${fmtComma(bd)}m`, x + 10, y - 308, '#ffffff', 5);
}

function drawRings(vb) {
  for (const r of world.rings) {
    if (r.x < vb.l - 100 || r.x > vb.r + 100) continue;
    const k = r.taken ? r.t / 0.7 : 0;
    if (k >= 1) continue;
    const s = 1 + k * 1.5, a = 1 - k;
    ctx.save(); ctx.translate(r.x, r.y); ctx.scale(s, s);
    ctx.globalAlpha = a;
    const g = ctx.createLinearGradient(0, -r.h, 0, r.h);
    if (r.bullet) { g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#ffcf2b'); g.addColorStop(1, '#ffffff'); ctx.rotate(Math.sin(time * 3 + r.idx) * 0.08); }
    else { g.addColorStop(0, '#ffcf2b'); g.addColorStop(0.5, '#ff8a3d'); g.addColorStop(1, '#ffcf2b'); }
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = g; ctx.lineWidth = 26; ctx.globalAlpha = a * 0.3;
    ctx.beginPath(); ctx.ellipse(0, 0, 26, r.h, 0, 0, TAU); ctx.stroke();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = a;
    ctx.lineWidth = 10; ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke();
    if (r.bullet && !r.taken) {
      ctx.font = `30px ${F_NUM}`; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
      outlined(String(r.idx + 1), 0, -r.h - 18, '#ffcf2b', 6);
    }
    ctx.restore();
  }
}

function drawCoins(vb) {
  for (const c of world.coins) {
    if (c.x < vb.l - 40 || c.x > vb.r + 40 || c.y < vb.t - 40 || c.y > vb.b + 40) continue;
    if (c.taken) {
      const k = c.t / 0.35; if (k >= 1) continue;
      ctx.strokeStyle = c.big ? `rgba(43,240,255,${1 - k})` : `rgba(255,216,74,${1 - k})`;
      ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(c.x, c.y, 14 + k * 40, 0, TAU); ctx.stroke();
      continue;
    }
    const s = Math.max(0.15, Math.abs(Math.cos(time * 4 + c.ph)));
    const by = Math.sin(time * 3 + c.ph) * 4;
    ctx.save(); ctx.translate(c.x, c.y + by);
    if (c.ch) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255,120,200,${0.28 + 0.12 * Math.sin(time * 9 + c.ph)})`;
      ctx.beginPath(); ctx.arc(0, 0, 25, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    if (c.big) {
      ctx.rotate(time * 2);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(43,240,255,0.25)'; ctx.beginPath(); ctx.arc(0, 0, 36, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#2bf0ff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(18, 0); ctx.lineTo(0, 24); ctx.lineTo(-18, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#b98bff'; ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(18, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
    } else {
      ctx.scale(s, 1);
      ctx.fillStyle = '#b8860b'; ctx.beginPath(); ctx.arc(0, 2, 14, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff6b0'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffb300'; ctx.fillRect(-2, -6, 4, 12);
    }
    ctx.restore();
  }
}

function drawEnemies(vb) {
  const danger = !p.breaker && mode === 'play';
  for (const e of world.enemies) {
    if (e.x < vb.l - 80 || e.x > vb.r + 80) continue;
    if (!e.alive) {
      if (e.dead < 0.25) {
        ctx.fillStyle = `rgba(255,255,255,${1 - e.dead / 0.25})`;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.size * (1 + e.dead * 6), 0, TAU); ctx.fill();
      }
      continue;
    }
    const s = e.size;
    const near = e.x > p.x - 100 && e.x < p.x + 2000;
    ctx.save();
    let jx = 0;
    if (p.breaker && near && p.alive) jx = Math.sin(time * 60 + e.ph) * 2.5; // 겁먹고 덜덜
    ctx.translate(e.x + jx, e.y);
    if (e.bounty) {
      // 황금 현상금 표적: 금빛 후광
      ctx.globalCompositeOperation = 'lighter';
      const pr = s * 1.9 * (1 + 0.15 * Math.sin(time * 10 + e.ph));
      const g = ctx.createRadialGradient(0, 0, s * 0.3, 0, 0, pr);
      g.addColorStop(0, 'rgba(255,216,74,0.7)'); g.addColorStop(1, 'rgba(255,216,74,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, pr, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    } else if (danger && near) {
      ctx.globalCompositeOperation = 'lighter';
      const pr = s * 1.5 * (1 + 0.2 * Math.sin(time * 14));
      const g = ctx.createRadialGradient(0, 0, s * 0.3, 0, 0, pr);
      g.addColorStop(0, 'rgba(255,30,60,0.55)'); g.addColorStop(1, 'rgba(255,30,60,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, pr, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.rotate(e.rot);
    const g = ctx.createLinearGradient(0, -s * 0.6, 0, s * 0.45);
    if (e.bounty) { g.addColorStop(0, '#fff6b0'); g.addColorStop(0.5, '#ffd84a'); g.addColorStop(1, '#b8860b'); }
    else { g.addColorStop(0, '#ff6070'); g.addColorStop(1, '#a0001c'); }
    ctx.beginPath(); ctx.moveTo(0, -s * 0.62); ctx.lineTo(s * 0.56, s * 0.42); ctx.lineTo(-s * 0.56, s * 0.42); ctx.closePath();
    ctx.fillStyle = g; ctx.fill();
    ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = '#2a0008'; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,200,210,0.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-s * 0.08, -s * 0.42); ctx.lineTo(-s * 0.36, s * 0.22); ctx.stroke();
    // 화난 눈
    const lx = clamp((p.x - e.x) / 400, -1, 1) * s * 0.05, ly = clamp((p.y - e.y) / 400, -1, 1) * s * 0.05;
    for (const ex of [-0.17, 0.17]) {
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.ellipse(ex * s, s * 0.1, s * 0.11, s * 0.13, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1a0008';
      ctx.beginPath(); ctx.arc(ex * s + lx, s * 0.12 + ly, s * 0.06, 0, TAU); ctx.fill();
    }
    ctx.strokeStyle = '#1a0008'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-s * 0.3, -s * 0.06); ctx.lineTo(-s * 0.06, s * 0.02); ctx.moveTo(s * 0.3, -s * 0.06); ctx.lineTo(s * 0.06, s * 0.02); ctx.stroke();
    ctx.restore();
    if (e.bounty) {
      // 머리 위 현상금 표시 + 아래로 가리키는 화살표
      const by = e.y - s * 1.15 + Math.sin(time * 8 + e.ph) * 8;
      ctx.font = `${34}px ${F_NUM}`; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
      outlined('$', e.x, by, '#ffd84a', 7);
      ctx.fillStyle = '#ffd84a'; ctx.strokeStyle = '#1a0630'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(e.x - 12, by + 10); ctx.lineTo(e.x + 12, by + 10); ctx.lineTo(e.x, by + 24); ctx.closePath(); ctx.stroke(); ctx.fill();
    } else if (danger && near) {
      const by = e.y - s * 1.1 + Math.sin(time * 10) * 6;
      ctx.font = `${36}px ${F_NUM}`; ctx.textAlign = 'center';
      ctx.lineWidth = 7; ctx.strokeStyle = '#1a0008'; ctx.strokeText('!', e.x, by);
      ctx.fillStyle = Math.sin(time * 20) > 0 ? '#ffde2b' : '#ff2b55'; ctx.fillText('!', e.x, by);
    }
  }
}

// 공 속도 → 0~1 연출 강도 (코어·오라·트레일 공용)
const coreSpk = sp => clamp((sp - 300) / 3200, 0, 1);
function drawTrail(sp) {
  const n = trail.length / 2;
  if (n < 2) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  const a = clamp((sp - 200) / 1400, 0.15, 1) * (st.feverT > 0 ? 1.3 : 1);
  const fl = flameStyle(mods.orbs);
  const spk = coreSpk(sp);
  if (fl) drawFlameTrail(n, fl);
  else for (let i = 1; i < n; i++) {
    const k = i / n;
    ctx.strokeStyle = `hsla(${(p.hue + 360 + k * 30) % 360},100%,65%,${Math.min(1, k * (0.5 + 0.4 * spk) * a)})`;
    ctx.lineWidth = R * (1.8 + 1.4 * spk) * k;
    ctx.beginPath(); ctx.moveTo(trail[(i - 1) * 2], trail[(i - 1) * 2 + 1]); ctx.lineTo(trail[i * 2], trail[i * 2 + 1]); ctx.stroke();
    // 고속: 트레일 가운데 하얗게 달아오른 심지
    if (spk > 0.3) {
      ctx.strokeStyle = `rgba(255,255,255,${k * 0.8 * (spk - 0.3) / 0.7})`;
      ctx.lineWidth = R * 0.6 * k * spk;
      ctx.stroke();
    }
  }
  // 잔상 (색수차)
  if (sp > breakSpeed() * 0.9 || boostVis > 0.2) {
    const cols = ['rgba(43,240,255,0.22)', 'rgba(255,43,214,0.2)', 'rgba(255,207,43,0.16)'];
    [5, 10, 16].forEach((j, idx) => {
      if (j >= n) return;
      const i = n - 1 - j;
      ctx.fillStyle = cols[idx];
      ctx.beginPath(); ctx.arc(trail[i * 2], trail[i * 2 + 1], R * 0.95, 0, TAU); ctx.fill();
    });
  }
  ctx.restore();
}

function drawFlameTrail(n, fl) {
  ctx.save();
  ctx.globalCompositeOperation = fl.add ? 'lighter' : 'source-over';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // 바깥 불꽃 → 중간 → 심지 순서로 겹쳐 그림. 끝으로 갈수록 가늘어지고 일렁인다
  const layers = [[2, 1.0, 0.45], [1, 0.62, 0.6], [0, 0.3, 0.85]];
  for (const [ci, wMul, aMul] of layers) {
    ctx.strokeStyle = fl.cols[ci];
    for (let i = 1; i < n; i++) {
      const k = i / n;
      const flick = 0.8 + 0.35 * Math.sin(time * 34 + i * 1.7 + ci) * Math.sin(time * 21 + i * 0.6);
      ctx.globalAlpha = Math.min(1, k * k * aMul * fl.power * (fl.add ? 1 : 1.1));
      ctx.lineWidth = R * 2.1 * fl.scale * wMul * k * flick;
      const x0 = trail[(i - 1) * 2], y0 = trail[(i - 1) * 2 + 1], x1 = trail[i * 2], y1 = trail[i * 2 + 1];
      const wob = (1 - k) * R * 0.5 * fl.scale * Math.sin(time * 25 + i);
      ctx.beginPath(); ctx.moveTo(x0, y0 - wob); ctx.lineTo(x1, y1 - wob * 0.6); ctx.stroke();
    }
  }
  // 검은 불꽃은 보랏빛 테두리 광을 덧입혀 배경에서 드러나게
  if (!fl.add) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = '#7a1ac0';
    for (let i = 1; i < n; i += 2) {
      const k = i / n;
      ctx.globalAlpha = k * 0.18;
      ctx.lineWidth = R * 2.6 * fl.scale * k;
      ctx.beginPath(); ctx.moveTo(trail[(i - 1) * 2], trail[(i - 1) * 2 + 1]); ctx.lineTo(trail[i * 2], trail[i * 2 + 1]); ctx.stroke();
    }
  }
  ctx.restore();
}

function drawWind(sp) {
  const a = clamp((sp - 600) / 1500, 0, 1);
  if (a <= 0.01) return;
  const ang = Math.atan2(p.vy, p.vx);
  ctx.save();
  ctx.translate(p.x, p.y); ctx.rotate(ang);
  const S = R * 1.15;
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.setLineDash([24, 30]);
  ctx.lineDashOffset = -((time * sp * 0.4) % 54);
  STREAMS.forEach((pts, i) => {
    ctx.strokeStyle = GOLD() ? `rgba(255,225,130,${a * (0.62 - i * 0.09)})` : `rgba(220,245,255,${a * (0.62 - i * 0.09)})`;
    ctx.lineWidth = 2.8 - i * 0.35;
    for (const sg of [1, -1]) {
      ctx.beginPath();
      for (let k = 0; k < pts.length; k += 2) {
        const x = pts[k] * S, y = pts[k + 1] * S * sg;
        k === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  });
  ctx.setLineDash([]);
  // 충격파 (bow shock)
  const b = clamp((sp - breakSpeed() * 1.15) / 1400, 0, 1) + boostVis * 0.6;
  if (b > 0.02) {
    for (let k = 0; k < 3; k++) {
      ctx.strokeStyle = `rgba(190,240,255,${Math.min(1, b) * (0.75 - k * 0.2)})`;
      ctx.lineWidth = 6 - k * 1.5;
      ctx.beginPath();
      const fx = R * (1.28 + k * 0.32 + Math.random() * 0.05), cv = R * (2.3 + k * 0.9);
      for (let y = -2.6 * R; y <= 2.6 * R; y += 4) { const x = fx - y * y / cv; y === -2.6 * R ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
      ctx.stroke();
    }
    const g = ctx.createRadialGradient(R * 0.9, 0, 0, R * 0.9, 0, R * 1.5);
    g.addColorStop(0, `rgba(255,255,255,${0.35 * Math.min(1, b)})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(R * 0.9, 0, R * 1.5, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

// 착지 타이밍 원이 떠 있는 중인가 (이때는 구체 오라를 줄여 원이 묻히지 않게)
const cueVisible = () => mode === 'play' && pred && p.airHeld && p.holding && p.airTime >= 0.12;
function drawCue() {
  if (!cueVisible()) return;
  const t = pred.t;
  const col = t <= PERFECT_WIN ? '#3dff7a' : t <= GREAT_WIN ? '#ffe14a' : 'rgba(255,255,255,0.85)';
  ctx.save();
  // 착지 지점
  const gy = world.terrain.heightAt(pred.x);
  ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.lineCap = 'round';
  const m = 18 + Math.sin(time * 18) * 4;
  ctx.beginPath(); ctx.moveTo(pred.x - m, gy - m); ctx.lineTo(pred.x + m, gy + m); ctx.moveTo(pred.x + m, gy - m); ctx.lineTo(pred.x - m, gy + m); ctx.stroke();
  // 타이밍 링: 줄어들다가 공에 닿는 순간 = 떼기!
  ctx.setLineDash([10, 10]); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath(); ctx.arc(p.x, p.y, R * 1.35, 0, TAU); ctx.stroke();
  ctx.setLineDash([]);
  const lw = t <= PERFECT_WIN ? 9 : 5;
  ctx.beginPath(); ctx.arc(p.x, p.y, R * 1.35 + Math.min(t, 1.4) * 170, 0, TAU);
  ctx.lineWidth = lw + 5; ctx.strokeStyle = 'rgba(20,0,40,0.75)'; ctx.stroke(); // 진한 외곽선: 밝은 배경·오라 위에서도 또렷하게
  ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.stroke();
  // 큰 점프: 계속 누르고 있으면 전복한다는 경고
  if (p.airTime + t >= BIG_AIR && t > PERFECT_WIN && Math.sin(time * 20) > 0) {
    ctx.font = `26px ${F_NUM}`; ctx.textAlign = 'center';
    ctx.lineWidth = 7; ctx.strokeStyle = '#300';
    ctx.strokeText('⚠ BIG AIR', pred.x, gy - 46); ctx.fillStyle = '#ff3b5c'; ctx.fillText('⚠ BIG AIR', pred.x, gy - 46);
  }
  if (t <= PERFECT_WIN) {
    ctx.font = `40px ${F_NUM}`; ctx.textAlign = 'center';
    ctx.lineWidth = 8; ctx.strokeStyle = '#06260f';
    ctx.strokeText('NOW!', p.x, p.y - R * 2.8); ctx.fillStyle = '#3dff7a'; ctx.fillText('NOW!', p.x, p.y - R * 2.8);
  }
  ctx.restore();
}

// 부활 무적 표시 (끝나갈수록 깜빡임)
function drawShield() {
  const active = p.shieldT > 0;
  if (active && p.shieldT < 0.8 && Math.sin(time * 30) < 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = active ? 'rgba(127,240,255,0.85)' : 'rgba(127,240,255,0.45)';
  ctx.lineWidth = active ? 7 : 3;
  ctx.beginPath(); ctx.arc(p.x, p.y, R + 14 + Math.sin(time * 8) * 3, 0, TAU); ctx.stroke();
  ctx.restore();
}

function drawBall(sp) {
  const T = world.terrain, n = jelly.n;
  const pts = new Array(n * 2);
  for (let i = 0; i < n; i++) {
    const rr = R * (1 + (jelly.r[i] - 1) * 0.5); // 말랑함은 절반만: 매끈한 구체로 보이게
    const x = p.x + jelly.cs[i] * rr;
    let y = p.y + jelly.sn[i] * rr;
    if (p.grounded) { const gh = T.heightAt(x) - 1; if (y > gh) y = gh; }
    pts[i * 2] = x; pts[i * 2 + 1] = y;
  }
  const path = new Path2D();
  const mx = (pts[(n - 1) * 2] + pts[0]) / 2, my = (pts[(n - 1) * 2 + 1] + pts[1]) / 2;
  path.moveTo(mx, my);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    path.quadraticCurveTo(pts[i * 2], pts[i * 2 + 1], (pts[i * 2] + pts[j * 2]) / 2, (pts[i * 2 + 1] + pts[j * 2 + 1]) / 2);
  }
  const fever = st.feverT > 0;
  // 몸통 색은 항상 꾸미기에서 고른 구체 색. BREAK/FEVER/GOLD 상태는 오라·테두리 색으로만 알린다
  const turn = (a, b, k) => a + ((((b - a) % 360) + 540) % 360 - 180) * k;
  p.hue = turn(p.hue, lookHue('ball'), 0.15);
  const hue = (p.hue + 360) % 360;
  const stateHue = GOLD() ? 46 : fever ? 45 + Math.sin(time * 6) * 15 : p.breaker ? 22 : null;
  if (p.auraHue == null) p.auraHue = hue;
  p.auraHue = turn(p.auraHue, stateHue == null ? hue : stateHue, 0.15);
  const auraHue = (p.auraHue + 360) % 360;

  const cue = cueVisible();
  const spk = coreSpk(sp), sp2 = spk * spk, auraK = cue ? 0.5 : 1;
  const pulse = Math.sin(time * (5 + sp2 * 30));

  ctx.save();
  // 오라 (상태 색): 빠를수록 크고 진하게, 거칠게 맥동
  ctx.globalCompositeOperation = 'lighter';
  const ar = R * (2.1 + spk * 1.8 * auraK + boostVis * 0.8 + (p.breaker ? 0.4 : 0)) * (1 + pulse * 0.08 * spk * auraK);
  const ag = ctx.createRadialGradient(p.x, p.y, R * 0.6, p.x, p.y, ar);
  ag.addColorStop(0, `hsla(${auraHue},100%,60%,${((p.breaker ? 0.55 : 0.3) + 0.35 * sp2) * auraK})`); ag.addColorStop(1, `hsla(${auraHue},100%,60%,0)`);
  ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(p.x, p.y, ar, 0, TAU); ctx.fill();
  // 속도 파동: 공에서 퍼져 나가는 링. 빠를수록 자주, 크게, 진하게
  if (spk > 0.2 && !cue) { // 타이밍 원과 헷갈리지 않게, 원이 떠 있을 땐 끈다
    ctx.lineWidth = 3;
    for (let j = 0; j < 3; j++) {
      const ph = (time * (0.8 + spk * 2.5) + j / 3) % 1;
      ctx.strokeStyle = `hsla(${auraHue},100%,78%,${(1 - ph) * 0.7 * spk})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, R * (1.15 + ph * (1 + spk * 2)), 0, TAU); ctx.stroke();
    }
  }
  // 상태 테두리: BREAK/FEVER/GOLD 중엔 공 바깥에 상태 색 링이 맥동한다
  if (stateHue != null) {
    ctx.strokeStyle = `hsla(${auraHue},100%,62%,${0.75 + 0.25 * Math.sin(time * 14)})`;
    ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(p.x, p.y, R * 1.32, 0, TAU); ctx.stroke();
  }
  // 색수차 (부스트)
  if (boostVis > 0.15) {
    const o = 7 * boostVis;
    ctx.save(); ctx.translate(-o, 0); ctx.fillStyle = 'rgba(43,240,255,0.5)'; ctx.fill(path); ctx.restore();
    ctx.save(); ctx.translate(o, 0); ctx.fillStyle = 'rgba(255,43,214,0.5)'; ctx.fill(path); ctx.restore();
  }
  ctx.globalCompositeOperation = 'source-over';

  // 에너지 코어 (다른 오브젝트처럼 납작한 색면 + 굵은 외곽선). 속도가 오를수록 핵이 커지고 거칠게 맥동하며 가시가 뻗는다
  // 몸통: 어두운 바탕 + 왼쪽 위로 밝은 면 (셀 셰이딩)
  ctx.fillStyle = `hsl(${hue},85%,34%)`; ctx.fill(path);
  ctx.save();
  ctx.clip(path);
  ctx.fillStyle = `hsl(${hue},95%,58%)`;
  ctx.beginPath(); ctx.arc(p.x - R * 0.12, p.y - R * 0.12, R * 0.92, 0, TAU); ctx.fill();
  // 링: 동전처럼 뒤집히며 도는 굵은 흰 띠. 빠를수록 빨리 돈다
  const ringPh = p.rot * 0.8 + time * (1 + sp2 * 22);
  ctx.strokeStyle = `hsl(${hue},100%,88%)`; ctx.lineWidth = R * 0.13;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, R * 0.78, R * 0.78 * Math.max(0.08, Math.abs(Math.cos(ringPh))), p.rot * 0.25 + 0.5, 0, TAU); ctx.stroke();
  const core = R * (0.26 + 0.26 * spk + (0.03 + 0.12 * sp2) * pulse + boostVis * 0.12);
  // 핵: 색 원판 → 흰 원판
  ctx.fillStyle = `hsl(${hue},100%,${78 + 12 * spk}%)`;
  ctx.beginPath(); ctx.arc(p.x, p.y, core, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(p.x, p.y, core * (0.55 + 0.25 * spk), 0, TAU); ctx.fill();
  ctx.restore();

  // 하이라이트 + 굵은 외곽선
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath(); ctx.ellipse(p.x - R * 0.42, p.y - R * 0.5, R * 0.2, R * 0.11, -0.6, 0, TAU); ctx.fill();
  ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = `hsl(${hue},80%,18%)`; ctx.stroke(path);
  // 폭주 스택 구슬 (스택 수만큼 공 주위를 돈다)
  if (mods.orbs > 0) {
    const n = Math.min(mods.orbs, 12), orR = R * (1.55 + odPunch * 0.6);
    const fl = flameStyle(mods.orbs);
    for (let i = 0; i < n; i++) {
      const a = time * (3 + n * 0.3) + i * TAU / n;
      const ox = p.x + Math.cos(a) * orR, oy = p.y + Math.sin(a) * orR * 0.8;
      if (fl.add) {
        ctx.globalCompositeOperation = 'lighter';
        const og = ctx.createRadialGradient(ox, oy, 0, ox, oy, 11);
        og.addColorStop(0, '#ffffff'); og.addColorStop(0.35, fl.cols[1]); og.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = og; ctx.beginPath(); ctx.arc(ox, oy, 11, 0, TAU); ctx.fill();
      } else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#000'; ctx.strokeStyle = '#9a3ae0'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(ox, oy, 7, 0, TAU); ctx.fill(); ctx.stroke();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
}

function drawParticles() {
  ctx.save();
  for (const q of parts) {
    if (q.type !== 'shard' && q.type !== 'goo' && q.type !== 'bflame') continue;
    const k = q.life / q.max;
    ctx.globalAlpha = Math.min(1, k * 1.5);
    ctx.fillStyle = q.col;
    if (q.type === 'bflame') {
      ctx.globalAlpha = k * 0.85;
      ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (0.4 + (1 - k) * 0.9), 0, TAU); ctx.fill();
    } else if (q.type === 'shard') {
      ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot);
      ctx.beginPath(); ctx.moveTo(0, -q.size); ctx.lineTo(q.size * 0.8, q.size * 0.6); ctx.lineTo(-q.size * 0.8, q.size * 0.6); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else { ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (0.5 + 0.5 * k), 0, TAU); ctx.fill(); }
  }
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (const q of parts) {
    const k = q.life / q.max;
    if (q.type === 'spark') {
      ctx.globalAlpha = k; ctx.strokeStyle = q.col; ctx.lineWidth = q.size * (0.4 + k);
      ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.vx * 0.035, q.y - q.vy * 0.035); ctx.stroke();
    } else if (q.type === 'dot') {
      ctx.globalAlpha = k; ctx.fillStyle = q.col;
      ctx.beginPath(); ctx.arc(q.x, q.y, q.size * k, 0, TAU); ctx.fill();
    } else if (q.type === 'flame') {
      ctx.globalAlpha = k * 0.8; ctx.fillStyle = q.col;
      ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (0.4 + (1 - k) * 0.9), 0, TAU); ctx.fill();
    } else if (q.type === 'star') {
      ctx.globalAlpha = k; ctx.fillStyle = q.col;
      ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot);
      const s = q.size * (0.5 + k);
      ctx.beginPath();
      for (let i = 0; i < 8; i++) { const r = i % 2 ? s * 0.35 : s; const a = i * Math.PI / 4; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      ctx.closePath(); ctx.fill(); ctx.restore();
    }
  }
  ctx.restore();
}

function drawWaves() {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const w of waves) {
    const k = w.life / w.max;
    ctx.globalAlpha = k; ctx.strokeStyle = w.col; ctx.lineWidth = w.w * k + 1;
    ctx.beginPath(); ctx.arc(w.x, w.y, w.r, 0, TAU); ctx.stroke();
  }
  ctx.restore();
}

function drawSpeedLines(sp) {
  const s = clamp((sp - 700) / 2200, 0, 1) + boostVis * 0.5 + (st.feverT > 0 ? 0.2 : 0);
  if (s <= 0.02) return;
  const D = Math.hypot(W, H) / 2;
  ctx.save();
  ctx.translate(W / 2, H / 2); ctx.rotate(lineAng);
  ctx.globalCompositeOperation = 'lighter';
  for (const l of LINES) {
    if (Math.abs(l.y) < 0.2) continue;
    const a = Math.min(0.75, s * (0.25 + Math.abs(l.y) * 0.6));
    ctx.fillStyle = GOLD() ? `rgba(255,214,90,${a * 0.9})` : `rgba(255,255,255,${a * 0.85})`;
    const len = l.len * D * (0.6 + s * 1.4);
    ctx.fillRect(l.x * D, l.y * D, len, l.w);
  }
  ctx.restore();
}

function drawFocusLines() {
  const s = Math.max(boostVis * 0.9, perfectFlash, st.feverT > 0 ? 0.35 : 0);
  if (s <= 0.03) return;
  const cx = W / 2, cy = H / 2, D = Math.hypot(W, H) / 2;
  ctx.save();
  ctx.fillStyle = `rgba(255,255,255,${0.5 * Math.min(1, s)})`;
  ctx.beginPath();
  for (let i = 0; i < 46; i++) {
    const a = Math.random() * TAU, w = rand(0.004, 0.014), r0 = D * rand(0.5, 0.78);
    ctx.moveTo(cx + Math.cos(a - w) * D * 1.1, cy + Math.sin(a - w) * D * 1.1);
    ctx.lineTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a + w) * D * 1.1, cy + Math.sin(a + w) * D * 1.1);
  }
  ctx.fill();
  ctx.restore();
}

function drawOverlays(sp) {
  const v = clamp((sp - 800) / 2600, 0, 1);
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * (0.45 - v * 0.15), W / 2, H / 2, Math.hypot(W, H) * 0.6);
  let edge = `rgba(70,20,110,${0.12 + v * 0.28})`; // 파스텔 배경이라 가장자리는 옅은 보라로만
  if (st.danger && mode === 'play') edge = `rgba(255,20,50,${0.35 + 0.25 * Math.sin(time * 12)})`;
  else if (GOLD()) edge = 'rgba(255,180,20,0.45)';
  else if (p.lowGravT > 0) edge = 'rgba(120,255,60,0.35)';
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, edge);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (st.feverT > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = 16;
    ctx.strokeStyle = `rgba(255,190,60,${0.3 + 0.15 * Math.sin(time * 8)})`;
    ctx.strokeRect(0, 0, W, H);
    ctx.restore();
  }
  if (flashA > 0) { ctx.globalAlpha = flashA; ctx.fillStyle = flashCol; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
}

function outlined(text, x, y, fill, lw, stroke = '#1a0630') {
  ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.strokeText(text, x, y);
  ctx.fillStyle = fill; ctx.fillText(text, x, y);
}

function drawHUD(sp, rdt) {
  // VOID 근접 비네트 (왼쪽이 더 진함)
  if (st.voidDanger > 0 && mode === 'play') {
    const k = st.voidDanger * (0.75 + Math.sin(time * 10) * 0.25);
    const vg = ctx.createLinearGradient(0, 0, W * 0.45, 0);
    vg.addColorStop(0, `rgba(120,0,90,${(0.7 * k).toFixed(3)})`); vg.addColorStop(1, 'rgba(120,0,90,0)');
    ctx.fillStyle = vg; fillScreen();
    const rg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    rg.addColorStop(0, 'rgba(255,0,60,0)'); rg.addColorStop(1, `rgba(255,0,60,${(0.45 * k).toFixed(3)})`);
    ctx.fillStyle = rg; fillScreen();
    // 화면 왼쪽 가장자리에서 VOID가 먹어 들어오는 띠 (카메라 밖이어도 보이게)
    const bw = 14 + st.voidDanger * W * 0.16;
    ctx.save();
    ctx.beginPath(); ctx.moveTo(0, 0);
    for (let y = 0; y <= H + 24; y += 24) {
      const j = Math.sin(y * 0.05 + time * 9) * 10 + (hash(Math.floor(y / 24) + Math.floor(time * 20)) - 0.5) * 12;
      ctx.lineTo(bw + j, y);
    }
    ctx.lineTo(0, H); ctx.closePath();
    const bg2 = ctx.createLinearGradient(0, 0, bw + 20, 0);
    bg2.addColorStop(0, '#05000c'); bg2.addColorStop(0.75, '#2a0650'); bg2.addColorStop(1, '#8a1fd0');
    ctx.fillStyle = bg2; ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(255,43,214,${0.5 + Math.sin(time * 14) * 0.3})`; ctx.lineWidth = 4; ctx.stroke();
    ctx.restore();
    if (st.voidDanger > 0.25 && Math.sin(time * 12) > -0.2) {
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = `${clamp(W * 0.03, 18, 30)}px ${F_NUM}`;
      outlined('◀ VOID', bw + 18, H * 0.5, '#ff2bd6', 6);
    }
  }
  st.disp += (st.score - st.disp) * Math.min(1, rdt * 9);
  if (st.score - st.disp < 2) st.disp = st.score;
  const fs = hudFs();
  const narrow = W < 640;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';

  // 점수
  const sz = fs * (1 + scorePunch * 0.5);
  ctx.font = `${sz}px ${F_NUM}`;
  const txt = fmtComma(st.disp);
  const gw = Math.max(200, ctx.measureText(txt).width);
  const gr = ctx.createLinearGradient(W / 2 - gw / 2, 0, W / 2 + gw / 2, 0);
  gr.addColorStop(0, '#ffe36a'); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(1, '#ffe36a');
  const sy = 14 + fs;
  outlined(txt, W / 2, sy, gr, sz * 0.2);
  let y = sy;
  if (st.disp >= 1e6) {
    y += fs * 0.6;
    ctx.font = `${fs * 0.42}px ${F_NUM}`;
    outlined(fmtShort(st.disp), W / 2, y, '#ffd84a', 6);
  }
  // 배율
  y += fs * 0.75;
  const ms = fs * 0.62 * (1 + multPunch * 0.5);
  ctx.font = `${ms}px ${F_NUM}`;
  outlined('x' + (st.mult < 100 ? st.mult.toFixed(1) : fmtComma(st.mult)), W / 2, y, `hsl(${310 + Math.sin(time * 8) * 20},100%,68%)`, ms * 0.22);
  // 피버 / 스트릭
  y += 16;
  if (st.feverT > 0) {
    const bw = Math.min(320, W * 0.55), bx = W / 2 - bw / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(bx - 3, y - 3, bw + 6, 18);
    const fg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    fg.addColorStop(0, '#ff8a3d'); fg.addColorStop(1, '#ffe36a');
    ctx.fillStyle = fg; ctx.fillRect(bx, y, bw * clamp(st.feverT / st.feverMax, 0, 1), 12);
    ctx.font = `${15}px ${F_NUM}`; outlined('FEVER x2', W / 2, y + 34, '#fff', 4);
  } else if (st.streak > 0) {
    ctx.font = `${16}px ${F_NUM}`;
    outlined(`PERFECT ${'★'.repeat(st.streak)}${'☆'.repeat(Math.max(0, 3 - st.streak))}`, W / 2, y + 14, '#ffe14a', 4);
  }

  // 코인 & 거리
  ctx.textAlign = 'left';
  const cy0 = hudCoinPos().y;
  drawCoinIcon(28, cy0, 13 * (1 + coinPunch * 0.35));
  ctx.font = `${22 * (1 + coinPunch * 0.25)}px ${F_NUM}`; ctx.textBaseline = 'middle';
  outlined(fmtComma(st.coins), 48, cy0 + 1, coinPunch > 0.3 ? '#ffffff' : '#ffd84a', 5);
  ctx.font = `15px ${F_NUM}`;
  outlined(`${fmtComma(st.dist)} m`, 16, cy0 + 30, '#ffffff', 4);
  // 바이옴 이름 + 획득한 퍼크
  ctx.font = `12px ${F_NUM}`;
  outlined(BIOMES[st.biome].name, 16, cy0 + 50, BIOMES[st.biome].col, 4);
  // VOID 거리 (가까울수록 빨갛게 깜빡)
  if (st.playT >= VOID_GRACE) {
    const vm = Math.max(0, (p.x - R - st.voidX) / PX_PER_M);
    const hot = st.voidDanger > 0 && Math.sin(time * 16) > 0;
    ctx.font = `13px ${F_NUM}`;
    outlined(`VOID ${Math.round(vm)}m`, 16, cy0 + 104, hot ? '#ff3b5c' : '#c9a8ff', 4);
  } else {
    ctx.font = `13px ${F_NUM}`;
    outlined(`VOID IN ${Math.ceil(VOID_GRACE - st.playT)}`, 16, cy0 + 104, '#c9a8ff', 4);
  }
  let px = 16;
  ctx.font = `20px sans-serif`;
  for (const [id, cnt] of Object.entries(mods.perks)) {
    const pk = PERKS.find(q => q.id === id);
    if (!pk) continue;
    // 룰렛에서 날아오는 중인 퍼크는 도착할 때까지 이전 개수로 표시
    const n = roulette && roulette.final.id === id ? cnt - 1 : cnt;
    if (n > 0) {
      const pp = perkPunch.id === id ? perkPunch.t : 0;
      ctx.save(); ctx.translate(px + 11, cy0 + 76); ctx.scale(1 + pp * 0.7, 1 + pp * 0.7);
      ctx.fillText(pk.icon, -11, 0);
      ctx.restore();
      if (n > 1) { ctx.font = `12px ${F_NUM}`; outlined('' + n, px + 22, cy0 + 84, '#fff', 3); ctx.font = `20px sans-serif`; }
    }
    px += cnt > 1 ? 40 : 30;
  }
  ctx.textAlign = 'right';
  ctx.font = `13px ${F_NUM}`;
  outlined(`BEST ${fmtShort(Math.max(Save.data.best, st.score))}`, W - 16, 78, '#cbbcff', 4);
  if (p.lowGravT > 0) { ctx.font = `16px ${F_NUM}`; outlined(`LOW-G ${p.lowGravT.toFixed(1)}s`, W - 16, 104, '#b6ff2b', 4); }
  ctx.textBaseline = 'alphabetic';

  // 공중 점수
  if (mode === 'play' && !p.grounded && p.airTime > MIN_AIR) {
    const s = worldToScreen(p.x, p.y);
    ctx.textAlign = 'center';
    ctx.font = `${18 + Math.min(14, p.airTime * 6)}px ${F_NUM}`;
    const ay = clamp(s.y - 90 * effZoom() - 30, 150, H - 40);
    outlined(`AIR ${p.airTime.toFixed(1)}s`, clamp(s.x, 100, W - 100), ay, '#ffffff', 5);
    ctx.font = `16px ${F_NUM}`;
    outlined('+' + fmtShort(st.airPts), clamp(s.x, 100, W - 100), ay + 22, '#ffd84a', 4);
  }

  // 속도 위험 경고
  if (st.danger && mode === 'play' && Math.sin(time * 14) > -0.3) {
    ctx.textAlign = 'center';
    const ws = `⚠ TOO SLOW! ${limitKm()}+ km/h TO SMASH`;
    fitFont(clamp(W * 0.04, 20, 36), ws, W * 0.9);
    outlined(ws, W / 2, H * 0.8, '#ff3b5c', 7);
  }

  drawGauge(sp);
  ctx.restore();
  drawChallengeHUD();
  drawRoulette(rdt);
}

function drawGauge(sp) {
  const r = clamp(Math.min(W, H) * 0.1, 52, 84);
  const cx = 18 + r, cy = H - 22 - r * 0.6;
  const kmh = sp * KMH, MAXK = 500;
  const a0 = Math.PI * 0.8, a1 = Math.PI * 2.2, fr = clamp(kmh / MAXK, 0, 1);
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(cx, cy, r, a0, a1); ctx.lineWidth = r * 0.22; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r, a0, a0 + (a1 - a0) * fr);
  ctx.strokeStyle = p.breaker ? `hsl(${(time * 500) % 360},100%,60%)` : `hsl(${200 - fr * 200},100%,60%)`;
  ctx.lineWidth = r * 0.16; ctx.stroke();
  const ta = a0 + (a1 - a0) * clamp(limitKm() / MAXK, 0, 1);
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(ta) * r * 0.74, cy + Math.sin(ta) * r * 0.74);
  ctx.lineTo(cx + Math.cos(ta) * r * 1.26, cy + Math.sin(ta) * r * 1.26);
  ctx.strokeStyle = '#ff2b55'; ctx.lineWidth = 5; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = `${r * 0.5}px ${F_NUM}`;
  outlined(String(Math.round(kmh)), cx, cy + r * 0.14, '#ffffff', 6);
  ctx.font = `${r * 0.18}px ${F_NUM}`;
  outlined('km/h', cx, cy + r * 0.42, '#cbbcff', 4);
  ctx.font = `${r * 0.22}px ${F_NUM}`;
  if (p.breaker) outlined('BREAK MODE', cx + 10, cy - r - 16, `hsl(${(time * 500) % 360},100%,62%)`, 5);
  else outlined(`LIMIT ${limitKm()}`, cx + 10, cy - r - 16, '#ff4060', 5);
  // 스킬 상태 배지 (성장형 스킬 스택 등)
  const badge = skill && skill.def.badge ? skill.def.badge(skill.stats) : null;
  if (badge) {
    ctx.textAlign = 'right';
    ctx.font = `${18 * (1 + odPunch * 0.4)}px ${F_NUM}`;
    const bh = skill.def.badgeHue != null ? skill.def.badgeHue : 350;
    outlined(badge, W - 18, H - 132, `hsl(${bh + Math.sin(time * 10) * 10},100%,${62 + odPunch * 20}%)`, 5);
    if (mods.limitKm) { ctx.font = `13px ${F_NUM}`; outlined(`LIMIT +${mods.limitKm} km/h`, W - 18, H - 154 - odPunch * 4, '#ffb3c0', 4); }
  }
  if (cheatNoCd) { ctx.textAlign = 'right'; ctx.font = `13px ${F_NUM}`; outlined('CHEAT · NO COOLDOWN', W - 18, H - 112, '#b6ff2b', 4); }
}

function drawPops() {
  ctx.save();
  ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  for (const q of pops) {
    const t = 1 - q.life / q.max;
    const sc = t < 0.12 ? 0.5 + (t / 0.12) * 0.7 : 1.2 - Math.min(0.2, (t - 0.12) * 1.2);
    ctx.globalAlpha = Math.min(1, q.life / 0.3) * (fxZone.a < 0.9 ? 0.45 : 1);
    const fam = /[가-힣]/.test(q.text) ? F_KR : F_NUM;
    const px = fitFont(q.size * sc, q.text, W * 0.9, fam);
    const hw = ctx.measureText(q.text).width / 2 + 8;
    outlined(q.text, clamp(q.x, hw, Math.max(hw, W - hw)), q.y, q.col, px * 0.2);
  }
  ctx.restore();
}

function drawBanners() {
  if (bigFxActive()) return; // 챌린지·이벤트 연출이 띠를 쓰는 중
  const b = banners[0];
  if (!b) return;
  const z = zone();
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const base = Math.min(clamp(W * 0.085, 40, 100), z.h * 0.42);
  const t = 1 - b.life / b.max;
  const sc = t < 0.12 ? Math.min(1.4, 0.3 + (t / 0.12) * 1.1) : 1.4 - Math.min(0.4, (t - 0.12) * 3);
  const fs = fitFont(base, b.text, W * 0.9) ;
  const y = z.cy - (b.sub ? fs * 0.22 : 0);
  ctx.globalAlpha = Math.min(1, b.life / 0.35);
  ctx.save();
  ctx.translate(W / 2, y);
  ctx.rotate(Math.sin(time * 18) * 0.03 - 0.06);
  ctx.scale(sc, sc);
  ctx.font = `${fs}px ${F_NUM}`;
  let fill = b.col;
  if (!fill) {
    const w = ctx.measureText(b.text).width;
    fill = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
    fill.addColorStop(0, '#ffe36a'); fill.addColorStop(0.5, '#ffffff'); fill.addColorStop(1, '#ffb02b');
  }
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowOffsetY = 6;
  outlined(b.text, 0, 0, fill, fs * 0.16);
  ctx.shadowColor = 'transparent';
  ctx.restore();
  if (b.sub) {
    const ss = fitFont(base * 0.3, b.sub, W * 0.9);
    outlined(b.sub, W / 2, y + fs * 0.5 + ss * 0.3, '#ffffff', Math.max(3, ss * 0.2));
  }
  ctx.restore();
}

// =====================================================================
//  연출 띠(zone): 큰 문구·도장·카드는 공과 착지 예상 지점에서 먼 쪽(화면 위/아래) 띠에만 띄운다
//  좌표는 전체 화면 기준. zone() 은 호출한 곳(safe 안/밖)에 맞춰 바꿔 준다
// =====================================================================
const fxZone = { side: 'top', y: -1, a: 1 };
function zoneGeom(side) {
  const aw = FW - SAFE.l - SAFE.r, ah = FH - SAFE.t - SAFE.b;
  const lb = FH * 0.075 * lbK;
  const zh = clamp(ah * 0.24, 90, 220);
  const fs = clamp(Math.min(aw * 0.05, ah * 0.075), 22, 58);
  const hudEnd = SAFE.t + 14 + fs * 2.35 + 40;               // 점수·배율 줄 아래
  // 좁은(세로) 화면은 왼쪽 HUD 칼럼(코인·거리·VOID)이 점수 아래로 내려오므로 그 아래부터
  const colEnd = aw < 640 ? SAFE.t + 14 + fs * 3.6 + 40 + 112 : 0;
  const t0 = Math.max(SAFE.t + lb + 6, Math.min(hudEnd, SAFE.t + ah * 0.2), Math.min(colEnd, SAFE.t + ah * 0.32));
  // 좁은 화면은 아래쪽에 속도계·스킬 버튼이 가운데까지 차지하므로 그 위에서 끝낸다
  const b1 = FH - SAFE.b - Math.max(lb + 14, aw < 640 ? 150 : 0);
  return side === 'top' ? { y0: t0, y1: t0 + zh, h: zh } : { y0: b1 - zh, y1: b1, h: zh };
}
// 공·착지 지점과 띠 사이 여유(px). 음수면 겹침
function zoneClear(side, ys, pad) {
  const z = zoneGeom(side);
  let m = 1e9;
  for (const y of ys) m = Math.min(m, y < z.y0 ? z.y0 - y : y > z.y1 ? y - z.y1 : -Math.min(y - z.y0, z.y1 - y));
  return m - pad;
}
function updateFxZone(rdt) {
  if (!p || !cam) return;
  const ys = [worldToScreen(p.x, p.y).y];
  if (pred) ys.push(worldToScreen(pred.x, pred.y).y);
  const pad = 70 + R * effZoom();
  const other = fxZone.side === 'top' ? 'bottom' : 'top';
  // 착지 지점이 더 중요: 공 자체는 조금 덜 엄격하게
  const score = side => Math.min(zoneClear(side, ys.slice(0, 1), pad) + 40, ys.length > 1 ? zoneClear(side, ys.slice(1), pad) : 1e9);
  const cur = score(fxZone.side), oth = score(other);
  if (cur < 0 && oth > cur + 30) fxZone.side = other;
  else if (fxZone.side === 'bottom' && oth >= 0 && cur < 40) fxZone.side = 'top'; // 위쪽이 비면 위로 (기본 자리)
  const z = zoneGeom(fxZone.side), ty = (z.y0 + z.y1) / 2;
  fxZone.y = fxZone.y < 0 ? ty : fxZone.y + (ty - fxZone.y) * Math.min(1, rdt * 9);
  // 그래도 공이 띠 안에 들어오면(양쪽 다 막힘) 띠 전체를 흐리게
  const half = z.h / 2 + 45, inside = ys.some(y => Math.abs(y - fxZone.y) < half);
  const ta = inside ? 0.28 : 1;
  fxZone.a += (ta - fxZone.a) * Math.min(1, rdt * (ta < fxZone.a ? 35 : 6)); // 흐려질 땐 즉시, 돌아올 땐 천천히
}
// 연출 띠 내용을 alpha 로 한꺼번에 흐리게 그린다 (불투명할 때는 바로 그림)
let fxCanvas = null, fxCtx = null;
function fxLayer(alpha, fn) {
  if (alpha >= 0.98) { fn(); return; }
  if (!fxCanvas) { fxCanvas = document.createElement('canvas'); fxCtx = fxCanvas.getContext('2d'); }
  if (fxCanvas.width !== canvas.width || fxCanvas.height !== canvas.height) { fxCanvas.width = canvas.width; fxCanvas.height = canvas.height; }
  const main = ctx;
  fxCtx.setTransform(1, 0, 0, 1, 0, 0);
  fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
  fxCtx.setTransform(main.getTransform());
  ctx = fxCtx;
  try { fn(); } finally { ctx = main; }
  main.save();
  main.setTransform(1, 0, 0, 1, 0, 0);
  main.globalAlpha = alpha;
  main.drawImage(fxCanvas, 0, 0);
  main.restore();
}
function zone() {
  const z = zoneGeom(fxZone.side), o = safeOn ? SAFE.t : 0;
  return { cy: (fxZone.y < 0 ? (z.y0 + z.y1) / 2 : fxZone.y) - o, h: z.h, side: fxZone.side };
}
// 공이 이 사각형(화면 좌표) 근처에 있으면 흐리게 (패널·룰렛이 공을 가리지 않게)
function ballNear(x, y, w, h, pad = 40) {
  if (!p || !p.alive) return false;
  const s = worldToScreen(p.x, p.y);
  return s.x > x - pad && s.x < x + w + pad && s.y > y - pad && s.y < y + h + pad;
}
// 띠를 차지하는 큰 연출이 있는지 (있으면 일반 배너는 숨긴다)
function bigFxActive() {
  return !!warnFx || !!cine || (st && st.ch && st.ch.phase === 'intro') || chFx.some(f => f.t < f.dur - 0.35);
}

// =====================================================================
//  챌린지 · 이벤트 연출 (화면 좌표)
// =====================================================================
function updateChFx(rdt) {
  const c = st.ch;
  if (c && c.phase === 'intro') {
    const t0 = c.t; c.t += rdt;
    if (t0 < 0.3 && c.t >= 0.3) { shake += 14; Sfx.land(0.35); } // 도장 쾅
    if (c.t >= CH_INTRO) { c.phase = 'active'; chPanelPunch = 1; Sfx.ui(); }
  }
  for (let i = chFx.length - 1; i >= 0; i--) {
    const f = chFx[i];
    const t0 = f.t; f.t += rdt;
    if (f.type === 'clear') f.lines.forEach((_, j) => { const at = 0.5 + j * 0.15; if (t0 < at && f.t >= at) Sfx.chReward(j); });
    if (f.t >= f.dur) chFx.splice(i, 1);
  }
  if (warnFx) { warnFx.t += rdt; if (warnFx.t >= warnFx.dur) warnFx = null; }
  if (cine) { cine.t += rdt; if (cine.t >= cine.dur) cine = null; }
  chPanelPunch = Math.max(0, chPanelPunch - rdt * 4);
  const lbT = (st.ev && st.ev.state === 'active') || (c && c.phase === 'intro') ? 1 : 0;
  lbK += (lbT - lbK) * Math.min(1, rdt * 6);
}
function chPanelRect() {
  const w = clamp(W * 0.27, 200, 310), h = H < 500 ? 70 : 86;
  const hp = hudCoinPos();
  return { x: 14, y: hp.y + (H < 500 ? 120 : 136), w, h };
}
// 사선 경고 테이프 (x, y 중심, 폭 w, 높이 h)
function hazardTape(x, y, w, h, col, speed = 120) {
  if (h < 1 || w < 1) return; // 높이 0이면 줄무늬 간격도 0 → 무한 루프
  ctx.save();
  ctx.beginPath(); ctx.rect(x - w / 2, y - h / 2, w, h); ctx.clip();
  ctx.fillStyle = '#12001f'; ctx.fillRect(x - w / 2, y - h / 2, w, h);
  ctx.fillStyle = col;
  const step = h * 2, off = (time * speed) % step;
  ctx.beginPath();
  for (let sx = x - w / 2 - step * 2 + off; sx < x + w / 2 + step; sx += step) {
    ctx.moveTo(sx, y + h / 2); ctx.lineTo(sx + h, y - h / 2); ctx.lineTo(sx + h * 2, y - h / 2); ctx.lineTo(sx + h, y + h / 2);
  }
  ctx.fill();
  ctx.restore();
}
function sunRays(cx, cy, r, n, col, alpha, spin) {
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(time * spin);
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(0, 0, r * 0.05, 0, 0, r);
  g.addColorStop(0, col); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.globalAlpha = alpha;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU, w = Math.PI / n * 0.55;
    ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a - w) * r, Math.sin(a - w) * r); ctx.lineTo(Math.cos(a + w) * r, Math.sin(a + w) * r);
  }
  ctx.fill();
  ctx.restore();
}

// 전체 화면 오버레이: BULLET TIME 색감 + 레터박스 (safe 밖에서 그림)
function drawEventOverlay() {
  if (mode !== 'play' && mode !== 'dead') return;
  const bk = clamp((1 - bulletK) / (1 - BULLET_SCALE), 0, 1);
  if (bk > 0.01) {
    ctx.save();
    ctx.fillStyle = `rgba(20,40,110,${(0.22 * bk).toFixed(3)})`; ctx.fillRect(0, 0, W, H);
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(5,0,20,${(0.5 * bk).toFixed(3)})`);
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
  if (lbK > 0.01) {
    const bh = H * 0.075 * lbK;
    const col = st.ev ? EVENTS[st.ev.type].col : st.ch ? st.ch.def.col : '#ffffff';
    ctx.fillStyle = '#05000c';
    ctx.fillRect(0, 0, W, bh); ctx.fillRect(0, H - bh, W, bh);
    ctx.fillStyle = col; ctx.globalAlpha = lbK * 0.8;
    ctx.fillRect(0, bh - 3, W, 3); ctx.fillRect(0, H - bh, W, 3);
    ctx.globalAlpha = 1;
  }
}

// 이벤트 HUD: BULLET TIME 문구·링 칸, DIVE 속도계, TITAN 체력바 (safe 안, 연출 띠 사용)
function drawEventHUD() {
  if (mode !== 'play') return;
  const ev = st.ev, z = zone();
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const bk = clamp((1 - bulletK) / (1 - BULLET_SCALE), 0, 1);
  if (bk > 0.01) {
    ctx.globalAlpha = bk;
    const fs = fitFont(Math.min(clamp(W * 0.05, 26, 56), z.h * 0.3), 'BULLET TIME', W * 0.8);
    outlined('BULLET TIME', W / 2, z.cy - fs * 0.45, '#ffcf2b', fs * 0.2);
    if (ev && ev.type === 'bullet' && ev.rings) {
      const r = fs * 0.32, gap = r * 2.6, x0 = W / 2 - (ev.rings - 1) * gap / 2, ry = z.cy + fs * 0.55;
      for (let i = 0; i < ev.rings; i++) {
        ctx.beginPath(); ctx.ellipse(x0 + i * gap, ry, r * 0.6, r, 0, 0, TAU);
        ctx.lineWidth = 5; ctx.strokeStyle = '#1a0630'; ctx.stroke();
        ctx.lineWidth = 3; ctx.strokeStyle = i < ev.got ? '#ffcf2b' : 'rgba(255,255,255,0.6)'; ctx.stroke();
        if (i < ev.got) { ctx.fillStyle = 'rgba(255,207,43,0.6)'; ctx.fill(); }
      }
    }
    ctx.globalAlpha = 1;
  }
  // DIVE: 큰 속도계
  if (ev && ev.type === 'dive' && !ev.gated && !cine && p.x > ev.glue0 - 400) {
    const kmh = Math.round(speed() * KMH);
    const fs = Math.min(clamp(W * 0.075, 40, 96), z.h * 0.55);
    const pulse = 1 + Math.sin(time * 18) * 0.03;
    ctx.save();
    ctx.translate(W / 2, z.cy - fs * 0.15); ctx.scale(pulse, pulse);
    ctx.font = `${fs}px ${F_NUM}`;
    outlined(String(kmh), 0, 0, `hsl(${190 - clamp(kmh / 600, 0, 1) * 190},100%,65%)`, fs * 0.18);
    const sub = `km/h · GATE ${Math.max(0, Math.round((ev.gate - p.x) / PX_PER_M))}m ▼`;
    fitFont(fs * 0.26, sub, W * 0.9);
    outlined(sub, 0, fs * 0.62, '#ffffff', 5);
    ctx.restore();
  }
  // TITAN: 체력 바 + 화면 밖 화살표
  const b = st.boss;
  if (b && ev && ev.type === 'titan' && !b.dead) {
    const bw = Math.min(520, W * 0.5), bx = W / 2 - bw / 2, by = H - FH * 0.075 * lbK - 30;
    ctx.textBaseline = 'alphabetic';
    fitFont(16, '☠ TITAN · ESCAPING', bw);
    outlined(b.escape ? '☠ TITAN · ESCAPING' : '☠ TITAN', W / 2, by - 8, '#ff3b5c', 5);
    const seg = bw / b.maxHp;
    for (let i = 0; i < b.maxHp; i++) {
      const sx = bx + i * seg + 3, alive = i < b.hp;
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(sx - 2, by - 2, seg - 2, 18);
      ctx.fillStyle = alive ? (b.flash > 0 && i === b.hp - 1 ? '#ffffff' : '#ff3b5c') : 'rgba(255,255,255,0.12)';
      ctx.fillRect(sx, by, seg - 6, 14);
    }
    const sp = worldToScreen(b.x, b.y);
    if (sp.x > W + 20) {
      const ay = clamp(sp.y, H * 0.2, H * 0.8), ax = W - 26 + Math.sin(time * 12) * 5;
      ctx.fillStyle = '#ff3b5c'; ctx.strokeStyle = '#1a0630'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(ax + 16, ay); ctx.lineTo(ax - 10, ay - 18); ctx.lineTo(ax - 10, ay + 18); ctx.closePath(); ctx.stroke(); ctx.fill();
      ctx.textAlign = 'right'; ctx.font = `14px ${F_NUM}`;
      outlined(`TITAN ${Math.round((b.x - p.x) / PX_PER_M)}m`, ax - 18, ay + 5, '#ffffff', 4);
    }
  }
  ctx.restore();
}

// 왼쪽 챌린지 패널 + 화면 맨 위 타이머 바 + 마지막 3초 카운트다운
function drawChallengeHUD() {
  const c = st.ch;
  if (!c || c.phase !== 'active' || mode !== 'play') return;
  const def = c.def, k = clamp(c.left / c.dur, 0, 1), hurry = c.left < 3;
  ctx.save();
  ctx.lineJoin = 'round';
  // 맨 위 타이머 바 (레터박스 아래, 노치 쪽까지 꽉 차게)
  const ty = Math.max(0, FH * 0.075 * lbK - (safeOn ? SAFE.t : 0));
  const x0 = safeOn ? -SAFE.l : 0;
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x0, ty, FW, 9);
  ctx.fillStyle = hurry ? (Math.sin(time * 24) > 0 ? '#ff3b5c' : '#ffffff') : def.col;
  ctx.fillRect(x0, ty, FW * k, 9);
  // 마지막 3초: 화면 가장자리 붉은 맥동 + 연출 띠에 큰 숫자
  if (hurry && c.left > 0) {
    const fr = c.left - Math.floor(c.left);
    const rg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.38, W / 2, H / 2, Math.max(W, H) * 0.7);
    rg.addColorStop(0, 'rgba(255,0,60,0)'); rg.addColorStop(1, `rgba(255,0,60,${(0.12 + fr * 0.25).toFixed(3)})`);
    ctx.fillStyle = rg; fillScreen();
    if (!bigFxActive() && !banners.length) {
      const z = zone();
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.translate(W / 2, z.cy); ctx.scale(0.8 + fr * 0.4, 0.8 + fr * 0.4);
      ctx.globalAlpha = 0.25 + fr * 0.35;
      ctx.font = `${Math.round(z.h * 0.8)}px ${F_NUM}`;
      outlined(String(Math.ceil(c.left)), 0, 0, '#ff3b5c', z.h * 0.05, '#ffffff');
      ctx.restore();
    }
  }
  // 패널 (공이 가까이 오면 흐려진다)
  const r = chPanelRect(), w = r.w, h = r.h, pp = chPanelPunch;
  const dim = ballNear(r.x, r.y - 12, w, h + 12) ? 0.3 : 1;
  c.dim = c.dim == null ? dim : c.dim + (dim - c.dim) * 0.25;
  ctx.globalAlpha = c.dim;
  const ox = hurry ? Math.sin(time * 61) * 3 : 0, oy = hurry ? Math.cos(time * 53) * 2 : 0;
  ctx.translate(r.x + w / 2 + ox, r.y + h / 2 + oy);
  ctx.scale(1 + pp * 0.1, 1 + pp * 0.1);
  ctx.rotate(Math.sin(pp * 14) * 0.04 * pp);
  const bc = hurry && Math.sin(time * 20) > 0 ? '#ff3b5c' : def.col;
  ctx.shadowColor = bc; ctx.shadowBlur = 18 + 10 * Math.sin(time * 8) + pp * 30;
  const bg = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  bg.addColorStop(0, 'rgba(60,10,100,0.94)'); bg.addColorStop(1, 'rgba(12,0,30,0.94)');
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 14); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = bc; ctx.lineWidth = 4; ctx.stroke();
  ctx.save();
  ctx.clip();
  const shx = ((time * 0.9) % 1.8 - 0.4) * w * 1.3 - w / 2;
  const hl = ctx.createLinearGradient(shx - 40, 0, shx + 40, 0);
  hl.addColorStop(0, 'rgba(255,255,255,0)'); hl.addColorStop(0.5, 'rgba(255,255,255,0.16)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hl; ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.restore();
  // 탭
  const tab = st.chStreak > 0 ? `CHALLENGE · x${st.chStreak + 1}` : 'CHALLENGE';
  ctx.fillStyle = bc;
  ctx.beginPath(); ctx.roundRect(-w / 2 + 12, -h / 2 - 11, 112, 20, 6); ctx.fill();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  fitFont(11, tab, 104); ctx.fillStyle = '#12001f';
  ctx.fillText(tab, -w / 2 + 68, -h / 2 - 1);
  const ih = h < 80 ? 26 : 34;
  ctx.font = `${ih}px sans-serif`;
  ctx.fillText(def.icon, -w / 2 + 28, -2 + Math.sin(time * 6) * 2);
  // 제목 / 목표 / 남은 시간
  const tx = -w / 2 + 52, tw = w - 52 - 12;
  ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
  const tsz = hurry ? 24 : 19;
  ctx.font = `${tsz}px ${F_NUM}`;
  const tTxt = c.left.toFixed(1);
  const timeW = ctx.measureText(tTxt).width + 8;
  outlined(tTxt, w / 2 - 12, -h / 2 + 30, hurry ? '#ff3b5c' : '#ffffff', 5);
  ctx.textAlign = 'left';
  fitFont(15, def.title, tw - timeW); outlined(def.title, tx, -h / 2 + 27, def.col, 4);
  const goalTxt = def.text(c.goal);
  fitFont(11, goalTxt, tw); outlined(goalTxt, tx, -h / 2 + 45, '#ffffff', 3);
  // 진행 바 + 숫자
  const bx = tx, bw = tw, by = h / 2 - 22, pk = c.prog / c.goal;
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.beginPath(); ctx.roundRect(bx, by, bw, 11, 6); ctx.fill();
  if (pk > 0) {
    const pg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    pg.addColorStop(0, def.col); pg.addColorStop(1, '#ffffff');
    ctx.fillStyle = pg; ctx.beginPath(); ctx.roundRect(bx, by, Math.max(11, bw * pk), 11, 6); ctx.fill();
  }
  ctx.font = `12px ${F_NUM}`; ctx.textAlign = 'right';
  outlined(`${chFmt(def, c.prog)} / ${chFmt(def, c.goal)}`, w / 2 - 12, by - 4, '#ffffff', 4);
  ctx.restore();
}

// 등장 연출: 연출 띠에서 사선 띠가 펼쳐짐 → CHALLENGE 도장 → 목표 → 패널로 날아감
// (화면 전체를 어둡게 하지 않는다 → 공과 착지 지점이 계속 보인다)
function drawChIntro() {
  const c = st.ch;
  if (!c || c.phase !== 'intro' || mode !== 'play') return;
  const t = c.t, def = c.def, z = zone();
  const flyK = smooth(clamp((t - (CH_INTRO - CH_FLY)) / CH_FLY, 0, 1));
  ctx.save();
  const pr = chPanelRect();
  const cx = lerp(W / 2, pr.x + pr.w / 2, flyK), cy = lerp(z.cy, pr.y + pr.h / 2, flyK);
  ctx.translate(cx, cy); ctx.scale(lerp(1, 0.25, flyK), lerp(1, 0.25, flyK));
  ctx.globalAlpha = 1 - flyK * 0.6;
  const fs = Math.min(clamp(W * 0.085, 34, 104), z.h / 2.7), bh = fs * 2.7;
  ctx.save();
  ctx.rotate(-0.05);
  const open = smooth(clamp(t / 0.2, 0, 1)), bw = (W + 200) * open;
  const bg = ctx.createLinearGradient(0, -bh / 2, 0, bh / 2);
  bg.addColorStop(0, 'rgba(40,0,70,0.9)'); bg.addColorStop(0.5, 'rgba(90,10,120,0.9)'); bg.addColorStop(1, 'rgba(40,0,70,0.9)');
  ctx.fillStyle = bg; ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
  hazardTape(0, -bh / 2, bw, Math.max(8, fs * 0.16), def.col, 260);
  hazardTape(0, bh / 2, bw, Math.max(8, fs * 0.16), def.col, -260);
  ctx.beginPath(); ctx.rect(-bw / 2, -bh / 2, bw, bh); ctx.clip();
  sunRays(0, -fs * 0.35, fs * 3.2, 14, def.col, 0.4 * open, 1.4);
  ctx.restore();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const sk = clamp((t - 0.1) / 0.2, 0, 1);
  if (sk > 0) {
    ctx.save();
    const sc = lerp(2.2, 1, sk);
    ctx.translate(0, -fs * 0.42); ctx.rotate(-0.05 + (1 - sk) * 0.25); ctx.scale(sc, sc);
    ctx.globalAlpha *= sk;
    const ss = fitFont(fs, 'CHALLENGE!', W * 0.88);
    const tw = ctx.measureText('CHALLENGE!').width;
    const g = ctx.createLinearGradient(-tw / 2, 0, tw / 2, 0);
    g.addColorStop(0, '#ffe36a'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(1, def.col);
    ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowOffsetY = 6;
    outlined('CHALLENGE!', 0, 0, g, ss * 0.17);
    ctx.restore();
  }
  const ok = clamp((t - 0.4) / 0.25, 0, 1);
  if (ok > 0) {
    const slide = (1 - easeOutBack(ok)) * W * 0.4;
    ctx.globalAlpha *= ok;
    const t1 = `${def.icon} ${def.title}`, t2 = `${def.text(c.goal)}  ·  ${c.dur}s`;
    const s1 = fitFont(fs * 0.46, t1, W * 0.9);
    outlined(t1, slide, fs * 0.42, def.col, Math.max(4, s1 * 0.16));
    fitFont(fs * 0.3, t2, W * 0.9);
    outlined(t2, -slide * 0.6, fs * 0.86, '#ffffff', 5);
  }
  ctx.restore();
}

// CLEAR / FAILED 도장 (연출 띠 안)
function drawChFx() {
  if (mode !== 'play' && mode !== 'dead') return;
  const z = zone();
  for (const f of chFx) {
    const t = f.t, out = clamp((f.dur - t) / 0.45, 0, 1);
    const fs = Math.min(clamp(W * 0.11, 44, 130), z.h / 2.1);
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    if (f.type === 'clear') {
      const cy = z.cy;
      ctx.globalAlpha = out;
      // 광선은 띠 안에만
      ctx.save();
      const bandH = z.h * 1.15;
      const fade = ctx.createLinearGradient(0, cy - bandH / 2, 0, cy + bandH / 2);
      ctx.beginPath(); ctx.rect(-SAFE.l, cy - bandH / 2, FW, bandH); ctx.clip();
      sunRays(W / 2, cy, W * 0.7, 18, '#ffe36a', 0.4 * out, 0.9);
      sunRays(W / 2, cy, W * 0.45, 9, f.col, 0.28 * out, -1.5);
      ctx.restore();
      // 제목 줄
      const head = f.streak > 1 ? `${f.icon} ${f.title} · 🔥 STREAK x${f.streak}` : `${f.icon} ${f.title}`;
      const hs = fitFont(fs * 0.26, head, W * 0.9);
      outlined(head, W / 2, cy - fs * 0.82, f.streak > 1 ? '#ff9a3d' : f.col, Math.max(4, hs * 0.2));
      // 도장
      const sk = clamp(t / 0.22, 0, 1);
      ctx.save();
      ctx.translate(W / 2, cy - fs * 0.12);
      const sc = sk < 1 ? lerp(2.2, 1, easeOutBack(sk)) : 1 + Math.sin(t * 9) * 0.03;
      ctx.rotate(-0.06 + Math.sin(t * 5) * 0.02); ctx.scale(sc, sc);
      const ss = fitFont(fs, 'CLEAR!!', W * 0.8);
      const tw = ctx.measureText('CLEAR!!').width;
      const g = ctx.createLinearGradient(-tw / 2, -ss / 2, tw / 2, ss / 2);
      g.addColorStop(0, '#fff6b0'); g.addColorStop(0.35, '#ffd84a'); g.addColorStop(0.6, '#ffffff'); g.addColorStop(1, '#ff9a2b');
      ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowOffsetY = 8;
      outlined('CLEAR!!', 0, 0, g, ss * 0.16);
      ctx.restore();
      // 보상 2줄 (차례로 미끄러져 들어옴)
      const rows = [f.lines.slice(0, 2).join('  ·  '), f.lines.slice(2).join('  ·  ')];
      rows.forEach((ln, j) => {
        const u = clamp((t - 0.5 - j * 0.3) / 0.22, 0, 1);
        if (u <= 0 || !ln) return;
        const x = W / 2 + (1 - easeOutBack(u)) * W * 0.5;
        const rs = fitFont(fs * 0.24, ln, W * 0.92);
        outlined(ln, x, cy + fs * 0.55 + j * fs * 0.32, j ? '#ffffff' : '#ffe36a', Math.max(4, rs * 0.22));
      });
    } else if (f.type === 'fail') {
      const dir = z.side === 'top' ? -1 : 1; // 공에서 먼 쪽으로 빠진다
      const cy = z.cy + dir * (1 - out) * 50;
      ctx.globalAlpha = out;
      const sk = clamp(t / 0.16, 0, 1);
      ctx.translate(W / 2 + (t < 0.4 ? Math.sin(t * 90) * 8 * (0.4 - t) : 0), cy - fs * 0.1);
      ctx.rotate(0.08 + (1 - out) * 0.2);
      ctx.scale(lerp(1.8, 1, sk), lerp(1.8, 1, sk));
      const ss = fitFont(fs * 0.8, 'FAILED', W * 0.7);
      outlined('FAILED', 0, 0, '#bdb4d6', ss * 0.16, '#12001f');
      ctx.strokeStyle = '#12001f'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-ss * 1.1, -ss * 0.4); ctx.lineTo(-ss * 0.4, -ss * 0.1); ctx.lineTo(-ss * 0.55, ss * 0.08); ctx.lineTo(ss * 0.25, ss * 0.25);
      ctx.moveTo(ss * 0.4, -ss * 0.45); ctx.lineTo(ss * 0.6, -ss * 0.1); ctx.lineTo(ss * 1.1, 0); ctx.stroke();
      const sub = `${f.icon} ${f.title} · ${f.txt}`;
      fitFont(fs * 0.22, sub, W * 0.85);
      outlined(sub, 0, ss * 0.75, '#ffffff', 5);
    }
    ctx.restore();
  }
}

// 이벤트 접근 경고 (연출 띠의 WARNING 테이프)
function drawWarn() {
  const f = warnFx;
  if (!f || mode !== 'play') return;
  const z = zone();
  const t = f.t, open = smooth(clamp(t / 0.15, 0, 1)) * smooth(clamp((f.dur - t) / 0.25, 0, 1));
  const fs = Math.min(clamp(W * 0.06, 28, 66), z.h / 2.3), cy = z.cy, bh = fs * 2.1 * open;
  ctx.save();
  const pulse = 0.5 + 0.5 * Math.sin(t * 14);
  const rg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.4, W / 2, H / 2, Math.max(W, H) * 0.75);
  rg.addColorStop(0, 'rgba(255,0,40,0)'); rg.addColorStop(1, `rgba(255,0,40,${(0.25 * pulse * open).toFixed(3)})`);
  ctx.fillStyle = rg; fillScreen();
  ctx.fillStyle = 'rgba(10,0,20,0.72)'; ctx.fillRect(-SAFE.l, cy - bh / 2, FW, bh);
  hazardTape(W / 2, cy - bh / 2, FW, 12 * open, '#ff3b5c', 220);
  hazardTape(W / 2, cy + bh / 2, FW, 12 * open, '#ff3b5c', -220);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.globalAlpha = open;
  if (Math.sin(t * 22) > -0.4) {
    const ws = fitFont(fs, '⚠ WARNING ⚠', W * 0.9);
    outlined('⚠ WARNING ⚠', W / 2, cy - fs * 0.22, '#ff3b5c', ws * 0.16, '#ffffff');
  }
  fitFont(fs * 0.34, f.def.warn, W * 0.9);
  outlined(f.def.warn, W / 2, cy + fs * 0.55, '#ffffff', 5);
  ctx.restore();
}

// 이벤트 진입 타이틀 카드 (연출 띠. 왼쪽에서 들어와 오른쪽으로 빠짐)
function drawCine() {
  const f = cine;
  if (!f || mode !== 'play') return;
  const z = zone();
  const t = f.t, inK = clamp(t / 0.22, 0, 1), outK = clamp((t - (f.dur - 0.3)) / 0.3, 0, 1);
  let fs = Math.min(clamp(W * 0.075, 34, 96), z.h / 1.9);
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  fs = fitFont(fs, f.def.title, W * 0.78);
  const x = W / 2 + (1 - easeOutBack(inK)) * -W + smooth(outK) * W * 1.2 + (t - 0.22) * 20;
  ctx.translate(x, z.cy); ctx.rotate(-0.05);
  ctx.globalAlpha = 1 - outK * 0.5;
  const bw = W + fs * 2, bh = fs * 1.75, sk = fs * 0.5;
  ctx.fillStyle = f.def.col;
  ctx.beginPath(); ctx.moveTo(-bw / 2 + sk, -bh / 2); ctx.lineTo(bw / 2 + sk, -bh / 2); ctx.lineTo(bw / 2 - sk, bh / 2); ctx.lineTo(-bw / 2 - sk, bh / 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(10,0,25,0.85)';
  const i = Math.max(5, fs * 0.1);
  ctx.beginPath(); ctx.moveTo(-bw / 2 + sk + i, -bh / 2 + i); ctx.lineTo(bw / 2 + sk - i, -bh / 2 + i); ctx.lineTo(bw / 2 - sk - i, bh / 2 - i); ctx.lineTo(-bw / 2 - sk + i, bh / 2 - i); ctx.closePath(); ctx.fill();
  ctx.font = `${fs}px ${F_NUM}`;
  const tw = ctx.measureText(f.def.title).width;
  const g = ctx.createLinearGradient(-tw / 2, 0, tw / 2, 0);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, f.def.col); g.addColorStop(1, '#ffffff');
  outlined(f.def.title, 0, -fs * 0.16, g, fs * 0.14);
  fitFont(fs * 0.24, f.def.sub, W * 0.85);
  outlined(f.def.sub, 0, fs * 0.5, '#ffffff', 5);
  ctx.restore();
}

function drawConfetti() {
  if (!confetti.length) return;
  ctx.save();
  for (const q of confetti) {
    ctx.globalAlpha = clamp(q.life / 0.5, 0, 1);
    ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot); ctx.scale(1, Math.cos(q.rot * 1.7));
    ctx.fillStyle = q.col; ctx.fillRect(-q.w / 2, -q.h / 2, q.w, q.h);
    ctx.restore();
  }
  ctx.restore();
}

// ---- 월드 좌표 ----
// VOID DANCER: VOID 옆 EDGE 구간 표시
function drawEdgeZone(vb) {
  const c = st.ch;
  if (!c || c.def.id !== 'edge' || mode !== 'play' || st.playT < VOID_GRACE) return;
  const x0 = st.voidX, x1 = st.voidX + VOID_WARN * (1 - CH_EDGE) + R;
  if (x1 < vb.l) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, 'rgba(255,43,214,0.05)'); g.addColorStop(1, `rgba(255,43,214,${0.22 + 0.1 * Math.sin(time * 8)})`);
  ctx.fillStyle = g; ctx.fillRect(x0, vb.t, x1 - x0, vb.b - vb.t);
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = '#ff2bd6'; ctx.lineWidth = 6; ctx.setLineDash([30, 20]); ctx.lineDashOffset = -time * 120;
  ctx.beginPath(); ctx.moveTo(x1, vb.t); ctx.lineTo(x1, vb.b); ctx.stroke();
  ctx.setLineDash([]);
  ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  ctx.font = `30px ${F_NUM}`;
  const inside = st.voidDanger > CH_EDGE;
  outlined(inside ? 'EDGE ✓' : '◀ EDGE ZONE', x1 - 120, p.y - 220, inside ? '#b6ff2b' : '#ff2bd6', 7);
  ctx.restore();
}

function drawTitan(vb) {
  const b = st.boss;
  if (!b || b.dead || mode === 'demo') return;
  if (b.x < vb.l - 300 || b.x > vb.r + 300) return;
  const s = b.size, gy = world.terrain.heightAt(b.x), hop = gy - s * 0.5 - b.y;
  ctx.save();
  // 그림자
  ctx.fillStyle = `rgba(20,0,40,${0.3 - hop / 1000})`;
  ctx.beginPath(); ctx.ellipse(b.x, gy - 4, s * 0.6 * (1 - hop / 400), 16, 0, 0, TAU); ctx.fill();
  ctx.translate(b.x + (b.flash > 0 ? Math.sin(time * 90) * 8 * b.flash : 0), b.y);
  const sq = hop < 20 ? 1 - (20 - hop) / 120 : 1 + Math.min(0.08, hop / 1500);
  ctx.scale(1 / sq, sq);
  // 오라
  ctx.globalCompositeOperation = 'lighter';
  const ar = s * (1.05 + 0.08 * Math.sin(time * 10));
  const ag = ctx.createRadialGradient(0, 0, s * 0.2, 0, 0, ar);
  ag.addColorStop(0, 'rgba(255,30,60,0.5)'); ag.addColorStop(1, 'rgba(255,30,60,0)');
  ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(0, 0, ar, 0, TAU); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  const body = () => { ctx.beginPath(); ctx.moveTo(0, -s * 0.6); ctx.lineTo(s * 0.58, s * 0.45); ctx.lineTo(-s * 0.58, s * 0.45); ctx.closePath(); };
  // 뿔
  ctx.fillStyle = '#2a0008'; ctx.strokeStyle = '#12001f'; ctx.lineWidth = 6;
  for (const sx of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(sx * s * 0.2, -s * 0.28); ctx.lineTo(sx * s * 0.62, -s * 0.72); ctx.lineTo(sx * s * 0.34, -s * 0.12); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  const g = ctx.createLinearGradient(0, -s * 0.6, 0, s * 0.45);
  g.addColorStop(0, '#ff5a6e'); g.addColorStop(0.6, '#b0001e'); g.addColorStop(1, '#4a0010');
  body(); ctx.fillStyle = g; ctx.fill();
  ctx.lineJoin = 'round'; ctx.lineWidth = 8; ctx.strokeStyle = '#1a0008'; ctx.stroke();
  // 왕관
  ctx.fillStyle = '#ffd84a'; ctx.strokeStyle = '#1a0008'; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-s * 0.17, -s * 0.66); ctx.lineTo(-s * 0.2, -s * 0.86); ctx.lineTo(-s * 0.08, -s * 0.75); ctx.lineTo(0, -s * 0.92);
  ctx.lineTo(s * 0.08, -s * 0.75); ctx.lineTo(s * 0.2, -s * 0.86); ctx.lineTo(s * 0.17, -s * 0.66); ctx.closePath(); ctx.fill(); ctx.stroke();
  // 눈 (빛나는 노란 눈)
  const lx = clamp((p.x - b.x) / 500, -1, 1) * s * 0.04;
  for (const ex of [-0.16, 0.16]) {
    ctx.fillStyle = '#fff6b0';
    ctx.shadowColor = '#ffcf2b'; ctx.shadowBlur = 20;
    ctx.beginPath(); ctx.ellipse(ex * s, s * 0.02, s * 0.1, s * 0.08, 0, 0, TAU); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#1a0008'; ctx.beginPath(); ctx.arc(ex * s + lx, s * 0.03, s * 0.04, 0, TAU); ctx.fill();
  }
  ctx.strokeStyle = '#1a0008'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-s * 0.3, -s * 0.14); ctx.lineTo(-s * 0.06, -s * 0.05); ctx.moveTo(s * 0.3, -s * 0.14); ctx.lineTo(s * 0.06, -s * 0.05); ctx.stroke();
  // 이빨
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#1a0008'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-s * 0.22, s * 0.18);
  for (let i = 0; i <= 6; i++) ctx.lineTo(-s * 0.22 + i * s * 0.0733, s * (i % 2 ? 0.3 : 0.18));
  ctx.lineTo(s * 0.22, s * 0.18); ctx.closePath(); ctx.fill(); ctx.stroke();
  // 금 (맞은 만큼)
  ctx.strokeStyle = '#fff6f0'; ctx.lineWidth = 4;
  const cracks = [[[-0.3, 0.3], [-0.15, 0.1], [-0.22, -0.05], [-0.05, -0.3]], [[0.35, 0.35], [0.2, 0.15], [0.3, 0.0], [0.12, -0.2]], [[0, 0.44], [0.05, 0.3], [-0.05, 0.22], [0.02, 0.1]]];
  for (let i = 0; i < b.maxHp - b.hp && i < cracks.length; i++) {
    ctx.beginPath(); cracks[i].forEach(([x, y], j) => j ? ctx.lineTo(x * s, y * s) : ctx.moveTo(x * s, y * s)); ctx.stroke();
  }
  // 피격 하얀 번쩍
  if (b.flash > 0) { body(); ctx.fillStyle = `rgba(255,255,255,${(b.flash * 0.85).toFixed(3)})`; ctx.fill(); }
  ctx.restore();
}

// =====================================================================
//  UI / screens
// =====================================================================
const SCREENS = ['menu', 'shop', 'custom', 'pause', 'gameover', 'revive', 'ranked'];
function show(id) { for (const s of SCREENS) $(s).classList.toggle('hidden', s !== id); }

// ---------- 미션 ----------
function mtrack(key, v) {
  if (mode !== 'play' || ranked) return;
  for (const m of Missions.track(key, v)) {
    banner('MISSION CLEAR!', `${Missions.textEn(m)} · 🪙 ${Missions.reward(m)}`, '#b6ff2b');
    Sfx.milestone();
  }
}
function renderMissions() {
  const box = $('menuMissions');
  box.innerHTML = '';
  for (const m of Missions.ensure()) {
    const row = document.createElement('div');
    row.className = 'mission' + (m.claimed ? ' claimed' : m.done ? ' done' : '');
    const pct = Math.min(100, m.prog / m.goal * 100);
    const progTxt = `${fmtComma(m.prog)} / ${fmtComma(m.goal)}`;
    row.innerHTML = `<div class="m-body"><div class="m-text">${Missions.text(m)}</div>
      <div class="m-bar"><i style="width:${pct.toFixed(1)}%"></i></div><small>${progTxt}</small></div>`;
    const b = document.createElement('button');
    b.className = 'm-btn';
    b.textContent = m.claimed ? '완료 ✓' : m.done ? `받기 🪙${Missions.reward(m)}` : `🪙${Missions.reward(m)}`;
    b.disabled = !m.done || m.claimed;
    b.onclick = () => { if (Missions.claim(m)) { Sfx.coin(5); refreshMenu(); } };
    row.appendChild(b);
    box.appendChild(row);
  }
}

// ---------- 퍼크 룰렛 (게임을 멈추지 않고 HUD에서 돌다가 랜덤 확정) ----------
// 흐름: 박스가 튀어나옴 → 슬롯 릴처럼 아이콘이 내려가며 감속 → 확정(플래시·광선·파티클)
//       → 이름 표시 → 아이콘이 왼쪽 위 퍼크 줄로 날아가 꽂힘
const ROULETTE_SPIN = 1.9;  // 도는 시간
const ROULETTE_SHOW = 1.3;  // 확정 후 표시 시간
const ROULETTE_FLY = 0.45;  // 퍼크 줄로 날아가는 시간
let perkPunch = { id: null, t: 0 };
const easeOutBack = t => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
function rouletteBox() {
  const s = clamp(W * 0.07, 66, 92);
  return { s, cx: W - 24 - s / 2, cy: 150 + s / 2 };
}
// HUD 퍼크 줄에서 id 칸의 화면 위치 (drawHUD 의 줄 배치와 같은 규칙)
function perkSlotPos(id) {
  let px = 16;
  for (const [k, n] of Object.entries(mods.perks)) {
    if (k === id) break;
    px += n > 1 ? 40 : 30;
  }
  return { x: px + 11, y: hudCoinPos().y + 76 };
}
function rouletteSpark(r, n, col, spd = 1) {
  const b = rouletteBox();
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), v = rand(120, 520) * spd;
    r.sparks.push({ x: b.cx + Math.cos(a) * b.s * 0.4, y: b.cy + Math.sin(a) * b.s * 0.4, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.35, 0.8), max: 0.8, size: rand(2, 5), col: col || pick(['#ffffff', '#ffe36a', '#ff9ae8', '#7ff0ff']) });
  }
}
function startRoulette() {
  const pool = PERKS.filter(pk => (mods.perks[pk.id] || 0) < pk.max);
  if (!pool.length) return;
  roulette = {
    final: pick(pool), cur: pick(PERKS), next: pick(PERKS), frac: 0, t: 0, phase: 'spin',
    punch: 0, ring: 0, sparks: [], shimmer: 0,
  };
  rouletteSpark(roulette, 18);
  pop(`${fmtComma(st.perkMark - PERK_EVERY)}m · PERK ROULETTE!`, '#ffe36a', 26, true);
  Sfx.great();
}
function lockRoulette(r) {
  r.phase = 'show'; r.t = 0; r.cur = r.final; r.frac = 0; r.punch = 1; r.ring = 1;
  const pk = r.final;
  pk.apply(mods);
  mods.perks[pk.id] = (mods.perks[pk.id] || 0) + 1;
  rouletteSpark(r, 46, null, 1.6);
  rouletteSpark(r, 24, pk.col, 1.1);
  // 월드 쪽 연출
  wave(p.x, p.y, pk.col, 1500, 14);
  wave(p.x, p.y, '#ffffff', 900, 6);
  burst(p.x, p.y, 34, { min: 250, max: 900, cols: [pk.col, '#fff', '#ffe36a'], type: 'star', size: 8, life: 0.7 });
  flash(pk.col, 0.2); shake += 6; zoomKick = Math.min(zoomKick, -0.05);
  jelly.impulse(0, -1, 4); p.eyeHappy = 0.8;
  Sfx.gem(); Sfx.milestone();
}
function updateRoulette(dt) {
  const r = roulette;
  r.t += dt;
  r.punch = Math.max(0, r.punch - dt * 2.6);
  r.ring = Math.max(0, r.ring - dt * 1.8);
  for (const q of r.sparks) { q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 1 - dt * 3; q.vy = q.vy * (1 - dt * 3) + 300 * dt; }
  r.sparks = r.sparks.filter(q => q.life > 0);
  if (r.phase === 'spin') {
    // 슬롯 릴: 처음엔 빠르게, 끝으로 갈수록 느려짐
    const k = Math.min(1, r.t / ROULETTE_SPIN);
    r.frac += lerp(17, 3.2, 1 - Math.pow(1 - k, 2)) * dt;
    while (r.frac >= 1) {
      r.frac -= 1; r.cur = r.next;
      let nx = pick(PERKS);
      if (PERKS.length > 1) while (nx === r.cur) nx = pick(PERKS);
      r.next = nx;
      r.punch = Math.max(r.punch, 0.18);
      Sfx.coin(Math.floor(k * 10)); // 째깍 (점점 높아지는 음)
    }
    if (Math.random() < dt * 14) rouletteSpark(r, 1, null, 0.5);
    if (r.t >= ROULETTE_SPIN) lockRoulette(r);
  } else if (r.phase === 'show') {
    if (Math.random() < dt * 10) rouletteSpark(r, 1, r.final.col, 0.4);
    if (r.t >= ROULETTE_SHOW) { r.phase = 'fly'; r.t = 0; Sfx.ui(); }
  } else if (r.phase === 'fly' && r.t >= ROULETTE_FLY) {
    perkPunch = { id: r.final.id, t: 1 };
    Sfx.coin(12);
    roulette = null;
  }
}
// 오른쪽 위 아이템 박스
function drawRoulette(rdt) {
  if (perkPunch.t > 0) perkPunch.t = Math.max(0, perkPunch.t - rdt * 2.5);
  const r = roulette;
  if (!r) return;
  const B = rouletteBox(), s = B.s, pk = r.final;
  let cx = B.cx, cy = B.cy, sc = 1, rot = 0, alpha = 1;
  if (r.phase === 'spin') {
    const u = clamp(r.t / 0.35, 0, 1);
    sc = Math.max(0.01, easeOutBack(u)) * (1 + r.punch * 0.08);
    rot = (1 - u) * -0.6 + Math.sin(time * 30) * 0.03 * (1 - r.t / ROULETTE_SPIN);
    cx += Math.sin(time * 47) * 1.5; cy += Math.cos(time * 41) * 1.5; // 덜덜 떨림
  } else if (r.phase === 'show') {
    sc = 1 + r.punch * 0.45;
    rot = Math.sin(r.punch * 12) * 0.12 * r.punch;
  } else {
    // 퍼크 줄로 포물선 비행 + 축소
    const u = smooth(clamp(r.t / ROULETTE_FLY, 0, 1)), dst = perkSlotPos(pk.id);
    cx = lerp(B.cx, dst.x, u); cy = lerp(B.cy, dst.y, u) - Math.sin(u * Math.PI) * 90;
    sc = lerp(1, 22 / s, u); rot = u * TAU;
  }
  ctx.save();
  ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';

  // 회전 광선 (확정 후엔 퍼크 색, 도는 중엔 은은한 흰색)
  if (r.phase !== 'fly') {
    const show = r.phase === 'show';
    const rayA = show ? 0.55 * clamp((ROULETTE_SHOW - r.t) / 0.4, 0, 1) : 0.18 * clamp(r.t / 0.35, 0, 1);
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(time * (show ? 1.6 : 3));
    ctx.globalCompositeOperation = 'lighter';
    const rl = s * (show ? 1.6 + r.punch * 0.8 : 1.15);
    const rg = ctx.createRadialGradient(0, 0, s * 0.2, 0, 0, rl);
    rg.addColorStop(0, show ? pk.col : '#ffffff'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg; ctx.globalAlpha = rayA;
    for (let i = 0; i < 12; i++) {
      ctx.rotate(TAU / 12);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(rl, -rl * 0.13); ctx.lineTo(rl, rl * 0.13); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  // 확정 순간 퍼지는 링
  if (r.ring > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = pk.col; ctx.globalAlpha = r.ring; ctx.lineWidth = 8 * r.ring + 1;
    ctx.beginPath(); ctx.arc(B.cx, B.cy, s * (0.6 + (1 - r.ring) * 1.6), 0, TAU); ctx.stroke();
    ctx.restore();
  }

  // 박스
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(sc, sc);
  const spinning = r.phase === 'spin';
  ctx.shadowColor = spinning ? `hsl(${(time * 600) % 360},100%,60%)` : pk.col;
  ctx.shadowBlur = 18 + r.punch * 30;
  const bg = ctx.createLinearGradient(0, -s / 2, 0, s / 2);
  bg.addColorStop(0, 'rgba(70,20,120,0.92)'); bg.addColorStop(1, 'rgba(15,0,35,0.92)');
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.roundRect(-s / 2, -s / 2, s, s, s * 0.22); ctx.fill();
  ctx.shadowBlur = 0;
  // 무지개 테두리 (도는 중) / 퍼크 색 테두리 (확정)
  if (spinning && ctx.createConicGradient) {
    const cg = ctx.createConicGradient(time * 8, 0, 0);
    ['#ff2bd6', '#ffcf2b', '#2bffb4', '#2bc8ff', '#a52bff', '#ff2bd6'].forEach((c, i) => cg.addColorStop(i / 5, c));
    ctx.strokeStyle = cg;
  } else ctx.strokeStyle = spinning ? `hsl(${(time * 720) % 360},100%,65%)` : pk.col;
  ctx.lineWidth = s * 0.08;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(-s / 2 + s * 0.08, -s / 2 + s * 0.08, s * 0.84, s * 0.84, s * 0.16); ctx.stroke();
  // 릴 (박스 안쪽으로 클립)
  ctx.save();
  ctx.beginPath(); ctx.roundRect(-s / 2 + 4, -s / 2 + 4, s - 8, s - 8, s * 0.18); ctx.clip();
  ctx.textAlign = 'center';
  ctx.font = `${s * 0.56}px sans-serif`;
  ctx.fillStyle = '#fff';
  if (spinning) {
    const off = r.frac * s * 0.9;
    ctx.globalAlpha = 1 - r.frac * 0.6; ctx.fillText(r.cur.icon, 0, off + 2);
    ctx.globalAlpha = 0.4 + r.frac * 0.6; ctx.fillText(r.next.icon, 0, off - s * 0.9 + 2);
    ctx.globalAlpha = 1;
    // 모션 블러 느낌의 위아래 그림자
    const sh = ctx.createLinearGradient(0, -s / 2, 0, s / 2);
    sh.addColorStop(0, 'rgba(15,0,35,0.85)'); sh.addColorStop(0.3, 'rgba(15,0,35,0)'); sh.addColorStop(0.7, 'rgba(15,0,35,0)'); sh.addColorStop(1, 'rgba(15,0,35,0.85)');
    ctx.fillStyle = sh; ctx.fillRect(-s / 2, -s / 2, s, s);
  } else ctx.fillText(pk.icon, 0, 2);
  // 반짝 지나가는 하이라이트
  const shx = ((time * 1.4) % 1.6 - 0.3) * s * 1.4 - s / 2;
  ctx.globalCompositeOperation = 'lighter';
  const hl = ctx.createLinearGradient(shx - s * 0.2, 0, shx + s * 0.2, 0);
  hl.addColorStop(0, 'rgba(255,255,255,0)'); hl.addColorStop(0.5, 'rgba(255,255,255,0.28)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hl; ctx.fillRect(-s / 2, -s / 2, s, s);
  ctx.restore();
  ctx.restore();

  // 파티클
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const q of r.sparks) {
    ctx.globalAlpha = clamp(q.life / q.max, 0, 1);
    ctx.fillStyle = q.col;
    ctx.beginPath(); ctx.arc(q.x, q.y, q.size, 0, TAU); ctx.fill();
  }
  ctx.restore();

  // 문구
  ctx.textAlign = 'center';
  if (r.phase === 'spin') {
    ctx.font = `${Math.round(s * 0.17)}px ${F_NUM}`;
    outlined('PERK ROULETTE', B.cx, B.cy - s / 2 - 14, `hsl(${(time * 400) % 360},100%,75%)`, 4);
  } else if (r.phase === 'show') {
    const u = clamp(r.t / 0.25, 0, 1), slide = (1 - easeOutBack(u)) * 60;
    const gs = s * 0.36 * (1 + r.punch * 0.6);
    ctx.font = `${gs}px ${F_NUM}`;
    outlined('GET!', B.cx, B.cy - s / 2 - gs * 0.55, pk.col, gs * 0.2);
    ctx.textAlign = 'right';
    ctx.globalAlpha = u;
    ctx.font = `${Math.round(s * 0.24)}px ${F_NUM}`;
    outlined(pk.name, W - 20 + slide, B.cy + s / 2 + s * 0.3, pk.col, 5);
    ctx.font = `${Math.round(s * 0.15)}px ${F_NUM}`;
    outlined(pk.desc, W - 20 + slide, B.cy + s / 2 + s * 0.56, '#ffffff', 4);
  }
  ctx.restore();
}

// ---------- 꾸미기: 구체 색 / 배경 핵심 색 (hue 값으로 저장, 무료) ----------
const LOOK_DEFAULT = { ball: 322, sky: 250 };
const BALL_PRESETS = [322, 0, 25, 50, 95, 150, 185, 215, 270];
const SKY_PRESETS = [250, 200, 165, 120, 50, 20, 335, 290];
// Shuffle Mode: 구체 색이 8초에 걸쳐 다음 색으로 흘러가고(중간 색들을 거치며 그라데이션), 배경은 항상 그 보색
const SHUFFLE_SEC = 8, SHUFFLE_STEP = 137.5; // 황금각만큼 건너뛰어 매번 확 다른 색
function shuffleHue() {
  const t = performance.now() / 1000 / SHUFFLE_SEC, i = Math.floor(t), f = t - i;
  return ((i + f * f * (3 - 2 * f)) * SHUFFLE_STEP) % 360;
}
function lookHue(key) {
  const L = Save.data.look;
  if (!L.shuffle) return L[key];
  const h = shuffleHue();
  return key === 'ball' ? h : (h + 180) % 360;
}
// 미리보기 (게임 렌더와 같은 공식: drawSky / drawTerrain / drawBall)
function paintPreview() {
  const ball = lookHue('ball'), sky = lookHue('sky'), gh = (sky + 275) % 360;
  $('customPreview').style.background = `linear-gradient(hsl(${sky},70%,80%), hsl(${(sky + 30) % 360},80%,86%) 55%, hsl(${(sky + 60) % 360},90%,90%))`;
  document.querySelector('.pv-ground').style.background = `hsl(${gh},55%,72%)`;
  $('pvBall').style.background = `radial-gradient(circle at 32% 28%, #fff, hsl(${ball},100%,86%) 18%, hsl(${ball},95%,62%) 60%, hsl(${(ball + 20) % 360},90%,34%))`;
}
function renderCustom() {
  const L = Save.data.look;
  paintPreview();
  $('btnShuffle').classList.toggle('on', !!L.shuffle);
  $('btnShuffle').setAttribute('aria-pressed', String(!!L.shuffle));
  $('btnShuffle').textContent = `🔀 SHUFFLE MODE · ${L.shuffle ? 'ON' : 'OFF'}`;
  $('ballHue').value = L.ball; $('skyHue').value = L.sky;
  const sw = (box, list, key, col) => {
    box.innerHTML = '';
    for (const h of list) {
      const b = document.createElement('button');
      b.className = 'swatch' + (h === L[key] ? ' on' : '');
      b.style.background = col(h);
      b.setAttribute('aria-label', `hue ${h}`);
      b.onclick = () => { setLook(key, h); Sfx.ui(); };
      box.appendChild(b);
    }
  };
  sw($('ballSwatches'), BALL_PRESETS, 'ball', h => `radial-gradient(circle at 35% 30%, #fff, hsl(${h},95%,62%) 55%, hsl(${(h + 20) % 360},90%,34%))`);
  sw($('skySwatches'), SKY_PRESETS, 'sky', h => `linear-gradient(hsl(${h},70%,80%), hsl(${(h + 60) % 360},90%,90%))`);
}
function setLook(key, h) {
  Save.data.look[key] = ((Math.round(h) % 360) + 360) % 360;
  Save.data.look.shuffle = false; // 색을 직접 고르면 Shuffle 해제
  if (key === 'ball' && p) p.hue = Save.data.look.ball; // 메뉴 뒤 데모 공에 바로 반영
  Save.save();
  renderCustom();
}

function refreshMenu() {
  $('menuBest').textContent = fmtKR(Save.data.best);
  $('menuCoins').textContent = fmtComma(Save.data.coins);
  const def = skillDef(Save.data.equipped);
  $('menuSkill').textContent = def ? `${def.icon} ${def.name}` : '없음';
  $('btnMute').textContent = Save.data.muted ? '🔇 소리 꺼짐' : '🔊 소리 켜짐';
  renderMissions();
  renderBoard($('menuBoard'), 5, null);
  renderBoardStatus();
}

// 리더보드 연결 상태 표시 (메뉴/결과 화면의 랭킹 제목 옆)
function renderBoardStatus() {
  const txt = { local: '', connecting: '연결 중…', online: '● ONLINE', error: '● OFFLINE' }[Board.status] || '';
  document.querySelectorAll('.board-status').forEach(el => { el.textContent = txt; el.dataset.s = Board.status; });
}
// 온라인 랭킹이 바뀌면(다른 기기 기록 포함) 바로 다시 그린다
Board.onChange(() => {
  renderBoardStatus();
  if (!$('menu').classList.contains('hidden')) renderBoard($('menuBoard'), 5, null);
  if (goShown && ranked && st.rankResult && !$('gameover').classList.contains('hidden')) renderBoard($('overBoardList'), 10, st.rankResult.entry);
});

function updateSkillButton() {
  const btn = $('skillBtn');
  if (!skill) { btn.classList.add('hidden'); return; }
  btn.classList.remove('hidden');
  $('skillIcon').textContent = skill.def.icon;
  btn.style.background = `radial-gradient(circle at 35% 30%, #ffffffaa, ${skill.def.color} 55%, #200030)`;
}

let lastReady = null;
function tickSkillButton() {
  if (!skill) return;
  const total = skill.stats.cooldown * mods.cdMul + skill.stats.duration;
  $('skillCd').style.setProperty('--cd', (skill.cd / total).toFixed(3));
  const ready = skill.cd <= 0 && mode === 'play';
  if (ready !== lastReady) { $('skillBtn').classList.toggle('ready', ready); lastReady = ready; }
}

function renderShop() {
  $('shopCoins').textContent = fmtComma(Save.data.coins);
  const list = $('shopList');
  list.innerHTML = '';
  for (const def of SKILLS) {
    const card = document.createElement('div');
    card.className = 'card';
    card.style.setProperty('--c', def.color || '#888');
    if (def.placeholder) {
      card.classList.add('locked');
      card.innerHTML = `<div class="card-icon">${def.icon}</div><div class="card-body"><div class="card-title">${def.name}<small>${def.kr}</small></div><div class="card-desc">새로운 스킬이 곧 추가됩니다.</div><div class="card-stats">COMING SOON</div></div>`;
      list.appendChild(card);
      continue;
    }
    const owned = !!Save.data.owned[def.id];
    const equipped = Save.data.equipped === def.id;
    const lv = Save.level(def.id);
    if (equipped) card.classList.add('equipped');
    let html = `<div class="card-icon">${def.icon}</div><div class="card-body">
      <div class="card-title">${def.name}<small>${def.kr}</small></div>
      <div class="card-desc">${def.desc}</div>
      <div class="card-stats">${def.statText(lv)}</div>`;
    if (owned && def.upgrades) {
      for (const [key, u] of Object.entries(def.upgrades)) {
        const cur = lv[key] || 1, isMax = cur >= u.max, cost = isMax ? 0 : u.cost[cur];
        let pips = '';
        for (let i = 1; i <= u.max; i++) pips += `<i class="${i <= cur ? 'on' : ''}"></i>`;
        html += `<div class="upg"><span class="lbl">${u.label}</span><span class="pips">${pips}</span>
          <button data-up="${key}" ${isMax || Save.data.coins < cost ? 'disabled' : ''}>${isMax ? 'MAX' : '강화 🪙 ' + fmtComma(cost)}</button></div>`;
      }
    }
    const actionText = !owned ? `구매 🪙 ${fmtComma(def.price)}` : equipped ? '장착됨 ✓ (E)' : '장착하기';
    html += `<button class="card-action" ${equipped ? 'disabled' : ''}>${actionText}</button></div>`;
    card.innerHTML = html;
    card.querySelectorAll('[data-up]').forEach(b => {
      b.onclick = () => {
        const key = b.dataset.up, cur = lv[key] || 1, cost = def.upgrades[key].cost[cur];
        if (Save.spend(cost)) { lv[key] = cur + 1; Save.save(); Sfx.ui(); renderShop(); } else Sfx.deny();
      };
    });
    card.querySelector('.card-action').onclick = () => {
      if (!owned) {
        if (!Save.spend(def.price)) { Sfx.deny(); return; }
        Save.data.owned[def.id] = true;
      }
      Save.data.equipped = def.id;
      Save.save(); Sfx.ui(); renderShop();
    };
    list.appendChild(card);
  }
}

function startGame(isRanked = ranked) {
  ranked = isRanked;
  show(null);
  newRun(false);
  $('hud').classList.remove('hidden');
  Sfx.bgm(true);
}
function goMenu() {
  ranked = false;
  newRun(true);
  $('hud').classList.add('hidden');
  refreshMenu();
  show('menu');
  Sfx.silenceWind(); Sfx.bgm(false);
}
function pauseGame() {
  if (mode !== 'play') return;
  mode = 'pause';
  holdPointers.clear(); keyHold = false;
  Sfx.silenceWind(); Sfx.bgm(false);
  Save.save();
  show('pause');
}
function resumeGame() {
  if (mode !== 'pause') return;
  show(null);
  mode = 'play';
  Sfx.bgm(true);
}
const DEATH_KR = {
  SMASHED: '느린 속도로 적과 부딪혔어요',
  WIPEOUT: '큰 점프에서 착지까지 누르고 있어서 전복했어요',
  CONSUMED: 'VOID에 잡혔어요',
};
function renderBoard(el, n, mine) {
  el.innerHTML = '';
  const rows = Board.top(n);
  if (!rows.length) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = '아직 기록이 없어요. 첫 1등이 되어보세요!'; el.appendChild(li); return; }
  rows.forEach((r, i) => {
    const li = document.createElement('li');
    if (mine && (r === mine || (r.cid && r.cid === mine.cid))) li.className = 'mine';
    const def = r.skill ? skillDef(r.skill) : null;
    const rank = document.createElement('span'); rank.className = 'b-rank'; rank.textContent = i < 3 ? ['🥇', '🥈', '🥉'][i] : (i + 1);
    const name = document.createElement('span'); name.className = 'b-name'; name.textContent = (def ? def.icon + ' ' : '') + r.name;
    const meta = document.createElement('span'); meta.className = 'b-meta'; meta.textContent = `${fmtComma(r.dist)}m · ${r.kmh}km/h`;
    const sc = document.createElement('span'); sc.className = 'b-score'; sc.textContent = fmtShort(r.score);
    li.append(rank, name, meta, sc);
    el.appendChild(li);
  });
}
function renderRanked() {
  const box = $('rankSkills');
  box.innerHTML = '';
  for (const def of SKILLS) {
    if (def.placeholder) continue;
    const b = document.createElement('button');
    b.className = 'rank-skill' + (def.id === rankSkill ? ' on' : '');
    b.style.setProperty('--c', def.color || '#888');
    b.innerHTML = `<span>${def.icon}</span><small>${def.name}</small>`;
    b.onclick = () => { rankSkill = def.id; Sfx.ui(); renderRanked(); };
    box.appendChild(b);
  }
  const def = SKILLS.find(d => d.id === rankSkill);
  // 랭크전은 모두 Lv1 → 빈 레벨 객체로 Lv1 수치
  $('rankSkillDesc').innerHTML = def ? `<b style="color:${def.color || '#fff'}">${def.name}</b> <small>${def.kr}</small><p>${def.desc}</p><em>${def.statText({})}</em>` : '';
}
function startRanked() {
  const nm = ($('rankName').value || '').trim().slice(0, 8) || 'PLAYER';
  Save.data.rankName = nm; Save.save();
  $('rankName').blur();
  Sfx.init(); Sfx.ui();
  startGame(true);
}
function showGameOver() {
  goShown = true; goShownT = time;
  const reason = st.deathReason || 'SMASHED';
  $('overTitle').textContent = reason + '!';
  $('overReason').textContent = DEATH_KR[reason] || '';
  $('overRank').classList.toggle('hidden', !ranked);
  $('overBoard').classList.toggle('hidden', !ranked);
  $('overGoal').classList.toggle('hidden', ranked);
  $('btnMenu').textContent = ranked ? '메뉴로' : '메뉴 / 스킬 상점으로';
  if (ranked && st.rankResult) {
    const rk = st.rankResult.rank;
    const cut = Board.top(10)[9];
    $('overRank').innerHTML = rk <= 10 ? `RANK <b>#${rk}</b>${rk === 1 ? ' 👑' : ''}` : `RANK ${rk > 100 ? '100+' : '#' + rk}${cut ? ` <small>TOP 10까지 ${fmtShort(cut.score - st.score)}점</small>` : ''}`;
    $('overRank').classList.toggle('first', rk === 1);
    renderBoard($('overBoardList'), 10, st.rankResult.entry);
  }
  $('hud').classList.add('hidden');
  $('overScore').textContent = fmtComma(st.score);
  $('overKr').textContent = st.score >= 1e4 ? fmtKR(st.score) + '점' : '';
  $('newBest').classList.toggle('hidden', ranked || !st.newBest);
  $('overDist').textContent = fmtComma(st.dist) + 'm';
  $('overSpeed').textContent = Math.round(st.maxSpeed * KMH) + 'km/h';
  $('overPerfect').textContent = st.perfects;
  $('overKills').textContent = st.kills;
  $('overMult').textContent = 'x' + (st.maxMult < 100 ? st.maxMult.toFixed(1) : fmtComma(st.maxMult));
  $('overCoins').textContent = ranked ? '-' : '🪙 +' + st.coins;
  $('overBest').textContent = fmtKR(Save.data.best);
  // 다음 목표: 받을 보상 > 가장 가까운 미완료 미션 > BEST 점수
  const list = Missions.ensure();
  const ready = Missions.unclaimed();
  let text, pct;
  const open = list.filter(m => !m.done).sort((a, b) => b.prog / b.goal - a.prog / a.goal)[0];
  if (ready) { text = `🎁 미션 보상 ${ready}개 받기 대기 중 (메뉴)`; pct = 1; }
  else if (open) { text = `NEXT · ${Missions.text(open)}`; pct = open.prog / open.goal; }
  else if (!st.newBest && Save.data.best > 0) { text = 'NEXT · BEST 점수까지'; pct = st.score / Save.data.best; }
  else { text = '오늘의 미션 모두 완료! 🎉'; pct = 1; }
  pct = clamp(pct, 0, 1);
  $('goalText').textContent = text;
  $('goalPct').textContent = Math.floor(pct * 100) + '%';
  $('goalBar').style.width = (pct * 100).toFixed(1) + '%';
  show('gameover');
}

$('btnPlay').onclick = () => { Sfx.init(); Sfx.ui(); startGame(false); };
$('btnRanked').onclick = () => { Sfx.init(); Sfx.ui(); $('rankName').value = Save.data.rankName || ''; renderRanked(); show('ranked'); setTimeout(() => $('rankName').focus(), 50); };
$('btnRankStart').onclick = startRanked;
$('btnRankBack').onclick = () => { Sfx.ui(); show('menu'); };
// 관리자: 메뉴 랭킹 제목을 3초 길게 누르면 리더보드 초기화
(() => {
  const head = document.querySelector('#menu .board-head');
  let timer = null;
  const cancel = () => { clearTimeout(timer); timer = null; };
  head.addEventListener('pointerdown', () => {
    cancel();
    timer = setTimeout(() => {
      timer = null;
      if (Board.online) { alert(`온라인 랭킹(시즌 "${Board.season}")은 여기서 지울 수 없어요.
js/firebase-config.js 의 season 값을 바꾸면 새 랭킹이 시작됩니다.`); return; }
      if (confirm('랭킹을 모두 지울까요? 되돌릴 수 없어요.')) { Board.clear(); refreshMenu(); }
    }, 3000);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => head.addEventListener(ev, cancel));
})();
$('btnSkills').onclick = () => { Sfx.init(); Sfx.ui(); renderShop(); show('shop'); };
$('btnShopBack').onclick = () => { Sfx.ui(); refreshMenu(); show('menu'); };
$('btnCustom').onclick = () => { Sfx.init(); Sfx.ui(); renderCustom(); show('custom'); };
$('btnCustomBack').onclick = () => { Sfx.ui(); show('menu'); };
$('btnShuffle').onclick = () => { Sfx.ui(); Save.data.look.shuffle = !Save.data.look.shuffle; Save.save(); renderCustom(); };
$('btnCustomReset').onclick = () => { Sfx.ui(); setLook('ball', LOOK_DEFAULT.ball); setLook('sky', LOOK_DEFAULT.sky); };
$('ballHue').oninput = e => setLook('ball', +e.target.value);
$('skyHue').oninput = e => setLook('sky', +e.target.value);
$('btnRetry').onclick = () => { Sfx.init(); Sfx.ui(); startGame(); };
$('btnMenu').onclick = () => { Sfx.ui(); goMenu(); };
$('btnResume').onclick = () => { Sfx.ui(); resumeGame(); };
$('btnRevive').onclick = () => { Sfx.init(); doRevive(); };
$('btnReviveNo').onclick = () => { Sfx.ui(); declineRevive(); };
$('btnQuit').onclick = () => { Sfx.ui(); commitRun(); goMenu(); };
$('btnMute').onclick = () => {
  Sfx.init();
  Save.data.muted = !Save.data.muted;
  Sfx.setMuted(Save.data.muted);
  Save.save(); refreshMenu();
};
$('pauseBtn').addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); pauseGame(); });
$('skillBtn').addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); Sfx.init(); useSkill(); });

// ---------- input ----------
canvas.addEventListener('pointerdown', e => {
  e.preventDefault();
  Sfx.init();
  if (mode === 'play') holdPointers.add(e.pointerId);
});
const release = e => holdPointers.delete(e.pointerId);
window.addEventListener('pointerup', release);
window.addEventListener('pointercancel', release);
window.addEventListener('blur', () => { holdPointers.clear(); keyHold = false; cheatKeys.clear(); });
canvas.addEventListener('contextmenu', e => e.preventDefault());
// 치트: ` + 1 동시 입력 → 스킬 쿨타임 0 토글 (어느 키를 먼저 눌러도 됨, 저장 안 됨)
const cheatKeys = new Set();
function toggleNoCooldown() {
  cheatNoCd = !cheatNoCd;
  if (cheatNoCd && skill) skill.cd = 0;
  Sfx.init(); Sfx.ui();
  if (p) pop(cheatNoCd ? 'CHEAT · NO COOLDOWN ON' : 'CHEAT · NO COOLDOWN OFF', cheatNoCd ? '#b6ff2b' : '#ffffff', 28, true);
}
window.addEventListener('pointerdown', () => { lastInputT = time; }, true);
window.addEventListener('keydown', e => {
  lastInputT = time;
  // 이름 입력칸: Enter = 랭킹전 시작, 나머지 키는 게임이 가로채지 않음
  if (e.target && e.target.tagName === 'INPUT') { if (e.code === 'Enter' || e.code === 'NumpadEnter') startRanked(); return; }
  if (reviveShown && !goShown) {
    if (e.code === 'Enter' && !e.repeat) { Sfx.init(); doRevive(); }
    else if (e.code === 'Escape' && !e.repeat) declineRevive();
    return;
  }
  if (e.code === 'Backquote' || e.code === 'Digit1') {
    if (!e.repeat) {
      cheatKeys.add(e.code);
      if (cheatKeys.has('Backquote') && cheatKeys.has('Digit1')) toggleNoCooldown();
    }
    return;
  }
  if (e.code === 'Space') {
    e.preventDefault();
    if (mode === 'play') keyHold = true;
    else if (!$('menu').classList.contains('hidden') || !$('gameover').classList.contains('hidden')) { if (!e.repeat) { Sfx.init(); startGame(); } }
  } else if (e.code === 'KeyE') {
    if (!e.repeat) useSkill();
  } else if (e.code === 'Escape' || e.code === 'KeyP') {
    if (mode === 'play') pauseGame(); else if (mode === 'pause') resumeGame();
  } else if (e.code === 'Enter') {
    if (!$('menu').classList.contains('hidden') || !$('gameover').classList.contains('hidden')) { Sfx.init(); startGame(); }
  }
});
window.addEventListener('keyup', e => { if (e.code === 'Space') keyHold = false; cheatKeys.delete(e.code); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (mode === 'play') pauseGame(); Save.save(); }
});
window.addEventListener('beforeunload', () => Save.save());

// =====================================================================
//  Main loop
// =====================================================================
function tick(rdt) {
  time += rdt;
  let dt = rdt;
  if (mode === 'pause') dt = 0;
  if (hitstop > 0) { hitstop -= rdt; dt = 0; }
  if (slowT > 0) { slowT -= rdt; dt *= slowScale; }
  // BULLET TIME: 부드럽게 느려졌다가 돌아온다
  const bt = st && st.bullet && mode === 'play' ? BULLET_SCALE : 1;
  bulletK += (bt - bulletK) * Math.min(1, rdt * (bt < 1 ? 10 : 5));
  if (mode !== 'pause') dt *= bulletK;
  if ((mode === 'play' || mode === 'demo') && dt > 0) step(dt);
  if (mode === 'play') updateChFx(rdt);
  const fxDt = mode === 'dead' ? rdt * 0.4 : dt;
  updateFX(fxDt, mode === 'pause' ? 0 : rdt);
  if (mode !== 'pause') updateCamera(rdt);
  // 키오스크: 결과 화면에서 한동안 입력이 없으면 메뉴(데모)로
  if (goShown && mode === 'dead' && time - Math.max(goShownT, lastInputT) > KIOSK_IDLE) goMenu();
  if (mode === 'dead') {
    deathT += rdt;
    if (!goShown) {
      if (reviveShown) {
        const left = Math.max(0, REVIVE_WAIT - (deathT - 0.9));
        $('reviveBar').style.width = (left / REVIVE_WAIT * 100).toFixed(1) + '%';
        if (left <= 0) declineRevive();
      } else if (deathT > 0.9 && canRevive()) showRevive();
      else if (deathT > 1.4) showGameOver();
    }
  }
  if (st && st.pickPending && mode === 'play' && p.alive && !roulette) { st.pickPending = false; startRoulette(); }
  if (roulette && mode === 'play') updateRoulette(rdt);
  // 바이옴 색 (부드럽게 전환)
  if (st && world) {
    const b = BIOMES[st.biome], k = Math.min(1, rdt * 0.8);
    st.biomeHue += (b.hue - st.biomeHue) * k;
    st.biomeDark += (b.dark - st.biomeDark) * k;
  }
  saveT -= rdt;
  if (Save.dirty && saveT <= 0) { Save.save(); saveT = 1; }
  tickSkillButton();
}

let last = performance.now();
function frame(now) {
  let rdt = (now - last) / 1000;
  last = now;
  if (!(rdt > 0)) rdt = 0;
  if (rdt > 0.05) rdt = 0.05;
  tick(rdt);
  render(rdt);
  requestAnimationFrame(frame);
}

Save.load();
Sfx.setMuted(Save.data.muted);
goMenu();
requestAnimationFrame(frame);

// 디버그/확장용
window.MochiRush = {
  get state() { return { mode, p, st, skill, pred, world, mods, roulette }; },
  // 밸런스 테스트용: 랭킹전 조건(Lv1)으로 특정 스킬 판 시작
  startRanked(id) { rankSkill = id; startGame(true); },
  useSkill,
  hold(v) { keyHold = v; },
  sim(sec, fn) { for (let i = 0; i < sec * 60; i++) { if (fn) fn(); tick(1 / 60); } render(1 / 60); },
  get gen() { return gen; },
  render() { render(1 / 60); },
  get fx() {
    const c = chFx.find(f => f.type === 'clear'), f = chFx.find(q => q.type === 'fail');
    const z = zone(), b = p ? worldToScreen(p.x, p.y) : null, pl = pred ? worldToScreen(pred.x, pred.y) : null;
    return { clearT: c ? c.t : 0, failT: f ? f.t : 0, warn: warnFx ? warnFx.t : 0, cine: !!cine, a: fxZone.a, big: bigFxActive(), banner: banners.length > 0, zone: z, ball: b, land: pl, pops: pops.map(q => q.y), FH, SAFE };
  },
  // 테스트용: 챌린지 즉시 시작 (id 생략 시 랜덤)
  challenge(id) {
    if (mode !== 'play' || st.ch) return;
    st.chLast = null;
    const keep = CHALLENGES.slice();
    if (id) { CHALLENGES.length = 0; CHALLENGES.push(...keep.filter(d => d.id === id)); }
    try { chStart(); } finally { CHALLENGES.length = 0; CHALLENGES.push(...keep); }
  },
};
})();
