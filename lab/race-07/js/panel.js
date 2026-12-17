'use strict';
// =====================================================================
//  LAB 실시간 설정 패널 — CFG_SCHEMA 에서 자동 생성. 열면 주행 일시정지.
// =====================================================================
const Panel = (() => {
  const $ = id => document.getElementById(id);
  const TABS = ['RACE', 'BIOME', 'COIN', 'ITEM', 'AI', 'CONTROL', 'CRASH', 'BODY', 'TRACK', 'SYSTEM', 'STATS'];
  const APPLY_TXT = { live: '즉시', next: '다음 결승선부터', restart: '재시작 필요' };
  let tab = 'RACE', pendingRestart = false, advOpen = false, onClose = null;
  const el = $('labPanel'), body = $('lpBody'), tabsEl = $('lpTabs');

  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 1600);
  }
  function fmt(s, v) {
    if (s.type === 'range') { const d = s.step < 1 ? (s.step < 0.1 ? 2 : (s.step % 0.1 ? 2 : 1)) : 0; return (+v).toFixed(d); }
    return String(v);
  }
  function markRestart(s) {
    if (s.apply === 'restart') { pendingRestart = true; refreshFoot(); }
  }
  function refreshFoot() {
    $('lpRestartNote').classList.toggle('hidden', !pendingRestart);
    for (const id of ['lpRestart', 'lpSameSeed', 'lpNewSeed']) $(id).classList.toggle('pulse', pendingRestart);
  }
  function quick() {
    $('qCtl').textContent = '조작 ' + CFG.ctlMode;
    $('qJump').textContent = '수동 점프 ' + (CFG.manualJump ? 'ON' : 'OFF');
    $('qJump').classList.toggle('on', CFG.manualJump);
    $('qCrash').textContent = 'CRASH · ' + CFG.crashMode;
    $('qCrash').classList.toggle('on', CFG.crashMode !== 'OFF');
    $('qBody').textContent = '몸싸움 ' + (CFG.body ? 'ON' : 'OFF');
    $('qBody').classList.toggle('on', CFG.body);
  }
  function row(s) {
    const r = document.createElement('div'); r.className = 'lp-row';
    const head = document.createElement('div'); head.className = 'lp-rhead';
    head.innerHTML = `<span class="lp-label">${s.label}</span><span class="lp-badge ${s.apply}">${APPLY_TXT[s.apply]}</span>`;
    r.appendChild(head);
    const ctl = document.createElement('div'); ctl.className = 'lp-ctl';
    if (s.type === 'range' || s.type === 'number') {
      let rng = null;
      if (s.type === 'range') {
        rng = document.createElement('input'); rng.type = 'range'; rng.min = s.min; rng.max = s.max; rng.step = s.step; rng.value = CFG[s.key];
        ctl.appendChild(rng);
      }
      const num = document.createElement('input'); num.type = 'number'; num.inputMode = 'decimal';
      num.min = s.min; num.max = s.max; num.step = s.step || 1; num.value = fmt(s, CFG[s.key]); num.className = 'lp-num' + (s.type === 'number' ? ' wide' : '');
      ctl.appendChild(num);
      if (s.unit) { const u = document.createElement('span'); u.className = 'lp-unit'; u.textContent = s.unit; ctl.appendChild(u); }
      const commit = v => { Config.set(s.key, v); num.value = fmt(s, CFG[s.key]); if (rng) rng.value = CFG[s.key]; markRestart(s); quick(); };
      if (rng) rng.addEventListener('input', () => { Config.set(s.key, +rng.value); num.value = fmt(s, CFG[s.key]); markRestart(s); });
      num.addEventListener('change', () => commit(+num.value));
      num.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') num.blur(); });
    } else if (s.type === 'bool') {
      const b = document.createElement('button'); b.className = 'lp-toggle';
      const paint = () => { b.textContent = CFG[s.key] ? 'ON' : 'OFF'; b.classList.toggle('on', !!CFG[s.key]); };
      paint();
      b.addEventListener('click', () => { Config.set(s.key, !CFG[s.key]); paint(); markRestart(s); quick(); if (s.key === 'sound') Sfx.setMuted(!CFG.sound); });
      ctl.appendChild(b);
    } else if (s.type === 'select') {
      const g = document.createElement('div'); g.className = 'lp-seg';
      for (const o of s.options) {
        const b = document.createElement('button'); b.textContent = o; b.classList.toggle('on', CFG[s.key] === o);
        b.addEventListener('click', () => { Config.set(s.key, o); [...g.children].forEach(c => c.classList.toggle('on', c.textContent === CFG[s.key])); markRestart(s); quick(); });
        g.appendChild(b);
      }
      ctl.appendChild(g);
    }
    r.appendChild(ctl);
    const d = document.createElement('div'); d.className = 'lp-desc'; d.textContent = s.desc; r.appendChild(d);
    return r;
  }
  function btn(text, fn, cls = '') { const b = document.createElement('button'); b.className = 'lp-btn ' + cls; b.textContent = text; b.addEventListener('click', fn); return b; }
  function section(title) { const h = document.createElement('div'); h.className = 'lp-sec'; h.textContent = title; return h; }

  // 프리셋 버튼 줄 (패널 · 타이틀 공용)
  function presetRow(after, item = false) {          // item: 아이템 실험 프리셋 (즉시 적용)
    const w = document.createElement('div'); w.className = 'lp-presets';
    const cur = item ? Config.itemPresetName() : Config.presetName(), all = item ? LAB.ITEM_PRESETS : LAB.LAB_PRESETS;
    for (const [n, p] of Object.entries(all)) {
      const b = document.createElement('button'); b.className = 'chip' + (n === cur ? ' on' : ''); b.textContent = n; b.dataset[item ? 'itemPreset' : 'preset'] = n; b.title = p.desc;
      b.addEventListener('click', () => { if (item) Config.applyItemPreset(n); else Config.applyPreset(n); if (!item && LAB.race && LAB.state !== 'title') { pendingRestart = true; refreshFoot(); } toast(`${n} — ${p.desc}`); after(); });
      w.appendChild(b);
    }
    const d = document.createElement('div'); d.className = 'lp-desc'; d.textContent = cur === 'CUSTOM' ? '직접 조정한 설정' : `${cur}: ${all[cur].desc}`;
    w.appendChild(d); return w;
  }
  function render() {
    tabsEl.innerHTML = '';
    for (const t of TABS) {
      const b = document.createElement('button'); b.textContent = t; b.classList.toggle('on', t === tab);
      b.addEventListener('click', () => { tab = t; render(); }); tabsEl.appendChild(b);
    }
    body.innerHTML = '';
    if (tab === 'STATS') { renderStats(); return; }
    if (tab === 'CRASH') {
      const n = document.createElement('div'); n.className = 'lp-note';
      n.innerHTML = '속도는 <b>트랙 진행 방향(수평) 성분</b>만 비교한다. 수직 낙하 속도로는 공격이 되지 않는다. 기준 미만 접촉은 몸싸움(BODY)으로 처리된다.';
      body.appendChild(n);
    }
    if (tab === 'RACE' || tab === 'AI') { body.appendChild(section('프리셋 — 한 번에 바꾸기')); body.appendChild(presetRow(() => { render(); quick(); })); }
    if (tab === 'ITEM') { renderItems(); return; }
    if (tab === 'BIOME') { renderBiome(); return; }
    const rows = CFG_SCHEMA.filter(s => s.tab === tab), adv = rows.filter(s => s.adv);
    for (const s of rows) if (!s.adv) body.appendChild(row(s));
    if (adv.length) {
      const d = document.createElement('details'); d.className = 'lp-adv'; d.open = advOpen;
      d.innerHTML = `<summary>고급 설정 (${adv.length})</summary>`;
      d.addEventListener('toggle', () => { advOpen = d.open; });
      for (const s of adv) d.appendChild(row(s));
      body.appendChild(d);
    }
    if (tab === 'TRACK') {
      const r = LAB.race;
      const n = document.createElement('div'); n.className = 'lp-note';
      n.textContent = `현재 주행: Seed ${r ? r.seed : '-'} · ${r ? r.presetName : '-'} · 결승선 간격은 RACE › 라운드 길이`;
      body.appendChild(n);
      const g = document.createElement('div'); g.className = 'lp-btns';
      g.appendChild(btn('같은 Seed로 재시작', () => restart('same'), 'primary'));
      g.appendChild(btn('새 Seed로 재시작', () => restart('new')));
      body.appendChild(g);
    }
    if (tab === 'SYSTEM') {
      body.appendChild(section('실행'));
      let g = document.createElement('div'); g.className = 'lp-btns';
      g.appendChild(btn('즉시 재시작', () => restart('auto'), 'primary'));
      g.appendChild(btn('기본 설정 복원', () => { if (confirm('모든 LAB 설정을 기본값으로 되돌릴까요?')) { Config.reset(); Sfx.setMuted(!CFG.sound); pendingRestart = true; refreshFoot(); render(); quick(); toast('기본값 복원 — 재시작하면 모두 적용'); } }));
      body.appendChild(g);
      body.appendChild(section('설정 저장 / 불러오기 (이 기기)'));
      const slots = Config.slots();
      g = document.createElement('div'); g.className = 'lp-btns';
      for (const i of [1, 2, 3]) {
        g.appendChild(btn(`슬롯 ${i} 저장`, () => { Config.saveSlot(i); toast(`슬롯 ${i}에 저장`); render(); }));
        g.appendChild(btn(slots[i] ? `슬롯 ${i} 불러오기` : `슬롯 ${i} (비어 있음)`, () => { if (Config.loadSlot(i)) { Sfx.setMuted(!CFG.sound); pendingRestart = true; refreshFoot(); render(); quick(); toast(`슬롯 ${i} 불러옴`); } }, slots[i] ? '' : 'dim'));
      }
      body.appendChild(g);
      g = document.createElement('div'); g.className = 'lp-btns';
      g.appendChild(btn('설정 JSON 복사', () => copyText(JSON.stringify(CFG, null, 1), '설정 JSON 복사됨')));
      g.appendChild(btn('JSON 붙여넣어 적용', () => {
        const t = prompt('설정 JSON을 붙여넣으세요');
        if (!t) return;
        try { Object.assign(CFG, Config.sanitize(Object.assign({}, CFG, JSON.parse(t)))); Config.save(); pendingRestart = true; refreshFoot(); render(); quick(); toast('적용됨'); } catch (e) { toast('JSON 형식 오류'); }
      }));
      body.appendChild(g);
      const n = document.createElement('div'); n.className = 'lp-note';
      n.innerHTML = `설정은 자동 저장되어 새로고침 후에도 유지됩니다 (localStorage: <code>${CFG_KEY}</code>, 전시판과 분리). 온라인 랭킹에는 기록하지 않습니다.<br>단축키: Space 가속 · W/↑ 점프 · J 수동 점프 ON/OFF · B 몸싸움 ON/OFF · E 아이템 사용 · Q 순서 교체 · 1~5 아이템 받기 · L 패널 · R 재시작 · P 일시정지<br>build ${LAB.BUILD} · <a href="../../" target="_blank" rel="noopener">전시 버전 열기</a>`;
      body.appendChild(n);
    }
  }

  // ---------- BIOME: 바로 시작 · 다음 라운드 · 바이옴별 수치 ----------
  const openBio = new Set();
  function renderBiome() {
    const r = LAB.race, live = r && r.plan && r.player.alive && LAB.state !== 'result' && CFG.biomes;
    const pick = (id, fn) => { const w = document.createElement('div'); w.className = 'lp-presets'; w.id = id; for (const b of BIOMES) { const c = document.createElement('button'); c.className = 'chip'; c.textContent = b; c.dataset.biome = b; c.style.borderColor = BIOME_LOOK[b].col; c.addEventListener('click', () => fn(b)); w.appendChild(c); } return w; };
    const start = b => { if (!CFG.biomes) { Config.set('biomes', true); } pendingRestart = false; refreshFoot(); close(false); LAB.restart(CFG.seedLock ? 'same' : 'auto', b); };
    body.appendChild(section('바로 시작 — 누르면 그 바이옴에서 새로 달린다')); body.appendChild(pick('bioStart', start));
    if (live) {
      const now = r.zoneOf(r.player), g = document.createElement('div'); g.className = 'lp-btns'; g.appendChild(btn(`지금 바이옴(${now.biome}) 처음부터`, () => { close(false); LAB.restart('same', now.biome); }, 'primary')); body.appendChild(g);
      body.appendChild(section('다음 라운드 바이옴 고르기')); body.appendChild(pick('bioNext', b => { const n = r.setNextBiome(b); toast(`R${n} → ${b}`); render(); }));
      const n = document.createElement('div'); n.className = 'lp-note'; n.innerHTML = '예정: ' + [0, 1, 2, 3, 4].map(i => `R${now.idx + i + 1} <b style="color:${BIOME_LOOK[r.plan.get(now.idx + i)].col}">${r.plan.get(now.idx + i)}</b>`).join(' → '); body.appendChild(n);
    }
    const rows = CFG_SCHEMA.filter(s => s.tab === 'BIOME');
    body.appendChild(section('공통')); for (const s of rows) if (!s.bio) body.appendChild(row(s));
    body.appendChild(section('바이옴별 기믹 · 물리 — 눌러서 펼치기'));
    for (const b of BIOMES) {
      const L = rows.filter(s => s.bio === b); if (!L.length) continue;
      const d = document.createElement('details'); d.className = 'lp-adv'; d.open = openBio.has(b); d.dataset.biome = b; d.innerHTML = `<summary>${b}</summary>`;
      d.addEventListener('toggle', () => { d.open ? openBio.add(b) : openBio.delete(b); });
      for (const s of L) d.appendChild(row(s));
      d.appendChild(btn('이 바이옴만 기본값으로', () => { for (const s of L) Config.set(s.key, s.def); render(); toast(b + ' 기본값 복원'); })); body.appendChild(d);
    }
  }

  // ---------- ITEM: 조합 지급 · 큐브 · 아이템별 수치 ----------
  const load = [null, null];                       // 앞칸 · 뒷칸에 넣을 것
  const openItems = new Set();
  function renderItems() {
    const r = LAB.race, p = r && r.player, live = p && p.alive && LAB.state !== 'result';
    const apply = msg => { if (!live) { toast('레이스를 시작한 뒤에 받을 수 있습니다'); return; } r.items.setBag(p, load); toast(msg || '지급: ' + (p.bag.map(id => ITEMS[id].label).join(' + ') || '비움')); render(); };
    if (live && load.filter(Boolean).join() !== p.bag.join()) { load[0] = p.bag[0] || null; load[1] = p.bag[1] || null; } // 그새 쓰거나 얻었으면 실제 보관함에 맞춘다
    body.appendChild(section('아이템 실험 프리셋 — 주행 설정은 그대로')); body.appendChild(presetRow(render, true));
    body.appendChild(section('바로 받기 — 두 개를 골라 조합 실험'));
    ['앞칸 (E)', '뒷칸 (Q로 교체)'].forEach((name, i) => {
      const w = document.createElement('div'); w.className = 'lp-pick'; w.dataset.slot = i; w.innerHTML = `<b>${name}</b>`;
      for (const id of [null, ...ITEM_IDS]) {
        const b = document.createElement('button'); b.dataset.item = id || 'none'; b.title = id ? ITEMS[id].label : '비움'; b.innerHTML = `<i></i><small>${b.title}</small>`;
        if (id) b.firstChild.style.backgroundImage = itemIconURL(id); b.classList.toggle('on', load[i] === id);
        b.addEventListener('click', () => { load[i] = id; apply(); }); w.appendChild(b);
      }
      body.appendChild(w);
    });
    const g = document.createElement('div'); g.className = 'lp-btns';
    g.appendChild(btn('큐브 지금 부르기', () => { if (live) { r.items.groups = []; r.items.callCube = true; toast('계속하면 앞에 큐브가 나옵니다'); } else toast('레이스를 시작한 뒤에 쓸 수 있습니다'); }));
    g.appendChild(btn('아이템 초기화', () => { load[0] = load[1] = null; if (live) { for (const id of Object.keys(p.fx)) r.items.end(p, id, 'reset'); } apply('보관함과 지속 효과를 비웠습니다'); }));
    body.appendChild(g);
    const rows = CFG_SCHEMA.filter(s => s.tab === 'ITEM');
    body.appendChild(section('AI 아이템')); for (const s of rows) if (s.ai) body.appendChild(row(s));
    renderBags(r, live);
    body.appendChild(section('시스템 · 큐브')); for (const s of rows) if (!s.item && !s.ai) body.appendChild(row(s));
    body.appendChild(section('아이템별 수치 — 눌러서 펼치기'));
    for (const id of ITEM_IDS) {
      const d = document.createElement('details'); d.className = 'lp-adv'; d.open = openItems.has(id); d.dataset.item = id;
      d.innerHTML = `<summary><i style="background-image:${itemIconURL(id).replace(/"/g, '')}"></i>${ITEMS[id].label}</summary>`;
      d.addEventListener('toggle', () => { d.open ? openItems.add(id) : openItems.delete(id); });
      for (const s of rows) if (s.item === id) d.appendChild(row(s));
      d.appendChild(btn('이 아이템만 기본값으로', () => { Config.resetItem(id); render(); toast(ITEMS[id].label + ' 기본값 복원'); }));
      body.appendChild(d);
    }
  }

  // 지금 달리는 AI의 보관함 보기 · 바꾸기
  function renderBags(r, live) {
    body.appendChild(section('AI 보관함 — 보기 · 지정'));
    const ais = live ? r.ranked.filter(o => o.alive && !o.isPlayer) : [];
    if (!ais.length) { const n = document.createElement('div'); n.className = 'lp-note'; n.textContent = '레이스를 시작한 뒤 열면 AI마다 가진 아이템을 보고 바꿀 수 있습니다.'; body.appendChild(n); return; }
    const all = document.createElement('div'); all.className = 'lp-pick'; all.id = 'lpAllAI'; all.innerHTML = '<b>모두에게</b>';
    for (const id of [null, ...ITEM_IDS]) {
      const b = document.createElement('button'); b.dataset.item = id || 'none'; b.innerHTML = `<i></i><small>${id ? ITEMS[id].label : '비움'}</small>`; if (id) b.firstChild.style.backgroundImage = itemIconURL(id);
      b.addEventListener('click', () => { for (const o of ais) r.items.setBag(o, [id]); toast(id ? '모든 AI에게 ' + ITEMS[id].label : '모든 AI 보관함 비움'); render(); }); all.appendChild(b);
    }
    body.appendChild(all);
    for (const o of ais) {
      const w = document.createElement('div'); w.className = 'lp-bag'; w.innerHTML = `<i style="background:hsl(${o.hue},90%,55%)"></i><b>${o.rank}위 ${o.name}<small>${o.role || 'NORMAL'}</small></b>`;
      const sel = [0, 1].map(i => {
        const e = document.createElement('select'); e.setAttribute('aria-label', `${o.name} ${i ? '뒷칸' : '앞칸'}`);
        for (const id of ['', ...ITEM_IDS]) e.add(new Option(id ? ITEMS[id].label : '비움', id)); e.value = o.bag[i] || ''; w.appendChild(e); return e;
      });
      for (const e of sel) e.addEventListener('change', () => { r.items.setBag(o, sel.map(q => q.value)); sel.forEach((q, i) => { q.value = o.bag[i] || ''; }); });
      body.appendChild(w);
    }
  }

  // ---------- STATS ----------
  function bars(title, labels, vals, col) {
    const w = document.createElement('div'); w.className = 'st-bars';
    const max = Math.max(1, ...vals);
    w.innerHTML = `<div class="st-bt">${title}</div>` + labels.map((l, i) => `<div class="st-b"><span>${l}</span><i style="width:${(vals[i] / max * 100).toFixed(0)}%;background:${col}"></i><b>${vals[i]}</b></div>`).join('');
    return w;
  }
  function renderStats() {
    const r = LAB.race;
    if (!r) { body.textContent = '아직 기록이 없습니다.'; return; }
    const s = r.stats.summary(r);
    body.appendChild(section('이번 주행 (현재까지)'));
    const grid = document.createElement('div'); grid.className = 'st-grid';
    const items = [
      ['플레이 시간', s.playTimeSec + 's'], ['통과 결승선', s.finishesPassed], ['평균 속도', s.avgKmh + 'km/h'], ['최고 속도', s.maxKmh + 'km/h'],
      ['평균 순위', s.avgRank], ['순위 변화', s.rankChanges], ['추월 / 피추월', s.overtakes + ' / ' + s.overtaken], ['주변 경쟁자(30m)', s.avgNearbyRivals],
      ['접촉 (전체/나)', s.contacts.all + ' / ' + s.contacts.player], ['CRASH 승 / 패', s.crash.win + ' / ' + s.crash.lose], ['연속 피격', s.crash.chainHits], ['완전 파괴(전체)', s.crash.breaksAll],
      ['피격 후 손실', s.avgLossAfterCrashM + 'm'], ['피격 후 순위 하락', s.avgRankDropAfterCrash], ['선두-후미 거리', s.avgLeaderTailGapM + 'm'], ['PERFECT 성공률', s.perfectRate + '%'],
      ['AI PERFECT률', s.aiPerfectRate + '%'], ['수동 점프 (나/AI)', s.manualJumps + ' / ' + s.aiManualJumps], ['AI끼리 CRASH', s.crash.aiVsAi], ['탈락 원인', s.eliminatedBy || '-'],
    ];
    grid.innerHTML = items.map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('');
    body.appendChild(grid);
    body.appendChild(section('경쟁이 성립했나'));
    const g3 = document.createElement('div'); g3.className = 'st-grid'; const A = s.ai;
    g3.innerHTML = [
      ['독주 (1등 · 30m내 없음)', s.soloPct + '%'], ['주변에 아무도 없음', s.alonePct + '%'], ['가장 가까운 상대', s.nearestAvgM + 'm'], ['막판 150m 순위 변화', s.finishSwing.map(v => (v > 0 ? '+' : '') + v).join(' ') || '-'],
      ['피격 후 재경쟁', s.rejoinAfterCrash.back + ' / ' + s.rejoinAfterCrash.hits], ['AI 공격: 나 / AI', A.atPlayer + ' / ' + A.atAI], ['노린 CRASH 성공', A.hits], ['기억 행동 / 복수 성공', A.mem + ' / ' + A.revengeHits],
    ].map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('');
    body.appendChild(g3);
    const n3 = document.createElement('div'); n3.className = 'lp-note';
    n3.innerHTML = [
      `<b>맞수</b> ${s.rivals.map(r => `${r.name} 추월 ${r.passed}:${r.passedMe} 몸싸움 ${r.bumps} CRASH ${r.hit}:${r.hitMe}`).join(' · ') || '-'}`,
      `<b>행동 수준 LV1/2/3/4</b> 선택 ${A.selPct.join('/')}% · 실제 실행 ${A.execPct.join('/')}%`,
      `<b>코인</b> 보유 ${s.coin.held} · 누적 ${s.coin.got} · 약탈 ${s.coin.stole} · 잃음 ${s.coin.lost} · 라운드별 ${s.coin.byRound.join(' / ') || '-'} · AI 평균 보유 ${s.coin.aiHeldAvg}`,
      ...biomeLines(s).map(l => `<b>바이옴</b> ${l}`),
      ...itemReport(s).map(([k, v]) => `<b>${k}</b> ${v}`),
      `<b>역할별 행동</b> ${Object.entries(A.roles).map(([k, o]) => k + ' ' + Object.entries(o).map(([a, c]) => a + c).join(' ')).join(' | ') || '-'}`,
      `<b>JOKER 난입</b> ${A.joker}회 · <b>HIDDEN</b> ${A.hidden.map(h => `R${h.round} ${h.name} ${h.fromRank}위→${h.pos || '진행 중'}`).join(', ') || '추격 없음'}`,
      `<b>역할 이전</b> ${A.roleLog.map(l => `${l.t}s ${l.role} ${l.to ? '→' + l.to : '×' + l.from + '(' + l.reason + ')'}`).join(' · ') || '-'}`,
    ].join('<br>');
    body.appendChild(n3);
    body.appendChild(bars('접촉 순간 속도 차이 (km/h) — 전체', s.dvBucketsKmh, s.dvAll, '#7f9cff'));
    body.appendChild(bars('그 중 CRASH 발생', s.dvBucketsKmh, s.dvCrash, '#ff4f6a'));
    if (s.rounds.length) {
      body.appendChild(section('라운드별 결승 순위'));
      const d = document.createElement('div'); d.className = 'lp-note';
      d.innerHTML = s.rounds.map(x => `R${x.round}: <b>${x.pos}/${x.of}</b> ${x.qualified ? '✔' : x.exempt ? '(순위 밖)' : '✕'} @${x.timeSec}s`).join(' · ');
      body.appendChild(d);
    }
    const g = document.createElement('div'); g.className = 'lp-btns';
    g.appendChild(btn('결과 + 설정 JSON 복사', () => copyText(JSON.stringify(LAB.exportRecord(), null, 1), 'JSON 복사됨 — GPT/Claude에 붙여넣기'), 'primary'));
    g.appendChild(btn('텍스트 요약 복사', () => copyText(LAB.textSummary(LAB.exportRecord()), '요약 복사됨')));
    body.appendChild(g);
    const h = History.list();
    body.appendChild(section(`지난 기록 (${h.length}개, 이 기기)`));
    const hl = document.createElement('div'); hl.className = 'lp-note';
    hl.innerHTML = h.slice().reverse().map(x => `${x.at.slice(5, 16).replace('T', ' ')} · ${x.settings.preset}/${x.settings.crashMode}/${x.settings.ctlMode} · 결승선 ${x.summary.finishesPassed} · ${x.summary.eliminatedBy || '-'} · ${x.summary.avgKmh}km/h`).join('<br>') || '없음';
    body.appendChild(hl);
    const g2 = document.createElement('div'); g2.className = 'lp-btns';
    g2.appendChild(btn('전체 기록 JSON 복사', () => copyText(JSON.stringify(History.list(), null, 1), '전체 기록 복사됨')));
    g2.appendChild(btn('기록 지우기', () => { if (confirm('지난 기록을 지울까요?')) { History.clear(); render(); } }, 'dim'));
    body.appendChild(g2);
  }

  function copyText(text, msg) {
    const done = () => toast(msg || '복사됨');
    const fallback = () => {
      const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:0;top:0;opacity:0.01;width:10px;height:10px';
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
      let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      if (ok) done(); else { showText(text); }
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
  }
  // 복사가 막힌 환경: 직접 길게 눌러 복사할 수 있게 텍스트 창으로 보여준다
  function showText(text) {
    $('copyArea').value = text; $('copyBox').classList.remove('hidden');
    setTimeout(() => { $('copyArea').focus(); $('copyArea').select(); }, 50);
  }
  function restart(mode) { pendingRestart = false; refreshFoot(); close(false); LAB.restart(mode); }

  function open(cb) { onClose = cb; el.classList.remove('hidden'); render(); quick(); refreshFoot(); }
  function close(resume = true) { el.classList.add('hidden'); const f = onClose; onClose = null; if (resume && f) f(); }
  function isOpen() { return !el.classList.contains('hidden'); }

  $('lpClose').addEventListener('click', () => close(true));
  $('lpRestart').addEventListener('click', () => restart('auto'));
  $('lpSameSeed').addEventListener('click', () => restart('same'));
  $('lpNewSeed').addEventListener('click', () => restart('new'));
  $('qCtl').addEventListener('click', () => { LAB.nextCtl(); if (tab === 'CONTROL') render(); });
  $('qJump').addEventListener('click', () => { Config.set('manualJump', !CFG.manualJump); quick(); if (tab === 'CONTROL') render(); });
  $('qBody').addEventListener('click', () => { Config.set('body', !CFG.body); quick(); if (tab === 'BODY') render(); });
  $('qCrash').addEventListener('click', () => { tab = 'CRASH'; render(); });
  $('copyClose').addEventListener('click', () => $('copyBox').classList.add('hidden'));
  // 패널 안 입력은 게임으로 새지 않게
  el.addEventListener('pointerdown', e => e.stopPropagation());
  el.addEventListener('keydown', e => { if (e.key !== 'Escape') e.stopPropagation(); });

  return { open, close, isOpen, render, presetRow, toast, copyText, quick, setTab(t) { tab = t; } };
})();
LAB.Panel = Panel;
