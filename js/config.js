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
  { tab: 'RACE', key: 'surviveRank', type: 'range', min: 1, max: 15, step: 1, def: 5, apply: 'live', label: '생존 가능 순위', desc: '결승선을 이 순위 안에 통과하면 안전. 이 인원이 통과하는 순간 나머지는 순위 밖 (나는 하트 −1, AI는 새 경쟁자로 교체).' },
  { tab: 'RACE', key: 'rankOut', type: 'bool', def: false, apply: 'live', label: '순위 밖이면 즉시 탈락', desc: 'OFF(기본): 순위 밖으로 들어오면 하트 1개를 잃고 계속 달린다. 마지막 하트였다면 탈락. ON: 예전 규칙.' },
  { tab: 'RACE', key: 'rankSafe', type: 'range', min: 0, max: 8, step: 0.5, def: 4, unit: 's', apply: 'live', label: '하트 잃은 뒤 보호', desc: '순위 밖으로 하트를 잃은 직후 이 시간 동안 CRASH · 몸싸움 · 공격 아이템에 맞지 않는다 (나도 들이받지 못한다). 0 = 없음.' },
  { tab: 'RACE', key: 'rankElim', adv: true, type: 'bool', def: true, apply: 'live', label: '순위 벌칙 (플레이어)', desc: 'OFF: 플레이어는 결승선 순위로 하트를 잃거나 탈락하지 않는다. AI 탈락·보충은 그대로.' },
  { tab: 'RACE', key: 'endless', adv: true, type: 'bool', def: false, apply: 'live', label: '무한 생존 테스트', desc: '플레이어는 순위·CRASH 어떤 이유로도 탈락하지 않는다 (내구도 1에서 멈춤). 장시간 관찰용.' },

  // ---------------- ITEM ---------------- item: 패널에서 아이템별로 묶는 표시 / ai: 'AI 아이템' 묶음 (아이템 프리셋이 바꾸는 값)
  { tab: 'ITEM', key: 'items', type: 'bool', def: true, apply: 'live', label: '아이템 시스템', desc: 'OFF면 큐브와 아이템이 사라지고 LAB 02와 같은 레이스가 된다.' },
  { tab: 'ITEM', key: 'itemInf', type: 'bool', def: false, apply: 'live', label: '무제한 사용', desc: '쓴 아이템이 사라지지 않고 뒷칸으로 돌아간다. E를 두 번 누르면 조합, 계속 누르면 반복. 재시작해도 유지.' },
  { tab: 'ITEM', key: 'itemBar', type: 'bool', def: true, apply: 'live', label: '화면 테스트 바', desc: '주행 중 화면 아래에서 원하는 아이템을 바로 받는 버튼 줄 (키보드 1~5). 전시할 때는 OFF.' },
  { tab: 'ITEM', key: 'cubeFirst', type: 'range', min: 0, max: 60, step: 1, def: 8, unit: 's', apply: 'live', label: '첫 큐브 시각', desc: '출발 후 첫 큐브가 나오는 시간.' },
  { tab: 'ITEM', key: 'cubeEvery', type: 'range', min: 3, max: 120, step: 1, def: 20, unit: 's', apply: 'live', label: '큐브 출현 주기', desc: '그 다음 큐브까지의 간격. 줄이면 바로 적용된다.' },
  { tab: 'ITEM', key: 'cubeCount', type: 'range', min: 1, max: 4, step: 1, def: 2, unit: '개', apply: 'live', label: '한 번에 나오는 큐브 수', desc: '첫 번째는 바닥, 두 번째는 점프해야 닿는 높이로 번갈아 놓인다.' },
  { tab: 'ITEM', key: 'itemSafe', type: 'range', min: 0, max: 5, step: 0.5, def: 2, unit: 's', apply: 'live', label: '연속 피격 방지', desc: '아이템에 맞은 효과가 풀린 뒤 이 시간 동안 아이템 공격에 다시 맞지 않는다. 0 = 끔.' },
  { tab: 'ITEM', key: 'itemFix', type: 'select', options: ['RANDOM', 'nitro', 'bubble', 'missile', 'sound', 'stealth'], def: 'RANDOM', apply: 'live', label: '내 큐브에서 나올 아이템', desc: 'RANDOM = 확률대로. 하나를 고르면 항상 그것만.' },
  { tab: 'ITEM', ai: true, key: 'aiCollect', type: 'bool', def: true, apply: 'live', label: 'AI 큐브 획득', desc: 'ON: 모든 AI가 트랙의 큐브에 닿으면 아이템을 얻는다. 큐브는 각자 따로 먹으므로 내 큐브가 사라지지 않는다.' },
  { tab: 'ITEM', ai: true, key: 'aiUse', type: 'bool', def: true, apply: 'live', label: 'AI 아이템 사용', desc: 'OFF: AI가 갖고만 있고 쓰지 않는다.' },
  { tab: 'ITEM', ai: true, key: 'rankOdds', type: 'bool', def: true, apply: 'live', label: '순위별 확률', desc: '큐브를 먹는 순간의 순위로 확률이 달라진다 (나도 같은 표). 선두는 방어, 탈락권은 추격 아이템. OFF면 5종이 고르게.' },
  { tab: 'ITEM', ai: true, key: 'roleOdds', type: 'bool', def: true, apply: 'live', label: '역할별 가중치', desc: 'RIVAL · JOKER · HIDDEN 이 자기 전략에 맞는 아이템을 더 자주 얻는다. 나는 항상 1.0.' },
  { tab: 'ITEM', ai: true, key: 'itemRoles', type: 'bool', def: true, apply: 'live', label: '역할별 사용 전략', desc: 'ON: 역할 · 기억 · 남은 거리로 아껴 두거나 몰아 쓴다. OFF: 눈앞 상황만 보고 쓴다.' },
  { tab: 'ITEM', ai: true, key: 'itemAct', type: 'range', min: 0, max: 2.5, step: 0.1, def: 1, unit: '×', apply: 'live', label: '사용 적극성', desc: '높을수록 덜 좋은 기회에도 쓰고 다음 사용까지의 간격이 짧다.' },
  { tab: 'ITEM', ai: true, key: 'itemAtk', type: 'range', min: 0, max: 2, step: 0.1, def: 1, unit: '×', apply: 'live', label: '공격 아이템 사용', desc: 'AI가 미사일 · 소리폭탄을 쓰려는 정도. 0 = 쓰지 않음. 첫 라운드는 자동으로 절반.' },
  { tab: 'ITEM', ai: true, key: 'itemEarly', type: 'range', min: 0, max: 1, step: 0.05, def: 1, apply: 'live', label: '첫 라운드에 아끼기', desc: '첫 결승선 전에는 AI가 확실한 기회에만 쓴다 (처음 하는 사람 배려). 0 = 똑같이 사용, 1 = 공격받을 때의 방어만.' },
  { tab: 'ITEM', ai: true, key: 'itemCombo', type: 'range', min: 0, max: 2, step: 0.1, def: 1, unit: '×', apply: 'live', label: '연계 능력', desc: '미사일→니트로, 은신→소리폭탄 같은 두 칸 조합을 노리는 정도. 행동 수준 LV과 역할에 따라 다르다.' },
  { tab: 'ITEM', ai: true, key: 'itemReact', type: 'range', min: 0.3, max: 3, step: 0.1, def: 1, unit: '×', apply: 'live', label: '반응 시간', desc: 'AI가 공격 신호를 보고 버블 · 점프로 대응하기까지. 1이면 약 0.25~0.6초, 못 알아채기도 한다.' },
  { tab: 'ITEM', ai: true, key: 'itemFocus', type: 'range', min: 1, max: 7, step: 1, def: 1, unit: '명', apply: 'live', label: '같은 대상 공격 제한', desc: '한 대상(나 포함)을 5초 안에 아이템으로 노릴 수 있는 AI 수. 방금 맞은 상대는 잠시 노리지 않는다.' },
  { tab: 'ITEM', ai: true, key: 'aiFix', type: 'select', options: ['RANDOM', 'nitro', 'bubble', 'missile', 'sound', 'stealth'], def: 'RANDOM', apply: 'live', label: 'AI 큐브에서 나올 아이템', desc: 'AI에게 특정 아이템만 나오게 한다.' },
  { tab: 'ITEM', item: 'nitro', key: 'nitroDur', type: 'range', min: 0.3, max: 5, step: 0.1, def: 1.5, unit: 's', apply: 'live', label: '지속시간', desc: '가속과 ⚡ 강화 상태가 유지되는 시간.' },
  { tab: 'ITEM', item: 'nitro', key: 'nitroPow', type: 'range', min: 0.2, max: 2.5, step: 0.1, def: 1, unit: '×', apply: 'live', label: '가속 강도', desc: '순간 가속과 지속 가속 배수.' },
  { tab: 'ITEM', item: 'bubble', key: 'bubbleDur', type: 'range', min: 1, max: 15, step: 0.5, def: 5, unit: 's', apply: 'live', label: '지속시간', desc: 'CRASH · 미사일 · 소리폭탄 중 하나를 막으면 바로 터진다. 약한 몸싸움으로는 터지지 않는다.' },
  { tab: 'ITEM', item: 'missile', key: 'missileCast', type: 'range', min: 0, max: 2, step: 0.05, def: 0.7, unit: 's', apply: 'live', label: '시전 예고', desc: '버튼을 누르고 로켓이 나갈 때까지. 상대가 보고 점프할 시간.' },
  { tab: 'ITEM', item: 'missile', key: 'missileSlow', type: 'range', min: 0.1, max: 0.9, step: 0.05, def: 0.6, apply: 'live', label: '감속 강도', desc: '맞으면 잃는 속도 비율.' },
  { tab: 'ITEM', item: 'missile', key: 'missileStun', type: 'range', min: 0, max: 4, step: 0.1, def: 1.2, unit: 's', apply: 'live', label: '감속 지속', desc: '이 시간 동안 가속력이 30%로 떨어진다. 무적은 없다 → 들이받을 기회.' },
  { tab: 'ITEM', item: 'missile', key: 'missileSpd', type: 'range', min: 0.5, max: 2, step: 0.1, def: 1, unit: '×', apply: 'live', label: '로켓 속도', desc: '항상 쏜 사람보다 빠르다 (기본 +132km/h).' },
  { tab: 'ITEM', item: 'missile', key: 'missileLife', type: 'range', min: 0.5, max: 8, step: 0.5, def: 3.5, unit: 's', apply: 'live', label: '비행 시간', desc: '아무도 맞히지 못하면 이 시간 뒤 사라진다.' },
  { tab: 'ITEM', item: 'sound', key: 'soundCast', type: 'range', min: 0, max: 2.5, step: 0.05, def: 1, unit: 's', apply: 'live', label: '시전 예고', desc: '네 박자 카운트 뒤에 터진다.' },
  { tab: 'ITEM', item: 'sound', key: 'soundRad', type: 'range', min: 4, max: 40, step: 1, def: 16, unit: 'm', apply: 'live', label: '범위', desc: '화면에 보이는 원이 실제 판정 범위다.' },
  { tab: 'ITEM', item: 'sound', key: 'soundPow', type: 'range', min: 0.2, max: 2.5, step: 0.1, def: 1.7, unit: '×', apply: 'live', label: '밀어내는 힘', desc: '뒤쪽 상대는 뒤로, 앞쪽 상대는 위로 튕긴다 (앞으로 밀어 주지 않음).' },
  { tab: 'ITEM', item: 'sound', key: 'soundSlow', type: 'range', min: 0, max: 0.6, step: 0.05, def: 0.15, apply: 'live', label: '감속 강도', desc: '맞으면 잃는 속도 비율.' },
  { tab: 'ITEM', item: 'sound', key: 'soundStun', type: 'range', min: 0, max: 2, step: 0.05, def: 0.5, unit: 's', apply: 'live', label: '스턴', desc: '날아갔다 떨어진 뒤 가속하지 못하는 시간. 그 착지는 PERFECT 보상도 없다.' },
  { tab: 'ITEM', item: 'stealth', key: 'stealthDur', type: 'range', min: 0.5, max: 12, step: 0.5, def: 4, unit: 's', apply: 'live', label: '지속시간', desc: '통과 상태 유지 시간. 겹친 채 끝나면 떨어질 때까지 튕기지 않는다.' },
  { tab: 'ITEM', item: 'stealth', key: 'stealthSpd', type: 'range', min: 0, max: 1, step: 0.05, def: 0.25, apply: 'live', label: '추가 가속', desc: '지상 가속력 증가 비율 (0.25 ≈ 최고 속도 약 +10%).' },
  { tab: 'ITEM', item: 'stealth', key: 'stealthBreak', type: 'bool', def: false, apply: 'live', label: '공격 성공 시 해제', desc: 'ON: 은신 중 CRASH에 성공하면 은신이 풀린다.' },

  // ---------------- BIOME ---------------- bio: 패널에서 바이옴별로 묶는 표시
  { tab: 'BIOME', key: 'biomes', type: 'bool', def: true, apply: 'restart', label: '바이옴 시스템', desc: 'OFF면 LAB 04와 같은 트랙 · 물리로 달린다.' },
  { tab: 'BIOME', key: 'biomeForce', type: 'select', options: ['AUTO', 'ORIGINAL', 'CITY', 'SPACE', 'VOLCANO', 'SKY', 'ICE'], def: 'AUTO', apply: 'next', label: '바이옴 강제', desc: 'AUTO = R1 ORIGINAL 뒤 섞인 순서. 하나를 고르면 앞으로 만들어지는 라운드가 모두 그 바이옴.' },
  { tab: 'BIOME', key: 'biomeShuffle', type: 'bool', def: true, apply: 'next', label: '바이옴 셔플', desc: 'OFF면 ORIGINAL → CITY → SPACE → VOLCANO → SKY → ICE 순서로 돈다.' },
  { tab: 'BIOME', key: 'racerArt', type: 'bool', def: true, apply: 'live', label: '캐릭터 · 코인 그래픽 모듈', desc: 'Codex가 만든 ExoRacerArt (눈 표정 · 새 코인). OFF이거나 오류가 나면 LAB 05 그림.' },
  { tab: 'BIOME', key: 'art', type: 'bool', def: true, apply: 'live', label: '바이옴 그래픽 모듈', desc: 'Codex가 만든 ExoWorldArt. OFF이거나 모듈이 없으면 기본 배경으로 달린다.' },
  { tab: 'BIOME', key: 'artQuality', type: 'select', options: ['AUTO', 'HIGH', 'MEDIUM', 'LOW'], def: 'AUTO', apply: 'live', label: '배경 품질', desc: 'AUTO = PC는 HIGH, 터치 기기는 MEDIUM. 휴대폰이 버벅이면 LOW.' },
  { tab: 'BIOME', bio: 'CITY', key: 'gimCity', type: 'bool', def: true, apply: 'live', label: '감속 발판', desc: 'OFF면 감속 발판을 밟아도 느려지지 않는다.' },
  { tab: 'BIOME', bio: 'CITY', key: 'cityBrake', type: 'range', min: 0, max: 0.6, step: 0.02, def: 0.22, apply: 'live', label: '감속 강도', desc: '감속 발판 한 번에 잃는 속도 비율 (0.3초에 걸쳐).' },
  { tab: 'BIOME', bio: 'SPACE', key: 'gimSpace', type: 'bool', def: true, apply: 'live', label: '중력 조작', desc: 'OFF면 지형은 그대로, 중력은 보통.' },
  { tab: 'BIOME', bio: 'SPACE', key: 'spaceLow', type: 'range', min: 0.2, max: 1, step: 0.05, def: 0.45, unit: '×', apply: 'live', label: '저중력', desc: '낮을수록 높고 길게 난다.' },
  { tab: 'BIOME', bio: 'SPACE', key: 'spaceAir', type: 'range', min: 0, max: 2, step: 0.1, def: 0.6, unit: '×', apply: 'live', label: '저중력 점프 추진', desc: '저중력에서 직접 점프하면 공중에서도 계속 가속한다 (지상 가속력의 배수). 0 = 예전처럼 공중에서는 가속 없음.' },
  { tab: 'BIOME', bio: 'SPACE', key: 'spaceHigh', type: 'range', min: 1, max: 4, step: 0.1, def: 2.1, unit: '×', apply: 'live', label: '고중력', desc: '높을수록 점프가 낮고 짧다 (회피가 어려워진다).' },
  { tab: 'BIOME', bio: 'SPACE', key: 'spaceStick', type: 'bool', def: true, apply: 'live', label: '고중력 지면 밀착', desc: '볼록한 지형에서도 뜨지 않고 따라 달린다. 점프하면 떨어진다.' },
  { tab: 'BIOME', bio: 'VOLCANO', key: 'gimVolcano', type: 'bool', def: true, apply: 'live', label: '분화구', desc: 'OFF면 분화구 위에서 점프해도 보통 점프.' },
  { tab: 'BIOME', bio: 'VOLCANO', key: 'volAir', type: 'range', min: 0, max: 2, step: 0.1, def: 0.5, unit: '×', apply: 'live', label: '화산 점프 추진', desc: '화산의 열기를 타고, 직접 점프하면 공중에서도 계속 가속한다 (지상 가속력의 배수). 0 = 예전 그대로.' },
  { tab: 'BIOME', bio: 'VOLCANO', key: 'volPow', type: 'range', min: 1000, max: 3000, step: 50, def: 1900, unit: 'px/s', apply: 'live', label: '슈퍼점프 높이', desc: '붉은 분화구에서 뛰었을 때 위로 솟는 속도 (보통 점프 950).' },
  { tab: 'BIOME', bio: 'VOLCANO', key: 'volFwd', type: 'range', min: 0, max: 1500, step: 50, def: 450, unit: 'px/s', apply: 'live', label: '슈퍼점프 전방 가속', desc: '450 ≈ +54km/h.' },
  { tab: 'BIOME', bio: 'VOLCANO', key: 'volStun', type: 'range', min: 0, max: 1.5, step: 0.05, def: 0.35, unit: 's', apply: 'live', label: '검은 분화구 스턴', desc: '폭발로 튄 뒤 바닥에 닿고부터 가속하지 못하는 시간. 내구도는 깎이지 않는다.' },
  { tab: 'BIOME', bio: 'VOLCANO', key: 'volSlow', type: 'range', min: 0, max: 0.6, step: 0.05, def: 0.15, apply: 'live', label: '검은 분화구 감속', desc: '폭발 순간 잃는 속도 비율.' },
  { tab: 'BIOME', bio: 'SKY', key: 'gimSky', type: 'bool', def: true, apply: 'live', label: '자동 상승', desc: 'OFF면 오르막을 자기 힘과 가속 발판으로만 오른다.' },
  { tab: 'BIOME', bio: 'SKY', key: 'skyLift', type: 'range', min: 1500, max: 4500, step: 100, def: 2800, unit: 'px/s', apply: 'live', label: '상승 속도', desc: '오르막에서 저절로 여기까지 빨라진다 (2800 ≈ 336km/h).' },
  { tab: 'BIOME', bio: 'SKY', key: 'skyRise', type: 'range', min: 1500, max: 9000, step: 500, def: 4500, unit: 'px', apply: 'next', label: '상승 높이', desc: '4500 = 150m. 새로 만들어지는 SKY부터.' },
  { tab: 'BIOME', bio: 'ICE', key: 'gimIce', type: 'bool', def: true, apply: 'live', label: '얼음 물리', desc: 'OFF면 지형은 그대로, 물리는 보통.' },
  { tab: 'BIOME', bio: 'ICE', key: 'iceRoll', type: 'range', min: 0, max: 1.5, step: 0.05, def: 0.15, unit: '×', apply: 'live', label: '구름 마찰', desc: '버튼을 뗐을 때 느려지는 정도.' },
  { tab: 'BIOME', bio: 'ICE', key: 'iceDrag', type: 'range', min: 0.2, max: 1.5, step: 0.05, def: 0.75, unit: '×', apply: 'live', label: '지상 저항', desc: '낮을수록 얻은 속도가 오래 간다.' },
  { tab: 'BIOME', bio: 'ICE', key: 'iceAir', type: 'range', min: 0.2, max: 1.5, step: 0.05, def: 0.7, unit: '×', apply: 'live', label: '공중 저항', desc: '낮을수록 도약이 멀리 간다.' },
  { tab: 'BIOME', bio: 'ICE', key: 'iceThrust', type: 'range', min: 0.2, max: 1.5, step: 0.05, def: 0.7, unit: '×', apply: 'live', label: '자체 가속력', desc: '낮을수록 버튼보다 지형으로 속도를 얻어야 한다.' },
  { tab: 'BIOME', bio: 'ICE', key: 'iceGrip', type: 'range', min: 0, max: 1.5, step: 0.05, def: 0.1, unit: '×', apply: 'live', label: '지면 밀착', desc: '낮을수록 지형이 꺾일 때 가던 방향으로 날아간다.' },

  // ---------------- COIN ----------------
  { tab: 'COIN', key: 'coins', type: 'bool', def: true, apply: 'live', label: '코인', desc: 'OFF면 코인 · 속도 보너스 · 약탈이 모두 꺼진다.' },
  { tab: 'COIN', key: 'coinBonus', type: 'range', min: 0, max: 0.2, step: 0.01, def: 0.06, apply: 'live', label: '최대 속도 보너스', desc: '100개를 들고 있을 때 기본 주행 속도 증가 (0.06 = +6%). 개수에 비례.' },
  { tab: 'COIN', key: 'coinDensity', type: 'range', min: 0, max: 3, step: 0.1, def: 1, unit: '×', apply: 'next', label: '코인 밀도', desc: '새로 만들어지는 구간부터 (약 250m 앞).' },
  { tab: 'COIN', key: 'coinMag', type: 'range', min: 0, max: 300, step: 10, def: 50, unit: 'px', apply: 'live', label: '자석 범위', desc: '구체 바깥으로 이만큼 떨어진 코인까지 먹는다. 크게 하면 바닥에서도 공중 코인을 먹는다.' },
  { tab: 'COIN', key: 'coinStart', type: 'range', min: 0, max: 100, step: 5, def: 0, unit: '개', apply: 'restart', label: '시작 보유량', desc: '모든 레이서가 이만큼 들고 시작한다.' },
  { tab: 'COIN', key: 'steal', type: 'bool', def: true, apply: 'live', label: 'CRASH 약탈', desc: 'CRASH에 이기면 상대 코인의 20~40%를 빼앗는다. 완전 파괴하면 전부.' },
  { tab: 'COIN', key: 'stealMul', type: 'range', min: 0, max: 3, step: 0.1, def: 1, unit: '×', apply: 'live', label: '약탈량', desc: '기본 비율 = 15% + 속도차(km/h) × 0.1%, 20~40% 사이. 여기에 곱한다.' },

  // ---------------- AI ----------------
  { tab: 'AI', key: 'aiModel', type: 'select', options: ['LAB02', 'LAB01'], def: 'LAB02', apply: 'live', label: 'AI 버전', desc: 'LAB02 = 신규 두뇌(지형 계산 점프 · 전술 · 기억). LAB01 = 지난 실험의 AI 그대로.' },
  { tab: 'AI', key: 'aiSkill', type: 'range', min: 0, max: 1, step: 0.05, def: 0.55, apply: 'live', label: '기본 주행 능력', desc: '점프 이득 판단 · 착지 시도율. 개체마다 강자/약자 편차가 섞여 있다.' },
  { tab: 'AI', key: 'roles', type: 'bool', def: true, apply: 'live', label: '역할 AI', desc: 'RIVAL(나와 순위 다툼) · JOKER(난입) · HIDDEN(막판 추격). 플레이어에게는 표시되지 않으며 디버그에서만 보인다.' },
  { tab: 'AI', key: 'memory', type: 'bool', def: true, apply: 'live', label: '기억 · 복수', desc: '자신을 부순 상대, 자주 다툰 상대를 기억하고 LV.4 행동에 쓴다.' },
  { tab: 'AI', key: 'roundRamp', type: 'bool', def: true, apply: 'live', label: '라운드별 난이도 증가', desc: 'R1은 순수 주행 75% · 낮은 실력, R5+는 전술 65%. OFF면 모든 라운드가 같은 행동 비율.' },
  { tab: 'AI', key: 'aggr', type: 'range', min: 0, max: 2.5, step: 0.1, def: 1, unit: '×', apply: 'live', label: '공격성', desc: '전술 행동 중 공격(CRASH 시도 · 몸싸움)을 고르는 비중. 0 = 일부러 공격하지 않음.' },
  { tab: 'AI', key: 'rubber', type: 'bool', def: true, apply: 'live', label: '경쟁 유지 보정', desc: '처진 AI는 더 집중하고 크게 앞선 AI는 여유를 부린다 (최대 속도·판정은 동일). 결승선 직전에는 꺼진다. 순간이동 없음.' },
  { tab: 'AI', key: 'rubberStr', type: 'range', min: 0, max: 1, step: 0.05, def: 0.5, apply: 'live', label: '보정 강도', desc: '집중도 변화 폭 + 가속력 ±(최대 강도에서 +18% / −12%).' },
  { tab: 'AI', key: 'tailSpread', type: 'range', min: 0, max: 2.5, step: 0.1, def: 1, unit: '×', apply: 'live', label: '하위권 퍼뜨리기', desc: '생존권 밖 AI를 순위마다 뒤로 벌린다. 한 번 맞아도 줄줄이 추월당하지 않게. 0 = 뭉침. 결승선 직전에는 꺼진다.' },
  { tab: 'AI', key: 'lv1', type: 'range', min: 0, max: 100, step: 5, def: 50, apply: 'live', adv: true, label: 'LV.1 순수 주행 비중', desc: '네 값의 비율로 작동. 역할·라운드 분포와 곱해진다.' },
  { tab: 'AI', key: 'lv2', type: 'range', min: 0, max: 100, step: 5, def: 25, apply: 'live', adv: true, label: 'LV.2 의도적 상호작용 비중', desc: '공격 · 슬립 추월 · 몸싸움 · 회피를 눈앞 상황만 보고 실행.' },
  { tab: 'AI', key: 'lv3', type: 'range', min: 0, max: 100, step: 5, def: 15, apply: 'live', adv: true, label: 'LV.3 예측 비중', desc: '착지 시점의 상대 위치와 성공/실패 확률을 어림한 뒤 실행.' },
  { tab: 'AI', key: 'lv4', type: 'range', min: 0, max: 100, step: 5, def: 10, apply: 'live', adv: true, label: 'LV.4 기억 비중', desc: '복수 · 맞수 추격 · 경계. 실제 사건 기억이 있을 때만 실행된다.' },
  { tab: 'AI', key: 'predict', type: 'range', min: 0, max: 2.5, step: 0.1, def: 1, unit: '×', apply: 'live', adv: true, label: '예측 판단 강도', desc: 'LV.3 선택 비중 배수.' },
  { tab: 'AI', key: 'memStr', type: 'range', min: 0, max: 2.5, step: 0.1, def: 1, unit: '×', apply: 'live', adv: true, label: '기억 · 복수 강도', desc: 'LV.4 선택 비중 배수.' },
  { tab: 'AI', key: 'riskMul', type: 'range', min: 0, max: 2.5, step: 0.1, def: 1, unit: '×', apply: 'live', adv: true, label: '위험 감수 성향', desc: '높을수록 성공 확률이 낮은 점프·공격도 시도하고 스스로 사고도 낸다.' },
  { tab: 'AI', key: 'focusMax', type: 'range', min: 0, max: 7, step: 1, def: 2, apply: 'live', adv: true, label: '나를 동시에 노리는 AI 수', desc: '의도적으로 플레이어를 공격할 수 있는 최대 인원 (R1은 1명). 피격 후 5초간은 아무도 노리지 않는다.' },
  { tab: 'AI', key: 'aiPerfect', type: 'range', min: -0.5, max: 0.5, step: 0.05, def: 0, apply: 'live', adv: true, label: 'PERFECT 정확도 보정', desc: '착지 타이밍 정확도만 따로 올리거나 내린다.' },
  { tab: 'AI', key: 'aiReact', type: 'range', min: 0, max: 3, step: 0.1, def: 1, unit: '×', apply: 'live', adv: true, label: '반응 시간', desc: '다른 레이서를 얼마나 늦게 알아보는가.' },
  { tab: 'AI', key: 'aiMistake', type: 'range', min: 0, max: 3, step: 0.1, def: 1, unit: '×', apply: 'live', adv: true, label: '실수 빈도', desc: '착지 실수 · 가속 놓침 확률 배수. 0 = 실수 없음.' },
  { tab: 'AI', key: 'aiJump', type: 'bool', def: true, apply: 'live', adv: true, label: 'AI 수동 점프 사용', desc: 'AI가 추월 · 공격 · 회피 · 지형 활용에 수동 점프를 쓴다 (수동 점프 ON일 때만).' },
  { tab: 'AI', key: 'roleRival', type: 'bool', def: true, apply: 'live', adv: true, label: 'RIVAL 활성화', desc: '플레이어 앞뒤에서 반복해서 추월전을 벌이는 개체.' },
  { tab: 'AI', key: 'roleJoker', type: 'bool', def: true, apply: 'live', adv: true, label: 'JOKER 활성화', desc: '몰려 있는 경쟁자 사이로 난입하는 개체.' },
  { tab: 'AI', key: 'roleHidden', type: 'bool', def: true, apply: 'live', adv: true, label: 'HIDDEN 활성화', desc: '후미에서 힘을 아끼다 막판에 추격하는 개체.' },
  { tab: 'AI', key: 'roleReturn', type: 'bool', def: true, apply: 'live', adv: true, label: '역할 AI 복귀', desc: '역할을 가진 AI는 순위로 탈락해도 다음 라운드에 같은 모습·기억으로 돌아온다. 격파당하면 돌아오지 못한다.' },
  { tab: 'AI', key: 'hiddenChance', type: 'range', min: 0, max: 1, step: 0.05, def: 0.65, apply: 'live', adv: true, label: 'HIDDEN 등장 확률', desc: '라운드마다 추격을 시도할 확률. 따라잡을 수 없는 거리면 시작하지 않는다.' },
  { tab: 'AI', key: 'hiddenAt', type: 'range', min: 0.1, max: 0.6, step: 0.02, def: 0.28, unit: '×', apply: 'live', adv: true, label: 'HIDDEN 추격 시작', desc: '결승선까지 라운드 길이의 이 비율이 남았을 때 (±30% 편차).' },

  // ---------------- CONTROL ----------------
  // ctl: 조작 방식 (LAB 06). 프리셋을 바꿔도 유지된다
  { tab: 'CONTROL', ctl: 1, key: 'ctlMode', type: 'select', options: ['CLASSIC', 'AUTO A', 'AUTO B'], def: 'AUTO B', apply: 'live', label: '조작 방식', desc: 'CLASSIC = LAB 05 (꾹 눌러 가속 + 점프 따로). AUTO = 저절로 가속, 버튼 하나로 점프 · 낙하 가속. A는 점프 최고점까지, B는 아래 유예시간 동안만 낙하 가속을 막는다. 단축키 C.' },
  { tab: 'CONTROL', ctl: 1, key: 'ctlGrace', type: 'range', min: 0, max: 0.6, step: 0.01, def: 0.15, unit: 's', apply: 'live', label: 'AUTO B 유예시간', desc: '점프 버튼을 계속 누르고 있을 때 낙하 가속이 시작되기까지. 짧을수록 얕은 점프를 빨리 만들고, 길수록 높이 뜬다.' },
  { tab: 'CONTROL', ctl: 1, key: 'ctlBuf', type: 'range', min: 0, max: 0.3, step: 0.01, def: 0.1, unit: 's', apply: 'live', label: '점프 예약 (착지 직전)', desc: 'AUTO: 착지까지 이 시간 안에 새로 누르면 낙하 가속이 아니라 착지하자마자 점프.' },
  { tab: 'CONTROL', ctl: 1, key: 'ctlCoyote', type: 'range', min: 0, max: 0.25, step: 0.01, def: 0.1, unit: 's', apply: 'live', label: '늦은 점프 허용', desc: 'AUTO: 언덕에서 막 떠오른 뒤 이 시간 안에 눌러도 점프로 인정.' },
  { tab: 'CONTROL', ctl: 1, key: 'brakeOn', type: 'bool', def: true, apply: 'live', label: '수동 감속 (S · ↓)', desc: 'AUTO에서 지상에 있을 때 누르는 동안 느려진다. 키보드 전용. 몰라도 되는 기능.' },
  { tab: 'CONTROL', ctl: 1, key: 'brakePow', type: 'range', min: 200, max: 4000, step: 100, def: 1400, unit: 'px/s²', apply: 'live', label: '감속 강도', desc: '1400 ≈ 1초에 168km/h씩. 시속 60km 아래로는 느려지지 않는다.' },
  { tab: 'CONTROL', ctl: 1, key: 'slotSide', type: 'select', options: ['LEFT', 'RIGHT'], def: 'LEFT', apply: 'live', label: '모바일 아이템 위치', desc: 'AUTO 모바일: LEFT = 왼손으로 아이템, 오른손으로 메인 버튼. RIGHT = LAB 05처럼 메인 버튼 옆.' },
  { tab: 'CONTROL', key: 'manualJump', type: 'bool', def: true, apply: 'live', label: '수동 점프', desc: 'W / ↑ / 점프 버튼으로 지상에서 점프. 단축키 J 로 플레이 중 바로 ON/OFF 비교. AI도 같은 규칙.' },
  { tab: 'CONTROL', key: 'jumpPower', adv: true, type: 'range', min: 400, max: 1800, step: 25, def: 950, unit: 'px/s', apply: 'live', label: '수동 점프 강도', desc: '점프 순간 지면 법선 방향 속도. 950 ≈ 평지 체공 0.7초 (구체 4개 높이).' },
  { tab: 'CONTROL', key: 'jumpCd', adv: true, type: 'range', min: 0, max: 3, step: 0.05, def: 0.9, unit: 's', apply: 'live', label: '점프 쿨다운', desc: '점프 후 다시 점프할 수 있을 때까지 시간 (착지 후에도 남아 있으면 대기).' },
  { tab: 'CONTROL', key: 'jumpLandMul', adv: true, type: 'range', min: 0, max: 1, step: 0.05, def: 0.4, unit: '×', apply: 'live', label: '수동 점프 착지 보상', desc: '수동 점프로 뜬 짧은 체공(0.9초 미만)의 PERFECT/GREAT 가속 배수. 1.0이면 점프 연타가 최적 전략이 되기 쉽다.' },
  { tab: 'CONTROL', key: 'thrust', adv: true, type: 'range', min: 600, max: 2400, step: 50, def: 1300, unit: 'px/s²', apply: 'live', label: '기본 가속력', desc: '지상에서 누르고 있을 때 가속. 평지 최고속도 ≈ √(가속력 / 공기저항).' },
  { tab: 'CONTROL', key: 'perfectWin', adv: true, type: 'range', min: 0.05, max: 0.45, step: 0.01, def: 0.2, unit: 's', apply: 'live', label: 'PERFECT 판정 시간', desc: '떼고 나서 이 시간 안에 착지하면 PERFECT. GREAT는 이 값의 2.1배.' },
  { tab: 'CONTROL', key: 'perfectMul', adv: true, type: 'range', min: 0, max: 2.5, step: 0.05, def: 1, unit: '×', apply: 'live', label: 'PERFECT 가속 보상', desc: '기본 보상 = 380 + 차지×420 + 연속×45 (px/s). 이 배수를 곱한다.' },
  { tab: 'CONTROL', key: 'failPenalty', adv: true, type: 'range', min: 0, max: 0.7, step: 0.05, def: 0.3, unit: '', apply: 'live', label: '착지 실패 감속', desc: '큰 점프에서 착지까지 누르고 있으면(LATE) 잃는 속도 비율. 즉사 없음. 너무 일찍 떼면 이 값의 60%.' },

  // ---------------- CRASH ----------------
  { tab: 'CRASH', key: 'crashMode', type: 'select', options: ['ABSOLUTE', 'RELATIVE', 'BOOST', 'HYBRID', 'OFF'], def: 'HYBRID', apply: 'live', label: 'CRASH 판정 모드', desc: 'A 절대 속도차 / B 속도차+비율 / C 강화 상태만 / D 평소 큰 차이·강화 시 완화 / OFF 충돌 없음.' },
  { tab: 'CRASH', key: 'absKmh', adv: true, type: 'range', min: 10, max: 250, step: 5, def: 75, unit: 'km/h', apply: 'live', label: 'A · 절대 속도차', desc: 'ABSOLUTE: 진행 방향 속도 차이가 이 값 이상이면 빠른 쪽이 CRASH 승리.' },
  { tab: 'CRASH', key: 'relMinKmh', adv: true, type: 'range', min: 0, max: 200, step: 5, def: 45, unit: 'km/h', apply: 'live', label: 'B · 최소 속도차', desc: 'RELATIVE: 최소 이만큼 빠르고 …' },
  { tab: 'CRASH', key: 'relRatio', adv: true, type: 'range', min: 0, max: 1, step: 0.01, def: 0.22, unit: '', apply: 'live', label: 'B · 상대 비율', desc: '… 상대보다 이 비율 이상 빨라야 CRASH (0.22 = 22% 빠름).' },
  { tab: 'CRASH', key: 'boostMinKmh', adv: true, type: 'range', min: 0, max: 150, step: 5, def: 20, unit: 'km/h', apply: 'live', label: 'C · 강화 시 최소차', desc: 'BOOST ONLY: PERFECT·부스터 직후 강화 상태에서, 이 이상 빠르면 CRASH.' },
  { tab: 'CRASH', key: 'hybNormalKmh', type: 'range', min: 10, max: 300, step: 5, def: 110, unit: 'km/h', apply: 'live', label: 'D · 일반 상태 기준', desc: 'HYBRID: 평소에는 이만큼 큰 속도 차이가 필요.' },
  { tab: 'CRASH', key: 'hybBoostKmh', type: 'range', min: 0, max: 200, step: 5, def: 70, unit: 'km/h', apply: 'live', label: 'D · 강화 상태 기준', desc: 'HYBRID: 강화 상태(⚡)면 이 정도 차이로도 CRASH.' },
  { tab: 'CRASH', key: 'boostT', adv: true, type: 'range', min: 0.2, max: 4, step: 0.1, def: 1.6, unit: 's', apply: 'live', label: '강화 상태 지속', desc: 'PERFECT 착지 · BOOST 패드 이후 ⚡ 강화 상태가 유지되는 시간.' },
  { tab: 'CRASH', key: 'maxDur', type: 'range', min: 1, max: 6, step: 1, def: 3, apply: 'restart', label: '최대 내구도', desc: '모든 레이서 공통. CRASH 패배마다 1 감소, 0이면 BREAK (탈락).' },
  { tab: 'CRASH', key: 'crashDecel', adv: true, type: 'range', min: 0, max: 0.9, step: 0.05, def: 0.5, unit: '', apply: 'live', label: '감속 강도', desc: '패배 순간 잃는 진행 속도 비율.' },
  { tab: 'CRASH', key: 'derailT', adv: true, type: 'range', min: 0.2, max: 3, step: 0.05, def: 0.8, unit: 's', apply: 'live', label: '탈선 시간', desc: '궤도 밖으로 튕겨 나가 조작 불가 · 충돌 없음 상태로 있는 시간.' },
  { tab: 'CRASH', key: 'invulnT', adv: true, type: 'range', min: 0.5, max: 5, step: 0.1, def: 2.2, unit: 's', apply: 'live', label: '무적 시간', desc: '피격 순간부터. 무적 중에는 맞지도, 때리지도 못한다 (탈선 포함).' },
  { tab: 'CRASH', key: 'recoverFrac', adv: true, type: 'range', min: 0.2, max: 1.2, step: 0.05, def: 0.8, unit: '×', apply: 'live', label: '복귀 속도', desc: '궤도 복귀 때 피격 직전 속도의 이 비율까지 빠르게 회복.' },
  { tab: 'CRASH', key: 'finishHeal', adv: true, type: 'range', min: 0, max: 3, step: 1, def: 0, apply: 'live', label: '결승선 내구도 회복', desc: '결승선을 생존 순위로 통과하면 회복하는 내구도. LAB 07 규칙은 0 (1~5위는 유지).' },
  { tab: 'CRASH', key: 'aiVsAi', adv: true, type: 'bool', def: true, apply: 'live', label: 'AI끼리 충돌', desc: 'OFF: AI와 AI 사이에는 CRASH·접촉이 없다 (플레이어와만).' },
  { tab: 'CRASH', key: 'crashFx', type: 'bool', def: true, apply: 'live', label: 'CRASH 연출', desc: '히트스톱 · 화면 흔들림 · 파편 · 충격파. OFF면 최소 표시만.' },
  { tab: 'CRASH', key: 'crashFxStr', type: 'range', min: 0.3, max: 1.6, step: 0.1, def: 1, unit: '×', apply: 'live', label: 'CRASH 연출 강도', desc: '파편 양 · 흔들림 · 히트스톱 길이.' },

  // ---------------- BODY (몸싸움 · 접촉 현장감) ----------------
  { tab: 'BODY', key: 'body', type: 'bool', def: true, apply: 'live', label: '몸싸움 충돌', desc: 'ON: CRASH 기준 미만의 접촉도 서로 밀치고 튕긴다 (통과하지 않음). 뒤에서 들이받으면 위로 타고 넘어가며 속도는 대부분 유지. OFF: 기존처럼 그냥 겹쳐 지나감.' },
  { tab: 'BODY', key: 'bodyPush', adv: true, type: 'range', min: 0, max: 1, step: 0.05, def: 0.5, unit: '', apply: 'live', label: '밀어내기 세기', desc: '접촉 순간 속도 차이를 얼마나 주고받는지. 높을수록 뒤차는 덜 빠르고 앞차는 밀려서 빨라진다.' },
  { tab: 'BODY', key: 'bodyLift', adv: true, type: 'range', min: 0, max: 1.5, step: 0.05, def: 1, unit: '', apply: 'live', label: '타고 넘기', desc: '뒤에서 들이받은 쪽이 위로 튀어 오르는 정도. 속도 차이가 클수록 높이 떠서 상대를 넘어간다.' },
  { tab: 'BODY', key: 'bodyKeep', adv: true, type: 'range', min: 0.6, max: 1, step: 0.01, def: 0.95, unit: '×', apply: 'live', label: '속도 유지율', desc: '한 번의 몸싸움으로 잃을 수 있는 진행 속도의 하한. 0.95 = 최대 5%만 감속 (속도감 보존).' },
  { tab: 'BODY', key: 'bodyFx', type: 'bool', def: true, apply: 'live', label: '접촉 연출', desc: '젤리 눌림 · 불꽃 · 둔탁한 소리 · 약한 흔들림(히트스톱 없음). 화면 밖 접촉은 무시.' },
  { tab: 'BODY', key: 'slip', type: 'bool', def: true, apply: 'live', label: '슬립스트림', desc: '바로 앞 경쟁자 뒤에 붙으면 공기저항이 줄어 따라붙기 쉬워진다 (모든 레이서 동일).' },
  { tab: 'BODY', key: 'slipStr', adv: true, type: 'range', min: 0, max: 0.6, step: 0.05, def: 0.25, unit: '', apply: 'live', label: '슬립스트림 세기', desc: '가장 가까이 붙었을 때 줄어드는 공기저항 비율.' },
  { tab: 'BODY', key: 'slipDist', adv: true, type: 'range', min: 4, max: 30, step: 1, def: 12, unit: 'm', apply: 'live', label: '슬립스트림 거리', desc: '이 거리 안에서 앞 경쟁자 뒤에 있으면 효과 (가까울수록 강함).' },
  { tab: 'BODY', key: 'nearMiss', type: 'bool', def: true, apply: 'live', label: '근접 통과 연출', desc: '플레이어가 아슬아슬하게 추월하거나 추월당할 때 바람 소리 · CLOSE! 표시.' },
  { tab: 'BODY', key: 'vibrate', type: 'bool', def: true, apply: 'live', label: '진동 (모바일)', desc: '플레이어가 부딪히거나 CRASH 할 때 짧게 진동. 지원하는 기기에서만 (iPhone 사파리는 미지원).' },

  // ---------------- TRACK ----------------
  { tab: 'TRACK', key: 'preset', type: 'select', options: ['MIXED', 'FLAT', 'HILLS', 'JUMP', 'CLASSIC'], def: 'MIXED', apply: 'restart', label: '지형 프리셋', desc: 'MIXED 전부 섞음 / FLAT 긴 평지·직선 / HILLS 언덕·경사 / JUMP 점프대·낙하 / CLASSIC 전시판 지형.' },
  { tab: 'TRACK', key: 'seedLock', type: 'bool', def: true, apply: 'restart', label: 'Seed 고정', desc: 'ON: 재시작해도 같은 지형 · 같은 AI 구성. OFF: 재시작마다 새 Seed.' },
  { tab: 'TRACK', key: 'seed', type: 'number', min: 0, max: 999999, def: 1201, apply: 'restart', label: '지형 Seed', desc: '같은 Seed + 같은 프리셋 = 같은 지형.' },

  // ---------------- SYSTEM ----------------
  { tab: 'RACE', key: 'finishFx', type: 'bool', def: true, apply: 'live', label: '결승선 연출', desc: '접근 구간 관중석 · 함성 · 심장박동 · 하늘 변화 · 생존 안내 · 통과 연출. OFF면 LAB 01 표시만.' },
  { tab: 'SYSTEM', key: 'hudDetail', type: 'bool', def: true, apply: 'live', label: 'HUD 상세 정보', desc: '앞뒤 경쟁자와의 속도차 · 점프 쿨다운 · 강화 상태 표시.' },
  { tab: 'SYSTEM', key: 'debug', type: 'bool', def: false, apply: 'live', label: '디버그 정보', desc: 'FPS · 판정 원 · AI별 역할/성향/현재 행동/대상/기억을 화면에 표시.' },
  { tab: 'SYSTEM', key: 'bgmTrack', type: 'select', options: ['ORIGINAL', 'NEON', 'POP', 'DRUM', 'FUNK'], def: 'ORIGINAL', apply: 'live', label: '배경음', desc: 'M 키로도 바꾼다. NEON 신스웨이브 · POP 귀여운 칩튠 · DRUM 긴박한 드럼앤베이스 · FUNK 그루브.' },
  { tab: 'SYSTEM', key: 'sfxRec', type: 'bool', def: true, apply: 'live', label: '새 효과음', desc: 'ElevenLabs SFX v3로 만든 효과음 12종. OFF면 예전 전자음. 게임 중에 바꿔 비교할 수 있다.' },
  { tab: 'SYSTEM', key: 'sound', type: 'bool', def: true, apply: 'live', label: '사운드', desc: '효과음과 배경음.' },
];

// ---------- 한 번에 적용하는 실험 프리셋 (기본값 + 차이만) ----------
const LAB_PRESETS = {
  BASELINE: { desc: '지난 LAB 01의 AI와 경쟁 환경', set: { aiModel: 'LAB01', roles: false, memory: false, roundRamp: false, finishFx: false, crashFxStr: 0.6, hybBoostKmh: 45 } },
  RACE: { desc: '새 주행 AI만. 역할·기억·난이도 변화 없음', set: { roles: false, memory: false, roundRamp: false } },
  PERSONALITY: { desc: '새 AI + 역할. 기억 없음', set: { memory: false, roundRamp: false } },
  FULL: { desc: '역할 · 기억 · 난이도 변화 · 연출 전부 (기본)', set: {} },
  BEGINNER: { desc: '처음 하는 사람용. 공격 적고 초반이 쉬움', set: { aiSkill: 0.35, aggr: 0.4, predict: 0.5, memStr: 0.5, aiMistake: 1.4, focusMax: 1, hiddenChance: 0.35, hybBoostKmh: 90, hybNormalKmh: 140 } },
  CHAOS: { desc: '공격 · 난입 · 도박 최대', set: { aggr: 2, riskMul: 1.8, lv1: 20, lv2: 40, lv3: 20, lv4: 20, roundRamp: false, focusMax: 3 } },
};
// ---------- 아이템 실험 프리셋: AI 아이템 설정과 큐브 주기만 바꾼다 (주행 · 경쟁 · 아이템 수치는 그대로) ----------
const ITEM_PRESETS = {
  'PLAYER ONLY': { desc: '나만 아이템을 쓴다', set: { aiCollect: false, aiUse: false, rankOdds: false, roleOdds: false } },
  BASIC: { desc: 'AI도 쓰지만 눈앞 상황만 본다. 고른 확률 · 역할 전략 없음', set: { rankOdds: false, roleOdds: false, itemRoles: false, itemCombo: 0 } },
  STRATEGY: { desc: '순위별 확률 · 역할 · 기억 · 조합 전부 (기본)', set: {} },
  BEGINNER: { desc: '처음 하는 사람용. AI의 공격과 조합이 적고 반응이 느리다', set: { itemAct: 0.7, itemAtk: 0.4, itemCombo: 0.3, itemReact: 1.6 } },
  CHAOS: { desc: '큐브 10초마다 + 마구 쓴다', set: { itemEarly: 0, cubeFirst: 4, cubeEvery: 10, itemAct: 1.8, itemAtk: 1.5, itemCombo: 1.5, itemFocus: 3 } },
};
const ITEM_PRESET_KEYS = [...CFG_SCHEMA.filter(s => s.ai).map(s => s.key), 'cubeFirst', 'cubeEvery'];
const PRESET_KEEP = ['sound', 'bgmTrack', 'sfxRec', 'hudDetail', 'debug', 'vibrate', 'seed', 'seedLock', 'preset', ...CFG_SCHEMA.filter(s => ['ITEM', 'BIOME', 'COIN'].includes(s.tab) || s.ctl).map(s => s.key)]; // 취향·지형·아이템·바이옴·코인 실험값은 프리셋이 건드리지 않는다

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
    // 실전에서는 규칙이 모두에게 같아야 하므로 소리 취향만 불러온다
    if (d && !LAB.DEV) d = Object.fromEntries(['sound', 'bgmTrack', 'vibrate'].filter(k => k in d).map(k => [k, d[k]]));
    Object.assign(CFG, this.sanitize(d));
  },
  save() { try { localStorage.setItem(CFG_KEY, JSON.stringify(CFG)); } catch (e) { /* storage blocked */ } },
  reset() { Object.assign(CFG, this.defaults()); this.save(); },
  set(key, v) { const o = Object.assign({}, CFG, { [key]: v }); Object.assign(CFG, this.sanitize(o)); this.save(); },
  resetItem(id) { for (const s of CFG_SCHEMA) if (s.item === id) CFG[s.key] = s.def; this.save(); },
  applyPreset(name) {
    const p = LAB_PRESETS[name]; if (!p) return false;
    const keep = {}; for (const k of PRESET_KEEP) keep[k] = CFG[k];
    Object.assign(CFG, this.defaults(), p.set, keep); this.save(); return true;
  },
  applyItemPreset(name) {
    const p = ITEM_PRESETS[name], d = this.defaults(); if (!p) return false;
    for (const k of ITEM_PRESET_KEYS) CFG[k] = k in p.set ? p.set[k] : d[k];
    this.save(); return true;
  },
  itemPresetName() {
    const d = this.defaults();
    for (const [n, p] of Object.entries(ITEM_PRESETS)) if (ITEM_PRESET_KEYS.every(k => CFG[k] === (k in p.set ? p.set[k] : d[k]))) return n;
    return 'CUSTOM';
  },
  presetName() {
    const d = this.defaults();
    for (const [n, p] of Object.entries(LAB_PRESETS)) { const w = Object.assign({}, d, p.set); if (CFG_SCHEMA.every(s => PRESET_KEEP.includes(s.key) || CFG[s.key] === w[s.key])) return n; }
    return 'CUSTOM';
  },
  slots() { try { return JSON.parse(localStorage.getItem(CFG_SLOTS_KEY) || '{}') || {}; } catch (e) { return {}; } },
  saveSlot(i) { const s = this.slots(); s[i] = { at: new Date().toISOString(), cfg: Object.assign({}, CFG) }; try { localStorage.setItem(CFG_SLOTS_KEY, JSON.stringify(s)); } catch (e) { /* */ } },
  loadSlot(i) { const s = this.slots()[i]; if (!s) return false; Object.assign(CFG, this.sanitize(s.cfg)); this.save(); return true; },
};
Config.load();
LAB.CFG = CFG; LAB.Config = Config; LAB.CFG_SCHEMA = CFG_SCHEMA; LAB.LAB_PRESETS = LAB_PRESETS; LAB.ITEM_PRESETS = ITEM_PRESETS;
