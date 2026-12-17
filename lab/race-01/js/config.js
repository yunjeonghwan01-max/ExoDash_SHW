'use strict';
// =====================================================================
//  LAB 설정 스키마
//  - 여기 한 곳만 고치면 설정 패널 · 저장 · 내보내기에 모두 반영된다.
//  - apply: 'live' = 즉시 적용 / 'next' = 다음 결승선(라운드)부터 / 'restart' = 재시작 필요
// =====================================================================
const CFG_SCHEMA = [
  // ---------------- RACE ----------------
  { tab: 'RACE', key: 'racers', type: 'range', min: 2, max: 16, step: 1, def: 8, apply: 'restart', label: '참가자 수', desc: '플레이어 포함 총 인원. 라운드마다 이 숫자까지 새 경쟁자가 보충된다.' },
  { tab: 'RACE', key: 'roundLen', type: 'range', min: 600, max: 5000, step: 50, def: 1900, unit: 'm', apply: 'next', label: '라운드 길이', desc: '결승선 사이 거리. 아직 만들어지지 않은 결승선부터 적용 (약 300m 앞까지는 이미 생성됨).' },
  { tab: 'RACE', key: 'surviveRank', type: 'range', min: 1, max: 15, step: 1, def: 4, apply: 'live', label: '생존 가능 순위', desc: '결승선을 이 순위 안에 통과하면 다음 라운드. 이 인원이 통과하는 순간 나머지는 탈락.' },
  { tab: 'RACE', key: 'rankElim', type: 'bool', def: true, apply: 'live', label: '순위 탈락 (플레이어)', desc: 'OFF: 플레이어는 결승선 순위로 탈락하지 않는다. AI 탈락·보충은 그대로.' },
  { tab: 'RACE', key: 'endless', type: 'bool', def: false, apply: 'live', label: '무한 생존 테스트', desc: '플레이어는 순위·CRASH 어떤 이유로도 탈락하지 않는다 (내구도 1에서 멈춤). 장시간 관찰용.' },
  { tab: 'RACE', key: 'aiSkill', type: 'range', min: 0, max: 1, step: 0.05, def: 0.55, apply: 'live', label: 'AI 주행 능력', desc: '착지 타이밍 정확도 · 반응 속도 · PERFECT 시도율. 개체마다 성향에 따라 ± 편차가 있다.' },
  { tab: 'RACE', key: 'aiMistake', type: 'range', min: 0, max: 3, step: 0.1, def: 1, unit: '×', apply: 'live', label: 'AI 실수 빈도', desc: '착지 실수 · 가속 놓침 확률 배수. 0 = 실수 없음.' },
  { tab: 'RACE', key: 'rubber', type: 'bool', def: true, apply: 'live', label: '경쟁 유지 보정', desc: '플레이어와 멀리 떨어진 AI만 가속력/공기저항을 조금 조정한다. 순간이동·강제 따라잡기 없음.' },
  { tab: 'RACE', key: 'rubberStr', type: 'range', min: 0, max: 1, step: 0.05, def: 0.5, apply: 'live', label: '보정 강도', desc: '1.0 = 최대 (뒤처진 AI 가속 +18%, 앞선 AI 가속 −12%). 플레이어 기준 ±20m 안에서는 작동하지 않는다.' },
  { tab: 'RACE', key: 'roles', type: 'bool', def: false, apply: 'live', label: '역할 AI (실험)', desc: 'RIVAL / JOKER / HIDDEN 역할 시스템 시험판. 기본 경쟁 검증을 위해 기본 OFF.' },

  // ---------------- CONTROL ----------------
  { tab: 'CONTROL', key: 'manualJump', type: 'bool', def: true, apply: 'live', label: '수동 점프', desc: 'W / ↑ / 점프 버튼으로 지상에서 점프. 단축키 J 로 플레이 중 바로 ON/OFF 비교. AI도 같은 규칙.' },
  { tab: 'CONTROL', key: 'aiJump', type: 'bool', def: true, apply: 'live', label: 'AI 수동 점프 사용', desc: 'AI가 회피 · 궤도 변경용으로 수동 점프를 쓴다 (수동 점프 ON일 때만).' },
  { tab: 'CONTROL', key: 'jumpPower', type: 'range', min: 400, max: 1800, step: 25, def: 950, unit: 'px/s', apply: 'live', label: '수동 점프 강도', desc: '점프 순간 지면 법선 방향 속도. 950 ≈ 평지 체공 0.7초 (구체 4개 높이).' },
  { tab: 'CONTROL', key: 'jumpCd', type: 'range', min: 0, max: 3, step: 0.05, def: 0.9, unit: 's', apply: 'live', label: '점프 쿨다운', desc: '점프 후 다시 점프할 수 있을 때까지 시간 (착지 후에도 남아 있으면 대기).' },
  { tab: 'CONTROL', key: 'jumpLandMul', type: 'range', min: 0, max: 1, step: 0.05, def: 0.4, unit: '×', apply: 'live', label: '수동 점프 착지 보상', desc: '수동 점프로 뜬 짧은 체공(0.9초 미만)의 PERFECT/GREAT 가속 배수. 1.0이면 점프 연타가 최적 전략이 되기 쉽다.' },
  { tab: 'CONTROL', key: 'thrust', type: 'range', min: 600, max: 2400, step: 50, def: 1300, unit: 'px/s²', apply: 'live', label: '기본 가속력', desc: '지상에서 누르고 있을 때 가속. 평지 최고속도 ≈ √(가속력 / 공기저항).' },
  { tab: 'CONTROL', key: 'perfectWin', type: 'range', min: 0.05, max: 0.45, step: 0.01, def: 0.2, unit: 's', apply: 'live', label: 'PERFECT 판정 시간', desc: '떼고 나서 이 시간 안에 착지하면 PERFECT. GREAT는 이 값의 2.1배.' },
  { tab: 'CONTROL', key: 'perfectMul', type: 'range', min: 0, max: 2.5, step: 0.05, def: 1, unit: '×', apply: 'live', label: 'PERFECT 가속 보상', desc: '기본 보상 = 380 + 차지×420 + 연속×45 (px/s). 이 배수를 곱한다.' },
  { tab: 'CONTROL', key: 'failPenalty', type: 'range', min: 0, max: 0.7, step: 0.05, def: 0.3, unit: '', apply: 'live', label: '착지 실패 감속', desc: '큰 점프에서 착지까지 누르고 있으면(LATE) 잃는 속도 비율. 즉사 없음. 너무 일찍 떼면 이 값의 60%.' },

  // ---------------- CRASH ----------------
  { tab: 'CRASH', key: 'crashMode', type: 'select', options: ['ABSOLUTE', 'RELATIVE', 'BOOST', 'HYBRID', 'OFF'], def: 'HYBRID', apply: 'live', label: 'CRASH 판정 모드', desc: 'A 절대 속도차 / B 속도차+비율 / C 강화 상태만 / D 평소 큰 차이·강화 시 완화 / OFF 충돌 없음.' },
  { tab: 'CRASH', key: 'absKmh', type: 'range', min: 10, max: 250, step: 5, def: 75, unit: 'km/h', apply: 'live', label: 'A · 절대 속도차', desc: 'ABSOLUTE: 진행 방향 속도 차이가 이 값 이상이면 빠른 쪽이 CRASH 승리.' },
  { tab: 'CRASH', key: 'relMinKmh', type: 'range', min: 0, max: 200, step: 5, def: 45, unit: 'km/h', apply: 'live', label: 'B · 최소 속도차', desc: 'RELATIVE: 최소 이만큼 빠르고 …' },
  { tab: 'CRASH', key: 'relRatio', type: 'range', min: 0, max: 1, step: 0.01, def: 0.22, unit: '', apply: 'live', label: 'B · 상대 비율', desc: '… 상대보다 이 비율 이상 빨라야 CRASH (0.22 = 22% 빠름).' },
  { tab: 'CRASH', key: 'boostMinKmh', type: 'range', min: 0, max: 150, step: 5, def: 20, unit: 'km/h', apply: 'live', label: 'C · 강화 시 최소차', desc: 'BOOST ONLY: PERFECT·부스터 직후 강화 상태에서, 이 이상 빠르면 CRASH.' },
  { tab: 'CRASH', key: 'hybNormalKmh', type: 'range', min: 10, max: 300, step: 5, def: 110, unit: 'km/h', apply: 'live', label: 'D · 일반 상태 기준', desc: 'HYBRID: 평소에는 이만큼 큰 속도 차이가 필요.' },
  { tab: 'CRASH', key: 'hybBoostKmh', type: 'range', min: 0, max: 200, step: 5, def: 45, unit: 'km/h', apply: 'live', label: 'D · 강화 상태 기준', desc: 'HYBRID: 강화 상태(⚡)면 이 정도 차이로도 CRASH.' },
  { tab: 'CRASH', key: 'boostT', type: 'range', min: 0.2, max: 4, step: 0.1, def: 1.6, unit: 's', apply: 'live', label: '강화 상태 지속', desc: 'PERFECT 착지 · BOOST 패드 이후 ⚡ 강화 상태가 유지되는 시간.' },
  { tab: 'CRASH', key: 'maxDur', type: 'range', min: 1, max: 6, step: 1, def: 3, apply: 'restart', label: '최대 내구도', desc: '모든 레이서 공통. CRASH 패배마다 1 감소, 0이면 BREAK (탈락).' },
  { tab: 'CRASH', key: 'crashDecel', type: 'range', min: 0, max: 0.9, step: 0.05, def: 0.5, unit: '', apply: 'live', label: '감속 강도', desc: '패배 순간 잃는 진행 속도 비율.' },
  { tab: 'CRASH', key: 'derailT', type: 'range', min: 0.2, max: 3, step: 0.05, def: 0.8, unit: 's', apply: 'live', label: '탈선 시간', desc: '궤도 밖으로 튕겨 나가 조작 불가 · 충돌 없음 상태로 있는 시간.' },
  { tab: 'CRASH', key: 'invulnT', type: 'range', min: 0.5, max: 5, step: 0.1, def: 2.2, unit: 's', apply: 'live', label: '무적 시간', desc: '피격 순간부터. 무적 중에는 맞지도, 때리지도 못한다 (탈선 포함).' },
  { tab: 'CRASH', key: 'recoverFrac', type: 'range', min: 0.2, max: 1.2, step: 0.05, def: 0.8, unit: '×', apply: 'live', label: '복귀 속도', desc: '궤도 복귀 때 피격 직전 속도의 이 비율까지 빠르게 회복.' },
  { tab: 'CRASH', key: 'finishHeal', type: 'range', min: 0, max: 3, step: 1, def: 1, apply: 'live', label: '결승선 내구도 회복', desc: '결승선을 생존 순위로 통과하면 회복하는 내구도.' },
  { tab: 'CRASH', key: 'aiVsAi', type: 'bool', def: true, apply: 'live', label: 'AI끼리 충돌', desc: 'OFF: AI와 AI 사이에는 CRASH·접촉이 없다 (플레이어와만).' },
  { tab: 'CRASH', key: 'crashFx', type: 'bool', def: true, apply: 'live', label: 'CRASH 연출', desc: '히트스톱 · 화면 흔들림 · 파편 · 충격파. OFF면 최소 표시만.' },

  // ---------------- BODY (몸싸움 · 접촉 현장감) ----------------
  { tab: 'BODY', key: 'body', type: 'bool', def: true, apply: 'live', label: '몸싸움 충돌', desc: 'ON: CRASH 기준 미만의 접촉도 서로 밀치고 튕긴다 (통과하지 않음). 뒤에서 들이받으면 위로 타고 넘어가며 속도는 대부분 유지. OFF: 기존처럼 그냥 겹쳐 지나감.' },
  { tab: 'BODY', key: 'bodyPush', type: 'range', min: 0, max: 1, step: 0.05, def: 0.5, unit: '', apply: 'live', label: '밀어내기 세기', desc: '접촉 순간 속도 차이를 얼마나 주고받는지. 높을수록 뒤차는 덜 빠르고 앞차는 밀려서 빨라진다.' },
  { tab: 'BODY', key: 'bodyLift', type: 'range', min: 0, max: 1.5, step: 0.05, def: 1, unit: '', apply: 'live', label: '타고 넘기', desc: '뒤에서 들이받은 쪽이 위로 튀어 오르는 정도. 속도 차이가 클수록 높이 떠서 상대를 넘어간다.' },
  { tab: 'BODY', key: 'bodyKeep', type: 'range', min: 0.6, max: 1, step: 0.01, def: 0.95, unit: '×', apply: 'live', label: '속도 유지율', desc: '한 번의 몸싸움으로 잃을 수 있는 진행 속도의 하한. 0.95 = 최대 5%만 감속 (속도감 보존).' },
  { tab: 'BODY', key: 'bodyFx', type: 'bool', def: true, apply: 'live', label: '접촉 연출', desc: '젤리 눌림 · 불꽃 · 둔탁한 소리 · 약한 흔들림(히트스톱 없음). 화면 밖 접촉은 무시.' },
  { tab: 'BODY', key: 'slip', type: 'bool', def: true, apply: 'live', label: '슬립스트림', desc: '바로 앞 경쟁자 뒤에 붙으면 공기저항이 줄어 따라붙기 쉬워진다 (모든 레이서 동일).' },
  { tab: 'BODY', key: 'slipStr', type: 'range', min: 0, max: 0.6, step: 0.05, def: 0.25, unit: '', apply: 'live', label: '슬립스트림 세기', desc: '가장 가까이 붙었을 때 줄어드는 공기저항 비율.' },
  { tab: 'BODY', key: 'slipDist', type: 'range', min: 4, max: 30, step: 1, def: 12, unit: 'm', apply: 'live', label: '슬립스트림 거리', desc: '이 거리 안에서 앞 경쟁자 뒤에 있으면 효과 (가까울수록 강함).' },
  { tab: 'BODY', key: 'nearMiss', type: 'bool', def: true, apply: 'live', label: '근접 통과 연출', desc: '플레이어가 아슬아슬하게 추월하거나 추월당할 때 바람 소리 · CLOSE! 표시.' },
  { tab: 'BODY', key: 'vibrate', type: 'bool', def: true, apply: 'live', label: '진동 (모바일)', desc: '플레이어가 부딪히거나 CRASH 할 때 짧게 진동. 지원하는 기기에서만 (iPhone 사파리는 미지원).' },

  // ---------------- TRACK ----------------
  { tab: 'TRACK', key: 'preset', type: 'select', options: ['MIXED', 'FLAT', 'HILLS', 'JUMP', 'CLASSIC'], def: 'MIXED', apply: 'restart', label: '지형 프리셋', desc: 'MIXED 전부 섞음 / FLAT 긴 평지·직선 / HILLS 언덕·경사 / JUMP 점프대·낙하 / CLASSIC 전시판 지형.' },
  { tab: 'TRACK', key: 'seedLock', type: 'bool', def: true, apply: 'restart', label: 'Seed 고정', desc: 'ON: 재시작해도 같은 지형 · 같은 AI 구성. OFF: 재시작마다 새 Seed.' },
  { tab: 'TRACK', key: 'seed', type: 'number', min: 0, max: 999999, def: 1201, apply: 'restart', label: '지형 Seed', desc: '같은 Seed + 같은 프리셋 = 같은 지형.' },

  // ---------------- SYSTEM ----------------
  { tab: 'SYSTEM', key: 'hudDetail', type: 'bool', def: true, apply: 'live', label: 'HUD 상세 정보', desc: '앞뒤 경쟁자와의 속도차 · 점프 쿨다운 · 강화 상태 표시.' },
  { tab: 'SYSTEM', key: 'debug', type: 'bool', def: false, apply: 'live', label: '디버그 정보', desc: 'FPS · 충돌 판정 원 · AI 상태 · 내부 수치를 화면에 표시.' },
  { tab: 'SYSTEM', key: 'sound', type: 'bool', def: true, apply: 'live', label: '사운드', desc: '효과음과 배경음.' },
];

const CFG_KEY = LS_PREFIX + 'cfg.v1';
const CFG_SLOTS_KEY = LS_PREFIX + 'slots.v1';
const CFG = {};
const Config = {
  defaults() { const o = {}; for (const s of CFG_SCHEMA) o[s.key] = s.def; return o; },
  schema(key) { return CFG_SCHEMA.find(s => s.key === key); },
  sanitize(src) {
    const out = this.defaults();
    if (!src || typeof src !== 'object') return out;
    for (const s of CFG_SCHEMA) {
      if (!(s.key in src)) continue;
      const v = src[s.key];
      if (s.type === 'bool') out[s.key] = !!v;
      else if (s.type === 'select') { if (s.options.includes(v)) out[s.key] = v; }
      else { const n = Number(v); if (Number.isFinite(n)) out[s.key] = clamp(n, s.min, s.max); }
    }
    return out;
  },
  load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(CFG_KEY) || 'null'); } catch (e) { d = null; }
    Object.assign(CFG, this.sanitize(d));
  },
  save() { try { localStorage.setItem(CFG_KEY, JSON.stringify(CFG)); } catch (e) { /* storage blocked */ } },
  reset() { Object.assign(CFG, this.defaults()); this.save(); },
  set(key, v) { const o = Object.assign({}, CFG, { [key]: v }); Object.assign(CFG, this.sanitize(o)); this.save(); },
  slots() { try { return JSON.parse(localStorage.getItem(CFG_SLOTS_KEY) || '{}') || {}; } catch (e) { return {}; } },
  saveSlot(i) { const s = this.slots(); s[i] = { at: new Date().toISOString(), cfg: Object.assign({}, CFG) }; try { localStorage.setItem(CFG_SLOTS_KEY, JSON.stringify(s)); } catch (e) { /* */ } },
  loadSlot(i) { const s = this.slots()[i]; if (!s) return false; Object.assign(CFG, this.sanitize(s.cfg)); this.save(); return true; },
};
Config.load();
LAB.CFG = CFG; LAB.Config = Config; LAB.CFG_SCHEMA = CFG_SCHEMA;
