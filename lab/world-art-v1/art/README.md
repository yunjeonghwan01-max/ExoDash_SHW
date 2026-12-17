# ExoDASH World Art V1

게임에는 renderer.js만 복사합니다. 스크립트가 window.ExoWorldArt를 등록합니다. 전체 통합 예시와 권장 트랙 배색은 [ART_HANDOFF.md](../ART_HANDOFF.md)에 있습니다.

## World Art Studio

압축을 풀고 preview/index.html을 Chrome에서 여세요. 서버나 라이브러리 설치가 필요 없습니다.

| 조작 | 동작 |
|---|---|
| 1 ~ 6 또는 장면 버튼 | ORIGINAL, CITY, SPACE, VOLCANO, SKY, ICE |
| Space 또는 재생 버튼 | 정지와 재생 |
| 속도 슬라이더 | 0.1 ~ 3배속 |
| R 또는 주행 보기 | 예시 트랙, 구체와 전경 효과 전환 |
| H 또는 배경 터치 | 패널과 FPS 숨기기 및 복원 |
| F | 지원 브라우저에서 전체 화면 |
| 품질 선택 | HIGH, MEDIUM, LOW |

SPACE에서 LOW, NORMAL, HIGH를 비교하세요. SKY의 고도 슬라이더는 자동 재생 중에도 수동으로 바꿀 수 있습니다. 상승 · 하강 버튼은 지상에서 시작해 정상에 잠시 머물렀다가 지상으로 돌아옵니다. 주행 보기를 켜면 경사도 함께 바뀝니다.

아트와 스튜디오는 네트워크 요청이나 이미지 파일 없이 동작합니다. 스튜디오의 분홍 구체는 시인성 확인용이며 실제 게임 물리를 사용하지 않습니다.
