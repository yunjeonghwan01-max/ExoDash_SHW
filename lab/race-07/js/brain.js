'use strict';
// =====================================================================
//  LAB 02 AI — 개체(Racer) · 성향(PERSONAS) · 역할(RoleSystem)이 서로 독립이다.
//   think() = 전술(무엇을 노리나, 이따금 결정) + 주행(가속·점프·착지, 매 프레임)
//   입력은 여전히 holding / jumpReq 뿐. 물리·판정은 플레이어와 완전히 같다.
//   남을 볼 때는 seen()만 쓴다: 반응 지연만큼 과거의 '겉모습'(위치·속도·⚡)이고, 상대 입력/계획은 읽지 않는다.
// =====================================================================
const LV_AVG = [50, 25, 15, 10];
const ROLE_W = { NORMAL: [60, 20, 10, 10], RIVAL: [35, 30, 25, 10], JOKER: [15, 45, 20, 20], HIDDEN: [60, 20, 20, 0] };
const ROUND_W = [[75, 20, 5, 0], [60, 25, 10, 5], [50, 25, 15, 10], [45, 25, 20, 10], [35, 30, 20, 15]];
const ROUND_SKILL = [-0.4, -0.18, -0.05, 0.03, 0.1];
// 개체별 실력 층: 한 판에 강자·중간·약자가 섞여 어떤 실력의 플레이어에게도 상대가 생긴다
const STRENGTH_BAG = [0.55, -0.6, 0.15, -0.95, 0.9, -0.3, -0.75, 0.35];
const M = PX_PER_M;

// ---------- 기억: 개체가 이번 판에서 겪은 일. 시간이 지나면 감정은 식고, 횟수는 남는다 ----------
class Memory {
  constructor() { this.m = new Map(); }
  of(o, t) {
    let e = this.m.get(o.id);
    if (!e) this.m.set(o.id, e = { id: o.id, name: o.name, hue: o.hue, grudge: 0, rivalry: 0, t, iPassed: 0, passedMe: 0, bumps: 0, iHit: 0, hitMe: 0 });
    const dt = t - e.t;
    if (dt > 0) { e.grudge *= Math.pow(0.5, dt / 20); e.rivalry *= Math.pow(0.5, dt / 30); e.t = t; }
    return e;
  }
  get passes() { let n = 0; for (const e of this.m.values()) n = Math.max(n, e.iPassed + e.passedMe); return n; }
  forget(id) { this.m.delete(id); }
  // 이번 판에서 가장 많이 부딪치고 다툰 상대
  top() { let b = null, s = 0; for (const e of this.m.values()) { const v = Memory.weight(e); if (v > s) { s = v; b = e; } } return b; }
  static weight(e) { return e.iPassed + e.passedMe + e.bumps * 0.5 + (e.iHit + e.hitMe) * 2; }
}

// 점프했을 때와 그냥 달렸을 때를 미리 계산해 비교한다 (사람이 지형을 보고 '여기서 뛰면 이득'이라 느끼는 것)
function simJump(r, T, charge) {
  let x = r.x + r.nx * 3, y = r.y + r.ny * 3, vx = r.vx + r.nx * CFG.jumpPower, vy = r.vy + r.ny * CFG.jumpPower, top = y;
  const h = 1 / 60, g0 = G * (charge ? 1.3 : 1), push = CFG.thrust * r.thrustMul * r.coinMul * r.env.air;
  for (let t = h; t < 2.6; t += h) {
    const k = Math.hypot(vx, vy) * DRAG * 0.45 * r.env.ad, g = T.env ? g0 * T.env.g(x) : g0;
    vx += (push - vx * k) * h; vy += (g - vy * k) * h; x += vx * h; y += vy * h;
    if (y < top) top = y;
    if (y + R * 0.95 >= T.heightAt(x)) {
      const s = T.slopeAt(x), L = Math.hypot(1, s), vt = (vx + vy * s) / L, vn = (vy - vx * s) / L;
      return { t, x, y, v: vt + Math.max(0, vn) * 0.22, vx: (vt + Math.max(0, vn) * 0.22) / L, vt };
    }
  }
  return null;
}
function simGround(r, T, time) {
  let x = r.x, v = Math.max(1, r.vx * r.tx + r.vy * r.ty);
  const h = 1 / 30;
  for (let t = 0; t < time; t += h) {
    const s = T.slopeAt(x), L = Math.hypot(1, s), ty = s / L;
    v += (CFG.thrust * r.thrustMul * r.env.th * r.coinMul + G * r.env.g * (ty > 0 ? ty : ty * 0.15) - DRAG * r.env.dr * v * v) * h; x += v / L * h;
  }
  return { x, v };
}

class Brain2 extends AIBrain {
  constructor(rng, persona, seed2, strength) {
    super(rng, persona);
    this.r2 = mulberry32(seed2);             // LAB 01 AI의 난수 순서를 건드리지 않도록 별도 난수
    this.strength = strength;
    this.slot = strength * 22 + this.r2.range(-4, 4); // 플레이어 기준 편안한 위치(m). 개체마다 달라 동시에 늦추지 않는다
    this.risk = 0.3;
    this.intent = null; this.decideT = this.r2.range(1.2, 3);
    this.evalT = 0; this.sk = 0.5; this.chain = 0;
    this.phase = this.r2.range(0, TAU); this.hid = null; this.coastT = 0; this.rolePow = 0;
  }
  think(r, race, dt) {
    if (CFG.aiModel === 'LAB01') { super.think(r, race, dt); return; }
    if (this.startDelay > 0) { this.startDelay -= dt; r.holding = false; this.mode = 'start'; return; }
    this.sk = this.skill2(r, race);
    this.tactics(r, race, dt);
    if (r.grounded) this.ground(r, race, dt); else this.air(r, race);
  }

  // ---------- 주행 능력 ----------
  skill2(r, race) {
    const rd = CFG.roundRamp ? ROUND_SKILL[Math.min(race.curFin, 4)] : 0;
    this.effort = this.pace(r, race);
    const hunt = this.intent && this.intent.lv === 4 && this.intent.act !== 'dodge' ? 0.12 : 0;   // 벼르던 상대가 앞에 있으면 평소보다 집중한다
    return clamp(CFG.aiSkill + this.p.skill + this.strength * 0.28 + this.indiv * 0.5 + rd + this.mods.skill + this.effort + hunt, 0, 1);
  }
  // 경쟁 유지 보정: 자기 자리보다 처지면 더 집중하고, 크게 앞서면 여유를 부린다.
  // 결승선 앞 120~270m에서 서서히 꺼진다 → 마지막 승부는 각자의 실력
  pace(r, race) {
    if (!CFG.rubber || !race.player.alive || race.phase !== 'run') return 0;
    const gap = (r.x - race.paceX) / M, d = this.slot + this.mods.slot - gap;
    // 추격 강도는 플레이어의 최근 주행 수준에 맞춘다: 초보 뒤에서는 느긋하게, 숙련자 뒤에서는 전력으로
    const push = d > 0 ? lerp(0.15, 1.15, race.paceLv) : lerp(1.3, 1, race.paceLv);
    return clamp(d / (d > 0 ? 40 : 55), -1, 1) * CFG.rubberStr * 1.2 * push * race.paceFade(r);
  }
  // 반응 지연이 걸린 관찰
  seen(o, r) {
    const d = clamp(Math.round((this.p.react + 0.12 * (1 - this.sk)) * CFG.aiReact * 60), 1, HIST_N - 1);
    const s = o.hist[(o.histI - d + HIST_N * 2) % HIST_N] || o;
    return { o, x: s.x + s.vx * d / 60, vx: s.vx, y: s.y, vy: s.vy, air: s.air, boost: s.boost, gap: s.x + s.vx * d / 60 - r.x };
  }

  ground(r, race, dt) {
    const rng = this.r2, sk = this.sk;
    this.plan = null;
    this.lapseCd -= dt;
    if (this.lapseT > 0) { this.lapseT -= dt; r.holding = false; this.mode = 'lapse'; return; }
    if (this.lapseCd <= 0) {
      // 서툰 개체일수록 사람 초보처럼 버튼을 자주, 오래 놓친다
      this.lapseCd = rng.range(1.6, 4) * lerp(0.7, 2, sk);
      if (rng() < 1.3 * this.mistakeK(r) * (1 - sk) * (1 - sk)) { this.lapseT = rng.range(0.25, 0.8) * lerp(1.3, 0.6, sk); return; }
    }
    if (this.coastT > 0) { this.coastT -= dt; r.holding = false; this.mode = 'block'; }
    else { r.holding = true; this.mode = 'run'; }
    if (!CFG.manualJump || !CFG.aiJump || r.jumpCd > 0 || r.jumpReq > 0 || r.state !== 'race') return;
    const bio = BiomeAI.ground(this, r, race);
    if (bio) { if (bio === 2) this.jump(r, 'gimmick'); return; }
    if (this.intent && this.maneuver(r, race)) return;
    if (this.cleanPass(r, race)) return;
    this.hopCd -= dt;
    if (this.hopCd > 0 || (this.intent && this.intent.act !== 'pass' && this.intent.act !== 'drive' && Math.abs(this.intent.target.x - r.x) < 18 * M)) return;
    this.hopCd = lerp(0.7, 0.12, sk);
    // 순수 주행용 점프: 뛰는 쪽이 이득이라고 (부정확하게) 판단될 때만
    if (rng() > lerp(0.1, 0.95, sk) * (0.65 + 0.35 * this.p.jumpy)) return;
    // 리듬 타기: PERFECT가 이어지는 동안은 짧은 점프를 연달아 쓴다 (숙련자의 주법). 길이는 실력·성향에 따라 끊긴다
    const flow = r.vx > 1300 && this.chain > 0;
    const j = this.valueJump(r, race);
    if (!j || j.value + rng.gauss() * 160 * (1 - sk) < lerp(120, 10, sk) - 60 * this.risk - (flow ? 420 * sk : 0)) return;
    this.jump(r, 'hop');
    if (flow) { this.chain--; this.hopCd = 0.02; }
    else { this.chain = Math.round(rng.range(2, 14) * sk * sk * sk * (0.6 + 0.6 * this.p.jumpy)); this.hopCd = rng.range(0.05, 0.9) * lerp(1.8, 0.4, sk) / (0.6 + this.p.jumpy); }
  }
  // 평범한 추월: 느린 앞차를 들이받지 않고 뛰어넘는다. 공격적인 성향일수록 그냥 밀고 지나간다
  cleanPass(r, race) {
    for (const o of race.racers) {
      if (o === r || !o.alive || o.shielded || (!CFG.aiVsAi && !o.isPlayer)) continue;
      const s = this.seen(o, r), dv = r.vx - s.vx;
      if (s.gap < 2 * R || dv < 150 || Math.abs(s.y - r.y) > 90) continue;
      const tc = (s.gap - 2 * R) / dv;
      if (tc < 0.1 || tc > 0.4 || (this.overId === o.id && race.time - this.overT < 3)) continue;
      this.overId = o.id; this.overT = race.time;
      if (this.r2() < 0.95 - 0.8 * this.p.aggro * CFG.aggr) { this.jump(r, 'over'); return true; }
    }
    return false;
  }
  valueJump(r, race) {
    const T = race.world.terrain, j = simJump(r, T, true);
    if (!j || j.t < MIN_AIR) return null;
    const g = simGround(r, T, j.t), pp = this.pPerfect();
    const mul = CFG.perfectMul * (j.t < BIG_AIR ? CFG.jumpLandMul : 1);
    const bonus = pp * (380 + j.t * 0.8 * 420 + Math.min(r.streak, 8) * 45) * mul;
    const loss = j.t >= BIG_AIR ? (1 - pp) * CFG.failPenalty * 0.5 * j.vt * (1.3 - this.risk) : 0;
    j.after = j.v + bonus;
    j.value = j.after - loss - g.v + (j.x - g.x) * 0.8 + BiomeAI.jumpValue(r, race, j);
    return j;
  }
  jump(r, mode) { r.jumpReq = 0.1; this.mode = mode; }
  acc() { return clamp(this.sk + CFG.aiPerfect, 0, 1); }
  pPerfect() { return lerp(0.25, 0.93, this.acc()); }
  mistakeK(r) { return CFG.aiMistake * this.p.mistake * this.mods.mistake * (0.8 + 0.5 * this.risk) * (1 + r.rubberMistake); }

  air(r, race) {
    const rng = this.r2, sk = this.sk, acc = this.acc();
    if (r.airTime < 0.06) { r.holding = false; return; }
    if (!this.plan) {
      const p0 = r.predictLanding(race.world.terrain, 1.3), total = r.airTime + (p0 ? p0.t : 2), k = this.mistakeK(r);
      const attack = this.intent && this.intent.act === 'strike';
      const go = total > MIN_AIR + 0.12 && (attack || rng() < clamp(lerp(this.p.commit, 1, sk * sk * 0.9) + this.risk * 0.1, 0, 1) * lerp(0.35, 1, sk));
      let target = 0.095 + rng.gauss() * lerp(0.17, 0.035, acc), late = !go && rng() < lerp(0.75, 0, Math.min(1, sk * 1.5)) * Math.min(1, k); // 서툰 개체는 버튼을 떼는 걸 잊는다
      if (go && rng() < (0.22 - 0.19 * sk) * k) { if (rng() < 0.5) late = true; else target = rng.range(0.45, 0.8); }
      this.plan = { go, late, target: clamp(target, -0.05, 1) };
    }
    const pl = this.plan;
    if (pl.late) { r.holding = true; this.mode = 'late!'; return; }
    if (!pl.go) { r.holding = false; this.mode = 'glide'; return; }
    r.holding = !r.pred || r.pred.t > pl.target;
    this.mode = r.holding ? 'charge' : 'release';
  }

  // ---------- 전술: 기회가 생겼을 때만 한 번 고르고, 끝날 때까지 밀고 간다 ----------
  tactics(r, race, dt) {
    const it = this.intent;
    this.risk = this.riskNow(r, race);
    if (it) {
      it.t += dt;
      const o = it.target;
      const gone = o && (!o.alive || o.state === 'derail' || Math.abs(o.x - r.x) > 70 * M);
      if (gone || it.t > it.dur || r.state !== 'race' || (it.done && it.t > it.done)) this.endIntent(r, race);
      return;
    }
    this.decideT -= dt;
    if (r.state !== 'race' || r.ghostT > 0) return;
    // 상황 변화: 뒤에서 위험한 개체가 붙으면 바로 다시 생각한다
    const th = this.threat(r, race);
    if (th && th.o.id !== this.lastThreat) { this.lastThreat = th.o.id; this.decideT = Math.min(this.decideT, 0); }
    if (!th) this.lastThreat = 0;
    if (this.decideT > 0) return;
    this.decide(r, race, th);
  }
  riskNow(r, race) {
    let k = (this.p.risk + (r.role === 'JOKER' ? 0.35 : r.role === 'RIVAL' ? 0.1 : 0) * this.rolePow) * CFG.riskMul;
    const f = race.sprint(r);          // 결승 직전: 지킬 것인가, 걸 것인가
    if (f) k += f.safe ? -0.3 : f.out ? 0.4 : 0.05;
    if (this.hid && this.hid.chase) k += 0.25;
    return clamp(k, 0, 1);
  }
  weights(r, race) {
    const base = CFG.roles ? ROLE_W[r.role || 'NORMAL'] : LV_AVG, rd = CFG.roundRamp ? ROUND_W[Math.min(race.curFin, 4)] : LV_AVG;
    const w = [CFG.lv1, CFG.lv2, CFG.lv3, CFG.lv4].map((c, i) => base[i] * c / LV_AVG[i] * rd[i] / LV_AVG[i]);
    const ag = 0.75 + 0.55 * this.p.aggro;
    w[1] *= ag; w[2] *= ag * CFG.predict; w[3] = CFG.memory ? w[3] * CFG.memStr : 0;
    const f = race.sprint(r);
    if (f && f.safe) { w[1] *= 0.4; w[2] *= 0.6; w[3] *= 0.3; } else if (f && f.out) { w[0] *= 0.5; }
    if (this.hid && this.hid.chase) w[0] *= 0.6;
    if (this.effort > 0.25) w[0] *= 2.5;               // 많이 처졌으면 싸움보다 주행
    return w;
  }
  decide(r, race, th) {
    // 판단할 상대가 아무도 없으면 기회가 아니다 (그냥 달린다)
    if (!th && !race.racers.some(o => o !== r && o.alive && o.x - r.x > -6 * M && o.x - r.x < 45 * M)) { this.decideT = 0.4; return; }
    const rng = this.r2, w = this.weights(r, race);
    let x = rng() * (w[0] + w[1] + w[2] + w[3]), lv = 1;
    for (let i = 0; i < 4; i++) { x -= w[i]; if (x <= 0) { lv = i + 1; break; } }
    const opts = lv === 1 ? [] : this.options(r, race, lv, th);
    let tot = 0; for (const o of opts) tot += o.w;
    let y = rng() * tot, sel = null;
    for (const o of opts) { y -= o.w; if (y <= 0) { sel = o; break; } }
    this.intent = sel ? Object.assign({ lv, want: lv, t: 0, dur: lv === 4 ? 8 : 4, fired: false, done: 0 }, sel)
      : { lv: 1, want: lv, act: 'drive', t: 0, dur: rng.range(1.6, 3.2), fired: true, target: null, done: 0 };
    race.stats.aiSelect(r, this.intent);
  }
  endIntent(r, race) {
    race.stats.aiExec(r, this.intent);
    this.decideT = this.intent.act === 'drive' ? 0 : this.r2.range(0.4, 1.6); this.intent = null; this.coastT = 0;
  }
  fire(r, race, keep = 0) {
    const it = this.intent;
    if (!it.fired) { it.fired = true; race.stats.aiFire(r, it, race); }
    it.done = it.t + keep;
  }

  // 뒤에서 나를 부술 수 있는 속도로 오는 개체
  threat(r, race) {
    let best = null;
    for (const o of race.racers) {
      if (o === r || !o.alive || o.shielded || o.x >= r.x || r.x - o.x > 30 * M || (!CFG.aiVsAi && !o.isPlayer)) continue;
      const s = this.seen(o, r), closing = s.vx - r.vx;
      if (closing < 60 || !race.canCrash({ vx: s.vx, boostT: s.boost }, r)) continue;
      const tc = (-s.gap - 2 * R) / closing;
      if (tc > 0 && tc < 0.9 && (!best || tc < best.tc)) best = { o, tc };
    }
    return best;
  }
  canTarget(o, r, race) {
    if (!o.alive || o === r || o.shielded || (!CFG.aiVsAi && !o.isPlayer)) return false;
    return !o.isPlayer || race.playerOpen(r);   // 플레이어에게 여럿이 동시에 달려들지 않는다
  }
  options(r, race, lv, th) {
    const out = [], ag = CFG.aggr * (0.4 + this.p.aggro + (r.role === 'JOKER' ? 0.6 : 0)), ev = 0.4 + this.p.evade;
    if (th) {
      if (lv < 4) out.push({ act: 'dodge', target: th.o, w: 3 * ev });
      else if (this.mem(r, race, th.o).grudge > 0.2) out.push({ act: 'dodge', target: th.o, w: 4, why: 'guard' }); // 전에 당한 상대는 미리 경계
    }
    for (const o of race.racers) {
      if (o === r || !o.alive) continue;
      const s = this.seen(o, r), g = s.gap / M;
      if (g < -6 || g > (lv === 4 ? 55 : 32) || Math.abs(s.vx - r.vx) > 1500) continue;
      const near = 1 - Math.abs(g) / (lv === 4 ? 80 : 40);
      // 역할별 관심 대상
      let like = 1;
      if (r.role === 'RIVAL' && o.isPlayer) like = 3;
      if (r.role === 'JOKER') like = race.crowdAt(o) >= 2 ? 2.5 : 1;
      if (lv === 4) {
        const e = this.mem(r, race, o);
        if (e.grudge > 0.25 && g > 1 && this.canTarget(o, r, race)) out.push({ act: 'strike', target: o, w: 6 * e.grudge * CFG.aggr * near, why: 'revenge' });
        if (e.rivalry > 0.5 && g > 1) out.push({ act: 'pass', target: o, w: 1.5 * e.rivalry * near, why: 'duel' });
        if (e.bumps >= 2 && e.rivalry > 0.3 && CFG.body && Math.abs(g) < 7 && this.canTarget(o, r, race)) out.push({ act: 'shove', target: o, w: e.rivalry * CFG.aggr, why: 'feud' });
        continue;
      }
      if (g > 2 && this.canTarget(o, r, race) && CFG.crashMode !== 'OFF') out.push({ act: 'strike', target: o, w: 2 * ag * like * near });
      if (g > 1 && g < 20) out.push({ act: 'pass', target: o, w: 1.1 * like * near });
      if (lv === 2 && CFG.body && Math.abs(g) < 7 && this.canTarget(o, r, race)) out.push({ act: 'shove', target: o, w: 1.1 * ag * like });
    }
    return out;
  }
  mem(r, race, o) { return r.mem.of(o, race.time); }

  // 지상에서, 점프할 수 있을 때 호출. true면 이번 프레임 점프 판단을 끝낸다
  maneuver(r, race) {
    const it = this.intent, o = it.target, rng = this.r2;
    if (it.act === 'drive') return false;
    const s = this.seen(o, r), g = s.gap, dv = r.vx - s.vx, smart = it.lv >= 3;
    if (it.act === 'dodge') {
      const closing = -dv, tc = closing > 20 ? (-g - 2 * R) / closing : 9;
      if (g > R || tc > 2) { it.done = it.t; return true; }
      // LV2: 감으로 / LV3+: 부딪힐 순간 충분히 떠 있을 시각에 맞춰
      const at = smart ? 0.3 : 0.18 + this.p.react;
      if (tc < at + 0.08) { if (rng() < lerp(0.5, 1, this.sk)) { this.jump(r, 'dodge'); this.fire(r, race, 0.8); } else it.done = it.t; }
      return true;
    }
    if (it.act === 'strike') {
      if (g < -R) { it.done = it.t; return true; }
      if (g > 22 * M && !it.jumped) return false;
      if (it.jumped) return true;                                  // 착지 후 그대로 밀고 들어간다
      const tc = dv > 40 ? (g - 2 * R) / dv : 99;
      if (race.canCrash(r, { vx: s.vx }) && tc < 1.2 && !s.air) { this.mode = 'ram'; this.fire(r, race, tc + 0.4); it.jumped = true; return true; }
      const j = this.nextEval(r, race);
      if (!j) return true;
      if (smart) {
        // 예측: 착지 시점의 상대 위치(공중이면 착지 지점까지 포물선, 지상이면 현재 속도 + 어림 오차)
        const err = rng.gauss() * 45 * (1.3 - this.sk), ox = s.x + s.vx * j.t + err, after = { vx: j.vx + (j.after - j.v), boostT: 1 };
        const gl = ox - j.x, need = (gl - 2 * R) / Math.max(1, after.vx - s.vx);
        const pWin = this.pPerfect() * (s.boost > 0.8 ? 0.6 : 1);
        if (gl > -R && race.canCrash(after, { vx: s.vx - 120 * this.risk }) && need < CFG.boostT && pWin > 0.65 - 0.5 * this.risk) { it.jumped = true; this.jump(r, 'strike'); this.fire(r, race, j.t + 1.5); }
      } else if (g > 2.5 * M && g < 22 * M && dv > -420) { it.jumped = true; this.jump(r, 'strike'); this.fire(r, race, j.t + 1.5); }
      return true;
    }
    if (it.act === 'pass') {
      if (g < -2 * R) { it.done = it.t; return true; }
      if (g > 9 * M) return false;                                 // 멀면 평소처럼 달리며 붙는다 (슬립스트림)
      const j = this.nextEval(r, race);
      if (j && j.x > s.x + s.vx * j.t + (smart ? 2 * R : 0) && (!smart || j.value > -150)) { this.jump(r, 'pass'); this.fire(r, race, 1); }
      return true;
    }
    if (it.act === 'shove') {                                      // 붙어서 밀기: 앞이면 그대로 들이받고, 바로 뒤면 잠깐 힘을 빼 막아선다
      if (g < -R && g > -6 * M && dv < 150 && !it.eased) { it.eased = true; this.coastT = rng.range(0.15, 0.35); }
      return true;
    }
    return false;
  }
  nextEval(r, race) { if (race.time < this.evalT) return null; this.evalT = race.time + 0.1; return this.valueJump(r, race); }
}

// =====================================================================
//  역할: 개체의 이름·색·성향·기억과 별개로 옮겨 다니는 행동 전략.
//  넘겨받아도 위치·속도·내구도는 그대로이고, 효과는 4초에 걸쳐 서서히 켜진다.
// =====================================================================
const ROLE_PICK = {
  // 플레이어와 실제로 다퉈 온 개체 우선
  RIVAL(r, race) { const p = race.player, g = Math.abs(r.x - p.x) / M; return g > 90 ? -1 : 1 + p.mem.of(r, race.time).rivalry * 2 + r.brain.strength - g / 60; },
  JOKER(r, race) { return Math.abs(r.x - race.player.x) > 120 * M ? -1 : r.brain.p.aggro + r.brain.p.risk + 0.2; },
  HIDDEN(r, race) { const g = (race.player.x - r.x) / M; return g < -15 || g > 90 ? -1 : 1 + r.brain.p.commit + r.brain.strength * 0.5 - Math.abs(g - 20) / 60; },
};
const ROLE_COL = { RIVAL: '#ff3b5c', JOKER: '#b6ff2b', HIDDEN: '#7a5cff' };
class RoleSystem2 {
  constructor(seed) { this.holder = { RIVAL: null, JOKER: null, HIDDEN: null }; this.wait = { RIVAL: 0, JOKER: 0, HIDDEN: 0 }; this.log = []; this.rng = mulberry32(seed ^ 0x2f6e2b1); }
  enabled(k) { return CFG.roles && CFG['role' + k[0] + k.slice(1).toLowerCase()]; }
  drop(k, reason, race) {
    const h = this.holder[k]; if (!h) return;
    this.log.push({ t: +race.time.toFixed(1), role: k, from: h.name, reason });
    h.role = null; if (h.brain) { h.brain.hid = null; h.brain.rolePow = 0; }
    this.holder[k] = null; this.wait[k] = race.time + (reason === 'off' ? 0 : this.rng.range(2, 5));
  }
  update(race) {
    const ais = race.racers.filter(r => r.alive && !r.isPlayer && r.brain && r.brain.mods);
    for (const r of ais) { const m = r.brain.mods; m.skill = 0; m.mistake = 1; m.thrust = 1; const k = r.rank - CFG.surviveRank; m.slot = k > 0 && CFG.tailSpread > 0 ? -r.brain.slot - (32 + 35 * (k - 1)) * CFG.tailSpread : 0; } // 하위권은 순위마다 35m씩 벌어진다 (역할 개체는 아래에서 자기 자리로)
    const max = ais.length ? Math.max(1, Math.round(ais.length * 3 / 7)) : 0;
    let n = 0;
    for (const k of ['RIVAL', 'JOKER', 'HIDDEN']) {
      let h = this.holder[k];
      if (h && !h.alive) { this.drop(k, h.outReason, race); h = null; }
      if (h && !this.enabled(k)) { this.drop(k, 'off', race); h = null; }
      if (!h && this.enabled(k) && n < max && race.time >= this.wait[k] && race.player.alive) {
        let best = 0;
        for (const r of ais) { if (r.role || r.ghostT > 0 && race.time > 5) continue; const s = ROLE_PICK[k](r, race); if (s > best) { best = s; h = r; } }
        if (h) {
          h.role = k; this.holder[k] = h; h.brain.roleT = race.time;
          this.log.push({ t: +race.time.toFixed(1), role: k, to: h.name });
          Bus.emit('role', h, k);
        }
      }
      if (h) { n++; h.brain.rolePow = clamp((race.time - h.brain.roleT) / 4, 0, 1); this.tune(k, h, race); }
    }
  }
  tune(k, r, race) {
    const b = r.brain, m = b.mods, w = b.rolePow, p = race.player;
    if (CFG.aiModel === 'LAB01') { ROLE_DEFS[k].tune(r, race); return; }
    if (k === 'RIVAL') {
      // 플레이어 앞뒤를 오가는 자리를 노린다. 최근에 추월당했으면 한동안 더 집중한다
      const hot = r.mem.of(p, race.time), chase = race.time - (b.passedT || -99) < 6 ? 0.1 : 0;
      m.slot = (-b.slot + 3 + 11 * Math.sin(race.time / 6 + b.phase)) * w;
      m.skill = (0.14 + chase + Math.min(0.06, hot.rivalry * 0.03)) * w; m.mistake = lerp(1, 0.75, w);
    } else if (k === 'JOKER') {
      const riv = this.holder.RIVAL, mid = riv && riv.alive ? (riv.x - p.x) / M / 2 : 0;
      m.slot = (-b.slot + clamp(mid, -15, 15) - 5) * w; m.skill = 0.08 * w; m.mistake = lerp(1, 1.45, w);
    } else {
      const f = race.finishFor(r), left = f ? (f.x - r.x) / M : 1e9;
      if (!b.hid || b.hid.round !== r.nextFin) b.hid = { round: r.nextFin, on: this.rng() < CFG.hiddenChance * (CFG.roundRamp && r.nextFin === 0 ? 0.5 : 1), at: CFG.roundLen * CFG.hiddenAt * this.rng.range(0.7, 1.35), chase: false };
      const H = b.hid, gap = (p.x - r.x) / M;
      // 따라잡을 수 있는 거리일 때만 시작한다
      if (H.on && !H.chase && left < H.at && left > 60 && gap > 2 && gap < left * 0.22) { H.chase = true; race.stats.hiddenStart(r, race, left, gap); }
      if (H.chase) { m.slot = (-b.slot + 30) * w; m.skill = (r.fx.nitro ? 0.1 : 0.3) * w; /* 니트로와 겹치는 동안은 추격 집중을 낮춘다 */ m.mistake = lerp(1, 0.5, w); }
      else { m.slot = (-b.slot - 18) * w; m.skill = -0.05 * w; }
    }
  }
}
LAB.Brain2 = Brain2; LAB.Memory = Memory; LAB.RoleSystem2 = RoleSystem2;
