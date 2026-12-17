# ExoDASH — RACE LAB 03

전시용 ExoDASH(루트)와 완전히 분리된 **무한 경쟁 레이싱 실험 환경**입니다.

- 주소: `https://yunjeonghwan01-max.github.io/ExoDash_SHW/lab/race-03/`
- 저장 키: `exodashLab.race03.*` (전시판 `mochiRush.*` / `ballRush.*` 키와 Firebase 랭킹은 사용하지 않음)
- 전시판 파일은 BGM(`../../assets/audio/bgm.mp3`)만 읽기 전용으로 참조

LAB 01 · LAB 02는 비교용으로 그대로 남아 있고, 저장 데이터도 서로 다릅니다.
AI · 물리 · 레이스는 LAB 02와 같습니다 (아이템을 안 쓰면 같은 Seed에서 결과가 똑같은 것을 테스트로 확인).

## 아이템 (LAB 03)
큐브는 8초에 처음, 그 뒤 40초마다 플레이어 앞에 나옵니다(플레이어만 획득). 두 칸까지 보관하고 **E**(큰 칸)로 앞칸을 쓰고 **Q**(작은 칸)로 순서를 바꿉니다.

| 아이템 | 예고 | 효과 | 알아보는 모양 |
|---|---|---|---|
| 니트로 | 없음 | 1.5초 강한 가속 + ⚡ 공격 강화 | 뒤로 뿜는 불기둥 |
| 버블 | 없음 | 5초 안에 CRASH · 미사일 · 소리폭탄 중 1회 방어 (약한 몸싸움은 소모 안 함) | 출렁이는 무지갯빛 막 |
| 미사일 | 0.7초 | 바닥을 따라 앞으로 질주. 맞으면 속도 −60% + 1.2초 가속 약화, **무적 없음** → 들이받을 기회. 점프로 회피 | 등에서 솟는 로켓 + 바닥 화살표 |
| 소리폭탄 | 1초(네 박자) | 반경 16m 전원을 밀어냄 + 속도 −15%. 앞 상대는 앞으로 빨라지지 않음 | 스피커 + 조여 오는 원 + 음표 |
| 은신 | 없음 | 4초간 서로 통과 + 가속 25%↑. 내가 **앞 상대를 CRASH하는 것만** 성립. 미사일 · 소리폭탄은 맞음 | 유령 눈 · 꼬리 + 점선 윤곽 |

- 아이템은 내구도를 절대 깎지 않습니다. CRASH를 당하면 예고 중이던 아이템은 취소되고 보관함에 남습니다.
- 규칙은 `js/items.js` 하나에 있습니다. 누가 쓰든 `race.items.use(레이서)`를 부르면 되고, 새 아이템은 `ITEMS` 표에 추가합니다. AI에게 열어 줄 때는 `canCollect`를 바꾸고 AI가 `use`를 부르게 하면 됩니다. 그림과 소리는 `js/itemfx.js`, `js/audio.js`.
- 실험: 화면 아래 **테스트 바**(또는 숫자 1~5)로 바로 받기 · ∞ 무제한. `LAB › ITEM` 탭에서 앞칸/뒷칸 지정, 큐브 시각 · 주기 · 고정, 아이템별 예고 · 지속 · 강도, 초기화.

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
`util` 상수·RNG·Bus → `config` 설정 스키마 → `track` 지형/결승선 생성 → `racer` 공 물리 → `ai` LAB 01 AI(BASELINE용)·성향표 → `brain` LAB 02 AI·역할·기억 → `items` 아이템 규칙 → `stats` 데이터 수집 → `race` 레이스 규칙(결승선·탈락·보충·CRASH) → `audio` / `render` / `fx` / `hud` / `final` 결승선 연출 / `panel` / `main`

물리(`race`까지)는 DOM 없이 동작하므로 Node에서 그대로 시뮬레이션할 수 있습니다.

## 테스트
```bash
node lab/race-03/tests/unit.test.js            # 헤드리스 규칙/물리 테스트
python3 -m http.server 8765 &                   # 저장소 루트에서
node lab/race-03/tests/browser.test.js         # Playwright 브라우저 테스트 (Edge: CHANNEL=msedge)
node lab/race-03/tests/bench.js BASELINE,FULL 24 # 봇 4종 × Seed 24개로 AI 비교
```

## 배포 시 캐시
`index.html`의 `?v=`, `js/util.js`의 `data-build`, `version.json`의 `build`를 같은 값으로 올리면
열려 있던 모바일 페이지도 새 빌드로 다시 불러옵니다.
