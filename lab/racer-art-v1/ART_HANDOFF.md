# ExoDASH • Racer Art V1 → LAB 06

## 실행

index.html을 브라우저에서 직접 연다. CHARACTER에서 하단 색상 원 또는 구체를 누르고 표정과 비교 방식을 고른다. COIN에서는 구형과 신형, 연속 획득, 약탈을 전환한다. RACE는 여덟 명을 움직이는 연출용 시뮬레이션이다. 1·2·3은 탭 선택, Space는 정지, H 또는 빈 배경 터치는 패널 토글이다. 0.1~2배속을 지원한다. 실제 크기는 LAB 05 월드 반경 26을 화면 높이 840 기준으로 표시하며 실제 게임 줌에 따라 보이는 크기는 달라진다. LAB 05 비교 이미지는 기존 몸체와 코인 함수를 바탕으로 재구성한 것이다.

## 파일

게임에는 racer.js와 lab-bridge.js를 순서대로 복사한다. 전자는 독립형 Canvas 2D 모듈, 후자는 LAB 05 Bus 호환 어댑터다. studio.js, index.html, world.js(WORLD ART V1의 독립 미리보기용 사본), shots/는 게임에서 로드하지 않는다. 아래 이름은 lab/race-05/js 기준이다.

```html
<script src="js/util.js"></script>
<script src="art/racer.js"></script>
<script src="art/lab-bridge.js"></script>
<script>const RA = window.installRacerArt?.(LAB.Bus) ?? null;</script>
```

util.js의 Bus 초기화 뒤, biomefx.js와 render.js보다 앞에서 한 번만 설치한다. Bus.on은 누적 등록되므로 라운드마다 다시 설치하지 않는다. 새 경기 시작 시 RA?.reset()을 호출한다. 경기 시계가 되감겨도 내부 캐시를 초기화한다.

## 시계와 렌더링 순서

게임 업데이트 직전, 매 프레임 한 번 RA?.begin(race.time, 'HIGH')를 호출한다. 게임 시간은 초 단위이며 정지 시 고정한다. 고정 시간 스텝을 여러 번 돌리면 각 스텝 직전에 호출해도 된다. 프레임 안에서 Bus 이벤트가 발생하기 전에 시간을 맞춘다. 카메라 변환과 줌은 게임이 소유한다.

1. 기존 배경과 트랙, 기믹, 아이템 박스를 그린다.
2. biomefx.js의 drawCoins(race,vb) 안에서 CFG.coins 검사 직후 다음을 넣는다. 기존 함수의 나머지는 폴백용으로 남긴다.

```js
if (RA?.coins(ctx, race, vb, COIN_R)) return;
```

C.index, C.list, c.t.has(player.id) 필터를 그대로 사용한다. 반지름은 COIN_R=14이고 자석 반경은 그림에 더하지 않는다. CoinSystem.step, steal, 획득 마스크, 수량과 보너스 계산은 유지한다. 기존 CoinFX.suck/loot의 그리기는 위 return으로 건너뛴다. 기존 updateCoinFX, HUD bump, sfx는 유지해도 된다. 중복 이펙트를 줄이려면 기존 coin·steal 핸들러의 burst와 updateCoinFX의 wave만 !RA?.enabled 조건으로 감싼다. 기존 소리와 HUD 동기화가 필요한 경우 CoinFX 데이터 갱신을 삭제하지 않는다.

3. 기존 트레일, 슬립, 아이템 하단 효과를 그린다. renderWorld의 vis 정렬을 유지하고 drawRacer(r,race,f,vis)로 배열을 넘긴다.
4. render.js의 drawRacer에 네 번째 인자 visible = race.racers를 추가한다. racerVisual, ballPath, 바닥 표식, 부스트 공격 활을 유지한다. source-over로 돌아온 뒤 drawCatBack부터 drawHat까지의 기존 블록 전체를 아래 조건문 안으로 옮긴다.

```js
if (!RA?.body(ctx, r, rr, path, vis.lift, visible)) {
  // 기존 drawCatBack ~ 몸통, 링, 코어, 균열, 하이라이트 ~ drawHat 블록
}
```

rr은 R * vis.scale이다. path는 이미 월드 좌표의 Path2D다. 본체는 기존 젤리 물리와 지형 클리핑을 그대로 사용한다. 눈은 rot와 spin을 읽지 않는다. vis.alpha를 상위 ctx에 둔다. 기존 본체의 균열과 코어는 신형에서 그리지 않는다. 내구도는 HUD/태그에 유지한다. 본체 이후 실드, 피격 상태, 아이템 상단 효과, 태그, 큐, HUD 순서를 유지한다.

5. updateHats(race)는 if (!RA?.enabled) 조건에서만 호출한다. hatH(r)의 첫 줄에 if (RA?.enabled) return 0; 을 넣는다. itemfx.js와 이름표에서 이 함수를 호출하므로 함수 자체를 지우지 않는다. 신형은 왕관·귀·꼬리와 얼굴 장식을 그리지 않는다.

## 독립 API와 이벤트

```js
const A = window.ExoRacerArt;
A.frame(seconds, 'MEDIUM');
A.react(winner.id, 'win');
A.steal(winner, loser, stolenCount);
A.coin(ctx, coin.x, coin.y, 14);
A.effects(ctx, 14);
A.watch(racer, visibleRacers);
A.drawRacer(ctx, racer, 26, null, 0);
```

어댑터를 쓰면 위 호출을 중복하지 않는다. 입력은 고유 id, x/y, hue(도), vx/vy(월드 px/s), isPlayer, state(race/derail/recover/out), grounded, boostT, fx.stun, fx.stealth이다. expression은 미리보기 강제 표정용 선택 입력이다. watch는 화면에 보이는 상대의 거리와 상대 속도만 쓴다. 은신 중인 상대와 탈락자는 제외한다. 실제 위치 변화가 있는 동일 객체를 pickup과 steal에 넘긴다. 이펙트가 그 객체의 현재 위치를 따라간다.

| 이벤트 | 연결 |
|---|---|
| jump, crater, pad | jump 또는 boost |
| land(r,q) | q가 소문자 perfect일 때 perfect |
| pass(A,B) | pass, passed |
| crash(fast,slow,...) | win, lose |
| spawn, finish | return, finish 또는 out |
| coin(r,c) | 플레이어만 pickup(r,c) |
| steal(win,lose,n,broke) | 확정된 n으로 steal 호출. crash에서 다시 호출하지 않음 |

기본 질주와 점프·낙하·무력화·복귀·탈락은 상태에서도 자동 선택한다. 가까운 상대와 위험·공격은 watch로 처리한다. react(id, key, lookX)로 외부 이벤트를 보낼 수도 있다. lookX는 반경 단위의 시선 이동이며 ±0.29 이내를 권장한다. 패배 직후 표정은 잠시 유지한 뒤 탈락 표정으로 넘어간다. 충돌과 결승이 일반 시선보다 우선한다. 새 사운드를 붙일 때 pickup 반환값은 0.65초 내 연속 획득 횟수다. steal 이벤트의 n은 실제 약탈량이다. 시각 입자 수로 소리나 점수를 계산하지 않는다.

## 비용과 폴백

HIGH와 MEDIUM은 동일한 본체 품질을 유지한다. LOW는 평면색, 고정 광택, 적은 광선, 최대 6개의 약탈 코인을 사용한다. 일반 약탈 코인은 최대 16개다. 이펙트 풀과 얼굴 기록은 각각 64칸으로 제한한다. drawRacer는 보이는 대상에만 호출하고 effects는 프레임당 한 번 호출한다. 경쟁자가 멀리 있는 경우 기존 가시성 필터를 활용한다.

어댑터는 로드 실패 시 null, 호출 오류 시 enabled=false와 false 반환으로 기존 분기를 활성화한다. 수동으로 RA.enabled=false를 설정해도 된다. 완전히 복구할 때는 설치부를 const RA = null; 로 바꾸고 페이지를 다시 연다. 새 모듈은 사운드, 시뮬레이션, 충돌, 입력을 변경하지 않는다. 실제 LAB 06 통합과 실기기 장시간 측정은 별도로 확인해야 한다.
