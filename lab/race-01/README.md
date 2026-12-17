# ExoDASH — RACE LAB 01

전시용 ExoDASH(루트)와 완전히 분리된 **무한 경쟁 레이싱 실험 환경**입니다.

- 주소: `https://yunjeonghwan01-max.github.io/ExoDash_SHW/lab/race-01/`
- 저장 키: `exodashLab.race01.*` (전시판 `mochiRush.*` / `ballRush.*` 키와 Firebase 랭킹은 사용하지 않음)
- 전시판 파일은 BGM(`../../assets/audio/bgm.mp3`)만 읽기 전용으로 참조

## 구조 (js/)
`util` 상수·RNG·Bus → `config` 설정 스키마 → `track` 지형/결승선 생성 → `racer` 공 물리 → `ai` AI·역할 → `stats` 데이터 수집 → `race` 레이스 규칙(결승선·탈락·보충·CRASH) → `audio` / `render` / `fx` / `hud` / `panel` / `main`

물리(`race`까지)는 DOM 없이 동작하므로 Node에서 그대로 시뮬레이션할 수 있습니다.

## 테스트
```bash
node lab/race-01/tests/unit.test.js            # 헤드리스 규칙/물리 테스트
python3 -m http.server 8765 &                   # 저장소 루트에서
node lab/race-01/tests/browser.test.js         # Playwright 브라우저 테스트
```

## 배포 시 캐시
`index.html`의 `?v=`, `js/util.js`의 `data-build`, `version.json`의 `build`를 같은 값으로 올리면
열려 있던 모바일 페이지도 새 빌드로 다시 불러옵니다.
