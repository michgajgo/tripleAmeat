# tripleAmeat

TRIPLE A — 벨기에 스파 프랑코르샹 단일 코스 포뮬러 타임 트라이얼.

Node.js 22.12 이상에서 `npm ci` 후 `npm run dev`로 실행한다. `npm run build`로 정적 사이트를 만든다. WebGL 2가 필요하다.

## 주행

- 방향키 또는 WASD로 가속·제동·조향, C로 시점 변경, Esc/P로 일시 정지. 터치 패드 및 표준 게임패드 지원.
- 2ms 고정 간격 차량 계산과 디스플레이에 맞춘 렌더링을 분리한다. 프레임마다 누적된 시간만큼 물리를 계산한다. 기기별 실제 FPS는 설정에서 확인할 수 있다. 120fps를 보장하지 않는다.
- 기본 보조는 코스 진행 방향과 코너 속도에 맞춰 조향·제동을 돕는다. 보조를 꺼도 코스 진행 방향을 기준으로 하는 아케이드 방식이다.
- 최고 기록 및 설정은 브라우저 로컬 저장소에만 보관한다. 지원 기기에서 조향 한계, 노면 및 변속에 따라 진동한다.
- 콕핏에는 별도의 합성 전경과 회전하는 핸들 및 실시간 계기판이 표시된다. 후방 추적 시에는 3D 차량을 사용한다. 주행음은 Web Audio로 합성한다.

## 자료

- [Formula 1 Belgium](https://www.formula1.com/en/racing/2025/belgium/circuit) — 명목 길이 7.004km. 정밀 측량 시뮬레이션이 아니며 고저차, 건물, 도로 폭, 식생은 재구성했다.
- [Tomislav Bacinger, f1-circuits](https://github.com/bacinger/f1-circuits/blob/master/circuits/be-1925.geojson) — 벨기에 좌표를 미터 단위로 투영하고 보간. [MIT](public/circuit-license.txt).
- [Poly Haven](https://polyhaven.com/) CC0: aerial_asphalt_01, grass_ground, gravelly_sand, fir_tree_01의 가지 텍스처, kloofendal_48d_partly_cloudy_puresky. 숲은 가지를 절차적으로 배열하여 제작했다.
- 메뉴 그림 및 콕핏 전경은 생성 이미지로 제작했다. 비공식 독립 게임이다.
