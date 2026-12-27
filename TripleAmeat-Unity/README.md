# TRIPLE A · Unity 오프라인 주행 시제품

Unity 6000.7.1f1용 소스입니다. 기존 웹 게임과 독립적으로 한 랩을 달리며 기록을 측정합니다. 웹 게임의 멀티플레이, AI, 날씨, 상세 건물과 피트 시뮬레이션은 이 시제품에 포함되지 않습니다.

Unity Hub에서 이 폴더를 프로젝트로 열고 빈 3D 장면에서 재생하면 `CircuitTrial`이 자동으로 차와 트랙을 만듭니다. 기본 렌더 파이프라인과 기존 Input Manager를 사용합니다. 클라우드 서비스와 분석 기능은 연결하지 않았습니다.

| 키 | 동작 |
| --- | --- |
| W·S 또는 위·아래 | 가속·제동 |
| A·D 또는 좌·우 | 조향 |
| 1–5 | 스파, 모나코, 야스 마리나, 스즈카, 실버스톤 |
| C | 추적 카메라와 온보드 카메라 전환 |
| R | 현재 랩 다시 시작 |

코스별 최고 기록을 기기에 보관합니다. 코스 좌표는 [Tomislav Bacinger의 f1-circuits](https://github.com/bacinger/f1-circuits)와 웹판의 고도 및 보정 데이터를 사용합니다. [MIT 고지](CircuitLicense.txt)를 포함합니다.

저장소 루트에서 `node tools/export-unity.mjs`로 주행 경로를 갱신하고 `blender -b art/formula-apex.blend --python-exit-code 1 --python TripleAmeat-Native/Tools/Blender/export_formula_fbx.py`로 FBX를 다시 만듭니다. Blender에서 FBX 재가져오기를 확인했습니다. 이 환경에서는 Unity 에디터를 설치할 공간이 부족해 에디터 컴파일 및 재생은 검증하지 못했습니다.
