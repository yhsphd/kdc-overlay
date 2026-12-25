# CSL 2027 코드베이스 인라인 리뷰 인덱스 (`REVIEW(csl-2027)`)

> **작성일**: 2026-12-13  
> **대상 브랜치**: `csl-2027`  
> **용도**: 코드 전역에 삽입된 `REVIEW(csl-2027)` 인라인 주석(총 25개 이슈 / 34개 위치)의 전체 체크리스트.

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
| `#01` | **HIGH** | `async` | `core` | `apps/backend/src/update/dataManagers/spreadsheet/index.js:41` | ~~Google Sheets 폴링 루프 및 `matchChanged()` `.catch()` 누락~~ **(해결 완료: `4eccbc2`)** |
| `#02` | **HIGH** | `bug` | `core` | `apps/backend/src/update/dataManagers/spreadsheet/sheetsApi.js:15` | ~~`range.includes("!") ? "range"` 문자열 리터럴 오타~~ **(해결 완료)** |
| `#03` | **HIGH** | `bug/compat` | `core` | `apps/backend/src/api/fb2k/index.js:9`, `:37` | ~~`foo_controlserver` x64 미지원 + `albumart` 부재 시 영구 대기~~ **(해결 완료: `8f33d7b`)** |
| `#04` | **HIGH** | `async/perf` | `core` | `apps/backend/src/update/dataManagers/fb2k.js:12` | ~~200ms 자기 서버 HTTP 루프백 폴링 + `.catch()` 누락~~ → **`src/clients/beefweb.js` DI 분리 + Beefweb SSE(`/api/query/updates`) + 로컬 위치 보간으로 완전 해결** |
| `#05` | **HIGH** | `security` | `core` | `apps/backend/src/entry.js:17`, `apps/backend/src/update/dataManagers/control/index.js:21` | Socket.IO `cors: "*"` 및 `control` 이벤트 무인증 → **Milestone 4 신규 Control 체계(`apps/control` PWA + Companion HTTP API) 구축 시 `controlToken` 인증 및 CORS 제한 통합 적용 예정** |
| `#06` | **HIGH** | `security` | `core` | `apps/backend/src/index.js:99` (`apps/backend/package.json` `pkg.assets`) | ~~`pkg.assets`에 `"credentials.json"` 포함~~ **(해결 완료: `1ef12e3`)** |
| `#07` | **MEDIUM** | `deps/security` | `core` | `apps/backend/src/entry.js:3`, `apps/backend/src/update/dataManagers/gosumemory.js:1` | ~~취약/단종 패키지 `ip` / `websocket`~~ → **Node 내장 `os.networkInterfaces()` / `WebSocket` 교체 완료 (`1ef12e3`)** |
| `#08` | **MEDIUM** | `async/perf` | `csl` | `apps/backend/src/update/dataManagers/cslHistory.js:35` | ~~인게임 1초마다 `fs.writeFileSync` 동기 덮어쓰기~~ → **비동기 원자적 저장(`tmp`→`rename`) + 직렬 큐 + 5초 디스크 플러시 적용 완료** |
| `#09` | **MEDIUM** | `async` | `core` | `apps/backend/src/update/dataManagers/gosumemory.js:142` | ~~`taskDone` 비동기 플래그 데드코드 버그~~ → **맵 변경/SR 조회 상태 분리 + 중복 호출 가드 + 5초 실패 쿨다운 적용 완료** |
| `#10` | **MEDIUM** | `async` | `csl` | `apps/backend/src/update/dataManagers/control/index.js:32` | ~~`people.csv` 감시 `.catch()` 누락 및 `all` 이벤트 중복 실행~~ → **`loadPeopleList()` 안전 로드 + `ignoreInitial`/`awaitWriteFinish`/`unlink` 처리 완료** |
| `#11` | **HIGH** | `perf` | `core` | `apps/backend/src/update/index.js:25` | 100ms 전체 `session` 풀 브로드캐스트 병목 (Milestone 3 채널 분리 대상) |
| `#12` | **INFO** | `rule-deferred` | `csl` | `apps/backend/src/update/dataManagers/spreadsheet/index.js:154` | `Mappool` 시트 4컬럼 스키마 불일치 → `mappool.json` 수동 의존 (2027 시트 확정 후 개선 검토) |
| `#13` | **INFO** | `rule-deferred` | `csl` | `apps/backend/src/update/dataManagers/spreadsheet/cslSheetAdapter.js:58` | `Schedule` 시트 `M1`~`M5` 브래킷 및 고정 `slice` 인덱스 하드코딩 (2027 룰 확정 후 일반화) |
| `#14` | **INFO** | `rule-deferred` | `csl` | `apps/backend/src/update/dataManagers/spreadsheet/index.js:85` | KDC 2v2 유산 `players[1]`(`uid2`) 더미 슬롯 생성 (2027 포맷 확정 후 정리) |

---

## 2. 프론트엔드 (`apps/frontend`) — `#15` ~ `#25`

| ID | 등급 | 분류 | Scope | 위치 | 요약 |
| :---: | :---: | :---: | :---: | --- | --- |
| `#15` | **CRITICAL** | `bug` | `csl` | `apps/frontend/src/components/ResultDiffComponent.vue:33`, `apps/frontend/src/components/MapBox.vue:47` | `history` computed ref `.value` 누락 → 이전 맵 결과·그래프 항상 빈 값 (2025 현장 장애 원인) |
| `#16` | **CRITICAL** | `bug` | `csl` | `apps/frontend/src/components/ScoreDiffGraph.vue:19` | `minX/maxX/minY/maxY` 비반응형 상수 + 0-span `viewBox` (2025 현장 비활성화 기능) |
| `#17` | **CRITICAL** | `bug` | `csl` | `apps/frontend/src/views/Scenes/PostmatchScene.vue:37` | `maxPages`가 `computed`가 아니어서 `0` 고정 → 페이지 전환 불가 |
| `#18` | **HIGH** | `bug` | `csl` | `apps/frontend/src/views/Scenes/CountdownScene.vue:35` | `Object.keys()` 문자열 키에 `.schedule` 접근 + 초기 undefined 가드 누락 |
| `#19` | **HIGH** | `bug` | `csl` | `apps/frontend/src/components/Boxes/IngameBar.vue:36` | `(ov.bo ? ov.bo : 0 + 1) / 2 + 1` 삼항 연산자 우선순위 오류 (P1/P2 모두) |
| `#20` | **HIGH** | `bug` | `csl` | `apps/frontend/src/components/Boxes/IngameBottomBar.vue:16` | `computed` 내부 자기참조 및 `liveScoresBak` 사이드이펙트 변이 → `watch`로 분리 |
| `#21` | **HIGH** | `perf/bug` | `csl` | `apps/frontend/src/assets/utils.js:64`, `:145` | `deepMerge` 배열→객체 오염 + `intObjectToArray` 우회, `pageSwitcher` 타이머 미해제 |
| `#22` | **MEDIUM** | `async/memory` | `csl` | `apps/frontend/src/views/Scenes/CameraScene.vue:25`, `apps/frontend/src/components/Camera/PersonCard.vue:15`, `apps/frontend/src/views/Scenes/CountdownScene.vue:61` | `socket.on`, `setInterval`, `setTimeout`의 `onUnmounted` 미해제 및 언마운트 후 null ref 위험 |
| `#23` | **MEDIUM** | `perf/build` | `csl` | `apps/frontend/src/assets/base.css:44`, `:83` | `Novecento` 폰트 빌드 타임 참조(`ENOENT`), 개발용 `testbg.png` 활성 상태, `backdrop-filter: blur(12px)` GPU 부하 점검 |
| `#24` | **MEDIUM** | `arch` | `csl` | `apps/frontend/src/views/Scenes/AnalysisScene.vue:6` | `badges_separated.csv` 정적 번들(`?raw`) 포함 → 백엔드 `runtime/` 서빙으로 분리 권장 |
| `#25` | **INFO** | `rule-deferred` | `csl` | `apps/frontend/src/components/BracketsComponent.vue:18`, `apps/frontend/src/stores/order.js:19` | 6강(`M1`~`M5`) 브래킷 및 ABBA 4밴 규칙 하드코딩 (2027 룰 확정 후 일반화) |

---

## 3. 실측 확인된 `foo_beefweb` 0.10 API 메모 (`#03`, `#04` 참고)
- 확인 환경: 로컬 `foobar2000 2.25.10` + `foo_beefweb 0.10` (`127.0.0.1:8880`)
- `GET /api/query?player=true&trcolumns=%25artist%25,%25title%25` → `player.activeItem.{playlistId, index, position, duration, columns}`, `player.playbackState` 정상 응답
- `GET /api/artwork/current` → **`200 OK`** (`Content-Type: image/jpeg` 등 원본 포맷 그대로 반환)
- `GET /api/artwork/{playlistId}/{itemIndex}` → **`200 OK`** (특정 트랙 지정 조회 가능)
- *(주의: 쿼리 파라미터 형식 `/api/artwork?playlistId=...`는 `404`이므로 반드시 path parameter 또는 `/api/artwork/current` 사용)*
