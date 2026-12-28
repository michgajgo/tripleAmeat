# TRIPLE A · PC판 이식용 검증 도구

게임은 [현재 웹판](https://michgajgo.github.io/tripleAmeat/)에서 실행한다. 이 폴더에는 게임과 별도로 실행하는 C++20 계산, 코스 변환기, 3D 제작 도구와 측정 자료 판정기가 있다. GitHub Pages에는 이 폴더를 업로드하지 않는다. [이식 설계](../docs/AUDIT_AND_MIGRATION.md)의 UE 5 프로젝트 구성은 설계 단계다. `Config/DefaultEngine.ini`는 설정 후보이며 `.uproject`, 패키징한 PC 게임, DLSS 연동이나 하드웨어 성능 측정 결과가 아니다.

[UE5 운전석 컴포넌트](Plugins/TripleOnboard/)에는 시야각·가속·제동·코너 반응과 최고속도 제한을 계산하는 Blueprint 노드가 있다. 실제 Unreal Editor 빌드는 별도로 필요하다.

## 재현 방법

저장소에서 `npm ci`를 마친 뒤 `TripleAmeat-Native` 폴더에서 실행한다. 코스 변환기만 상위 저장소의 웹판 데이터와 모듈을 읽는다.

```sh
mkdir -p Generated
node Tools/Import/export_tracks.mjs Generated/Tracks
g++ -std=c++20 -O2 -Wall -Wextra -Werror -ISource/TripleVehiclePhysics/Public Tests/Physics/OffTrackPhysicsTests.cpp -o Generated/physics
./Generated/physics
g++ -std=c++20 -O2 -Wall -Wextra -Werror -ISource/TripleRendering/Public -ISource/TripleWeather/Public Tests/Rendering/RuntimeTests.cpp -o Generated/runtime
./Generated/runtime
g++ -std=c++20 -O2 -Wall -Wextra -Werror -IPlugins/TripleOnboard/Source/TripleOnboard/Public Tests/Rendering/OnboardTests.cpp -o Generated/onboard
./Generated/onboard
```

변환기는 매 1m에서 중심선·양쪽 경계의 `100 × (−z, x, y)` 좌표(cm), 경사, DRS와 입체교차로, 세 점의 강수 노출 비율을 기록한다. 계측선과 출발 위치, 피트, DRS 경계는 별도 JSON에 있다. `pitEntry`, `pitBox`, `timingLine`은 코스를 따른 거리다. 스파·모나코·야스 마리나·스즈카·실버스톤 총 27,320개 지점의 최대 반올림 오차는 0.863mm였다. 이는 원본 코스의 측량 정확도가 아니다. [원본 좌표 고지](../public/circuit-license.txt).

`*-pit.csv`는 피트 경로를 진입 지점부터 합류 지점까지 순서대로 나열한다. 계측 기준 거리와 별도로 경로 시작 기준 거리, 도로와의 높이 차이, 강우 노출, 속도 제한 여부를 기록한다. `*-landmarks.json`은 웹 지형과 같은 좌표에서 추출한 미터 단위 Z축 위쪽의 면 목록이다. 모나코는 터널 팬을 포함한다.

다섯 코스의 랜드마크를 변환한 뒤 다시 읽어 삼각형 수를 확인하려면 코스 변환 후 다음을 실행한다. 이 경로는 Python 3.11과 Blender 4.3.0에서 확인했다.

```sh
uv run --no-project --python 3.11 --with bpy==4.3.0 --with 'numpy<2' python Tools/Blender/import_landmarks.py Generated/Tracks
```

산출물은 원래 위치에 놓인 부품이며 셰이더나 완성된 게임이 아니다. 재가져오기 검사 결과는 스파 652, 모나코 3,061, 야스 4,044, 스즈카 2,488, 실버스톤 2,358 삼각형이다.

### 계산 결과와 범위

| 독립 검사 | 결과 |
| --- | --- |
| 800kg, 300Hz, 시속 200km, 네 바퀴 자갈, 무제동 직진 | 104.933m, 3.7992초 |
| 오른쪽 두 바퀴 잔디, 일정 하중·속도, 회전 관성 1200kg·m² | 339.504N·m, 0.1초 후 0.028292rad/s |
| 같은 조건에서 오른쪽 자갈 | 2079.78N·m, 0.1초 후 0.173315rad/s |
| 시속 300km에서 콘크리트·흡수 블록·타이어·강철 가드레일 | 재질별 90개 각도 × 100개 충돌 시점, 평면 통과 0건 |
| 프레임 비용 입력 16개로 단계별 품질 조절 | 과부하 시 해상도를 마지막에 낮추고 여유가 생기면 복원 |
| 터널·교량 아래 차폐, 노면 배수, 터널 노출 적응 | 진입·복귀와 시간 간격 독립성 검사 통과 |

침하 계수는 목표 정지 거리에 맞춰 보정했다. 실제 토양이나 충돌 장벽의 실측 계수가 아니다. 평면 충돌 검사는 한 접점의 충격량과 남은 이동 시간을 검증한다. 다중 접촉, 회전하는 삼각형 차체, 파편·스파크 생성 지연이나 Chaos 엔진은 이 검사 범위 밖이다.

## Blender 5.3.1

```sh
uv run --no-project --python 3.13 --with bpy==5.3.1 python Tools/Blender/generate_catch_fence.py
uv run --no-project --python 3.13 --with bpy==5.3.1 python Tools/Blender/generate_yas_hotel_gridshell.py
uv run --no-project --python 3.13 --with bpy==5.3.1 python Tools/Blender/bake_crowd_vat.py
```

기본 출력은 `Generated/`이며 `TRIPLE_EXPORT`로 바꿀 수 있다. 세 GLB 모두 미터 단위, Y축이 위다. 첫 두 모델은 지역별 배치 전의 독립 부품이다. 실제 건축 측량본이나 시설 인증 도면은 아니다.

- `catch_fence.glb`: 폭 3.5m의 콘크리트 하부, 볼트, 굽힌 H형 지주, 와이어, 클램프와 문. `Gate_leaf` 원점은 경첩에 있다.
- `yas_hotel_gridshell.glb`: 호텔 외피의 두 곡면과 격자를 근사했다. `Addressable_panes`의 각 패널이 96×32 색상표의 서로 다른 칸 중앙을 가리킨다. 색상표는 선형 보간 없이 읽는다.
- `crowd.glb`는 관중 10명의 기본 자세다. `crowd_offsets.exr`와 `crowd_vat.json`은 관람, 시선 이동, 응원, 놀람 동작을 각각 32프레임, 초당 24프레임으로 저장한다. 일반 모델 뷰어에는 기본 자세만 보인다. 정점의 UV를 유지해야 한다. 실제로 다시 불러온 10,382개 정점 주소와 응원 자세를 확인했다.

정점 애니메이션을 재생할 때는 부호 있는 선형 EXR, 밉맵 끔, 원본 정밀도 UV를 사용한다. glTF 기준 `TEXCOORD_0`는 좌상단 원점이다. 텍스처를 아래부터 읽는 환경에서는 행을 한 번 뒤집는다. 모션 번호 `clip`, 클립 내 프레임 `f`에 대한 정점 오프셋은 아래와 같이 구한다. 다음 프레임도 같은 클립 안에서 순환시켜 두 오프셋을 보간한다. UE에 적용할 때 방향과 단위는 메시와 동일하게 한 번만 변환한다.

```hlsl
int2 at = int2(floor(uv * float2(width, height)));
at.y += (clip * framesPerClip + f) * rowsPerFrame;
float3 deltaMetres = offsets.Load(int3(at, 0)).xyz;
```

## 실측 자료 판정

```sh
python3 Tools/Benchmarks/report.py Generated/Measurements --template
python3 Tools/Benchmarks/report.py Generated/Measurements --base 60 --present 120 > Generated/report.csv
```

첫 명령은 모나코 맑음·폭우와 야스 마리나 황혼·야간별로 20대 출발, 터널 또는 호텔 통과, 헤어핀, 백미러, 충돌의 빈 CSV 20개를 만든다. 기존 파일은 보존한다. 각 시나리오에서 워밍업 후 60초 이상, 실제 렌더 1,000개 이상의 측정치를 같은 구간에서 수집해 넣는다. 표시된 프레임당 한 줄이며 `PresentMs`는 표시 간격, `BaseMs`는 실제 렌더 간격(생성 프레임에서는 빈 칸), `VRAMMiB`는 사용량, `PSOHitches`는 해당 프레임의 신규 지연 횟수다. 측정되지 않은 값을 0으로 채우지 않는다.

두 번째 명령은 평균·하위 1%·하위 0.1% FPS를 렌더와 표시로 나눠 계산하고 최대 메모리와 지연 합계를 낸다. 지정한 기준 미달, 지연 발생, 누락 또는 불완전 자료가 하나라도 있으면 실패로 종료한다. 가상 입력으로 누락·정상·지연 판정을 검증했다. 대상 GPU와 엔진에서 직접 수집한 자료는 아직 없다.

## 피트·날씨·배경 모델 동기화

각 코스 JSON의 `pitSlots`에는 0~9번 자리의 중심 좌표와 진행·횡방향 거리(cm)가 있다. `pitTargetHalfCm`는 중앙 정비 범위 한 변의 절반이고 `pitLimitKmh`는 제한 속도다. 모나코 터널과 야스 피트의 강수 차단 구간은 웹판을 따른다. 야스 피트 출구는 랩 경계에서 노출도가 연속적으로 바뀐다.

`*-landmarks.json`과 Blender 변환본에는 다섯 코스의 주변 건물과 스파 라 수스의 경사면, 항구의 계류 요트 34척을 포함한다. 건물 윤곽은 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)의 [ODbL 1.0 자료](../buildings/LICENSE.md)를 사용했다. 정적 형상과 재질을 내보낸다. 물결에 따른 움직임은 웹 셰이더에서 계산한다. `trucks`는 기존 형식과의 호환을 위해 0으로 유지하고 `yachts`는 해당 코스의 요트 수를 기록한다.

### 포르 에르퀼 요트 클럽

저장소 루트에서 아래 명령을 실행하면 웹과 Unity가 공유하는 면 데이터와 편집기용 FBX가 생성된다. Blender가 FBX를 다시 열어 정점 수까지 확인한다.

```sh
TRIPLE_EXPORT=TripleAmeat-Native/Art blender -b --python-exit-code 1 --python TripleAmeat-Native/Tools/Blender/generate_club.py
node tools/export-scenery.mjs monaco
```

Unreal Editor의 Python Editor Script Plugin에서 `Tools/Import/import_club_ue.py`를 실행하면 프로젝트의 `/Game/TripleAmeat`에 정적 메시로 가져온다. 로컬 원점은 코스 중심선 1,928m에서 왼쪽 27m, 높이 2.48m 지점이다. Blender에서 생성과 재가져오기를 검증했다. Unreal Editor에서의 실행은 검증하지 않았다.
