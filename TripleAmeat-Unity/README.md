# TRIPLE A · Unity 오프라인 타임 트라이얼

Unity 6000.7.1f1 LTS와 URP로 만든 1랩 주행 프로젝트입니다. 모나코에서 출발해 코스별 최고 기록을 이 기기에 저장합니다. 웹판과 도로·펜스·건물·식생 좌표를 공유합니다. 운전 모델, 차량과 셰이더는 Unity용으로 단순화했습니다. AI, 멀티플레이, 피트 정비, 장갑과 운전대가 보이는 콕핏은 [웹판](https://michgajgo.github.io/tripleAmeat/?circuit=monaco)에서 사용할 수 있습니다.

## 실행

Unity Hub에서 이 폴더를 열고 패키지가 준비되면 `Assets/Scenes/SampleScene.unity`를 열어 재생합니다. 첫 장면이 시작될 때 `CircuitTrial`이 트랙과 차량을 불러옵니다. Input System으로 키보드를 읽습니다. 에디터 메뉴의 **TRIPLE A → Build Linux time trial**에서 Linux x86-64 빌드를 만들 수 있습니다. 빌드한 폴더에서는 `./TripleAmeat.x86_64`를 실행합니다.

| 키 | 동작 |
| --- | --- |
| W·S 또는 위·아래 | 가속·제동 |
| A·D 또는 좌·우 | 조향 |
| 1–5 | 스파, 모나코, 야스 마리나, 스즈카, 실버스톤 |
| C | 추적 카메라와 온보드 전환 |
| V | 마른 노면과 젖은 노면 전환 |
| T · Y | 시간대 순환 · 임의 선택 |
| H | 계측 정보 켜기와 끄기 |
| R · Esc | 현재 랩 다시 시작 · 실행 파일 종료 |

## 지도와 재생성

저장소 루트에서 `npm ci` 후 `node tools/export-unity.mjs`를 실행하면 중심선·섹터·간이 지형이 갱신됩니다. `node tools/export-scenery.mjs monaco`로 상세 3D 지형을 내보냅니다. 코스 ID는 `spa`, `monaco`, `yas`, `suzuka`, `silverstone` 중 하나입니다. 불러올 때 현재 코스의 압축 메시만 풀고 교체 시 해제합니다. 상세 데이터가 빠진 코스는 간이 지형을 사용합니다.

- [Tomislav Bacinger의 f1-circuits](https://github.com/bacinger/f1-circuits) 좌표를 사용했습니다. [MIT 고지](CircuitLicense.txt)
- © [OpenStreetMap 기여자](https://www.openstreetmap.org/copyright). 건물과 식생은 ODbL 1.0으로 제공되는 [건물 데이터](https://github.com/michgajgo/tripleAmeat/tree/main/buildings)와 [식생 데이터](https://github.com/michgajgo/tripleAmeat/tree/main/nature)를 가공했습니다.
- 나무 높이는 Meta와 WRI 2024 [CHM](https://registry.opendata.aws/dataforgood-fb-forests/)의 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 자료에서 추정했습니다. 원본 영상 © 2016 Maxar.
- [OpenF1](https://openf1.org/) 예선 주행 좌표와 구간 기록을 중심선에 맞췄습니다. 섹터 경계, 고도, 건물과 식재는 근사치입니다. 세션 번호와 재현 기준은 [저장소 문서](https://github.com/michgajgo/tripleAmeat/blob/main/README.md)에 있습니다.
- [Pretendard SemiBold 라이선스](Pretendard.txt)와 [웹판 제작 자료](https://github.com/michgajgo/tripleAmeat/blob/main/CREDITS.md)를 확인할 수 있습니다.
