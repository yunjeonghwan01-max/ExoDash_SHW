// 플레이어 성향 4종 × AI 설정 비교 벤치 (헤드리스). 사람의 체감이 아니라 '경쟁이 성립하는 조건'만 잰다.
// 사용: node tests/bench.js [프리셋,...] [seed 수] [봇,...]     예) node tests/bench.js BASELINE,FULL 24
const make = require('./sim-harness.js');
const DT = 1 / 60;
// 봇은 사람과 같은 입력(holding / jumpReq)과 화면에 보이는 정보(pred)만 쓴다
const BOTS = {
  hold: () => (p) => { p.holding = true; },                                   // 버튼만 누르는 초보
  casual: rng => {                                                            // 아무 때나 떼고 뛰는 초보
    let t = 0, on = true, j = rng.range(2, 6);
    return p => { if ((t -= DT) <= 0) { on = !on; t = on ? rng.range(0.9, 3) : rng.range(0.15, 0.6); } if ((j -= DT) <= 0) { j = rng.range(3, 8); p.jumpReq = 0.12; } p.holding = on; };
  },
  average: rng => lander(rng, { sigma: 0.14, commit: 0.75, hop: () => rng.range(3, 7) }),  // 어느 정도 타이밍을 맞춤
  expert: rng => lander(rng, { sigma: 0.045, commit: 0.97, hop: () => rng.range(0, 0.25), evade: true }), // 점프 + PERFECT 적극 활용
};
function lander(rng, o) {
  let plan = null, hop = o.hop();
  return (p, race) => {
    if (p.grounded) {
      plan = null; p.holding = true; hop -= DT;
      if (hop <= 0 && p.jumpCd <= 0 && p.vx > 1300) { hop = o.hop(); p.jumpReq = 0.12; }
      if (o.evade) for (const q of race.racers) { const gap = p.x - q.x, c = q.vx - p.vx; if (q !== p && q.alive && gap > 0 && c > 60 && (gap - 52) / c < 0.35 && race.canCrash(q, p) && !q.shielded) p.jumpReq = 0.12; }
      return;
    }
    if (!p.pred) return;
    if (!plan) plan = { go: p.airTime + p.pred.t > 0.45 && rng() < o.commit, at: 0.095 + rng.gauss() * o.sigma };
    p.holding = plan.go ? p.pred.t > plan.at : true;
  };
}
function run(g, seed, botName, endless, secs) {
  const race = new g.Race(seed), p = race.player, bot = BOTS[botName](g.mulberry32(seed * 31 + 7));
  g.CFG.endless = endless;
  const m = { t: 0, solo: 0, alone: 0, near: 0, gap: 0, spread: 0, rank: 0, v: 0, fin: [], cut: [], mates: [], pass: race.stats, hits: 0, wins: 0, early: 0 };
  m.off = [];
  const onFin = (r, pos, q, f) => { if (r !== p || g.Race.current !== race) return; m.fin.push(pos); m.mates.push(race.racers.filter(o => o !== p && o.alive && Math.abs(o.x - p.x) < 450).length); };
  g.Bus.on('finish', onFin);
  g.Bus.on('crash', (w, l) => { if (g.Race.current !== race) return; if (race.time < 12) m.early++; if (l === p) m.hits++; if (w === p) m.wins++; });
  for (let i = 0; i < secs * 60 && race.phase !== 'over'; i++) {
    if (race.phase === 'run') {
      bot(p, race);
      const o = race.racers.filter(r => r !== p && r.alive), d = o.map(r => (r.x - p.x) / 30);
      const ahead = d.filter(v => v > 0), near = Math.min(...d.map(Math.abs));
      if (race.time > 8) { m.t += DT; if (!ahead.length && near > 30) m.solo += DT; if (near > 30) m.alone += DT; m.gap += Math.min(near, 300) * DT; m.near += d.filter(v => Math.abs(v) < 30).length * DT; m.rank += p.rank * DT; m.v += p.vx * g.KMH * DT; m.spread += (Math.max(...d, 0) - Math.min(...d, 0)) * DT; }
    }
    race.update(DT);
  }
  m.race = race; return m;
}
function bench(presetName, botName, seeds, over = {}) {
  const g = make();
  if (g.Config.applyPreset) g.Config.applyPreset(presetName);
  Object.assign(g.CFG, over);
  const A = { pos: [], r1: 0, fins: 0, brk: 0, t: 0, solo: 0, alone: 0, near: 0, gap: 0, rank: 0, v: 0, hits: 0, wins: 0, ov: 0, od: 0, mates: 0, nf: 0, riv: 0, spread: 0, drop: 0, nd: 0, early: 0 };
  for (let s = 0; s < seeds; s++) {
    const a = run(g, 1000 + s * 137, botName, false, 240); // 실제 규칙
    A.r1 += a.race.stats.finishesPassed > 0; A.fins += a.race.stats.finishesPassed; A.brk += a.race.stats.elimCause === 'BREAK';
    A.pos.push(a.fin[0] || 9);
    const e = run(g, 1000 + s * 137, botName, true, 150); // 무한 생존: 경쟁 지표
    for (const k of ['t', 'solo', 'alone', 'near', 'gap', 'rank', 'v', 'hits', 'wins', 'spread']) A[k] += e[k];
    A.ov += e.race.stats.overtakes; A.od += e.race.stats.overtaken; A.mates += e.mates.reduce((x, y) => x + y, 0); A.nf += e.mates.length;
    for (const d of e.race.stats.rankDrop) { A.drop += d; A.nd++; } A.early += e.early;
    A.riv += e.race.player.mem.passes;
    if (e.race.racers.some(r => !Number.isFinite(r.x + r.vx))) throw new Error('NaN');
  }
  const f = (v, d = 0) => +v.toFixed(d), T = A.t;
  return { ai: presetName, bot: botName, 'R1통과%': f(A.r1 / seeds * 100), 평균결승선: f(A.fins / seeds, 1), 'BREAK탈락%': f(A.brk / seeds * 100), 'R1우승%': f(A.pos.filter(x => x === 1).length / seeds * 100), 평균순위: f(A.rank / T, 1), '독주%': f(A.solo / T * 100), '고립%': f(A.alone / T * 100), 최근접m: f(A.gap / T), '주변30m': f(A.near / T, 1), '추월/분': f((A.ov + A.od) / T * 60, 1), 최다상대추월: f(A.riv / seeds, 1), '피격/분': f(A.hits / T * 60, 2), '피격시순위하락': f(A.drop / Math.max(1, A.nd), 1), '초반CRASH': f(A.early / seeds, 1), '격파타/분': f(A.wins / T * 60, 2), 결승15m내: f(A.mates / Math.max(1, A.nf), 1), kmh: f(A.v / T), 대열m: f(A.spread / T) };
}
module.exports = { bench, run, BOTS };
const W = require('worker_threads');
if (!W.isMainThread && W.workerData && W.workerData.bench) W.parentPort.postMessage(bench(...W.workerData.bench));
// 코어 수만큼 나눠 돌린다
async function benchAll(jobs) {
  const out = new Array(jobs.length); let i = 0;
  const one = async () => { while (i < jobs.length) { const k = i++; out[k] = await new Promise((res, rej) => { const w = new W.Worker(__filename, { workerData: { bench: jobs[k] } }); w.once('message', res); w.once('error', rej); }); } };
  await Promise.all(Array.from({ length: Math.max(1, require('os').cpus().length - 2) }, one));
  return out;
}
module.exports.benchAll = benchAll;
if (require.main === module && W.isMainThread) {
  const presets = (process.argv[2] || 'BASELINE,FULL').split(','), seeds = +(process.argv[3] || 16), bots = (process.argv[4] || 'hold,casual,average,expert').split(',');
  benchAll(bots.flatMap(b => presets.map(p => [p, b, seeds]))).then(r => console.table(r));
}
