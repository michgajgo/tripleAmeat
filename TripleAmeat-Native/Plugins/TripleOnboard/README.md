# TRIPLE A · UE5 운전석 컴포넌트

UE5 C++ 차량 프로젝트의 `Plugins/TripleOnboard`에 이 폴더를 놓고 프로젝트를 빌드해 플러그인을 켭니다. 차체 원점에 직접 연결한 카메라와 Triple Onboard 컴포넌트를 차량에 추가하세요. 차량 모델에 맞게 Eye Cm을 조정합니다. 카메라는 수평 화각 유지 방식으로 설정합니다.

물리 갱신 후 매 프레임 Blueprint의 Update View를 호출합니다. 시간 간격은 초, 속도는 km/h, 전후 가속도는 m/s², 우회전이 양수인 회전 속도는 도/초, 조향은 −1부터 1, 화면비는 가로/세로입니다. DRS와 배터리는 실제 작동 중일 때만 참을 전달하세요. 반환값은 차량 속도 상한(km/h)입니다. 차체 제어기에서 전진 속도에 적용하고 리스폰할 때 Reset View를 부릅니다.

독립 C++ 수치 테스트는 저장소의 `TripleAmeat-Native/Tests/Rendering/OnboardTests.cpp`를 사용합니다. 이 플러그인은 UE 에디터에서 빌드하거나 검증하지 않았습니다.
