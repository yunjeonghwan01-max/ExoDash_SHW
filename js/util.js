'use strict';
// =====================================================================
//  ZIVOs — 공용 상수 · 유틸 · 이벤트 버스
// =====================================================================
const LAB = window.LAB = window.LAB || {};
// 주소 끝에 ?lab 을 붙이면 실험 모드: 설정 패널 · 테스트 바 · 단축키가 나오고 랭킹은 꺼진다
LAB.DEV = new URLSearchParams(location.search).has('lab');
LAB.BUILD = document.currentScript && document.currentScript.dataset.build || 'dev';

// ---------- 물리 (전시판과 동일) ----------
const STEP = 10;          // 지형 점 간격(px)
const G = 2300;           // 중력
const R = 26;             // 구체 반지름
const DRAG = 0.00034;     // 공기저항 (속도^2)
const ROLL = 140;         // 손 뗐을 때 구름 마찰
const KMH = 0.12;         // px/s → km/h 표시 배율
const MAX_SPEED = 5600;
const PX_PER_M = 30;
const START_X = 200;
const JUMP_VY = 1750;     // 점프 패드
const MIN_AIR = 0.32;     // 이 이상 떠 있어야 착지 판정
const BIG_AIR = 0.9;      // 이 이상 떠 있던 점프에서 실패하면 감속 페널티
const F_NUM = "'Bungee','Black Han Sans','Arial Black',sans-serif";
const F_KR = "'Black Han Sans','Malgun Gothic',sans-serif";

// ---------- 저장 키 (예전 게임 mochiRush.* / ballRush.* · LAB exodashLab.* 과 분리) ----------
const LS_PREFIX = 'zivos.';
// 내 구체 색 (메인 화면에서 고른다). 저장값이 없거나 목록 밖이면 분홍
const PLAYER_HUES = [322, 0, 28, 52, 135, 175, 200, 262];
function playerHue() { try { const s = localStorage.getItem(LS_PREFIX + 'hue'); return s !== null && PLAYER_HUES.includes(+s) ? +s : 322; } catch (e) { return 322; } }

// ---------- utils ----------
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
function hash(i) {
  let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
// 시드 고정 난수 (같은 Seed = 같은 지형)
function mulberry32(seed) {
  let a = seed >>> 0;
  const f = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (a, b) => a + f() * (b - a);
  f.int = (a, b) => Math.floor(a + f() * (b - a + 1));
  f.pick = arr => arr[Math.floor(f() * arr.length)];
  f.gauss = () => { let u = 0, v = 0; while (u === 0) u = f(); v = f(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v); };
  return f;
}
// 연출용 (재현성이 필요 없는 곳)
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
function fmtComma(n) { return Math.floor(n).toLocaleString('en-US'); }
function ordinal(n) { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
function newSeed() { return (Math.random() * 1e6) | 0; }

// ---------- 이벤트 버스: 물리 → 연출·사운드·통계 ----------
// 물리 코드는 화면/소리를 모른다. 'land', 'crash', 'finish' 같은 사건만 알린다.
const Bus = (() => {
  const map = new Map();
  return {
    mute: false,                              // 코인 안내 구체가 달리는 동안 사건을 알리지 않는다
    on(ev, fn) { if (!map.has(ev)) map.set(ev, []); map.get(ev).push(fn); },
    // LAB 01은 인자를 4개까지만 넘겨 CRASH/몸싸움의 좌표가 사라졌다 (파편 안 보임 + 젤리 NaN) → 전부 전달
    emit(ev, ...a) { const l = !this.mute && map.get(ev); if (l) for (const fn of l) fn(...a); },
  };
})();
LAB.Bus = Bus;
