// ZIVOs — 실제 브라우저 검증 (Playwright)
// 사용: node tests/browser.test.js [URL]   (기본 http://localhost:8765/?lab). ?lab 이라서 실제 랭킹에는 아무것도 올라가지 않는다
// 스크린샷은 SHOT_DIR(기본: 현재 폴더/shots)에 저장된다.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const URL0 = process.argv[2] || 'http://localhost:8765/?lab';
const SHOT = process.env.SHOT_DIR || path.join(process.cwd(), 'shots');
fs.mkdirSync(SHOT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (!c) throw new Error(m); };
async function test(name, fn) {
  try { await fn(); pass++; console.log('  ✔ ' + name); }
  catch (e) { fail++; console.log('  ✘ ' + name + '\n    ' + String(e.stack || e).split('\n').slice(0, 4).join('\n    ')); }
}
const go = async page => { await page.click('#btnStart', { force: true }); await page.keyboard.press('Escape'); };   // START → 튜토리얼 → ESC 로 실전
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
  await page.goto(opts.url || URL0);
  await page.waitForFunction(() => window.RaceLab);
  if (opts.classic) await page.evaluate(() => { RaceLab.Config.set('ctlMode', 'CLASSIC'); RaceLab.Config.save(); });
  return { ctx, page, errors, requests, failed };
}

(async () => {
  const browser = await chromium.launch(process.env.CHANNEL ? { channel: process.env.CHANNEL } : {});
  console.log('ZIVOs browser tests → ' + URL0);

  await test('로딩: 오류 없음 · 모든 리소스 200 · ?lab 에서는 Firebase 미사용', async () => {
    const { ctx, page, errors, requests, failed } = await open(browser);
    await page.waitForTimeout(800);
    const own = failed.filter(u => !/fonts\./.test(u));
    ok(!own.length, 'failed: ' + own.join(', '));
    ok(!errors.length, 'errors: ' + errors.join(' | '));
    ok(!requests.some(u => /firebasejs|firestore\.googleapis/.test(u)), 'firebase 요청 발생');
    await page.screenshot({ path: path.join(SHOT, 'title_desktop.png') });
    await ctx.close();
  });

  await test('레이스 시작 → 카운트다운 → 주행 (8명) · 스크린샷', async () => {
    const { ctx, page, errors } = await open(browser);
    await go(page);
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
    const { ctx, page } = await open(browser, { mobile: true, classic: true });
    await go(page);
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

  await test('CLASSIC 모바일 멀티터치: 한 손가락 가속 유지 + 다른 손가락 점프', async () => {
    const { ctx, page } = await open(browser, { mobile: true, classic: true });
    await go(page);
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

  await test('CLASSIC 키보드: Space 가속 + W 점프 동시 · J 토글', async () => {
    const { ctx, page } = await open(browser, { classic: true });
    await page.keyboard.press('Space'); ok(await page.evaluate(() => !!RaceLab.race.tutor), '타이틀 Space = 튜토리얼'); await page.keyboard.press('Escape');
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
    await go(page);
    // 플레이어가 아무것도 안 하면 첫 결승선에서 탈락
    await page.evaluate(() => { let n = 0; while (RaceLab.state === 'play' && n++ < 200) RaceLab.sim(1); });
    ok(await page.evaluate(() => RaceLab.state) === 'result', 'result');
    await page.screenshot({ path: path.join(SHOT, 'result_desktop.png') });
    const hist = await page.evaluate(() => JSON.parse(localStorage.getItem('zivos.history.v1')).length);
    ok(hist >= 1, 'history');
    await page.evaluate(() => document.querySelectorAll('details.more').forEach(d => { d.open = true; })); await page.click('#btnResCopy');
    await page.waitForTimeout(200);
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    const j = JSON.parse(clip);
    ok(j.settings && j.summary && /RANK|BREAK/.test(j.summary.eliminatedBy), clip.slice(0, 200));
    await page.click('#btnRetrySame', { force: true });
    ok(await page.evaluate(() => RaceLab.state) === 'play', 'retry');
    await ctx.close();
  });

  await test('전시판 데이터 분리: 기존 키 불변 · LAB 키만 추가', async () => {
    const { ctx, page } = await open(browser, {
      before: async pg => { await pg.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', 1); localStorage.setItem('mochiRush.save.v1', '{"best":123}'); localStorage.setItem('ballRush.board.v1', '[1]'); } }); },
    });
    await go(page);
    await page.evaluate(() => { RaceLab.Config.set('racers', 9); let n = 0; while (RaceLab.state === 'play' && n++ < 200) RaceLab.sim(1); });
    const ls = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])));
    ok(ls['mochiRush.save.v1'] === '{"best":123}' && ls['ballRush.board.v1'] === '[1]', '전시판 키 변경됨');
    const extra = Object.keys(ls).filter(k => !k.startsWith('zivos.') && !['mochiRush.save.v1', 'ballRush.board.v1'].includes(k));
    ok(!extra.length, 'unexpected keys ' + extra);
    await page.evaluate(() => RaceLab.Config.reset());
    await ctx.close();
  });

  await test('반복 재시작 30회 + 장시간(8분) 주행: 오류 없음 · 메모리 안정', async () => {
    const { ctx, page, errors } = await open(browser);
    await go(page);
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
    await page.evaluate(() => document.querySelectorAll('details.more').forEach(d => { d.open = true; })); await page.click('#titlePresets [data-preset="BEGINNER"]');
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

  await test('CLASSIC 아이템 모바일: 가속 손가락 유지 + 다른 손가락으로 뒷칸=교체 · 앞칸=사용 · JUMP 동시', async () => {
    const { ctx, page, errors } = await open(browser, { mobile: true, classic: true });
    await go(page);
    await page.evaluate(() => { RaceLab.sim(4.2); RaceLab.race.items.setBag(RaceLab.race.player, ['missile', 'bubble']); RaceLab.render(); });
    const cdp = await ctx.newCDPSession(page), mid = async s => { const b = await page.locator(s).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const hold = { x: 200, y: 200, id: 1 }, touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts }), st = () => page.evaluate(() => { const p = RaceLab.race.player; return { bag: [...p.bag], fx: Object.keys(p.fx), h: RaceLab.holdPointers.size, holding: p.holding, j: p.s.jumps }; });
    await touch('touchStart', hold);
    const back = { ...await mid('#slotBack'), id: 2 }, front = { ...await mid('#slotFront'), id: 3 }, jump = { ...await mid('#jumpBtn'), id: 4 };
    await touch('touchStart', hold, back); await page.evaluate(() => RaceLab.sim(0.05)); let s = await st();
    ok(s.bag.join() === 'bubble,missile' && s.h === 1 && s.holding, '교체 ' + JSON.stringify(s));
    await touch('touchMove', hold); await page.evaluate(() => { let n = 0; while (!(RaceLab.race.player.grounded && RaceLab.race.player.jumpCd <= 0) && n++ < 600) RaceLab.sim(1 / 60); }); const j0 = (await st()).j;
    await touch('touchStart', hold, front, jump); await page.evaluate(() => RaceLab.sim(0.05)); s = await st();
    ok(s.bag.join() === 'missile' && s.fx.includes('bubble') && s.h === 1 && s.holding && s.j === j0 + 1, '사용+점프+가속 ' + JSON.stringify(s));
    await touch('touchEnd'); ok((await st()).h === 0, '모두 뗌');
    // 버튼끼리 · 화면 밖으로 겹치지 않는다 (가로 · 세로)
    for (const vp of [{ width: 844, height: 390 }, { width: 667, height: 375 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(vp); await page.waitForTimeout(350); await page.evaluate(() => RaceLab.render());
      const B = await page.evaluate(() => ['#slotBack', '#slotFront', '#jumpBtn', '#itemBar', '#hudBtns'].map(q => { const r = document.querySelector(q).getBoundingClientRect(); return { q, l: r.left, r: r.right, t: r.top, b: r.bottom }; }));
      for (const a of B) { ok(a.l >= 0 && a.r <= vp.width && a.t >= 0 && a.b <= vp.height, vp.width + ' 화면 밖 ' + JSON.stringify(a)); for (const b of B) ok(a === b || a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t, vp.width + ' 겹침 ' + a.q + b.q); }
      await page.screenshot({ path: path.join(SHOT, 'item_' + vp.width + '.png') });
    }
    ok(!errors.length, errors.join(' | ')); await ctx.close();
  });

  await test('아이템 키보드 · 테스트 바: 1~5로 받고 Q 교체 · E 사용 · ∞ 무제한', async () => {
    const { ctx, page, errors } = await open(browser);
    await go(page); await page.evaluate(() => RaceLab.sim(4.2));
    const bag = () => page.evaluate(() => RaceLab.race.player.bag.join());
    await page.keyboard.press('Digit1'); await page.keyboard.press('Digit4'); ok(await bag() === 'nitro,sound', await bag());
    await page.keyboard.press('KeyQ'); ok(await bag() === 'sound,nitro', 'Q'); await page.keyboard.press('Digit5'); ok(await bag() === 'nitro,stealth', '가득이면 오래된 것부터 교체');
    await page.keyboard.press('KeyE'); await page.evaluate(() => RaceLab.sim(0.05)); ok(await bag() === 'stealth' && await page.evaluate(() => !!RaceLab.race.player.fx.nitro), 'E');
    await page.locator('#itemBar button[data-item="missile"]').dispatchEvent('pointerdown'); await page.locator('#itemBar button:last-child').dispatchEvent('pointerdown'); ok(await page.evaluate(() => RaceLab.CFG.itemInf), '∞');
    await page.keyboard.press('KeyE'); await page.evaluate(() => RaceLab.sim(0.05)); ok(await bag() === 'missile,stealth', '무제한 ' + await bag());
    await page.evaluate(() => { RaceLab.Config.set('items', false); RaceLab.render(); }); ok(await page.isHidden('#itemSlots') && await page.isHidden('#itemBar'), 'OFF면 숨김');
    await page.evaluate(() => RaceLab.Config.reset()); ok(!errors.length, errors.join(' | ')); await ctx.close();
  });

  await test('아이템 패널(모바일): 앞·뒤 동시 지정 · 수치 변경 · 아이템별 초기화 · 닫으면 그대로 재개', async () => {
    const { ctx, page, errors } = await open(browser, { mobile: true });
    await go(page); await page.evaluate(() => { RaceLab.sim(4.2); RaceLab.openPanel(); });
    await page.click('#lpTabs button:has-text("ITEM")');
    await page.tap('.lp-pick[data-slot="1"] [data-item="nitro"]'); await page.tap('.lp-pick[data-slot="0"] [data-item="stealth"]');
    ok(await page.evaluate(() => RaceLab.race.player.bag.join()) === 'stealth,nitro', '뒷칸부터 골라도 순서 유지');
    await page.tap('details[data-item="missile"] summary'); const n = page.locator('details[data-item="missile"] .lp-row:has-text("시전 예고") input.lp-num'); await n.fill('1.4'); await n.press('Enter'); await n.dispatchEvent('change');
    ok(await page.evaluate(() => RaceLab.CFG.missileCast) === 1.4, '예고 시간'); await page.tap('details[data-item="missile"] .lp-btn'); ok(await page.evaluate(() => RaceLab.CFG.missileCast) === 0.7, '초기화');
    await page.click('#lpClose'); await page.evaluate(() => RaceLab.render()); ok(await page.isVisible('#slotFront[data-item="stealth"]') && await page.isVisible('#slotBack[data-item="nitro"]'), '슬롯 표시');
    ok(!errors.length, errors.join(' | ')); await ctx.close();
  });

  await test('아이템 난사 3분 (5종 · 무제한 · 모든 레이서): 오류 · NaN 없음 · 내구도는 CRASH로만 감소 · 기록 포함', async () => {
    const { ctx, page, errors } = await open(browser);
    const r = await page.evaluate(() => {
      Object.assign(RaceLab.CFG, { endless: true, cubeEvery: 5, itemInf: true }); RaceLab.start('same'); RaceLab.autopilot(true, 'aggro');
      const ids = Object.keys(RaceLab.ITEMS), dur = new Map(), got = {}; let hits = 0, lost = 0, nan = 0, k = 0, parts = 0; const inCrash = new Set();
      RaceLab.Bus.on('crash', (w, l) => { inCrash.add(l); hits++; }); RaceLab.Bus.on('itemFire', (o, id) => { got[id] = (got[id] || 0) + 1; });
      RaceLab.sim(180, rc => {
        for (const o of rc.racers) { if (!Number.isFinite(o.x + o.y + o.vx + o.vy)) nan++; if (dur.has(o) && o.dur < dur.get(o) && !inCrash.has(o)) lost++; dur.set(o, o.dur); }
        inCrash.clear(); parts = Math.max(parts, RaceLab.FX.parts.length);
        if (k++ % 40 === 0) { const o = rc.racers[k / 40 % rc.racers.length | 0]; if (o && o.alive) { o.bag = [ids[k / 40 % 5 | 0]]; rc.items.use(o); } }
        if (k % 30 === 0) RaceLab.render();
      });
      const rec = RaceLab.exportRecord(); return { got, hits, lost, nan, parts, sum: RaceLab.textSummary(rec), item: rec.summary.item, set: rec.settings.missileCast };
    });
    ok(Object.keys(r.got).length === 5 && r.hits > 0 && r.lost === 0 && r.nan === 0 && r.parts <= 900, JSON.stringify(r)); ok(r.sum.includes('아이템: ON') && r.item.cubes > 0 && r.set === 0.7, r.sum);
    await page.evaluate(() => { RaceLab.autopilot(false); RaceLab.Config.reset(); }); ok(!errors.length, errors.join(' | ')); await ctx.close();
  });

  await test('AI 아이템 패널(모바일): 프리셋 · 모두에게 지급 · 개체 지정 · 통계 · 새로고침 후 유지', async () => {
    const { ctx, page, errors } = await open(browser, { mobile: true });
    await go(page); await page.evaluate(() => { RaceLab.sim(4.2); RaceLab.openPanel(); }); await page.click('#lpTabs button:has-text("ITEM")');
    ok(await page.evaluate(() => RaceLab.Config.itemPresetName()) === 'STRATEGY', '기본 프리셋');
    await page.tap('[data-item-preset="BEGINNER"]'); ok(await page.evaluate(() => RaceLab.CFG.itemAtk) === 0.4 && await page.isVisible('[data-item-preset="BEGINNER"].on'), 'BEGINNER');
    await page.tap('#lpAllAI [data-item="missile"]'); ok(await page.evaluate(() => RaceLab.race.racers.filter(r => !r.isPlayer && r.alive).every(r => r.bag.join() === 'missile') && !RaceLab.race.player.bag.length), '모두에게');
    const s = page.locator('.lp-bag').first().locator('select'); await s.nth(0).selectOption('bubble'); await s.nth(1).selectOption('nitro');
    ok(await page.evaluate(() => RaceLab.race.ranked.find(r => r.alive && !r.isPlayer).bag.join()) === 'bubble,nitro', '개체 지정');
    await page.screenshot({ path: path.join(SHOT, 'panel_mobile_ai_items.png') });
    await page.click('#lpTabs button:has-text("STATS")'); ok((await page.textContent('#lpBody')).includes('AI 전체'), 'STATS'); await page.click('#lpClose');
    await page.reload(); await page.waitForFunction(() => window.RaceLab); ok(await page.evaluate(() => RaceLab.Config.itemPresetName()) === 'BEGINNER', '유지'); await page.evaluate(() => RaceLab.Config.reset());
    ok(!errors.length, errors.join(' | ')); await ctx.close();
  });

  await test('공격 경고: 화면 밖 미사일 · 조준 · 소리폭탄을 맞기 전에 알린다 · 발동음이 실제로 울린다', async () => {
    const { ctx, page, errors } = await open(browser, { mobile: true });
    const r = await page.evaluate(() => {
      Object.assign(RaceLab.CFG, { endless: true, seed: 1234, cubeFirst: 60, aiUse: false }); RaceLab.start('same'); RaceLab.hold(true); RaceLab.sim(8);
      const rc = RaceLab.race, P = rc.player, T = rc.world.terrain, o = rc.racers.find(q => q !== P && q.alive), out = {};
      const put = dx => { for (const q of rc.racers) if (q !== P && q !== o) q.x = P.x - 6000; o.x = P.x + dx; o.y = T.heightAt(o.x) - 27; o.vx = P.vx; o.state = 'race'; o.invT = o.ghostT = P.invT = P.ghostT = 0; P.state = 'race'; o.cast = null; };
      const go = id => { o.bag = [id]; rc.items.use(o); const L = []; for (let i = 0; i < 90; i++) { RaceLab.sim(1 / 60); const q = RaceLab.itemThreats(rc)[0]; if (q) L.push([q.kind, q.by === o, q.t]); if (P.fx.slow) break; } RaceLab.render(); return L; };
      put(-1200); const a = go('missile'); out.aim = a.filter(q => q[0] === 'aim').length; out.missile = a.filter(q => q[0] === 'missile').length; out.by = a.every(q => q[1]); out.falls = a.length > 2 && a[a.length - 1][2] < a[0][2];
      RaceLab.sim(3); const D = LAB.Sfx.drop; out.drop = 0; LAB.Sfx.drop = () => { out.drop++; }; put(-120); out.sound = go('sound').filter(q => q[0] === 'sound').length; LAB.Sfx.drop = D; return out;
    });
    ok(r.aim > 20 && r.missile > 2 && r.by && r.falls && r.sound > 30 && r.drop === 1, JSON.stringify(r)); await page.evaluate(() => RaceLab.Config.reset()); ok(!errors.length, errors.join(' | ')); await ctx.close();
  });

  // ---------- LAB 05 ----------
  await test('바이옴: LAB 패널 버튼으로 6개를 각각 바로 시작 · 배경 모듈 상태 · 오류 없음 (모바일 터치)', async () => {
    const { ctx, page, errors } = await open(browser, { mobile: true });
    await page.evaluate(() => { Object.assign(RaceLab.CFG, { endless: true }); RaceLab.start('same'); RaceLab.sim(4); });
    for (const b of ['CITY', 'SPACE', 'VOLCANO', 'SKY', 'ICE', 'ORIGINAL']) {
      await page.evaluate(() => { RaceLab.openPanel(); [...document.querySelectorAll('#lpTabs button')].find(x => x.textContent === 'BIOME').click(); });
      await page.tap(`#bioStart [data-biome=${b}]`);
      const s = await page.evaluate(() => { RaceLab.autopilot(true); RaceLab.sim(6); const r = RaceLab.race; return { b: r.zoneOf(r.player).biome, run: r.phase, st: RaceLab.Art.state.biome, on: RaceLab.Art.on, dead: RaceLab.Art.dead, coin: r.player.coinGot, q: RaceLab.Art.state.quality }; });
      ok(s.b === b && s.st === b && s.run === 'run' && s.on && !s.dead && s.q === 'MEDIUM', JSON.stringify(s));
      await page.screenshot({ path: path.join(SHOT, 'biome_' + b + '.png') });
    }
    ok(!errors.length, errors.join(' | ')); await ctx.close();
  });

  await test('전환: 결승선에 다가가며 0→1, 넘는 순간 다음 바이옴으로 이어진다 · LAB에서 다음 바이옴 지정', async () => {
    const { ctx, page, errors } = await open(browser);
    const s = await page.evaluate(() => {
      const L = RaceLab; Object.assign(L.CFG, { endless: true, seed: 5 }); L.start('same'); L.autopilot(true); L.sim(5); L.race.setNextBiome('SKY'); const out = { max: 0, jump: 0, seen: [], next: '' }; let last = 0, b = 'ORIGINAL';
      for (let i = 0; i < 60 * 45; i++) { L.sim(1 / 60); const q = L.Art.state; if (q.biome === b && Math.abs(q.transition - last) > 0.1) out.jump++; if (q.transition > out.max) { out.max = q.transition; out.next = q.nextBiome; } if (q.biome !== b) { out.atSwitch = last; b = q.biome; out.seen.push(b, q.nextBiome, q.transition, +q.altitude.toFixed(1)); break; } last = q.transition; }
      return out; });
    ok(s.next === 'SKY' && s.seen[0] === 'SKY' && s.seen[1] === null && s.seen[2] === 0 && s.seen[3] === 0 && s.atSwitch > 0.95 && s.jump === 0, JSON.stringify(s)); ok(!errors.length, errors.join()); await ctx.close();
  });

  await test('배경 모듈이 없거나 · 중간에 오류를 내거나 · OFF여도 게임은 기본 배경으로 계속된다', async () => {
    for (const how of ['missing', 'throws', 'off']) {
      const { ctx, page, errors } = await open(browser, { before: async p => { if (how === 'missing') await p.route('**/art/renderer.js*', r => r.abort()); } });
      const s = await page.evaluate(how => { const L = RaceLab; L.start('same', 'SPACE'); L.autopilot(true); L.sim(3); if (how === 'throws') window.ExoWorldArt.drawBackground = c => { c.save(); c.globalAlpha = 0; throw new Error('x'); }; if (how === 'off') L.CFG.art = false; const t = L.race.time; L.sim(3); return { on: L.Art.on && !L.Art.dead, t: L.race.time - t, a: document.getElementById('game').getContext('2d').globalAlpha }; }, how);
      ok(!s.on && s.t > 2.5 && s.a === 1, how + JSON.stringify(s)); ok(!errors.filter(e => !/ERR_FAILED|Failed to load/.test(e)).length, errors.join()); await ctx.close();
    }
  });

  await test('코인 · 약탈 연출: 먹으면 HUD가 오르고, 약탈 코인은 흩어졌다가 모두 승자에게 돌아온다', async () => {
    const { ctx, page, errors } = await open(browser);
    const s = await page.evaluate(() => { const L = RaceLab; L.CFG.endless = true; L.start('same', 'CITY'); L.autopilot(true); L.sim(6); const r = L.race, p = r.player, o = r.racers.find(x => !x.isPlayer && x.alive); const got = p.coinGot; p.coins = 100; o.coins = 40; o.x = p.x - 20; o.y = p.y; r.coins.steal(p, o, 300, true); const held = p.coins, mine = L.CoinFX.loot.slice(), n = mine.length; L.sim(0.2); let far = 0; for (const q of L.CoinFX.loot) far = Math.max(far, Math.hypot(q.x - p.x, q.y - p.y)); L.sim(2.5); return { got, n, far, left: L.CoinFX.loot.filter(q => mine.includes(q)).length, p: held, st: p.coinStole }; });
    ok(s.got > 0 && s.n >= 20 && s.far > 60 && s.left === 0 && s.p === 100 && s.st >= 40, JSON.stringify(s)); ok(!errors.length, errors.join()); await ctx.close();
  });

  await test('성능: 6개 바이옴 한 프레임 계산+그리기 시간 (모바일 화면)', async () => {
    const { ctx, page } = await open(browser, { mobile: true, dpr: 2 });
    const r = await page.evaluate(() => { const L = RaceLab, out = {}; L.CFG.endless = true; for (const b of ['ORIGINAL', 'CITY', 'SPACE', 'VOLCANO', 'SKY', 'ICE']) { L.start('same', b); L.autopilot(true); L.sim(3); const t = performance.now(); for (let i = 0; i < 90; i++) L.sim(1 / 60); out[b] = +((performance.now() - t) / 90).toFixed(1); } return out; });
    console.log('    ms/frame ' + JSON.stringify(r)); ok(Object.values(r).every(v => v < 40), JSON.stringify(r)); await ctx.close();
  });

  // ---------- LAB 06 원버튼 ----------
  const ready = p => p.evaluate(() => { let n = 0; const q = RaceLab.race.player; while (!(q.grounded && q.jumpCd <= 0 && q.state === 'race') && n++ < 900) RaceLab.sim(1 / 60); });
  const look = p => p.evaluate(() => { const q = RaceLab.race.player; return { j: q.s.jumps, h: RaceLab.holdPointers.size, v: q.vx, hold: q.holding, air: !q.grounded, bag: q.bag.join(), fx: Object.keys(q.fx), act: document.querySelector('#jumpBtn').textContent }; });
  await test('AUTO 키보드: 손 놓고도 달린다 · Space 한 번 = 점프 한 번(키 반복 무시) · ↑도 같은 버튼 · S 감속 · C로 세 조작 전환', async () => {
    const { ctx, page, errors } = await open(browser); await page.keyboard.press('Space');
    await page.evaluate(() => { const L = RaceLab; Object.assign(L.CFG, { endless: true, biomes: false, items: false, seed: 5 }); L.start('same'); L.sim(7); }); const a = await look(page); ok(a.v > 900 && a.j === 0 && a.h === 0, '자동 가속 ' + JSON.stringify(a));
    await ready(page); await page.keyboard.down('Space'); await page.keyboard.down('Space'); await page.evaluate(() => RaceLab.sim(2.5)); const b = await look(page); ok(b.j === 1, '누르고 있어도 한 번 ' + JSON.stringify(b)); await page.keyboard.up('Space');
    await ready(page); await page.keyboard.press('ArrowUp'); await page.evaluate(() => RaceLab.sim(0.05)); ok((await look(page)).j === 2, '아주 짧은 ↑ 탭');
    await ready(page); await page.keyboard.down('KeyS'); await page.evaluate(() => RaceLab.sim(0.02)); ok(await page.evaluate(() => RaceLab.race.player.braking), 'S 감속'); await page.keyboard.up('KeyS'); await page.evaluate(() => RaceLab.sim(0.02)); ok(!await page.evaluate(() => RaceLab.race.player.braking), '떼면 해제');
    const m = []; for (let i = 0; i < 3; i++) { await page.keyboard.press('KeyC'); m.push(await page.evaluate(() => RaceLab.CFG.ctlMode)); } ok(m.join() === 'CLASSIC,AUTO A,AUTO B', m.join()); ok(!errors.length, errors.join()); await ctx.close();
  });

  await test('AUTO 모바일: 메인 버튼 하나로 점프 → 꾹 → 떼기 · 누른 채로 아이템 교체와 사용 · 글자 안내 · 버튼 겹침 없음', async () => {
    const { ctx, page, errors } = await open(browser, { mobile: true }); await go(page);
    await page.evaluate(() => { const L = RaceLab; Object.assign(L.CFG, { endless: true, biomes: false, seed: 5 }); L.start('same'); L.sim(6); L.race.items.setBag(L.race.player, ['missile', 'bubble']); L.render(); });
    const cdp = await ctx.newCDPSession(page), mid = async (q, id) => { const b = await page.locator(q).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, id }; }, touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    const J = await mid('#jumpBtn', 1), Q = await mid('#slotBack', 2), E = await mid('#slotFront', 3); await ready(page); const j0 = (await look(page)).j;
    await touch('touchStart', J); await page.evaluate(() => { for (let n = 0; n < 40 && !RaceLab.ctl.dive; n++) RaceLab.sim(1 / 60); RaceLab.render(); }); let s = await look(page); ok(s.j === j0 + 1 && s.h === 1 && s.air && s.hold && /꾹…|떼기!/.test(s.act), '점프+꾹 ' + JSON.stringify(s));
    await touch('touchStart', J, Q); await page.evaluate(() => RaceLab.sim(0.02)); s = await look(page); ok(s.bag === 'bubble,missile' && s.h === 1, '교체 ' + JSON.stringify(s)); await touch('touchMove', J);
    await touch('touchStart', J, E); await page.evaluate(() => RaceLab.sim(0.02)); s = await look(page); ok(s.bag === 'missile' && s.fx.includes('bubble') && s.h === 1, '사용 ' + JSON.stringify(s));
    await touch('touchEnd'); await page.evaluate(() => RaceLab.sim(0.02)); ok((await look(page)).h === 0, '떼기'); await ready(page); ok((await look(page)).act === '점프', '지상 글자');
    await touch('touchStart', { x: 420, y: 200, id: 5 }); await page.evaluate(() => RaceLab.sim(0.05)); ok((await look(page)).j === j0 + 2, '화면 아무 데나 눌러도 점프'); await touch('touchEnd');
    for (const side of ['LEFT', 'RIGHT']) for (const vp of [{ width: 844, height: 390 }, { width: 667, height: 375 }, { width: 932, height: 430 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(vp); await page.evaluate(v => { RaceLab.Config.set('slotSide', v); }, side); await page.waitForTimeout(350); await page.evaluate(() => { RaceLab.pause(); RaceLab.resume(); RaceLab.render(); });
      const B = await page.evaluate(() => ['#slotBack', '#slotFront', '#jumpBtn', '#itemBar', '#hudBtns'].map(q => { const r = document.querySelector(q).getBoundingClientRect(); return { q, l: r.left, r: r.right, t: r.top, b: r.bottom }; }));
      for (const a of B) { ok(a.l >= 0 && a.r <= vp.width && a.t >= 0 && a.b <= vp.height, side + vp.width + ' 화면 밖 ' + JSON.stringify(a)); for (const b of B) ok(a === b || a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t, side + vp.width + ' 겹침 ' + a.q + b.q); }
    }
    ok(!errors.length, errors.join()); await ctx.close();
  });

  await test('캐릭터 · 코인 모듈: 원본 파일 그대로 · 없거나 오류를 내거나 OFF여도 기존 그림으로 계속된다', async () => {
    for (const how of ['ok', 'missing', 'throws', 'off']) {
      const { ctx, page, errors } = await open(browser, { before: async p => { if (how === 'missing') await p.route('**/art/racer.js*', r => r.abort()); } });
      const s = await page.evaluate(how => { const L = RaceLab; L.CFG.endless = true; L.start('same', 'CITY'); L.autopilot(true); L.sim(3); if (how === 'throws') window.ExoRacerArt.drawRacer = () => { throw new Error('x'); }; if (how === 'off') L.CFG.racerArt = false; const t = L.race.time; L.sim(5); const r = L.race, p = r.player, o = r.racers.find(x => !x.isPlayer && x.alive); o.coins = 60; L.Bus.emit('crash', p, o, 180, 'hit', p.x, p.y); r.coins.steal(p, o, 180, false); for (let i = 0; i < 40; i++) L.sim(1 / 60); return { on: RAon(), t: L.race.time - t, a: document.querySelector('canvas').getContext('2d').globalAlpha, coin: p.coinGot }; }, how);
      ok(s.on === (how === 'ok') && s.t > 4 && s.a === 1 && s.coin > 0, how + JSON.stringify(s)); ok(!errors.filter(e => !/ERR_FAILED|Failed to load/.test(e)).length, how + errors.join());
      if (how === 'ok') await page.screenshot({ path: path.join(SHOT, 'racer_art.png') }); await ctx.close();
    }
  });

  await test('새 효과음: 12종이 모두 풀리고 실제로 재생된다 · OFF거나 파일이 없으면 예전 전자음 · 오류 없음', async () => {
    for (const how of ['on', 'off', 'missing']) {
      const { ctx, page, errors } = await open(browser, { before: async p => { if (how === 'missing') await p.route('**/js/samples.js*', r => r.abort()); } });
      await go(page); await page.waitForTimeout(600);
      const s = await page.evaluate(how => { CFG.sfxRec = how !== 'off'; let rec = 0, osc = 0; const A = AudioContext.prototype, o = A.createOscillator; A.createOscillator = function () { osc++; return o.call(this); }; const st = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer && this.buffer.duration !== 2) rec++; return st.apply(this, a); };
        for (const [n, ...a] of [['jump'], ['perfect', 3], ['pad', 'speed'], ['slow'], ['crash'], ['hurt'], ['heartLoss'], ['coin', 5], ['loot', true], ['qualify', 1], ['missileGo'], ['drop']]) Sfx[n](...a); return { rec, osc }; }, how);
      ok(how === 'on' ? s.rec === 12 : s.rec === 0 && s.osc > 40, how + JSON.stringify(s)); ok(!errors.filter(e => !/ERR_FAILED|Failed to load/.test(e)).length, how + errors.join()); await ctx.close();
    }
  });

  await test('배경음: M 키로 5곡 순환 · 고른 곡만 내려받음 · 연타해도 마지막 곡 · 새로고침해도 유지 · 실패하면 앞 곡 유지 · 오류 없음', async () => {
    const { ctx, page, errors, requests } = await open(browser); const got = () => requests.filter(u => /\/bgm\/\w+\.js/.test(u)).map(u => u.match(/bgm\/(\w+)/)[1]).join();
    const now = n => page.waitForFunction(n => Sfx.bgmNow === n, n, { timeout: 15000 });
    await go(page); await now('ORIGINAL'); ok(got() === '', '미리 받음 ' + got());
    for (const n of ['NEON', 'POP', 'DRUM', 'FUNK', 'ORIGINAL']) { await page.keyboard.press('KeyM'); await now(n); if (n === 'NEON') await page.screenshot({ path: path.join(SHOT, 'bgm.png') }); }
    ok(got() === 'neon,pop,dnb,funk', got()); for (let i = 0; i < 3; i++) await page.keyboard.press('KeyM'); await now('DRUM'); ok(got() === 'neon,pop,dnb,funk,dnb', '연타 ' + got());
    await page.route('**/bgm/funk.js*', r => r.abort()); await page.keyboard.press('KeyM'); await page.waitForTimeout(700); ok(await page.evaluate(() => Sfx.bgmNow === 'DRUM' && RaceLab.CFG.bgmTrack === 'FUNK'), '실패 시 앞 곡');
    await page.reload(); ok(await page.evaluate(() => RaceLab.CFG.bgmTrack) === 'FUNK', '저장'); ok(!errors.filter(e => !/ERR_FAILED|Failed to load/.test(e)).length, errors.join()); await ctx.close();
  });

  await test('랭킹(실전 모드 · 가짜 Firebase): 실험 버튼 숨김 · 바꾼 규칙 무시 · 이름 입력 중 단축키 안 먹음 · 한 판에 한 번 · 보안 규칙에 맞는 형식 · 튜토리얼 귀 없음', async () => {
    const SDK = `window.sent = []; window.firebase = { apps: [], initializeApp: () => ({ firestore: () => ({ enablePersistence: async () => {}, collection: n => ({ add: async d => { sent.push([n, d]); }, orderBy: () => ({ limit: () => ({ onSnapshot: f => f({ docs: [{ id: 'a', data: () => ({ name: '<b>KIM', score: 30, dist: 9000, kmh: 300, cid: 'a' }) }] }) }) }) }) }) }) }; firebase.firestore = { FieldValue: { serverTimestamp: () => 'NOW' } };`;
    for (const mobile of [false, true]) {
      const { ctx, page, errors } = await open(browser, { mobile, url: URL0.replace('?lab', ''), before: async p => {
        await p.route('**/firebasejs/**', r => r.fulfill({ contentType: 'text/javascript', body: /app-compat/.test(r.request().url()) ? SDK : '' }));
        await p.addInitScript(() => localStorage.setItem('zivos.cfg.v1', '{"racers":3,"surviveRank":15,"bgmTrack":"POP"}')); } });
      await page.waitForFunction(() => Board.status === 'online'); await page.waitForTimeout(500); await page.screenshot({ path: path.join(SHOT, 'zivos_title_' + (mobile ? 'm' : 'd') + '.png') });
      const t = await page.evaluate(() => ({ title: document.title, li: document.querySelector('#titleBoard li span').textContent, dev: [...document.querySelectorAll('.dev')].filter(x => x.offsetParent).length, n: CFG.racers, s: CFG.surviveRank })); ok(t.title === 'ZIVOs' && t.li === '<b>KIM' && !t.dev && t.n === 8 && t.s === 5, JSON.stringify(t));
      await page.click('#colorPick button:nth-child(2)', { force: true }); ok(await page.evaluate(() => playerHue() === 0 && document.querySelectorAll('#colorPick [aria-pressed=true]').length === 1), '색 고르기');
      await page.click('#btnStart', { force: true }); ok(await page.evaluate(() => RaceLab.race.player.hue === 0 && RaceLab.race.rival.hue === 322), '튜토리얼 색'); ok(await page.evaluate(() => { let max = 0, n = 0; while (RaceLab.race.tutor && n++ < 6000) { RaceLab.sim(1 / 60); updateHats(RaceLab.race); if (RaceLab.race.tutor && Hat.ears) max++; } return max === 0; }), '튜토리얼 고양이 귀');
      await page.keyboard.press('KeyL'); ok(await page.evaluate(() => RaceLab.state === 'play'), 'L 키로 설정이 열림');
      await page.evaluate(() => { const r = RaceLab.race; r.record({ idx: 0 }, 1, false); r.player.nextFin = 1; r.eliminate(r.player, 'BREAK', 2, 'X'); RaceLab.sim(3); }); ok(await page.evaluate(() => RaceLab.state) === 'result', '결과'); await page.waitForTimeout(300); await page.screenshot({ path: path.join(SHOT, 'zivos_result_' + (mobile ? 'm' : 'd') + '.png') });
      await page.fill('#rankName', ''); await page.click('#rankName'); await page.keyboard.type('ROMA L'); ok(await page.evaluate(() => RaceLab.state === 'result' && !Panel.isOpen()), '입력 중 단축키'); await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
      const s = await page.evaluate(() => ({ sent, msg: document.getElementById('resRankMsg').textContent, form: document.getElementById('rankForm').classList.contains('hidden'), st: RaceLab.state, me: document.querySelector('#resBoard .me span').textContent })), [n, d] = s.sent[0] || [];
      ok(s.sent.length === 1 && n === 'board_zivos1' && Object.keys(d).sort().join() === 'cid,date,dist,kmh,name,score,skill' && d.name === 'ROMA L' && d.score === 6 && [d.dist, d.kmh].every(Number.isInteger) && d.dist >= 0 && d.kmh <= 100000 && d.skill === null && d.cid.length <= 32 && /2위/.test(s.msg) && s.form && s.st === 'result' && s.me === 'ROMA L', JSON.stringify(s));
      const seeds = await page.evaluate(() => { const a = RaceLab.race.seed, o = RaceLab.race.player.hue; document.getElementById('btnRetrySame').click(); const r = RaceLab.race; return { a, b: r.seed, o, h: r.player.hue, ai: r.racers.filter(x => !x.isPlayer).every(x => x.hue !== 0) }; }); ok(seeds.a !== seeds.b && seeds.o === 0 && seeds.h === 0 && seeds.ai, '매판 새 맵 · 색 유지 ' + JSON.stringify(seeds));
      await page.waitForTimeout(200); await page.screenshot({ path: path.join(SHOT, 'zivos_ranked_' + (mobile ? 'm' : 'd') + '.png') }); ok(!errors.filter(e => !/ERR_|Failed to load/.test(e)).length, errors.join()); await ctx.close();
    }
  });

  await test('튜토리얼 흐름: START = 튜토리얼 · 끝까지 가면 바로 ROUND 1 · 다시 달리기 = 생략 · 메인으로 → START = 다시 튜토리얼 · ESC · SKIP', async () => {
    for (const mobile of [false, true]) {
      const { ctx, page, errors } = await open(browser, { mobile }), tut = () => page.evaluate(() => !!RaceLab.race.tutor), clean = () => page.evaluate(() => { const p = RaceLab.race.player; return RaceLab.state === 'play' && !RaceLab.race.tutor && !RaceLab.race.timeScale && RaceLab.race.look == null && p.dur === 3 && !p.coins && !p.bag.length && RaceLab.race.score === 0 && !document.querySelector('.tut-on') && !document.body.classList.contains('tutor'); });
      const start = () => mobile ? page.tap('#btnStart', { force: true }) : page.click('#btnStart', { force: true });
      await start(); ok(await tut(), 'START'); await page.keyboard.press('Digit1'); ok(await page.evaluate(() => !RaceLab.race.player.bag.length && document.getElementById('itemBar').classList.contains('hidden')), '테스트용 아이템 막힘');
      await page.evaluate(() => { let n = 0; while (RaceLab.race.tutor && n++ < 6000) RaceLab.sim(1 / 60); }); ok(await clean() && await page.evaluate(() => RaceLab.race.phase === 'run' && RaceLab.race.player.vx > 900), '이어서 ROUND 1');
      await page.evaluate(() => { const r = RaceLab.race; r.stats.item.hitBy = 'sound'; for (let i = 1; i <= 24; i++) r.record({ idx: i - 1 }, i % 8 + 1, i % 8 > 4); r.player.nextFin = 24; r.eliminate(r.player, 'BREAK', 25, 'X'); RaceLab.sim(3); });
      const res = await page.evaluate(() => ({ st: RaceLab.state, n: document.querySelectorAll('#resRounds span').length, last: document.querySelector('#resRounds span:last-child').textContent, tips: [...document.querySelectorAll('#resTips button')].map(b => b.textContent).join('|'), best: RaceLab.Best.get(), score: RaceLab.race.score, scroll: document.getElementById('resRounds').scrollHeight > document.getElementById('resRounds').clientHeight }));
      ok(res.st === 'result' && res.n === 25 && /R25CRASH 탈락/.test(res.last) && /소리폭탄/.test(res.tips) && /ORIGINAL/.test(res.tips) && res.best === res.score && res.score === 48 && res.scroll, JSON.stringify(res)); await page.screenshot({ path: path.join(SHOT, 'result07_' + (mobile ? 'm' : 'd') + '.png') });
      const top = await page.evaluate(() => { const b = document.getElementById('btnRetrySame').getBoundingClientRect(), e = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return e && e.id; }); ok(top === 'btnRetrySame', '다시 달리기가 바로 보인다 ' + top);
      await page.click('#resTips button', { force: true }); ok(await page.evaluate(() => document.querySelectorAll('.gd-card').length === 11 && document.querySelector('.gd-card.on').dataset.guide === 'sound'), '가이드'); await page.click('#gdClose', { force: true });
      await page.click('#btnRetrySame', { force: true }); ok(await clean(), '다시 달리기'); await page.evaluate(() => RaceLab.pause()); await page.click('#btnPauseHome', { force: true }); ok(await page.evaluate(() => RaceLab.state === 'title' && !RaceLab.race && /최고 기록 48 PT/.test(document.getElementById('titleBest').textContent)), '메인으로');
      await start(); ok(await tut(), '메인에서 다시 = 튜토리얼'); await page.evaluate(() => { let n = 0; while (RaceLab.race.step !== 'press' && n++ < 2000) RaceLab.sim(1 / 60); }); ok(await page.evaluate(() => !!document.querySelector('.tut-on')), '버튼 강조');
      if (mobile) await page.tap('#skipBtn'); else await page.keyboard.press('Escape'); ok(await clean(), '건너뛰기'); ok(!errors.length, errors.join()); await ctx.close();
    }
  });

  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
