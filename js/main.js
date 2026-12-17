'use strict';
// =====================================================================
//  메인 루프 · 입력 · 화면 전환 · 결과 내보내기 · 캐시 버전 확인
// =====================================================================
(() => {
  const $ = id => document.getElementById(id);
  LAB.state = 'title';          // title | play | pause | panel | result
  let race = null, resultShown = false, resultAt = 0, lastCount = 4;
  const holdPointers = new Set();
  const keys = new Set();       // 누르고 있는 주행 키
  let pressed = false, brake = false;   // pressed: 마지막 프레임 뒤로 새로 눌렀다 (아주 짧은 탭 · 히트스톱 중 입력도 놓치지 않게)
  const ctl = new Control();
  const TUT_FLOW = 900;         // 튜토리얼에서 이어질 때 전원의 추가 출발 속도 (px/s)
  const input = { get down() { return holdPointers.size > 0 || keys.size > 0; } };
  function releaseAll() { holdPointers.clear(); keys.clear(); pressed = brake = false; }

  function show(id) { for (const s of ['title', 'pause', 'result']) $(s).classList.toggle('hidden', s !== id); }
  function setHud(on) { $('hudBtns').classList.toggle('hidden', !on); refreshJumpBtn(); refreshItems(); }
  function refreshJumpBtn() { $('jumpBtn').classList.toggle('hidden', !((CFG.manualJump || isAuto()) && LAB.state === 'play')); document.body.classList.toggle('auto', isAuto()); document.body.classList.toggle('slots-left', isAuto() && CFG.slotSide === 'LEFT' && matchMedia('(pointer: coarse) and (orientation: landscape)').matches); if (typeof measureJump === 'function') measureJump(); }

  // ---------- 레이스 시작 ----------
  function pickSeed(mode) {
    if (mode === 'new' || !LAB.DEV || (mode === 'auto' && !CFG.seedLock)) Config.set('seed', newSeed());   // 실전은 매판 새 맵 (바이옴 순서도 시드로 섞인다)
    return CFG.seed;
  }
  function startRace(mode = 'auto', first) {         // first: LAB에서 고른 시작 바이옴 (카운트다운도 짧게)
    const seed = pickSeed(mode);
    begin(new Race(seed, first)); if (first) race.countdown = Math.min(race.countdown, 1);
  }
  // 실전이든 튜토리얼이든 여기서만 바뀐다: 이전 레이스의 화면 · 입력 상태를 전부 지운다
  function begin(r) {
    race = r; race.presetName = CFG.preset;
    LAB.race = race;
    FX.reset(); IFX.booms.length = 0; CoinFX.reset(); if (RA) RA.reset(); Final.reset(); tutorReset(race.tutor); LAB.outText = ''; View.reset(race.player); View.update(0.016, race);
    releaseAll(); ctl.reset(); resultShown = false; lastCount = 4;
    LAB.state = 'play'; show(null); setHud(true);
    if (CFG.sound) { Sfx.init(); Sfx.bgm(true); }
  }
  // ---------- 튜토리얼: 메인 화면에서 시작할 때마다. 끝나거나 건너뛰면 새 Race 로 실전 ----------
  function startTutorial() { begin(new TutorRace(CFG.seed)); }
  function endTutorial() {                           // 게이트 통과: 카운트다운 없이 이어 달린다. 8명 모두 같은 만큼 빨라서 공평하다
    startRace('auto'); race.countdown = 0; race.update(1e-4); for (const r of race.racers) r.vx += TUT_FLOW;
    FX.banners.length = 0; banner('ROUND 1', `${CFG.surviveRank}등 안에 들어오세요!`, '#3dff7a', 1.6); flash('#ffffff', 0.9); sfx('pad', 'speed');
  }
  function goHome() { releaseAll(); tutorReset(); race = LAB.race = null; LAB.state = 'title'; Sfx.bgm(false); Sfx.silenceWind(); setHud(false); refreshTitleMeta(); show('title'); }
  LAB.restart = (mode, first) => { Sfx.init(); startRace(mode, first); };

  // ---------- 결과 기록 ----------
  LAB.exportRecord = () => {
    const r = race;
    return {
      lab: 'ZIVOs', build: LAB.BUILD, at: new Date().toISOString(),
      device: { w: FW, h: FH, dpr: DPR, touch: 'ontouchstart' in window, ua: navigator.userAgent.slice(0, 120) },
      seed: r ? r.seed : CFG.seed, preset: r ? r.presetName : CFG.preset, labPreset: Config.presetName(), itemPreset: Config.itemPresetName(),
      settings: Object.assign({}, CFG),
      summary: r ? r.stats.summary(r) : null,
      roundsResult: r ? r.world.finishes.filter(f => f.result).map(f => ({ round: f.idx + 1, result: f.result.map(x => `${x.pos}.${x.name}${x.q ? '' : x.exempt ? '(순위 밖)' : '(탈락)'}`) })) : [],
    };
  };
  LAB.textSummary = rec => {
    const s = rec.summary || {}, c = rec.settings;
    return [
      `[ZIVOs] ${rec.at.slice(0, 16)} build ${rec.build}`,
      `프리셋: ${rec.labPreset} · AI ${c.aiModel} · 역할 ${c.roles ? 'ON' : 'OFF'} · 기억 ${c.memory ? 'ON' : 'OFF'} · 라운드 난이도 ${c.roundRamp ? 'ON' : 'OFF'} · 공격성 ×${c.aggr}`,
      `설정: ${c.preset} · seed ${rec.seed} · 참가 ${c.racers} · TOP${c.surviveRank} 생존 · 라운드 ${c.roundLen}m · AI능력 ${c.aiSkill} · 실수 ×${c.aiMistake} · 보정 ${c.rubber ? c.rubberStr : 'OFF'}`,
      `조작 방식: ${c.ctlMode}${c.ctlMode === 'AUTO B' ? ' (유예 ' + c.ctlGrace + 's)' : ''}${c.ctlMode === 'CLASSIC' ? '' : ` · 예약 ${c.ctlBuf}s · 늦은 점프 ${c.ctlCoyote}s · 감속 ${c.brakeOn ? c.brakePow : 'OFF'}`}`,
      `조작: 수동점프 ${c.manualJump ? 'ON' : 'OFF'} (강도 ${c.jumpPower}, 쿨 ${c.jumpCd}s, 착지보상 ×${c.jumpLandMul}) · 가속 ${c.thrust} · PERFECT ${c.perfectWin}s ×${c.perfectMul}`,
      `CRASH: ${c.crashMode} (A ${c.absKmh} / B ${c.relMinKmh}+${Math.round(c.relRatio * 100)}% / C ${c.boostMinKmh} / D ${c.hybNormalKmh}·${c.hybBoostKmh}) · 내구도 ${c.maxDur} · 감속 ${c.crashDecel} · 탈선 ${c.derailT}s · 무적 ${c.invulnT}s · 회복 ${c.finishHeal}`,
      `결과: ${s.playTimeSec}s · 결승선 ${s.finishesPassed}개 · 탈락 ${s.eliminatedBy || '없음'}(R${s.eliminatedRound || '-'})`,
      `속도: 평균 ${s.avgKmh} / 최고 ${s.maxKmh} km/h · 평균 순위 ${s.avgRank} · 순위변화 ${s.rankChanges} · 추월 ${s.overtakes}/피추월 ${s.overtaken} · 주변 ${s.avgNearbyRivals}명 · 선두-후미 ${s.avgLeaderTailGapM}m`,
      `경쟁: 독주 ${s.soloPct}% · 고립 ${s.alonePct}% · 최근접 평균 ${s.nearestAvgM}m · 막판 순위변화 [${s.finishSwing}] · 맞수 ${(s.rivals || []).map(x => `${x.name}(추월 ${x.passed}:${x.passedMe} CRASH ${x.hit}:${x.hitMe})`).join(' ')}`,
      s.ai ? `AI: 선택 LV ${s.ai.selPct.join('/')} · 실행 ${s.ai.execPct.join('/')} · 공격 나/AI ${s.ai.atPlayer}/${s.ai.atAI} · JOKER 난입 ${s.ai.joker} · 기억 ${s.ai.mem} · HIDDEN ${s.ai.hidden.map(h => `R${h.round} ${h.fromRank}→${h.pos}`).join(' ') || '-'} · 역할이전 ${s.ai.roleLog.filter(l => l.from).length}` : '',
      `몸싸움: ${c.body ? 'ON' : 'OFF'} (밀기 ${c.bodyPush} · 넘기 ${c.bodyLift} · 속도유지 ${c.bodyKeep}) · 슬립스트림 ${c.slip ? 'ON ' + c.slipStr + '/' + c.slipDist + 'm' : 'OFF'}`,
      `몸싸움 결과: 전체 ${s.body ? s.body.bumps : 0}회 · 나 ${s.body ? s.body.playerBumps : 0}회 (타고넘기 ${s.body ? s.body.playerPops : 0}, 최대 ${s.body ? s.body.maxBumpKmh : 0}km/h) · 근접통과 ${s.body ? s.body.nearMiss : 0} · 슬립 ${s.body ? s.body.slipPct : 0}%`,
      `접촉 ${s.contacts && s.contacts.all}(나 ${s.contacts && s.contacts.player}) · CRASH 승 ${s.crash && s.crash.win}/패 ${s.crash && s.crash.lose} · 연속피격 ${s.crash && s.crash.chainHits} · 파괴(전체) ${s.crash && s.crash.breaksAll} · 피격 후 손실 ${s.avgLossAfterCrashM}m · 순위하락 ${s.avgRankDropAfterCrash}`,
      s.item ? `아이템: ${c.items ? 'ON' : 'OFF'} (첫 큐브 ${c.cubeFirst}s · 주기 ${c.cubeEvery}s${c.itemInf ? ' · 무제한' : ''}) · 큐브 ${s.item.cubes} · 사용 ${Object.entries(s.item.used).map(([k, n]) => ITEMS[k].label + n).join(' ') || '-'} · 명중 미사일 ${s.item.hits.missile}/소리 ${s.item.hits.sound} · 방어 ${s.item.blocks} · CRASH 연계 니트로 ${s.item.crashWith.nitro}/미사일 ${s.item.crashWith.missile}/은신 ${s.item.crashWith.stealth}` : '',
      `AI 아이템: 프리셋 ${rec.itemPreset} · 획득 ${c.aiCollect ? 'ON' : 'OFF'} 사용 ${c.aiUse ? 'ON' : 'OFF'} · 순위확률 ${c.rankOdds ? 'ON' : 'OFF'} 역할가중치 ${c.roleOdds ? 'ON' : 'OFF'} 역할전략 ${c.itemRoles ? 'ON' : 'OFF'} · 적극성 ×${c.itemAct} 공격 ×${c.itemAtk} 연계 ×${c.itemCombo} 반응 ×${c.itemReact} 집중제한 ${c.itemFocus}`,
      s.coin ? `코인: ${c.coins ? 'ON' : 'OFF'} (최대 +${Math.round(c.coinBonus * 100)}% · 밀도 ×${c.coinDensity} · 자석 ${c.coinMag}px) · 보유 ${s.coin.held} · 누적 ${s.coin.got} · 약탈 ${s.coin.stole} · 잃음 ${s.coin.lost} · 라운드별 [${s.coin.byRound}] · AI 평균 보유 ${s.coin.aiHeldAvg}` : '',
      `바이옴: ${c.biomes ? biomeLines(s).join(' | ') || '-' : 'OFF'}`,
      ...(s.itemAll ? itemReport(s).map(([k, v]) => k + ': ' + v) : []),
      `착지: PERFECT ${s.perfectRate}% (AI ${s.aiPerfectRate}%) · 수동점프 ${s.manualJumps}회 · 라운드: ${(s.rounds || []).map(x => x.pos + '/' + x.of).join(' ')}`,
      `접촉 속도차 분포(km/h ${(s.dvBucketsKmh || []).join(',')}): 전체 [${s.dvAll}] / CRASH [${s.dvCrash}]`,
    ].join('\n');
  };

  function showResult() {
    resultShown = true; resultAt = performance.now(); FX.roundCard = null; FX.banners.length = 0; LAB.state = 'result'; setHud(false);
    const rec = LAB.exportRecord(), s = rec.summary;
    History.push(rec);
    const p = race.player, best = Best.get(), top = Best.push(race.score), card = race.card;
    $('resTitle').textContent = p.outReason === 'BREAK' ? 'CRASH 탈락' : '레이스 종료';
    $('resReason').textContent = `ROUND ${s.eliminatedRound} · ${LAB.outText || CFG.surviveRank + '등 밖'}`;
    $('resScore').innerHTML = `<b>${race.score}<small> PT</small></b><span class="${top ? 'new' : ''}">${top ? '🎉 최고 기록 갱신!' : '최고 기록 ' + best + ' PT'}</span>`;
    $('resRounds').innerHTML = card.map(c => c.crash ? `<span class="no"><small>R${c.round}</small>CRASH 탈락<i>♥ −1</i></span>` : `<span class="${c.pos === 1 ? 'win' : c.hp ? 'no' : 'ok'}"><small>R${c.round}</small>${c.pos}위<i>+${c.pt} PT${c.hp ? ' · ♥ −1' : ''}</i></span>`).join('');
    $('resTips').replaceChildren(...guideTips(race).map(t => { const b = document.createElement('button'); b.innerHTML = `<b>${GUIDE[t.id].mark} ${guideName(t.id)}</b><small>${t.why}</small><span>${GUIDE[t.id].tip}</span>`; b.addEventListener('click', () => Guide.open($('result'), t.id)); return b; }));
    $('resMain').innerHTML = [['🏆 우승', card.filter(c => c.pos === 1).length + '번'], ['💥 CRASH 승리', s.crash.win + '번'], ['🪙 획득 코인', s.coin.got + '개']].map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('');
    // 이번 판에서 가장 많이 얽힌 상대
    const foe = p.mem.top();
    $('resRival').innerHTML = foe ? `<i style="background:hsl(${foe.hue},90%,55%)"></i><span>오늘의 맞수 <b style="color:hsl(${foe.hue},100%,75%)">${foe.name}</b><small>추월 ${foe.iPassed} : ${foe.passedMe} · 몸싸움 ${foe.bumps} · CRASH ${foe.iHit} : ${foe.hitMe}</small></span>` : '';
    const items = [
      ['통과 결승선', s.finishesPassed], ['플레이 시간', s.playTimeSec + 's'], ['평균 / 최고', s.avgKmh + ' / ' + s.maxKmh],
      ['평균 순위', s.avgRank], ['추월 / 피추월', s.overtakes + ' / ' + s.overtaken], ['CRASH 승 / 패', s.crash.win + ' / ' + s.crash.lose],
      ['PERFECT', s.perfectRate + '%'], ['접촉', s.contacts.player], ['수동 점프', s.manualJumps], ['몸싸움 / 근접', (s.body ? s.body.playerBumps : 0) + ' / ' + (s.body ? s.body.nearMiss : 0)],
      ['코인 보유 / 누적', s.coin.held + ' / ' + s.coin.got], ['약탈 / 잃음', s.coin.stole + ' / ' + s.coin.lost],
      ['아이템 사용', Object.values(s.item.used).reduce((a, b) => a + b, 0)], ['아이템 → CRASH', s.item.crashWith.nitro + s.item.crashWith.missile + s.item.crashWith.stealth],
    ];
    $('resGrid').innerHTML = items.map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('');
    $('resMeta').textContent = `Seed ${race.seed} · ${race.presetName} · CRASH ${CFG.crashMode} · 조작 ${CFG.ctlMode} · 몸싸움 ${CFG.body ? 'ON' : 'OFF'}`;
    Ranking.offer(race, s);
    show('result'); $('result').scrollTop = 0; $('resRounds').scrollTop = 1e6;   // 가장 최근 라운드가 보이게
    Sfx.bgm(false); Sfx.silenceWind();
  }

  // ---------- 일시정지 / 패널 ----------
  function pause() { if (LAB.state !== 'play') return; LAB.state = 'pause'; show('pause'); setHud(false); Sfx.silenceWind(); releaseAll(); }
  function resume() { if (LAB.state !== 'pause') return; LAB.state = 'play'; show(null); setHud(true); }
  function openPanel() {
    if (Panel.isOpen() || !LAB.DEV) return;
    const prev = LAB.state;
    if (prev === 'play') { LAB.state = 'panel'; setHud(false); Sfx.silenceWind(); }
    releaseAll();
    Panel.open(() => { if (LAB.state === 'panel') { LAB.state = 'play'; setHud(true); } ctl.reset(); refreshJumpBtn(); refreshTitleMeta(); });
  }
  LAB.openPanel = openPanel;

  // ---------- 입력 ----------
  canvas.addEventListener('pointerdown', e => {
    e.preventDefault();
    Sfx.init();
    if (LAB.state === 'play') { holdPointers.add(e.pointerId); pressed = true; }
  });
  const release = e => holdPointers.delete(e.pointerId);
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  window.addEventListener('blur', releaseAll);
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  // 메인 버튼: AUTO면 화면을 누른 것과 같다(떼는 순간까지 중요). CLASSIC이면 점프만
  const jb = $('jumpBtn');
  jb.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); Sfx.init(); if (!isAuto()) requestJump(); else if (LAB.state === 'play') { holdPointers.add(e.pointerId); pressed = true; } jb.classList.add('down'); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => jb.addEventListener(ev, () => jb.classList.remove('down')));
  jb.addEventListener('contextmenu', e => e.preventDefault());
  // ---------- 아이템: 모든 입력이 race.items 의 같은 함수를 부른다 ----------
  const playing = () => LAB.state === 'play' && race && race.player.alive;
  const useItem = () => playing() && race.items.use(race.player);
  const swapItem = () => playing() && race.items.swap(race.player);
  // 테스트 바: 칸이 차 있으면 오래된 것을 밀어낸다 → 마지막에 누른 두 개가 순서대로 남는다
  const giveItem = id => { if (playing()) race.items.setBag(race.player, [...race.player.bag, id].slice(-2)); };
  const press = (el, fn) => {                       // 누르는 즉시 반응. 가속 중인 손가락과 별개의 포인터
    el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); Sfx.init(); fn(); el.classList.add('down'); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => el.addEventListener(ev, () => el.classList.remove('down')));
    el.addEventListener('contextmenu', e => e.preventDefault());
  };
  press($('slotFront'), useItem); press($('slotBack'), swapItem);
  for (const id of ITEM_IDS) { const b = document.createElement('button'); b.dataset.item = id; b.title = ITEMS[id].label; b.style.backgroundImage = itemIconURL(id); press(b, () => giveItem(id)); $('itemBar').appendChild(b); }
  const infBtn = document.createElement('button'); infBtn.textContent = '∞'; infBtn.title = '무제한 사용'; press(infBtn, () => Config.set('itemInf', !CFG.itemInf)); $('itemBar').appendChild(infBtn);
  // AUTO 메인 버튼: 지금 무엇을 하는 버튼인지 글자로 알려 준다
  let actSig = '';
  function refreshAction() {
    const p = race && race.player; let t = 'JUMP', c = '';
    if (isAuto() && p && LAB.state === 'play') {
      if (p.grounded || p.state !== 'race') { t = '점프'; c = p.jumpCd > 0 || p.state !== 'race' ? 'wait' : ''; }
      else if (ctl.dive) { const q = p.predictLanding(race.world.terrain, 1); t = q && q.t <= CFG.perfectWin ? '떼기!' : '꾹…'; c = t === '떼기!' ? 'now' : 'hold'; }
      else { t = '꾹!'; c = 'air'; }
    }
    if (t + c === actSig) return; actSig = t + c; jb.textContent = t; jb.dataset.act = c;
  }
  let itemSig = '';
  function refreshItems() {
    const on = LAB.state === 'play' && CFG.items, bar = on && CFG.itemBar && LAB.DEV && !(race && race.tutor), p = race && race.player, bag = p ? p.bag : [], cast = p && p.cast;
    const sig = [on, bar, CFG.itemInf, bag, cast ? cast.id + Math.ceil(cast.t / cast.T * 40) : '', W, H].join();
    if (sig === itemSig) return;
    itemSig = sig;
    $('itemSlots').classList.toggle('hidden', !on); $('itemBar').classList.toggle('hidden', !bar); infBtn.classList.toggle('on', CFG.itemInf);
    [$('slotFront'), $('slotBack')].forEach((el, i) => { el.firstElementChild.style.backgroundImage = bag[i] ? itemIconURL(bag[i]) : 'none'; el.classList.toggle('empty', !bag[i]); el.dataset.item = bag[i] || ''; });
    $('slotFront').style.setProperty('--k', cast ? cast.t / cast.T : 0); $('slotFront').classList.toggle('cast', !!cast);
    if (on) { const b = $('itemSlots').getBoundingClientRect(); HUD.slots = { x: b.left + b.width / 2 - SAFE.l, y: (bar && W <= 780 ? Math.min(b.top, $('itemBar').getBoundingClientRect().top) : b.top) - SAFE.t }; } // 좁은 화면은 테스트 바가 슬롯 위에 있다
  }
  function requestJump() { if (LAB.state === 'play' && race && race.phase !== 'countdown') race.player.jumpReq = 0.12; }
  LAB.nextCtl = () => { const L = CFG_SCHEMA.find(s => s.key === 'ctlMode').options; Config.set('ctlMode', L[(L.indexOf(CFG.ctlMode) + 1) % 3]); ctl.reset(); refreshJumpBtn(); refreshTitleMeta(); pop('조작 ' + CFG.ctlMode, '#ffe25a', 34); Panel.quick(); };
  LAB.nextBgm = () => { const L = Config.schema('bgmTrack').options; Sfx.init(); Config.set('bgmTrack', L[(L.indexOf(CFG.bgmTrack) + 1) % L.length]); Panel.toast(`♪ 배경음 ${L.indexOf(CFG.bgmTrack) + 1}/${L.length} · ${CFG.bgmTrack}${CFG.sound ? '' : ' (사운드 꺼짐)'}`); refreshTitleMeta(); };
  function toggleBody() { Config.set('body', !CFG.body); pop('몸싸움 ' + (CFG.body ? 'ON' : 'OFF'), CFG.body ? '#ffb02b' : '#ffffff', 30); Panel.quick(); }
  function toggleJump() { Config.set('manualJump', !CFG.manualJump); refreshJumpBtn(); pop('수동 점프 ' + (CFG.manualJump ? 'ON' : 'OFF'), CFG.manualJump ? '#3dff7a' : '#ffffff', 30); Panel.quick(); }

  $('labBtn').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); openPanel(); });
  $('pauseBtn').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); pause(); });
  $('btnStart').addEventListener('click', () => { Sfx.init(); startTutorial(); });
  $('skipBtn').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); startRace('auto'); });
  for (const id of ['btnHome', 'btnPauseHome']) $(id).addEventListener('click', goHome);
  // 소리 · 배경음 버튼 (메인 · 일시정지)
  const sndText = () => { document.querySelectorAll('.snd').forEach(b => { b.textContent = CFG.sound ? '🔊 소리 켜짐' : '🔇 소리 꺼짐'; }); document.querySelectorAll('.bgm').forEach(b => { b.textContent = '♪ ' + CFG.bgmTrack; }); };
  document.querySelectorAll('.snd').forEach(b => b.addEventListener('click', () => { Sfx.init(); Config.set('sound', !CFG.sound); Sfx.setMuted(!CFG.sound); sndText(); }));
  document.querySelectorAll('.bgm').forEach(b => b.addEventListener('click', () => LAB.nextBgm()));
  // 내 구체 색
  const HUE_NAMES = ['분홍', '빨강', '주황', '노랑', '초록', '민트', '하늘', '보라'];
  const markHue = () => $('colorPick').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.h === playerHue()));
  PLAYER_HUES.forEach((h, i) => { const b = document.createElement('button'); b.dataset.h = h; b.style.background = `hsl(${h},85%,55%)`; b.setAttribute('aria-label', '내 구체 색: ' + HUE_NAMES[i]); b.title = HUE_NAMES[i];
    b.addEventListener('click', () => { try { localStorage.setItem(LS_PREFIX + 'hue', h); } catch (e) { /* 저장이 막힌 브라우저: 이번 판만 */ } markHue(); }); $('colorPick').appendChild(b); });
  markHue();
  $('btnTitleGuide').addEventListener('click', () => Guide.open($('title'))); $('btnResGuide').addEventListener('click', () => Guide.open($('result')));
  $('btnTitleLab').addEventListener('click', () => openPanel());
  $('btnResume').addEventListener('click', resume);
  $('btnPauseLab').addEventListener('click', () => { show(null); LAB.state = 'play'; openPanel(); });
  $('btnPauseRestart').addEventListener('click', () => startRace('auto'));
  $('btnRetrySame').addEventListener('click', () => startRace('same'));
  $('btnRetryNew').addEventListener('click', () => startRace('new'));
  $('btnResCopy').addEventListener('click', () => Panel.copyText(JSON.stringify(LAB.exportRecord(), null, 1), '결과 + 설정 JSON 복사됨'));
  $('btnResText').addEventListener('click', () => Panel.copyText(LAB.textSummary(LAB.exportRecord()), '요약 복사됨'));
  $('btnResLab').addEventListener('click', () => { Panel.setTab('STATS'); openPanel(); });
  $('rotateHint').addEventListener('click', () => $('rotateHint').classList.add('dismissed'));

  window.addEventListener('keydown', e => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const c = e.code;
    if (Panel.isOpen()) { if ((c === 'Escape' || c === 'KeyL') && !e.repeat) Panel.close(true); return; }
    if (Guide.isOpen()) { if (c === 'Escape' && !e.repeat) Guide.close(); return; }
    if (race && race.tutor && LAB.state === 'play') { if (c === 'Escape') { if (!e.repeat) startRace('auto'); return; } if (/^Digit/.test(c)) return; }   // 튜토리얼: ESC = 건너뛰기, 테스트용 아이템 키는 막는다
    const up = c === 'KeyW' || c === 'ArrowUp';
    if (c === 'Space' || up && isAuto() && LAB.state === 'play') { e.preventDefault(); if (LAB.state === 'play') { keys.add(c); if (!e.repeat) pressed = true; } else if (LAB.state === 'result' && performance.now() - resultAt < 900) return; /* 연타하다가 결과를 못 보고 넘기지 않게 */ else if ((LAB.state === 'title' || LAB.state === 'result') && !e.repeat) { Sfx.init(); if (LAB.state === 'result') startRace('same'); else startTutorial(); } }
    else if (up) { e.preventDefault(); if (!e.repeat) requestJump(); }
    else if (c === 'KeyE') { if (!e.repeat) useItem(); }
    else if (c === 'KeyQ') { if (!e.repeat) swapItem(); }
    else if (/^Digit[1-5]$/.test(c) && CFG.items && CFG.itemBar && LAB.DEV) { if (!e.repeat) giveItem(ITEM_IDS[c[5] - 1]); }
    else if (c === 'KeyS' || c === 'ArrowDown') { e.preventDefault(); brake = LAB.state === 'play'; }
    else if (c === 'KeyM' && !e.repeat) LAB.nextBgm();
    else if (c === 'KeyC' && !e.repeat && LAB.DEV) LAB.nextCtl();
    else if (c === 'KeyJ' && !e.repeat && LAB.DEV) toggleJump();
    else if (c === 'KeyB' && !e.repeat && LAB.DEV) toggleBody();
    else if (c === 'KeyL' && !e.repeat) openPanel();
    else if (c === 'KeyR' && !e.repeat && LAB.state !== 'title') startRace('auto');
    else if ((c === 'Escape' || c === 'KeyP') && !e.repeat) { if (LAB.state === 'play') pause(); else if (LAB.state === 'pause') resume(); }
  });
  window.addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'KeyS' || e.code === 'ArrowDown') brake = false; });
  document.addEventListener('visibilitychange', () => { if (document.hidden && LAB.state === 'play') pause(); });

  // ---------- 메인 루프 ----------
  let autopilot = null; // 테스트용: 플레이어를 AI 두뇌로 운전
  function tickFrame(rdt) {
    View.time += rdt; Sfx.track();
    let dt = rdt;
    const running = LAB.state === 'play' || (LAB.state === 'result' && race);
    if (!running) dt = 0;
    if (FX.hitstop > 0) { FX.hitstop -= rdt; dt = 0; }
    if (FX.slowT > 0) { FX.slowT -= rdt; dt *= FX.slowScale; }
    if (race && race.tutor && LAB.state === 'play') { if (FX.hitstop <= 0) { race.down = input.down; race.tick(rdt); } dt *= race.timeScale; }
    Art.dt = dt;
    if (race) {
      if (autopilot && race.player.alive && LAB.state === 'play') autopilot.think(race.player, race, dt || 1 / 60);
      else if (dt > 0) { const on = LAB.state === 'play'; ctl.drive(race.player, dt, on && input.down, on && pressed && race.phase === 'run', on && brake); pressed = false; }
      if (dt > 0) {
        if (RA) RA.begin(race.time, Art.state.quality);
        race.update(dt);
        if (race.phase === 'countdown') { const c = Math.ceil(race.countdown); if (c !== lastCount && c > 0 && c <= 3) { lastCount = c; if (CFG.sound) Sfx.count(c); } }
        updateJellies(race, dt);
        if (race.done) { endTutorial(); return; }
      }
      updateFX(dt, LAB.state === 'pause' || LAB.state === 'panel' ? 0 : rdt);
      Final.update(race, rdt);
      if (LAB.state !== 'pause' && LAB.state !== 'panel') View.update(rdt, race);
      if (LAB.state === 'play' && CFG.sound) Sfx.wind(race.player.alive ? clamp(race.player.speed / 3200, 0, 1.3) : 0);
      if (race.phase === 'over' && race.overT > 2.2 && !resultShown && LAB.state === 'play') showResult();
    }
  }
  function measureJump() { const b = $('jumpBtn'); HUD.jumpH = b.classList.contains('hidden') ? 30 : b.getBoundingClientRect().height + 20; }
  window.addEventListener('resize', () => setTimeout(measureJump, 50));
  function render(rdt) {
    refreshItems(); refreshAction();
    if (!race) { ctx.setTransform(DPR, 0, 0, DPR, 0, 0); Art.read(null, 0); if (!Art.call('drawBackground')) { drawSky(SKY_HUE); drawParallax(SKY_HUE); } return; }
    renderWorld(race);
    withSafe(() => { if (LAB.state !== 'title') drawHUD(race, rdt); });
  }
  let last = performance.now();
  function frame(now) {
    let rdt = (now - last) / 1000; last = now;
    if (!(rdt > 0)) rdt = 0;
    if (race && LAB.state === 'play') race.stats.frame(rdt * 1000);
    HUD.frameAcc += rdt; HUD.frameN++;
    if (HUD.frameAcc > 0.5) { HUD.fps = HUD.frameN / HUD.frameAcc; HUD.frameAcc = 0; HUD.frameN = 0; }
    if (rdt > 0.05) rdt = 0.05;
    tickFrame(rdt);
    render(rdt);
    requestAnimationFrame(frame);
  }

  // ---------- 시작 ----------
  document.body.classList.toggle('lab', LAB.DEV);
  Sfx.setMuted(!CFG.sound);
  $('buildTag').textContent = `build ${LAB.BUILD}`;
  const HOW = {
    AUTO: '<div><b>저절로 달린다</b> 버튼은 하나! (Space · 화면 터치)</div><div><b>땅에서 누르기</b> 점프 — 뒤에서 오는 강자를 뛰어넘기</div><div><b>공중에서 꾹 → 착지 직전에 떼기</b> PERFECT → 가속 + <span class="hl">⚡ CRASH POWER</span></div>',
    CLASSIC: '<div><b>꾹 누르기</b> (Space · 클릭 · 화면 터치) 지상 가속 / 공중 차지</div><div><b>착지 직전에 떼기</b> PERFECT → 가속 + <span class="hl">⚡ CRASH POWER</span></div><div><b>W · ↑ · JUMP 버튼</b> 수동 점프 (지상) — 뒤에서 오는 강자를 뛰어넘기</div>',
  };
  function refreshTitleMeta() { sndText(); $('howCtl').innerHTML = HOW[isAuto() ? 'AUTO' : 'CLASSIC']; $('titleBest').textContent = Best.get() ? `🏆 최고 기록 ${Best.get()} PT` : ''; $('titlePresets').replaceChildren(Panel.presetRow(refreshTitleMeta)); $('titleMeta').textContent = `AI 아이템 ${Config.itemPresetName()} · Seed ${CFG.seed}${CFG.seedLock ? ' (고정)' : ''} · ${CFG.preset} · CRASH ${CFG.crashMode} · 수동 점프 ${CFG.manualJump ? 'ON' : 'OFF'} · 몸싸움 ${CFG.body ? 'ON' : 'OFF'} · 참가 ${CFG.racers}명 · ♪ ${CFG.bgmTrack} (M 키로 변경)`; }
  refreshTitleMeta();
  show('title'); setHud(false);
  requestAnimationFrame(frame);

  // 모바일 캐시: 서버의 version.json 이 지금 실행 중인 빌드와 다르면 새 주소로 다시 연다
  if (location.protocol.startsWith('http')) {
    fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(v => {
      if (!v || !v.build || v.build === LAB.BUILD) return;
      const u = new URL(location.href);
      if (u.searchParams.get('b') === v.build) return; // 이미 한 번 시도함 (무한 새로고침 방지)
      u.searchParams.set('b', v.build); location.replace(u.toString());
    }).catch(() => {});
  }

  // ---------- 테스트 / 디버그 API ----------
  window.RaceLab = {
    get race() { return race; }, get state() { return LAB.state; }, CFG, Config, Bus, FX, View,
    start(mode = 'auto', first) { startRace(mode, first); }, tutorial: startTutorial, home: goHome, Best, Art, CoinFX,
    hold(v) { if (v && !keys.has('test')) pressed = true; v ? keys.add('test') : keys.delete('test'); }, brake(v) { brake = !!v; }, ctl, jump: requestJump, useItem, swapItem, giveItem, ITEMS, ItemAI, itemThreats,
    autopilot(on, persona = 'steady') { autopilot = on ? new AIBrain(mulberry32(99), persona) : null; if (autopilot) autopilot.startDelay = 0; },
    holdPointers,
    // 실시간을 기다리지 않고 sec 초만큼 시뮬레이션 (fn: 매 프레임 콜백)
    sim(sec, fn) { for (let i = 0; i < Math.round(sec * 60); i++) { if (fn) fn(race); tickFrame(1 / 60); } render(1 / 60); },
    render() { render(1 / 60); },
    exportRecord: LAB.exportRecord, textSummary: LAB.textSummary, openPanel, pause, resume, showResult,
  };
})();
