'use strict';
// =====================================================================
//  LAB 05 바이옴: 순서 · 위치별 물리(env) · 바이옴 지형 · 기믹 · AI 대응
//  구역(zone)은 결승선 x에서 나뉜다. 물리와 기믹은 언제나 '그 레이서가 있는 x'로 정한다
//  → 플레이어가 먼저 넘어가도 뒤에 있는 AI는 아직 이전 바이옴을 달린다.
//  CFG.biomes 가 꺼져 있으면 이 파일은 아무것도 바꾸지 않는다 (LAB 04와 같은 레이스).
// =====================================================================
const BIOMES = ['ORIGINAL', 'CITY', 'SPACE', 'VOLCANO', 'SKY', 'ICE'];
const ENTRY = 900;      // 결승선을 넘은 뒤 새 물리가 다 켜지기까지(px)
const GRAV_RAMP = 700;  // 중력 구간 양 끝에서 서서히 바뀌는 길이(px)

// ---------- 순서: R1 ORIGINAL → 나머지 5개 셔플 → 6개 재셔플 (연속 중복 없음) ----------
class BiomePlan {
  constructor(seed, first) { this.rng = mulberry32(seed ^ 0x6b10e5); this.chosen = !!first; this.first = first || 'ORIGINAL'; this.seq = [this.first]; this.picked = {}; }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = this.rng.int(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  get(i) {
    while (this.seq.length <= i) {
      const last = this.seq[this.seq.length - 1], one = this.seq.length === 1;
      const bag = this.shuffle(BIOMES.filter(b => !one || b !== this.first));
      if (bag[0] === last) bag.push(bag.shift());
      this.seq.push(...bag);
    }
    if (this.picked[i]) return this.picked[i];                       // LAB에서 직접 고른 다음 바이옴
    if (i === 0 && this.chosen) return this.first;     // LAB '여기서 바로 시작'
    if (CFG.biomeForce !== 'AUTO') return CFG.biomeForce;
    return CFG.biomeShuffle ? this.seq[i] : BIOMES[(BIOMES.indexOf(this.first) + i) % 6];
  }
}

// ---------- 위치별 물리 ----------
// air 직접 점프했을 때의 공중 추진 (지상 추력의 배수) · g 중력 · th 추력 · dr 지상 저항 · ad 공중 저항 · roll 구름 마찰 · grip 접지 · stick 지면 밀착(0~1) · lift 자동 상승 목표 속도
const ENV0 = Object.freeze({ g: 1, th: 1, dr: 1, ad: 1, roll: 1, grip: 1, stick: 0, lift: 0, air: 0 });
class BiomeEnv {
  constructor(world) { this.w = world; }
  zoneAt(x) { const L = this.w.zones; let i = L.length - 1; while (i > 0 && L[i].x0 > x) i--; return L[i]; }
  at(x, o) {
    const z = this.zoneAt(x), k = z.prev ? clamp((x - z.x0) / ENTRY, 0, 1) : 1;
    let ice = z.biome === 'ICE' ? k : 0; if (z.prev === 'ICE') ice += 1 - k;
    if (!CFG.gimIce) ice = 0;
    o.th = lerp(1, CFG.iceThrust, ice); o.dr = lerp(1, CFG.iceDrag, ice); o.ad = lerp(1, CFG.iceAir, ice); o.roll = lerp(1, CFG.iceRoll, ice); o.grip = lerp(1, CFG.iceGrip, ice);
    o.g = 1; o.stick = 0; o.lift = 0; o.air = z.biome === 'VOLCANO' && CFG.gimVolcano ? k * CFG.volAir : 0;
    for (const s of z.subs) {
      if (x < s.x1 || x > s.x2) continue;
      if (s.kind === 'LIFT') { if (CFG.gimSky) { o.stick = 1; o.lift = CFG.skyLift; } continue; }
      if (!CFG.gimSpace) continue;
      const w = BiomeEnv.weight(s, x); o.g = lerp(1, s.kind === 'LOW' ? CFG.spaceLow : CFG.spaceHigh, w); if (s.kind === 'LOW') o.air = w * CFG.spaceAir;
      if (s.kind === 'HIGH' && w > 0.4 && CFG.spaceStick) o.stick = 1;
    }
    return o;
  }
  static weight(s, x) { return smooth(clamp(Math.min(x - s.x1, s.x2 - x) / GRAV_RAMP, 0, 1)); }
  sub(x) { return this.zoneAt(x).subs.find(s => x >= s.x1 && x <= s.x2) || null; }
  g(x) {                                                              // 착지 예측용: 중력만 빠르게
    if (!CFG.gimSpace) return 1;
    const z = this.zoneAt(x); if (z.biome !== 'SPACE') return 1;
    for (const s of z.subs) if (x >= s.x1 && x <= s.x2) return lerp(1, s.kind === 'LOW' ? CFG.spaceLow : CFG.spaceHigh, BiomeEnv.weight(s, x));
    return 1;
  }
  // SKY 정규화 고도: 출발 0 → 최고점 1 → 결승선 0 (하강이 훨씬 길어서 오를 때와 내릴 때의 기준 높이가 다르다)
  altitude(x, y) { const z = this.zoneAt(x); if (z.biome !== 'SKY' || z.endY === undefined) return 0; const b = x < z.peakX ? z.startY : z.endY; return clamp((b - y) / Math.max(1, b - z.peakY), 0, 1); }
}
function craterAt(world, x) { return world.craters && world.craters.find(c => x >= c.x1 && x <= c.x2) || null; }

// ---------- 지형 ----------
const ORIGINAL_TABLE = { flatrun: 1.4, climb: 1.5, rollers: 1.6, steepdrop: 1, mega: 0.8, kicker: 1, downhill: 1.4, valley: 0.9, jumppad: 0.7, speedway: 0.8, stairs: 0.5, bigdrop: 0.6, hops: 1.8 };
const JUMPY = new Set(['mega', 'kicker', 'valley', 'jumppad', 'bigdrop']);   // 비슷한 큰 점프: 연달아 나오지 않게
const BIOME_TABLE = {
  CITY: { gpStraight: 1, boostChain: 1.1, brakeHop: 1.6, brakeWeave: 1.4, bridge: 0.7 },
  VOLCANO: { hotCrater: 1.7, coldCrater: 0.9, craterPair: 1.3, steepdrop: 0.6, lavaHills: 0.9 },
  SKY: { plunge: 1.2, glide: 1, steps: 1.1, curve: 1.2, skyPads: 0.7 },
  ICE: { halfpipe: 1.7, glacier: 1.2, fold: 1.2, slide: 0.8, iceWave: 1 },
};
class BiomeGen extends TrackGen {
  constructor(world, rng, preset, plan) {
    super(world, rng, preset); this.plan = plan; this.marks = [];   // marks: 여기서 뛰면 좋은 자리 (코인 궤적용)
    this.craterId = 0; this.recent = [];
    this.openZone(0, -1e9, null);
  }
  get zone() { return this.w.zones[this.w.zones.length - 1]; }
  openZone(idx, x0, prev) {
    this.w.zones.push({ idx, biome: this.plan.get(idx), prev, x0, x1: Infinity, subs: [], begun: false, snap: { n: this.T.offset + this.T.ys.length, x: this.x, y: this.y, s: this.s, nextFin: this.nextFin } });
    this.recent = [];
  }
  // SKY는 고도(0~1)를 알아야 하므로 들어가면 결승선까지 한 번에 만든다
  ensure(x) { let g = 0; while ((this.x < x || this.zone.biome === 'SKY' && this.zone.begun) && g++ < 200) this.next(); }
  // LAB: 아직 아무도 들어가지 않은 구역을 다른 바이옴으로 다시 만든다
  rebuild(idx) {
    const z = this.w.zones.find(q => q.idx === idx); if (!z || idx === 0) return false;
    const { n, x, y, s, nextFin } = z.snap, W0 = this.w, cut = a => a.filter(o => (o.x1 !== undefined ? o.x1 : o.x) < x);
    this.T.ys.length = n - this.T.offset; this.y = y; this.s = s; this.nextFin = nextFin; this.finIdx = idx; this.prevFin = z.x0;
    W0.pads = cut(W0.pads); W0.craters = cut(W0.craters); W0.signs = cut(W0.signs); W0.finishes = W0.finishes.filter(f => f.idx < idx); this.marks = cut(this.marks);
    W0.zones = W0.zones.filter(q => q.idx < idx); this.openZone(idx, z.x0, z.prev);
    return true;
  }
  mark(x) { this.marks.push({ x }); }
  shape(len, f) { const y0 = this.y, N = Math.max(1, Math.round(len / STEP)); for (let i = 1; i <= N; i++) this.T.push(y0 + f(i * STEP)); this.y = this.T.ys[this.T.ys.length - 1]; }
  // 사인 한 굽이: 시작과 끝의 기울기가 tilt라서 어떻게 이어 붙여도 꺾이지 않는다. 최대 기울기 ≈ πA/P
  wave(P, A, tilt) { P = Math.round(P / STEP) * STEP; this.shape(P, u => A * (1 - Math.cos(TAU * u / P)) / 2 + tilt * u); this.s = tilt; }

  next() {
    const z = this.zone;
    if (!z.begun) { z.begun = true; if (z.biome === 'SKY') { this.ascent(z); return; } if (z.biome === 'VOLCANO' && !this.craterId) { this.hotCrater(); return; } if (z.biome === 'ICE') { this.iceEntry(); return; } }   // 붉은 분화구를 먼저 만난다
    if (this.nextFin - this.x < FIN_APPROACH) { this.finishStraight(); return; }
    if (z.biome === 'SPACE') { this.spaceNext(z); return; }
    const table = z.biome === 'ORIGINAL' ? (this.table === TRACK_PRESETS.MIXED ? ORIGINAL_TABLE : this.table) : BIOME_TABLE[z.biome];
    const ban = n => n === this.recent[0] || (JUMPY.has(n) && this.recent.slice(0, 2).some(q => JUMPY.has(q)));
    let L = Object.entries(table).filter(([n]) => !ban(n)); if (!L.length) L = Object.entries(table);
    let r = this.rng() * L.reduce((s, [, w]) => s + w, 0), name = L[0][0];
    for (const [n, w] of L) { r -= w; if (r <= 0) { name = n; break; } }
    this.recent.unshift(name); this.recent.length = Math.min(this.recent.length, 3);
    if (name === 'mega') this.kicker(true); else this[name]();
  }
  finishStraight() {
    const z = this.zone;
    if (z.biome !== 'SKY') super.finishStraight();
    else {                                                            // SKY: 긴 하강 직선으로 끝난다
      if (this.nextFin - this.x < FIN_MIN_STRAIGHT) this.nextFin = this.x + FIN_MIN_STRAIGHT;
      const fx = this.nextFin; this.seg(500, this.r(0.3, 0.42)); const a = this.x;
      this.hold(fx - this.x + 500);
      this.w.finishes.push({ x: fx, from: this.prevFin, idx: this.finIdx, order: [], resolved: false, slots: 0 });
      this.prevFin = fx; for (const m of [300, 200, 100]) if (fx - m * PX_PER_M > a - 200) this.sign(fx - m * PX_PER_M, m + 'm', '#ffffff');
      this.finIdx++; this.nextFin = fx + CFG.roundLen * PX_PER_M; this.seg(700, 0.06); z.endY = this.gy(fx);
    }
    z.x1 = this.prevFin; this.openZone(this.finIdx, this.prevFin, z.biome);
  }

  // ---- ORIGINAL: 수동 점프로 리듬을 타는 낮은 둔덕 ----
  hops() {
    this.seg(200, 0.06); const n = this.ri(3, 5);
    for (let i = 0; i < n; i++) { this.hold(this.r(500, 760)); this.mark(this.x - 60); this.seg(160, -this.r(0.1, 0.2)); this.seg(220, 0.28); this.hold(this.r(420, 620)); this.seg(200, 0.05); }
  }

  // ---- CITY: 가속 발판 연쇄 · 감속 발판 ----
  // 수동 점프 체공은 0.64~0.83초 → 시속 230~300km에서 1250~2050px. 감속 발판은 그 절반보다 짧고, 착지 지점에 가속 발판이 있다
  gpStraight() { this.seg(300, this.r(0.01, 0.05)); const a = this.x; this.hold(this.r(2400, 3600)); this.pad(a + 200, a + 380, 'speed'); this.seg(200, 0.04); }
  boostChain() { this.seg(260, 0.04); const a = this.x, n = this.ri(3, 5); for (let i = 0; i < n; i++) this.pad(a + 150 + i * 720, a + 320 + i * 720, 'speed'); this.hold(n * 720 + 500); }
  brakeAt(x, w) { this.pad(x, x + w, 'slow'); this.mark(x - 170); this.pad(x + 1180, x + 1560, 'speed'); }
  brakeHop() { this.seg(240, 0.04); const a = this.x; this.brakeAt(a + 1000, this.r(480, 640)); this.hold(3300); }
  brakeWeave() { this.seg(240, 0.05); const a = this.x, n = this.ri(2, 3); for (let i = 0; i < n; i++) this.brakeAt(a + 900 + i * 3000, this.r(420, 560)); this.hold(n * 3000 + 400); }
  bridge() { this.seg(420, -this.r(0.14, 0.22)); this.hold(this.r(500, 900)); this.seg(500, this.r(0.2, 0.3)); const a = this.x; this.pad(a + 60, a + 230, 'speed'); this.hold(this.r(900, 1400)); this.seg(300, 0.04); }

  // ---- SPACE: 저중력(불규칙한 달 표면 · 공중 경로) ↔ 고중력(굽이치는 결전장) ----
  spaceNext(z) {
    const kind = z.subs.length ? (z.subs[z.subs.length - 1].kind === 'LOW' ? 'HIGH' : 'LOW') : (this.rng() < 0.6 ? 'LOW' : 'HIGH');
    this.seg(300, 0.05); this.hold(700);                              // 예고 구간
    const s = { x1: this.x, x2: Infinity, kind }; z.subs.push(s);
    this.hold(300);
    const end = Math.min(this.x + this.r(7600, 9800), this.nextFin - FIN_APPROACH + 1500);
    while (this.x < end) kind === 'LOW' ? this.moon() : this.gorge();
    this.hold(200); s.x2 = this.x + GRAV_RAMP; this.hold(GRAV_RAMP);
  }
  moon() {
    if (this.rng() < 0.45) { this.seg(200, 0.04); this.mark(this.x); this.seg(420, 0.5); this.hold(this.r(250, 500)); this.seg(700, -this.r(0.32, 0.45)); this.hold(60); this.seg(500, 0.06); }   // 넓은 분지: 날아서 넘는 길이 빠르다
    else { this.seg(160, 0.05); for (let i = this.ri(3, 5); i > 0; i--) this.wave(this.r(380, 760), this.r(35, 95), 0.05); this.mark(this.x - 100); }
  }
  gorge() { this.seg(160, 0.05); for (let i = this.ri(3, 5); i > 0; i--) { const P = this.r(800, 1300); this.wave(P, P * this.r(0.24, 0.42), 0.05); } }

  // ---- VOLCANO: 분화구에서 '직접' 점프해야만 터진다 ----
  crater(hot) {
    const x = this.x + 80, w = this.r(500, 600); this.hold(w + 160);
    this.w.craters.push({ id: this.craterId++, x1: x, x2: x + w, hot });
    if (hot) this.mark(x + w * 0.5);
  }
  hotCrater() { this.seg(260, 0.04); this.hold(900); this.crater(true); this.seg(400, this.r(0.2, 0.34)); this.hold(this.r(2600, 3400)); this.seg(500, 0.05); }
  coldCrater() { this.seg(260, 0.05); this.hold(800); this.crater(false); this.hold(900); }
  craterPair() { this.seg(260, 0.04); this.hold(900); const a = this.rng() < 0.5; this.crater(a); this.hold(1300); this.crater(!a); this.seg(400, this.r(0.18, 0.3)); this.hold(2600); this.seg(400, 0.05); }
  lavaHills() { this.seg(200, 0.05); for (let i = this.ri(2, 3); i > 0; i--) this.wave(this.r(1100, 1700), this.r(130, 260), 0.07); }

  // ---- SKY: 강제 상승 → 최고점 → 결승선까지 계속 내려간다 (이후 조각의 기울기는 모두 0보다 크다) ----
  ascent(z) {
    const a = this.x, sl = -0.9, up = { kind: 'LIFT', x1: a, x2: Infinity };
    z.subs.push(up); z.startY = this.y - 2 * R;
    this.seg(800, sl); for (let i = 0; i < 4; i++) { const p = this.x + 100 + i * 800; this.pad(p, p + 260, 'speed'); }
    this.hold(Math.max(400, CFG.skyRise / -sl)); this.seg(1100, 0.3);
    up.x2 = this.x; z.peakY = 1e9; for (let x = a; x <= this.x; x += STEP) { const y = this.gy(x); if (y < z.peakY) { z.peakY = y; z.peakX = x; } }
    this.seg(500, 0.75); this.hold(700); this.seg(700, 0.2);          // 첫 낙하
  }
  plunge() { this.seg(300, 0.12); this.mark(this.x - 40); this.seg(400, this.r(0.95, 1.45)); this.hold(this.r(700, 1300)); this.seg(900, this.r(0.12, 0.25)); this.hold(500); }
  glide() { this.seg(400, this.r(0.12, 0.2)); this.hold(this.r(900, 1500)); this.mark(this.x); this.hold(this.r(900, 1500)); }
  steps() { this.seg(260, 0.05); for (let i = this.ri(3, 5); i > 0; i--) { this.hold(this.r(260, 420)); this.drop(this.r(150, 300), 0.3); this.seg(160, 0.36); this.hold(this.r(900, 1200)); this.seg(260, 0.05); } }
  curve() { for (let i = this.ri(2, 3); i > 0; i--) { this.seg(this.r(600, 900), this.r(0.6, 0.9)); this.hold(this.r(200, 500)); this.seg(this.r(700, 1000), this.r(0.06, 0.16)); } }
  skyPads() { this.seg(300, 0.22); const a = this.x; for (let i = 0; i < 2; i++) this.pad(a + 200 + i * 1100, a + 370 + i * 1100, 'speed'); this.hold(2600); }

  // ---- ICE: 속도를 모아 접선 방향으로 날아오른다 ----
  iceEntry() { this.seg(ENTRY, 0.2); this.seg(400, 0.6); this.hold(1500); this.seg(700, 0.03); this.hold(3000); this.seg(300, 0.06); }   // 내리막에서 속도를 얻고, 이어지는 긴 평지에서 그 속도가 남는 것을 느낀다
  halfpipe() { this.seg(300, 0.06); this.seg(600, this.r(0.95, 1.2)); this.hold(this.r(300, 600)); this.seg(1200, -this.r(0.75, 1)); this.hold(60); this.drop(this.r(160, 320), 0.42); this.seg(200, 0.45); this.hold(this.r(2800, 3600)); this.seg(900, 0.08); }
  glacier() { this.seg(700, this.r(0.45, 0.7)); this.hold(this.r(600, 1100)); this.seg(1400, -this.r(0.2, 0.35)); this.hold(200); this.seg(700, 0.3); this.hold(this.r(700, 1200)); this.seg(500, 0.06); }
  fold() { this.seg(400, -this.r(0.06, 0.16)); this.hold(this.r(500, 800)); this.seg(120, this.r(0.5, 0.7)); this.hold(this.r(1300, 1900)); this.seg(800, 0.06); }
  slide() { this.seg(400, this.r(0.1, 0.18)); this.hold(this.r(1200, 1800)); this.mark(this.x); this.hold(1300); this.seg(300, 0.05); }
  iceWave() { this.seg(200, 0.06); for (let i = this.ri(2, 3); i > 0; i--) this.wave(this.r(1900, 2600), this.r(260, 420), 0.06); }
}

// ---------- AI: 사람이 앞을 보고 아는 것만 쓴다 (발판 · 분화구의 위치와 종류) ----------
// 돌려주는 값: 0 평소대로 · 1 지금은 점프를 아낀다 · 2 지금 뛴다
const BiomeAI = {
  ground(b, r, race) {
    const w = race.world, rng = b.r2, sk = b.sk, ahead = r.vx * 0.95;
    if (!w.zones) return 0;
    if (CFG.gimCity) for (const p of w.pads) {
      if (p.type !== 'slow' || p.x1 < r.x || p.x1 - r.x > 1900) continue;
      if (b.brakeId !== p.id) { b.brakeId = p.id; b.brakeGo = rng() < lerp(0.3, 0.97, sk); b.brakeErr = rng.gauss() * lerp(150, 35, sk); }
      if (!b.brakeGo) return 0;
      const left = p.x1 - R - r.x;
      return left < Math.max(0, r.vx * 0.08 + 30 + b.brakeErr) ? 2 : left < ahead ? 1 : 0;
    }
    if (CFG.gimVolcano) for (const c of w.craters) {
      if (c.x2 < r.x || c.x1 - r.x > ahead) continue;
      if (b.craterId !== c.id) { b.craterId = c.id; b.craterGo = rng() < (c.hot ? lerp(0.25, 0.95, sk) : lerp(0.6, 0.99, sk)); b.craterAt = c.x1 + (c.x2 - c.x1) * rng.range(0.12, 0.65); }
      if (!b.craterGo) return 0;
      if (!c.hot) return r.x > c.x1 - 40 ? 1 : 0;                     // 검은 분화구 위에서는 뛰지 않는다
      return r.x >= b.craterAt ? 2 : 1;
    }
    return 0;
  },
  // 점프의 값어치 보정: 감속 발판에 떨어지면 손해, 공중 코인이 있으면 이득
  jumpValue(r, race, j) {
    const w = race.world; let v = 0;
    if (w.zones && CFG.gimCity && w.pads.some(p => p.type === 'slow' && j.x > p.x1 - R && j.x < p.x2 + R)) v -= 400;
    if (race.coins && CFG.coins) v += race.coins.countAir(r.x, j.x) * 22;
    return v;
  },
};
Object.assign(LAB, { BIOMES, BiomePlan, BiomeEnv, BiomeGen, BiomeAI });
