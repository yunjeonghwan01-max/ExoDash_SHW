// RACE LAB 01 — 헤드리스 단위/시나리오 테스트 (node tests/unit.test.js)
// 물리 · CRASH · 결승선 · 탈락/보충 규칙을 브라우저 없이 검증한다.
const assert = require('assert');
const make = require('./sim-harness.js');
const DT = 1 / 60;
let pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('  ✔ ' + name); }
  catch (e) { fail++; console.log('  ✘ ' + name + '\n    ' + (e.stack || e).toString().split('\n').slice(0, 3).join('\n    ')); }
}
// 평지(x ∈ [-3000, 900], y = 0)에 원하는 레이서만 놓은 통제된 레이스
function lab(opts = {}) {
  const g = make();
  Object.assign(g.CFG, { crashMode: 'HYBRID', aiVsAi: true, endless: false, rankElim: true }, opts);
  const race = new g.Race(4242);
  race.phase = 'run'; race.racers = []; race.world.finishes = [];
  const crashes = [];
  g.Bus.on('crash', (w, l, dv, res) => crashes.push({ w: w.name, l: l.name, dv, res }));
  const add = (name, x, vx, o = {}) => {
    const r = new g.Racer(Object.assign({ name, hue: 0, x, y: -g.R, vx, maxDur: g.CFG.maxDur }, o));
    race.racers.push(r); if (o.isPlayer) race._player = r; return r;
  };
  return { g, race, crashes, add };
}

console.log('RACE LAB 01 unit tests');

test('다중 개체: 서로 다른 입력 → 독립된 물리 상태', () => {
  const { race, add } = lab();
  const a = add('A', -2500, 800), b = add('B', -2400, 800);
  race._player = a;
  for (let i = 0; i < 60; i++) { a.holding = true; b.holding = false; race.update(DT); }
  assert(a.vx > 1100 && b.vx < 800, `a ${a.vx} b ${b.vx}`);
  assert.notStrictEqual(a.jelly, b.jelly); assert.notStrictEqual(a.trail, b.trail); assert.notStrictEqual(a.s, b.s);
});

test('고속 관통 누락 방지: 한 프레임에 250px 이동해도 접촉 판정', () => {
  const { race, add, crashes } = lab();
  const a = add('A', -2000, 5000, { isPlayer: true }), b = add('B', -1880, 300);
  const dt = 0.05; // 브라우저 최대 프레임 간격
  race.update(dt);
  const endDist = Math.abs(a.x - b.x);
  assert(endDist > 52, `프레임 끝 거리 ${endDist.toFixed(0)}px (끝점 검사만으로는 놓치는 상황이어야 함)`);
  assert.strictEqual(crashes.length, 1, '스윕 판정으로 CRASH 1회');
  assert.strictEqual(crashes[0].w, 'A');
});

test('같은 접촉에서 중복 피격 없음 + 겹친 채 무적이 끝나도 재피격 없음', () => {
  const { race, add, crashes } = lab();
  const a = add('A', -2000, 2500, { isPlayer: true }), b = add('B', -1990, 400);
  race.update(DT);
  assert.strictEqual(crashes.length, 1);
  // 3초 동안 계속 겹쳐 두고, 중간에 무적·탈선을 강제로 끝낸다
  for (let i = 0; i < 180; i++) {
    if (i === 30) { b.invT = 0; b.state = 'race'; b.derailT = 0; }
    b.x = a.x + 8; b.y = a.y; b.x0 = a.x0 + 8; b.y0 = a.y0; b.vx = 300; b.vy = 0;
    a.vx = 2500;
    race.update(DT);
  }
  assert.strictEqual(crashes.length, 1, `crashes ${crashes.length}`);
});

test('떨어졌다가 다시 부딪히면 새 접촉으로 판정', () => {
  const { race, add, crashes } = lab();
  const a = add('A', -2500, 2500, { isPlayer: true }), b = add('B', -2480, 300);
  race.update(DT);
  assert.strictEqual(crashes.length, 1);
  b.invT = 0; b.state = 'race'; b.x = a.x + 400; b.y = -26; b.vy = 0; b.vx = 300; b.grounded = true;
  for (let i = 0; i < 120 && crashes.length < 2; i++) { a.vx = 2500; race.update(DT); }
  assert.strictEqual(crashes.length, 2);
});

test('무적 상태는 맞지도 때리지도 못함', () => {
  const { race, add, crashes } = lab();
  const a = add('A', -2000, 2600, { isPlayer: true }), b = add('B', -1990, 300);
  a.invT = 1;
  race.update(DT);
  assert.strictEqual(crashes.length, 0);
  assert.strictEqual(race.stats.contacts.protected, 1);
});

test('속도차 기준 미만 접촉은 통과 (감속 없음)', () => {
  const { race, add, crashes } = lab({ crashMode: 'ABSOLUTE', absKmh: 100 });
  const a = add('A', -2000, 1200, { isPlayer: true }), b = add('B', -1990, 900); // Δ36km/h
  const va = a.vx;
  race.update(DT);
  assert.strictEqual(crashes.length, 0);
  assert(a.vx > va - 20, '통과 시 별도 감속 없음');
  assert.strictEqual(race.stats.contacts.pass, 1);
});

test('수직 낙하 속도만으로는 공격 불가 (진행 방향 속도 비교)', () => {
  const { race, add, crashes } = lab({ crashMode: 'ABSOLUTE', absKmh: 50 });
  const b = add('B', -2000, 800, { isPlayer: true });
  const a = add('A', -2000, 800); a.y = -26 - 70; a.vy = 3000; a.grounded = false; a.airTime = 0.5;
  race.update(DT);
  assert.strictEqual(crashes.length, 0);
});

test('점프로 뛰어넘으면 접촉 없음 / 안 뛰면 CRASH', () => {
  for (const jump of [false, true]) {
    const { race, add, crashes } = lab({ manualJump: true, jumpPower: 950 });
    const a = add('A', -2300, 1700), b = add('B', -1900, 600, { isPlayer: true });
    let jumped = false;
    for (let i = 0; i < 120; i++) {
      a.vx = Math.max(a.vx, 1700);
      const tc = (b.x - a.x - 52) / (a.vx - b.vx);
      if (jump && !jumped && tc < 0.22 && tc > 0) { b.jumpReq = 0.1; jumped = true; }
      race.update(DT);
    }
    assert(a.x > b.x, '공격자가 앞질러 지나감');
    assert.strictEqual(crashes.length, jump ? 0 : 1, `jump=${jump} crashes=${crashes.length}`);
  }
});

test('CRASH 패배: 내구도 −1 · 감속 · 탈선 → 무적 → 자동 복귀', () => {
  const { g, race, add } = lab();
  const a = add('A', -2600, 2600), b = add('B', -2590, 1000, { isPlayer: true });
  const vb = b.vx, va = a.vx;
  race.update(DT);
  assert.strictEqual(b.dur, g.CFG.maxDur - 1);
  assert(b.vx < vb * 0.6, `감속 ${b.vx}`);
  assert(a.vx > va * 0.95, '승자는 속도 유지');
  assert.strictEqual(b.state, 'derail');
  let t = 0;
  while (b.state !== 'race' && t < 5) { b.holding = true; race.update(DT); t += DT; }
  assert.strictEqual(b.state, 'race', '자동 복귀');
  assert(b.invT > 0, '복귀 후에도 무적 남음');
});

test('내구도 0 → BREAK 탈락 / 무한 생존 모드는 1에서 멈춤', () => {
  for (const endless of [false, true]) {
    const { race, add } = lab({ endless });
    const a = add('A', -2600, 2600), b = add('B', -2590, 900, { isPlayer: true });
    b.dur = 1;
    race.update(DT);
    if (endless) { assert(b.alive); assert.strictEqual(b.dur, 1); }
    else { assert(!b.alive); assert.strictEqual(b.outReason, 'BREAK'); assert.strictEqual(race.stats.elimCause, 'BREAK'); assert.strictEqual(race.phase, 'over'); }
  }
});

test('결승선: 같은 프레임 통과도 실제 통과 순서대로 기록 · 이후 위치 변화로 바뀌지 않음', () => {
  const { race, add } = lab({ surviveRank: 2 });
  const f = { x: -1000, from: -3000, idx: 0, order: [], resolved: false };
  race.world.finishes = [f];
  const A = add('A', 0, 0, { isPlayer: true }), B = add('B', 0, 0), C = add('C', 0, 0), D = add('D', -1500, 0);
  // 프레임 끝 위치는 A가 가장 앞이지만, 선을 먼저 넘은 순서는 B(40%) → A(67%) → C(100%)
  A.x0 = -1080; A.x = -960; B.x0 = -1010; B.x = -985; C.x0 = -1030; C.x = -1000;
  race.checkFinishes();
  assert.deepStrictEqual(f.order.map(o => o.name), ['B', 'A', 'C']); // C는 같은 프레임 3번째 → 기록 후 탈락
  assert(f.resolved);
  assert.deepStrictEqual(f.result.map(r => r.name + (r.q ? '✔' : '✕')), ['B✔', 'A✔', 'C✕', 'D✕']);
  assert(!C.alive && C.outReason === 'RANK' && !D.alive);
});

test('결승선 확정 순위는 나중에 추월당해도 유지', () => {
  const { race, add } = lab({ surviveRank: 3 });
  const f = { x: -1000, from: -3000, idx: 0, order: [], resolved: false };
  race.world.finishes = [f];
  const A = add('A', 0, 0, { isPlayer: true }), B = add('B', 0, 0), C = add('C', -2000, 0), D = add('D', -2100, 0);
  B.x0 = -1010; B.x = -990; race.checkFinishes();
  B.x0 = -990; B.x = -980; A.x0 = -1005; A.x = -500; race.checkFinishes(); // A가 B를 크게 앞질러도
  assert.deepStrictEqual(f.order.map(o => o.name), ['B', 'A']);
  assert.strictEqual(B.lockRank, 1); assert.strictEqual(A.lockRank, 2);
});

test('순위 탈락 OFF: 플레이어는 5위 이하여도 계속 진행', () => {
  const { race, add } = lab({ surviveRank: 1, rankElim: false });
  const f = { x: -1000, from: -3000, idx: 0, order: [], resolved: false };
  race.world.finishes = [f];
  const P = add('P', -2000, 0, { isPlayer: true }), B = add('B', 0, 0);
  B.x0 = -1010; B.x = -990; race.checkFinishes();
  assert(f.resolved); assert(P.alive); assert.strictEqual(P.nextFin, 1);
});

test('실제 레이스: 첫 결승선 TOP4 생존 · 나머지 탈락 · 인원 보충', () => {
  const { g, race } = (() => { const g = make(); Object.assign(g.CFG, { endless: true }); return { g, race: new g.Race(777) }; })();
  const p = race.player; p.brain = new g.AIBrain(g.mulberry32(5), 'steady');
  let resolved = null;
  g.Bus.on('roundEnd', f => { if (!resolved) resolved = { f, alive: race.racers.filter(r => r.alive).length }; });
  for (let i = 0; i < 60 * 80 && !resolved; i++) { p.brain.think(p, race, DT); race.update(DT); }
  assert(resolved, '80초 안에 첫 라운드 종료');
  const res = resolved.f.result;
  assert.strictEqual(res.length, g.CFG.racers);
  assert.strictEqual(res.filter(r => r.q).length, g.CFG.surviveRank);
  assert(res.slice(g.CFG.surviveRank).every(r => !r.q));
  assert.strictEqual(resolved.alive, g.CFG.racers, '보충 후 인원 = 참가자 수');
  const fresh = race.racers.filter(r => r.alive && r.spawnT < 1);
  assert(fresh.length >= 3 && fresh.every(r => r.nextFin === 1 && r.ghostT > 0), '보충된 개체는 다음 결승선부터 · 진입 보호');
});

test('출발: 모두 겹쳐 출발해도 CRASH 없음 (출발 보호)', () => {
  const g = make(); Object.assign(g.CFG, { crashMode: 'ABSOLUTE', absKmh: 10 });
  const race = new g.Race(31337); let n = 0;
  g.Bus.on('crash', () => n++);
  for (let i = 0; i < 60 * 5; i++) race.update(DT);
  assert(race.stats.contacts.protected >= 20, `보호된 접촉 ${race.stats.contacts.protected}`);
  assert.strictEqual(n, 0);
});

test('AI끼리 충돌 ON/OFF', () => {
  for (const on of [true, false]) {
    const g = make(); Object.assign(g.CFG, { aiVsAi: on, endless: true });
    const race = new g.Race(2024);
    const p = race.player; p.brain = new g.AIBrain(g.mulberry32(1), 'steady');
    for (let i = 0; i < 60 * 150; i++) { p.brain.think(p, race, DT); race.update(DT); }
    if (on) assert(race.stats.crash.aiVsAi > 0, 'AI끼리 CRASH 발생');
    else assert.strictEqual(race.stats.crash.aiVsAi, 0);
  }
});

test('같은 Seed = 같은 지형 · 같은 결과', () => {
  const runOnce = () => {
    const g = make(); g.CFG.endless = true;
    const race = new g.Race(9090); const p = race.player; p.brain = new g.AIBrain(g.mulberry32(3), 'steady');
    for (let i = 0; i < 60 * 40; i++) { p.brain.think(p, race, DT); race.update(DT); }
    return { ys: race.world.terrain.ys.slice(0, 5000).join(','), xs: race.racers.map(r => r.name + Math.round(r.x)).join() };
  };
  const a = runOnce(), b = runOnce();
  assert.strictEqual(a.ys, b.ys); assert.strictEqual(a.xs, b.xs);
});

test('경쟁 유지 보정: 멀리 뒤처진 AI만 가속력 증가, OFF면 1.0', () => {
  for (const on of [true, false]) {
    const { race, add } = lab({ rubber: on, rubberStr: 1 });
    const p = add('P', -500, 0, { isPlayer: true });
    const ai = add('AI', -2900, 0); ai.brain = { mods: { thrust: 1 }, think() {} };
    const near = add('N', -600, 0); near.brain = { mods: { thrust: 1 }, think() {} };
    race.applyRubber();
    if (on) { assert(ai.thrustMul > 1.05 && ai.dragMul < 1); assert.strictEqual(near.thrustMul, 1); }
    else assert.strictEqual(ai.thrustMul, 1);
  }
});

test('저장 키 분리: LAB은 exodashLab.race01.* 만 사용', () => {
  const g = make();
  g.Config.set('racers', 10); g.Config.saveSlot(1);
  const keys = Object.keys(g.store);
  assert(keys.length > 0 && keys.every(k => k.startsWith('exodashLab.race01.')), keys.join());
});

test('장시간(10분) 시뮬레이션: 배열 크기 유한', () => {
  const g = make(); g.CFG.endless = true;
  const race = new g.Race(55); const p = race.player; p.brain = new g.AIBrain(g.mulberry32(2), 'aggro');
  for (let i = 0; i < 60 * 600; i++) { p.brain.think(p, race, DT); race.update(DT); }
  const w = race.world;
  assert(race.racers.length <= g.CFG.racers + 8, 'racers ' + race.racers.length);
  assert(w.terrain.ys.length < 60000, 'terrain ' + w.terrain.ys.length);
  assert(w.pads.length < 60 && w.finishes.length < 6 && w.signs.length < 30, `pads ${w.pads.length} fin ${w.finishes.length} signs ${w.signs.length}`);
  assert(race.contacts.size < 200 && race.outList.length <= 40);
  console.log(`    (10분: 결승선 ${p.finishes}개 통과, 탈락 ${race.stats.eliminations.length}명, terrain ${w.terrain.ys.length}점)`);
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
