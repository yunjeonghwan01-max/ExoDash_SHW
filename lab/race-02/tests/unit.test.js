// RACE LAB 02 — 헤드리스 단위/시나리오 테스트 (node tests/unit.test.js)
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
  Object.assign(g.CFG, { crashMode: 'HYBRID', hybBoostKmh: 45, aiVsAi: true, endless: false, rankElim: true, body: false, slip: false }, opts);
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

console.log('RACE LAB 02 unit tests');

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
  const A = add('A', -1900, 0, { isPlayer: true }), B = add('B', -1900, 0), C = add('C', -2000, 0), D = add('D', -2100, 0);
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
  let resolved = null, early = 0;
  const elim0 = race.eliminate.bind(race);
  race.eliminate = (r, why, ...x) => { if (!resolved && why === 'BREAK' && r.alive) early++; return elim0(r, why, ...x); };
  g.Bus.on('roundEnd', f => { if (!resolved) resolved = { f, alive: race.racers.filter(r => r.alive).length }; });
  for (let i = 0; i < 60 * 80 && !resolved; i++) { p.brain.think(p, race, DT); race.update(DT); }
  assert(resolved, '80초 안에 첫 라운드 종료');
  const res = resolved.f.result;
  assert.strictEqual(res.length + early, g.CFG.racers, `결과 ${res.length} + 결승 전 BREAK ${early}`);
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

test('저장 키 분리: LAB은 exodashLab.race02.* 만 사용', () => {
  const g = make();
  g.Config.set('racers', 10); g.Config.saveSlot(1);
  const keys = Object.keys(g.store);
  assert(keys.length > 0 && keys.every(k => k.startsWith('exodashLab.race02.')), keys.join());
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


// ---------------- 몸싸움 · 슬립스트림 ----------------
test('몸싸움 OFF: 기준 미만 접촉은 그대로 겹쳐 지나감 (기존 동작)', () => {
  const { race, add } = lab({ crashMode: 'ABSOLUTE', absKmh: 100, body: false });
  const a = add('A', -2000, 1200, { isPlayer: true }), b = add('B', -1990, 900);
  race.update(DT);
  assert(Math.hypot(a.x - b.x, a.y - b.y) < 2 * 26, '겹친 채 진행');
});

test('몸싸움 ON: 뒤에서 들이받으면 떨어지고 · 위로 튀고 · 속도는 유지율 이상', () => {
  const { g, race, add, crashes } = lab({ crashMode: 'ABSOLUTE', absKmh: 100, body: true, bodyPush: 0.6, bodyLift: 0.7, bodyKeep: 0.92 });
  const bumps = []; g.Bus.on('bump', (r, f, kmh, pop) => bumps.push({ r: r.name, f: f.name, kmh, pop }));
  const a = add('A', -2040, 1500, { isPlayer: true }), b = add('B', -2000, 900); // Δ72km/h, 뒤차 A
  const va = a.vx, vb = b.vx;
  race.update(DT);
  assert.strictEqual(crashes.length, 0, 'CRASH 아님');
  assert(bumps.length === 1 && bumps[0].r === 'A', JSON.stringify(bumps));
  assert(Math.hypot(a.x - b.x, a.y - b.y) >= 2 * g.R - 0.5, '겹침 해소');
  assert(a.vy < -200, '뒤차가 위로 튐 vy=' + a.vy.toFixed(0));
  assert(a.vx >= va * 0.92 - 30, '뒤차 진행 속도 유지 ' + a.vx.toFixed(0) + '/' + va);
  assert(b.vx > vb && b.vx <= va + 1, '앞차는 밀려서 빨라지되 뒤차 원래 속도 이하 ' + b.vx.toFixed(0));
  // 0.6초 뒤: 뒤차가 위로 넘어가 앞에 있거나 공중
  for (let i = 0; i < 36; i++) race.update(DT);
  assert(Number.isFinite(a.x + a.y + b.x + b.y));
});

test('몸싸움 ON이어도 CRASH 조건이면 CRASH (승자는 속도 그대로 관통)', () => {
  const { race, add, crashes } = lab({ crashMode: 'ABSOLUTE', absKmh: 60, body: true });
  const a = add('A', -2040, 2600, { isPlayer: true }), b = add('B', -2000, 900);
  const va = a.vx;
  race.update(DT);
  assert.strictEqual(crashes.length, 1);
  assert(a.vx > va - 60 && a.vy > -100, '승자는 몸싸움 영향 없음 ' + a.vx.toFixed(0));
});

test('몸싸움: 출발 보호(ghost) 중에는 밀치지 않음 · 같은 접촉에서 CRASH 중복 없음', () => {
  const { race, add, crashes } = lab({ crashMode: 'ABSOLUTE', absKmh: 100, body: true });
  const a = add('A', -2000, 1000, { isPlayer: true }), b = add('B', -2000, 1000);
  a.ghostT = b.ghostT = 1;
  race.update(DT);
  assert(Math.abs(a.x - b.x) < 5, 'ghost 중 그대로');
  a.ghostT = b.ghostT = 0;
  for (let i = 0; i < 120; i++) race.update(DT);
  assert.strictEqual(crashes.length, 0);
  assert(Number.isFinite(a.x + b.x));
});

test('몸싸움으로 밀려 결승선을 넘어도 통과 판정 누락 없음', () => {
  const { race, add } = lab({ crashMode: 'OFF', body: true });
  const a = add('A', -2052, 1400, { isPlayer: true }), b = add('B', -2010, 1000);
  race.world.finishes.push({ x: -1995, from: 0, idx: 0, order: [], resolved: false, slots: 0 });
  a.nextFin = b.nextFin = 0;
  for (let i = 0; i < 30; i++) race.update(DT);
  const f = race.world.finishes[0] || {};
  const crossed = (f.order || []).map(o => o.name);
  assert(crossed.includes('B') && crossed.includes('A'), JSON.stringify(crossed));
});

test('슬립스트림: 앞차 바로 뒤에 붙으면 공기저항 감소 → 혼자보다 빠름', () => {
  const run = slip => {
    const { race, add } = lab({ crashMode: 'OFF', body: false, slip, slipStr: 0.25, slipDist: 12 });
    const a = add('A', -2900, 2000, { isPlayer: true }), b = add('B', -2700, 2000);
    a.holding = b.holding = false;
    for (let i = 0; i < 40; i++) race.update(DT);
    return { v: a.vx, s: a.slip, bs: b.slip };
  };
  const on = run(true), off = run(false);
  assert(on.s > 0.3 && on.bs === 0, JSON.stringify(on));
  assert(on.v > off.v + 5, `on ${on.v.toFixed(0)} off ${off.v.toFixed(0)}`);
});

test('실제 레이스 3분 (몸싸움+슬립 ON): 수치 안정 · 겹침 지속 없음', () => {
  const g = make();
  Object.assign(g.CFG, { body: true, slip: true, aiVsAi: true, endless: true, crashMode: 'HYBRID' });
  const race = new g.Race(77);
  let bumps = 0, overlapFrames = 0; g.Bus.on('bump', () => bumps++);
  race.phase = 'run'; race.countdown = 0;
  for (let i = 0; i < 180 * 60; i++) {
    race._player.holding = (i % 90) < 70;
    race.update(DT);
    const L = race.racers.filter(r => r.alive && r.state === 'race' && r.ghostT <= 0);
    for (let x = 0; x < L.length; x++) for (let y = x + 1; y < L.length; y++) if (Math.hypot(L[x].x - L[y].x, L[x].y - L[y].y) < 2 * g.R - 6) overlapFrames++;
  }
  for (const r of race.racers) assert(Number.isFinite(r.x + r.y + r.vx + r.vy), 'NaN');
  const s = race.stats.summary();
  console.log(`    (3분: 몸싸움 ${bumps}회, 깊은 겹침 프레임 ${overlapFrames}, 평균 ${s.avgKmh}km/h, 순위변화 ${s.rankChanges}, 추월 ${s.overtakes}/${s.overtaken}, 주변 ${s.avgNearbyRivals}, 슬립 ${s.body.slipPct}%)`);
  assert(bumps > 5, 'bumps ' + bumps);
  assert(overlapFrames < 60, 'overlap ' + overlapFrames);
});

// ---------------- LAB 02 ----------------
const run = (g, race, sec, each) => { for (let i = 0; i < sec * 60; i++) { if (each) each(race.player, race); race.update(DT); } };

test('BASELINE: LAB 01 코드와 같은 Seed에서 같은 주행 (AI · 물리 보존)', () => {
  const old = require('../../race-01/tests/sim-harness.js'), out = [];
  for (const mk of [old, make]) {
    const g = mk(); if (g.Config.applyPreset) g.Config.applyPreset('BASELINE'); g.CFG.endless = true;
    const race = new g.Race(1201); run(g, race, 12, p => { p.holding = true; });
    out.push(race.racers.map(r => r.name + r.x.toFixed(3)).join());
  }
  assert.strictEqual(out[0], out[1]);
});

test('이벤트 버스: CRASH/몸싸움 좌표가 유효한 숫자로 전달된다 (LAB 01 파편 실종 회귀)', () => {
  const { g, race, add } = lab({ body: true }); const pos = [];
  g.Bus.on('crash', (w, l, dv, res, cx, cy) => pos.push(cx, cy)); g.Bus.on('bump', (a, b, k, p, cx, cy, nx, ny) => pos.push(cx, cy, nx, ny));
  add('A', -2040, 2600, { isPlayer: true }); add('B', -2000, 900); add('C', -1500, 1100); add('D', -1470, 900);
  for (let i = 0; i < 30; i++) race.update(DT);
  assert(pos.length >= 6 && pos.every(Number.isFinite), JSON.stringify(pos));
});

test('뒤로 밀려도 가속을 누르면 반드시 다시 전진한다 (LAB 01 영구 후진 회귀)', () => {
  const { race, add } = lab(); const a = add('A', -1500, -60, { isPlayer: true }); a.grounded = true;
  for (let i = 0; i < 120; i++) { a.holding = true; race.update(DT); }
  assert(a.vx > 800, 'vx ' + a.vx);
});

test('점프 순간의 미세 이동으로 결승선을 넘어도 통과 처리', () => {
  const { race, add } = lab(); const a = add('A', -1000.2, 1000, { isPlayer: true }); add('B', -2900, 0);
  race.world.finishes = [{ x: -1000, from: -3000, idx: 0, order: [], resolved: false }];
  a.nx = 0.3; a.ny = -0.95; a.jumpReq = 0.1; race.update(DT);
  assert.strictEqual(a.nextFin, 1);
});

test('결승 기록 시각은 프레임 안에서 보간된다 (0.02초 차도 구분)', () => {
  const { race, add } = lab({ surviveRank: 3 }); const f = { x: -1000, from: -3000, idx: 0, order: [], resolved: false }; race.world.finishes = [f];
  const A = add('A', -1900, 0, { isPlayer: true }), B = add('B', -1900, 0); add('C', -2500, 0); race.time = 10; race.dt = DT;
  A.x0 = -1010; A.x = -990; B.x0 = -1002; B.x = -982; race.checkFinishes();
  assert.deepStrictEqual(f.order.map(o => o.name), ['B', 'A']); assert(f.order[0].t < f.order[1].t && f.order[1].t <= 10);
});

test('역할 이전: 탈락하면 다른 개체에게, 이름·위치·속도·내구도·기억은 그대로', () => {
  const g = make(); g.CFG.endless = true; const race = new g.Race(7); run(g, race, 8, p => { p.holding = true; });
  const old = race.roles.holder.RIVAL; assert(old && old.role === 'RIVAL');
  const roles = Object.values(race.roles.holder).filter(Boolean); assert.strictEqual(new Set(roles).size, roles.length, '중복 배정 없음');
  race.eliminate(old, 'BREAK', 1);
  let snap = null, h = null; const orig = race.roles.update.bind(race.roles);
  race.roles.update = r => { const before = new Map(r.racers.map(x => [x.id, [x.name, x.hue, x.x, x.vx, x.dur, x.brain && x.brain.persona, x.mem]])); orig(r); if (!h && race.roles.holder.RIVAL) { h = race.roles.holder.RIVAL; snap = [before.get(h.id), [h.name, h.hue, h.x, h.vx, h.dur, h.brain.persona, h.mem], h.brain.rolePow]; } };
  run(g, race, 8, p => { p.holding = true; });
  assert(h && h !== old, '새 RIVAL'); snap[0].forEach((v, i) => assert.strictEqual(v, snap[1][i]));
  assert(snap[2] < 0.05, '효과는 서서히 켜진다'); assert.strictEqual(old.role, null);
});

test('역할: 일시 탈선은 이전 조건이 아님 · AI 1명이어도 안전 · OFF면 전부 해제', () => {
  const g = make(); Object.assign(g.CFG, { racers: 2, endless: true }); const race = new g.Race(3); run(g, race, 5, p => { p.holding = true; });
  const held = Object.entries(race.roles.holder).filter(([, h]) => h); assert.strictEqual(held.length, 1);
  const h = held[0][1]; h.invT = 0; h.dur = 3; h.takeHit(race.player, false); race.roles.update(race); assert.strictEqual(race.roles.holder[held[0][0]], h);
  g.CFG.roles = false; race.roles.update(race); assert(Object.values(race.roles.holder).every(x => !x) && !h.role);
});

test('기억: CRASH 피해는 원한으로 남고, 시간이 지나면 식고, 상대가 탈락하면 지워진다', () => {
  const { race, add } = lab(); const a = add('A', -2040, 2600, { isPlayer: true }), b = add('B', -2000, 900), c = add('C', -2900, 0);
  race.update(DT); const e = b.mem.of(a, race.time); assert(e.hitMe === 1 && e.grudge >= 1);
  const g0 = e.grudge; b.mem.of(a, race.time + 20); assert(Math.abs(e.grudge - g0 / 2) < 0.02);
  c.mem.of(b, race.time).grudge = 1; race.eliminate(b, 'RANK', 1); assert(!c.mem.m.has(b.id)); assert(a.mem.m.has(b.id), '플레이어 기록은 결과 화면용으로 유지');
});

test('플레이어 집중 공격 제한: 의도적 공격자는 R1 1명 · 이후 focusMax명 · 피격 직후 0명', () => {
  const g = make(); Object.assign(g.CFG, { endless: true, aggr: 2.5, lv1: 0, lv2: 100 }); let max0 = 0, max1 = 0, graced = 0;
  for (const seed of [11, 12, 13]) {
    const race = new g.Race(seed);
    run(g, race, 120, (p, r) => {
      p.holding = true; const n = r.racers.filter(o => o.alive && o.brain && o.brain.intent && o.brain.intent.target === p && /strike|shove/.test(o.brain.intent.act));
      if (r.curFin === 0) max0 = Math.max(max0, n.length); else max1 = Math.max(max1, n.length);
      graced += n.filter(o => o.brain.intent.t < 0.01 && r.time - r.playerHitT < 4.9).length;
    });
  }
  assert(max0 <= 1 && max1 <= 2 && max1 > 0, `R1 ${max0} 이후 ${max1}`); assert.strictEqual(graced, 0);
});

test('AI는 순간이동하거나 물리 한계를 넘지 않는다 (보정 최대 · 5분)', () => {
  const g = make(); Object.assign(g.CFG, { endless: true, rubberStr: 1 }); const race = new g.Race(21);
  run(g, race, 300, (p, r) => { p.holding = true; for (const o of r.racers) { if (!o.alive || o.lx === undefined) { o.lx = o.x; continue; } assert(Math.abs(o.x - o.lx) < 5600 / 60 + 60, o.name + ' ' + (o.x - o.lx)); o.lx = o.x; assert(o.thrustMul <= 1.18 + 1e-9 && o.thrustMul >= 0.88 - 1e-9); } });
  assert(race.sides.size < 800 && race.racers.every(r => r.mem.m.size < 200));
});

test('행동 수준 선택 비율: 기본 설정(라운드 변화 OFF)에서 50/25/15/10 근처', () => {
  const g = make(); Object.assign(g.CFG, { endless: true, roundRamp: false }); const sum = [0, 0, 0, 0];
  for (let s = 0; s < 6; s++) { const race = new g.Race(40 + s); race.racers.forEach(r => { if (r.brain) r.brain.p = Object.assign({}, r.brain.p, { aggro: 0.4545 }); });
    for (const r of race.racers) if (r.brain) for (let i = 0; i < 400; i++) { r.role = ['RIVAL', 'JOKER', 'HIDDEN'][race.racers.indexOf(r) - 1] || null; r.brain.effort = 0; const w = r.brain.weights(r, race), t = w.reduce((a, b) => a + b); w.forEach((v, k) => { sum[k] += v / t; }); } }
  const T = sum.reduce((a, b) => a + b), p = sum.map(v => v / T * 100); [50, 25, 15, 10].forEach((v, i) => assert(Math.abs(p[i] - v) < 1.5, p.map(x => x.toFixed(1)).join('/')));
});

test('16명이어도 색·실력값이 한쪽으로 몰리지 않는다', () => {
  const g = make(); g.CFG.racers = 16; const ai = new g.Race(5).racers.filter(r => r.brain);
  for (const f of [r => r.hue, r => r.brain.strength]) { const n = {}; ai.forEach(r => { n[f(r)] = (n[f(r)] || 0) + 1; }); assert(Math.max(...Object.values(n)) <= 3, JSON.stringify(n)); }
});

test('출발: 속도가 제각각이고 플레이어는 중간 · 보호 중 CRASH 없음 · 같은 Seed면 같은 배치', () => {
  const g = make(), go = () => { const r = new g.Race(9); while (r.phase === 'countdown') r.update(DT); return r; }, a = go(), b = go();
  const v = a.racers.map(r => r.vx); assert.strictEqual(new Set(v.slice(1)).size, 7); assert(v[0] > Math.min(...v) && v[0] < Math.max(...v)); assert.deepStrictEqual(v, b.racers.map(r => r.vx));
  let n = 0; g.Bus.on('crash', () => n++); run(g, a, 3.9, p => { p.holding = true; }); assert.strictEqual(n, 0);
});

test('역할 AI 복귀: 순위 탈락이면 같은 이름·색·성향·기억·역할로 다음 라운드에 · 격파면 사라짐', () => {
  const g = make(); g.CFG.endless = true; let back = 0, broke = 0;
  for (const seed of [4, 5, 6]) {
    const race = new g.Race(seed); let prev = {};
    run(g, race, 120, (p, r) => {
      p.holding = true;
      for (const [k, h] of Object.entries(r.roles.holder)) {
        const o = prev[k];
        if (o && h && h !== o.r && o.r.outReason === 'RANK') { back++; assert.deepStrictEqual([h.name, h.hue, h.brain, h.mem, h.role, h.id, h.dur], [o.r.name, o.r.hue, o.brain, o.mem, k, o.id, h.maxDur]); assert(!o.r.alive && !o.r.role); }
        if (o && !o.r.alive && o.r.outReason === 'BREAK') { broke++; assert(!r.racers.some(x => x.alive && x.name === o.r.name)); }
        prev[k] = h ? { r: h, brain: h.brain, mem: h.mem, id: h.id } : null;
      }
      const ids = r.racers.filter(x => x.alive).map(x => x.id); assert.strictEqual(new Set(ids).size, ids.length); assert(ids.length <= 8);
    });
  }
  assert(back >= 3, '복귀 ' + back);
  g.CFG.roleReturn = false; const r2 = new g.Race(4); run(g, r2, 90, p => { p.holding = true; }); assert(!r2.racers.some(r => r.back));
});

test('하위권 퍼뜨리기: 5위 이하 간격이 벌어지고 상위권은 그대로 붙어 있다', () => {
  const gap = v => { const g = make(); Object.assign(g.CFG, { endless: true, tailSpread: v }); let tail = 0, n = 0;
    for (const s of [31, 32, 33, 34, 35, 36]) { const race = new g.Race(s); run(g, race, 90, (p, r) => { p.holding = true; if (r.time > 10 && r.ranked.length === 8) { tail += (r.ranked[4].x - r.ranked[7].x) / 30; n++; } }); } return tail / n; };
  const a = gap(0), b = gap(1); assert(b > a * 1.2, `5~8위 폭 ${a.toFixed(0)}m → ${b.toFixed(0)}m`);
});

test('프리셋: 6종 적용 · 이름 판별 · 취향/지형 설정은 유지', () => {
  const g = make(); g.Config.set('sound', false); g.Config.set('seed', 777);
  for (const n of ['BASELINE', 'RACE', 'PERSONALITY', 'FULL', 'BEGINNER', 'CHAOS']) { assert(g.Config.applyPreset(n)); assert.strictEqual(g.Config.presetName(), n); assert(g.CFG.sound === false && g.CFG.seed === 777); }
  g.Config.set('aggr', 0.7); assert.strictEqual(g.Config.presetName(), 'CUSTOM');
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
