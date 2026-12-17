'use strict';
// =====================================================================
//  Race: 무한 레이스 진행 — 결승선 · 순위 · 탈락 · 보충 · CRASH · 경쟁 유지 보정
// =====================================================================
const START_GHOST = 2.6;   // 출발 직후 접촉 보호 (모두 겹쳐서 출발하므로)
const START_V = 1200;      // 출발 속도 차이의 폭 (px/s, 0~144km/h · 8명이면 약 20km/h씩)
const START_SAFE = 1.4;    // 대열이 벌어질 때까지 출발 보호 연장 (LAB 02)
const SPAWN_GHOST = 2.2;   // 보충 진입 보호
const CONTACT_EXIT = 14;   // 접촉이 끝났다고 보는 여유 거리(px) — 같은 접촉에서 중복 판정 방지
const NEAR_MISS = 2 * R + 70; // 이 거리 안에서 닿지 않고 앞뒤가 바뀌면 '근접 통과'
const RUBBER_DEAD = 20 * PX_PER_M; // 플레이어 ±20m 안에서는 보정 없음

const POINTS = [6, 4, 3, 2, 1];     // 1~5위. 6위부터 0점 + 하트 −1
const HUES = [0, 28, 52, 88, 135, 175, 200, 225, 262, 292];
const FIN_SPRINT = 250 * PX_PER_M;  // 이 거리부터 '결승 직전' 판단
const pairKey = (a, b) => a.id < b.id ? a.id * 100000 + b.id : b.id * 100000 + a.id;
function farthest(opts, used, dist) {
  let b = opts[0], bd = -1e9;
  for (const o of opts) { let d = 1e9; for (const u of used) d = Math.min(d, dist(o, u)); if (d === 0) d = -used.filter(u => u === o).length; /* 모두 쓰였으면 가장 적게 쓰인 값 */ if (d > bd) { bd = d; b = o; } }
  return b;
}

// 공격 판정에 쓰는 진행 속도. 고중력처럼 지형에 붙어 달리는 곳에서는 오르막·내리막 위상 차이가 속도 차로 잡히지 않게 트랙 방향 속도를 쓴다
const paceOf = r => r.env && r.env.stick && r.grounded ? r.vx * r.tx + r.vy * r.ty : r.vx;

class Race {
  constructor(seed, first) {                  // first: LAB에서 고른 시작 바이옴
    this.seed = seed;
    this.rngTrack = mulberry32(seed);
    this.rngAI = mulberry32((seed * 2654435761) ^ 0x5bd1e995);
    this.world = { terrain: new Terrain(), pads: [], signs: [], finishes: [] };
    if (CFG.biomes || this.trackGen) {          // trackGen: 튜토리얼 전용 코스 (tutor.js)
      Object.assign(this.world, { zones: [], craters: [] }); this.world.env = this.world.terrain.env = new BiomeEnv(this.world);
      this.plan = new BiomePlan(seed, first); this.gen = new (this.trackGen || BiomeGen)(this.world, this.rngTrack, CFG.preset, this.plan);
    } else this.gen = new TrackGen(this.world, this.rngTrack, CFG.preset);
    this.gen.start();
    this.gen.ensure(START_X + 12000);
    this.racers = []; this.outList = [];
    this.contacts = new Map(); this.phased = new Set(); // phased: 은신으로 겹친 쌍 — 떨어질 때까지 몸싸움 없음
    this.time = 0; this.phase = 'countdown'; this.countdown = 3.2;
    this.curFin = 0;              // 아직 정리되지 않은 가장 앞 결승선 = 현재 라운드
    this.stats = new Stats();
    this.score = 0; this.card = [];   // 점수는 결승선 순위로만. card: 라운드마다 한 줄 {round, pos, pt, hp} 또는 {round, crash, by}
    this.items = new ItemSystem(this);
    this.roles = new RoleSystem2(seed);
    this.sides = new Map();       // 모든 쌍의 앞뒤 관계 → 추월 사건
    this.paceX = START_X; this.paceV = 0; this.paceAvg = 1900; this.paceLv = 0.3; // 천천히 따라오는 플레이어 위치 (보정 기준: 한 번의 실수에 모두가 반응하지 않게)
    this.playerHitT = -99; this.dt = 1 / 60;
    this.nameIdx = 0; this.hueIdx = 0; this.personaIdx = 0;
    this.usedNames = new Set();
    this.overT = 0;
    Race.current = this;
    this.coins = new CoinSystem(this); this.coins.lay(this.gen.x);
    this.spawnInitial();
  }
  get player() { return this._player; }

  newAI(x, vx, ghostT, nextFin, from) {
    if (from) return this.returnAI(x, vx, ghostT, nextFin, from);
    const rng = this.rngAI;
    let name = AI_NAMES[this.nameIdx++ % AI_NAMES.length];
    if (this.usedNames.has(name)) name += '·' + (Math.floor(this.nameIdx / AI_NAMES.length) + 1);
    this.usedNames.add(name);
    const persona = PERSONA_BAG[(this.personaIdx++ + (this.seed % PERSONA_BAG.length)) % PERSONA_BAG.length];
    const alive = this.racers.filter(r => r.alive);
    // 지금 달리는 개체들과 가장 멀리 떨어진 색 → 색만으로도 구분된다
    const hue = farthest(HUES, alive.map(r => r.hue), (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); });
    const strength = farthest(STRENGTH_BAG, alive.filter(r => r.brain).map(r => r.brain.strength), (a, b) => Math.abs(a - b));
    const bs = Math.floor(rng() * 4294967296);
    const T = this.world.terrain;
    const r = new Racer({ name, hue, x, y: T.heightAt(x) - R, vx, maxDur: CFG.maxDur, ghostT, nextFin, brain: new Brain2(mulberry32(bs), persona, bs ^ 0x51ab3c7d, strength) });
    this.racers.push(r);
    return r;
  }
  // 역할을 가진 채 순위로 탈락한 개체가 같은 이름·색·성향·기억으로 돌아온다
  comesBack(r, reason) { return reason === 'RANK' && !!r.role && CFG.roles && CFG.roleReturn && CFG.aiModel !== 'LAB01'; }
  returnAI(x, vx, ghostT, nextFin, from) {
    const b = from.brain, r = new Racer({ name: from.name, hue: from.hue, x, y: this.world.terrain.heightAt(x) - R, vx, maxDur: CFG.maxDur, ghostT, nextFin, brain: b });
    r.id = from.id; from.id = -from.id;       // 옛 몸은 사라지는 연출만 남기고, 관계 기록(id)은 새 몸이 잇는다
    r.mem = from.mem; r.role = from.role; from.role = null; this.roles.holder[r.role] = r;
    b.intent = null; b.hid = null; b.plan = null; b.lapseT = 0; r.back = true;
    this.racers.push(r);
    return r;
  }
  spawnInitial() {
    const T = this.world.terrain, y = T.heightAt(START_X) - R;
    this._player = new Racer({ name: 'YOU', hue: playerHue(), isPlayer: true, x: START_X, y, vx: 0, maxDur: CFG.maxDur, ghostT: START_GHOST });
    this.racers.push(this._player);
    for (let i = 1; i < CFG.racers; i++) this.newAI(START_X, 0, START_GHOST, 0);
    this.rankAll();
  }

  // 출발 속도를 조금씩 다르게 → 보호가 풀릴 때 한 점에 뭉쳐 있지 않다. 플레이어는 항상 중간
  stagger() {
    if (CFG.aiModel === 'LAB01') return;
    const ai = this.racers.filter(r => !r.isPlayer), rng = mulberry32(this.seed ^ 0x3c6ef35), n = ai.length;
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [ai[i], ai[j]] = [ai[j], ai[i]]; }
    this._player.vx = START_V / 2;
    for (const r of this.racers) r.ghostT += START_SAFE;
    ai.forEach((r, i) => { r.vx = START_V * (n > 1 ? i / (n - 1) : 0.5); });
  }

  // ---------- CRASH 규칙 ----------
  // 빠른 쪽(fast)이 느린 쪽(slow)을 부술 수 있는가. 보호 상태는 여기서 보지 않는다.
  // 속도는 트랙 진행 방향(x) 성분만 비교 → 수직 낙하 속도만으로는 공격이 되지 않는다.
  canCrash(fast, slow) {
    const dv = (paceOf(fast) - paceOf(slow)) * KMH;
    if (dv <= 0 || slow.fx && slow.fx.stealth) return false;   // 은신한 상대는 부술 수 없다
    const boosted = fast.boostT > 0;
    switch (CFG.crashMode) {
      case 'ABSOLUTE': return dv >= CFG.absKmh;
      case 'RELATIVE': return dv >= CFG.relMinKmh && fast.vx >= Math.max(1, slow.vx) * (1 + CFG.relRatio);
      case 'BOOST': return boosted && dv >= CFG.boostMinKmh;
      case 'HYBRID': return dv >= CFG.hybNormalKmh || (boosted && dv >= CFG.hybBoostKmh);
      default: return false;
    }
  }
  // 다음 판정 기준 (HUD 표시용): fast가 slow를 부수려면 몇 km/h 더 필요한가
  crashNeed(fast, slow) {
    const dv = (paceOf(fast) - paceOf(slow)) * KMH, b = fast.boostT > 0;
    switch (CFG.crashMode) {
      case 'ABSOLUTE': return CFG.absKmh - dv;
      case 'RELATIVE': return Math.max(CFG.relMinKmh, slow.vx * CFG.relRatio * KMH) - dv;
      case 'BOOST': return b ? CFG.boostMinKmh - dv : Infinity;
      case 'HYBRID': return (b ? CFG.hybBoostKmh : CFG.hybNormalKmh) - dv;
      default: return Infinity;
    }
  }

  finishFor(r) { return this.world.finishes.find(f => f.idx === r.nextFin) || null; }
  nextFinishX(r) { const f = this.finishFor(r); return f ? f.x : this.gen.nextFin; }

  // ---------- 진행 ----------
  update(dt) {
    if (this.phase === 'countdown') {
      this.countdown -= dt;
      const p = this._player;
      for (const r of this.racers) r.jelly.update(dt, 0, 0, r === p && p.holding ? 1 : 0, 0, -1, 0);
      if (this.countdown <= 0) { this.phase = 'run'; this.stagger(); Bus.emit('go'); }
      return;
    }
    this.time += dt; this.dt = dt;
    { const p = this._player, k = Math.min(1, dt / 3); this.paceV += (p.vx - this.paceV) * k; this.paceX += this.paceV * dt; this.paceX += (p.x - this.paceX) * k;
      // 플레이어 주행 수준 0~1 (최근 약 12초 평균 속도 215~265km/h)
      if (this.time > 5) this.paceAvg += (p.vx - this.paceAvg) * Math.min(1, dt / 12); this.paceLv = clamp((this.paceAvg * KMH - 215) / 50, 0, 1); }
    if (this.phase === 'over') this.overT += dt;
    this.roles.update(this);
    this.applyRubber();
    this.applySlip(dt);
    for (const r of this.racers) if (r.brain && r.alive) { r.brain.think(r, this, dt); ItemAI.think(r, this, dt); }
    this.items.step(dt);
    for (const r of this.racers) r.step(dt, this.world);
    // 접촉(몸싸움이 위치를 밀 수 있으므로) → 결승선 순서. 결승선 판정은 프레임 시작 x0 기준이라 밀린 거리도 포함된다.
    this.collide();
    this.items.move(dt);
    this.coins.step();
    this.checkFinishes();
    this.rankAll();
    this.trackPasses();
    this.stats.sample(this, dt);
    // 지형 생성 · 정리
    let maxX = -1e18, minX = 1e18;
    for (const r of this.racers) if (r.alive) { if (r.x > maxX) maxX = r.x; if (r.x < minX) minX = r.x; }
    if (maxX > -1e18) { this.gen.ensure(maxX + 12000); this.coins.lay(this.gen.x); }
    if (this.world.zones) this.watchBiome(dt);
    this.cleanT = (this.cleanT || 0) - dt;
    if (this.cleanT <= 0) { this.cleanT = 0.5; this.cleanup(minX); }
  }

  // ---------- 바이옴 ----------
  zoneOf(r) { return this.world.zones ? this.world.env.zoneAt(r.x) : null; }
  watchBiome(dt) {
    if (!this._player.alive) return;
    const z = this.zoneOf(this._player);
    if (this.bioIdx !== z.idx) { const was = this.bioIdx; this.bioIdx = z.idx; Bus.emit('biome', z, was === undefined); }
    this.stats.biome(this, z.biome, dt);
  }
  // LAB: 다음 바이옴 고르기. 아직 아무도 안 들어간 구역이면 지형을 다시 만든다. 돌려주는 값 = 적용되는 라운드 번호
  setNextBiome(b) {
    if (!this.plan) return 0;
    let i = this.zoneOf(this._player).idx + 1; const z = this.world.zones.find(q => q.idx === i);
    if (z && this.racers.some(r => r.alive && r.x > z.snap.x - 600)) i++;
    this.plan.picked[i] = b;
    const t = this.world.zones.find(q => q.idx === i);
    if (t && this.gen.rebuild(i)) {
      const x = t.snap.x, I = this.items, n = I.groups.length; I.groups = I.groups.filter(g => g.endX < x); if (I.groups.length < n) I.callCube = true;
      if (this.coins.g.x > x) this.coins.reset(x - 200);
      let far = -1e18; for (const r of this.racers) if (r.alive) far = Math.max(far, r.x);
      this.gen.ensure(far + 12000); this.coins.lay(this.gen.x);
    }
    return i + 1;
  }

  applyRubber() {
    const p = this._player, on = CFG.rubber && p.alive && this.phase === 'run';
    for (const r of this.racers) {
      if (r.isPlayer || !r.alive) continue;
      let t = 1, d = 1, m = 0;
      if (on) {
        const v2 = CFG.aiModel !== 'LAB01' && r.brain && r.brain.slot != null;
        const gap = v2 ? r.x - this.paceX - (r.brain.slot + r.brain.mods.slot) * PX_PER_M : r.x - p.x;
        const f = clamp((Math.abs(gap) - RUBBER_DEAD) / 3000, 0, 1) * CFG.rubberStr * (v2 ? this.paceFade(r) : 1);
        if (r.fx.nitro || r.fx.stealth) { t = d = 1; }                // 추격 보정과 아이템 가속은 겹치지 않는다 (HIDDEN 과속 방지)
        else if (gap < 0) { t = 1 + 0.18 * f; d = 1 - 0.10 * f; } else { t = 1 - 0.12 * f; d = 1 + 0.08 * f; m = 0.5 * f; }
      }
      r.thrustMul = t * (r.brain && r.brain.mods ? r.brain.mods.thrust : 1); r.dragMul = d; r.rubberMistake = m;
    }
  }

  // ---------- AI가 참고하는 상황 정보 ----------
  finLeft(r) { const f = this.finishFor(r); return f ? (f.x - r.x) / PX_PER_M : 1e9; }
  // 결승선이 가까워지면 보정을 끈다
  paceFade(r) { return clamp((this.finLeft(r) - 120) / 150, 0, 1); }
  // 결승 직전 상황: 순위 · 생존권 안(safe)인가 밖(out)인가
  sprint(r) {
    const f = this.finishFor(r);
    if (!f || f.x - r.x > FIN_SPRINT) return null;
    let rank = f.order.length + 1, behind = 1e9;
    for (const o of this.racers) { if (o === r || !o.alive || o.nextFin !== f.idx) continue; if (o.x > r.x) rank++; else behind = Math.min(behind, r.x - o.x); }
    const slots = Math.min(CFG.surviveRank, this.participants(f));
    return { rank, slots, left: (f.x - r.x) / PX_PER_M, out: rank > slots, safe: rank < slots || (rank === slots && behind > 8 * PX_PER_M) };
  }
  // 개체 주변 12m 안의 경쟁자 수 (난입할 만한 다툼인가)
  crowdAt(o) { let n = 0; for (const q of this.racers) if (q !== o && q.alive && Math.abs(q.x - o.x) < 12 * PX_PER_M) n++; return n; }
  // r이 지금 플레이어를 노려도 되는가: 동시에 노리는 수 제한 + 피격 직후 유예
  playerOpen(r) {
    const p = this._player;
    if (this.time - this.playerHitT < 5) return false;
    if (this.time - p.hitAt < 4 && p.slowBy !== r.id) return false; // 아이템에 맞은 직후에는 맞힌 개체만 이어서 노릴 수 있다
    let n = 0;
    for (const o of this.racers) { const it = o !== r && o.alive && o.brain && o.brain.intent; if (it && it.target === this._player && (it.act === 'strike' || it.act === 'shove')) n++; }
    return n < (CFG.roundRamp && this.curFin === 0 ? Math.min(1, CFG.focusMax) : CFG.focusMax);
  }
  // 모든 쌍의 추월 감지 (2R 이상 확실히 앞뒤가 바뀌었을 때) → 기억 · 통계 · 연출
  trackPasses() {
    if (this.time < 3) return;
    const L = this.ranked, t = this.time;
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const A = L[i], B = L[j];             // A가 앞
      if (A.x - B.x < 2 * R) continue;
      const key = pairKey(A, B), was = this.sides.get(key);
      if (was === A.id) continue;
      this.sides.set(key, A.id);
      if (was === undefined) continue;
      const b = B.mem.of(A, t), a = A.mem.of(B, t);
      b.passedMe++; a.iPassed++;
      if (B.state === 'race') { a.rivalry += 0.35; b.rivalry += 0.35; b.grudge += 0.08; }
      if (A.isPlayer && B.brain) B.brain.passedT = t;
      if (A.fx.stealth) this.stats.tally(A).stealthPass++;
      Bus.emit('pass', A, B, a.iPassed + a.passedMe);
    }
  }

  // 슬립스트림: 바로 앞 경쟁자 뒤(같은 높이대)에 붙어 있으면 공기저항 감소 — 가까울수록 강함
  applySlip(dt) {
    const on = CFG.slip && CFG.slipStr > 0, L = CFG.slipDist * PX_PER_M;
    for (const r of this.racers) {
      let s = 0;
      if (on && r.alive && r.state === 'race') {
        for (const o of this.racers) {
          if (o === r || !o.alive || o.state === 'out') continue;
          const gap = o.x - r.x;
          if (gap <= R || gap > L || Math.abs(o.y - r.y) > 110) continue;
          const k = 1 - Math.max(0, gap - 2 * R) / (L - 2 * R);
          if (k > s) s = k;
        }
      }
      r.slip = s;
      if (s > 0.15) r.slipT += dt;
    }
  }

  rankAll() {
    const alive = this.racers.filter(r => r.alive).sort((a, b) => b.x - a.x);
    alive.forEach((r, i) => { r.rank = i + 1; });
    this.ranked = alive;
  }

  // ---------- 결승선 ----------
  checkFinishes() {
    for (const f of this.world.finishes) {
      if (f.resolved) continue;
      const cross = [];
      for (const r of this.racers) {
        if (!r.alive || r.nextFin !== f.idx || r.x < f.x) continue;
        cross.push({ r, frac: clamp((f.x - r.x0) / Math.max(1e-6, r.x - r.x0), 0, 1) });
      }
      // 같은 프레임에 여럿이 넘으면, 프레임 안에서 실제로 먼저 닿은 순서대로 기록
      cross.sort((a, b) => a.frac - b.frac);
      for (const c of cross) this.crossFinish(f, c.r, c.frac);
    }
    const cf = this.world.finishes.find(f => f.idx === this.curFin);
    if (cf) this.checkResolve(cf);
  }
  participants(f) {
    let n = f.order.length;
    for (const r of this.racers) if (r.alive && r.nextFin === f.idx) n++;
    return n;
  }
  // 순위 밖으로 들어왔다 → 계속 달리는가. 플레이어는 하트 1개로 버티고, 마지막 하트였다면 탈락
  spare(r) {
    if (!r.isPlayer) return false;
    if (!CFG.rankElim || CFG.endless) return true;
    if (CFG.rankOut) return false;
    r.dur--; r.hitFlash = 1;
    if (r.dur <= 0) return false;
    r.invT = Math.max(r.invT, CFG.rankSafe);
    return true;
  }
  // 플레이어의 라운드 성적. nextFin이 먼저 올라가므로 결승선마다 한 번만 불린다
  record(f, pos, hurt, dead) {
    const pt = POINTS[pos - 1] || 0;
    this.score += pt; this.card.push({ round: f.idx + 1, pos, pt, hp: hurt ? -1 : 0, dead });
  }
  crossFinish(f, r, frac) {
    const pos = f.order.length + 1;
    r.nextFin = f.idx + 1; r.finishes++;
    // 생존 슬롯 = min(생존 순위, 이 결승선 참가자 수). 앞선 통과자가 슬롯을 다 채웠다면 이후 통과자는 탈락 확정
    const slots = Math.min(CFG.surviveRank, this.participants(f) + 1);
    const q = pos <= slots;
    const d0 = r.dur, exempt = !q && this.spare(r);
    if (r.isPlayer) this.record(f, pos, r.dur < d0, !q && !exempt);
    f.order.push({ id: r.id, name: r.name, hue: r.hue, t: +(this.time - this.dt * (1 - frac)).toFixed(4), isPlayer: r.isPlayer, q, exempt });
    if (r.brain && r.brain.hid && r.brain.hid.chase) this.stats.hiddenEnd(r, pos, q, this);
    if (q) { r.lockRank = pos; r.dur = Math.min(r.maxDur, r.dur + CFG.finishHeal); if (r.isPlayer) this.stats.finishesPassed++; }
    Bus.emit('finish', r, pos, q, f, exempt);
    if (!q && !exempt) this.eliminate(r, 'RANK', f.idx + 1);
  }
  checkResolve(f) {
    const total = this.participants(f);
    const slots = Math.min(CFG.surviveRank, total);
    if (slots <= 0 || f.order.length < slots) return;
    // 생존 인원이 다 찼다 → 아직 못 넘은 개체는 생존 순위 밖 확정 (현재 위치 순서)
    const rest = this.racers.filter(r => r.alive && r.nextFin === f.idx).sort((a, b) => b.x - a.x);
    const result = f.order.map((o, i) => ({ pos: i + 1, name: o.name, hue: o.hue, isPlayer: o.isPlayer, q: o.q, exempt: o.exempt }));
    rest.forEach((r, i) => {
      const pos = f.order.length + i + 1;
      const d0 = r.dur, exempt = this.spare(r);
      if (r.isPlayer) this.record(f, pos, r.dur < d0, !exempt);
      result.push({ pos, name: r.name, hue: r.hue, isPlayer: r.isPlayer, q: false, exempt, missM: +((f.x - r.x) / PX_PER_M).toFixed(1) });
      if (exempt) { r.nextFin = f.idx + 1; Bus.emit('finish', r, pos, false, f, true); }
      else { this.eliminate(r, 'RANK', f.idx + 1); Bus.emit('finish', r, pos, false, f, false); }
    });
    f.resolved = true; f.result = result; f.slots = slots;
    const p = this._player;
    if (p) {
      const mine = result.find(x => x.isPlayer);
      if (mine) this.stats.rounds.push({ round: f.idx + 1, pos: mine.pos, of: result.length, qualified: mine.q, exempt: !!mine.exempt, rank150: this.stats.rank150, missM: mine.missM, timeSec: +this.time.toFixed(1), dur: p.dur });
    }
    this.curFin = f.idx + 1;
    this.stats.rank150 = 0;
    for (const r of this.racers) r.lockRank = 0;
    this.refill(f.idx + 1);
    Bus.emit('roundEnd', f, result);
  }
  eliminate(r, reason, round, by) {
    if (!r.alive) return;
    if (r.brain && r.brain.hid && r.brain.hid.chase) this.stats.hiddenEnd(r, 0, false, this);
    const back = this.comesBack(r, reason);
    r.eliminate(reason); this.stats.itemOut(r); this.items.clear(r);
    // 사라진 상대에 대한 감정은 정리한다 (플레이어 기록은 결과 화면용으로 남김)
    if (!back) for (const o of this.racers) if (!o.isPlayer) o.mem.forget(r.id);
    this.stats.eliminations.push({ name: r.name, reason, by: by || null, role: r.role, round, t: +this.time.toFixed(1), isPlayer: r.isPlayer });
    if (r.isPlayer) { if (reason === 'BREAK') this.card.push({ round: r.nextFin + 1, crash: true, by, hp: -1 }); this.stats.elimCause = reason; this.stats.elimRound = round; this.phase = 'over'; this.overT = 0; Bus.emit('playerOut', r, reason); }
  }
  // 탈락한 만큼 새 경쟁자 보충 (가장 뒤에 있는 생존자 뒤쪽으로 진입)
  refill(nextFin) {
    const alive = this.racers.filter(r => r.alive);
    const need = CFG.racers - alive.length;
    if (need <= 0 || !alive.length) return;
    const tail = alive.reduce((a, b) => (a.x < b.x ? a : b)), p = this._player;
    // 다음 라운드 도전자는 화면 밖 뒤쪽에서 들어온다. 플레이어가 크게 앞서 있으면 그 뒤 45m부터 (맨 뒤 생존자 기준이면 영영 못 만난다)
    const base = CFG.aiModel !== 'LAB01' && CFG.rubber && p.alive ? Math.max(tail.x, p.x - 850) : tail.x;
    const v = Math.max(900, base === tail.x ? tail.vx : p.vx);
    const old = CFG.aiModel === 'LAB01', back = Object.values(this.roles.holder).filter(h => h && !h.alive && this.comesBack(h, h.outReason));
    for (let i = 0; i < need; i++) {
      const x = base - 500 - i * (old ? 260 : 260 + 340 * CFG.tailSpread) - this.rngAI.range(0, 200);
      const r = this.newAI(x, v * this.rngAI.range(1.0, 1.1), SPAWN_GHOST, nextFin, back[i]);
      r.y = this.world.terrain.heightAt(x) - R - 220; r.vy = 200; r.grounded = false; r.airTime = 0.01;
      r.spawnT = 0;
      Bus.emit('spawn', r);
    }
  }

  // ---------- 접촉 · CRASH ----------
  collide() {
    const list = this.racers.filter(r => r.alive);
    const D = 2 * R, D2 = D * D;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        const key = pairKey(a, b);
        // 빠른 리젝트: 이번 프레임 이동 구간이 x로 겹치지 않으면 접촉 없음
        const aL = Math.min(a.x0, a.x), aR = Math.max(a.x0, a.x), bL = Math.min(b.x0, b.x), bR = Math.max(b.x0, b.x);
        if (aR + D + CONTACT_EXIT < bL || bR + D + CONTACT_EXIT < aL) { this.contacts.delete(key); this.phased.delete(key); continue; }
        // 연속 충돌 판정: 프레임 시작→끝 상대 이동의 최근접 거리 (고속 관통 누락 방지)
        const dx0 = a.x0 - b.x0, dy0 = a.y0 - b.y0, dx1 = a.x - b.x, dy1 = a.y - b.y;
        const ex = dx1 - dx0, ey = dy1 - dy0, ee = ex * ex + ey * ey;
        let t = ee > 1e-9 ? -(dx0 * ex + dy0 * ey) / ee : 1;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const mx = dx0 + ex * t, my = dy0 + ey * t;
        const dmin2 = mx * mx + my * my;
        const touching = dmin2 < D2, near = dx1 * dx1 + dy1 * dy1 < D2;
        if ((touching || near) && (a.fx.stealth || b.fx.stealth)) this.phased.add(key); else if (!near) this.phased.delete(key);
        if (touching) {
          if (!this.contacts.has(key)) { this.contacts.set(key, this.time); this.onContact(a, b, t); }
        } else {
          if (dx1 * dx1 + dy1 * dy1 > (D + CONTACT_EXIT) * (D + CONTACT_EXIT)) this.contacts.delete(key);
          // 근접 통과: 이번 프레임에 앞뒤가 바뀌었는데 닿지는 않았다 (아슬아슬한 추월 · 점프로 넘기)
          if (dx0 * dx1 < 0 && dmin2 < NEAR_MISS * NEAR_MISS && (a.isPlayer || b.isPlayer) && !this.contacts.has(key)) {
            const passer = dx1 > 0 ? a : b, passed = passer === a ? b : a;
            Bus.emit('nearMiss', passer, passed, Math.sqrt(dmin2) - D, Math.abs(passer.vx - passed.vx) * KMH);
          }
        }
        if (CFG.body && near && !this.phased.has(key)) this.bodyContact(a, b);
      }
    }
  }

  // 몸싸움: CRASH가 아닌 접촉에서 겹친 두 구체를 떼어 놓고 접근 속도를 나눠 가진다.
  //  - 뒤에서 들이받은 쪽은 위로 튀어 '타고 넘는다' (속도 차이가 클수록 높이)
  //  - 진행 속도는 bodyKeep 아래로 떨어지지 않는다 (속도감 보존), 앞차는 뒤차의 원래 속도를 넘지 않는다
  //  - 출발/보충 보호 중, 탈선 중, 이미 탈락한 개체는 제외. AI끼리는 aiVsAi 설정을 따른다.
  bodyContact(a, b) {
    if (a.state !== 'race' || b.state !== 'race' || a.ghostT > 0 || b.ghostT > 0) return;
    if (!a.isPlayer && !b.isPlayer && !CFG.aiVsAi) return;
    const rear = a.x <= b.x ? a : b, front = rear === a ? b : a;
    let nx = front.x - rear.x, ny = front.y - rear.y, d = Math.hypot(nx, ny);
    const D = 2 * R;
    if (d >= D) return;
    if (d < 1e-3) { nx = 1; ny = 0; d = 1e-3; } else { nx /= d; ny /= d; }
    // 1) 위치 분리 (반씩)
    const sep = (D - d) * 0.5 + 0.05;
    rear.x -= nx * sep; rear.y -= ny * sep; front.x += nx * sep; front.y += ny * sep;
    // 2) 접근 중일 때만 속도 교환
    const rvn = (rear.vx - front.vx) * nx + (rear.vy - front.vy) * ny;
    if (rvn <= 0) return;
    const rvx0 = rear.vx, fvx0 = front.vx;
    const J = rvn * 0.5 * 1.3 * CFG.bodyPush;  // 반발계수 0.3
    rear.vx -= nx * J; rear.vy -= ny * J; front.vx += nx * J; front.vy += ny * J;
    // 3) 타고 넘기: 옆(앞뒤) 접촉이면 뒤차를 위로 띄운다. 위아래로 겹친 접촉(밟기)은 반발만.
    let pop = 0;
    if (Math.abs(ny) < 0.6 && CFG.bodyLift > 0) {
      pop = Math.min(760, CFG.bodyLift * (250 + 0.8 * rvn));
      rear.vy = Math.min(rear.vy, 0) - pop;
      if (pop > 140) { rear.grounded = false; rear.noSnapT = Math.max(rear.noSnapT, 0.18); rear.airTime = Math.max(rear.airTime, 0.01); }
    }
    // 4) 속도감 보존
    if (rvx0 > 0 && rear.vx < rvx0 * CFG.bodyKeep) rear.vx = rvx0 * CFG.bodyKeep;
    if (front.vx > Math.max(fvx0, rvx0)) front.vx = Math.max(fvx0, rvx0);
    if (fvx0 > 0 && front.vx < fvx0 * CFG.bodyKeep) front.vx = fvx0 * CFG.bodyKeep;
    // 5) 기록 · 연출 (같은 쌍에서 프레임마다 쏟아지지 않게 0.12초 간격, 강한 접촉은 즉시)
    const kmh = rvn * KMH, now = this.time;
    const pl = rear.isPlayer || front.isPlayer;
    if (rvn > 400 || now - Math.max(rear.bumpT, front.bumpT) > 0.12) {
      rear.bumpT = front.bumpT = now;
      this.stats.bump(pl, kmh, pop);
      const er = rear.mem.of(front, now), ef = front.mem.of(rear, now);
      er.bumps++; ef.bumps++; er.rivalry += 0.12; ef.rivalry += 0.12; ef.grudge += 0.06;
      for (const [me, o] of [[rear, front], [front, rear]]) { const it = me.brain && me.brain.intent; if (it && it.act === 'shove' && it.target === o && me.brain.fire) me.brain.fire(me, this, 1.2); }
      Bus.emit('bump', rear, front, kmh, pop, (rear.x + front.x) / 2, (rear.y + front.y) / 2, nx, ny);
    }
  }
  onContact(a, b, t) {
    const fast = paceOf(a) >= paceOf(b) ? a : b, slow = fast === a ? b : a;
    const dv = (paceOf(fast) - paceOf(slow)) * KMH;
    const aiOnly = !a.isPlayer && !b.isPlayer;
    if (aiOnly && !CFG.aiVsAi) { this.stats.contact(a, b, dv, 'pass'); return; }
    if (a.shielded || b.shielded) { this.stats.contact(a, b, dv, 'protected'); return; }
    // 은신: 서로 통과한다. 단, 은신한 쪽이 '앞에 있던' 상대를 들이받는 CRASH만 성립 (단방향)
    const ghost = fast.fx.stealth || slow.fx.stealth;
    if (ghost && (slow.fx.stealth || slow.x0 < fast.x0 || CFG.crashMode === 'OFF' || !this.canCrash(fast, slow))) { this.stats.contact(a, b, dv, 'pass'); return; }
    if (CFG.crashMode === 'OFF' || !this.canCrash(fast, slow)) { this.stats.contact(a, b, dv, 'pass'); Bus.emit('touch', fast, slow, dv); return; }
    if (this.items.guard(slow, fast, 'crash')) { this.stats.contact(a, b, dv, 'pass'); return; }
    this.stats.contact(a, b, dv, 'crash');
    this.stats.itemCrash(fast, slow, this.time);
    // CRASH: 빠른 쪽은 속도 그대로 관통, 느린 쪽은 내구도 −1 · 강한 감속 · 일시 탈선
    const cx = lerp(slow.x0, slow.x, t), cy = lerp(slow.y0, slow.y, t);
    const res = slow.takeHit(fast, CFG.endless && slow.isPlayer);
    this.items.onCrashed(slow);
    this.coins.steal(fast, slow, dv, res === 'break');
    if (fast.fx.stealth && CFG.stealthBreak) this.items.end(fast, 'stealth', 'attack');
    fast.s.crashWin++; fast.winFlash = 1;
    const es = slow.mem.of(fast, this.time), ef = fast.mem.of(slow, this.time);
    slow.hitAt = this.time;
    es.hitMe++; es.grudge += 1; es.rivalry += 0.3; ef.iHit++; ef.rivalry += 0.3;
    if (slow.isPlayer) this.playerHitT = this.time;
    if (res === 'break') this.eliminate(slow, 'BREAK', slow.nextFin + 1, fast.name);
    this.stats.crashEvent(this, fast, slow, dv, res);
    Bus.emit('crash', fast, slow, dv, res, cx, cy);
  }

  cleanup(minX) {
    const left = minX - 3000;
    for (let i = this.racers.length - 1; i >= 0; i--) {
      const r = this.racers[i];
      if (!r.alive && r.outT > 1.6 && !r.isPlayer) { this.outList.push(r); this.racers.splice(i, 1); }
    }
    if (this.outList.length > 40) this.outList.splice(0, this.outList.length - 40);
    this.world.pads = this.world.pads.filter(pd => pd.x2 > left);
    if (this.world.zones) { this.world.craters = this.world.craters.filter(c => c.x2 > left); while (this.world.zones.length > 2 && this.world.zones[1].x0 < left) this.world.zones.shift(); }
    { const i = this.coins.index(left); if (i > 60) this.coins.list.splice(0, i); }
    this.world.signs = this.world.signs.filter(s => s.x > left);
    this.world.finishes = this.world.finishes.filter(f => !f.resolved || f.x > left);
    this.world.terrain.trim(left - 2000);
    if (this.sides.size > 400) { const on = new Set(this.racers.filter(r => r.alive).map(r => r.id)); for (const k of this.sides.keys()) if (!on.has(Math.floor(k / 100000)) || !on.has(k % 100000)) this.sides.delete(k); }
    // 끝난 접촉 기록 정리
    if (this.contacts.size > 200) this.contacts.clear();
  }
}
// 통계 훅은 한 번만 등록하고 현재 레이스로 보낸다 (재시작해도 핸들러가 쌓이지 않음)
Race.current = null;
Bus.on('land', (r, q) => { if (Race.current) Race.current.stats.landing(r, q); });
Bus.on('nearMiss', () => { if (Race.current) Race.current.stats.body.nearMiss++; });
Bus.on('jump', r => { const R0 = Race.current; if (R0) { if (r.isPlayer) R0.stats.jumps++; else R0.stats.aiJumps++; } });
LAB.Race = Race;
