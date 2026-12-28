# TRIPLE A · Unity 오프라인 타임 트라이얼

Unity 6000.7.1f1 LTS와 URP로 만든 1랩 주행 프로젝트입니다. 모나코에서 출발해 코스별 최고 기록을 이 기기에 저장합니다. 웹판과 도로·펜스·건물·식생 좌표를 공유합니다. 운전 모델, 차량과 셰이더는 Unity용으로 단순화했습니다. AI, 멀티플레이와 피트 정비는 [웹판](https://michgajgo.github.io/tripleAmeat/?circuit=monaco)에서 사용할 수 있습니다.

## 실행

Unity Hub에서 이 폴더를 열고 패키지가 준비되면 `Assets/Scenes/SampleScene.unity`를 열어 재생합니다. 첫 장면이 시작될 때 `CircuitTrial`이 트랙과 차량을 불러옵니다. Input System으로 키보드를 읽습니다. 에디터 메뉴의 **TRIPLE A → Build Linux time trial**에서 Linux x86-64 빌드를 만들 수 있습니다. 빌드한 폴더에서는 `./TripleAmeat.x86_64`를 실행합니다.

| 키 | 동작 |
| --- | --- |
| W·S 또는 위·아래 | 가속·제동 |
| E 길게 누르기 | 마른 노면의 지정 구간에서 DRS 작동. 제동 시 해제 |
| 왼쪽 Shift와 가속 | 3 MJ 배터리 사용. R로 주행을 재시작하면 충전 |
| A·D 또는 좌·우 | 조향 |
| 1–5 | 스파, 모나코, 야스 마리나, 스즈카, 실버스톤 |
| C | 추적 → 차체 위 온보드 → 운전석 콕핏 순으로 전환 |
| V | 마른 노면과 젖은 노면 전환 |
| T · Y | 시간대 순환 · 임의 선택 |
| H | 계측 정보 켜기와 끄기 |
| R · Esc | 현재 랩 다시 시작 · 실행 파일 종료 |

전진 최고속도는 평소 378km/h, DRS 사용 시 384km/h, DRS와 배터리를 함께 사용하면 388km/h입니다. 배터리만 쓰면 가속력이 증가합니다. 코너에서는 자동 제동이 우선합니다.

콕핏에서 속도, 추정 기어, 랩 경과 시간과 변속 표시를 볼 수 있습니다. 기어와 변속등은 타임 트라이얼의 속도를 기준으로 계산합니다. 속도에 맞춰 시야가 변하고 제동과 코너에 맞춰 시점과 팔이 움직입니다. 다섯 코스가 같은 관중 이미지와 2K 노면 질감을 사용합니다.

## 지도와 재생성

저장소 루트에서 `npm ci` 후 `node tools/export-unity.mjs`를 실행하면 중심선·섹터·간이 지형이 갱신됩니다. `node tools/export-scenery.mjs monaco`로 상세 3D 지형을 내보냅니다. 코스 ID는 `spa`, `monaco`, `yas`, `suzuka`, `silverstone` 중 하나입니다. 불러올 때 현재 코스의 압축 메시만 풀고 교체 시 해제합니다. 상세 데이터가 빠진 코스는 간이 지형을 사용합니다.

장갑의 원본 형상이나 관절을 수정한 경우 저장소 루트에서 Blender 4.3.2의 `blender -b -t 2 -P tools/glove.py`로 `art/glove.bin`을 다시 만듭니다.

운전석을 다시 내보내려면 전체 웹 저장소에서 Chromium과 Python Playwright를 준비하고 `npm run dev -- --port 5309`를 실행합니다. 별도 터미널에서 `python3 tools/bake-cockpit.py http://127.0.0.1:5309`를 실행하면 장갑과 운전대의 조향 자세 17개, 메시와 질감을 `Assets/Resources/Driver.bytes`로 묶습니다. 완성된 프로젝트에는 이 파일이 포함돼 있습니다.

- [Poly Haven](https://polyhaven.com/)의 CC0 표면 자료 5종과 가상 관중 16명을 그린 이미지로 관람석과 트랙을 구성했습니다.
- [Tomislav Bacinger의 f1-circuits](https://github.com/bacinger/f1-circuits) 좌표를 사용했습니다. [MIT 고지](CircuitLicense.txt)
- © [OpenStreetMap 기여자](https://www.openstreetmap.org/copyright). 건물과 식생은 ODbL 1.0으로 제공되는 [건물 데이터](https://github.com/michgajgo/tripleAmeat/tree/main/buildings)와 [식생 데이터](https://github.com/michgajgo/tripleAmeat/tree/main/nature)를 가공했습니다.
- 나무 높이는 Meta와 WRI 2024 [CHM](https://registry.opendata.aws/dataforgood-fb-forests/)의 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 자료에서 추정했습니다. 원본 영상 © 2016 Maxar.
- [OpenF1](https://openf1.org/) 예선 주행 좌표와 구간 기록을 중심선에 맞췄습니다. 섹터 경계, 고도, 건물과 식재는 근사치입니다. 세션 번호와 재현 기준은 [저장소 문서](https://github.com/michgajgo/tripleAmeat/blob/main/README.md)에 있습니다.
- [Pretendard SemiBold 라이선스](Pretendard.txt)와 [웹판 제작 자료](https://github.com/michgajgo/tripleAmeat/blob/main/CREDITS.md)를 확인할 수 있습니다.
