# TRIPLE A · 겨울 레이스 아트

기준 `b3e339f`. 기존 `art/formula.blend`와 `art/formula.glb`는 유지한다. `APEX_EDITION=1 blender -b --factory-startup --python tools/formula.py`로 Blender 원본 `art/formula-apex.blend`, 압축 전 GLB 및 `reports/formula.png`를 만든다. Blender Python 모듈 4.3.0과 NumPy 1.x로도 실행할 수 있다. `tools/pack-apex.mjs` 상단의 오프라인 의존성 설치 후 패커를 한 번 실행한다.

별도 고밀도 Paint sculpt에서 스마트 UV가 있는 Paint로 512² 접선 노멀을 베이크한다. 8방향 BVH 가림은 선형 버텍스 컬러에 굽는다. 스컬프트는 원본 안에 숨겨 두며 내보내지 않는다. 덕트, 냉각 루버, 플로어 베인과 좌석 셸을 Aero에 병합했다. 게임의 움직이는 손, 계기판, 패들은 기존 실시간 근접 리그이며 시야를 유지한 채 하중과 요철 반응을 추가했다.

압축 전 573,560바이트 내외 → Meshopt 427,532바이트, 10개 메시, 삼각형 10,332개. 축이 옮겨지는 위치 양자화는 쓰지 않는다. 도장 노멀은 GLB 내부 PNG다. KTX2를 쓰지 않는다. `test/apex.test.js`는 원래 피벗과 디코딩을 검증한다. 별도 라이선스가 필요한 차량이나 게임 자산을 추가하지 않았다. 기존 슬릭·세이프티 카·코스별 출처와 조건은 README에 유지한다. Three.js 내장 Meshopt 디코더와 그 라이선스는 [공급자 고지](public/meshopt-license.txt)를 참조한다.

## 이전 로컬 빌드 기록

기준 커밋은 `michgajgo/tripleAmeat`의 `a1f74ee3995ad72f597264c79eb8c9a78a2b93c8`입니다. 로컬 브랜치는 `local/formula`입니다. 원격 저장소와 GitHub Pages는 변경하지 않았습니다.

## 실행

빌드 패키지를 풀고 Windows에서 `Play.cmd`를 실행한 뒤 [로컬 주소](http://127.0.0.1:4173/tripleAmeat/)를 WebGL 2 브라우저로 엽니다. Node.js 24가 필요합니다. 실행기는 Codex 기본 Node 경로와 PATH를 순서대로 확인합니다. 콘솔을 닫거나 Ctrl+C를 누르면 서버가 종료됩니다. HTML 파일을 직접 열면 모듈과 웹 워커를 로드할 수 없습니다.

소스 패키지에서는 다음 명령을 실행합니다.

```sh
npm ci
npm test
npm run build
node tools/serve.mjs
```

개발 서버는 기존의 `npm run dev`로 실행할 수 있습니다. Pages용 링크 치환까지 재현하려면 빌드 시 환경 변수 `GITHUB_ACTIONS=true`를 사용합니다. 테스트용 페이지는 배포 빌드에 넣지 않습니다.

방향키 또는 WASD로 주행하고 C로 시점을 바꿉니다. Esc로 일시 정지한 뒤 레이싱 모드를 선택하면 22대가 출발합니다. 신호가 켜지는 동안 가속을 미리 누를 수 있습니다. E는 허용 구간에서 DRS를 조작합니다. 비가 오면 잠깁니다. 다른 조작과 게임 규칙은 [기존 안내](README.md)에 있습니다.

## 제작한 자산과 연결

- `tools/formula.py`에서 단면을 직접 정의해 `art/formula.blend`와 `art/formula.glb`를 생성합니다. Blender 5.3.1에서 외부 플러그인 없이 실행했습니다. 미터 단위이며 게임의 +X는 오른쪽, +Y는 위쪽, −Z는 앞쪽입니다. 앞축 −1.54m, 뒤축 +1.58m, 앞뒤 트레드 1.678m와 1.578m입니다. 주행 계산의 유효 휠베이스 상수는 기존 값을 유지합니다.
- Blender에서 노멀을 다시 계산하고 21cm 이내의 주변 차폐를 정점당 8개 방향으로 추정해 선형 정점 색상으로 저장합니다. 10개 메시 노드의 GLB는 중거리 실제 상대 차에 쓰입니다. `formula-lod.js`가 화면에 투영한 크기와 이력에 따라 고정밀 절차형, GLB, 2개 메시, 단일 실루엣을 선택합니다. GLB를 못 읽거나 고스트로 달릴 때는 절차형 모델을 씁니다. 파손된 차는 부품이 다시 나타나지 않도록 단순화 단계를 제한합니다.
- `race-car.js`, `cockpit.js`, `finishes.js`가 내 차와 근접 모델의 단면, 윙, 카본 노멀, 카울, 미러, 장갑, 타이어 마모와 노면 반응을 담당합니다. 운전대와 장갑은 같은 조향축을 따릅니다. 미러는 하늘 환경광을 반사합니다. 별도 후방 영상을 만들지 않습니다.
- `road-profile.js`, `scenery.js`, `atmosphere.js`는 코스별 경로와 감속량으로 RG 텍스처를 만들고 노면 재포장, 제동 흔적, 연석과 안개, 하늘 반사를 처리합니다. 기존 ACES, 하늘 프로브, 수막·비·물보라 및 지형 워커 구조를 유지합니다. `game.js`는 터널 노출, 역주행 선로딩, 상대 차량 표시를 연결합니다. `spectators.js`는 거리에 따라 줄인 형상을 인스턴싱합니다. `vite.config.js`는 GLB 로더를 별도 청크로 둡니다.
- `power-unit.js`, `engine.js`는 기본 점화 주파수 RPM/20, 토크 추정, 부스트 지연, 기어 맞물림 소리, 바람과 강우, 가까운 상대 한 대와 터널 반사를 합성합니다. 실차 녹음이나 타 게임 자산을 사용하지 않았습니다.
- 신규 제작한 모델, 정점 색, 직조·노면 데이터와 합성 오디오 샘플은 이 프로젝트에 사용하도록 직접 만든 원본입니다. 별도 외부 자산 라이선스는 없습니다. 기존 코드와 자료에는 각 원출처 조건이 적용됩니다. [기존 출처](README.md), [회로 좌표 라이선스](public/circuit-license.txt), [건물 데이터](buildings/LICENSE.md)를 함께 확인하세요. 신규 제작분의 표시는 원본 프로젝트 전체의 재배포 허가를 뜻하지 않습니다.

저장소 루트에서 재생성할 수 있습니다. 같은 이름의 제작 파일 두 개가 갱신됩니다.

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' -b --factory-startup --python-exit-code 1 --python tools/formula.py
node --test test/formula.test.js
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' -b art/formula.blend --python-exit-code 1 --python tools/inspect-formula.py
```

## 로컬 검증 재현

Node 24와 설치된 Edge로 검증했습니다. 아래 선택 의존성은 게임 빌드에 필요하지 않습니다. 이미 별도 설치했다면 `PLAYWRIGHT_PATH`, `PNGJS_PATH`에 각각 모듈 디렉터리를 지정할 수 있습니다. Chromium을 사용할 때는 Playwright 브라우저 설치 후 `BROWSER=chromium`을 지정합니다.

```sh
npm install --no-save --package-lock=false playwright@1.62.1 pngjs
node tools/replay.mjs reports/after shots
node tools/replay.mjs reports/after bench 60 3
node tools/replay.mjs reports/matrix matrix
node tools/replay.mjs reports/cycle cycle
node tools/replay.mjs reports/fallback fallback
node tools/audio.mjs reports/audio
node tools/replay.mjs reports/production plain
node tools/controls.mjs reports/controls
```

- `tools/controls.mjs`는 패키지의 정적 서버로 844×390 터치 화면, 손가락 두 개, 가상 게임패드 시점 전환, 설정 스크롤을 확인합니다. 실기기 검증은 아래 절차로 따로 진행합니다.
- `plain`은 이미 빌드한 dist를 그대로 엽니다. 다른 모드는 Vite의 별도 .replay-dist에만 측정 코드를 삽입합니다. 동일한 작업 디렉터리에서 두 측정 명령을 동시에 실행하지 마세요.
- `shots`는 시드 47291, 고정 시각과 기상, 정차한 그리드, 고정 중간 품질을 씁니다. AI는 원래 슬롯 번호로 결정됩니다. 스파 580m와 모나코 터널 1670m는 위치 고정 검사입니다. 숫자 변화는 정지시켰고 UI 마스크는 #world에만 적용합니다. 원본의 별도 체크아웃에도 같은 tools 폴더를 복사하고 npm ci 후 shots와 bench를 수행하세요. `node tools/compare-ui.mjs reports/before reports/after`는 픽셀 하나가 달라도 종료 코드 1과 차이 범위를 반환합니다.
- `bench`는 스파 중간·자동 품질을 순차 측정합니다. 매 2ms에 동일한 조향 제어식과 목표 42m/s를 적용합니다. 첫 2m/s 이후 4초 예열하고 약 60초씩 세 번 주행합니다. 첫 준비 시간은 페이지 시작부터 GPU 펜스 대기 후까지입니다. 5초 신호 대기는 제외합니다. 프레임 시각 간격의 가장 긴 1% 평균으로 1% low를 구합니다. physics, ai, submit, calls, triangles, textures, geometries, width, s, speed, heap의 배열은 처음·평균·끝·최대 순서입니다. 시간 단위는 ms, 메모리는 바이트입니다. JS 힙은 GPU 메모리와 별개입니다.
- `matrix`는 4코스 × 낮·밤 × 맑음·폭우 × 4시점의 고정 화면, 휠 이탈과 피트 상태, 스즈카 위아래 구간, 호텔을 확인합니다. `cycle`은 재시작과 코스 전환을 각각 10회 시도하며 브라우저 문서와 게임 자산 수를 기록합니다. `fallback`은 의도적으로 잘못된 GLB에 대한 절차형 복귀를 검사합니다.
- `audio`는 OfflineAudioContext 48kHz 스테레오에서 12초를 렌더링합니다. 60Hz 입력으로 시점·변속·터널·비·정지 이벤트를 만들고 출력의 무음 구간과 피크를 검사합니다. 물리 주행을 그대로 녹음한 파일은 아닙니다.

모나코 폭우 AI 출발을 포함하는 별도 측정은 새 PowerShell에서 다음처럼 실행합니다. GPU 타이머 확장이 없으면 gpuMs는 null입니다.

```powershell
$env:AI='1'
$env:STORM='1'
$env:TRACK='monaco'
$env:QUALITY='medium'
$env:GPU='1'
node tools/replay.mjs reports/pack bench 60 3
```

### 실기기 확인 절차

1. 실제 120Hz 이상 패널에서 OS 주사율을 확인하고 `HEADED=1`을 설정해 같은 해상도로 bench를 실행합니다. 다른 탭과 전원 상태를 동일하게 맞춥니다. 120fps 예산은 8.33ms, 60fps는 16.67ms입니다.
2. 휴대폰은 같은 신뢰된 네트워크에서 `npm run dev`의 LAN 주소를 열고 가로 조향과 가속 동시 입력, 짧은 화면 설정 스크롤, 탭 전환, 정차 뒤 후진을 확인합니다. 실제 게임패드의 좌우 축, 가속·브레이크, 시점, DRS를 별도로 확인합니다.
3. 헤드폰 및 휴대폰 스피커에서 출발 전 무음, 풀 가속, 기어 변속, 페달 해제, 모나코 터널 출입과 강우 시 레벨을 비교합니다.
4. 여러 클라이언트에서 별도의 비공개 방 코드로 최대 10명, 실제 차량·고스트, 호스트 충돌 판정과 이관, 서비스 중 차량, 재접속을 확인합니다. 공개 랭킹에 테스트 기록을 게시할 필요는 없습니다.
