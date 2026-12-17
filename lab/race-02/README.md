# ExoDASH — RACE LAB 02

전시용 ExoDASH(루트)와 완전히 분리된 **무한 경쟁 레이싱 실험 환경**입니다.

- 주소: `https://yunjeonghwan01-max.github.io/ExoDash_SHW/lab/race-02/`
- 저장 키: `exodashLab.race02.*` (전시판 `mochiRush.*` / `ballRush.*` 키와 Firebase 랭킹은 사용하지 않음)
- 전시판 파일은 BGM(`../../assets/audio/bgm.mp3`)만 읽기 전용으로 참조

LAB 01(`lab/race-01`)은 비교용으로 그대로 남아 있고, 저장 데이터도 서로 다릅니다.

## 프리셋 (타이틀 · RACE 탭 · AI 탭)
| 이름 | 내용 |
|---|---|
| BASELINE | LAB 01의 AI와 경쟁 환경 (역할·기억·난이도 변화·결승 연출 OFF) |
| RACE | 새 주행 AI만. 역할·기억·난이도 변화 OFF |
| PERSONALITY | 새 AI + 역할. 기억·난이도 변화 OFF |
| FULL | 기본값. 전부 ON |
| BEGINNER | 초보자 배려 |
| CHAOS | 공격성·CRASH 강조 |

## 구조 (js/)
`util` 상수·RNG·Bus → `config` 설정 스키마 → `track` 지형/결승선 생성 → `racer` 공 물리 → `ai` LAB 01 AI(BASELINE용)·성향표 → `brain` LAB 02 AI·역할·기억 → `stats` 데이터 수집 → `race` 레이스 규칙(결승선·탈락·보충·CRASH) → `audio` / `render` / `fx` / `hud` / `final` 결승선 연출 / `panel` / `main`

물리(`race`까지)는 DOM 없이 동작하므로 Node에서 그대로 시뮬레이션할 수 있습니다.

## 테스트
```bash
node lab/race-02/tests/unit.test.js            # 헤드리스 규칙/물리 테스트
python3 -m http.server 8765 &                   # 저장소 루트에서
node lab/race-02/tests/browser.test.js         # Playwright 브라우저 테스트 (Edge: CHANNEL=msedge)
node lab/race-02/tests/bench.js BASELINE,FULL 24 # 봇 4종 × Seed 24개로 AI 비교
```

## 배포 시 캐시
`index.html`의 `?v=`, `js/util.js`의 `data-build`, `version.json`의 `build`를 같은 값으로 올리면
열려 있던 모바일 페이지도 새 빌드로 다시 불러옵니다.
