# ExoDASH Racer Art V2 · Elastic Locomotion

## LAB 06 통합

V1이 설치된 lab/race-06의 구조를 읽고 작성했다. V2 작업은 별도 폴더에만 있다.

1. racer.js와 lab-bridge.js를 LAB 06의 art/에 복사해 V1 두 파일을 교체한다. 기존 스크립트 순서와 RA, RAon, RA.begin(race.time, Art.state.quality), RA.reset() 호출을 유지한다. 설치는 한 번만 한다. 캐시를 쓰면 두 스크립트 URL의 버전을 함께 올린다.
2. js/render.js의 drawRacer에서 RA.body에 마지막 인자를 추가한다. T는 이 함수의 race.world.terrain이다. 바이옴은 카메라 중심이 아닌 각 레이서의 x에서 구한다.

```js
const envArt = {
  biome: race.world.env?.zoneAt(r.x)?.biome ?? 'ORIGINAL',
  terrain: T
};
if (!RAon() || !RA.body(ctx, r, rr, path, vis.lift, visible, envArt)) {
  // 현재 LAB 06 폴백 블록 그대로
}
```

3. 나머지 렌더링 순서는 유지한다. 트랙 → 코인 → 궤적 및 하단 아이템 → 구체 → 실드 및 상단 아이템 → HUD. 기존 vis.alpha와 월드 카메라 상태에서 호출한다. 회전값을 몸과 얼굴에 적용하지 않는다. 접지 효과는 몸체 직전에 그리므로 추가 호출이 없다. RAon()일 때 updateHats, drawCatBack, drawHat을 건너뛰고 hatH는 0을 유지한다.
4. 기존 호출에 마지막 인자를 생략해도 일반 지면 추진이 동작한다. ICE 구분은 envArt.biome 또는 r.biome이 필요하다. terrain을 생략하면 접선으로만 접지를 계산한다. world.js, studio.js, index.html과 shots는 미리보기 전용이다.

## 독립 호출

```js
const A = window.ExoRacerArt;
A.configure({enabled:true, strength:1, rhythm:1});
A.frame(race.time, 'HIGH');
A.watch(r, visible);
A.drawRacer(ctx, r, 26, null, 0, {biome:'ICE'});
// 경기 교체 시 A.reset()
```

- frame은 초 단위 누적 게임 시간을 받는다. 정지 중 같은 값을 전달한다. 독립 RAF가 없다. reset은 시간과 레이서 기록 및 코인 풀을 초기화하고 설정은 유지한다.
- configure는 부분 업데이트를 받는다. strength는 0~1.5, rhythm은 0.4~1.6, 기본값은 각 1이다. enabled:false 또는 strength:0이면 V1 몸체와 표정으로 돌아간다. 기본 V2가 켜져 있다.
- drawRacer(ctx,r,radius=26,shape=null,lift=0,env=null). id는 레이서별 고유값, x/y는 월드 중심, hue는 색상 각도다. isPlayer, boostT, state, fx.stun, grounded, vx/vy, tx/ty, kmh, jelly.r은 LAB 레이서에서 읽는다. grounded가 없으면 접지로 간주한다. 속도가 없으면 정지한다. 운동 정보가 전혀 없는 정적 호출은 V1을 유지한다.
- env.speedKmh → r.kmh → hypot(vx,vy) × 0.12 순으로 속도를 선택한다. env.slope는 dy/dx이며 생략하면 ty/tx 또는 수평이다. env.terrain.heightAt(x)는 월드 y를 반환해야 한다. 얼음 전환은 약 0.3초 동안 완화된다.
- V2는 기존 path 대신 jelly.r 변위를 감쇠 적용한 36점 경로를 사용한다. 접지 부근은 별도로 제약하며 눈은 지형 기울기의 일부만 따른다. 기존 path는 V1 복귀와 원본 폴백용으로 유지한다. 물리 위치, 접지 플래그, 속도, 충돌 반경은 쓰지 않는다.

## 이벤트와 복구

lab-bridge.js가 기존 Bus에 연결된다. 별도 호출을 중복하지 않는다.

| 이벤트 | 반응 |
|---|---|
| jump, crater | 도약. airborne 전환으로도 감지 |
| land(r,q) | 충격 흡수, q가 perfect이면 이은 추진 |
| bump(a,b,kmh) | 두 몸체에 약한 충격 |
| crash(w,l) | 승자의 추진과 패자의 눌림 |
| pass, pad, spawn, finish | V1 표정 유지 |
| coin, steal | V1 획득과 약탈. 실제 판정과 수량은 CoinSystem 담당 |

독립 호출 시 A.impulse(id,kind,power=1)의 kind는 jump, land, perfect, bump, win, lose다. 표정은 A.react(id,key)로 별도 지정한다. 물리 이벤트가 빠져도 일반적인 이륙과 착지는 grounded 변화로 감지한다. PERFECT 여부는 이벤트가 필요하다.

성능은 화면 내 레이서만 갱신하는 기존 vis 필터를 따른다. 최대 64개의 얼굴 기록에 윤곽 좌표 배열을 재사용한다. 추진 주기는 최대 3.65Hz로 제한하고 극고속에서는 진폭을 줄인다. LOW에서는 접지 입자와 몸체 그라데이션을 생략한다. 기존 트레일과 겹치면 추가 파티클을 켜지 않는 편이 좋다. 어댑터 오류 시 enabled=false와 false 반환으로 LAB 06의 기존 그래픽 분기를 사용한다. CFG.racerArt를 끄면 LAB 기본 그래픽으로 복귀한다. V1 표정과 코인을 유지하며 이동만 끄려면 ExoRacerArt.configure({enabled:false})를 쓴다.

## Studio

index.html을 직접 실행한다. MOTION에서 V2 버튼으로 V1과 전환한다. 상단 슬라이더는 속도 0~720km/h, 탄성, 리듬이고 하단은 시간 배속이다. 평지, 가감속, 경사, 점프 및 PERFECT, 충돌을 선택할 수 있다. 가감속 모드에서 속도를 직접 바꾸면 평지로 전환한다. 일반 · ICE는 같은 속도로 동시에 비교하며 ICE 버튼은 단일 장면에서 쓴다. 실제 크기는 높이 840 기준 반경 26의 예시이며 실제 게임 줌에 따라 달라진다. 1~4는 탭 선택, H 또는 빈 배경은 UI 토글, Space는 일시정지다.

RACE는 여덟 구체와 여섯 배경을 확인하는 연출용 장면이다. MOTION의 속도와 경사도 시각적 검토용이며 LAB 06 물리 시뮬레이션을 실행하지 않는다. PC Chrome에서 렌더링과 가로 화면 에뮬레이션을 검증했다. 실기기 성능과 실제 코스의 급격한 지형 변화는 통합 후 확인한다.
