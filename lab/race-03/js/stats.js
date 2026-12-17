'use strict';
// =====================================================================
//  실험 데이터 수집 — 플레이 중에는 조용히 모으고, 통계 화면 · 결과 화면 · JSON 복사로 꺼낸다.
// =====================================================================
const DV_BUCKETS = [0, 20, 40, 60, 80, 100, 130, 160, 200, 1e9]; // km/h
const HISTORY_KEY = LS_PREFIX + 'history.v1';

const pct = a => { const n = a.reduce((s, v) => s + v, 0) || 1; return a.map(v => Math.round(v / n * 100)); };
class Stats {
  constructor() {
    this.t = 0; this.runT = 0;
    this.speedInt = 0; this.maxKmh = 0;
    this.rankInt = 0; this.rankChanges = 0; this.lastRank = 0;
    this.overtakes = 0; this.overtaken = 0; this.sides = new Map();
    this.contacts = { all: 0, player: 0, protected: 0, pass: 0, crash: 0 };
    this.dvAll = new Array(DV_BUCKETS.length - 1).fill(0);
    this.dvPlayer = new Array(DV_BUCKETS.length - 1).fill(0);
    this.dvCrash = new Array(DV_BUCKETS.length - 1).fill(0);
    this.crash = { win: 0, lose: 0, aiVsAi: 0, all: 0, breaksAll: 0, playerBreak: 0, chainHits: 0 };
    this.crashLog = [];            // 플레이어 관련 CRASH 상세 (최근 40개)
    this.pendingLoss = [];         // 피격 후 손실 거리 · 순위 하락 측정 중
    this.lossDist = []; this.rankDrop = [];
    this.lastHitEnd = -99;
    this.nearInt = 0; this.spreadInt = 0; this.spreadMax = 0;
    this.land = { perfect: 0, great: 0, late: 0, early: 0, normal: 0, judged: 0 };
    this.aiLand = { perfect: 0, judged: 0 };
    this.jumps = 0; this.aiJumps = 0;
    this.body = { bumps: 0, playerBumps: 0, playerPops: 0, maxBumpKmh: 0, nearMiss: 0, playerSlipSec: 0 };
    this.rounds = [];              // 결승선마다 플레이어 결과
    this.eliminations = [];        // 모든 탈락 (원인별)
    this.elimCause = null; this.elimRound = 0;
    this.finishesPassed = 0;
    this.frameMs = []; this.slowFrames = 0;
    // LAB 02: 경쟁 성립 · AI 행동 · CRASH 이후
    this.soloSec = 0; this.aloneSec = 0; this.nearestInt = 0; this.rankSec = {}; this.rank150 = 0;
    this.ai = { sel: [0, 0, 0, 0], plan: [0, 0, 0, 0], exec: [0, 0, 0, 0], roles: {}, joker: 0, mem: 0, hits: 0, revengeHits: 0, atPlayer: 0, atAI: 0, hidden: [] };
    this.item = { cubes: 0, used: {}, hits: { missile: 0, sound: 0 }, hitMe: 0, blocks: 0, crashWith: { nitro: 0, missile: 0, stealth: 0 } }; // LAB 03 아이템 (플레이어 기준)
    this.rejoin = { hits: 0, back: 0 }; this.rejoinT = 0;
  }
  // want = 처음 고른 수준, lv = 실제로 할 수 있어서 시작한 수준, exec = 정말로 행동까지 이어진 수준 (아니면 그냥 달린 것 = LV.1)
  aiSelect(r, it) { this.ai.sel[it.want - 1]++; this.ai.plan[it.lv - 1]++; }
  aiExec(r, it) { this.ai.exec[(it.fired ? it.lv : 1) - 1]++; }
  aiFire(r, it, race) {
    const k = r.role || 'NORMAL', o = this.ai.roles[k] || (this.ai.roles[k] = {}), a = it.why || it.act;
    o[a] = (o[a] || 0) + 1;
    if (it.lv === 4) this.ai.mem++;
    if (it.act === 'strike' || it.act === 'shove') { if (it.target.isPlayer) this.ai.atPlayer++; else this.ai.atAI++; if (k === 'JOKER' && race.crowdAt(it.target) >= 2) this.ai.joker++; }
  }
  itemUse(r, id) { if (r.isPlayer) this.item.used[id] = (this.item.used[id] || 0) + 1; }
  itemHit(owner, o, id) { if (owner.isPlayer) this.item.hits[id]++; if (o.isPlayer) this.item.hitMe++; }
  // 아이템이 CRASH로 이어졌나: 니트로/은신 중 공격, 내 미사일에 느려진 상대를 2.5초 안에 공격
  itemCrash(w, l, t) { if (!w.isPlayer) return; const c = this.item.crashWith; if (w.fx.nitro) c.nitro++; if (w.fx.stealth) c.stealth++; if (l.slowBy === w.id && t - l.slowAt < 2.5) c.missile++; }
  hiddenStart(r, race, left, gap) { this.ai.hidden.push({ round: r.nextFin + 1, name: r.name, leftM: Math.round(left), behindM: Math.round(gap), fromRank: r.rank, pos: null }); }
  hiddenEnd(r, pos, q) { const h = this.ai.hidden.findLast(x => x.name === r.name && x.pos === null); if (h) { h.pos = pos || 'OUT'; h.survived = q; } }
  bucket(arr, kmh) { for (let i = 0; i < DV_BUCKETS.length - 1; i++) if (kmh < DV_BUCKETS[i + 1]) { arr[i]++; return; } }

  // 매 프레임 (레이스 진행 중에만)
  sample(race, dt) {
    const p = race.player;
    this.t += dt;
    if (!p || !p.alive) return;
    this.runT += dt;
    if (p.slip > 0.15) this.body.playerSlipSec += dt;
    const k = p.kmh;
    this.speedInt += k * dt; if (k > this.maxKmh) this.maxKmh = k;
    this.rankInt += p.rank * dt;
    if (this.lastRank && p.rank !== this.lastRank) this.rankChanges++;
    this.lastRank = p.rank;
    let near = 0, lo = 1e18, hi = -1e18, nearest = 1e9;
    for (const o of race.racers) {
      if (!o.alive) continue;
      if (o.x < lo) lo = o.x; if (o.x > hi) hi = o.x;
      if (o === p) continue;
      nearest = Math.min(nearest, Math.abs(o.x - p.x) / PX_PER_M);
      if (Math.abs(o.x - p.x) < 30 * PX_PER_M) near++;
      // 추월: 2R 이상 앞뒤가 바뀌었을 때만 (나란히 달릴 때 흔들림 무시)
      if (race.time < 3) continue;
      const dx = p.x - o.x, prev = this.sides.get(o.id);
      const side = dx > 2 * R ? 1 : dx < -2 * R ? -1 : 0;
      if (side !== 0) {
        if (prev === -1 && side === 1) this.overtakes++;
        else if (prev === 1 && side === -1) this.overtaken++;
        this.sides.set(o.id, side);
      }
    }
    this.nearInt += near * dt;
    if (nearest > 30) { this.aloneSec += dt; if (p.rank === 1) this.soloSec += dt; }
    this.nearestInt += Math.min(nearest, 300) * dt; this.rankSec[p.rank] = (this.rankSec[p.rank] || 0) + dt;
    if (!this.rank150 && !p.lockRank && race.finLeft(p) < 150) this.rank150 = p.rank;
    if (this.rejoinT > 0 && p.state === 'race') { this.rejoinT -= dt; if (nearest < 12) { this.rejoin.back++; this.rejoinT = 0; } }
    const spread = (hi - lo) / PX_PER_M;
    this.spreadInt += spread * dt; if (spread > this.spreadMax) this.spreadMax = spread;
    // 피격 후 손실 거리: 피격 직전 속도로 계속 달렸다면 갔을 거리 − 실제 이동 거리
    for (let i = this.pendingLoss.length - 1; i >= 0; i--) {
      const L = this.pendingLoss[i];
      L.lost += Math.max(0, L.v0 - p.vx) * dt;
      L.t += dt;
      if (L.t >= L.dur) {
        this.lossDist.push(L.lost / PX_PER_M);
        this.rankDrop.push(p.rank - L.rank0);
        this.pendingLoss.splice(i, 1);
      }
    }
  }
  frame(ms) { this.frameMs.push(ms); if (this.frameMs.length > 600) this.frameMs.shift(); if (ms > 34) this.slowFrames++; }

  contact(a, b, dvKmh, result) {
    const pl = a.isPlayer || b.isPlayer;
    this.contacts.all++; if (pl) this.contacts.player++;
    this.contacts[result]++;
    this.bucket(this.dvAll, dvKmh); if (pl) this.bucket(this.dvPlayer, dvKmh);
    if (result === 'crash') this.bucket(this.dvCrash, dvKmh);
  }
  bump(pl, kmh, pop) {
    this.body.bumps++;
    if (pl) { this.body.playerBumps++; if (pop > 300) this.body.playerPops++; this.body.maxBumpKmh = Math.max(this.body.maxBumpKmh, Math.round(kmh)); }
  }
  crashEvent(race, w, l, dvKmh, res) {
    this.crash.all++;
    const it = w.brain && w.brain.intent;
    if (it && it.target === l && (it.act === 'strike' || it.act === 'shove')) { this.ai.hits++; if (it.lv === 4) this.ai.revengeHits++; }  // 노린 상대를 실제로 부딪침
    if (!w.isPlayer && !l.isPlayer) this.crash.aiVsAi++;
    if (res === 'break') this.crash.breaksAll++;
    if (w.isPlayer) this.crash.win++;
    if (l.isPlayer) {
      this.crash.lose++; this.rejoin.hits++; this.rejoinT = 8;
      if (res === 'break') this.crash.playerBreak++;
      // 연속 피격: 직전 무적이 끝난 뒤 3초 안에 또 맞음
      if (race.time - this.lastHitEnd < 3) this.crash.chainHits++;
      this.lastHitEnd = race.time + CFG.invulnT;
      if (res !== 'break') this.pendingLoss.push({ v0: l.preCrashVx, lost: 0, t: 0, dur: CFG.invulnT, rank0: l.rank });
    }
    if (w.isPlayer || l.isPlayer) {
      this.crashLog.push({ t: +race.time.toFixed(2), win: w.isPlayer, vs: w.isPlayer ? l.name : w.name, dvKmh: Math.round(dvKmh), res, mode: CFG.crashMode, boosted: w.boostT > 0 });
      if (this.crashLog.length > 40) this.crashLog.shift();
    }
  }
  landing(r, q) {
    if (r.isPlayer) { this.land[q]++; if (q !== 'normal') this.land.judged++; }
    else { if (q === 'perfect') this.aiLand.perfect++; if (q !== 'normal') this.aiLand.judged++; }
  }
  summary(race) {
    const avg = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0;
    const r1 = v => Math.round(v * 10) / 10;
    const T = Math.max(1e-6, this.runT);
    const fms = this.frameMs.slice().sort((a, b) => a - b);
    return {
      playTimeSec: r1(this.runT),
      avgKmh: Math.round(this.speedInt / T), maxKmh: Math.round(this.maxKmh),
      avgRank: r1(this.rankInt / T), rankChanges: this.rankChanges,
      overtakes: this.overtakes, overtaken: this.overtaken,
      contacts: Object.assign({}, this.contacts),
      dvBucketsKmh: DV_BUCKETS.slice(0, -1).map((v, i) => `${v}${i < DV_BUCKETS.length - 2 ? '-' + DV_BUCKETS[i + 1] : '+'}`),
      dvAll: this.dvAll.slice(), dvPlayer: this.dvPlayer.slice(), dvCrash: this.dvCrash.slice(),
      crash: Object.assign({}, this.crash),
      avgLossAfterCrashM: r1(avg(this.lossDist)), avgRankDropAfterCrash: r1(avg(this.rankDrop)),
      avgNearbyRivals: r1(this.nearInt / T),
      soloPct: Math.round(this.soloSec / T * 100), alonePct: Math.round(this.aloneSec / T * 100), nearestAvgM: r1(this.nearestInt / T),
      rankSec: Object.fromEntries(Object.entries(this.rankSec).map(([k, v]) => [k, r1(v)])),
      finishSwing: this.rounds.filter(x => x.rank150).map(x => x.rank150 - x.pos),
      rivals: race ? [...race.player.mem.m.values()].sort((a, b) => Memory.weight(b) - Memory.weight(a)).slice(0, 4).map(e => ({ name: e.name, passed: e.iPassed, passedMe: e.passedMe, bumps: e.bumps, hit: e.iHit, hitMe: e.hitMe })) : [],
      item: JSON.parse(JSON.stringify(this.item)),
      rejoinAfterCrash: Object.assign({}, this.rejoin),
      ai: Object.assign({ selPct: pct(this.ai.sel), execPct: pct(this.ai.exec) }, this.ai, { roleLog: race ? race.roles.log.slice(-30) : [] }),
      eliminations: this.eliminations.slice(-30),
      avgLeaderTailGapM: Math.round(this.spreadInt / T), maxLeaderTailGapM: Math.round(this.spreadMax),
      landing: Object.assign({}, this.land),
      perfectRate: this.land.judged ? Math.round(this.land.perfect / this.land.judged * 100) : 0,
      aiPerfectRate: this.aiLand.judged ? Math.round(this.aiLand.perfect / this.aiLand.judged * 100) : 0,
      manualJumps: this.jumps, aiManualJumps: this.aiJumps,
      body: Object.assign({ slipPct: Math.round(this.body.playerSlipSec / T * 100) }, this.body, { playerSlipSec: r1(this.body.playerSlipSec) }),
      finishesPassed: this.finishesPassed,
      rounds: this.rounds.slice(),
      eliminatedBy: this.elimCause, eliminatedRound: this.elimRound,
      eliminationsByCause: this.eliminations.reduce((o, e) => { o[e.reason] = (o[e.reason] || 0) + 1; return o; }, {}),
      crashLog: this.crashLog.slice(-15),
      perf: { medianFrameMs: fms.length ? r1(fms[fms.length >> 1]) : 0, p95FrameMs: fms.length ? r1(fms[Math.floor(fms.length * 0.95)]) : 0, slowFrames: this.slowFrames },
    };
  }
}
const History = {
  list() { try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]') || []; } catch (e) { return []; } },
  push(rec) { const l = this.list(); l.push(rec); while (l.length > 12) l.shift(); try { localStorage.setItem(HISTORY_KEY, JSON.stringify(l)); } catch (e) { /* */ } },
  clear() { try { localStorage.removeItem(HISTORY_KEY); } catch (e) { /* */ } },
};
LAB.Stats = Stats; LAB.History = History;
