# 출처

모델, 텍스처, 코스 자료의 출처와 이용 조건은 [README](README.md)에 있다. 이 문서는 그 뒤에 추가한 에셋을 적는다.

## 서킷 광고판 (`public/sponsors-*.webp`)

`tools/sponsors.mjs`로 직접 그렸다. 영상이나 방송 화면에서 가져온 그림은 없다.

- DHL, Lenovo, Qatar Airways, Etihad Airways, AWS 도형: [Simple Icons](https://simpleicons.org/) (CC0 1.0)
- 글꼴: Cinzel, Jost, Montserrat, Bitter, Libre Bodoni, [Fontsource](https://fontsource.org/) 배포본 (SIL OFL 1.1)
- 나머지 로고는 도형과 글꼴로 비슷하게 그렸다.

**상표 주의.** 위 라이선스는 도형과 글꼴 파일에만 적용된다. Pirelli, Omega, MSC, Moët & Chandon, Louis Vuitton, TAG Heuer, Aramco, Heineken과 위 회사들의 이름과 로고는 각 회사의 상표이고 사용 허락을 받지 않았다. 이 게임은 이 회사들이나 Formula 1과 관련이 없다.

기존 광고판에 사용한 이름은 다음과 같다. 실제 대회 후원사 목록이나 후원 관계를 나타내지 않는다.

| 코스 | 기존 디자인 5종 |
| --- | --- |
| 스파 | DHL, Pirelli, Omega, MSC, Moët & Chandon |
| 모나코 | Louis Vuitton, Pirelli, Omega, MSC, TAG Heuer |
| 야스 마리나 | Aramco, Pirelli, Omega, DHL, Etihad Airways |
| 스즈카 | Aramco, Pirelli, Omega, DHL, Lenovo |
| 실버스톤 | AWS, Pirelli, Omega, Heineken, Qatar Airways |

## 새 시계·전광판·구조물

- 출발선, 계측 브리지와 피트 벽의 새 디자인은 가상 브랜드 AURVEX(날개 달린 모래시계)와 VLT Chrono(육각 문장)다. 참고 사진의 색과 배치만 참고해 문자·도형으로 그렸다. 시각·랩·순위는 주행 중 계산한다.
- 건물, 지붕, 터널 팬, 격납고와 놀이시설은 `circuit-architecture.js`에서 직접 구성한 근사 형상이다. PC용 변환 도구도 이 형상을 읽는다. 참고 사진이나 다른 게임에서 추출한 모델은 포함하지 않는다.

## 이번 서킷 개편에서 만든 요소

- 스파의 다섯 번째 광고와 실버스톤의 네 번째 광고를 화면에 그릴 때 각각 가상 디자인 ALPENIX와 AERION을 사용한다. 이미지 로딩에 실패하면 KYNTRA, ARC 09, VLT CHRONO를 포함한 대체 도안을 그린다. 광고판의 프레임과 트러스는 `advertising.js`에서 작성했다.
- 요트와 계류 시설은 `track-vehicles.js`에서 절차적으로 생성한다. 형태, 도장, 배치와 대수는 게임용으로 정했다. 외부 선박 모델을 사용하지 않았다.
- 건물의 위치와 윤곽은 기존 [OpenStreetMap 기여자 자료와 ODbL 안내](buildings/LICENSE.md)를 따른다. 추가한 발코니와 차양의 치수, 색상은 추정치다.

## 주행 화면 숫자와 실제 자연환경

- 랩·시간·속도 숫자 글꼴 `public/lap-digits.woff2`: [Michroma](https://github.com/googlefonts/Michroma-font)에서 숫자와 기호만 남겼다. SIL OFL 1.1, [전문](public/lap-digits-OFL.txt).
- 숲 경계, 가로수, 산울타리, 잔디와 추가 건물의 위치: © [OpenStreetMap 기여자](https://www.openstreetmap.org/copyright), ODbL 1.0, [안내](nature/LICENSE.md). 수종과 개별 나무 모양은 일부 태그를 참고해 추정했다.
- 높이: [WRI·Meta High Resolution Canopy Height Maps](https://registry.opendata.aws/dataforgood-fb-forests/) (2024, 원본 영상 © 2016 Maxar), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). 2026년 12월 27일 조회. 주변 약 6m 범위의 위성 영상 기반 추정치를 게임 좌표로 변환하고, 누락값은 인접 수관이나 수종에 맞춰 보완했다.


## 관중석과 2K 표면 자료

- 관람객 이미지 `Supporters.png`는 이 프로젝트를 위해 이미지 생성 도구로 만든 가상 관중 16명의 착석·응원 자세다.
- [Poly Haven](https://polyhaven.com/license)에서 [CC0](https://creativecommons.org/publicdomain/zero/1.0/)으로 공개한 2K 색상 텍스처를 웹 고화질 모드와 Unity 프로젝트에서 공유한다.
  - [aerial_asphalt_01](https://polyhaven.com/a/aerial_asphalt_01)
  - [grass_ground](https://polyhaven.com/a/grass_ground)
  - [gravelly_sand](https://polyhaven.com/a/gravelly_sand)
  - [concrete_wall_004](https://polyhaven.com/a/concrete_wall_004)
  - [asphalt_pit_lane](https://polyhaven.com/a/asphalt_pit_lane)
