# tripleAmeat

TRIPLE A — 스파 프랑코르샹, 모나코, 야스 마리나 세 코스의 포뮬러 타임 트라이얼. 일시 정지 또는 설정에서 맵을 바꾸며 마지막 코스와 코스별 최고 기록은 같은 브라우저에 남는다.

Node.js 22.12 이상에서 `npm ci` 후 `npm run dev`로 실행한다. `npm test`로 주행과 피트, 계측 규칙을 검증하고 `npm run build`로 정적 사이트를 만든다. WebGL 2가 필요하다.

## 주행

- 처음 열거나 다시 시작하면 미디엄을 장착한 채 계측선 앞 그리드에 선다. 첫 화면이 준비된 뒤 빨간 신호등이 1초 간격으로 다섯 열 켜진다. 5초에 초록불로 바뀌고 10초에 꺼진다. 가속을 미리 누르면 초록불과 동시에 출발한다. 엔진음은 움직일 때만 난다.
- 피트 버튼은 없다. 주행 중 화면 위의 타이어 표시를 누르면 버튼 오른쪽에 타이어 문자 표시만 나오고 눌러서 즉시 바꿀 수 있다. 마지막 시케인에서 오른쪽 피트레인으로 직접 들어가 오른쪽 노란 팀 박스 안에 정차해도 타이어 선택 화면이 열리며, 숫자 1~5 또는 게임패드 좌우와 A로 고른다. 교체하면 마모는 초기화되고 피트 정차 시간은 해당 랩에 포함된다. 피트 제한속도는 100km/h다.
- 코너 진입 속도는 자동으로 줄어든다. 조향과 추가 제동은 직접 한다.
- 방향키 또는 WASD로 가속·제동·조향, C로 시점 변경, Esc/P로 일시 정지. 기본은 콕핏이며, 설정에서 T캠·프론트 노즈·후방 추적을 고른다. 화면 좌우에 랩타임과 속도를 표시한다.
- 터치 조작은 왼쪽 좌우 조향 버튼과 오른쪽 가속·제동 페달만 사용한다. 표준 게임패드도 지원하며 컨트롤러 민감도(0.50~2.00배)를 설정할 수 있다.
- 시각은 20분 주기로 흐르고 날씨는 3~5분마다 바뀐다. 오른쪽 위 시각과 날씨를 눌러 바로 바꾸며, 설정에서 시간(낮 12:00)과 날씨(맑음)를 고정하거나 고정을 풀어 현재 상태부터 흐름을 다시 이어 간다.
- 조명 간격은 스파 52m, 모나코 32m, 야스 40m다. 밤이나 비가 오면 넓은 빛 풀이 겹치고 젖은 노면에 하늘·조명 반사와 웅덩이, 파문이 맺힌다. 자동·고화질에서는 원거리 조명과 주변 경관, 외부 시점의 차체와 후미등도 비친다. 성능 우선에서는 반사를 간소화한다.
- 정지한 상태에서 제동(↓, S, LT)을 0.45초 이상 누르면 후진한다. 다시 가속하면 정차 후 전진 기어로 전환한다. 피트와 합류 중에는 후진하지 않는다. 랩은 순방향으로 한 바퀴를 완주한 후에만 추가된다.
- E 또는 RB로 DRS를 조작한다. 타임 트라이얼이므로 앞차와의 간격 조건은 없다. 지정 구간에서 가속 중 사용 가능하며 가속 해제·제동·구간 이탈에 자동으로 닫힌다.
- 2ms 고정 간격 차량 계산과 디스플레이에 맞춘 렌더링을 분리한다. 프레임마다 누적된 시간만큼 물리를 계산한다. 기기별 실제 FPS는 설정에서 확인할 수 있다. 120fps를 보장하지 않는다.
- 추천 경로는 서킷 폭 안에서 여러 거리 단위로 곡률 변화를 줄여 근사한다. 접지력과 코너별 속도, 제동 거리에 따라 가속은 초록, 감속 준비는 노랑, 제동은 빨간 화살표로 표시한다.
- 추천선은 표시 전용이다. 조향은 운전자가 직접 하고, 코너 전 감속만 자동으로 한다. 일시 정지 > 설정에서 추천선을 끌 수 있다. 가속을 유지하면 긴 직선에서 DRS 없이 약 시속 350km에 도달한다.
- 속도계 위 미니맵은 진행 방향에 맞춰 주변 코스와 계측선을 보여 준다. 터치 페달과 조향을 동시에 누르거나 한쪽 버튼에서 다른 쪽으로 밀어 전환할 수 있다. 서킷은 편측 0.6m 넓혔고 피트·연석·배리어도 같은 폭을 따른다.
- 설정의 멀티플레이에서 6자리 코드로 최대 8명이 함께 달린다. 같은 Wi-Fi일 필요가 없고 인터넷 연결은 필요하다. 손님은 방장의 코스로 이동한다. 방장이 시간·날씨와 출발을 정하고, 다른 차는 충돌하지 않는 고스트로 보인다.
- 공인 IP 조회 없이 PeerJS Cloud로 직접 연결을 시도하고, 직접 연결이 어려우면 EMQX 또는 HiveMQ 공개 MQTT 중계를 이용한다. 중계 메시지는 코드로 파생한 키로 암호화하고 보관 메시지를 사용하지 않는다. 코드는 친구끼리만 공유한다. 공개 중계의 가용성·지연 시간은 보장되지 않는다. 방장이 나가면 방을 닫는다.
- 가속·제동 시 차체가 기울고, 연석을 넘으면 서스펜션이 움직인다. 노면 수분과 속도에 따라 타이어 접지력, 제동과 추천 속도가 달라진다. 젖어 가는 길에서는 인터미디어트, 물이 많이 고인 길에서는 웨트가 유리하다. 자동 품질은 주행 중 해상도와 시야 거리, 그림자와 반사 갱신 빈도를 조정한다.
- 최고 기록 및 설정은 브라우저 로컬 저장소에만 보관한다. 지원 기기에서 노면, 연석, 제동, 미끄러짐과 변속에 따라 진동한다.
- IMG_4063을 참고한 검은 상부, 흰색·청록색 차체, 노란 장갑, 회전하는 앞바퀴가 보인다. 가속하면 카메라가 약간 뒤로 밀리고 가속을 풀면 제자리로 복귀한다. 동작 줄이기를 켜면 이 효과가 꺼진다.

## 자료

- [야스 마리나 좌표 · Tomislav Bacinger, f1-circuits](https://github.com/bacinger/f1-circuits/blob/master/circuits/ae-2009.geojson) — 미터 단위 투영·기준점 이동. [MIT](public/circuit-license.txt). [FIA 2025 야스 마리나 지도](https://www.fia.com/system/files/decision-document/2025_yas_marina_event_-_circuit_map_-_yas_marina_2025.pdf) 기준 5.281km, 5번 코너 260m 이후와 7번 코너 165m 이후에 DRS를 활성화한다. 코너 위치, DRS 종료, 고도, 마리나, 관중석과 호텔은 게임용 근사치다.

- [Formula 1 Belgium](https://www.formula1.com/en/racing/2025/belgium/circuit) — 명목 길이 7.004km. 도로 폭, 건물과 식생은 재구성했다.
- [FIA 2025 벨기에 GP 서킷 지도와 피트 레인](https://www.fia.com/system/files/decision-document/2025_belgian_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exits_quarantine_zone_and_red_zones.pdf) — 4번 코너 305m, 19번 코너 30m 이후 DRS 활성화. 종료 지점은 실차가 닫은 위치를 참고했다. 좌표 투영 및 보간 오차가 있다.
- [OpenF1](https://openf1.org/) 2025년 스파 예선 [세션 9935](https://api.openf1.org/v1/laps?session_key=9935&driver_number=4), 16랩 [위치](https://api.openf1.org/v1/location?session_key=9935&driver_number=4)와 [속도](https://api.openf1.org/v1/car_data?session_key=9935&driver_number=4). 좌표 정렬 후 코스에 투영한 고도와 속도의 평활화 근사값을 사용한다. 실제 차량과 같은 기록을 보장하지 않는다.
- [모나코 좌표 · Tomislav Bacinger, f1-circuits](https://github.com/bacinger/f1-circuits/blob/master/circuits/mc-1929.geojson) — 투영·출발점 이동. [MIT](public/circuit-license.txt). 2025 FIA 모나코 서킷 지도 기준 3.337km, 마지막 코너 18m 뒤 DRS. 고도, 건물과 항구 등은 직접 근사했다.
- [Tomislav Bacinger, f1-circuits](https://github.com/bacinger/f1-circuits/blob/master/circuits/be-1925.geojson) — 벨기에 좌표를 미터 단위로 투영하고 보간. [MIT](public/circuit-license.txt).
- [Poly Haven](https://polyhaven.com/) CC0: aerial_asphalt_01, grass_ground, gravelly_sand, fir_tree_01의 가지 텍스처, autumn_road, kloofendal_48d_partly_cloudy_puresky. 숲은 가지를 절차적으로 배열하여 제작했다.
- [Poly Haven](https://polyhaven.com/) CC0 추가 자료: derelict_airfield_02, simons_town_harbour, small_harbour_morning 파노라마를 스파, 모나코, 야스 마리나 분위기에 맞게 각각 사용했다. 실제 서킷 현장 사진은 아니다. asphalt_track 표면 방향·거칠기, asphalt_pit_lane, concrete_wall_004를 노면과 건물용으로 가공했다.
- 비공식 독립 게임이다. 피트박스와 차량은 주행 장면과 이어진 자체 제작 3D 모델이고, 서킷의 광고는 게임용으로 디자인한 가상 광고다.
