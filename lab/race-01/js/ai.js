'use strict';
// =====================================================================
//  AI 경쟁자
//  - 플레이어와 같은 Racer 물리를 쓰고, 입력(holding / jumpReq)만 결정한다.
//  - 개체마다 성향(persona) + 개인 편차로 착지 정확도 · 반응 · 실수 · 점프 습관이 다르다.
// =====================================================================
const AI_NAMES = ['VOLT', 'NOVA', 'RAZOR', 'BLITZ', 'KOMET', 'PULSE', 'ECHO', 'FANG', 'ORBIT', 'SPARK', 'VEGA', 'TURBO',
  'NEON', 'HEX', 'JINX', 'DRIFT', 'ZEPH', 'ONYX', 'RUSH', 'FLUX', 'MOCHI', 'KITE', 'BOLT', 'ARC', 'DASH', 'IRIS', 'LUX', 'MAKO'];
// 플레이어(분홍 322)와 겹치지 않게 고른 색상환
const AI_HUES = [200, 48, 140, 268, 12, 178, 95, 232, 30, 160, 292, 65, 215, 120, 250, 0];

const PERSONAS = {
  //            정확도±   반응(s)   실수×   PERFECT 시도  점프 습관  회피   공격
  steady:  { label: '안정형', skill: 0.05, react: 0.10, mistake: 0.8, commit: 0.75, jumpy: 0.15, evade: 0.35, aggro: 0.2 },
  aggro:   { label: '공격형', skill: 0.0, react: 0.08, mistake: 1.1, commit: 0.95, jumpy: 0.25, evade: 0.1, aggro: 0.9 },
  evasive: { label: '회피형', skill: 0.0, react: 0.07, mistake: 1.0, commit: 0.6, jumpy: 0.3, evade: 0.85, aggro: 0.1 },
  jumper:  { label: '점프형', skill: -0.05, react: 0.12, mistake: 1.2, commit: 0.85, jumpy: 1.0, evade: 0.4, aggro: 0.4 },
  gambler: { label: '도박형', skill: -0.1, react: 0.10, mistake: 1.6, commit: 1.0, jumpy: 0.5, evade: 0.2, aggro: 0.6 },
};
const PERSONA_BAG = ['steady', 'aggro', 'evasive', 'jumper', 'gambler', 'steady', 'aggro', 'evasive'];

class AIBrain {
  constructor(rng, persona) {
    this.rng = rng;
    this.persona = persona;
    this.p = PERSONAS[persona];
    this.indiv = rng.range(-0.12, 0.12);          // 개인 실력 편차
    this.startDelay = rng.range(0.0, 0.32) + this.p.react; // 출발 반응
    this.lapseT = 0; this.lapseCd = rng.range(2, 6);
    this.plan = null;      // 이번 점프의 착지 계획
    this.evadeFrom = new Set();
    this.hopCd = rng.range(1, 4);
    this.mode = '';        // 디버그 표시용
    this.mods = { skill: 0, mistake: 1, thrust: 1 }; // 역할 시스템이 덮어쓴다
  }
  skill() { return clamp(CFG.aiSkill + this.p.skill + this.indiv + this.mods.skill, 0, 1); }

  think(r, race, dt) {
    const rng = this.rng, sk = this.skill();
    const mistakeK = CFG.aiMistake * this.p.mistake * this.mods.mistake * (1 + r.rubberMistake);
    if (this.startDelay > 0) { this.startDelay -= dt; r.holding = false; this.mode = 'start'; return; }

    if (r.grounded) {
      this.plan = null;
      // 가끔 가속을 놓친다 (실수)
      this.lapseCd -= dt;
      if (this.lapseT > 0) { this.lapseT -= dt; r.holding = false; this.mode = 'lapse'; }
      else {
        r.holding = true; this.mode = 'run';
        if (this.lapseCd <= 0) {
          this.lapseCd = rng.range(2.5, 7);
          if (rng() < 0.22 * mistakeK * (1.2 - sk)) this.lapseT = rng.range(0.15, 0.5);
        }
      }
      this.jumpLogic(r, race, dt, sk);
      return;
    }

    // ---- 공중: 착지 타이밍 ----
    if (r.airTime < 0.06) { r.holding = false; return; }
    if (!this.plan) {
      const p0 = r.predictLanding(race.world.terrain, 1.3);
      const total = r.airTime + (p0 ? p0.t : 2);
      const sigma = lerp(0.17, 0.035, sk);
      const goPerfect = total > MIN_AIR + 0.12 && rng() < this.p.commit * lerp(0.55, 1, sk);
      let target = 0.085 + rng.gauss() * sigma;
      let mistake = null;
      if (goPerfect && rng() < (0.24 - 0.18 * sk) * mistakeK) {
        mistake = rng() < 0.45 ? 'late' : 'early';
        if (mistake === 'early') target = rng.range(0.45, 0.8);
      }
      this.plan = { goPerfect, target: clamp(target, -0.05, 1), mistake, react: rng.range(0, 0.05) * (1.2 - sk) };
    }
    const pl = this.plan;
    if (!pl.goPerfect) { r.holding = false; this.mode = 'glide'; return; }
    if (pl.mistake === 'late') { r.holding = true; this.mode = 'late!'; return; }
    const pr = r.pred;
    if (!pr) { r.holding = true; return; }
    // 반응 지연만큼 늦게 판단한다
    r.holding = pr.t - pl.react > pl.target;
    this.mode = r.holding ? 'charge' : 'release';
  }

  jumpLogic(r, race, dt, sk) {
    if (!CFG.manualJump || !CFG.aiJump || r.jumpCd > 0 || r.state !== 'race') return;
    const rng = this.rng;
    // 1) 회피: 뒤에서 나를 부술 수 있는 속도로 다가오는 개체를 뛰어넘는다
    for (const o of race.racers) {
      if (o === r || !o.alive || o.shielded || r.ghostT > 0) continue;
      if (!CFG.aiVsAi && !o.isPlayer) continue;
      const gap = r.x - o.x, closing = o.vx - r.vx;
      if (gap <= 0 || gap > 900 || closing < 60 || !race.canCrash(o, r)) continue;
      const tc = (gap - 2 * R) / closing;
      if (tc > 0.42 || tc < 0.05) continue;
      if (this.evadeFrom.has(o.id)) continue;
      this.evadeFrom.add(o.id);
      if (this.evadeFrom.size > 24) this.evadeFrom.clear();
      if (rng() < this.p.evade * lerp(0.4, 1, sk)) { r.jumpReq = 0.1 + this.p.react * 0.3; this.mode = 'evade'; return; }
    }
    // 2) 궤도 변경: 언덕 꼭대기 · 경사 시작점에서 뛰어 체공을 만든다 (점프형은 자주)
    this.hopCd -= dt;
    if (this.hopCd <= 0) {
      this.hopCd = rng.range(0.6, 2.2);
      const T = race.world.terrain, ahead = r.x + clamp(r.vx * 0.12, 60, 300);
      const crest = T.slopeAt(ahead) - T.slopeAt(r.x) > 0.25;  // 앞이 갑자기 내리막
      const p = this.p.jumpy * (crest ? 0.9 : 0.12);
      if (rng() < p) { r.jumpReq = 0.08; this.mode = 'hop'; }
    }
  }
}

// =====================================================================
//  역할 시스템 (실험) — 역할은 개체의 외형·정체성과 독립. 탈락하면 다른 개체에게 넘어간다.
//  넘겨받을 때 위치 · 속도는 절대 바꾸지 않는다 (두뇌 성향 보정만).
// =====================================================================
const ROLE_DEFS = {
  RIVAL: { col: '#ff3b5c', desc: '플레이어와 계속 순위를 다투는 경쟁자',
    pick(race, cands) { const p = race.player; return cands.sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0]; },
    tune(r, race) { r.brain.mods.skill = 0.15; r.brain.mods.mistake = 0.7; } },
  JOKER: { col: '#b6ff2b', desc: '플레이어와 라이벌 사이 경쟁에 개입하는 변수',
    pick(race, cands) { return cands.find(c => c.brain.persona === 'aggro' || c.brain.persona === 'gambler') || cands[0]; },
    tune(r, race) { r.brain.mods.skill = 0.05; r.brain.mods.mistake = 1.3; } },
  HIDDEN: { col: '#7a5cff', desc: '평범하게 달리다 결승선 직전에 추격',
    pick(race, cands) { return cands[cands.length - 1]; },
    tune(r, race) {
      const f = race.finishFor(r), left = f ? (f.x - r.x) / PX_PER_M : 9999;
      const late = left < CFG.roundLen * 0.22;
      r.brain.mods.skill = late ? 0.35 : -0.15; r.brain.mods.mistake = late ? 0.2 : 1.2;
      r.brain.mods.thrust = late ? 1.1 : 0.97;
    } },
};
class RoleSystem {
  constructor() { this.holder = { RIVAL: null, JOKER: null, HIDDEN: null }; this.log = []; }
  update(race) {
    const ais = race.racers.filter(r => r.alive && !r.isPlayer && r.brain && r.brain.mods);
    for (const r of ais) { r.brain.mods.skill = 0; r.brain.mods.mistake = 1; r.brain.mods.thrust = 1; }
    if (!CFG.roles) { for (const k in this.holder) { if (this.holder[k]) this.holder[k].role = null; this.holder[k] = null; } return; }
    for (const k of Object.keys(ROLE_DEFS)) {
      let h = this.holder[k];
      if (h && !h.alive) { this.log.push({ t: race.time, role: k, from: h.name, reason: 'out' }); h.role = null; h = this.holder[k] = null; }
      if (!h) {
        const cands = ais.filter(r => !r.role);
        if (!cands.length) continue;
        h = ROLE_DEFS[k].pick(race, cands);
        if (!h) continue;
        h.role = k; this.holder[k] = h;
        this.log.push({ t: race.time, role: k, to: h.name });
        Bus.emit('role', h, k);
      }
      ROLE_DEFS[k].tune(h, race);
    }
  }
}
LAB.AIBrain = AIBrain; LAB.PERSONAS = PERSONAS; LAB.RoleSystem = RoleSystem; LAB.ROLE_DEFS = ROLE_DEFS;
