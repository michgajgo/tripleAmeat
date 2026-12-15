# tripleAmeat

TRIPLE A — 벨기에 스파 프랑코르샹 단일 코스 포뮬러 타임 트라이얼.

Node.js 22.12 이상에서 `npm ci` 후 `npm run dev`로 실행한다. `npm run build`로 정적 사이트를 만든다. WebGL 2가 필요하다.

## 주행

- 타이어 선택(숫자 1~5 또는 화면 버튼) 후 가속하면 계측선 앞 스타팅 그리드에서 출발한다. 마른 노면 접지력, 마모율, 구름 저항이 타이어마다 다르다. 게임의 피트 제한속도는 100km/h다.
- 피트 요청 버튼, B 또는 LB로 피트 진입 예약·취소. 마지막 시케인에서 가속을 유지하면 차가 피트레인으로 진입해 정차한다. 타이어를 다시 고르면 마모가 초기화된다. 정차 시간은 해당 랩에 포함된다.
- 방향키 또는 WASD로 가속·제동·조향, C로 시점 변경, Esc/P로 일시 정지. 터치 패드 및 표준 게임패드 지원. 기본 후방 시점, 화면 좌우에 랩타임과 속도 표시.
- E 또는 RB로 DRS를 조작한다. 타임 트라이얼이므로 앞차와의 간격 조건은 없다. 지정 구간에서 가속 중 사용 가능하며 가속 해제·제동·구간 이탈에 자동으로 닫힌다.
- 2ms 고정 간격 차량 계산과 디스플레이에 맞춘 렌더링을 분리한다. 프레임마다 누적된 시간만큼 물리를 계산한다. 기기별 실제 FPS는 설정에서 확인할 수 있다. 120fps를 보장하지 않는다.
- 일반 주행은 수동 조향이다. 방향키를 놓으면 앞바퀴가 풀리고 주행 방향이 유지된다. 미세 조향은 짧은 입력의 민감도만 낮춘다. 코너 제동 보조는 기본으로 꺼져 있다. 요청한 피트 방문 중에는 전용 경로를 이용하며, 속도 제한이 끝나면 직접 합류한다.
- 속도계 위 미니맵은 진행 방향에 맞춰 주변 코스와 계측선을 보여 준다. 터치 페달과 조향을 동시에 누르거나 한쪽 버튼에서 다른 쪽으로 밀어 전환할 수 있다.
- 최고 기록 및 설정은 브라우저 로컬 저장소에만 보관한다. 지원 기기에서 조향 한계, 노면 및 변속에 따라 진동한다.
- 콕핏에는 별도의 합성 전경과 회전하는 핸들 및 실시간 계기판이 표시된다. 후방 추적 시에는 3D 차량을 사용한다. 주행음은 Web Audio로 합성한다.

## 자료

- [Formula 1 Belgium](https://www.formula1.com/en/racing/2025/belgium/circuit) — 명목 길이 7.004km. 도로 폭, 건물과 식생은 재구성했다.
- [FIA 2025 벨기에 GP 서킷 지도와 피트 레인](https://www.fia.com/system/files/decision-document/2025_belgian_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exits_quarantine_zone_and_red_zones.pdf) — 4번 코너 305m, 19번 코너 30m 이후 DRS 활성화. 종료 지점은 실차가 닫은 위치를 참고했다. 좌표 투영 및 보간 오차가 있다.
- [OpenF1](https://openf1.org/) 2025년 스파 예선 [세션 9935](https://api.openf1.org/v1/laps?session_key=9935&driver_number=4), 16랩 [위치](https://api.openf1.org/v1/location?session_key=9935&driver_number=4)와 [속도](https://api.openf1.org/v1/car_data?session_key=9935&driver_number=4). 좌표 정렬 후 코스에 투영한 고도와 속도의 평활화 근사값을 사용한다. 실제 차량과 같은 기록을 보장하지 않는다.
- [Tomislav Bacinger, f1-circuits](https://github.com/bacinger/f1-circuits/blob/master/circuits/be-1925.geojson) — 벨기에 좌표를 미터 단위로 투영하고 보간. [MIT](public/circuit-license.txt).
- [Poly Haven](https://polyhaven.com/) CC0: aerial_asphalt_01, grass_ground, gravelly_sand, fir_tree_01의 가지 텍스처, autumn_road, kloofendal_48d_partly_cloudy_puresky. 숲은 가지를 절차적으로 배열하여 제작했다.
- 피트박스와 차량은 주행 장면과 이어진 3D 모델이다. 콕핏 전경은 생성 이미지를 가공해 제작했다. 비공식 독립 게임이다.
