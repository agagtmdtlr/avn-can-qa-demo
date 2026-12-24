# AVN·CAN 가상 검증 데모 콘솔 (`avn-can-qa-demo`)

> **보안·가상 환경 고지 (Disclaimer)**  
> 본 프로젝트는 특정 기업·차종·완성차(OEM)의 실제 사양, 소스 코드, CAN ID/DBC, 내부 화면 및 테스트 문서를 전혀 포함하지 않습니다. 공개된 일반 차량용 인포테인먼트(AVN) 동작 개념을 바탕으로, 개인의 SW QA 설계·자동화 역량을 보여주기 위해 독립적으로 구성한 가상 시뮬레이션 데모 환경입니다.

추상화된 가상 CAN 이벤트(`IGN_ON`, `GEAR_R`, `SPEED_KMH` 등)를 입력해 우선순위 상태 머신(`IGN Off > 후방카메라(R단) > 통화(BT Call) > VR > AV/USM`)을 검증하고, 단일 진실 공급원(`spec/tc-rules.json`)으로 **UI 내장 검증**, **Playwright E2E**, **GitHub Issue 자동 제보·중복 방지**를 통합한 QA 포트폴리오 패키지입니다.

## 프로젝트 구조

```text
avn-can-qa-demo/
├─ index.html                  # 단일 파일 인터랙티브 웹 데모 (GitHub Pages 정적 배포 가능)
├─ spec/
│  └─ tc-rules.json            # TC-01 ~ TC-08 단일 진실 공급원(SSOT)
├─ tests/
│  └─ e2e/avn.spec.ts          # spec/tc-rules.json 기반 Playwright E2E 테스트
├─ scripts/
│  └─ report-to-github.mjs     # 실패 이슈 생성 및 중복 방지 댓글(누적 frequency) 리포터
├─ playwright.config.ts        # retries: 0, list/json/html 리포터 설정
├─ package.json                # 의존성 및 실행 스크립트
└─ .github/workflows/qa.yml    # PR 및 workflow_dispatch(bug_mode) CI 파이프라인
```

## 실행 방법

### 1. 웹 데모 바로 열기
- `index.html`을 브라우저에서 직접 열거나 GitHub Pages로 정적 배포합니다.
- URL 쿼리 파라미터 지원:
  - `?bug=0` — 정상 동작 (기본값)
  - `?bug=1` — R단 후방카메라 중 BT 전화 수신 시 카메라 오버레이 가려짐 결함 주입
  - `?bug=2` — 차속 10 km/h 초과 시 USM 주행 중 조작 제한 미작동 결함 주입
  - `?qa=1` — 수동 결함 제보 패널 자동 열림

예시: `https://<username>.github.io/avn-can-qa-demo/?bug=1&qa=1`

### 2. Playwright E2E 및 리포터 로컬 실행

```bash
npm install
npx playwright install chromium

# 정상 모드 (전 항목 PASS 기대)
npm run test:e2e

# 결함 주입 모드 (TC-03 또는 TC-08 FAIL 기대)
npm run test:e2e:bug1
npm run test:e2e:bug2

# GitHub Issue 리포터 드라이런 (네트워크 호출 없이 생성 본문 출력)
npm run report:github:dry
```

## `bug_mode` 검증 시나리오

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

## 새 GitHub 저장소에 Push하는 3줄 명령어

```bash
git init && git add . && git commit -m "feat: initial AVN·CAN QA demo package"
git branch -M main && git remote add origin https://github.com/<your-username>/avn-can-qa-demo.git
git push -u origin main
```
