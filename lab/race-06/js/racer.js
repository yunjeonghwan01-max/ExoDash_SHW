'use strict';
// =====================================================================
//  Jelly: 쫀득한 구체 외곽선 (전시판 그대로)
// =====================================================================
class Jelly {
  constructor(n = 20) {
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
        const along = c * vc + sn * vs;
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

// =====================================================================
//  Racer: 플레이어와 AI가 똑같이 쓰는 주행 물리 · 착지 판정 · 점프 · CRASH 상태
//  입력은 holding / jumpReq 두 개뿐. 누가 넣었는지(사람/AI)는 물리가 모른다.
// =====================================================================
let RACER_ID = 0;
const BRAKE_T = 0.3;  // 감속 발판: 이 시간에 걸쳐 cityBrake 만큼 느려진다
const HIST_N = 24;   // AI의 반응 지연용 과거 모습 (60fps 기준 0.4초)
class Racer {
  constructor(o) {
    this.id = ++RACER_ID;
    this.name = o.name; this.hue = o.hue; this.isPlayer = !!o.isPlayer;
    this.brain = o.brain || null;           // AI 두뇌 (플레이어는 null)
    this.role = null;                       // RIVAL / JOKER / HIDDEN (역할은 개체와 별개로 옮겨 다닌다)
    this.x = o.x; this.y = o.y; this.vx = o.vx || 0; this.vy = 0;
    this.x0 = this.x; this.y0 = this.y;
    this.grounded = true; this.airTime = 0; this.nx = 0; this.ny = -1; this.tx = 1; this.ty = 0;
    this.rot = 0; this.spin = 0; this.charge = 0; this.airHeld = false; this.releaseT = -1; this.noSnapT = 0;
    this.holding = false; this.jumpReq = 0; this.jumpCd = 0; this.manualAir = false;
    this.coyote = 0; this.braking = false;  // 조작(control.js): 늦은 점프 허용 시간 · 수동 감속 중. AI는 쓰지 않는다
    this.streak = 0;
    this.maxDur = o.maxDur; this.dur = o.maxDur;
    this.state = 'race';                    // race | derail | recover | out
    this.invT = 0;                          // CRASH 무적 (맞지도 때리지도 못함)
    this.ghostT = o.ghostT || 0;            // 출발·진입 보호 (반투명, 접촉 무시)
    this.boostT = 0;                        // ⚡ 강화 상태 (PERFECT · BOOST 패드 직후)
    this.derailT = 0; this.recoverT = 0; this.preCrashV = 0;
    this.bag = []; this.cast = null; this.fx = {}; this.itemThrust = 1; // 아이템 (items.js)
    this.guardBy = 0; this.guardT = -9; this.slowBy = 0; this.slowAt = -99; this.hitAt = -99; this.safeT = -99; // hitAt: 아이템 · CRASH에 마지막으로 맞은 시각
    this.slip = 0; this.slipT = 0; this.bumpT = -9; // 슬립스트림(0~1) · 마지막 몸싸움 시각
    this.thrustMul = 1; this.dragMul = 1; this.rubberMistake = 0;   // 경쟁 유지 보정 / 역할용
    this.env = Object.assign({}, ENV0);     // 지금 있는 곳의 물리 (biome.js)
    this.brakeT = 0; this.superAir = false; // 감속 발판을 밟은 뒤 · 분화구 슈퍼점프 중
    this.coins = CFG.coinStart; this.coinGot = 0; this.coinStole = 0; this.coinLost = 0; this.coinMul = 1;
    this.nextFin = o.nextFin || 0;          // 다음에 통과해야 할 결승선 번호
    this.finishes = 0;                      // 통과한 결승선 수
    this.lockRank = 0;                      // 방금 통과한 결승선의 확정 순위 (해당 라운드가 정리될 때까지 표시)
    this.rank = 0;
    this.outT = 0; this.outReason = null;
    this.spawnT = 0;                        // 진입 연출용
    this.hitFlash = 0; this.winFlash = 0; this.eyeHappy = 0;
    this.lastLandQ = null; this.landT = 0;
    this.jelly = new Jelly(20);
    this.trail = [];
    this.hist = []; this.histI = 0;         // 최근 겉모습 기록 (AI 관찰용)
    this.mem = new Memory();                // 이번 판의 상대별 기억 (플레이어도 결과 화면용으로 기록)
    this.pred = null;
    // 통계용
    this.s = { perfect: 0, great: 0, late: 0, early: 0, normal: 0, judged: 0, jumps: 0, crashWin: 0, crashLose: 0, maxV: 0 };
  }
  get alive() { return this.state !== 'out'; }
  get speed() { return Math.hypot(this.vx, this.vy); }
  get kmh() { return this.speed * KMH; }
  // 접촉 판정에서 빠지는 상태 (출발 보호 · 탈선 · 무적)
  get shielded() { return this.ghostT > 0 || this.invT > 0 || this.state !== 'race'; }

  forwardDir() {
    if (this.grounded) return { x: this.tx, y: this.ty };
    const a = clamp(Math.atan2(this.vy, Math.max(this.vx, 1)), -0.6, 0.6);
    return { x: Math.cos(a), y: Math.sin(a) };
  }

  step(dt, world) {
    if (this.state === 'out') { this.outT += dt; return; }
    if (this.noSnapT > 0) this.noSnapT -= dt;
    if (this.jumpCd > 0) this.jumpCd -= dt;
    if (this.invT > 0) this.invT -= dt;
    if (this.ghostT > 0) this.ghostT -= dt;
    if (this.boostT > 0) this.boostT -= dt;
    if (this.eyeHappy > 0) this.eyeHappy -= dt;
    this.spawnT += dt;
    if (this.jumpReq > 0) this.jumpReq -= dt;

    if (this.state === 'derail') {
      this.derailT -= dt;
      if (this.derailT <= 0) { this.state = 'recover'; this.recoverT = 0.7; }
    } else if (this.state === 'recover') {
      this.recoverT -= dt;
      if (this.recoverT <= 0 || this.speed >= this.preCrashV * CFG.recoverFrac) this.state = 'race';
    }
    if (world.env) world.env.at(this.x, this.env);
    if (this.superAir) {                      // 슈퍼점프: 체공 내내, 착지하고도 잠시 ⚡
      if (this.state !== 'race' || this.fx.stun) this.superAir = false;
      else if (this.grounded) { this.superAir = false; this.boostT = Math.max(this.boostT, CFG.boostT); } else this.boostT = Math.max(this.boostT, 0.3);
    }
    if (this.brakeT > 0) this.brakeT -= dt;
    const control = this.state === 'race';
    const holding = control && this.holding;

    this.x0 = this.x; this.y0 = this.y;       // 점프의 미세 이동도 결승선·접촉 판정에 포함되도록 먼저 기록
    // 수동 점프 (지상에서만, 쿨다운). 입력은 짧게 버퍼링되어 착지 직전에 눌러도 들어간다
    if (control && this.jumpReq > 0 && CFG.manualJump && (this.grounded || this.airTime < this.coyote && this.noSnapT <= 0) && this.jumpCd <= 0) { const c = CFG.gimVolcano && craterAt(world, this.x); if (c) this.craterJump(c); else this.doJump(); }

    const n = clamp(Math.ceil(this.speed * dt / (R * 0.35)), 2, 16);
    const h = dt / n;
    for (let i = 0; i < n; i++) this.substep(h, holding, world.terrain);

    const sp = this.speed;
    if (this.grounded) this.spin = (this.vx * this.tx + this.vy * this.ty) / R;
    else if (holding && this.airTime > 0.08) this.spin += 30 * dt;
    else if (this.state === 'derail') this.spin += 18 * dt;
    this.rot += this.spin * dt;
    if (sp > this.s.maxV) this.s.maxV = sp;

    // 패드 (개체마다 한 번씩)
    for (const pd of world.pads) {
      if (pd.used.has(this.id) || this.x < pd.x1 - R || this.x > pd.x2 + R) continue;
      if (world.terrain.heightAt(this.x) - (this.y + R) > 16) continue;
      pd.used.add(this.id);
      this.applyPad(pd);
    }
    this.pred = (!this.grounded && this.airTime > 0.05) ? this.predictLanding(world.terrain, holding && this.airTime > 0.08 ? 1.3 : 1) : null;
    this.histI = (this.histI + 1) % HIST_N;
    const hs = this.hist[this.histI] || (this.hist[this.histI] = {});
    hs.x = this.x; hs.y = this.y; hs.vx = this.vx; hs.vy = this.vy; hs.air = !this.grounded; hs.boost = this.boostT;
    this.trail.push(this.x, this.y);
    if (this.trail.length > (this.isPlayer ? 60 : 36)) this.trail.splice(0, 2);
  }

  doJump() {
    const J = CFG.jumpPower;
    this.vx += this.nx * J; this.vy += this.ny * J;
    this.grounded = false; this.noSnapT = 0.22; this.airTime = 0.01;
    this.x += this.nx * 3; this.y += this.ny * 3;
    this.jumpCd = CFG.jumpCd; this.jumpReq = 0; this.manualAir = true;
    this.resetAir();
    this.s.jumps++;
    this.jelly.impulse(this.nx, this.ny, 4);
    Bus.emit('jump', this);
  }

  // 분화구 위에서 '직접' 점프했을 때만 온다. 붉은 곳 = 슈퍼점프, 검은 곳 = 폭발
  craterJump(c) {
    this.doJump();
    if (c.hot) { this.vy = Math.min(this.vy, -CFG.volPow); this.vx += CFG.volFwd; this.manualAir = false; this.superAir = true; this.boostT = Math.max(this.boostT, 0.3); }
    else {
      this.vx *= 1 - CFG.volSlow; this.vy = -380; this.boostT = 0; this.streak = 0; this.hitFlash = 1; this.jelly.poke(9);
      if (CFG.volStun > 0) this.fx.stun = { t: 0, T: CFG.volStun };
    }
    Bus.emit('crater', this, c);
  }

  // 직접 점프한 동안의 공중 추진 (저중력 · 화산)
  airPush() { return this.manualAir && this.state === 'race' && !this.fx.stun ? CFG.thrust * this.thrustMul * this.itemThrust * this.coinMul * this.env.air : 0; }

  substep(h, holding, T) {
    const E = this.env;
    let g = G * (this.fx.stun ? Math.max(1, E.g) : E.g);   // 스턴 중에는 저중력이어도 보통 속도로 떨어진다
    if (!this.grounded && this.airTime > 0.08) {
      if (holding) { g *= 1.3; this.airHeld = true; this.charge = Math.min(1.5, this.charge + h); this.releaseT = -1; }
      else if (this.airHeld) { if (this.releaseT < 0) this.releaseT = 0; this.releaseT += h; }
    }
    let ax = 0, ay = g;
    const sp = Math.hypot(this.vx, this.vy);
    if (this.grounded) {
      const gT = g * this.ty;
      if (holding) {
        let th = CFG.thrust * this.thrustMul * this.itemThrust * E.th * this.coinMul;
        th += Math.max(0, -gT) * 0.85; // 오르막 보조
        ax += this.tx * th; ay += this.ty * th;
      } else if (sp > 5) { ax -= this.vx / sp * ROLL * E.roll; ay -= this.vy / sp * ROLL * E.roll; }
      if (this.braking) { ax -= this.vx / sp * CFG.brakePow; ay -= this.vy / sp * CFG.brakePow; }
      ax -= this.nx * 600 * E.grip; ay -= this.ny * 600 * E.grip; // 접지력
      if (E.lift && this.vx * this.tx + this.vy * this.ty < E.lift) { ax += this.tx * 5200; ay += this.ty * 5200; } // SKY 상승: 누구나 끝까지 올라간다
    }
    else ax += this.airPush();
    // 탈선 복귀: 정상 궤도로 돌아오며 속도 회복
    if (this.state === 'recover' && sp < this.preCrashV * CFG.recoverFrac) {
      const f = this.forwardDir(); ax += f.x * 3200; ay += f.y * 3200;
    }
    const k = DRAG * this.dragMul * (this.grounded ? E.dr : 0.45 * E.ad) * (1 - this.slip * (CFG.slip ? CFG.slipStr : 0));
    ax -= this.vx * sp * k; ay -= this.vy * sp * k;
    this.vx += ax * h; this.vy += ay * h;
    if (this.brakeT > 0) { const b = Math.pow(1 - CFG.cityBrake, h / BRAKE_T); this.vx *= b; this.vy *= b; }
    const s2 = Math.hypot(this.vx, this.vy);
    if (s2 > MAX_SPEED) { this.vx *= MAX_SPEED / s2; this.vy *= MAX_SPEED / s2; }
    this.x += this.vx * h; this.y += this.vy * h;

    // 지형 충돌
    const hgt = T.heightAt(this.x);
    let hit = false, nx = 0, ny = -1;
    if (this.y > hgt) {
      const s = T.slopeAt(this.x), L = Math.hypot(1, s);
      nx = s / L; ny = -1 / L;
      const push = (this.y - hgt) / L + R;
      this.x += nx * push; this.y += ny * push; hit = true;
    } else {
      const snap = this.grounded && this.noSnapT <= 0 ? 3.5 * E.grip + 7 * E.stick : 0;
      const c = T.closest(this.x, this.y, R + snap + 4);
      if (c.d < R + snap) {
        nx = c.nx; ny = c.ny;
        const push = R - c.d;
        this.x += nx * push; this.y += ny * push; hit = true;
      }
    }
    if (hit) {
      const vn = this.vx * nx + this.vy * ny;
      const wasAir = !this.grounded, airT = this.airTime;
      if (vn < 0) {
        const before = Math.hypot(this.vx, this.vy);
        this.vx -= vn * nx; this.vy -= vn * ny;
        if (wasAir && airT > 0.1) this.onLanding(-vn, nx, ny, airT, holding);
        else {
          const after = Math.hypot(this.vx, this.vy);
          // 전진할 때만 보존한다. 뒤로 밀릴 때도 보존하면 가속력과 평형을 이뤄 영원히 뒤로 굴러갔다 (LAB 01 버그)
          if (after > 1 && this.vy * nx - this.vx * ny > 0) { const k2 = (after + (before - after) * 0.96) / after; this.vx *= k2; this.vy *= k2; }
        }
      }
      // 지면 밀착: 볼록한 곳에서도 속도를 잃지 않고 지형을 따라 꺾인다
      else if (E.stick && !wasAir && this.noSnapT <= 0) { const v = Math.hypot(this.vx, this.vy), d = this.vy * nx - this.vx * ny >= 0 ? 1 : -1; this.vx = -ny * v * d; this.vy = nx * v * d; }
      if (ny < -0.35) { this.grounded = true; this.nx = nx; this.ny = ny; this.tx = -ny; this.ty = nx; this.airTime = 0; }
      else { this.grounded = false; this.airTime += h; }
    } else { this.grounded = false; this.airTime += h; }
  }

  resetAir() { this.airHeld = false; this.charge = 0; this.releaseT = -1; }

  // 착지 판정 — 전시판과 같은 PERFECT/GREAT 규칙. 즉사 대신 감속 페널티.
  onLanding(impact, nx, ny, airT, holding) {
    this.jelly.impulse(nx, ny, Math.min(7, impact / 220));
    const manual = this.manualAir; this.manualAir = false;
    if (airT < MIN_AIR || this.state !== 'race' || this.fx.stun) { this.resetAir(); return; }
    const tx = -ny, ty = nx;
    if (this.vx * tx + this.vy * ty > 0) { const add = impact * 0.22; this.vx += tx * add; this.vy += ty * add; }
    let q = 'normal';
    const pw = CFG.perfectWin;
    if (this.airHeld) {
      if (holding) q = 'late';
      else if (this.releaseT >= 0 && this.releaseT <= pw) q = 'perfect';
      else if (this.releaseT >= 0 && this.releaseT <= pw * 2.1) q = 'great';
      else q = 'early';
    }
    // 수동 점프의 짧은 체공은 보상을 줄인다 (점프 연타가 최적 전략이 되지 않게)
    const rewardMul = CFG.perfectMul * (manual && airT < BIG_AIR ? CFG.jumpLandMul : 1);
    let lost = 0;
    if (q === 'perfect') {
      this.streak++;
      const boost = (380 + this.charge * 420 + Math.min(this.streak, 8) * 45) * rewardMul;
      this.vx += tx * boost; this.vy += ty * boost;
      if (rewardMul > 0.3) this.boostT = Math.max(this.boostT, CFG.boostT);
      this.eyeHappy = 0.8;
    } else if (q === 'great') {
      this.streak = 0;
      const b = 190 * rewardMul; this.vx += tx * b; this.vy += ty * b;
    } else {
      this.streak = 0;
      if (airT >= BIG_AIR && (q === 'late' || q === 'early')) {
        lost = q === 'late' ? CFG.failPenalty : CFG.failPenalty * 0.6;
        this.vx *= 1 - lost; this.vy *= 1 - lost;
        this.jelly.poke(q === 'late' ? 9 : 6);
      }
    }
    this.s[q]++;
    if (this.airHeld) this.s.judged++;
    this.lastLandQ = q; this.landT = 0;
    Bus.emit('land', this, q, { airT, impact, manual, lost, cx: this.x - nx * R, cy: this.y - ny * R, nx, ny });
    this.resetAir();
  }

  applyPad(pd) {
    const f = this.forwardDir();
    if (pd.type === 'slow') { if (!CFG.gimCity || this.vx < 1100) return; this.brakeT = BRAKE_T; this.boostT = 0; this.streak = 0; }
    else if (pd.type === 'speed') {
      this.vx += f.x * 800; this.vy += f.y * 800;
      this.boostT = Math.max(this.boostT, CFG.boostT);
    } else if (pd.type === 'jump') {
      this.vx = Math.max(this.vx, 1150); this.vy = -JUMP_VY;
      this.grounded = false; this.noSnapT = 0.25; this.y -= 6; this.airTime = 0.01; this.manualAir = false;
      this.jelly.impulse(0, -1, 6);
    }
    Bus.emit('pad', this, pd);
  }

  // 지금 놓으면 언제 어디에 착지하나 (gMul: 누르고 있으면 1.3배 중력)
  predictLanding(T, gMul = 1) {
    let x = this.x, y = this.y, vx = this.vx, vy = this.vy;
    const g0 = G * gMul, h = 1 / 60, kd = DRAG * this.dragMul * 0.45 * this.env.ad, push = this.airPush();
    for (let t = 0; t < 4; t += h) {
      const sp = Math.hypot(vx, vy), g = T.env ? g0 * T.env.g(x) : g0;
      vx += (push - vx * sp * kd) * h;
      vy += (g - vy * sp * kd) * h;
      x += vx * h; y += vy * h;
      if (y + R * 0.95 >= T.heightAt(x)) return { t, x, y };
    }
    return null;
  }

  // ---- CRASH ----
  takeHit(attacker, endless) {
    this.preCrashV = Math.max(this.speed, 200); this.preCrashVx = Math.max(this.vx, 0);
    if (!(endless && this.dur <= 1)) this.dur--;
    this.s.crashLose++;
    this.hitFlash = 1;
    if (this.dur <= 0) return 'break'; // 탈락 처리는 Race.eliminate 가 (통계·게임오버 포함)
    this.state = 'derail'; this.derailT = CFG.derailT; this.invT = CFG.invulnT;
    this.vx *= 1 - CFG.crashDecel; this.vy *= 1 - CFG.crashDecel;
    this.vy = Math.min(this.vy, 0) - 650;                 // 궤도 밖으로 튕겨 나간다
    this.vx = Math.max(this.vx, 60);
    this.grounded = false; this.noSnapT = 0.3; this.airTime = 0.01; this.manualAir = false;
    this.boostT = 0; this.streak = 0; this.holding = false;
    this.resetAir();
    this.jelly.impulse(attacker.x < this.x ? -1 : 1, 0, 9); this.jelly.poke(10);
    return 'crash';
  }
  eliminate(reason) {
    if (this.state === 'out') return;
    this.state = 'out'; this.outReason = reason; this.outT = 0;
    this.holding = false;
  }
}
LAB.Racer = Racer; LAB.Jelly = Jelly;
