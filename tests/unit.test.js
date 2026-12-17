// ZIVOs — 헤드리스 단위/시나리오 테스트 (node tests/unit.test.js)
// 물리 · CRASH · 결승선 · 탈락/보충 규칙을 브라우저 없이 검증한다.
const assert = require('assert');
const make = require('./sim-harness.js');
const DT = 1 / 60;
const base = () => { const g = make(); g.CFG.biomes = g.CFG.coins = false; g.CFG.surviveRank = 4; g.CFG.rankOut = true; g.CFG.finishHeal = 1; return g; };   // LAB 04와 같은 트랙 · 물리
let pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('  ✔ ' + name); }
  catch (e) { fail++; console.log('  ✘ ' + name + '\n    ' + (e.stack || e).toString().split('\n').slice(0, 3).join('\n    ')); }
}
// 평지(x ∈ [-3000, 900], y = 0)에 원하는 레이서만 놓은 통제된 레이스
function lab(opts = {}) {
  const g = base();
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

console.log('ZIVOs unit tests');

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

test('실제 레이스: 첫 결승선 생존 순위까지 생존 · 나머지 탈락 · 인원 보충', () => {
  const { g, race } = (() => { const g = base(); Object.assign(g.CFG, { endless: true }); return { g, race: new g.Race(777) }; })();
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
  const g = base(); Object.assign(g.CFG, { crashMode: 'ABSOLUTE', absKmh: 10 });
  const race = new g.Race(31337); let n = 0;
  g.Bus.on('crash', () => n++);
  for (let i = 0; i < 60 * 5; i++) race.update(DT);
  assert(race.stats.contacts.protected >= 20, `보호된 접촉 ${race.stats.contacts.protected}`);
  assert.strictEqual(n, 0);
});

test('AI끼리 충돌 ON/OFF', () => {
  for (const on of [true, false]) {
    const g = base(); Object.assign(g.CFG, { aiVsAi: on, endless: true });
    const race = new g.Race(2024);
    const p = race.player; p.brain = new g.AIBrain(g.mulberry32(1), 'steady');
    for (let i = 0; i < 60 * 150; i++) { p.brain.think(p, race, DT); race.update(DT); }
    if (on) assert(race.stats.crash.aiVsAi > 0, 'AI끼리 CRASH 발생');
    else assert.strictEqual(race.stats.crash.aiVsAi, 0);
  }
});

test('같은 Seed = 같은 지형 · 같은 결과', () => {
  const runOnce = () => {
    const g = base(); g.CFG.endless = true;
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

test('저장 키 분리: zivos.* 만 사용', () => {
  const g = base();
  g.Config.set('racers', 10); g.Config.saveSlot(1);
  const keys = Object.keys(g.store);
  assert(keys.length > 0 && keys.every(k => k.startsWith('zivos.')), keys.join());
});

test('ZIVOs: 고른 구체 색 · 저장값이 이상하면 분홍 · AI는 같은 색을 쓰지 않는다', () => {
  let g = make(); g.store['zivos.hue'] = '28'; let r = new g.Race(5); assert(r.player.hue === 28 && r.racers.every(x => x.isPlayer || x.hue !== 28));
  g = make(); g.store['zivos.hue'] = 'x'; assert.strictEqual(new g.Race(5).player.hue, 322);
  g = make(); assert.strictEqual(new g.Race(5).player.hue, 322);
});

test('장시간(10분) 시뮬레이션: 배열 크기 유한', () => {
  const g = base(); g.CFG.endless = true;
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
  const g = base();
  Object.assign(g.CFG, { body: true, slip: true, aiVsAi: true, endless: true, crashMode: 'HYBRID' });
  const race = new g.Race(77);
  let bumps = 0, overlapFrames = 0; g.Bus.on('bump', () => bumps++);
  race.phase = 'run'; race.countdown = 0;
  for (let i = 0; i < 180 * 60; i++) {
    race._player.holding = (i % 90) < 70;
    race.update(DT);
    const L = race.racers.filter(r => r.alive && r.state === 'race' && r.ghostT <= 0 && !r.fx.stealth);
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
  const old = require('../lab/race-01/tests/sim-harness.js'), out = [];
  for (const mk of [old, base]) {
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
  const g = base(); g.CFG.endless = true; const race = new g.Race(7); run(g, race, 8, p => { p.holding = true; });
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
  const g = base(); Object.assign(g.CFG, { racers: 2, endless: true }); const race = new g.Race(3); run(g, race, 5, p => { p.holding = true; });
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
  const g = base(); Object.assign(g.CFG, { endless: true, aggr: 2.5, lv1: 0, lv2: 100 }); let max0 = 0, max1 = 0, graced = 0;
  for (const seed of [11, 12, 13]) {
    const race = new g.Race(seed);
    run(g, race, 120, (p, r) => {
      p.holding = true; const n = r.racers.filter(o => o.alive && o.brain && o.brain.intent && o.brain.intent.target === p && /strike|shove/.test(o.brain.intent.act));
      if (r.curFin === 0) max0 = Math.max(max0, n.length); else max1 = Math.max(max1, n.length);
      graced += n.filter(o => o.brain.intent.t < 0.01 && r.time - r.playerHitT < 4.9 && r.time - r.playerHitT > 0.02).length;   // 맞는 바로 그 프레임에 이미 정한 것은 제외
    });
  }
  assert(max0 <= 1 && max1 <= 2 && max1 > 0, `R1 ${max0} 이후 ${max1}`); assert.strictEqual(graced, 0);
});

test('AI는 순간이동하거나 물리 한계를 넘지 않는다 (보정 최대 · 5분)', () => {
  const g = base(); Object.assign(g.CFG, { endless: true, rubberStr: 1 }); const race = new g.Race(21);
  run(g, race, 300, (p, r) => { p.holding = true; for (const o of r.racers) { if (!o.alive || o.lx === undefined) { o.lx = o.x; continue; } assert(Math.abs(o.x - o.lx) < 5600 / 60 + 60, o.name + ' ' + (o.x - o.lx)); o.lx = o.x; assert(o.thrustMul <= 1.18 + 1e-9 && o.thrustMul >= 0.88 - 1e-9); } });
  assert(race.sides.size < 800 && race.racers.every(r => r.mem.m.size < 200));
});

test('행동 수준 선택 비율: 기본 설정(라운드 변화 OFF)에서 50/25/15/10 근처', () => {
  const g = base(); Object.assign(g.CFG, { endless: true, roundRamp: false }); const sum = [0, 0, 0, 0];
  for (let s = 0; s < 6; s++) { const race = new g.Race(40 + s); race.racers.forEach(r => { if (r.brain) r.brain.p = Object.assign({}, r.brain.p, { aggro: 0.4545 }); });
    for (const r of race.racers) if (r.brain) for (let i = 0; i < 400; i++) { r.role = ['RIVAL', 'JOKER', 'HIDDEN'][race.racers.indexOf(r) - 1] || null; r.brain.effort = 0; const w = r.brain.weights(r, race), t = w.reduce((a, b) => a + b); w.forEach((v, k) => { sum[k] += v / t; }); } }
  const T = sum.reduce((a, b) => a + b), p = sum.map(v => v / T * 100); [50, 25, 15, 10].forEach((v, i) => assert(Math.abs(p[i] - v) < 1.5, p.map(x => x.toFixed(1)).join('/')));
});

test('16명이어도 색·실력값이 한쪽으로 몰리지 않는다', () => {
  const g = base(); g.CFG.racers = 16; const ai = new g.Race(5).racers.filter(r => r.brain);
  for (const f of [r => r.hue, r => r.brain.strength]) { const n = {}; ai.forEach(r => { n[f(r)] = (n[f(r)] || 0) + 1; }); assert(Math.max(...Object.values(n)) <= 3, JSON.stringify(n)); }
});

test('출발: 속도가 제각각이고 플레이어는 중간 · 보호 중 CRASH 없음 · 같은 Seed면 같은 배치', () => {
  const g = base(), go = () => { const r = new g.Race(9); while (r.phase === 'countdown') r.update(DT); return r; }, a = go(), b = go();
  const v = a.racers.map(r => r.vx); assert.strictEqual(new Set(v.slice(1)).size, 7); assert(v[0] > Math.min(...v) && v[0] < Math.max(...v)); assert.deepStrictEqual(v, b.racers.map(r => r.vx));
  let n = 0; g.Bus.on('crash', () => n++); run(g, a, 3.9, p => { p.holding = true; }); assert.strictEqual(n, 0);
});

test('역할 AI 복귀: 순위 탈락이면 같은 이름·색·성향·기억·역할로 다음 라운드에 · 격파면 사라짐', () => {
  const g = base(); g.CFG.endless = true; let back = 0, broke = 0;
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
  const gap = v => { const g = base(); Object.assign(g.CFG, { endless: true, tailSpread: v }); let tail = 0, n = 0;
    for (const s of [31, 32, 33, 34, 35, 36]) { const race = new g.Race(s); run(g, race, 90, (p, r) => { p.holding = true; if (r.time > 10 && r.ranked.length === 8) { tail += (r.ranked[4].x - r.ranked[7].x) / 30; n++; } }); } return tail / n; };
  const a = gap(0), b = gap(1); assert(b > a * 1.2, `5~8위 폭 ${a.toFixed(0)}m → ${b.toFixed(0)}m`);
});

test('프리셋: 6종 적용 · 이름 판별 · 취향/지형 설정은 유지', () => {
  const g = base(); g.Config.set('sound', false); g.Config.set('seed', 777);
  for (const n of ['BASELINE', 'RACE', 'PERSONALITY', 'FULL', 'BEGINNER', 'CHAOS']) { assert(g.Config.applyPreset(n)); assert.strictEqual(g.Config.presetName(), n); assert(g.CFG.sound === false && g.CFG.seed === 777); }
  g.Config.set('aggr', 0.7); assert.strictEqual(g.Config.presetName(), 'CUSTOM');
});

// ---------------- LAB 03 아이템 ----------------
// 평지에 플레이어(P)와 상대. 이벤트를 모아 본다
function ilab(over = {}) {
  const L = lab(Object.assign({ items: true, cubeFirst: 999, hybBoostKmh: 70 }, over)), ev = [];
  for (const n of ['itemUse', 'itemFire', 'itemEnd', 'itemCancel', 'itemHit', 'block', 'boom', 'touch']) L.g.Bus.on(n, (...a) => ev.push([n, ...a]));
  const p = L.add('P', -2500, 1200, { isPlayer: true });
  const go = (sec, each) => { for (let i = 0; i < Math.round(sec * 60); i++) { for (const r of L.race.racers) r.holding = true; if (each) each(); L.race.update(DT); } };
  const use = (r, id) => { r.bag = [id]; return L.race.items.use(r); };
  return Object.assign(L, { p, ev, go, use, n: name => ev.filter(e => e[0] === name).length });
}

test('아이템 보관함: 최대 2칸 · E=앞칸 · Q=교체 · 빈칸/카운트다운/예고 중에는 사용 안 됨', () => {
  const { race, p, go } = ilab(), I = race.items;
  assert(!I.use(p) && !I.swap(p));
  assert(I.give(p, 'bubble') && I.give(p, 'missile') && !I.give(p, 'nitro') && !I.give(p, 'x'));
  assert(I.swap(p)); assert.deepStrictEqual([...p.bag], ['missile', 'bubble']);
  race.phase = 'countdown'; assert(!I.use(p)); race.phase = 'run';
  assert(I.use(p) && p.cast.id === 'missile'); assert(!I.use(p) && !I.swap(p), '예고 중 중복 사용');
  go(0.8); assert.deepStrictEqual([...p.bag], ['bubble']);
  assert(I.use(p)); assert(p.fx.bubble && !p.bag.length);
});

test('아이템 공용 구조: 플레이어가 아닌 레이서도 같은 함수로 5종을 쓴다', () => {
  for (const id of ['nitro', 'bubble', 'missile', 'sound', 'stealth']) {
    const { race, add, use, go, ev } = ilab(); const a = add('AI', -2300, 1200);
    assert(use(a, id)); go(1.2);
    assert(ev.some(e => e[0] === 'itemFire' && e[1] === a && e[2] === id), id); assert.strictEqual(race.stats.item.used[id], undefined, '플레이어 통계에 섞임');
  }
});

test('니트로: 강하게 가속 + 공격 강화 → 기존 HYBRID CRASH로 이어진다 · 끝나면 종료', () => {
  const run = nitro => { const L = ilab(); if (nitro) L.use(L.p, 'nitro'); let mid = 0; L.go(1, () => { mid = L.p.vx; }); return { L, v: mid }; };
  const a = run(false), b = run(true);
  assert(b.v > a.v + 900, `일반 ${a.v | 0} 니트로 ${b.v | 0}`); assert(b.L.p.boostT > 0 && b.L.p.fx.nitro);
  b.L.go(1); assert(!b.L.p.fx.nitro && b.L.p.boostT <= 0, '끝난 뒤 강화가 남음');
  const c = ilab(), e = c.add('E', -2100, 1200), d0 = e.dur; c.use(c.p, 'nitro'); c.go(1.4);
  assert.strictEqual(c.crashes.length, 1); assert.strictEqual(e.dur, d0 - 1); assert.strictEqual(c.race.stats.item.crashWith.nitro, 1);
});

test('버블: CRASH 정확히 1회 방어 (같은 접촉 중복 없음) · 다음 공격은 맞는다', () => {
  const { race, p, add, use, go, n, crashes } = ilab({ bubbleDur: 10 });
  p.vx = 500; const a = add('A', -2700, 2600), d0 = p.dur; use(p, 'bubble');
  go(0.6); assert.strictEqual(n('block'), 1); assert.strictEqual(crashes.length, 0); assert.strictEqual(p.dur, d0); assert(!p.fx.bubble && p.state === 'race' && p.invT <= 0);
  assert(a.vx > p.vx);
  const b = add('B', p.x - 200, p.vx + 2000); go(0.4);
  assert.strictEqual(crashes.length, 1); assert.strictEqual(crashes[0].w, 'B'); assert.strictEqual(p.dur, d0 - 1); void b; void race;
});

test('버블: 몸싸움 ON에서 겹쳐 밀리는 동안에도 같은 상대의 공격은 한 번으로 센다', () => {
  const { p, add, use, go, n, crashes } = ilab({ body: true });
  p.vx = 500; add('A', -2600, 2300); use(p, 'bubble'); go(0.5);
  assert.strictEqual(n('block'), 1); assert.strictEqual(crashes.length, 0);
});

test('버블: 약한 몸싸움으로는 소모되지 않는다', () => {
  const { p, add, use, go, n } = ilab({ body: true, bubbleDur: 10 });
  add('A', -2560, 1500); use(p, 'bubble'); go(1.5);
  assert(n('touch') > 0, '접촉이 있어야 함'); assert(p.fx.bubble); assert.strictEqual(n('block'), 0);
});

test('버블: 미사일 · 소리폭탄도 1회 막는다', () => {
  for (const id of ['missile', 'sound']) {
    const { p, add, use, go, n } = ilab({ bubbleDur: 10 }); const e = add('E', -2200, 1200);
    use(e, 'bubble'); use(p, id); go(1.2);
    assert.strictEqual(n('block'), 1, id); assert(!e.fx.bubble && !e.fx.slow && e.grounded, id + ' 효과가 들어감'); assert.strictEqual(n('itemHit'), 0);
  }
});

test('미사일: 예고 뒤 발사 → 앞 상대 강한 감속 · 내구도/무적 변화 없음 · 한 명만', () => {
  const { race, p, add, use, go, ev } = ilab(); const a = add('A', -1900, 1300), b = add('B', -1500, 1300), d = a.dur;
  use(p, 'missile'); go(0.6); assert.strictEqual(race.items.missiles.length, 0, '예고 중 발사됨');
  let v0 = 0, v1 = 0; p.vx = 300; go(1.2, () => { if (a.fx.slow && !v1) v1 = a.vx; if (!a.fx.slow && !v1) v0 = a.vx; });
  assert(v1 < v0 * 0.45, `${v0 | 0} → ${v1 | 0}`); assert.strictEqual(a.dur, d); assert(a.invT <= 0 && a.state === 'race');
  assert(!b.fx.slow); assert.strictEqual(ev.filter(e => e[0] === 'itemHit').length, 1);
});

test('미사일 명중 → 무적 없이 바로 몸으로 CRASH 가능', () => {
  const { race, p, add, use, go, crashes } = ilab(); const a = add('A', -1900, 1500), d = a.dur; p.vx = 1500;
  use(p, 'missile'); go(2.6);
  assert.strictEqual(crashes.length, 1); assert.strictEqual(crashes[0].w, 'P'); assert.strictEqual(a.dur, d - 1); assert.strictEqual(race.stats.item.crashWith.missile, 1);
});

test('미사일: 점프로 피할 수 있다 (바닥에 붙어 달림) · 쏜 사람은 맞지 않는다', () => {
  const { p, add, use, go, n } = ilab({ missileLife: 2 }); const a = add('A', -1900, 1200);
  use(p, 'missile'); go(0.7); let j = false;
  go(1.5, () => { const m = a && p && !j; if (m) { a.jumpReq = 0.12; j = true; } });
  assert.strictEqual(n('itemHit'), 0); assert(!p.fx.slow && !a.fx.slow);
});

test('미사일: 느린 프레임(0.05s) · 최고 배속에서도 관통 누락 없음 · 쏜 사람보다 항상 빠름', () => {
  for (const off of [0, 20, 40, 60, 80, 100, 120]) {
    const L = ilab({ missileSpd: 2, missileCast: 0 }), a = L.add('A', -1900 + off, 300); L.p.vx = 3000; L.use(L.p, 'missile');
    for (let i = 0; i < 12; i++) { L.race.update(0.05); for (const m of L.race.items.missiles) assert(m.v > L.p.vx + 1000); }
    assert.strictEqual(L.n('itemHit'), 1, 'off ' + off); void a;
  }
});

test('미사일: 실제 굴곡 트랙에서 지면을 따라가고 시간이 지나면 사라진다', () => {
  const g = base(), race = new g.Race(77); race.phase = 'run'; const p = race.player; let seen = 0;
  for (let i = 0; i < 60 * 8; i++) { p.holding = true; if (i === 200) { p.bag = ['missile']; race.items.use(p); } race.update(DT); for (const m of race.items.missiles) { seen++; assert(Math.abs(m.y + g.MISSILE_R - race.world.terrain.heightAt(m.x)) < 1e-6); } }
  assert(seen > 5); assert.strictEqual(race.items.missiles.length, 0);
});

test('소리폭탄: 범위 안 여러 명 동시 · 뒤는 뒤로 · 앞은 앞으로 빨라지지 않음 · 범위 밖/시전자 무관 · 내구도 유지', () => {
  const { p, add, use, go, ev } = ilab({ soundRad: 12 });
  const b1 = add('B1', -2650, 1200), b2 = add('B2', -2750, 1200), f1 = add('F1', -2350, 1200), far = add('FAR', -1700, 1200), durs = [b1, b2, f1, far].map(r => r.dur);
  use(p, 'sound'); go(0.95); const v = f1.vx; assert(f1.grounded); go(0.1);
  const hits = [...ev.find(e => e[0] === 'boom')[3]].map(r => r.name).sort(); assert.deepStrictEqual(hits, ['B1', 'B2', 'F1']);
  assert(b1.vx < p.vx - 500 && b2.vx < p.vx - 400, '뒤쪽이 밀려나지 않음'); assert(f1.vx <= v && f1.vx > v * 0.75, `앞 ${v | 0}→${f1.vx | 0}`);
  assert(!f1.grounded && !b1.grounded && p.grounded); assert.deepStrictEqual([b1, b2, f1, far].map(r => r.dur), durs);
  go(2.4); assert(b1.grounded && !b1.fx.stun && b1.state === 'race', '다시 정상 주행');
});

test('은신: 뒤에서 오는 CRASH는 그냥 통과 (내구도 · 속도 그대로)', () => {
  const { p, add, use, go, n, crashes } = ilab({ body: true }); p.vx = 600; const a = add('A', -2800, 2600), d = p.dur;
  use(p, 'stealth'); let vmin = 1e9; go(0.8, () => { vmin = Math.min(vmin, p.vx); });
  assert(a.x > p.x, '통과해야 함'); assert.strictEqual(crashes.length, 0); assert.strictEqual(p.dur, d); assert(vmin >= 600); assert.strictEqual(n('touch'), 0);
});

test('은신: 내가 앞 상대를 들이받는 CRASH는 성립 · 해제 옵션 OFF/ON', () => {
  for (const brk of [false, true]) {
    const { race, p, add, use, go, crashes } = ilab({ body: true, stealthBreak: brk }); p.vx = 2600; const a = add('A', -2200, 900), d = a.dur;
    use(p, 'stealth'); go(0.4);
    assert.strictEqual(crashes.length, 1); assert.strictEqual(crashes[0].w, 'P'); assert.strictEqual(a.dur, d - 1); assert.strictEqual(!!p.fx.stealth, !brk); assert.strictEqual(race.stats.item.crashWith.stealth, 1);
  }
});

test('은신: 속도차가 모자라면 걸리지 않고 통과 · 겹친 채 끝나도 튕기지 않음 · 떨어진 뒤엔 몸싸움 복귀', () => {
  const { race, p, add, use, go, g } = ilab({ body: true, stealthDur: 0.5 }); let bumps = 0; g.Bus.on('bump', () => bumps++);
  p.vx = 1300; const a = add('A', -2460, 1300); use(p, 'stealth');
  go(0.7); assert(!p.fx.stealth); assert(Math.abs(p.x - a.x) < 2 * g.R + 20, '아직 겹쳐 있어야 하는 상황'); assert.strictEqual(bumps, 0);
  p.x = a.x - 300; p.x0 = p.x; go(0.1); p.vx = a.vx + 400; go(1.5); assert(bumps > 0, '몸싸움이 돌아오지 않음'); void race;
});

test('아이템 동시 효과: 은신+니트로 공격 · 버블+은신 · 미사일 예고 중 다른 효과 유지', () => {
  const { p, add, use, go, crashes } = ilab({ body: true }); const a = add('A', -1900, 1200);
  use(p, 'stealth'); use(p, 'nitro'); use(p, 'bubble'); assert(p.fx.stealth && p.fx.nitro && p.fx.bubble);
  go(1.3); assert.strictEqual(crashes.length, 1); assert.strictEqual(crashes[0].l, a.name);
  go(4); assert.strictEqual(Object.keys(p.fx).length, 0); assert.strictEqual(p.itemThrust, 1);
});

test('CRASH 피격: 시전 취소 + 지속 효과 종료, 보관 아이템은 유지', () => {
  const { race, p, add, go, n } = ilab(); p.vx = 400; add('A', -2700, 2600); p.bag = ['sound', 'bubble'];
  race.items.use(p); p.fx.stealth2 = { t: 0, T: 9 }; go(0.5);
  assert.strictEqual(n('itemCancel'), 1); assert(!p.cast && !Object.keys(p.fx).length); assert.deepStrictEqual([...p.bag], ['sound', 'bubble']); assert.strictEqual(n('boom'), 0);
});

test('BREAK 탈락: 시전·효과·보관함 정리, 이미 쏜 미사일은 계속', () => {
  const { race, p, add, go, n } = ilab({ endless: false }); p.vx = 400; p.dur = 1; add('A', -2600, 2600); p.bag = ['missile', 'bubble']; p.cast = { id: 'missile', t: 0, T: 2 };
  race.items.launch(p); go(0.5); assert(!p.alive); assert(!p.cast && !p.bag.length && !Object.keys(p.fx).length); assert.strictEqual(n('itemFire'), 0); go(0.2);
});

test('결승선 통과: 지속 효과와 보관함이 그대로 이어진다', () => {
  const g = base(); Object.assign(g.CFG, { endless: true, cubeFirst: 999, stealthDur: 999, itemInf: false }); g.CFG.stealthDur = 12;
  const race = new g.Race(31), p = race.player; race.phase = 'run'; let done = false;
  for (let i = 0; i < 60 * 120 && !done; i++) { p.holding = true; const f = race.finishFor(p); if (f && f.x - p.x < 400 && !p.fx.stealth) { p.bag = ['stealth', 'nitro']; race.items.use(p); } const k = p.finishes; race.update(DT); if (p.finishes > k) done = true; }
  assert(done); assert(p.fx.stealth); assert.deepStrictEqual([...p.bag], ['nitro']);
});

test('큐브: 첫 8초 → 이후 20초 간격 · PLAYER ONLY면 AI는 먹지도 없애지도 못함 · 가득 차면 못 먹음', () => {
  const g = base(); g.Config.applyItemPreset('PLAYER ONLY'); Object.assign(g.CFG, { endless: true }); assert(g.CFG.cubeFirst === 8 && g.CFG.cubeEvery === 20);
  const race = new g.Race(5), p = race.player; race.phase = 'run'; const at = [], takers = []; g.Bus.on('cubes', c => { at.push(race.time); }); g.Bus.on('cubeTake', r => takers.push(r));
  for (let i = 0; i < 60 * 100; i++) { p.holding = true; race.update(DT); }
  assert(Math.abs(at[0] - 8) < 0.1 && Math.abs(at[1] - 28) < 1.5 && Math.abs(at[2] - 48) < 3, at.join());
  assert(takers.length >= 1 && takers.every(r => r === p)); assert(p.bag.length >= 1 && p.bag.length <= 2); assert(race.racers.every(r => r === p || !r.bag.length));
});

const cubeAt = (x, o = {}) => Object.assign({ list: [{ x, y: -48, taken: new Set() }], endX: x }, o);
test('큐브: 고속(600km/h)으로 지나가도 먹는다 · 정해 둔 아이템이 나온다', () => {
  const { race, p } = ilab({ itemFix: 'sound' }); p.x = -2900; p.vx = 5000;
  race.items.groups = [cubeAt(-2500)];
  for (let i = 0; i < 6; i++) race.update(0.05);
  assert.deepStrictEqual([...p.bag], ['sound']);
});

test('무제한: 쓴 아이템이 뒤로 돌아 두 개를 번갈아 쓴다 · OFF면 소모', () => {
  const { race, p, go } = ilab({ itemInf: true }); p.bag = ['nitro', 'bubble'];
  assert(race.items.use(p) && race.items.use(p)); assert.deepStrictEqual([...p.bag], ['nitro', 'bubble']); assert(p.fx.nitro && p.fx.bubble); go(0.1);
});

test('아이템 설정: 프리셋을 바꿔도 유지 · 아이템별 기본값 복원', () => {
  const g = base(), C = g.Config; C.set('missileCast', 1.5); C.set('soundRad', 30); C.applyPreset('CHAOS'); assert(g.CFG.missileCast === 1.5 && C.presetName() === 'CHAOS');
  C.resetItem('missile'); assert(g.CFG.missileCast === 0.7 && g.CFG.soundRad === 30);
});

test('회귀: 아이템을 쓰지 않으면 LAB 02와 완전히 같은 레이스 (같은 Seed · 60초)', () => {
  const run = mk => { const g = mk(); g.CFG.endless = true; if (g.Config.applyItemPreset) g.Config.applyItemPreset('PLAYER ONLY'); const race = new g.Race(909), p = race.player; p.brain = new g.AIBrain(g.mulberry32(3), 'steady'); for (let i = 0; i < 60 * 63; i++) { p.brain.think(p, race, DT); race.update(DT); } return race.racers.map(r => [r.name, r.x, r.y, r.dur].join()).join('|'); };
  assert.strictEqual(run(base), run(require('../lab/race-02/tests/sim-harness.js')));
});

// ---------------- LAB 04 AI 아이템 ----------------
test('회귀: 큐브 · 소리폭탄을 빼면 LAB 03과 완전히 같은 레이스 (플레이어가 나머지 4종 사용 · 100초)', () => {
  const run = mk => { const g = mk(); if (g.Config.applyItemPreset) g.Config.applyItemPreset('PLAYER ONLY'); Object.assign(g.CFG, { endless: true, cubeFirst: 999, itemSafe: 0 }); const race = new g.Race(414), p = race.player, ids = ['nitro', 'missile', 'bubble', 'stealth']; let used = 0; p.brain = new g.AIBrain(g.mulberry32(3), 'steady');
    for (let i = 0; i < 60 * 100; i++) { p.brain.think(p, race, DT); if (i % 300 === 0) { p.bag = [ids[i / 300 % 4]]; if (race.items.use(p)) used++; } race.update(DT); } assert(used >= 10, '사용 ' + used); return race.racers.map(r => [r.name, r.x, r.y, r.dur].join()).join('|'); };
  assert.strictEqual(run(base), run(require('../lab/race-03/tests/sim-harness.js')));
});

test('소리폭탄: 높이 날아가고, 떨어진 뒤 0.5초 동안 눌러도 가속되지 않는다 · 니트로도 끊긴다', () => {
  const { p, add, use, go } = ilab(), a = add('A', -2350, 1200); use(p, 'sound'); go(0.9); a.bag = ['nitro']; a.fx.nitro = { t: 0, T: 5 }; let top = 0, land = 0, v0 = 0, t = 0; go(0.12);
  assert(a.fx.stun && !a.fx.nitro);
  go(2.5, () => { t += DT; top = Math.max(top, -a.y); if (a.grounded && !land) { land = t; v0 = a.vx; } if (land && t < land + 0.4) assert(a.vx <= v0 + 1, '스턴 중 가속'); });
  assert(top > 300, '높이 ' + top); assert(!a.fx.stun && a.vx > v0, '풀린 뒤 가속');
});

test('회귀: 바이옴 · 코인을 끄면 LAB 04와 완전히 같은 레이스 (AI 아이템 포함 · 100초)', () => {
  const run = mk => { const g = mk(); g.CFG.endless = true; const race = new g.Race(515), p = race.player; p.brain = new g.AIBrain(g.mulberry32(3), 'steady'); for (let i = 0; i < 60 * 100; i++) { p.brain.think(p, race, DT); race.update(DT); } return race.racers.map(r => [r.name, r.x, r.y, r.dur].join()).join('|'); };
  assert.strictEqual(run(base), run(require('../lab/race-04/tests/sim-harness.js')));
});

test('연속 피격 방지: 스턴 중 + 풀린 뒤 2초는 미사일도 소리폭탄도 안 맞고, 그 뒤엔 맞는다 · 0이면 끔', () => {
  for (const safe of [2, 0]) { const { race, p, add, go } = ilab({ itemSafe: safe }), I = race.items, a = add('A', -2350, 1200), hits = () => { let n = 0; const f = a.hitAt; a.hitAt = -50; a.x = p.x + 150; a.y = p.y; I.boom(p); if (a.hitAt > -50) n++; else a.hitAt = f; return n; };
    assert.strictEqual(hits(), 1); assert.strictEqual(hits(), safe ? 0 : 1, '스턴 중'); if (!safe) continue;
    for (let i = 0; i < 400 && a.fx.stun; i++) go(1 / 60); assert(!a.fx.stun); go(1.8); assert.strictEqual(hits(), 0, '풀린 뒤 1.8초'); assert(!I.hittable(a, p)); go(0.4); assert.strictEqual(hits(), 1, '2.2초'); }
});

test('큐브: 개체마다 따로 먹는다 · 한 큐브는 한 번만 · 플레이어가 지나간 뒤에 오는 AI도 먹는다', () => {
  const { race, p, add, go } = ilab({ aiUse: false }), a = add('A', -2300, 1200), b = add('B', -2950, 1200); p.x = -2400;
  race.items.groups = [cubeAt(-2100)]; const c = race.items.groups[0].list[0];
  go(0.35); assert(a.bag.length === 1 && p.bag.length === 1 && !b.bag.length, [a, p, b].map(r => r.bag.length).join()); assert(race.items.groups.length === 1, '뒤의 AI 몫이 사라짐');
  go(0.8); assert.strictEqual(b.bag.length, 1); assert.strictEqual(c.taken.size, 3);
  go(1); assert([a, p, b].every(r => r.bag.length === 1)); assert.strictEqual(race.items.groups.length, 0, '모두 지나가면 치운다');
});

test('큐브: 아주 높이 날거나 탈선 중이어도 8명 모두 먹는다 · 실제 트랙에서 빈칸이 있는데 놓치는 레이서가 없다', () => {
  const { race, p, add, go } = ilab({ aiUse: false }), a = add('A', -2300, 1200); p.y = -3000; a.state = 'derail'; a.derailT = 9; race.items.groups = [cubeAt(-2100)];
  go(0.6); assert(p.bag.length === 1 && a.bag.length === 1);
  let passed = 0; for (const s of [5, 6]) { const g = base(); g.CFG.endless = true; const r = new g.Race(s), G = []; g.Bus.on('cubes', c => G.push(c));
    run(g, r, 70, q => { q.holding = true; for (const o of r.racers) { if (o.alive && r.time % 1 < 0.02) o.bag = []; for (const c of G) for (const k of c.list) if (o.alive && o.lastX < k.x && o.x >= k.x && o.lastX > k.x - 400) { passed++; assert(k.taken.has(o.id) || o.bag.length === 2, o.name + ' 놓침'); } o.lastX = o.x; } }); }
  assert(passed > 60, '통과 ' + passed);
});

test('확률: 순위 표 그대로 · 역할 가중치는 곱한 뒤 합 100% · 1위는 미사일 0% · 플레이어는 역할 무관', () => {
  const g = base(), race = new g.Race(8), I = race.items, L = race.racers; race.phase = 'run'; L.forEach((r, i) => { r.x = 9000 - i * 100; r.role = null; });
  const at = (r, rank) => { const o = L.filter(q => q !== r); o.splice(rank - 1, 0, r); o.forEach((q, i) => { q.x = 9000 - i * 100; }); return [...I.odds(r)].map(v => +(v * 100).toFixed(6)); }, ai = L.find(r => r.brain);
  for (const r of [ai, race.player]) { assert.deepStrictEqual(at(r, 1), [10, 25, 0, 50, 15]); assert.deepStrictEqual(at(r, 4), [20, 25, 20, 20, 15]); assert.deepStrictEqual(at(r, 5), [30, 10, 30, 10, 20]); assert.deepStrictEqual(at(r, 6), [40, 5, 25, 5, 25]); assert.deepStrictEqual(at(r, 8), [40, 5, 25, 5, 25]); }
  ai.role = 'JOKER'; const w = [40 * 0.8, 5 * 0.5, 25 * 1.4, 5 * 2, 25 * 1.1], s = w.reduce((a, b) => a + b); at(ai, 8).forEach((v, i) => assert(Math.abs(v - w[i] / s * 100) < 1e-4));
  g.CFG.rankOdds = g.CFG.roleOdds = false; assert.deepStrictEqual(at(ai, 1), [20, 20, 20, 20, 20]);
  // 12명 · TOP 6: 뜻이 유지된다
  g.CFG.surviveRank = 6; assert.deepStrictEqual([1, 2, 5, 6, 7, 8, 9, 12].map(k => I.band(k, 12)), ['LEAD', 'SAFE', 'SAFE', 'CUT', 'OUT', 'OUT', 'TAIL', 'TAIL']);
});

// 실제 트랙에서 AI 전체를 굴린다
function aiRace(preset, seeds, secs, each, over = {}) {
  const out = []; for (const s of seeds) { const g = base(); g.Config.applyItemPreset(preset); Object.assign(g.CFG, { endless: true }, over); const race = new g.Race(s), ev = []; g.Bus.on('itemUse', (r, id) => ev.push({ r, id, t: race.time })); const got = new Map(); g.Bus.on('itemGet', r => got.set(r, race.time));
    if (each) each(g, race, ev, got); run(g, race, secs, p => { p.holding = true; }); out.push({ g, race, ev, sum: race.stats.summary(race) }); } return out;
}
test('AI: 가진 것만 · 얻자마자 쓰지 않고 · 5종을 모두 쓴다 · 플레이어 집계와 섞이지 않는다', () => {
  const ids = new Set(); let n = 0, fast = 0;
  for (const { race, sum } of aiRace('STRATEGY', [51, 52, 53], 100, (g, race, ev, got) => g.Bus.on('itemUse', (r, id) => { assert.strictEqual(r.bag[0], id); if (r.isPlayer) return; n++; ids.add(id); if (race.time - got.get(r) < 0.3 && r.bag.length === 1) fast++; }))) {
    const a = sum.itemAll.ai; assert(a.got > 5); assert.strictEqual(Object.values(sum.item.used).length, 0); assert.strictEqual(Object.values(a.byRank).reduce((s, o) => s + Object.values(o).reduce((p, v) => p + v, 0), 0), a.got); assert(race.racers.every(r => r.bag.length <= 2));
  }
  assert(n > 20 && ids.size === 5, n + ' ' + [...ids]); assert.strictEqual(fast, 0, '얻자마자 사용');
});

test('AI 끄기: 사용 OFF면 갖고만 있다 · 무제한은 AI에게 적용되지 않는다 · AI 고정 아이템', () => {
  const [a] = aiRace('STRATEGY', [61], 60, null, { aiUse: false }); assert(a.ev.length === 0 && a.race.racers.some(r => !r.isPlayer && r.bag.length));
  const { race, add, use, go } = ilab({ itemInf: true, aiUse: false }), q = add('AI', -2300, 1200); assert(use(q, 'nitro')); go(0.1); assert.strictEqual(q.bag.length, 0); void race;
  const [b] = aiRace('STRATEGY', [62], 40, null, { aiFix: 'stealth' }); assert.deepStrictEqual(Object.keys(b.sum.itemAll.ai.used), ['stealth']);
});

test('집중 방지: 한 대상을 5초 안에 노리는 AI는 제한 수까지 · 첫 라운드 공격은 줄어든다', () => {
  let over = 0, atk = 0;
  aiRace('CHAOS', [71, 72], 90, (g, race) => g.Bus.on('itemUse', (r, id) => { if (r.isPlayer || id !== 'missile') return; atk++; const q = race.items.aims, m = new Map(); for (const a of q) if (race.time - a.t < 5) { if (!m.has(a.id)) m.set(a.id, new Set()); m.get(a.id).add(a.by); } for (const s of m.values()) if (s.size > 1) over++; }), { itemFocus: 1, aiFix: 'missile' });
  assert(atk > 8, '공격 ' + atk); assert.strictEqual(over, 0);
});

test('첫 라운드: AI는 막는 용도로만 쓴다 · 2라운드에 한꺼번에 쏟아내지 않는다 · CHAOS는 처음부터 쓴다', () => {
  let after = 0, burst = 0;
  for (const { ev } of aiRace('STRATEGY', [101, 102, 103, 104], 120, (g, race, ev) => {
    g.Bus.on('finish', () => { if (!ev.t1) ev.t1 = race.time; });
    g.Bus.on('itemUse', (r, id) => { if (race.curFin === 0) assert(r.isPlayer || id === 'bubble' || id === 'stealth', '첫 라운드에 ' + id); else after++; });
  })) { const t = ev.filter(e => ev.t1 && e.t > ev.t1 && e.t < ev.t1 + 9); for (const a of t) burst = Math.max(burst, new Set(t.filter(v => v.t >= a.t && v.t < a.t + 0.25).map(v => v.r)).size); }
  assert(after > 10, '2라운드 이후 ' + after); assert(burst <= 2, '2라운드 시작 뒤 같은 순간에 ' + burst + '명');
  assert(aiRace('CHAOS', [101], 40)[0].ev.some(e => /nitro|missile|sound/.test(e.id)));
});

test('경쟁 공정성: AI 아이템으로도 내구도는 CRASH로만 줄고 NaN이 없다 (CHAOS 2분)', () => {
  let lost = 0; aiRace('CHAOS', [81], 120, (g, race) => { const hit = new Set(); g.Bus.on('crash', (w, l) => hit.add(l)); const u = race.update.bind(race); race.update = dt => { const d = race.racers.map(r => [r, r.dur]); hit.clear(); u(dt); for (const [r, v] of d) { assert(Number.isFinite(r.x + r.y + r.vx + r.vy)); if (r.dur < v && !hit.has(r)) lost++; } }; });
  assert.strictEqual(lost, 0);
});

test('아이템 프리셋: 5종 적용 · 이름 판별 · 주행 프리셋과 아이템 수치는 그대로 · 같은 Seed는 같은 결과', () => {
  const g = base(), C = g.Config; C.set('missileCast', 1.2); C.applyPreset('RACE');
  for (const n of ['PLAYER ONLY', 'BASIC', 'STRATEGY', 'BEGINNER', 'CHAOS']) { assert(C.applyItemPreset(n)); assert.strictEqual(C.itemPresetName(), n); assert(C.presetName() === 'RACE' && g.CFG.missileCast === 1.2); }
  C.set('itemAct', 0.3); assert.strictEqual(C.itemPresetName(), 'CUSTOM'); assert.strictEqual(base().Config.itemPresetName(), 'STRATEGY', '기본값');
  const k = () => aiRace('STRATEGY', [91], 60)[0].race.racers.map(r => [r.name, r.x, r.dur, r.bag].join()).join('|'); assert.strictEqual(k(), k());
});

// ---------------- LAB 05 바이옴 · 코인 ----------------
const bio = (b, over = {}, seed = 7) => { const g = make(); Object.assign(g.CFG, { endless: true, items: false }, over); const race = new g.Race(seed, b); race.phase = 'run'; return { g, race, p: race.player }; };
const solo = (b, over, seed) => { const o = bio(b, over, seed); o.race.refill = () => {}; o.race.racers = [o.p]; return o; };
const put = (p, x, race, vx) => { p.x = p.x0 = x; p.y = p.y0 = race.world.terrain.heightAt(x) - 26; p.vx = vx; p.vy = 0; p.grounded = true; p.noSnapT = 0; };

test('바이옴 순서: R1 ORIGINAL → 나머지 5개 1번씩 → 6개씩 재셔플 · 연속 중복 없음 · 셔플 OFF · 강제 · 골라 시작', () => {
  const g = make(), orders = new Set();
  for (let s = 1; s <= 200; s++) {
    const p = new g.BiomePlan(s), L = Array.from({ length: 24 }, (_, i) => p.get(i)); orders.add(L.slice(1, 6).join());
    assert.strictEqual(L[0], 'ORIGINAL'); for (const a of [0, 6, 12, 18]) assert.strictEqual(new Set(L.slice(a, a + 6)).size, 6, L.join()); for (let i = 1; i < 24; i++) assert.notStrictEqual(L[i], L[i - 1]);
  }
  assert(orders.size > 60);
  g.CFG.biomeShuffle = false; assert.deepStrictEqual([0, 1, 2, 3, 4, 5, 6].map(i => new g.BiomePlan(3).get(i)), [...g.BIOMES, 'ORIGINAL']);
  const q = new g.BiomePlan(3, 'SKY'); assert.strictEqual(q.get(0), 'SKY'); g.CFG.biomeForce = 'ICE'; assert.deepStrictEqual([q.get(0), q.get(1), q.get(2)], ['SKY', 'ICE', 'ICE']);
});

test('물리는 각자의 위치로: 플레이어가 ICE에 들어가도 뒤의 AI는 이전 바이옴 물리 · 경계에서 값이 튀지 않는다', () => {
  const { race, p, g } = solo('ORIGINAL', { biomeForce: 'ICE' }); race.gen.ensure(90000); const z = race.world.zones[1], a = new g.Racer({ name: 'A', hue: 0, x: z.x0 - 500, y: race.world.terrain.heightAt(z.x0 - 500) - 26, vx: 1500 }); race.racers.push(a);
  put(p, z.x0 + 3000, race, 2000); race.update(DT); assert(p.env.dr === g.CFG.iceDrag && a.env.dr === 1);
  let last = null; const o = {}; for (let x = z.x0 - 2000; x < z.x0 + 2000; x += 10) { race.world.env.at(x, o); if (last !== null) assert(Math.abs(o.dr - last) < 0.02); last = o.dr; }
});

test('공중에서 바이옴 경계를 넘어도 위치 · 속도가 이어진다', () => {
  for (const b of ['SPACE', 'SKY', 'ICE', 'VOLCANO', 'CITY']) { const { race, p } = solo('ORIGINAL', { biomeForce: b }); race.gen.ensure(90000); const z = race.world.zones[1]; put(p, z.x0 - 900, race, 2400); p.y -= 300; p.vy = -600; p.grounded = false; let crossed = false, air = false;
    for (let i = 0; i < 120; i++) { const x = p.x, y = p.y, v = Math.hypot(p.vx, p.vy); race.update(DT); if (!crossed && p.x > z.x0) { crossed = true; air = !p.grounded; } assert(Math.hypot(p.x - x, p.y - y) < v / 60 + 25, b + ' 순간이동'); } assert(crossed && air, b); }
});

test('SKY: 최고점 뒤로 결승선까지 한 번도 오르지 않는다 · 모두 정상에 도착 · 고도 1→0', () => {
  for (const s of [1, 2, 3, 4, 5, 6, 7, 8]) { const { race, p } = solo('SKY', {}, s), z = race.world.zones[0], T = race.world.terrain, E = race.world.env; assert(z.endY > z.peakY + 3000);
    for (let x = z.peakX + 10; x < z.x1 + 500; x += 10) assert(T.heightAt(x) >= T.heightAt(x - 10) - 0.01, 'x=' + (x - z.peakX));
    assert(E.altitude(z.peakX, z.peakY) === 1 && E.altitude(z.x1 - 1, T.heightAt(z.x1)) < 0.02 && E.altitude(3000, T.heightAt(3000) - 26) < 0.02);
    p.vx = 300; let t = 0, top = 0; while (p.x < z.peakX && t < 12) { p.holding = true; race.update(DT); t += DT; top = Math.max(top, p.vx); } assert(t < 8, '정상까지 ' + t.toFixed(1)); }
});

test('SPACE: 같은 점프가 저중력에서 훨씬 길고 고중력에서 짧다 · 고중력은 볼록한 지형에서도 붙어 달린다 · 예측도 맞는다', () => {
  const fly = kind => { const { race, p } = solo('SPACE', { coins: false }); race.gen.ensure(60000); const s = race.world.zones[0].subs.find(q => q.kind === kind); put(p, s.x1 + 850, race, 1600); p.env = race.world.env.at(p.x, p.env); p.doJump(); let t = 0; while (!p.grounded && t < 5) { race.update(DT); t += DT; } return t; };
  const lo = fly('LOW'), hi = fly('HIGH'); assert(lo > 1 && hi < 0.6 && lo > hi * 2, lo + ' / ' + hi);
  const air = stick => { const { race, p } = solo('SPACE', { coins: false, spaceStick: stick, spaceHigh: 1 }), s = (race.gen.ensure(60000), race.world.zones[0].subs.find(q => q.kind === 'HIGH')); put(p, s.x1 + 800, race, 2200); let n = 0, k = 0; while (p.x < s.x2 - 900) { p.holding = true; race.update(DT); k++; if (!p.grounded) n++; } return n / k; };
  assert(air(true) < 0.1 && air(false) > 0.25, air(true) + ' / ' + air(false));
});

test('CITY: 감속 발판은 22%쯤 느려지고 CRASH·내구도와 무관 · 뛰어넘으면 멀쩡하고 가속 발판에 내린다', () => {
  let hops = 0, boosts = 0;
  for (const s of [1, 2, 3, 4]) { const { race, p, g } = solo('CITY', { coins: false }, s); race.gen.ensure(60000); const pad = race.world.pads.find(q => q.type === 'slow' && q.x1 > 6000);
    put(p, pad.x1 - 300, race, 2100); const d = p.dur; let v = 0; for (let i = 0; i < 40; i++) { if (p.x < pad.x1) v = p.vx; p.holding = true; race.update(DT); } assert(p.vx < v * 0.86 && p.vx > v * 0.66 && p.dur === d, p.vx / v + '');
    put(p, pad.x1 - 900, race, 2100); pad.used.clear(); const got = []; g.Bus.on('pad', (r, q) => got.push(q.type)); p.holding = true; while (p.x < pad.x1 - 150) race.update(DT); p.doJump(); p.holding = false; for (let i = 0; i < 70; i++) race.update(DT); if (!got.includes('slow')) hops++; if (got.includes('speed')) boosts++; }
  assert(hops === 4 && boosts >= 3, hops + ' / ' + boosts);
});

test('VOLCANO: 분화구는 거기서 직접 점프할 때만 · 붉은 곳 = 슈퍼점프+⚡ · 검은 곳 = 스턴, 내구도 그대로', () => {
  const at = hot => { const o = solo('VOLCANO', { coins: false }); o.race.gen.ensure(90000); o.c = o.race.world.craters.find(c => c.hot === hot); return o; };
  for (const hot of [true, false]) { const { race, p, c } = at(hot); put(p, c.x1 - 200, race, 1800); while (p.x < c.x2 + 50) race.update(DT); assert(p.grounded && !p.superAir && !p.fx.stun && p.boostT <= 0, '지나가기만 하면 아무 일도 없다'); }
  { const { race, p, c } = at(true); put(p, c.x1 + 100, race, 1800); p.jumpReq = 0.1; race.update(DT); assert(p.superAir && p.vy < -1700 && p.vx > 2100); let top = 0, t = 0; const y0 = p.y;
    while (!p.grounded) { race.update(DT); t += DT; top = Math.max(top, y0 - p.y); assert(p.boostT > 0); } assert(top > 600 && t > 1.2 && p.boostT > 0, top + ' ' + t); for (let i = 0; i < 60; i++) race.update(DT); assert(!p.superAir); }
  { const { race, p, c } = at(false); put(p, c.x1 + 100, race, 1800); const d = p.dur; p.jumpReq = 0.1; race.update(DT); assert(p.fx.stun && p.dur === d && p.vx < 1600 && p.vx > 1200 && p.boostT <= 0); let s = 0; while (p.fx.stun) { race.update(DT); s += DT; } assert(s < 1.1, '스턴 ' + s); }
});

test('ICE: 손을 떼도 속도가 훨씬 오래 가고 스스로 내는 힘은 약하다 · 기믹 OFF면 보통', () => {
  const flat = (T, v) => { for (let i = 0; i < T.ys.length; i++) T.ys[i] = 0; };
  const go = (gim, hold, v, n = 120) => { const { race, p } = solo('ICE', { coins: false, gimIce: gim }); flat(race.world.terrain); race.world.pads = []; put(p, 2000, race, v); p.holding = hold; for (let i = 0; i < n; i++) race.update(DT); return p.vx; };
  assert(go(true, false, 2000) > go(false, false, 2000) * 1.15); assert(go(true, true, 600, 40) - 600 < (go(false, true, 600, 40) - 600) * 0.8);
});

test('코인: 따로 세고(보유/누적/약탈) 100에서 멈춰도 계속 먹는다 · 각자 먹는다 · 보너스는 속도에만', () => {
  const { race, p, g } = bio('ORIGINAL'); const C = race.coins, a = race.racers.find(r => !r.isPlayer); C.list = []; for (let i = 0; i < 130; i++) C.put(p.x, p.y, false); a.x = a.x0 = p.x; a.y = a.y0 = p.y; C.step();
  assert.deepStrictEqual([p.coins, p.coinGot, a.coins, a.coinGot], [100, 130, 100, 130]); C.step(); assert.strictEqual(p.coinGot, 130); assert(Math.abs(Math.sqrt(p.coinMul) - 1.06) < 1e-9);
  const v = (c => { p.coins = c; C.step(); p.grounded = true; p.vy = 0; p.doJump(); return p.vy; }); assert.strictEqual(v(0), v(100));
});

test('코인: 결승선을 넘어도 유지 · 새 레이스에서 0 · 바닥 주행만으로 공중 코인을 다 먹지는 못한다', () => {
  const { race, p } = solo('ORIGINAL'); let air = 0, got = 0, r1 = -1; const C = race.coins, seen = new Set();
  for (let i = 0; i < 60 * 70; i++) { for (const c of C.list) if (c.air && !seen.has(c) && c.x < p.x - 200) { seen.add(c); air++; if (c.t && c.t.has(p.id)) got++; } p.holding = p.grounded; race.update(DT); if (p.passed && r1 < 0) r1 = p.coins; }
  assert(p.coins > 0 && p.coins === Math.min(100, p.coinGot)); assert(air > 20 && got < air * 0.5, got + '/' + air); assert.strictEqual(new (make().Race)(3).player.coins, 0);
});

test('CRASH 약탈: 속도차로 20~40% · BREAK면 전부 · 100개여도 빼앗는다 · OFF · 안내 구체는 사건을 내지 않는다', () => {
  const { race, g } = bio('ORIGINAL'), [a, b] = race.racers, R = g.CoinSystem.rate, ev = []; g.Bus.on('steal', (w, l, n, k) => ev.push([n, k]));
  assert.deepStrictEqual([0, 50, 100, 250, 400].map(d => +R(d).toFixed(3)), [0.2, 0.2, 0.25, 0.4, 0.4]);
  a.coins = 90; b.coins = 60; race.coins.steal(a, b, 100, false); assert.deepStrictEqual([a.coins, b.coins, a.coinStole, b.coinLost], [100, 45, 15, 15]); race.coins.steal(a, b, 100, true); assert(b.coins === 0 && a.coins === 100 && a.coinStole === 60);
  race.coins.steal(a, b, 100, true); b.coins = 50; g.CFG.steal = false; race.coins.steal(a, b, 100, true); assert(b.coins === 50); assert.deepStrictEqual(ev, [[15, false], [45, true]]); g.CFG.steal = true;
  const n = []; g.Bus.on('jump', r => n.push(r.name)); race.gen.ensure(race.gen.x + 30000); race.coins.lay(race.gen.x); race.coins.lay(race.gen.x); assert(!n.includes('guide'));
});

test('실제 CRASH에서 약탈이 일어난다', () => {
  const { race, p, g, add, crashes } = lab({ coins: true }), a = add('A', -2500, 2200), b = add('B', -2300, 1200); race._player = a; b.coins = 50; a.boostT = 2; for (let i = 0; i < 60 && !crashes.length; i++) race.update(DT); assert(crashes.length === 1 && b.coins < 50 && a.coins + b.coins === 50);
});

test('LAB: 다음 바이옴을 바로 바꾸면 그 라운드 지형이 새로 만들어지고 이어 달린다 · 고른 바이옴에서 시작', () => {
  const { race, p } = bio('ORIGINAL'); race.gen.ensure(70000); const z1 = race.world.zones[1], x = z1.snap.x, T = race.world.terrain, before = T.heightAt(x - 20);
  assert.strictEqual(race.setNextBiome('SKY'), 2); const z = race.world.zones[1]; assert(z.biome === 'SKY' && z.x0 === z1.x0 && T.heightAt(x - 20) === before && race.world.finishes.filter(f => f.idx === 1).length <= 1);
  race.setNextBiome('ICE'); assert.strictEqual(race.world.zones[1].biome, 'ICE'); for (let q = x - 50; q < x + 300; q += 10) assert(Math.abs(T.heightAt(q) - T.heightAt(q - 10)) < 20);
  for (let i = 0; i < 60 * 50; i++) { p.holding = p.grounded; race.update(DT); } assert(race.zoneOf(p).idx >= 1); for (const b of ['CITY', 'SPACE', 'VOLCANO', 'SKY', 'ICE']) assert.strictEqual(bio(b).race.zoneOf(bio(b).p).biome, b);
});

test('긴 주행: 6개 바이옴을 이어서 8분 · 값이 깨지지 않고 배열이 쌓이지 않는다', () => {
  const { race, g } = bio(undefined, { items: true }, 88), p = race.player, seen = new Set(); p.brain = new g.AIBrain(g.mulberry32(5), 'steady');
  for (let i = 0; i < 60 * 480; i++) { p.brain.think(p, race, DT); race.update(DT); seen.add(race.zoneOf(p).biome); for (const r of race.racers) assert(Number.isFinite(r.x + r.y + r.vx + r.vy)); const t = race.world.terrain; if (i % 60 === 0) for (const r of race.racers) if (r.alive) assert(r.y < t.heightAt(r.x) + 40, '바닥 아래'); }
  assert.strictEqual(seen.size, 6); assert(race.coins.list.length < 900 && race.world.craters.length < 60 && race.world.zones.length < 6 && race.gen.marks.length < 80, [race.coins.list.length, race.world.craters.length, race.world.zones.length, race.gen.marks.length].join()); assert(race.world.terrain.ys.length < 12000);
});

test('생존 TOP 5: 5등까지 통과 · 6등부터 탈락', () => {
  const g = make(), race = new g.Race(7), p = race.player; assert.strictEqual(g.CFG.surviveRank, 5); p.brain = new g.AIBrain(g.mulberry32(3), 'steady'); let res = null; g.Bus.on('roundEnd', (f, r) => { res = res || r; });
  for (let i = 0; i < 60 * 60 && !res; i++) { p.brain.think(p, race, DT); race.update(DT); } assert.deepStrictEqual([...res].map(r => !!r.q), [...res].map((r, i) => i < 5)); assert(res.length > 5);
});

test('같은 Seed는 같은 바이옴 레이스', () => { const f = () => { const { race, p } = bio(undefined, { items: true }, 12); for (let i = 0; i < 3600; i++) { p.holding = p.grounded; race.update(DT); } return race.racers.map(r => [r.x, r.y, r.coins].join()).join('|'); }; assert.strictEqual(f(), f()); });

// ---------------- LAB 06 조작 ----------------
// 긴 평지(바이옴 OFF)에서 플레이어 혼자. act(t) → { down, press, brake }
const pad1 = (over = {}) => { const g = make(); Object.assign(g.CFG, { endless: true, items: false, coins: false, biomes: false }, over); const race = new g.Race(7), p = race.player; race.phase = 'run'; race.refill = () => {}; race.racers = [p];
  race.world.terrain.ys.fill(0); race.world.pads = []; race.world.finishes = []; Object.assign(p, { x: 600, x0: 600, y: -g.R, y0: -g.R, vx: 1700, vy: 0, grounded: true });
  const ctl = new g.Control(), land = []; g.Bus.on('land', (r, q, i) => land.push({ q, airT: i.airT })); let prev = false, t = 0;
  const go = (sec, fn = () => false) => { for (let i = 0; i < Math.round(sec * 60); i++) { let a = fn(t); if (typeof a !== 'object') a = { down: a }; const press = a.press !== undefined ? a.press : a.down && !prev; prev = a.down; ctl.drive(p, DT, a.down, press, a.brake); race.update(DT); t += DT; if (a.after) a.after(); } };
  return { g, race, p, ctl, land, go }; };
const hop = (mode, hold, over) => { const o = pad1(Object.assign({ ctlMode: mode }, over)); let top = 0, air = 0; o.go(1.3, t => ({ down: t < hold, after: () => { top = Math.max(top, -o.p.y - o.g.R); if (!o.p.grounded) air += DT; } })); return { top, air, land: o.land, jumps: o.p.s.jumps }; };

// LAB 07은 화산 · ICE 앞부분을 바꿨으므로 초반에 그 둘이 없는 Seed로 비교한다
test('CLASSIC = LAB 05와 완전히 같은 레이스 (같은 입력 · 100초) · AI도 그대로', () => {
  const run = (mk, via) => { const g = mk(); Object.assign(g.CFG, { endless: true, surviveRank: 5 }, via ? { ctlMode: 'CLASSIC', spaceAir: 0, volAir: 0, finishHeal: 1 } : {}); const race = new g.Race(617), p = race.player, b = g.mulberry32(3), ctl = via && new g.Control(); let on = true, n = 0;
    for (let i = 0; i < 6000; i++) { if (--n < 0) { on = !on; n = b.int(5, 90); } if (b() < 0.01) p.jumpReq = 0.12; if (via) ctl.drive(p, DT, on, false, true); else p.holding = on; race.update(DT); } return race.racers.map(r => [r.name, r.x, r.y, r.dur, r.coins].join()).join('|'); };
  assert.strictEqual(run(make, true), run(require('../lab/race-05/tests/sim-harness.js'), false));
});

test('AUTO: 손을 대지 않아도 CLASSIC에서 계속 누른 것과 같은 속도로 달리고, 착지 벌점이 없다', () => {
  const a = pad1(), c = pad1({ ctlMode: 'CLASSIC' }); a.go(4); c.go(4, () => true); assert(Math.abs(a.p.x - c.p.x) < 2 && a.p.vx > 1500, a.p.x + ' ' + c.p.x);
  const o = bio(undefined, {}, 5), ctl = new o.g.Control(), q = []; o.g.Bus.on('land', (r, k) => { if (r.isPlayer) q.push(k); }); for (let i = 0; i < 60 * 60; i++) { ctl.drive(o.p, DT, false, false); o.race.update(DT); } assert(q.length > 5 && q.every(k => k === 'normal'), q.join());
});

test('점프: 짧은 탭도 온전히 뜬다 · B는 유예 뒤 얕아진다 · A는 최고점이 그대로 · 같은 홀드로 PERFECT까지', () => {
  const tap = hop('AUTO B', 0.07), B = hop('AUTO B', 2), A = hop('AUTO A', 2), full = hop('AUTO A', 0.01);
  assert(tap.jumps === 1 && Math.abs(tap.top - full.top) < 3, tap.top + '/' + full.top); assert(Math.abs(A.top - full.top) < 3 && A.air < full.air - 0.02, 'A ' + A.top); assert(B.top < full.top - 12 && B.air < A.air - 0.03, `B ${B.top.toFixed(0)} ${B.air.toFixed(2)}`);
  assert(hop('AUTO B', 2, { ctlGrace: 0 }).top < B.top); for (const m of ['AUTO A', 'AUTO B']) { const r = hop(m, 0.6); assert.strictEqual(r.land[0].q, 'perfect', m + JSON.stringify(r)); }
});

test('착지할 때 누르고 있어도 다시 뛰지 않는다 · 다음 비행에서도 저절로 낙하 가속하지 않는다 · 프레임 사이의 탭도 점프', () => {
  const o = pad1(); o.go(4, () => true); assert.strictEqual(o.p.s.jumps, 1); assert(o.land.length === 1 && o.p.grounded); o.p.y -= 300; o.p.grounded = false; o.p.airTime = 0.2; o.go(0.2, () => true); assert(!o.p.airHeld && !o.ctl.dive);
  const q = pad1(); q.go(0.02, () => ({ down: false, press: true })); q.go(0.1); assert.strictEqual(q.p.s.jumps, 1);
});

test('착지 직전에 새로 누르면 PERFECT를 망치지 않고 착지하자마자 점프 · 쿨다운 중에 눌러 기다리면 풀리는 순간 점프', () => {
  const o = pad1({ jumpCd: 0.3 }); let rel = 0, re = 0; o.go(1.2, () => { const t = o.p.pred ? o.p.pred.t : 9; if (o.p.s.jumps === 1 && !rel && t < 0.16) rel = 1; if (rel && !re && t < 0.07) re = 1; return !rel || !!re; }); assert(o.land[0].q === 'perfect' && o.p.s.jumps === 2, JSON.stringify(o.land) + o.p.s.jumps);
  const w = pad1(); w.go(0.02, () => ({ down: true, press: true })); w.p.jumpCd = 0.9; w.p.y = -w.g.R; w.p.vy = 0; w.p.grounded = true; w.p.noSnapT = 0; w.go(0.1); w.go(0.5, () => true); assert.strictEqual(w.p.s.jumps, 1); w.go(0.5, () => true); assert.strictEqual(w.p.s.jumps, 2); w.go(1.5, () => true); assert.strictEqual(w.p.s.jumps, 2);
});

test('지형에서 떠오른 순간: 0.1초 안에 누르면 점프, 그 뒤에 누르면 바로 낙하 가속', () => {
  const at = air => { const o = pad1(); o.p.y -= 200; o.p.vy = -300; o.p.grounded = false; o.p.airTime = air; o.p.noSnapT = 0; o.go(0.15, () => true); return o; };
  assert.strictEqual(at(0.04).p.s.jumps, 1); const o = at(0.3); assert(o.p.s.jumps === 0 && o.p.airHeld);
});

test('슈퍼점프: 누르고 있어도 최고점까지 높이를 잃지 않는다 · 떼었다 다시 누르면 B는 바로 가속', () => {
  const fly = act => { const { g, race, p } = solo('VOLCANO', { coins: false, ctlMode: 'AUTO B' }); race.gen.ensure(90000); const c = race.world.craters.find(c => c.hot), ctl = new g.Control(); put(p, c.x1 + 100, race, 1800); const y0 = p.y; let top = 0, prev = false, held = 0; for (let i = 0; i < 60; i++) { const d = act(i); ctl.drive(p, DT, d, d && !prev); prev = d; race.update(DT); top = Math.max(top, y0 - p.y); if (p.airHeld && !held) held = i; } assert(p.s.jumps === 1); return { top, held }; };
  const tap = fly(i => i < 3), hold = fly(() => true), again = fly(i => i < 3 || i > 12); assert(Math.abs(tap.top - hold.top) < 3, tap.top + '/' + hold.top); assert(again.held >= 13 && again.held < 17 && again.top < tap.top - 40, JSON.stringify(again));
});

test('CRASH 중에 누르고 있었어도 꼬이지 않는다: 복귀 뒤 저절로 달리고, 새로 눌러야 점프', () => {
  const o = pad1(); o.go(0.3, () => true); o.p.takeHit(new o.g.Racer({ name: 'A', hue: 0, x: 0, y: 0, maxDur: 3 }), true); const j = o.p.s.jumps; o.go(3, () => true); assert(o.p.state === 'race' && o.p.s.jumps === j && o.p.holding && !o.ctl.live && o.p.jumpReq <= 0); o.go(0.05); o.go(0.05, () => true); assert.strictEqual(o.p.s.jumps, j + 1);
});

test('수동 감속: 지상에서만 · 완전히 멈추지 않는다 · OFF · 새 키는 프리셋을 바꿔도 유지', () => {
  const b = over => { const o = pad1(over); o.go(0.5, () => ({ down: false, brake: true })); return o; }; const on = b(), off = b({ brakeOn: false }); assert(on.p.vx < off.p.vx - 500, on.p.vx + ' ' + off.p.vx); on.go(3, () => ({ down: false, brake: true })); assert(on.p.vx > 350 && on.p.vx < 620, 'v ' + on.p.vx);
  const g = make(); g.Config.set('ctlMode', 'AUTO A'); g.Config.applyPreset('CHAOS'); assert(g.CFG.ctlMode === 'AUTO A' && g.Config.presetName() === 'CHAOS');
});

test('연타 10분 (6개 바이옴 · 아이템): 무작위 입력에도 값이 깨지지 않고 계속 달린다', () => {
  for (const m of ['AUTO A', 'AUTO B']) { const { g, race, p } = bio(undefined, { items: true, ctlMode: m }, 31), rng = g.mulberry32(9), ctl = new g.Control(); let d = false, n = 0, slow = 0, worst = 0; for (let i = 0; i < 60 * 300; i++) { let pr = false; if (--n < 0) { d = !d; n = rng.int(0, 40); pr = d; } ctl.drive(p, DT, d, pr, false); race.update(DT); assert(Number.isFinite(p.x + p.vy)); slow = p.vx < 400 ? slow + DT : 0; worst = Math.max(worst, slow); } assert(worst < 5, m + ' 정체 ' + worst); assert(p.s.jumps > 100); }
});

// ---------------- LAB 06b 하트 규칙 · 점프 추진 ----------------
test('순위 밖: 즉사 대신 하트 −1로 계속 달린다 · 마지막 하트면 탈락 · 나보다 늦은 AI는 그대로 교체 · 예전 규칙도 선택 가능', () => {
  const go = (over, dur, sec = 400) => { const g = make(); Object.assign(g.CFG, { items: false, biomes: false, coins: false, crashMode: 'OFF', finishHeal: 0 }, over); const race = new g.Race(11), p = race.player, fin = []; p.dur = dur; g.Bus.on('finish', (r, pos, q, f, ex) => { if (r === p) fin.push([pos > 5, ex, p.dur]); }); for (let i = 0; i < 60 * sec && race.phase !== 'over'; i++) { p.holding = race.time % 1 < 0.35; race.update(DT); } return { g, race, p, fin }; };
  const a = go({}, 3); assert(a.fin.length === 3 && a.fin.every(f => f[0]), JSON.stringify(a.fin)); assert.deepStrictEqual(a.fin.map(f => [f[1], f[2]]), [[true, 2], [true, 1], [false, 0]]); assert(!a.p.alive && a.race.stats.elimCause === 'RANK' && a.race.stats.rounds.length === 3 && a.race.racers.some(r => r.outReason === 'RANK' || r.nextFin === 3), JSON.stringify(a.race.stats.rounds));
  const b = go({ rankOut: true }, 3); assert(b.fin.length === 1 && !b.p.alive && b.race.stats.elimCause === 'RANK'); const c = go({ rankElim: false }, 3, 150); assert(c.p.alive && c.p.dur === 3 && c.fin.length >= 1);
});

test('점프 추진: 화산 · 저중력에서 직접 점프하면 공중에서도 빨라진다 · 저절로 뜬 비행과 다른 바이옴은 그대로', () => {
  const fly = (b, over, manual) => { const { race, p } = solo(b, Object.assign({ coins: false }, over)); race.gen.ensure(60000); const u = b === 'SPACE' && race.world.zones[0].subs.find(q => q.kind === 'LOW'); put(p, u ? u.x1 + 2500 : 9000, race, 1800); p.y -= 400; p.grounded = false; p.airTime = 0.1; p.manualAir = manual; p.vy = -300; const v = p.vx; for (let i = 0; i < 20; i++) race.update(DT); assert(!p.grounded); return p.vx - v; };
  for (const [b, k] of [['VOLCANO', 'volAir'], ['SPACE', 'spaceAir']]) { const on = fly(b, {}, true), off = fly(b, { [k]: 0 }, true), nat = fly(b, {}, false); assert(on > 0 && on > off + 150, b + on + '/' + off); assert(Math.abs(nat - off) < 1, b + nat); }
  assert(fly('ORIGINAL', {}, true) < 0);
});

test('순위 밖으로 하트를 잃으면 4초 동안 CRASH를 당하지 않고, 끝나면 다시 당한다 · 0이면 보호 없음', () => {
  const hit = (safe, wait) => { const { race, add } = lab({ rankSafe: safe, rankOut: false }), a = add('A', 0, 2400, { boostT: 99 }), p = add('P', 200, 900, { isPlayer: true }); assert(race.spare(p) && p.dur === p.maxDur - 1); p.invT -= wait; const d = p.dur; a.x = p.x - 40; a.y = p.y; a.vx = 2600; p.vx = 900; for (let i = 0; i < 20; i++) race.collide(); return p.dur < d; };
  assert(!hit(4, 0) && !hit(4, 3.9)); assert(hit(4, 4) && hit(0, 0));
});

// ---------- LAB 07 ----------
test('점수: 1~5위 6·4·3·2·1, 6~8위 0점 + 하트 −1 · 회복 없음 · 한 결승선에서 한 번만', () => {
  for (let pos = 1; pos <= 8; pos++) {
    const { g, race } = bio(undefined, { endless: false }), p = race.player, f = { idx: 0, x: 1e6, from: 0, order: Array.from({ length: pos - 1 }, (_, i) => ({ id: -i, q: i < 5 })), resolved: false };
    p.dur = 2; race.participants = () => 8; race.crossFinish(f, p, 1);
    assert.deepStrictEqual([race.score, p.dur, p.alive], [[6, 4, 3, 2, 1, 0, 0, 0][pos - 1], pos <= 5 ? 2 : 1, true], 'pos ' + pos);
    race.refill = () => {}; race.checkResolve(f); assert(race.card.length === 1 && race.score === ([6, 4, 3, 2, 1][pos - 1] || 0), JSON.stringify(race.card));
  }
});
test('기록: 마지막 하트를 순위로 잃으면 그 순위가 남고, CRASH로 잃으면 순위가 아니라 CRASH 탈락 · CRASH는 점수가 없다', () => {
  const a = bio(undefined, { endless: false }); a.p.dur = 1; a.race.participants = () => 8; a.race.crossFinish({ idx: 2, order: Array(6).fill({ q: true }) }, a.p, 1);
  assert(!a.p.alive && a.race.phase === 'over' && a.race.card.length === 1 && a.race.card[0].pos === 7 && a.race.card[0].round === 3 && a.race.score === 0);
  const b = bio(undefined, { endless: false }); b.p.nextFin = 3; b.race.eliminate(b.p, 'BREAK', 4, b.race.racers[1].name); assert(b.race.card.length === 1 && b.race.card[0].crash && b.race.card[0].round === 4 && b.race.card[0].pos === undefined && b.race.score === 0);
});
const tutor = press => {
  const g = make(), race = new g.TutorRace(1201), p = race.player, ctl = new g.Control(), ev = { perfect: 0, crash: 0, scenes: new Set() }; let t = 0, was = false;
  g.Bus.on('land', (r, q) => { if (r === p && q === 'perfect') ev.perfect++; }); g.Bus.on('crash', (w, l) => { if (w === p && !race.done) ev.crash++; assert(race.done || w === p && l === race.rival, '플레이어는 맞지 않는다'); });
  while (!race.done && t < 120) { const o = press(race, t); race.down = o.down; race.tick(DT); const dt = race.timeScale * DT; assert(dt > 0); ctl.drive(p, dt, o.down, o.down && !was && race.phase === 'run'); was = o.down; if (o.item) race.items.use(p); race.update(dt); t += DT; ev.scenes.add(race.scene); }
  assert(race.done && p.alive && p.dur === p.maxDur && race.score === 0 && !race.card.length, `t ${t}`); return Object.assign(ev, { t, p, g, race });
};
test('튜토리얼: 안내대로 누르면 점프 · PERFECT · 니트로 · CRASH를 실제로 해내고 35초 안에 끝난다', () => {
  let hold = false, key = '', at = 0; const r = tutor((race, t) => { const s = race.say, p = race.player, k = s && s.key ? s.key + s.act : ''; if (k !== key) { key = k; at = t; } const ok = t - at > 0.5;
    if (k === 'mainpress') hold = ok && t - at < 0.65; else if (k === 'mainhold') hold = hold || ok; else if (k === 'mainrelease') hold = hold && !ok; else if (race.scene === 3) { const q = !p.grounded && p.predictLanding(race.world.terrain, 1); hold = !!q && p.airTime > 0.15 && q.t > 0.12; } else if (race.scene !== 2) hold = false;
    return { down: hold, item: k === 'itempress' && ok }; });
  assert(r.perfect >= 2 && r.crash === 1 && r.p.s.jumps >= 1 && r.race.rival.dur === r.race.rival.maxDur - 1 && r.t < 35 && r.scenes.size === 7, JSON.stringify([r.perfect, r.crash, r.t]));
  const real = new r.g.Race(1201), clean = new (make().Race)(1201); assert.deepStrictEqual([real.player.coins, real.player.bag.length, real.player.dur, real.score, real.racers.length], [0, 0, 3, 0, 8]);   // 튜토리얼을 거쳐도 실전은 처음 켠 레이스와 같다
  for (let i = 0; i < 1800; i++) { real.update(DT); clean.update(DT); } assert.strictEqual(real.racers.map(o => o.name + o.x).join(), clean.racers.map(o => o.name + o.x).join());
});
test('튜토리얼: 아무것도 안 누르거나 · 계속 누르거나 · 마구 눌러도 막히지 않고, 입력 없이는 성공 처리하지 않는다', () => {
  const idle = tutor(() => ({ down: false })); assert(idle.perfect === 0 && idle.crash === 0 && idle.t < 70, 't ' + idle.t);
  tutor(() => ({ down: true })); tutor((r, t) => ({ down: Math.sin(t * 14) > 0, item: Math.sin(t * 3) > 0.95 })); tutor((r, t) => ({ down: Math.sin(t * 5) > 0.3 }));
});
test('바이옴 학습: 첫 화산은 붉은 분화구부터 · 검은 분화구 바닥에 코인 · ICE는 속도를 얻고 시작', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const { race } = solo('VOLCANO', {}, seed); race.gen.ensure(60000); const L = race.world.craters; assert(L.length && L[0].hot, 'seed ' + seed);
    for (let i = 0; i < 60; i++) race.coins.lay(60000);
    const over = c => race.coins.list.filter(q => q.x > c.x1 && q.x < c.x2); for (const c of L.filter(q => !q.hot && q.x2 < 50000)) assert(over(c).every(q => !q.air), '검은 분화구 공중 코인 seed ' + seed);
    assert(L.some(c => !c.hot && over(c).length >= 3), '검은 분화구 바닥 코인 seed ' + seed); const h = L[0]; assert(race.coins.list.some(q => q.air && q.x > h.x1 && q.x < h.x2 + 2500), '붉은 분화구 궤적 seed ' + seed);
  }
  const { race, p } = solo('ICE'); race.gen.ensure(30000); put(p, 300, race, 2000); let top = 0; while (p.x < 9000) { p.holding = p.grounded; race.update(DT); top = Math.max(top, p.vx); } assert(top > 2400 && p.vx > top * 0.8, `${top} ${p.vx}`);
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
