# 가상 AVN 터치 녹화와 회귀 재생 데모 (`avn-can-qa-demo`)

> **보안·가상 환경 고지 (Disclaimer)**  
> 본 프로젝트는 특정 기업·차종·완성차(OEM)의 실제 사양, 소스 코드, CAN ID/DBC, 내부 화면 및 테스트 문서를 전혀 포함하지 않습니다. 공개된 일반 차량용 인포테인먼트(AVN) 동작 개념을 바탕으로, 개인의 SW QA 설계·자동화 역량을 보여주기 위해 독립적으로 구성한 가상 시뮬레이션 데모 환경입니다.

업데이트마다 손으로 반복하는 회귀 확인을 줄이고, 사람은 판단이 필요한 검증에 집중하는 과정을 고민하며 만든 개인 프로젝트입니다. 업무에서 만들거나 사용한 도구가 아니며, AI 에이전트를 활용해 작성했습니다.

- **데모:** https://agagtmdtlr.github.io/avn-can-qa-demo/
- **슬라이드:** https://agagtmdtlr.github.io/avn-can-qa-demo/slides.html (방향키로 넘기기, PDF로 저장)

## 과정

| 단계 | 하는 일 | 맡는 쪽 |
| --- | --- | --- |
| 1. 녹화 | 가상 AVN의 터치와 차량 신호를 누른 순서대로 기록 | 도구 |
| 2. 매크로 저장 | 좌표가 아닌 버튼 이름(`data-testid`)으로 `macros/regression.json`에 저장 | 도구 |
| 3. 기대 결과 | 사양을 보고 어디에 무엇이 보여야 하는지 추가 | 사람 |
| 4. 재생 | 새 버전에서 같은 순서로 누르고 화면과 비교 | 도구 |
| 5. 판정 | 어긋난 곳이 결함인지, 바뀐 사양인지 판단 | 사람 |

### 이렇게 만든 이유와 대가

- **좌표 대신 버튼 이름:** 버튼이 옮겨져도 매크로를 다시 쓸 수 있습니다. 대신 버튼 이름이 바뀌면 매크로를 고쳐야 하고, 버튼이 엉뚱한 자리에 그려진 문제는 찾지 못합니다.
- **고정 대기 대신 상태 확인:** 다음 버튼이 보이면 바로 누르므로, 느려진 버전에서도 중간에 어긋나지 않습니다. 대신 느려진 것 자체는 실패로 알려 주지 않습니다.
- **기대 결과는 따로 추가:** 녹화할 때 보인 화면을 정답으로 삼으면 그때 있던 결함까지 정답이 됩니다.
- **매크로 파일 하나:** 첫 화면의 재생과 Playwright 테스트가 같은 파일을 읽습니다. 단계 형식은 `spec/tc-rules.json`과 같습니다.

### 버전별 결과

| 버전 | 차이 | 매크로 6개 결과 |
| --- | --- | --- |
| v1.0 | 매크로를 녹화한 버전 | 6개 통과 |
| v1.1 | 버튼 위치 변경, 앱이 늦게 열림 | 6개 통과 |
| v1.2 | v1.1과 같은 화면에 결함 2건을 일부러 심음 | M-02, M-03 실패 |

### 다루지 않는 것

실제 차량 기기에는 터치를 보내지 않습니다. 실제 기기에서는 터치를 넣는 방법과 화면을 읽는 방법을 따로 마련해야 합니다. 실제 CAN 통신, 소리, 화면 모양이 깨지는 문제도 확인하지 않습니다.

## 프로젝트 구조

```text
avn-can-qa-demo/
├─ index.html                  # 첫 화면: 녹화부터 판정까지 5단계 안내와 결과
├─ slides.html                 # 같은 내용을 슬라이드 7장으로 보기, 결과와 횟수는 매크로를 재생해서 채움
├─ avn.html                    # 가상 AVN만 있는 화면 (?build=1.0 | 1.1 | 1.2), Playwright 대상
├─ console.html                # 상세 콘솔 (이전 첫 화면, TC-01 ~ TC-08)
├─ js/
│  ├─ avn.js                   # 가상 AVN (검증 대상)
│  ├─ macro.js                 # 녹화와 재생
│  ├─ tour.js                  # 첫 화면의 안내와 결과표
│  └─ slides.js                # 슬라이드 넘기기, PDF 저장, 결과와 횟수 그래프
├─ macros/regression.json      # 녹화한 매크로 6개와 기대 결과
├─ spec/tc-rules.json          # TC-01 ~ TC-08 규칙
├─ tests/e2e/
│  ├─ macros.spec.ts           # 매크로를 세 버전에서 재생
│  ├─ record.spec.ts           # 다시 녹화해도 같은 매크로가 나오는지 확인
│  ├─ tour.spec.ts             # 첫 화면 확인 (컴퓨터, 휴대폰 크기)
│  ├─ slides.spec.ts           # 슬라이드가 첫 화면의 결과와 같은지, PDF가 7쪽인지 확인
│  └─ avn.spec.ts              # 상세 콘솔의 TC-01 ~ TC-08
├─ scripts/
│  ├─ serve.mjs                # 로컬 확인용 정적 서버
│  └─ report-to-github.mjs     # TC 실패 이슈 생성 및 중복 방지 댓글 리포터
└─ .github/workflows/qa.yml    # PR 및 수동 실행 검사
```

## 매크로 추가하기

1. 첫 화면의 "직접 녹화해 보기"에서 녹화하고 기대 결과를 고릅니다.
2. "매크로 파일 받기"로 받은 내용을 `macros/regression.json`의 `macros`에 붙입니다. `id`와 `title`을 정하고, 왜 그 결과가 맞는지 `why`에 적습니다.
3. `npm run test:macro`로 확인합니다.

## 실행 방법

### 1. 웹 데모 열기

`npm start`를 실행하고 `http://127.0.0.1:4173`을 엽니다. 매크로 파일을 읽어야 해서 `index.html`을 파일로 바로 열면 재생되지 않습니다.

상세 콘솔은 URL 쿼리 파라미터를 지원합니다.
  - `?bug=0`: 정상 동작 (기본값)
  - `?bug=1`: R단 후방카메라 중 BT 전화 수신 시 카메라 오버레이 가려짐 결함 주입
  - `?bug=2`: 차속 10 km/h 초과 시 USM 주행 중 조작 제한 미작동 결함 주입
  - `?qa=1`: 수동 결함 제보 패널 자동 열림

예시: `https://agagtmdtlr.github.io/avn-can-qa-demo/console.html?bug=1&qa=1`

### 2. Playwright E2E 및 리포터 로컬 실행

```bash
npm install
npx playwright install chromium

# 녹화 매크로와 첫 화면
npm run test:macro

# 전체, 정상 모드 (전 항목 PASS 기대)
npm run test:e2e

# 결함 주입 모드 (TC-03 또는 TC-08 FAIL 기대)
npm run test:e2e:bug1
npm run test:e2e:bug2

# GitHub Issue 리포터 드라이런 (네트워크 호출 없이 생성 본문 출력)
npm run report:github:dry
```

## 상세 콘솔: `bug_mode` 검증 시나리오

| `bug_mode` | 설명 | 예상 결과 (TC-01 ~ TC-08) | 실패 TC |
| --- | --- | --- | --- |
| `0` | 정상 동작 (우선순위·차속 잠금 규칙 준수) | 8 PASS / 0 FAIL | 없음 |
| `1` | R단 후방카메라 중 BT 전화 수신 시 카메라가 통화 UI에 가려짐 | 7 PASS / 1 FAIL | `TC-03` (Critical / P0) |
| `2` | 차속 10 km/h 초과 시 USM 조작 제한(잠금) 미작동 | 7 PASS / 1 FAIL | `TC-08` (Major / P1) |

## `?qa=1` 수동 제보 패널

상단 `?qa=1` 버튼 또는 URL 쿼리 `?qa=1`로 열 수 있습니다. 제목, 심각도(`Critical/Major/Minor`), 우선순위(`P0/P1/P2`), 재현 빈도(`Always/Intermittent/Rare`)를 입력하면 **현재 AVN 상태 스냅샷(JSON)**이 자동 첨부된 Markdown 미리보기가 생성됩니다.

## `spec/tc-rules.json` (SSOT) 구조

- 모든 TC(`TC-01` ~ `TC-08`)는 단일 파일에서 `expected`, `severity`, `priority`, `frequency`(기본값 및 누적 재실패 정책), `area`, `triageReason`, `impact`, `preconditions`, `steps`를 정의합니다.
- `tests/e2e/avn.spec.ts`가 `spec/tc-rules.json`을 직접 읽어 테스트를 생성·실행합니다.
- `scripts/report-to-github.mjs`가 같은 파일을 읽어 실패 이슈를 생성하며, 이미 열려 있는 동일 `<!-- avn-qa-tc:TC-XX -->` 마커 이슈가 있으면 새 이슈 대신 **누적 재실패 횟수(`avn-qa-fail-count`)를 갱신한 중복 방지 댓글**을 남깁니다 (`1회 Rare`, `2회 Intermittent`, `3회+ Always`).
