// RACE LAB 02 — 실제 브라우저 검증 (Playwright)
// 사용: node tests/browser.test.js [URL]   (기본 http://localhost:8765/lab/race-02/)
// 스크린샷은 SHOT_DIR(기본: 현재 폴더/shots)에 저장된다.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const URL0 = process.argv[2] || 'http://localhost:8765/lab/race-02/';
const SHOT = process.env.SHOT_DIR || path.join(process.cwd(), 'shots');
fs.mkdirSync(SHOT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (!c) throw new Error(m); };
async function test(name, fn) {
  try { await fn(); pass++; console.log('  ✔ ' + name); }
  catch (e) { fail++; console.log('  ✘ ' + name + '\n    ' + String(e.stack || e).split('\n').slice(0, 4).join('\n    ')); }
}
async function open(browser, opts = {}) {
  const mobile = !!opts.mobile;
  const ctx = await browser.newContext({
    viewport: mobile ? { width: 844, height: 390 } : { width: 1366, height: 768 },
    deviceScaleFactor: opts.dpr || 1, hasTouch: mobile, isMobile: mobile,
  });
  const page = await ctx.newPage();
  const errors = [], requests = [], failed = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', r => requests.push(r.url()));
  page.on('requestfailed', r => failed.push(r.url() + ' ' + (r.failure() && r.failure().errorText)));
  page.on('response', r => { if (r.status() >= 400) failed.push(r.url() + ' ' + r.status()); });
  if (opts.before) await opts.before(page);
  await page.goto(URL0);
  await page.waitForFunction(() => window.RaceLab);
  return { ctx, page, errors, requests, failed };
}

(async () => {
  const browser = await chromium.launch(process.env.CHANNEL ? { channel: process.env.CHANNEL } : {});
  console.log('RACE LAB 02 browser tests → ' + URL0);

  await test('로딩: 오류 없음 · 모든 LAB 리소스 200 · 전시판 리소스/Firebase 미사용', async () => {
    const { ctx, page, errors, requests, failed } = await open(browser);
    await page.waitForTimeout(800);
    const own = failed.filter(u => u.includes('/lab/race-02/'));
    ok(!own.length, 'failed: ' + own.join(', '));
    ok(!errors.length, 'errors: ' + errors.join(' | '));
    ok(!requests.some(u => /firebase|firestore|gstatic\.com\/firebasejs/.test(u)), 'firebase 요청 발생');
    ok(!requests.some(u => /\/js\/(game|board|save)\.js/.test(u)), '전시판 스크립트 로드됨');
    await page.screenshot({ path: path.join(SHOT, 'title_desktop.png') });
    await ctx.close();
  });

  await test('레이스 시작 → 카운트다운 → 주행 (8명) · 스크린샷', async () => {
    const { ctx, page, errors } = await open(browser);
    await page.click('#btnStart', { force: true });
    const s0 = await page.evaluate(() => ({ phase: RaceLab.race.phase, n: RaceLab.race.racers.length }));
    ok(s0.phase === 'countdown' && s0.n === 8, JSON.stringify(s0));
    await page.evaluate(() => { RaceLab.hold(true); RaceLab.sim(6); });
    const s1 = await page.evaluate(() => ({ phase: RaceLab.race.phase, x: RaceLab.race.player.x }));
    ok(s1.phase === 'run' && s1.x > 1500, JSON.stringify(s1));
    await page.screenshot({ path: path.join(SHOT, 'race_desktop.png') });
    ok(!errors.length, errors.join(' | '));
    await ctx.close();
  });

  await test('LAB 패널: 열면 일시정지 · 설정 즉시 반영/저장 · 닫으면 재개 · 새로고침 후 유지', async () => {
    const { ctx, page } = await open(browser, { mobile: true });
    await page.click('#btnStart', { force: true });
    await page.evaluate(() => RaceLab.sim(5));
    await page.locator('#labBtn').dispatchEvent('pointerdown');
    ok(await page.evaluate(() => RaceLab.state) === 'panel', 'state panel');
    const t0 = await page.evaluate(() => RaceLab.race.time);
    await page.waitForTimeout(400);
    ok(await page.evaluate(() => RaceLab.race.time) === t0, '패널 중 시간 정지');
    await page.screenshot({ path: path.join(SHOT, 'panel_mobile_race.png') });
    // CONTROL 탭 → 수동 점프 OFF
    await page.click('#lpTabs button:has-text("CONTROL")');
    await page.screenshot({ path: path.join(SHOT, 'panel_mobile_control.png') });
    await page.click('#qJump');
    ok(await page.evaluate(() => RaceLab.CFG.manualJump) === false, 'manualJump OFF');
    // 슬라이더 숫자 입력
    await page.click('#lpTabs button:has-text("CRASH")');
    const num = page.locator('.lp-row:has-text("D · 일반 상태 기준") input.lp-num');
    await num.fill('140'); await num.press('Enter'); await num.dispatchEvent('change');
    ok(await page.evaluate(() => RaceLab.CFG.hybNormalKmh) === 140, 'hybNormal 140');
    await page.screenshot({ path: path.join(SHOT, 'panel_mobile_crash.png') });
    await page.click('#lpClose');
    ok(await page.evaluate(() => RaceLab.state) === 'play', 'resume');
    ok(await page.isHidden('#jumpBtn'), '점프 OFF면 점프 버튼 숨김');
    await page.reload(); await page.waitForFunction(() => window.RaceLab);
    const c = await page.evaluate(() => [RaceLab.CFG.manualJump, RaceLab.CFG.hybNormalKmh]);
    ok(c[0] === false && c[1] === 140, '새로고침 후 유지 ' + c);
    await page.evaluate(() => { RaceLab.Config.reset(); });
    await ctx.close();
  });

  await test('모바일 멀티터치: 한 손가락 가속 유지 + 다른 손가락 점프', async () => {
    const { ctx, page } = await open(browser, { mobile: true });
    await page.click('#btnStart', { force: true });
    await page.evaluate(() => RaceLab.sim(4.2)); // 카운트다운 끝
    const cdp = await ctx.newCDPSession(page);
    const jb = await page.locator('#jumpBtn').boundingBox();
    const hold = { x: 200, y: 250, id: 1 }, jump = { x: jb.x + jb.width / 2, y: jb.y + jb.height / 2, id: 2 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [hold] });
    await page.evaluate(() => RaceLab.sim(0.5));
    const before = await page.evaluate(() => ({ h: RaceLab.holdPointers.size, j: RaceLab.race.player.s.jumps }));
    ok(before.h === 1, '가속 포인터 1개 ' + JSON.stringify(before));
    // 평지에서 점프 가능하도록 지면에 있을 때까지 진행
    await page.evaluate(() => { let n = 0; while (!(RaceLab.race.player.grounded && RaceLab.race.player.jumpCd <= 0) && n++ < 600) RaceLab.sim(1 / 60); });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [hold, jump] });
    await page.evaluate(() => RaceLab.sim(0.1));
    const mid = await page.evaluate(() => ({ h: RaceLab.holdPointers.size, holding: RaceLab.race.player.holding, j: RaceLab.race.player.s.jumps }));
    ok(mid.h === 1, '점프 손가락은 가속 포인터로 잡히지 않음 ' + JSON.stringify(mid));
    ok(mid.holding, '점프 중에도 가속 입력 유지');
    ok(mid.j === before.j + 1, '점프 1회 ' + JSON.stringify(mid));
    // 점프 손가락만 뗌 (CDP: 빠진 터치 포인트는 release 처리)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [hold] });
    await page.evaluate(() => RaceLab.sim(0.1));
    const after = await page.evaluate(() => ({ h: RaceLab.holdPointers.size, holding: RaceLab.race.player.holding }));
    ok(after.h === 1 && after.holding, '점프 손가락을 떼도 가속 유지 ' + JSON.stringify(after));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.evaluate(() => RaceLab.sim(0.1));
    ok(await page.evaluate(() => RaceLab.holdPointers.size) === 0, '모두 뗌');
    await page.screenshot({ path: path.join(SHOT, 'race_mobile.png') });
    await ctx.close();
  });

  await test('키보드: Space 가속 + W 점프 동시 · J 토글', async () => {
    const { ctx, page } = await open(browser);
    await page.keyboard.press('Space'); // 타이틀에서 시작
    await page.evaluate(() => RaceLab.sim(4.2));
    await page.keyboard.down('Space');
    await page.evaluate(() => { let n = 0; while (!(RaceLab.race.player.grounded && RaceLab.race.player.jumpCd <= 0) && n++ < 600) RaceLab.sim(1 / 60); });
    const j0 = await page.evaluate(() => RaceLab.race.player.s.jumps);
    await page.keyboard.press('KeyW');
    await page.evaluate(() => RaceLab.sim(0.1));
    const s = await page.evaluate(() => ({ j: RaceLab.race.player.s.jumps, h: RaceLab.race.player.holding }));
    ok(s.j === j0 + 1 && s.h, JSON.stringify(s));
    await page.keyboard.up('Space');
    await page.keyboard.press('KeyJ');
    ok(await page.evaluate(() => RaceLab.CFG.manualJump) === false, 'J → OFF');
    await page.keyboard.press('KeyJ');
    await ctx.close();
  });

  await test('탈락 → 결과 화면 · 기록 저장 · JSON 복사', async () => {
    const { ctx, page } = await open(browser);
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.click('#btnStart', { force: true });
    // 플레이어가 아무것도 안 하면 첫 결승선에서 탈락
    await page.evaluate(() => { let n = 0; while (RaceLab.state === 'play' && n++ < 200) RaceLab.sim(1); });
    ok(await page.evaluate(() => RaceLab.state) === 'result', 'result');
    await page.screenshot({ path: path.join(SHOT, 'result_desktop.png') });
    const hist = await page.evaluate(() => JSON.parse(localStorage.getItem('exodashLab.race02.history.v1')).length);
    ok(hist >= 1, 'history');
    await page.click('#btnResCopy');
    await page.waitForTimeout(200);
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    const j = JSON.parse(clip);
    ok(j.settings && j.summary && j.summary.eliminatedBy === 'RANK', clip.slice(0, 200));
    await page.click('#btnRetrySame', { force: true });
    ok(await page.evaluate(() => RaceLab.state) === 'play', 'retry');
    await ctx.close();
  });

  await test('전시판 데이터 분리: 기존 키 불변 · LAB 키만 추가', async () => {
    const { ctx, page } = await open(browser, {
      before: async pg => { await pg.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', 1); localStorage.setItem('mochiRush.save.v1', '{"best":123}'); localStorage.setItem('ballRush.board.v1', '[1]'); } }); },
    });
    await page.click('#btnStart', { force: true });
    await page.evaluate(() => { RaceLab.Config.set('racers', 9); let n = 0; while (RaceLab.state === 'play' && n++ < 200) RaceLab.sim(1); });
    const ls = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])));
    ok(ls['mochiRush.save.v1'] === '{"best":123}' && ls['ballRush.board.v1'] === '[1]', '전시판 키 변경됨');
    const extra = Object.keys(ls).filter(k => !k.startsWith('exodashLab.race02.') && !['mochiRush.save.v1', 'ballRush.board.v1'].includes(k));
    ok(!extra.length, 'unexpected keys ' + extra);
    await page.evaluate(() => RaceLab.Config.reset());
    await ctx.close();
  });

  await test('반복 재시작 30회 + 장시간(8분) 주행: 오류 없음 · 메모리 안정', async () => {
    const { ctx, page, errors } = await open(browser);
    await page.click('#btnStart', { force: true });
    const heap0 = await page.evaluate(() => performance.memory ? performance.memory.usedJSHeapSize : 0);
    for (let i = 0; i < 30; i++) await page.evaluate(i => { RaceLab.start(i % 3 ? 'same' : 'new'); RaceLab.hold(true); RaceLab.sim(3); }, i);
    await page.evaluate(() => { RaceLab.CFG.endless = true; RaceLab.start('same'); RaceLab.autopilot(true, 'aggro'); });
    const t0 = Date.now();
    for (let m = 0; m < 8; m++) await page.evaluate(() => RaceLab.sim(60));
    const simMs = Date.now() - t0;
    const st = await page.evaluate(() => {
      const r = RaceLab.race;
      return { racers: r.racers.length, parts: RaceLab.FX.parts.length, ys: r.race ? 0 : r.world.terrain.ys.length, fin: r.player.finishes, heap: performance.memory ? performance.memory.usedJSHeapSize : 0, out: r.outList.length };
    });
    await page.evaluate(() => { RaceLab.autopilot(false); RaceLab.Config.reset(); });
    ok(!errors.length, errors.join(' | '));
    ok(st.racers <= 16 && st.parts <= 900 && st.ys < 60000, JSON.stringify(st));
    ok(!heap0 || st.heap < heap0 + 60e6, `heap ${(heap0 / 1e6).toFixed(1)} → ${(st.heap / 1e6).toFixed(1)}MB`);
    console.log(`    (8분 시뮬 ${simMs}ms ≈ 시뮬 ${(simMs / (8 * 60 * 60)).toFixed(3)}ms/프레임(렌더 제외), 결승선 ${st.fin}개, heap ${(heap0 / 1e6).toFixed(1)}→${(st.heap / 1e6).toFixed(1)}MB)`);
    await ctx.close();
  });

  await test('실시간 렌더 성능 (16명 · 3초, 헤드리스 CPU 기준)', async () => {
    const { ctx, page } = await open(browser);
    await page.evaluate(() => { RaceLab.Config.set('racers', 16); RaceLab.start('same'); RaceLab.autopilot(true); RaceLab.sim(8); });
    const fps = await page.evaluate(() => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else res(n / 3); }; requestAnimationFrame(f); }));
    await page.screenshot({ path: path.join(SHOT, 'race_16_desktop.png') });
    await page.evaluate(() => { RaceLab.autopilot(false); RaceLab.Config.reset(); });
    console.log(`    (fps ≈ ${fps.toFixed(0)})`);
    ok(fps > 20, 'fps ' + fps);
    await ctx.close();
  });

  await test('LAB 02: 프리셋 · 고급 설정 · 구체/파편 좌표 정상 · 역할 비공개 · 결과의 맞수', async () => {
    const { ctx, page, errors } = await open(browser, { mobile: true });
    await page.click('#titlePresets [data-preset="BEGINNER"]');
    ok(await page.evaluate(() => RaceLab.Config.presetName()) === 'BEGINNER', 'title preset');
    await page.evaluate(() => { RaceLab.Config.applyPreset('FULL'); RaceLab.start('same'); RaceLab.autopilot(true, 'aggro'); RaceLab.CFG.endless = true; });
    const r = await page.evaluate(() => { let nan = 0, crash = 0, shards = 0; RaceLab.Bus.on('crash', (w, l) => { if (w.isPlayer || l.isPlayer) crash++; });
      RaceLab.sim(75, rc => { if (RaceLab.FX.parts.some(q => !Number.isFinite(q.x + q.y))) nan++; shards = Math.max(shards, RaceLab.FX.parts.filter(q => q.type === 'shard').length); for (const o of rc.racers) if (!Number.isFinite(o.jelly.r[0])) nan++; });
      return { nan, crash, shards, tick: RaceLab.FX.ticker.map(t => t.text).join() }; });
    ok(r.nan === 0 && r.crash > 0 && r.shards > 5, JSON.stringify(r)); ok(!/RIVAL|JOKER|HIDDEN/.test(r.tick), '역할 노출');
    await page.evaluate(() => RaceLab.openPanel()); await page.click('#lpTabs button:has-text("AI")');
    await page.click('.lp-adv summary'); await page.waitForTimeout(100); ok(await page.isVisible('.lp-row:has-text("LV.4 기억 비중")'), '고급 설정 펼침');
    await page.click('#lpTabs button:has-text("STATS")'); ok((await page.textContent('#lpBody')).includes('행동 수준'), 'STATS'); await page.click('#lpClose');
    await page.evaluate(() => { RaceLab.CFG.endless = false; RaceLab.autopilot(false); let n = 0; while (RaceLab.state === 'play' && n++ < 200) RaceLab.sim(1); });
    ok((await page.textContent('#resRival')).includes('오늘의 맞수'), '맞수 표시');
    const rec = await page.evaluate(() => RaceLab.exportRecord()); ok(rec.labPreset && rec.summary.ai.selPct.length === 4 && rec.summary.rivals.length, 'export'); ok((await page.evaluate(x => RaceLab.textSummary(x), rec)).includes('HIDDEN'), 'summary');
    await page.evaluate(() => RaceLab.Config.reset()); ok(!errors.length, errors.join(' | ')); await ctx.close();
  });

  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
