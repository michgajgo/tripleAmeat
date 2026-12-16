# tripleAmeat

TRIPLE A — 벨기에 스파 프랑코르샹 단일 코스 포뮬러 타임 트라이얼.

Node.js 22.12 이상에서 `npm ci` 후 `npm run dev`로 실행한다. `npm test`로 주행과 피트, 계측 규칙을 검증하고 `npm run build`로 정적 사이트를 만든다. WebGL 2가 필요하다.

## 주행

- 처음 열거나 다시 시작하면 미디엄을 장착한 채 계측선 앞 그리드에 선다. 가속하면 바로 출발한다. 엔진음은 움직일 때만 난다.
- 피트 버튼은 없다. 타이어를 바꾸려면 마지막 시케인에서 오른쪽 피트레인으로 직접 들어가 오른쪽 노란 팀 박스 안에 정차한다. 박스 안에서 멈추면 타이어 선택 화면이 열리고, 숫자 1~5 또는 게임패드 좌우와 A로 고른다. 마모는 초기화되고 정차 시간은 해당 랩에 포함된다. 피트 제한속도는 100km/h다.
- 코너 진입 속도는 자동으로 줄어든다. 조향과 추가 제동은 직접 한다.
- 방향키 또는 WASD로 가속·제동·조향, C로 시점 변경, Esc/P로 일시 정지. 터치 패드 및 표준 게임패드 지원. 기본은 헤일로를 올려다보는 낮은 3D 콕핏 시점이며, 화면 좌우에 랩타임과 속도를 표시한다.
- 정지한 상태에서 제동(↓, S, LT)을 0.45초 이상 누르면 후진한다. 다시 가속하면 정차 후 전진 기어로 전환한다. 피트와 합류 중에는 후진하지 않는다. 랩은 순방향으로 한 바퀴를 완주한 후에만 추가된다.
- E 또는 RB로 DRS를 조작한다. 타임 트라이얼이므로 앞차와의 간격 조건은 없다. 지정 구간에서 가속 중 사용 가능하며 가속 해제·제동·구간 이탈에 자동으로 닫힌다.
- 2ms 고정 간격 차량 계산과 디스플레이에 맞춘 렌더링을 분리한다. 프레임마다 누적된 시간만큼 물리를 계산한다. 기기별 실제 FPS는 설정에서 확인할 수 있다. 120fps를 보장하지 않는다.
- 추천 경로는 서킷 폭 안에서 여러 거리 단위로 곡률 변화를 줄여 근사한다. 접지력과 코너별 속도, 제동 거리에 따라 가속은 초록, 감속 준비는 노랑, 제동은 빨간 화살표로 표시한다.
- 추천선은 표시 전용이다. 조향은 운전자가 직접 하고, 코너 전 감속만 자동으로 한다. 일시 정지 > 설정에서 추천선을 끌 수 있다. 가속을 유지하면 긴 직선에서 DRS 없이 약 시속 350km에 도달한다.
- 속도계 위 미니맵은 진행 방향에 맞춰 주변 코스와 계측선을 보여 준다. 터치 페달과 조향을 동시에 누르거나 한쪽 버튼에서 다른 쪽으로 밀어 전환할 수 있다.
- 최고 기록 및 설정은 브라우저 로컬 저장소에만 보관한다. 지원 기기에서 노면, 연석, 제동, 미끄러짐과 변속에 따라 진동한다.
- 콕핏 안의 차체, 헤일로, 핸들, 장갑과 팔을 3D로 모델링했다. 바퀴는 두 시점에서 같은 회전과 조향을 사용한다. 계기판 수치는 핸들에 부착된 화면에서 갱신한다. 주행음은 회전수, 부하, 변속 및 노면 상태에 맞춰 Web Audio로 합성한다.

## 자료

- [Formula 1 Belgium](https://www.formula1.com/en/racing/2025/belgium/circuit) — 명목 길이 7.004km. 도로 폭, 건물과 식생은 재구성했다.
- [FIA 2025 벨기에 GP 서킷 지도와 피트 레인](https://www.fia.com/system/files/decision-document/2025_belgian_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exits_quarantine_zone_and_red_zones.pdf) — 4번 코너 305m, 19번 코너 30m 이후 DRS 활성화. 종료 지점은 실차가 닫은 위치를 참고했다. 좌표 투영 및 보간 오차가 있다.
- [OpenF1](https://openf1.org/) 2025년 스파 예선 [세션 9935](https://api.openf1.org/v1/laps?session_key=9935&driver_number=4), 16랩 [위치](https://api.openf1.org/v1/location?session_key=9935&driver_number=4)와 [속도](https://api.openf1.org/v1/car_data?session_key=9935&driver_number=4). 좌표 정렬 후 코스에 투영한 고도와 속도의 평활화 근사값을 사용한다. 실제 차량과 같은 기록을 보장하지 않는다.
- [Tomislav Bacinger, f1-circuits](https://github.com/bacinger/f1-circuits/blob/master/circuits/be-1925.geojson) — 벨기에 좌표를 미터 단위로 투영하고 보간. [MIT](public/circuit-license.txt).
- [Poly Haven](https://polyhaven.com/) CC0: aerial_asphalt_01, grass_ground, gravelly_sand, fir_tree_01의 가지 텍스처, autumn_road, kloofendal_48d_partly_cloudy_puresky. 숲은 가지를 절차적으로 배열하여 제작했다.
- 비공식 독립 게임이다. 피트박스와 차량은 주행 장면과 이어진 자체 제작 3D 모델이고, 서킷의 광고는 게임용으로 디자인한 가상 광고다.
