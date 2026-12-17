# ExoDASH · LAB 05 월드 아트 V1

## 배포와 로딩

게임에 필요한 파일은 **art/renderer.js 한 개**다. 외부 리소스, 프레임워크, 번들러가 필요 없다. 일반 브라우저의 Canvas 2D 및 Path2D를 사용한다. 게임 진입점보다 먼저 일반 스크립트로 불러온다.

```html
<script src="./art/renderer.js"></script>
```

preview/index.html은 별도 검토용이다. 이 페이지에서만 renderer.js, track.js, studio.js 순서로 읽는다. 실제 게임에는 미리보기 파일을 포함하지 않는다.

## 프레임 연결 예시

```js
const art = window.ExoWorldArt;
art.init();

const state = {
  biome: 'ORIGINAL', nextBiome: null, transition: 0,
  width: 1920, height: 1080, dpr: 1,
  time: 0, dt: 0.016, paused: false,
  cameraX: 0, cameraY: 0, zoom: 1, speedKmh: 300,
  round: 1, progress: 0, altitude: 0,
  gravityMode: 'NORMAL', gravityScale: 1, seed: 12345, quality: 'HIGH'
};

// 게임 측에서 캔버스 크기를 바꿀 때 호출
function screenChanged(w, h, dpr) {
  Object.assign(state, {width:w, height:h, dpr});
  art.resize(w,h,dpr);
}

// 게임이 매 프레임 최신 state를 전달한다.
function drawFrame(ctx, state, drawWorld, drawHUD) {
  // 진입 시 DPR만 반영된 CSS 화면 좌표
  art.drawBackground(ctx, state);
  ctx.save();
  // drawWorld 안에서 게임 카메라를 적용하고 트랙, 기믹, 구체, VFX를 그린다.
  drawWorld(ctx, state);
  ctx.restore();
  art.drawForeground(ctx, state);
  drawHUD(ctx, state);
}

// 게임 화면 종료 시 art.dispose() 호출
```

기존 하늘과 산맥 호출은 이 배경으로 교체한다. 전경은 눈발, 불티, 소량의 속도선만 그린다. 게임 속도선이 많다면 전경 호출을 생략해도 된다. 두 함수 모두 호스트의 현재 경로와 그리기 상태를 보존한다. 전역 클립이 있다면 미리 해제한다. 한 게임 화면에 한 인스턴스를 쓰는 구조다.

## 상태 매핑

- width, height는 CSS 픽셀이다. dpr은 실제 적용한 비율이다. 렌더러가 화면에 DPR을 다시 곱하지 않는다. state가 resize의 기본값보다 우선한다.
- time은 초 단위 게임 시간이다. 일시정지 시 time, cameraX, cameraY와 진행 상태를 함께 고정한다. 렌더러에는 자체 루프나 입력 처리가 없다.
- cameraX는 원본 게임의 누적 월드 픽셀이다. 라운드 도중 갑자기 원점으로 되돌리면 패럴랙스가 뛴다. cameraY에 따른 원경 상하 이동은 제한한다. 각 장면은 높이 840 단위에서 비율을 유지하고 가로로 확장한다. 화면을 확대할 때도 랜드마크는 고정된 크기를 유지한다.
- biome과 nextBiome은 아래 표의 대문자 키다. 예를 들어 CITY에서 SPACE로 갈 때 nextBiome을 SPACE로 두고 transition을 0에서 1까지 올린다. 완료 후 biome을 SPACE로 바꾸고 nextBiome을 null, transition을 0으로 되돌린다. 다음 장면도 같은 state를 쓰므로 전환 전에 목적지의 altitude, gravityMode를 준비한다.
- SKY는 altitude만으로 고도를 결정한다. 0에서 지상, 0.2~0.7 부근에서 구름층, 1에서 최고점이다. 상승과 하강 모두 같은 기준이며 progress를 별도 고도로 변환하지 않는다. 프리뷰는 1배속 22초 중 처음 26%에 상승하고 35%까지 최고점을 유지한 뒤 하강한다.
- SPACE는 gravityMode에 NORMAL, LOW, HIGH를 받는다. NORMAL은 오디션 구도다. LOW는 푸른빛과 넓은 부유 폭, HIGH는 커지는 블랙홀과 수축하는 광륜을 쓴다. 재생 중 전환은 게임 시간으로 완화한다. 물리 배수와 그래픽 강도는 분리되어 있다.
- speedKmh는 전경 속도선 길이에 쓰인다. seed는 보조 입자 배치에 쓰이므로 같은 라운드 안에서는 유지한다. dt, zoom, round, progress, gravityScale은 호환용으로 받고 별도의 물리 계산에는 쓰지 않는다.

## 트랙 제안

| 키 | 표면 → 바닥 | 가장자리 | 스타일 |
|---|---|---|---|
| ORIGINAL | #93F4BB → #4AB7C3 | #47CB99 | 기존 민트 사선과 흰 실선 |
| CITY | #8392B6 → #334772 | #F24A51 | 회청색 노면, 짧은 적백 연석 |
| SPACE | #93F4BB → #4AB7C3 | #47CB99 | 밝은 민트 레일, 중력 표식은 주행면 안쪽 |
| VOLCANO | #8374BA → #403876 | #FFB647 | 현무암 바탕과 가는 호박색 선, 강한 발광은 실제 분화구에 한정 |
| SKY | #FFB466 → #EF6680 | #FF7946 | 구름과 분리되는 코랄 레일, 상승·하강 경사 강조 |
| ICE | #B7FFFA → #4AA8ED | #57DCFC | 빙판 내부의 긴 반사선과 짙은 청색 하단 |

## 성능과 한계

- HIGH, MEDIUM, LOW의 내부 배경 버퍼 상한은 각각 약 207만, 105만, 54만 픽셀이다. 원본 화면과 DPR이 작으면 더 낮다. 트랙, HUD, 호스트 캔버스 해상도는 건드리지 않는다. 모바일은 MEDIUM에서 시작하고 기기별로 조절한다.
- 정적 구조물, 별밭, 구름, 오로라 등은 필요할 때 캔버스로 생성한다. 전환 중 두 장면을 각각 그리므로 평상시보다 부하가 크다. 완료 시 이전 장면의 캐시를 정리한다. 품질 변경과 첫 진입 시 생성 비용이 있으므로 프레임마다 품질을 바꾸지 않는다.
- 모듈은 배경 미술만 담당한다. 물리·충돌·AI·트랙 분화구·코인·중력 경고는 게임이 담당한다. 미리보기의 구체와 트랙은 시인성 검토용이다.
- 검증은 PC Chrome 및 모바일 가로 크기 에뮬레이션에서 했다. 실제 스마트폰의 장시간 발열, 게임 전체와 합친 프레임 예산, LAB 05 실물 지형의 최종 가림 관계는 별도 통합 검증 대상이다.

