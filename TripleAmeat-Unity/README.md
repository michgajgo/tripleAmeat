# TRIPLE A · Unity 타임 트라이얼

오프라인에서 다섯 코스의 한 랩 기록을 겨룹니다. 출발선에서 가속하면 계측이 시작됩니다. 한 바퀴를 완주하면 기록을 보여주고, 코스별 최고 기록과 화면 설정은 이 기기에 저장합니다.

## 실행하기

- Windows 64비트에서는 배포용 ZIP을 모두 풀고 `TripleA.exe`를 엽니다. 옆의 `TripleA_Data` 폴더와 DLL도 함께 두세요.
- Linux x86-64에서는 압축을 풀고 `./TripleA.x86_64`를 실행합니다. 압축을 푸는 과정에서 권한이 사라졌다면 `chmod +x TripleA.x86_64`를 먼저 실행합니다.
- 소스 프로젝트는 Unity Hub의 **Add project from disk**에서 `Assets`와 `ProjectSettings`가 있는 폴더를 고릅니다. Unity 6000.7.1f1에서 `Assets/TimeTrial.unity`를 열고 **▶ Play**를 누릅니다. 도로와 차가 재생을 시작할 때 생성되므로 편집 화면의 빈 장면은 정상입니다.

| 키 | 동작 |
|---|---|
| W · S 또는 ↑ · ↓ | 가속 · 제동 |
| A · D 또는 ← · → | 조향 |
| 1 · 2 · 3 · 4 · 5 | 스파 프랑코르샹 · 모나코 · 야스 마리나 · 스즈카 · 실버스톤 |
| Esc 또는 왼쪽 위 Ⅱ | 정지와 설정 열기 |
| H · HUD | 랩·속도·미니맵 표시 전환 |
| T · SKY | 자동 → 낮 → 황금빛 노을 → 분홍 노을 |
| C · CAMERA | 추적 · 온보드 시점 전환 |
| R | 현재 랩 다시 시작 |

자동 하늘은 4분 동안 낮에서 두 가지 노을로 바뀌었다가 다시 밝아집니다. 온보드 카메라는 시속 18km를 넘고 조향과 차량 회전 방향이 일치할 때 안쪽으로 최대 1.8도 움직입니다. 시간 기록을 겨루는 모드에서는 등수와 기어를 표시하지 않습니다.

## 범위와 자료

별도 Unity 프로젝트에는 한 랩 주행, 차량과 코스 환경, 조명, 엔진음 및 최고 기록이 있습니다. AI, 멀티플레이, 피트 정비, 강우 및 세부 타이어 시뮬레이션은 [웹 게임](https://michgajgo.github.io/tripleAmeat/)에서 제공합니다. Unity 버전의 주행 모델은 거리 기반이며 코스 폭을 벗어날 때 감속합니다. 건물·가드레일과 개별 충돌을 계산하지 않습니다.

- 주행 경로는 [Tomislav Bacinger의 f1-circuits](https://github.com/bacinger/f1-circuits)와 웹판의 고도 보정에서 가져왔습니다. [MIT 고지](CircuitLicense.txt)를 포함합니다.
- 건물 외곽은 © [OpenStreetMap 기여자](https://www.openstreetmap.org/copyright) 자료입니다. [가공한 데이터와 ODbL 1.0 고지](https://github.com/michgajgo/tripleAmeat/tree/main/buildings)에서 확인할 수 있습니다.
- 사용자 제공 사진 11장과 야스 마리나 주행 영상 2편을 구도와 색상 참고 자료로 사용했습니다. 건물 높이, 지형, 나무 및 시설 배치는 게임용 근사입니다. 사진과 영상 원본은 포함하지 않았습니다. 광고판 상표와 출처는 [제작 정보](https://github.com/michgajgo/tripleAmeat/blob/main/CREDITS.md)를 참조하세요.

## 다시 제작하기

빌드 명령은 저장소 루트에서 실행합니다. 소스 ZIP의 `Assets`에 저장된 내보내기 결과는 별도 변환 없이 바로 사용할 수 있습니다.

- `npm ci` 후 `node tools/export-unity.mjs`로 경로와 섹션 데이터를 갱신합니다. `node --test test/unity-scenery.test.js`는 최종 구간까지 노면이 이어지고 스폰 지점이 계측선에 맞는지 검사합니다.
- `npm run dev` 실행 중 Chromium과 Python Playwright로 `python3 tools/unity-boards.py 5173`을 실행하면 웹 게임과 같은 피트·광고 텍스처를 굽습니다.
- `blender -b --factory-startup --python-exit-code 1 --python TripleAmeat-Native/Tools/Blender/export_track_trees.py`로 나무 3종을 생성하고 FBX를 다시 불러와 검사합니다. 차는 `blender -b art/formula-apex.blend --python-exit-code 1 --python TripleAmeat-Native/Tools/Blender/export_formula_fbx.py`로 생성합니다.
- 에디터의 빌드 대상에 맞춰 `-batchmode -quit -projectPath "$PWD/TripleAmeat-Unity" -buildTarget Linux64 -executeMethod CircuitBuild.Linux`를 사용합니다. Windows용은 `Win64`와 `CircuitBuild.Windows`를 지정합니다. 각 대상의 Build Support 모듈이 필요합니다.

기존 Built-in Render Pipeline과 Input Manager를 유지합니다. Unity Cloud 서비스와 사용 정보 수집은 연결하지 않았습니다. Unreal Editor의 Python Editor Script Plugin을 통한 FBX 가져오기는 `TripleAmeat-Native/Tools/Import/import_formula_ue.py`에서 지원하며 별도 엔진 검증이 필요합니다.
