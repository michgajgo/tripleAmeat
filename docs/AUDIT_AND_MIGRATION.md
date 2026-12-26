# TRIPLE A 웹판 감사와 네이티브 이식 설계

웹판의 [기준 커밋 17e50a3](https://github.com/michgajgo/tripleAmeat/tree/17e50a3)을 점검했다. 아래 1~3절은 코드와 코스에서 확인한 결과다. 4~6절은 별도 데스크톱판을 위한 설계와 인수 조건이다. 이 문서는 UE 빌드나 GPU 성능 인증서로 쓸 수 없다.

## 1. 배포와 실행 경로

### 온보드 기록 대조 (웹 기준 3f19bf5)

첨부 주행 녹화에서 6→7→8단 전환을 비교했다. 왼쪽 두 녹색은 유지되고 오른쪽 다섯 적색과 세 청색은 회전수에 맞춰 차례로 켜진다. 변속 뒤에는 낮아진 회전수를 표시한다. 검은 화면의 속도·기어·시간은 위, 잔량·출력·네 바퀴는 아래다. 녹화 속 선수 순위, 시간, 온도나 방송 자막을 복사하지 않고 각 주행의 계측값을 그린다. 외부 영상 링크는 공개 미리보기 이미지만 확인했다.

실행 기준: 기존 조향축과 장갑 접점을 공유하고 기어·변속 시점은 동력계가 정한다. 카메라는 두 차축 사이 실제 경사를 기준으로 하고 앞 노면의 기울기와 차체 피치·롤을 제한적으로 반영한다. 도장과 탄소 섬유는 주행 위치의 동적 환경 반사를 사용하고 간소화 모드에서는 기존 하늘 조명을 쓴다. 음향은 첫 사용자 동작에서 열고 공회전·가속과 정비·일시 정지를 분리한다. 직접 요청에 따라 문서의 폭우 낙뢰·섬광·천둥은 제외한다.

인수 기준: 변속 전후 LED 순서, 동일 거리의 랩 차이, 코스 이음매와 고갯마루에서의 자세 연속성, 정차 시 출력과 일시 정지·음소거 시 무음, 볼륨 복원 및 재개를 확인한다. Pages는 웹판만 실행하며 아래 UE 구성안과 하드웨어별 프레임 목표는 웹판의 측정 결과가 아니다.

[Pages 워크플로](../.github/workflows/pages.yml)는 `main` 변경 시 Node.js 24에서 `npm ci`, `npm run build`를 실행하고 Vite의 `dist/`만 게시한다. 워크플로에는 단위 테스트가 없어 배포 전 별도로 돌려야 한다. 웹 빌드를 로컬에서 재현하려면 저장소 루트에서 다음 명령을 실행한다.

```sh
npm ci
npm test
GITHUB_ACTIONS=true npm run build
node tools/serve.mjs
```

- [main.js](../main.js)가 코스와 모드를 고르고 `createGame`을 불러온다. `triple-settings`, `triple-track`, `<코스 ID>-best`는 브라우저 저장소에 있다. 계정 간 동기화는 없다.
- [game.js](../game.js)는 프레임마다 입력 시각 순서로 시뮬레이션을 진행한 뒤 Three.js로 WebGL 2 화면을 그린다. 주행 중 프레임당 누적 시간은 최대 50ms다. 긴 정지 후 실시간과 게임 시간이 달라질 수 있다. 지형 작업자와 물리 계산은 구분해야 한다. 물리는 현재 주 화면 스레드에서 실행한다.
- [chunks.js](../chunks.js)와 [terrain-cache.js](../terrain-cache.js)는 약 200m 단위 지형을 준비하고 캐시한다. [picture.js](../picture.js), [bloom.js](../bloom.js), [visor.js](../visor.js)는 주행 화면을 합성한다. [frame-rate.js](../frame-rate.js)가 품질을 조절한다. 화면 갱신 상한으로 실제 기기 성능을 판단할 수 없다.

## 2. 코스 기준점

[circuit.js](../circuit.js)는 각 코스의 투영된 평면 좌표 `[x,z]`와 길이 `L`, 계측선 위치를 정한다. [track.js](../track.js)는 간격이 36m를 넘는 구간을 나누고 닫힌 Catmull–Rom 곡선을 거리순으로 표본화한다. 고도 추가와 평활화 뒤 `at(s,x,up)`이 진행 거리, 오른쪽 오프셋, 높이를 월드 좌표로 바꾼다. 모든 거리는 m 단위다.

| 코스 ID | 입력 점 수 | 규칙상 L | 3D 중심선 합계 | 계측선 s | 피트 진입 s | DRS 시작→끝 |
|---|---:|---:|---:|---:|---:|---|
| spa | 152 | 7004 | 6991.34 | 6880 | 6668 | 1436→2171, 6687→124 |
| monaco | 159 | 3337 | 3325.36 | 3212 | 3032 | 3003→105 |
| yas | 133 | 5281 | 5277.94 | 5200 | 4970 | 1500→2370, 2673→3400 |
| suzuka | 171 | 5807 | 5814.42 | 5770 | 5490 | 5660→270 |
| silverstone | 134 | 5891 | 5882.46 | 5766 | 5058 | 984→1598, 3960→4620 |

**이식 시 원래의 `s`를 유지한다.** 표의 3D 합계는 정수 `s`마다 `at(s)`에서 `at(s+1)`까지의 거리를 더한 값이다. 다섯 코스 모두 `at(0)`과 `at(L)`의 간격은 0m였다. 새 스플라인의 호 길이를 그대로 계측에 쓰면 모나코에서 한 바퀴당 약 11.64m 차이가 난다. DRS는 시작을 포함하고 끝을 제외한다. 끝이 시작보다 작으면 원점을 통과한다.

- 모나코의 계측선 중심은 `(113.36, 4.00, 631.03)`, 야스는 `(552.32, 3.77, 3.48)`이다. 모나코 고도는 구간별 직선 보간, 야스 고도는 사인파와 국소 융기로 근사한다. 두 코스의 실측 캠버 데이터는 없다. 스파는 `profile.json`, 스즈카와 실버스톤은 각 `*-height.json`을 쓴다.
- 그리드 첫 칸은 `(계측선 − 10.8, +2.85)`이다. 실차 그리드는 칸마다 8m 뒤로 이동하고 좌우를 번갈아 쓴다. 기본 피트 박스 중심은 `계측선 − 22`다. 외곽 위치는 `tracksideX`로 조정하므로 중심선에서 폭만 더하면 급커브에서 펜스가 뒤집힐 수 있다.
- 스즈카의 `s=2321` 지하 통과와 `s=4691` 상판 통과는 평면상 겹친다. 위치를 역산할 때 직전 진행 거리와 높이로 경로를 구분해야 한다. [wet-grip.js](../wet-grip.js)의 강수 차폐는 모나코·스즈카·실버스톤을 다룬다. 야스 지하 피트 출구의 별도 차폐는 없다.

아래 명령은 표의 길이와 계측선 중심을 다시 계산한다. 코스 선택은 모듈을 읽는 순간 정해지므로 코스마다 새 프로세스를 쓴다.

```sh
for id in spa monaco yas suzuka silverstone; do
  COURSE="$id" node --input-type=module <<'JS'
globalThis.localStorage = {getItem: () => process.env.COURSE}
const c = await import('./circuit.js')
const t = await import('./track.js')
let metres = 0
for (let s = 0; s < c.length; s++) metres += t.at(s).distanceTo(t.at(s+1))
console.log(c.circuit, c.route.length, c.length, metres.toFixed(2),
  t.at(c.timingLine).toArray(), t.at(0).distanceTo(t.at(c.length)))
JS
done
```

## 3. 주행 모델과 규칙

| 영역 | 확인한 구현과 이식 시 주의점 |
|---|---|
| 차량 | [drive.js](../drive.js)의 `advance`는 2ms 고정 간격이다. 조향 시 목표 요 속도는 `tan(조향각) × 속도 / 3.58 × (1 − 0.82 × 슬라이드)`이며 횡가속도 한계와 제동에 따라 포화된다. [차체 모델](../FORMULA.md)의 축간 거리 3.12m와 조향식의 유효 길이 3.58m를 구분한다. |
| 종방향 | `powertrain`은 구동·제동·항력·손상 효과를 가속도 단위로 계산하고 경사 항 `−9.81 × hill`을 더한다. 보조 동력 계산은 질량 800kg, 최대 350kW, 용량 3MJ, 효율 0.92를 쓴다. 정비 시 충전하며 회생 제동은 없다. |
| 접지와 파손 | 네 스프링과 타이어 열·마모는 개별 계산한다. 일반 이탈 판정은 차체 중심 기준이고, 풀·자갈 저항은 `surfaceDrag` 근사식이다. [contacts.js](../contacts.js)는 경계 초과 후 Rapier의 국소 접촉 계산으로 접선 속도를 얻는다. 전체 코스 충돌체에 대한 연속 충돌 검증은 별도 작업이다. |
| AI | [trajectory.js](../trajectory.js)가 곡률과 제동 여유로 주행선과 목표 속도를 정한다. [local-race.js](../local-race.js)는 20대 중 플레이어를 11번째에 배치한다. AI는 10ms마다 주위 차량의 진로·추월·방어를 판단하고 동력 계산을 2ms씩 5번 한다. [race-pits.js](../race-pits.js)와 [race-control.js](../race-control.js)가 정비와 황색기·VSC·세이프티 카를 처리한다. |
| 계측과 정비 | 타임 트라이얼은 첫 순방향 계측선 통과부터 시작한다. 순진행 거리로 후진 재통과 중복을 막는다. 계측 전 타이어 선택은 즉시 반영하고 이후에는 피트에서 교체한다. 정비 시간도 랩에 더하고 출차 시 DRS와 부스트를 끈다. |
| 온라인 | [multiplayer.js](../multiplayer.js)는 PeerJS와 MQTT를 쓴다. 최대 10명, 실차·고스트 모드가 있다. [standings.js](../standings.js)에서 방장이 코스 3등분 지점 통과 시각을 보간하고 25m 공통 지점으로 간격을 구한다. 랩 선택은 1·3·5·10·20·25다. |
| 운전대와 HUD | `launch.gridRev`가 출발 대기 RPM을, `drive.powertrain`이 주행 RPM과 기어를 계산한다. [cockpit.js](../cockpit.js)는 차 상태와 표시 기어를 읽고 [arm-reach.js](../arm-reach.js)는 손목에서 팔꿈치를 푼다. [touch.js](../touch.js)는 화면 조향 버튼과 페달의 동시 입력을 처리한다. [telemetry.js](../telemetry.js)는 온도·내구도·정비를 표시한다. |

## 4. 네이티브판으로 옮길 범위

기존 웹 서비스를 유지한다. 네이티브판은 Unreal Engine 5와 C++20을 사용하고 물리는 내장 Chaos를 쓴다. 주 대상은 Windows DX12, 보조 대상은 Linux Vulkan이다. 요청서에 적힌 UE 5.8과 특정 공급사 플러그인 버전의 조합은 실제 설치·컴파일 검증이 필요하다. 점검 환경의 PATH에는 `UnrealEditor`가 없고 하드웨어 GPU 장치가 노출되지 않았다. 설치된 Blender 버전은 4.3.2다.

| 처리 | 대상 | 방법 |
|---|---|---|
| 데이터 재사용 | 코스, 그리드, DRS, 피트, 고도, 차체 피벗 | 정수 `s`별 중심·좌우 경계·경사·차폐율을 보존한다. Three.js의 +X 우측, +Y 위, −Z 전방을 UE cm 기준 `100 × (−z, x, y)`로 변환한다. 삼각형 감김과 좌우 타이어를 검증하고 임포터의 추가 축 변환을 피한다. |
| 동작을 이식 | 랩·섹터·정비·기상·기어·AI와 HUD 데이터 | 입력에 물리 시각을 붙여 같은 조작을 재생한다. 물리 스냅샷에서 표시용 값을 읽고 LED·패들·손은 같은 변속 이벤트를 공유한다. 차량 상태와 저장 형식에는 버전을 붙인다. |
| 네이티브에서 재작성 | Three.js 지형 생성·셰이더·반사, DOM, Web Audio, 작업자·캐시 | 도로·펜스와 건물은 가져온 좌표에 맞춰 제작한다. 월드 파티션, 인스턴싱, 머티리얼, UMG, MetaSounds로 엔진에 맞게 구성한다. |
| 교체 후 별도 검증 | 국소 벽 충돌, 착지 시 속도 보정, 차체 중심 이탈 저항 | Chaos로 연속 충돌과 접촉 충격량을 구한다. 네 접점마다 구름·침하·수막 저항을 N으로 구하고 질량으로 나눠 가속도로 변환한다. 좌우 저항 차에 의한 요 모멘트를 질량중심에 반영한다. |

배포 전 [코스 MIT 고지](../public/circuit-license.txt), [건물 ODbL](../buildings/LICENSE.md), [타이어 CC BY](../public/tyre-license.txt)를 유지한다. [세이프티 카](../public/safety-license.txt)는 CC BY-NC-SA 4.0 조건이 있어 상업용 빌드에는 별도 허가나 대체 자산이 필요하다.

## 5. UE 프로젝트 구성안

현재 실행 가능한 부분은 [PC판 이식용 도구와 검증 기록](../TripleAmeat-Native/README.md)에 정리했다. 코스 데이터 변환, 물리·강수·노출·화질 계산, Blender 모델 생성, 측정 자료 판정은 각각 독립 실행한다.

아래는 새 프로젝트에 제안하는 경로다. 엔진 자체의 `Core` 모듈과 이름이 겹치지 않게 게임 모듈에는 `Triple`을 붙인다.

```text
TripleAmeat-Native/
├── TripleAmeat.uproject
├── Config/{DefaultEngine.ini,DefaultGame.ini,DefaultInput.ini,DefaultScalability.ini}
├── Source/
│   ├── TripleAmeat.Target.cs
│   ├── TripleAmeatEditor.Target.cs
│   ├── TripleAmeat/          게임 시작, 입력, 모듈 연결
│   ├── TripleCore/           SI 단위, 차량 스냅샷, 시간과 이벤트
│   ├── TripleTrackSystems/   코스 조회, 차폐, 피트와 계측 경계
│   ├── TripleWeather/        강수, 수막, 적설과 결빙
│   ├── TripleVehiclePhysics/ 접점 하중, 동력계, 충돌과 손상
│   ├── TripleRace/           AI, 순위, 정비, 경기 통제, 호스트 판정
│   ├── TripleRendering/      차체, 콕핏, 반사, 시간대별 조명
│   ├── TripleAudio/          회전수, 노면, 터널과 충돌음
│   ├── TripleUI/             입력 설정, HUD, 결과와 기록
│   └── TripleTelemetry/      재생, 프레임 통계, 자동화 검사
├── Content/{Maps,Tracks,Vehicles,Cockpit,Weather,Crowds,Materials,Audio,UI}
├── Plugins/
├── Shaders/Private/
├── Tools/{Import,Blender,Benchmarks}
└── Tests/{Fixtures,Replays,Physics,Rendering}
```

각 모듈은 `<모듈명>.Build.cs`, `Public/`, `Private/`로 나눈다. 차량 물리는 코스·날씨를 읽고 경기 모듈에 스냅샷을 보낸다. 렌더링·오디오·UI는 스냅샷을 읽는다. 엔진 측 의존성은 Chaos, Enhanced Input, Niagara, Control Rig, MetaSounds, UMG다. 외부 DLSS·Streamline·Reflex, FSR, XeSS는 지원 엔진·RHI·드라이버·라이선스를 확인한 조합만 추가한다. 기본 경로는 TSR로 검증한다.

**`Config/DefaultEngine.ini` 후보**는 Windows 고사양 빌드를 위한 최소 설정이다. 엔진 설치 후 SM6 셰이더 대상, 스킨 캐시, Lumen 및 하드웨어 레이 트레이싱 사용 여부를 에디터와 실행 로그에서 대조해야 한다. 옵션만 켜도 모든 장치에서 가속되는 것은 아니다.

```ini
[/Script/WindowsTargetPlatform.WindowsTargetSettings]
DefaultGraphicsRHI=DefaultGraphicsRHI_DX12

[/Script/Engine.RendererSettings]
r.SkinCache.CompileShaders=True
r.RayTracing=True
r.DynamicGlobalIlluminationMethod=1
r.ReflectionMethod=1
r.Lumen.HardwareRayTracing=True
r.Shadow.Virtual.Enable=1
r.AntiAliasingMethod=4
```

## 6. 인수 조건

1. **좌표와 규칙** — 계측선과 피트 경계, DRS 양 끝, 스즈카 두 층에서 원본과 변환 후 위치 오차가 1cm 이내인지 확인한다. [스즈카](../test/suzuka.test.js), [야스](../test/yas.test.js), [피트](../test/pit-weather.test.js) 테스트를 입력 사례로 쓴다. 첫 비교에서는 2ms를 유지하고 주기 변경 전후에는 같은 입력으로 랩·변속·제동거리를 비교한다.
2. **조향** — 좌우 끝까지 연속 조향하며 손이 그립을 따라가는지, 누르는 엄지와 변속 손가락 외에 접점이 뜨지 않는지 확인한다. 정차 가속·변속·후진·정비·재시작 시 표시 기어와 RPM을 기록한다. [팔 길이 검사](../test/arm-reach.test.js)와 화면 비교를 함께 사용한다.
3. **동역학** — 200km/h에서 일정한 1.5g로 감속할 때 이론 기준은 104.87m, 3.78초다. 실제 자갈에서의 측정값을 따로 기록한다. 좌우 두 바퀴씩 이탈시켜 요 방향의 반전을 확인한다. 300km/h 충돌은 벽 재질과 진입각별로 관통 횟수와 최대 침투 깊이를 기록한다.
4. **성능** — 모나코 맑음·폭우, 야스 황혼·야간에서 출발·터널 경계·급커브·후방·충돌을 반복한다. 하드웨어, 빌드, 해상도, 차량 수, 평균과 1% 하위 FPS, CPU·GPU 프레임 시간, VRAM, 셰이더 첫 사용 지연을 남긴다. 기본 렌더링과 생성 프레임을 따로 측정한다. 60·120·240Hz 예산은 각각 16.67·8.33·4.17ms다. [웹 소프트웨어 렌더링 기록](../VALIDATION.md)은 하드웨어 판정에서 제외한다.
5. **출시** — C++ 빌드·쿠킹·패키징과 대상 장치 실행을 통과한 네이티브 실행 파일은 웹판과 별도로 배포한다. GitHub Pages에서 실행되는 결과물은 웹판이다.
