# CSL 2027 코드베이스 인라인 리뷰 인덱스 (`REVIEW(csl-2027)`)

> **최초 작성일**: 2026-12-13 / **최종 갱신**: 2026-12-27 (`csl-2027` — Step 3.5 `#18`, `#21`, `#22` 해결)  
> **대상 브랜치**: `csl-2027`  
> **진행 요약 (총 25건)**:
> - **백엔드 (`#01`~`#14`)**: 해결 완료 **10건** (`#01`~`#04`, `#06`~`#11`) · M5 예정 **1건** (`#05`) · 2027 룰 확정 대기 **3건** (`#12`~`#14`)
> - **프론트엔드 (`#15`~`#25`)**: 해결 완료 **3건** (`#18`, `#21`, `#22`) · M4 신규 3씬 전면 교체 시 자연 폐기 **5건** (`#15`~`#17`, `#19`, `#20`) · M4 디자인/데이터 정리 **2건** (`#23`, `#24`) · 2027 룰 확정 대기 **1건** (`#25`)

---

## IDE 사용 방법 (Google Docs 댓글처럼 탐색하기)
- **VS Code**: `Ctrl+Shift+F`에서 `REVIEW(csl-2027)` 검색 또는 `TODO Tree` 확장에 태그 추가
- **JetBrains (WebStorm / PhpStorm)**: `Settings → Editor → TODO`에 `\bREVIEW\(csl-2027\).*` 패턴 추가
- **Resolve(해결) 방법**: 해당 코드를 직접 수정한 뒤 `REVIEW(csl-2027)` 주석 블록을 삭제하세요.
- **KDC Cherry-pick 팁**: `scope:core` 항목은 `fix(core): ...` / `refactor(core): ...` 커밋으로, `scope:csl` 항목은 `fix(csl): ...` 커밋으로 분리해 커밋하면 추후 KDC 브랜치로 충돌 없이 `git cherry-pick`할 수 있습니다.
- **완료 검증**: 작업 완료 후 전체 검색에서 `REVIEW(csl-2027)`가 0건인지 확인하세요.

---

## 1. 백엔드 (`apps/backend`) — `#01` ~ `#14`

| ID | 등급 | 분류 | Scope | 위치 | 요약 |
| :---: | :---: | :---: | :---: | --- | --- |
| `#01` | **HIGH** | `async` | `core` | `apps/backend/src/update/dataManagers/spreadsheet/index.js` | ~~Google Sheets 폴링 루프 및 `matchChanged()` `.catch()` 누락~~ **(해결 완료: `07175cf`)** |
| `#02` | **HIGH** | `bug` | `core` | `apps/backend/src/clients/sheets.js` *(구 `sheetsApi.js`)* | ~~`range.includes("!") ? "range"` 문자열 리터럴 오타~~ **(해결 완료: `1ef12e3`)** |
| `#03` | **HIGH** | `bug/compat` | `core` | `apps/backend/src/api/fb2k/index.js` | ~~`foo_controlserver` x64 미지원 + `albumart` 부재 시 영구 대기~~ **(해결 완료: `8f33d7b`)** |
| `#04` | **HIGH** | `async/perf` | `core` | `apps/backend/src/update/dataManagers/fb2k.js` | ~~200ms 자기 서버 HTTP 루프백 폴링 + `.catch()` 누락~~ **(해결 완료: `a251fef` — `clients/beefweb.js` DI + SSE + 로컬 보간 + `/nowplaying` 제거)** |
| `#05` | **HIGH** | `security` | `core` | `apps/backend/src/entry.js`, `apps/backend/src/update/dataManagers/control/index.js` | Socket.IO `cors: "*"` 및 `control` 이벤트 무인증 → **Milestone 5 신규 Control 체계(`apps/control` PWA + Companion HTTP API) 구축 시 `controlToken` 인증 및 CORS 제한 통합 적용 예정** |
| `#06` | **HIGH** | `security` | `core` | `apps/backend/package.json` (`pkg.assets`) | ~~`pkg.assets`에 `"credentials.json"` 포함~~ **(해결 완료: `1ef12e3`)** |
| `#07` | **MEDIUM** | `deps/security` | `core` | `apps/backend/src/entry.js`, `apps/backend/src/clients/tosu.js` | ~~취약/단종 패키지 `ip` / `websocket`~~ **(해결 완료: `1ef12e3` — Node 내장 `os.networkInterfaces()` / `WebSocket`)** |
| `#08` | **MEDIUM** | `async/perf` | `csl` | `apps/backend/src/update/dataManagers/cslHistory.js` | ~~인게임 1초마다 `fs.writeFileSync` 동기 덮어쓰기~~ **(해결 완료: `0118f01` — 비동기 원자적 저장 `tmp`→`rename` + 직렬 큐 + 5초 플러시)** |
| `#09` | **MEDIUM** | `async` | `core` | `apps/backend/src/update/dataManagers/tosu.js` *(구 `gosumemory.js`)* | ~~`taskDone` 비동기 플래그 데드코드 버그~~ **(해결 완료: `e3b307e` + `a251fef` `difficulty_rating` 필드 교정)** |
| `#10` | **MEDIUM** | `async` | `csl` | `apps/backend/src/update/dataManagers/control/index.js` | ~~`people.csv` 감시 `.catch()` 누락 및 `all` 이벤트 중복 실행~~ **(해결 완료: `0118f01`)** |
| `#11` | **HIGH** | `perf` | `core` | `apps/backend/src/update/index.js` | ~~100ms 전체 `session` 풀 브로드캐스트 병목~~ **(해결 완료: M3 Step 3.3 — `sync`/`live`(33ms 스로틀)/`state`(SHA-256 diff, `chat` 100줄 cap)/`history:update` 채널 분리)** |
| `#12` | **INFO** | `rule-deferred` | `csl` | `apps/backend/src/update/dataManagers/spreadsheet/index.js` | `Mappool` 시트 4컬럼 스키마 불일치 → `mappool.json` 수동 의존 (Milestone 5, 2027 시트 확정 후 개선 검토) |
| `#13` | **INFO** | `rule-deferred` | `csl` | `apps/backend/src/update/dataManagers/spreadsheet/cslSheetAdapter.js` | `Schedule` 시트 `M1`~`M5` 브래킷 및 고정 `slice` 인덱스 하드코딩 (Milestone 5, 2027 룰 확정 후 일반화) |
| `#14` | **INFO** | `rule-deferred` | `csl` | `apps/backend/src/update/dataManagers/spreadsheet/index.js` | KDC 2v2 유산 `players[1]`(`uid2`) 더미 슬롯 생성 (Milestone 5, 2027 포맷 확정 후 정리) |

---

## 2. 프론트엔드 (`apps/frontend`) — `#15` ~ `#25`

| ID | 등급 | 분류 | Scope | 위치 | 요약 |
| :---: | :---: | :---: | :---: | --- | --- |
| `#15` | **CRITICAL** | `bug` | `csl` | `ResultDiffComponent.vue`, `MapBox.vue` | `history` computed ref `.value` 누락 → **M4 `Post-match`/`Ban&Pick` 2027 전면 교체 시 폐기·재작성** |
| `#16` | **CRITICAL** | `bug` | `csl` | `ScoreDiffGraph.vue` | `minX/maxX/minY/maxY` 비반응형 상수 + 0-span `viewBox` → **M4 `Post-match (Final)` 2027 신규 그래프 컴포넌트로 재작성** |
| `#17` | **CRITICAL** | `bug` | `csl` | `PostmatchScene.vue` | `maxPages` 비반응형 고정 → **M4 `Post-match (Final)` 전면 교체 시 폐기·재작성** |
| `#18` | **HIGH** | `bug` | `csl` | `CountdownScene.vue` | ~~`Object.keys()` 문자열 키 `.schedule` 접근~~ **(해결 완료: M3 Step 3.5 — `m[a]?.schedule` 정렬 및 초기 undefined 가드)** |
| `#19` | **HIGH** | `bug` | `csl` | `IngameBar.vue` | `(ov.bo ? ov.bo : 0 + 1) / 2 + 1` 우선순위 오류 → **M4 `Ingame` UI 전면 교체 시 폐기** |
| `#20` | **HIGH** | `bug` | `csl` | `IngameBottomBar.vue` | `computed` 자기참조 및 사이드이펙트 변이 → **M4 `Ingame` UI 전면 교체 시 폐기** |
| `#21` | **HIGH** | `perf/bug` | `csl` | `apps/frontend/src/assets/utils.js` | ~~`deepMerge` 배열→객체 오염 + `intObjectToArray` 우회, `pageSwitcher` 타이머 미해제~~ **(해결 완료: M3 Step 3.5 — `shallowRef` 도메인 스토어 + `usePageSwitcher` Composable 전환)** |
| `#22` | **MEDIUM** | `async/memory` | `csl` | `CameraScene.vue`, `PersonCard.vue`, `CountdownScene.vue` | ~~`socket.on`/`setInterval`/`setTimeout` `onUnmounted` 미해제~~ **(해결 완료: M3 Step 3.5 — 기존 6씬 및 `TimerSetControl` 전원 `onUnmounted` 정리)** |
| `#23` | **MEDIUM** | `perf/build` | `csl` | `apps/frontend/src/assets/base.css` | `Novecento` 폰트 빌드 타임 `ENOENT`, `testbg.png`, `backdrop-filter` → **M4 디자인 토큰 정비 시 해결** |
| `#24` | **MEDIUM** | `arch` | `csl` | `AnalysisScene.vue` | `badges_separated.csv` 정적 번들 포함 → **M3.5/M4 데이터 정리 시 분리 검토** |
| `#25` | **INFO** | `rule-deferred` | `csl` | `BracketsComponent.vue`, `stores/order.js` | 6강(`M1`~`M5`) 브래킷 및 ABBA 4밴 규칙 하드코딩 → **Milestone 5 (2027 룰 확정 후 일반화)** |

---

## 3. 실측 확인된 `foo_beefweb` 0.10 API 메모 (`#03`, `#04` 참고)
- 확인 환경: 로컬 `foobar2000 2.25.10` + `foo_beefweb 0.10` (`127.0.0.1:8880`)
- `GET /api/query/updates?player=true&trcolumns=%25artist%25,%25title%25` → **SSE 스트림** (재생 중 ~1Hz + 상태 변경 즉시 푸시, 정지/일시정지 중 0Hz). 현재 `BeefwebClient`가 단독 사용.
- `GET /api/artwork/current` → **`200 OK`** (`Content-Type: image/jpeg` 등 원본 포맷 그대로 반환, `/api/fb2k/albumart` 프록시에서 사용).
- *(주의: 쿼리 파라미터 형식 `/api/artwork?playlistId=...`는 `404`이므로 반드시 `/api/artwork/current` 또는 path parameter 형식 사용)*
