# [COMPLETED / ARCHIVED] Milestone 1 실행 계획서 — `main` 기반 모노레포 부트스트랩 & 인라인 리뷰 워크플로우

> **상태**: **완료 및 아카이브 (2026-12-25)** — Step 1.1~1.4 전 항목 완료.  
> **후속 변경 사항**:
> - 로컬 설정/데이터 파일은 `--data-dir` / `runtime/` 격리(`e4795bf`)로 통합 완료.
> - 만료된 2023년 `credentials.json`은 신규 발급 및 `runtime/credentials.json` 배치로 해결 완료.
> - `6. 이후 마일스톤 로드맵`은 [`../02-m3-transport-and-data-contract-plan.md`](../02-m3-transport-and-data-contract-plan.md)의 6단계 마일스톤 체계로 대체됨.

> **최초 작성일**: 2026-12-12  
> **상위 문서**: `00-initial-master-plan.md`  
> **목표 범위**: 한 번에 안전하게 완료 가능한 **1차 작업 단위(Milestone 1)**만 분리. `main`(v2026.3.0) 기반 `csl-2027` 브랜치 생성, `csl-overlay-front` 모노레포 통합, 로컬 구동 검증, 그리고 사용자가 직접 확인·패치할 수 있는 **인라인 코드 리뷰 주석 워크플로우** 준비까지 다룬다.

---

## 1. 반영된 사용자 결정 및 제약사항

| 항목 | 확정 내용 |
| --- | --- |
| **기준 브랜치** | `main` (`v2026.3.0`, Turborepo 모노레포 완료 상태)에서 신규 브랜치 `csl-2027` 생성. KDC 브랜치(`main`, `upstream/*`)는 일절 수정하지 않음. |
| **KDC Cherry-pick 호환성** | 공통 개선(`(core)`)과 CSL 전용 변경(`(csl)`)을 **커밋 및 모듈 단위로 엄격히 분리**하여 추후 KDC 브랜치로 쉽게 `git cherry-pick` 가능하도록 유지. |
| **프론트엔드 통합** | 기존 `csl-overlay-front`의 Git 히스토리는 가져오지 않고 단일 커밋으로 `apps/frontend`에 이관. 기존 레포는 삭제하지 않고 Archive 보관. |
| **GitHub CI/CD** | 1인 전산 오퍼레이터 단독 운용 목적이므로 **제외** (`.github/workflows/release.yml` 비활성화 또는 `csl-2027` 브랜치에서 제거, 로컬 `npm run lint` / `format` / `build` 중심 운용). |
| **시트 및 경기 룰 알고리즘** | 2027 룰 미확정(운영 팀 논의 전)이므로 **기존 시트 구조와 기존 밴픽/대진 알고리즘 수정은 보류**. 개선 피드백은 리뷰 주석/문서로만 기록. |
| **Figma 디자인** | 현재 작업 중인 스케치 수준(비최종, Pixel-Perfect 아님). **UI 디자인 개편은 본 Milestone에서 제외**. |
| **2025 현장 참고** | 점수 차 그래프(`ScoreDiffGraph`)는 현장 버그로 완전 비활성화했던 기능. 나머지 수정은 버그 픽스였음. |
| **로직 수정 방식** | 에이전트가 임의로 로직 버그를 일괄 패치하지 않고, **Google Docs 댓글처럼 인라인 리뷰 주석**을 남겨 사용자가 직접 확인·선택 패치할 수 있도록 제공. |
| **외부 ID 비공개 원칙** | Figma File Key, Google Sheets ID, Notion URL 등 외부 리소스 식별자는 **Git 추적 파일 및 커밋 메시지에 절대 기록하지 않음**. |

---

## 2. 외부 ID(Figma / Sheets) Git 비노출 처리 방안

1. **`.gitignore` 격리 (`local-refs.md`만 제외, 일반 메모는 Git 추적)**
   - `_ai-artifacts/` 내 일반 계획서·리뷰 인덱스 문서는 Git에 포함해 변경 이력을 관리하되, 고유 식별자를 모은 `_ai-artifacts/local-refs.md`(및 `*.local.md`)만 `.gitignore`로 차단.
   - 런타임 시트 ID 및 자격 증명은 gitignore 대상인 `config.yaml`, `credentials.json`에만 기재.
2. **로컬 전용 참조 파일 분리**
   - 에이전트가 참조할 외부 리소스(Figma URL/FileKey, Sheets ID, Notion ID 등)는 `_ai-artifacts/local-refs.md`(gitignored) 한 곳에만 보관.
   - Git에 커밋되는 모든 문서·주석·코드·템플릿에는 `<SHEET_ID>`, `<FIGMA_FILE_KEY>` 같은 플레이스홀더만 사용.

---

## 3. 고도화된 인라인 코드 리뷰 워크플로우 (Google Docs 댓글 방식)

로직 버그·비동기 결함·보안/성능 개선점을 사용자가 코드 문맥 바로 위에서 확인하고 직접 패치할 수 있도록 **3단계 구조화 주석 워크플로우**를 적용한다.

### 3.1 표준 주석 포맷
```js
// REVIEW(csl-2027) [#01 | CRITICAL | bug | scope:csl] `history` computed ref의 `.value` 누락
//   현상: `history[map.value.map_id]`가 항상 undefined를 반환하여 이전 맵 결과·점수차 그래프가 비어 표시됨
//   제안: `history.value?.[map.value?.map_id] ?? defaultValue`로 변경
```
- **태그 규칙**: `REVIEW(csl-2027)` 고정 접두사
- **메타 필드**: `[#<번호> | <심각도> | <분류> | scope:<core|csl>]`
  - 심각도: `CRITICAL` (현장 장애/오표시), `HIGH` (루프 정지/메모리 누수/보안), `MEDIUM` (성능/유지보수), `INFO` (룰 확정 후 검토 보류 항목)
  - 분류: `bug`, `async`, `security`, `perf`, `rule-deferred` (시트/룰 보류 피드백)
  - `scope`: `core` (KDC에도 cherry-pick 가능) vs `csl` (CSL 전용)

### 3.2 IDE "댓글 사이드바"처럼 활용하기
- **VS Code**: `TODO Tree` 확장(또는 `Ctrl+Shift+F` → `REVIEW(csl-2027)`)으로 전체 미해결 댓글 목록을 트리 형태로 탐색.
- **JetBrains (WebStorm / PhpStorm)**: `Settings → Editor → TODO`에 `\bREVIEW\(csl-2027\).*` 패턴 등록 시 하단 `TODO` 탭이 곧바로 Google Docs 댓글 목록처럼 동작.
- **요약 인덱스 미러링**: `_ai-artifacts/review-index.md`에 `#01`~`#N` 체크리스트 + 클릭 가능한 파일/라인 링크를 함께 생성.

### 3.3 Git 오염 방지 및 Resolve(해결) 절차
1. **격리된 리뷰 커밋 생성**: 에이전트가 주석만 추가한 뒤 `chore(review): add inline audit annotations [DO NOT MERGE]` 단일 커밋으로 격리(또는 커밋 없이 working tree에만 배치).
2. **사용자 직접 패치 (Resolve)**:
   - 해당 이슈를 수정한 뒤 주석 블록을 삭제 = 댓글 **Resolve**.
   - 보류하기로 한 이슈(예: `rule-deferred`)는 주석을 `TODO(csl-2027-rule): ...`로 바꾸거나 삭제.
3. **종료 검증 & 깔끔한 커밋**:
   - `REVIEW(csl-2027)` 검색 결과가 0건인지 확인 후, `scope:core` 수정분과 `scope:csl` 수정분을 **별도 커밋으로 분리**하여 커밋.
   - 리뷰 전용 커밋은 최종적으로 `rebase -i`에서 drop하거나 처음부터 unstaged 상태로 운용하면 Git 히스토리가 100% 깨끗하게 유지됨.

---

## 4. KDC Cherry-pick 친화적 Git 전략

```text
upstream/main (v2026.3.0, 0a6011b)
       │
       └── branch: csl-2027
             ├── commit 1: chore(csl): configure monorepo for CSL & remove CI release workflow
             ├── commit 2: chore(csl): replace apps/frontend with csl-overlay-front (SPA)
             ├── commit 3: feat(csl): restore CSL backend data/sheet/control adapters (rules unchanged)
             │   ... (사용자 인라인 리뷰 기반 패치 단계) ...
             ├── commit 4: fix(core): guard SpreadsheetManager polling loops & sheetsApi range typo   ◀ KDC cherry-pick 가능
             ├── commit 5: fix(core): remove fb2k loopback fetch & handle missing albumart 404       ◀ KDC cherry-pick 가능
             ├── commit 6: fix(core): replace deprecated ip/websocket & exclude credentials from pkg ◀ KDC cherry-pick 가능
             └── commit 7: fix(csl): fix frontend ResultDiff/MapBox/ScoreDiffGraph/Postmatch bugs    ◀ CSL 전용
```

- **모듈 경계 원칙**: CSL 전용 백엔드 코드(예: `history` 기록기, `Schedule` 타 경기 폴링, `people.csv` 워처)는 가급적 별도 파일(`cslHistory.js`, `cslSchedule.js` 등)로 분리하고 공통 매니저에서는 최소한의 훅만 호출한다.

---

## 5. Milestone 1 세부 작업 범위 (이번에 실행할 항목)

### Step 1.1 — 브랜치 생성 및 Git 비노출 가드
- [x] 현재 로컬 설정 파일(`config.js`, `streamConfig.js`, `credentials.json`, `mappool.json`, `history.M1.json`, `people.csv`, `badges*.csv`, `players.*`, `_ai-artifacts/`) 유실 방지를 위해 백업 확인 (gitignored untracked 파일은 브랜치 전환 시 유지되나, `main`과 경로 충돌 여부 사전 점검)
- [x] `main` (`0a6011b`)에서 `csl-2027` 브랜치 생성 (실수 푸시 방지를 위해 `origin/main` upstream 추적 해제 완료)
- [x] `.gitignore`에 `_ai-artifacts/local-refs.md` 및 CSL 런타임/시크릿 파일 목록 반영, `.github/workflows/release.yml` 제거(1인 운영 기준 CI/CD 제외)

### Step 1.2 — 모노레포 CSL 이식 (1차 기동 가능 상태)
- [x] 루트 `package.json`, `apps/backend/package.json`의 패키지명/설명/스크립트를 `@csl/backend`, `@csl/frontend`, `csl-overlay`로 정리
- [x] `apps/frontend`의 KDC 프론트엔드 파일 제거 후 `../csl-overlay-front` 내용을 단일 커밋으로 이관 (`vite.config.js`, `package.json`의 `@csl/frontend` 네이밍, 워크스페이스 스크립트 `clean`/`lint`/`format` 정렬)
- [x] `apps/backend/src/entry.js`에 Vue Router SPA fallback 라우트 추가 (`/api`, `/json`, `/socket.io` 제외한 GET 요청 → `public/index.html`)
- [x] 로컬 전용 `apps/backend/config.yaml`, `apps/backend/config_stream.yaml` 생성 (기존 `config.js`, `streamConfig.js` 설정 이관, git 미추적 유지)

### Step 1.3 — CSL 백엔드 호환 복원 (기존 시트·룰 알고리즘 그대로 유지)
- [x] 기존 `Circles-in-SEOUL` (`fb468c4`)에서 업스트림이 revert했던 CSL 고유 백엔드 기능을 **별도 모듈 경계**를 지켜 복원:
  - `session.CSL` (`people`, `teams`, `matches`, `history`) 스키마
  - 기존 CSL 시트 어댑터 (`apps/backend/src/update/dataManagers/spreadsheet/cslSheetAdapter.js`: `N4`/`S4`/`W2`~`W7`, `B3:C`, `Schedule` 타 경기 폴링, `matchSchedule`/`stream_title` 제어 분리 — **기존 알고리즘 수정 보류**)
  - `ControlManager`의 `people.csv` 감시 및 `titleUpdate` / `scheduleUpdate` / `showPersonCards` 핸들러 (업스트림에 이미 유지 확인)
  - `GosumemoryManager`의 `history.<match_code>.json` 기록 모듈 (`apps/backend/src/update/dataManagers/cslHistory.js`)
- [x] 루트 `npm install` → `npm run lint` (2/2 통과) 및 개발 기동 스모크 테스트 완료 *(실측 확인 사항 2건 아래 참고)*
  - `apps/frontend` `vite build` 시 gitignore 대상 상용 폰트(`apps/frontend/src/assets/fonts/Novecento/Novecento UltraBold.woff2`) 미배치로 `ENOENT` 발생 → 폰트 파일 배치 필요 (`vite dev` 및 라우트 `/`, `/control`, `/overlay/banpick` 200 OK 확인됨)
  - 백엔드 기동 시 `osu!api v2` 인증·`history.M1.json`·`mappool.json` 로드 및 `:3000` 기동 성공 후, 기존 2023년 `credentials.json` 서비스 계정이 `400 invalid_grant: account not found` 반환 → `SpreadsheetManager` `.catch()` 미구현으로 프로세스 크래시 재현 확인(Step 1.4 리뷰 대상)

### Step 1.4 — 코드베이스 전역 인라인 리뷰 주석 생성 (`REVIEW(csl-2027)`)
- [x] 실제 로직 코드는 건드리지 않고, 아래 항목들(총 25개 이슈 / 34개 위치)에 대해 정확한 파일/라인 위치에 `// REVIEW(csl-2027)` 주석 삽입 + `_ai-artifacts/review-index.md` 인덱스 생성:
  - **프론트엔드 버그 (`scope:csl`)**: `ResultDiffComponent.vue`, `MapBox.vue`, `ScoreDiffGraph.vue`, `PostmatchScene.vue`, `CountdownScene.vue`, `IngameBar.vue`, `IngameBottomBar.vue`, `utils.js`(`deepMerge`/`pageSwitcher`), 씬별 `onUnmounted` 누락, `base.css`, `AnalysisScene.vue`
  - **백엔드 공통 결함/보안 (`scope:core`)**: `sheetsApi.js` `"range"` 오타, `SpreadsheetManager` 폴링 `.catch()` 누락, `foo_controlserver` x64 미지원 → `foo_beefweb` `/api/artwork/current` 단일화(실측 검증 완료), `Fb2kManager` 루프백 폴링 및 `.catch()` 누락, `gosumemory.js` `taskDone` 데드코드, `cslHistory.js` 동기 `writeFileSync` 위험, `ip`/`websocket` 의존성 및 `pkg.assets` `credentials.json` 노출, `cors: "*"` + 컨트롤 무인증, 100ms 풀 브로드캐스트 병목
  - **시트/룰 보류 피드백 (`rule-deferred`)**: `Mappool` 4컬럼 스키마(`mappool.json` 의존), `Schedule` `M1`~`M5` 하드코딩 및 고정 `slice` 인덱스, `Teams` 1v1 구조 정리, `BracketsComponent`/`order.js` 룰 하드코딩
  - **격리 커밋 분리**: 인덱스/계획서(`docs(csl):`)와 소스 주석(`chore(review): ... [DO NOT MERGE]`)을 별도 커밋으로 격리 완료

---

## 6. 이후 마일스톤 로드맵 (본 작업 범위 외 — 순차 진행)

- **Milestone 2 — 인라인 리뷰 패치 & 안정화**:
  - 사용자가 `REVIEW(csl-2027)` 항목을 직접 검토·패치 (`(core)` / `(csl)` 커밋 분리)
  - `ScoreDiffGraph` 재활성화 여부 검증, 로컬 Mock / Replay 모드 구축
- **Milestone 3 — 통신 · 백엔드 계층 아키텍처 대개편 (별도 상세 설계서 선행 작성)**:
  - 백엔드 외부 통신 클라이언트 계층(`src/clients/`) 도입 및 `entry.js` 기반 DI 통일:
    - `#04` 통합: `BeefwebClient` (`src/clients/beefweb.js`) 분리, 자기 서버 HTTP 루프백 폴링 제거 및 Beefweb SSE(`/api/query/updates`) 전환
    - `TosuClient` (`src/clients/tosu.js`) 분리 및 `tosu` v2 (`/websocket/v2`) 전환
    - `SheetsClient` (`SlottedSheetsFetcher` + `GoogleAuth`) / `OsuApiClient` 계층 정리 (`session` 상태 매니저와 외부 I/O 어댑터 경계 확립)
  - `100ms` 풀 브로드캐스트 & `deepMerge`/`intObjectToArray` 폐기 → `sync` / `live` / `state` / `history` 채널 분리
  - `GPD Win Max 2` (TDP 25~28W) 부하·지연(`T-10` < 100ms) 최적화
- **Milestone 4 — CSL 2027 룰·디자인 확정 반영 · 신규 Control 체계 & 운영 연동**:
  - 운영 팀 확정 2027 시트·룰 반영, 최종 Figma 디자인 적용
  - **신규 Control 체계 구축 (`apps/control` + Companion + `#05` 보안 통합)**:
    - `apps/frontend`(순수 1920×1080 OBS 오버레이)와 분리된 태블릿/노트북용 별도 웹 앱 `apps/control` (PWA, 터치 최적화 UI) 구축
    - 백엔드 제어 계층 단일화(Socket.IO `control` + `POST /api/control/*` REST API) 및 `Bitfocus Companion` / `MiraBox 293S` 원터치 연동 (`T-17`)
    - `#05` 통합 해결: `config.yaml`의 `controlToken` 기반 공통 제어 인증(OBS 오버레이 읽기는 무인증 유지) 및 프로덕션 CORS 제한 적용
  - 웹캠 폴백, 실장비 Prove Items (`T-10`, `T-17`, `T-26`, `T-27`, `T-28`) 검증
