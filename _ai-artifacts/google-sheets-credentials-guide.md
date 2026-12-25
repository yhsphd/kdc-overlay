# Google Sheets API 인증 설정 가이드 (`credentials.json`)

> **대상**: Circles in SEOUL 2027 오버레이 백엔드 (`@csl/backend`)  
> **용도**: 비공개 Google 스프레드시트(대회 운영/심판 시트)에서 경기·팀·스케줄 데이터를 **읽기 전용**으로 자동 폴링하기 위한 서비스 계정 인증 설정.

---

## 1. 인증 방식 비교 (왜 Service Account를 권장하는가?)

| 방식 | 비공개 시트 접근 | 무인 장기 안정성 | 설정 난이도 | 오프라인 대회 방송 적합성 |
| --- | :---: | :---: | :---: | --- |
| **Service Account (`credentials.json`)** *(현행 · 권장)* | 가능 (시트별 Viewer 공유) | **최상** (토큰 만료/재로그인 없음) | 보통 | **가장 적합** (스태프 시트 비공개 유지 + 24시간 무인 동작) |
| **Google API Key** | 불가 (**링크 공개 필수**) | **최상** | 매우 쉬움 | 오버레이 전용 공개 사본(`IMPORTRANGE`) 시트를 별도 운영할 때만 권장 |
| **OAuth 2.0 (개인 계정 로그인)** | 가능 | **취약** (GCP 테스트 모드 시 **7일마다 토큰 만료**) | 복잡 | **비추천** (행사 당일 재로그인 요구 사고 위험) |

### 요약 권고
- **스태프 시트를 비공개로 유지하는 경우**: 현행 **Service Account (`credentials.json`)** 방식이 최선입니다.
- **시트를 공개해도 무방하거나 오버레이 전용 공개 뷰 시트를 따로 분리하는 경우**: `credentials.json` 없이 **Google API Key** 1개로 단순화할 수 있습니다.
- **보안 주의**: Service Account를 사용할 때는 `credentials.json`을 **절대 Git에 커밋하거나 `@yao-pkg/pkg` 실행파일(`pkg.assets`) 내부에 번들링하지 말고**, 항상 외부 런타임 디렉터리에서 읽도록 유지해야 합니다.

---

## 2. `credentials.json` 신규 발급 절차 (GCP Console)

### Step 1. Google Cloud 프로젝트 준비
1. [Google Cloud Console](https://console.cloud.google.com/)에 로그인합니다.
2. 상단 프로젝트 선택 드롭다운 → **새 프로젝트(New Project)** 생성 (예: `csl-2027-overlay`).
   - *(기존 프로젝트가 있다면 재사용 가능)*

### Step 2. Google Sheets API 활성화
1. 좌측 메뉴 **API 및 서비스(APIs & Services) → 라이브러리(Library)** 이동.
2. **`Google Sheets API`** 검색 → **사용(Enable)** 클릭.
   - *(Google Drive API는 필요하지 않음)*

### Step 3. 서비스 계정(Service Account) 생성
1. 좌측 메뉴 **IAM 및 관리자(IAM & Admin) → 서비스 계정(Service Accounts)** 이동.
2. 상단 **+ 서비스 계정 만들기(Create Service Account)** 클릭.
3. 기본 정보 입력:
   - 이름: `csl-overlay-reader` (식별 가능한 이름)
   - 설명: `Read-only Google Sheets access for CSL 2027 stream overlay`
4. **만들고 계속하기(Create and continue)** 클릭.
5. **역할(Role) 부여 단계는 건너뛰기(Continue → Done)**:
   - GCP 프로젝트 권한은 필요하지 않습니다. 접근 권한은 개별 스프레드시트 공유로만 부여합니다.

### Step 4. JSON 키 파일(`credentials.json`) 다운로드
1. 생성된 서비스 계정 목록에서 방금 만든 계정의 이메일(`csl-overlay-reader@<project-id>.iam.gserviceaccount.com`) 클릭.
2. 상단 **키(Keys)** 탭 → **키 추가(Add Key) → 새 키 만들기(Create new key)** 클릭.
3. 키 유형 **JSON** 선택 → **만들기(Create)** 클릭.
4. 브라우저에 다운로드된 `.json` 파일의 이름을 **`credentials.json`**으로 변경하여 오버레이 런타임 경로에 배치합니다.
   - *(현재 모노레포 개발 기준: `runtime/credentials.json` — `--data-dir` 옵션으로 지정한 디렉터리)*

### Step 5. Google 스프레드시트에 읽기 전용 권한 공유
1. 대상 Google 스프레드시트를 엽니다.
2. 우측 상단 **공유(Share)** 클릭.
3. Step 4에서 확인한 서비스 계정 이메일(`...@...iam.gserviceaccount.com`)을 입력합니다.
4. 권한을 반드시 **뷰어(Viewer / 읽기 전용)**로 선택하고, **알림 전송 체크 해제** 후 공유합니다.

---

## 3. 동작 확인 및 트러블슈팅

### 정상 동작 확인
- 백엔드 실행 후 로그에 Google Sheets 인증 오류 없이 매치/팀/스케줄이 로드되고 `http://127.0.0.1:3000/json`에 시트 데이터가 채워지면 성공입니다.

### 자주 발생하는 오류
| 오류 메시지 | 원인 | 해결 방법 |
| --- | --- | --- |
| `400 invalid_grant: Invalid grant: account not found` | 과거 프로젝트/서비스 계정이 삭제되었거나 키가 무효화됨 | 위 절차로 서비스 계정 및 `credentials.json` 재발급 |
| `403 The caller does not have permission` | 스프레드시트에 서비스 계정 이메일이 공유되지 않음 | Step 5에서 서비스 계정 이메일을 **뷰어**로 공유 |
| `403 Google Sheets API has not been used in project ...` | GCP 프로젝트에서 Google Sheets API 미활성화 | Step 2에서 `Google Sheets API` 활성화 |
| `ENOENT: no such file or directory, open '...credentials.json'` | 실행 위치(`cwd` 또는 `--data-dir`)에 `credentials.json` 부재 | 파일명 및 배치 경로 확인 |

---

## 4. 보안 체크리스트
- [x] `credentials.json`이 `.gitignore`(`runtime/`)에 포함되어 `git status`에 나타나지 않음
- [x] `apps/backend/package.json`의 `pkg.assets`에 `credentials.json` 미포함 (`1ef12e3` 해결 완료)
- [ ] 스프레드시트 공유 권한이 **뷰어(Viewer)**로 제한되어 있는지 확인 *(2027 본 시트 전환 시 재확인)*
- [ ] 대회 종료 후 더 이상 쓰지 않는 키는 GCP 콘솔 **키(Keys)** 탭에서 삭제(폐기)
