'use strict';
// =====================================================================
//  지형: x 간격이 일정한 높이맵 (y는 아래로 +). 전시판 Terrain 그대로.
//  x 좌표 = 트랙 진행 거리. 순위·결승선 판정 모두 x 기준.
// =====================================================================
class Terrain {
  constructor() { this.ys = []; this.offset = 0; this._c = { d: 0, nx: 0, ny: -1 }; }
  get endX() { return (this.offset + this.ys.length - 1) * STEP; }
  get startX() { return this.offset * STEP; }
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
//  트랙 프리셋: 지형 조각별 가중치. 숫자만 바꿔서 실험 가능.
// =====================================================================
const TRACK_PRESETS = {
  //          긴 평지 · 완만한 오르내림 · 연속 언덕 · 급강하 · 대형 점프대 · 전시판 점프대 · 긴 지면 질주 · ...
  MIXED: { flatrun: 1.6, climb: 1.4, rollers: 1.8, steepdrop: 1.1, mega: 0.9, kicker: 1.3, downhill: 1.6, valley: 0.8, jumppad: 0.7, speedway: 0.9, stairs: 0.5, bigdrop: 0.7 },
  FLAT: { flatrun: 3, climb: 1.2, downhill: 1.6, speedway: 1.4, kicker: 0.25 },
  HILLS: { rollers: 3, climb: 2.2, downhill: 1.4, valley: 1.2, steepdrop: 1, flatrun: 0.5 },
  JUMP: { kicker: 3, mega: 2, jumppad: 1.6, stairs: 1.4, bigdrop: 1.4, valley: 1.2 },
  // 전시판 TrackGen 가중치에서 적·코인·이벤트·저중력만 뺀 것
  CLASSIC: { kicker: 4, mega: 1.4, rollers: 3, downhill: 2.4, valley: 2, stairs: 1.6, bigdrop: 1.2, jumppad: 2, speedway: 1.2 },
};
const FIN_APPROACH = 8000; // 결승선까지 이만큼 남으면 지형 조각 대신 추월용 직선을 깐다(px)
const FIN_MIN_STRAIGHT = 2100;

// =====================================================================
//  TrackGen: 전시판 지형 조각을 재사용 + 결승선 · 직선 · 신규 조각
// =====================================================================
class TrackGen {
  constructor(world, rng, preset) {
    this.w = world; this.T = world.terrain; this.rng = rng; this.y = 0; this.s = 0; this.last = '';
    this.table = TRACK_PRESETS[preset] || TRACK_PRESETS.MIXED;
    this.finIdx = 0; this.prevFin = START_X;
    this.nextFin = START_X + CFG.roundLen * PX_PER_M + 2400; // 첫 라운드는 출발 가속 구간만큼 조금 길게
    this.T.offset = -300;
    for (let i = 0; i <= 300; i++) this.T.push(0);
    this.padId = 0;
  }
  get x() { return this.T.endX; }
  gy(x) { return this.T.heightAt(x); }
  r(a, b) { return this.rng.range(a, b); }
  ri(a, b) { return this.rng.int(a, b); }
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
  ensure(x) { let g = 0; while (this.x < x && g++ < 80) this.next(); }

  start() {
    this.hold(900);          // 출발선 (평지)
    this.seg(500, 0.18);     // 출발 가속 내리막
    this.hold(1400);
    this.seg(400, 0.05);
  }

  next() {
    // 결승선이 가까우면 추월용 직선 + 결승선
    if (this.nextFin - this.x < FIN_APPROACH) { this.finishStraight(); return; }
    const tot = Object.entries(this.table).reduce((s, [n, w]) => s + (n === this.last ? 0 : w), 0);
    let r = this.rng() * tot, name = 'flatrun';
    for (const [n, w] of Object.entries(this.table)) { if (n === this.last) continue; r -= w; if (r <= 0) { name = n; break; } }
    this.last = name;
    if (name === 'mega') this.kicker(true); else this[name]();
  }

  // ---- 결승선 ----
  finishStraight() {
    if (this.nextFin - this.x < FIN_MIN_STRAIGHT) this.nextFin = this.x + FIN_MIN_STRAIGHT;
    const fx = this.nextFin;
    this.seg(400, this.r(0.08, 0.16));    // 살짝 내리막인 스프린트 직선
    const a = this.x;
    if (fx - a > 4200) this.pad(a + 200, a + 360, 'speed');
    this.hold(fx - this.x + 900);
    this.w.finishes.push({ x: fx, from: this.prevFin, idx: this.finIdx, order: [], resolved: false, slots: 0 });
    this.prevFin = fx;
    for (const m of [300, 200, 100]) if (fx - m * PX_PER_M > a - 200) this.sign(fx - m * PX_PER_M, m + 'm', '#ffffff');
    this.finIdx++;
    this.nextFin = fx + CFG.roundLen * PX_PER_M;
    this.last = 'finish';
    this.seg(300, 0.06);
  }

  // ---- objects ----
  sign(x, text, col) { this.w.signs.push({ x, text, col }); }
  pad(x1, x2, type) { this.w.pads.push({ id: this.padId++, x1, x2, type, used: new Set() }); }

  // ---- 신규 조각 ----
  // 긴 평지 직선 가속 구간
  flatrun() {
    this.seg(300, this.r(0.0, 0.05));
    this.hold(this.r(2600, 4600));
    this.seg(300, 0.04);
  }
  // 완만한 오르막 → 내리막
  climb() {
    this.seg(500, -this.r(0.12, 0.22));
    this.hold(this.r(700, 1400));
    this.seg(600, this.r(0.22, 0.38));
    this.hold(this.r(900, 1600));
    this.seg(400, 0.05);
  }
  // 급강하: 지면을 따라 쏟아지는 가파른 경사
  steepdrop() {
    this.seg(250, 0.06); this.hold(250);
    this.seg(450, this.r(0.75, 1.0));
    this.hold(this.r(700, 1200));
    this.seg(800, 0.12);
    this.hold(500);
  }

  // ---- 전시판 조각 (코인·적 제거) ----
  kicker(big) {
    const rise = big ? this.r(450, 560) : this.r(250, 340);
    const sl = big ? -this.r(1.0, 1.2) : -this.r(0.62, 0.85);
    this.seg(220, 0);
    const a = this.x; this.hold(this.r(280, 460));
    if (this.rng() < 0.55) this.pad(a + 60, a + 210, 'speed');
    this.seg(rise, sl); this.hold(30);
    this.drop(big ? this.r(350, 600) : this.r(100, 220), 0.5);
    this.seg(160, 0.55); this.hold(big ? 3800 : 2700);
    this.seg(700, 0.06);
  }
  rollers() {
    this.seg(200, 0.05);
    const n = this.ri(3, 6), amp = this.r(55, 140), P = this.r(480, 720), tilt = 0.06;
    const y0 = this.y, N = Math.round(n * P / STEP);
    for (let i = 1; i <= N; i++) { const u = i * STEP; this.T.push(y0 - amp * (1 - Math.cos(TAU * u / P)) / 2 + tilt * u); }
    this.y = this.T.ys[this.T.ys.length - 1]; this.s = tilt;
    this.seg(200, 0.05);
  }
  downhill() {
    const s = this.r(0.3, 0.55);
    this.seg(380, s);
    const a = this.x, L = this.r(1300, 2300);
    this.hold(L);
    if (this.rng() < 0.6) this.pad(a + 100, a + 260, 'speed');
    this.seg(450, 0.04);
  }
  valley() {
    this.seg(260, 0.05); this.hold(150);
    this.seg(420, this.r(0.75, 0.95));
    this.hold(this.r(200, 380));
    this.seg(this.r(480, 620), -this.r(1.0, 1.3)); this.hold(30);
    this.drop(this.r(250, 450), 0.5); this.seg(160, 0.55); this.hold(4000);
    this.seg(700, 0.05);
  }
  stairs() {
    this.seg(220, 0.08);
    const n = this.ri(3, 5);
    for (let i = 0; i < n; i++) {
      this.hold(this.r(140, 220));
      this.seg(160, -this.r(0.45, 0.65)); this.hold(20);
      this.drop(this.r(140, 240), 0.35); this.seg(120, 0.4); this.hold(this.r(750, 950)); this.seg(160, 0.08);
    }
  }
  bigdrop() {
    this.seg(240, 0); this.hold(260);
    this.drop(this.r(650, 1000), 0.62); this.seg(140, 0.62); this.hold(3600);
    this.seg(700, 0.05);
  }
  jumppad() {
    this.seg(220, 0);
    const a = this.x; this.hold(320);
    this.pad(a + 110, a + 230, 'jump');
    this.hold(1900); this.seg(300, 0.35); this.hold(1300); this.seg(400, 0.04);
  }
  speedway() {
    this.seg(260, 0.12);
    const a = this.x; this.hold(2200);
    for (let i = 0; i < 3; i++) { const x = a + 150 + i * 650; this.pad(x, x + 150, 'speed'); }
    this.seg(300, 0.02);
  }
}
LAB.Terrain = Terrain; LAB.TrackGen = TrackGen; LAB.TRACK_PRESETS = TRACK_PRESETS;
