// LAB 06: 플레이 유형 5종 × 조작 방식 × 아이템 조건 비교 (헤드리스). 큰 위험을 찾는 용도이지 재미를 증명하지 않는다.
// 사용: node tests/players.js [seed 수]      스레드 2개 + 낮은 우선순위 (PC가 멈추지 않게)
const make = require('./sim-harness.js'), W = require('worker_threads');
const DT = 1 / 60;
// 봇 = (p, race, 공중 여부) → 버튼을 누르고 있는가. 사람처럼 버튼 하나와 화면에 보이는 예상 착지(pred)만 쓴다
function lander(rng, o) {
  let plan = null, hop = o.hop(), jump = 0;
  return (p, race) => {
    if (p.grounded) {
      plan = null; hop -= DT; if (jump > 0) { jump -= DT; return true; }
      let go = hop <= 0 && p.jumpCd <= 0 && p.vx > 1300;
      if (o.evade && p.jumpCd <= 0) for (const q of race.racers) { const gap = p.x - q.x, c = q.vx - p.vx; if (q !== p && q.alive && gap > 0 && c > 60 && (gap - 52) / c < 0.35 && !q.shielded && race.canCrash(q, p)) go = true; }
      if (go) { hop = o.hop(); jump = 0.05; } return go;
    }
    jump = 0; if (!p.pred) return p.manualAir;                                   // 점프 직후: 그대로 누르고 있다
    if (!plan) plan = { go: p.airTime + p.pred.t > 0.3 && rng() < o.commit, at: 0.095 + rng.gauss() * o.sigma };
    return plan.go && p.pred.t > plan.at;
  };
}
const toggle = (off, on) => { let d = false, t = off(); return () => { if ((t -= DT) <= 0) { d = !d; t = d ? on() : off(); } return d; }; };
const PLAYERS = {
  IDLE: () => () => false,                                                                        // 아무 입력 없음
  RANDOM: r => toggle(() => r.range(0.05, 1.2), () => r.range(0.03, 0.8)),                         // 불규칙하게 누름
  BEGINNER: r => toggle(() => r.range(1.2, 4), () => r.range(0.08, 0.9)),                          // 점프는 하지만 착지 타이밍을 모름
  NORMAL: r => lander(r, { sigma: 0.14, commit: 0.75, hop: () => r.range(2, 6) }),                 // 타이밍을 어느 정도 이해
  EXPERT: r => lander(r, { sigma: 0.045, commit: 0.97, hop: () => r.range(0, 0.25), evade: true }), // 점프 · 회피 · PERFECT를 적극 활용
};
// 아이템: 유형에 맞게 쓴다 (초보는 아무 때나, 익숙하면 맞힐 상대가 있을 때)
function user(rng, smart) {
  let t = 0, had = 0;
  return (p, race) => {
    if (p.bag.length > had) t = smart ? rng.range(0.6, 1.5) : rng.range(1, 5); had = p.bag.length;
    if (!had || (t -= DT) > 0) return;
    const near = (a, b) => race.racers.some(o => o !== p && o.alive && !o.shielded && o.x - p.x > a * 30 && o.x - p.x < b * 30), id = p.bag[0];
    if (smart && (id === 'missile' && !near(2, 40) || id === 'sound' && !near(-13, 13))) { if (p.bag.length > 1) race.items.swap(p); t = 0.5; return; }
    if (race.items.use(p)) t = smart ? rng.range(0.6, 2) : rng.range(1, 5);
  };
}
// mode: 조작 방식 · item: OFF(아이템 없는 경주) / HOLD(AI만 사용) / USE · endless: 바이옴별 비교용 무한 생존
function bench(mode, who, item, seeds, endless, over) {
  const g = make(); Object.assign(g.CFG, { ctlMode: mode, items: item !== 'OFF', endless }, over);
  const S = { r1: 0, fins: 0, t: 0, rank: 0, v: 0, perf: 0, jud: 0, jump: 0, win: 0, lose: 0, coin: 0, pos: 0, brk: 0 }, bio = {};
  for (let s = 0; s < seeds; s++) {
    const seed = 1000 + s * 137, race = new g.Race(seed), p = race.player, bot = PLAYERS[who](g.mulberry32(seed * 31 + 7)), use = user(g.mulberry32(seed * 17 + 3), who === 'NORMAL' || who === 'EXPERT'), ctl = new g.Control(); let prev = false;
    for (let i = 0; i < 60 * (endless ? 200 : 400) && race.phase !== 'over'; i++) {
      const run = race.phase === 'run', air = !p.grounded; let d = run && bot(p, race);
      if (run && item === 'USE' && who !== 'IDLE') use(p, race);
      if (mode === 'CLASSIC' && who !== 'IDLE') { if (d && !prev && !air) p.jumpReq = 0.12; ctl.drive(p, DT, run && (d || !air), false); }  // CLASSIC: 지상에서는 늘 누르고 점프 키를 따로 누르는 사람
      else ctl.drive(p, DT, d, d && !prev);
      prev = d; race.update(DT);
      if (run && race.time > 3) { S.t += DT; S.rank += p.rank * DT; S.v += p.vx * g.KMH * DT; if (endless) { const b = race.zoneOf(p).biome, B = bio[b] || (bio[b] = { t: 0, v: 0, rank: 0 }); B.t += DT; B.v += p.vx * g.KMH * DT; B.rank += p.rank * DT; } }
    }
    if (!Number.isFinite(p.x + p.vx)) throw new Error('NaN');
    S.r1 += race.stats.finishesPassed > 0; S.fins += race.stats.finishesPassed; S.brk += race.stats.elimCause === 'BREAK'; S.perf += p.s.perfect; S.jud += p.s.judged; S.jump += p.s.jumps; S.win += p.s.crashWin; S.lose += p.s.crashLose; S.coin += p.coinGot;
  }
  const f = (v, d = 1) => +v.toFixed(d), m = S.t / 60, row = { 조작: mode, 유형: who, 아이템: item, 평균순위: f(S.rank / S.t), 'R1생존%': f(S.r1 / seeds * 100, 0), 생존라운드: f(S.fins / seeds), 'km/h': f(S.v / S.t, 0), 'PERFECT/분': f(S.perf / m), 'PERFECT%': f(S.perf / Math.max(1, S.jud) * 100, 0), '점프/분': f(S.jump / m), '승/분': f(S.win / m, 2), '패/분': f(S.lose / m, 2), '코인/분': f(S.coin / m), 'BREAK탈락%': f(S.brk / seeds * 100, 0) };
  return endless ? Object.assign({ 조작: mode, 유형: who }, ...Object.keys(bio).sort().map(b => ({ [b]: f(bio[b].rank / bio[b].t) + '위 ' + f(bio[b].v / bio[b].t, 0) }))) : row;
}
module.exports = { bench, PLAYERS };
if (!W.isMainThread && W.workerData && W.workerData.job) W.parentPort.postMessage(bench(...W.workerData.job));
if (require.main === module && W.isMainThread) (async () => {
  const os = require('os'); os.setPriority(os.constants.priority.PRIORITY_LOW);
  const n = +(process.argv[2] || 60), P = Object.keys(PLAYERS), jobs = [];
  for (const it of ['OFF', 'HOLD', 'USE']) for (const w of P) if (!(w === 'IDLE' && it === 'USE')) jobs.push(['AUTO B', w, it, n, false]);
  for (const m of ['AUTO A', 'CLASSIC']) for (const w of P) jobs.push([m, w, w === 'IDLE' ? 'HOLD' : 'USE', n, false]);
  for (const w of P) jobs.push(['AUTO B', w, 'USE', Math.ceil(n / 2), true]);
  const out = []; let i = 0;
  const one = async () => { while (i < jobs.length) { const k = i++; out[k] = await new Promise((res, rej) => { const w = new W.Worker(__filename, { workerData: { job: jobs[k] } }); w.once('message', res); w.once('error', rej); }); } };
  await Promise.all([one(), one()]);
  console.table(out.filter(r => r.아이템)); console.table(out.filter(r => !r.아이템));
})();
