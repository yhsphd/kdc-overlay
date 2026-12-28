# Milestone 3 상세 실행 계획서 — 통신 · 클라이언트 계층 개편 및 2027 데이터 계약

> **최초 작성일**: 2026-12-22 / **최종 갱신**: 2026-12-27  
> **상위 문서**: `legacy/00-initial-master-plan.md`, `legacy/01-monorepo-bootstrap-and-audit-plan.md`  
> **기준 커밋**: `csl-2027` (`03ad6f5` + Step 3.5 구현 완료)  
> **외부 참조**: `_ai-artifacts/local-refs.md` (gitignored)

---

## 1. 현시점(2026-12-22) 기준 개발 단계 재판단

프론트엔드 2027 디자인 개편이 약 80% 완료(`Post-match (Final)` 확정, `Ingame` Var 5 및 `Ban&Pick` 후보 도출)됨에 따라, 기존 4단계 로드맵을 **이중 작업 없이 최단 경로로 완성할 수 있는 6단계**로 재편성한다.

| 단계 | 명칭 | 현재 상태 | 핵심 범위 및 판단 근거 |
| :---: | --- | :---: | --- |
| **Milestone 1** | 모노레포 통합 · 런타임 격리 · 코드 감사 | ✅ **완료** | `main`(v2026.3.0) 기반 `csl-2027` 브랜치, `apps/backend` + `apps/frontend`, `--data-dir`/`runtime/`, `#01`~`#25` 인라인 리뷰 주석 |
| **Milestone 2** | 백엔드 핵심 버그 · 안정성 보완 | ✅ **완료** *(구 프론트 패치 중단)* | 백엔드 `#01`~`#03`, `#04`(임시 `.catch`), `#06`~`#10` 완료. 구 2025 프론트 버그(`#15`~`#24`)는 2027 전면 리디자인과 겹치므로 **불필요한 사전 리팩터링을 중단**하고 M3(스토어)/M4(신규 UI)에 흡수 |
| **Milestone 3** | **통신 · 클라이언트 계층 · 2027 데이터 계약 & Mock 기반** | ✅ **완료** *(Step 3.1~3.5 완료)* | `src/clients/` DI 분리(`#04`) ✅, `tosu` v2 ✅, 2027 히스토리 스키마(`hits` 4종 + `breaks`) & REST API ✅, 도메인 분리 통신(`#11`) ✅, 로컬 Mock 시뮬레이터 ✅, 프론트 신규 Pinia 스토어(`#21` 폐기) & `JsonTree` ✅ |
| **Milestone 4** | **CSL 2027 프론트엔드 리디자인 구현** | ⏳ **M3 직후** | 공통 2027 토큰·헤더·타임라인 컴포넌트 + 확정된 2027 씬(`Post-match` → `Ingame` → `Ban&Pick` → 재사용/개편 확정 씬) 순차 구현 및 미사용 씬 정리 |
| **Milestone 5** | **신규 Control (`apps/control` PWA) · Companion · 2027 시트/룰** | ⏳ **운영 룰 확정 후** | 태블릿/노트북용 `apps/control` PWA 분리, `POST /api/control/*` + `Bitfocus Companion`(`T-17`), `#05`(`controlToken`/CORS) 통합, 2027 확정 시트·룰(`#12`~`#14`, `#25`) 반영 |
| **Milestone 6** | **실장비 리허설 & Prove Items 검증** | ⏳ **현장 전** | `GPD Win Max 2`(25~28W) `T-10`(<100ms), `T-17`, `T-26`(`EPSON EB-1985WU`), `T-27`, `T-28`(4~6시간) 검증 및 증빙 기록 |

### 왜 지금 Milestone 3부터 진행하는가?
1. **2027 디자인이 요구하는 신규 백엔드 데이터 계약이 확정됨**: Figma `Post-match (Final)`에서 기존 백엔드에 없던 `hits(300/100/50/0)`과 `comboBreaks` 마커가 필요함이 확인됨.
2. **프론트엔드 이중 작업 원천 차단**: Milestone 4에서 새 2027 씬들을 구현하기 전에 통신 프로토콜과 Pinia 스토어(`deepMerge`/`intObjectToArray` 제거)를 먼저 교체해 두면, 새 씬을 처음부터 최종 데이터 계층 위에 바로 구축 가능.
3. **오프라인 개발 속도 극대화**: 로컬 Mock/Replay 모드를 M3에 포함하면 `osu!tourney`/`tosu`/Sheets 없이도 M4 UI 개발과 애니메이션 검증을 즉각 반복 가능.

---

## 2. Figma `CSL 2027` 현황 분석 (Figwright 실측, 2026-12-22 기준)

### 2.1 디자인 토큰 (`get_variable_defs` 기준)
- `CSL Red (Normal)`: `#CD2E3A` / `CSL Red (Brighter)`: `#D1564F`
- `CSL Blue (Normal)`: `#0047A0` / `CSL Blue (Brighter)`: `#6973B9`
- `CSL Main Grey (BG)`: `#1C1719` *(2027 신규 메인 배경 톤 — 기존 글래스모피즘/강한 `backdrop-filter` 대신 샤프 다크 LAN 스타일로 전환되어 OBS GPU 부하 면에서도 유리)*

### 2.2 씬별 디자인 진행 상태 및 데이터 요구사항
| 씬 영역 | Figma 상태 (2026-12-22) | 주요 노드 ID | 데이터/컴포넌트 시사점 |
| --- | --- | --- | --- |
| **Post-match** | **2027 Final 확정** (+ 전용 Components 시트 존재) | `5094:9971` (Final), `5094:12029` (Components) | **신규 데이터 필요**: `hits(300/100/50/0)`, `comboBreaks` 그래프 마커, `DIFF SPIKE` 음영, 캐러셀(이전/현재/다음 맵), 공통 상단 헤더 + 하단 13칸 픽 타임라인 레일 |
| **Ingame** | **2027 Var 5까지 고도화** | `5099:4388` (Var 5) | 공통 상단 헤더(P1/P2 아바타·닉네임·세트 핍·라운드·매치번호) + 2분할 플레이 + 하단 3분할(P1 캠 / 라이브 스코어·점수차 바·이벤트 타이틀 / P2 캠) |
| **Ban&Pick** | **2027 후보 3안 경합 중** (구 디자인 아카이브 완료) | `5077:93` (2027), `5095:4662` (kjk 19×1), `5094:5873` (yhsphd 3열) | 후보 확정 필요. 공통적으로 좌측 카메라 + 맵풀 + **공통 상단 헤더** + **하단 13칸 픽 타임라인 레일**(Bo13 대응) 공유 |
| **Countdown / Outro** | 기존 2025 디자인 유지 | `360:2`, `363:20`, `126:134` | **재사용 / 개편 / 폐기 여부 확인 필요** |
| **Intro** | 기존 2025 디자인 유지 | `472:4`, `5019:122`, `363:37` | **재사용 / 개편 / 폐기 여부 확인 필요** |
| **Brackets & Schedules** | 기존 2025 디자인 유지 | `594:71` | **재사용 / 개편 / 폐기 여부 확인 필요** |
| **Player Analysis** | 기존 2025 디자인 유지 | `596:147`, `524:333` | **재사용 / 개편 / 폐기 여부 확인 필요** |
| **Camera (Single / Double / PIP)** | 기존 2025 디자인 유지 | `25:37`, `127:203`, `5019:277` | **재사용 / 개편 / 폐기 여부 확인 필요** |

---

## 3. Milestone 3 상세 실행 계획 (이번 작업 단위)

> **Git / KDC Cherry-pick 원칙 유지**: 범용 백엔드 개선은 `(core)` 커밋, CSL 전용 확장(히스토리 스키마·프론트 스토어·CSL Mock 데이터)은 `(csl)` 커밋으로 분리한다.

### Step 3.1 — 백엔드 외부 통신 클라이언트 계층 (`src/clients/`) & DI 통일 (`scope:core`) ✅
`api/`(인바운드 HTTP)와 `update/dataManagers/`(상태 수집)가 `session`을 모르는 순수 외부 I/O 클라이언트를 공유하도록 `entry.js` 기반 DI로 정리하고 `tosu` v2 단일 프로토콜로 전환한다.

- [x] **`apps/backend/src/clients/beefweb.js`** & **`apps/backend/src/update/dataManagers/fb2k.js`** (`#04` 완전 해소, `a251fef`)
  - 기존 `src/api/fb2k/beefweb.js`를 승격하고 미사용 `GET /api/fb2k/nowplaying` 라우트 및 `getNowPlaying()` 제거 (`/api/fb2k/albumart` 프록시만 유지).
  - **Beefweb SSE(`GET /api/query/updates?player=true&trcolumns=%25artist%25,%25title%25`)** 스트림 구독·자동 재연결, `Fb2kManager` 250ms 로컬 위치 보간, 복합 트랙 키(`playlistId/index/artist/title/duration`) 기반 `/api/fb2k/albumart?v=N` 캐시 버스팅 구현.
- [x] **`apps/backend/src/clients/tosu.js`** & **`apps/backend/src/update/dataManagers/tosu.js`** (`TosuManager`, `a251fef`)
  - `tosu` v2 (`/websocket/v2`) 단일 프로토콜 전면 이행, 레거시 `gosumemory` 호환 잔재(`GosumemoryManager`, `difficultyCalculator.js`) 제거 (`config.yaml`의 구 `gosumemoryHost`/`Port`는 런타임 하위 호환 폴백만 유지).
  - `CslHistoryRecorder`도 `tosu` v2 페이로드(`beatmap.id`, `beatmap.time.live`, `tourney.clients[].play`)로 이행 (`cb57af0`).
- [x] **`apps/backend/src/clients/sheets.js`** & **`src/clients/osuApi.js`** (`a251fef`)
  - `SlottedSheetsFetcher` + `GoogleAuth`를 `src/clients/sheets.js`로, `src/osuApi/index.js`를 `src/clients/osuApi.js`로 통합하고 `mappoolgen`/`SpreadsheetManager`/`TosuManager`에 주입.
- [x] **`apps/backend/src/entry.js`** & **`src/index.js`** (`a251fef`)
  - `osuApi`, `beefweb`, `tosu`, `sheets` 클라이언트 인스턴스를 1회 생성해 `Apis`와 `DataUpdater`에 주입.

### Step 3.2 — 2027 히스토리 데이터 계약 확장 & REST API (`scope:csl`) ✅
Figma `Post-match (Final)` (`5094:9971`)의 모든 지표를 백엔드에서 자동 기록·서빙하도록 `cslHistory.js`를 확장한다.

- [x] **`cslHistory.js` 레코드 스키마 확장 (기존 `history.M1.json` 하위 호환 유지)**:
  ```json
  {
    "403050": {
      "log": [[0, 0], [1000, 12500]],
      "breaks": [
        { "time": 98500, "diff": -34000, "player": 0 }
      ],
      "score": [460020, 400201],
      "acc": [98.19, 97.45],
      "combo": [1284, 912],
      "miss": [3, 5],
      "hits": [
        { "300": 1046, "100": 12, "50": 1, "miss": 3 },
        { "300": 1030, "100": 25, "50": 2, "miss": 5 }
      ]
    }
  }
  ```
  - **Combo Break 감지**: `onTick` 중 각 플레이어의 이전 콤보(`prevCombo[i]`) 대비 급락(`prevCombo[i] >= 10 && currCombo < prevCombo[i]`, 또는 `miss`/`sliderBreaks` 증가) 시 `{ time, diff, player }`를 `breaks`에 기록 (플레이어별 500ms 쿨다운 + 시간 롤백 동기화 포함).
  - **Ranking(`ipcState === 4`) 최종 기록**: 기존 `score`/`acc`/`combo`/`miss`에 더해 `hits` (`300`, `100`, `50`, `miss`) 저장 및 Step 3.3 연동용 `"updated"` 이벤트 발행.
  - **하위 호환**: 기존 2025 `history.M1.json` 로드 시 `breaks: []`, `hits: null` 등 누락 필드에 안전 기본값 보정 (`normalizeHistoryMap`), 매치 전환 시 이전 히스토리 잔존 방지.
- [x] **`GET /api/history/:matchCode` (및 `GET /api/history` 현재 매치)** REST 엔드포인트 추가 (`apps/backend/src/api/history.js`)
  - 43KB+ 히스토리를 소켓으로 매 100ms 반복 송신하지 않고, 씬 진입 시 1회 조회(`Cache-Control: no-store`, 경로 탐색 검증 포함) + 맵 종료(`Ranking`) 시에만 `history:update` 이벤트로 단건 push(Step 3.3 연결 예정).

### Step 3.3 — 도메인 분리 통신 프로토콜 (`#11` 해소 & `T-10` <100ms 달성) (`scope:core`) ✅
`apps/backend/src/update/index.js`의 `setInterval(() => this.io.emit("update", this.session), 100)`을 폐기하고, **백엔드 `session` 자체를 `{ state, live, history }` 3도메인 SSOT로 구조화**해 4개 채널로 분리한다.

- [x] `templates/session.js` `{ state, live, history }` SSOT 구조화 및 `templates/ipcState.js` tosu `camelCase` Enum(`initialising` / `idle` / `waitingForClients` / `playing` / `ranking` / `unknown`) 도입
- [x] `sync` / `live`(33ms leading+trailing 스로틀 + 동일 페이로드 스킵) / `state`(SHA-256 해시 비교 + `chat` 최근 100줄 cap) / `history:update` 채널 분리 구현 (`#11` 해소, 수동 projection 제거, `[Update] ` 로그 프리픽스 통일)
- [x] 매니저 도메인 슬라이스 주입(`Control`/`Spreadsheet` → `session.state`, `Fb2k` → `session.live`, `Tosu`/`CslHistory` → `session`) 및 `GET /json` `{ state, live, history }` 통합 스냅샷 유지

| Socket.IO 이벤트 (`/update`) | 발송 조건 / 주기 | 페이로드 | 비고 |
| --- | --- | --- | --- |
| `sync` | 클라이언트 최초 `connection` 시 1회 (해당 소켓에만 `socket.emit`) | `{ state, live }` | 접속 즉시 화면 복원 (`history` 제외) |
| `live` | `tosu`/`fb2k` 데이터 수신 즉시 (스로틀 **33ms**, ~30Hz, 무변화 스킵) | `{ now_playing, lobby: { players, scores, set_scores, bo, aspect }, ipcState }` | **초경량 (~1KB)**, `ipcState`는 tosu `camelCase` Enum, `T-10` 100ms 이내 여유 충족 |
| `state` | 시트/설정/컨트롤/채팅 변경 시 **SHA-256 해시 비교 후 변경 있을 때만** push | `{ type, match_code, bracket, mappool_name, mappool_manual, bo, stream_title, schedule, teams, mappool, progress, chat(최근 100줄 cap), CSL: { people, teams, matches } }` | 평상시 트래픽 0, `chat` 무한 누적 방지 |
| `history:update` | 맵 종료(`ipcState === "ranking"`) 또는 매치 변경 시 1회 push | `{ matchCode, mapId?, entry?, full? }` | 43KB+ 반복 전송 완전 제거 |
| `showPersonCards` | 컨트롤 트리거 시 1회 push | 기존과 동일 | 기존 호환 유지 |

- **디버그 엔드포인트 `/json`**: `{ state, live, history }` 통합 상태 스냅샷을 그대로 반환해 브라우저 디버깅 편의 유지.

### Step 3.4 — 로컬 Mock / Replay 시뮬레이터 (`--mock`) (`scope:core` + `scope:csl`) ✅
`osu!tourney` / `tosu` / Google Sheets 없이도 프론트엔드 전 씬을 실데이터로 개발·검증할 수 있는 모드를 추가한다.

- [x] CLI 옵션 `--mock` 추가 (`npm run dev:mock` 스크립트 등록)
  - `MockTosuClient` / `MockBeefwebClient` / `MockOsuApiClient`를 DI로 주입해 실제 `TosuManager` → `CslHistoryRecorder` → `DataUpdater` 파이프라인을 그대로 통과시키되, `runtime/history.*.json` 실데이터 보호를 위해 `--mock` 모드에서는 히스토리 디스크 쓰기를 메모리 전용(`readOnlyDisk: true`)으로 격리.
  - `runtime/mappool.json`, `runtime/people.csv` 및 2027 스키마 샘플 매치/밴픽/히스토리 시드를 로드해 즉시 `sync`/`state`/`live`/`history` 발행.
  - 디버그 HTTP 제어 API (`GET /api/mock/status`, `POST /api/mock/preset`, `POST /api/mock/banpick`, `POST /api/mock/play`, `POST /api/mock/score`, `POST /api/mock/finish`, `POST /api/mock/phase`, `POST /api/mock/fb2k`, `POST /api/mock/person-cards` — `--mock` 모드에서만 마운트)로 밴픽 진행·인게임 점수차 변화·콤보 브레이크·맵 종료(`Ranking`)·Post-match 전환을 즉시 시뮬레이션 가능.
- [x] **`ControlView.vue` 내 자립형 `<MockControl />` 개발자 제어 UI 추가 (`--mock` 활성 시에만 표시)**
  - `GET /api/mock/status`가 `200 OK`일 때만 렌더링되고, Pinia 스토어에 의존하지 않고 `/api/mock/*` REST API만 직접 호출하는 독립 컴포넌트 1개로 격리 (Step 3.5 스토어 개편 영향 없음, M5 `apps/control` 분리 시 선택적 이관/제거 용이).

### Step 3.5 — 프론트엔드 신규 Pinia 스토어 계층 선행 구축 (`#21` 폐기) (`scope:csl`) ✅
Milestone 4의 2027 신규 씬들이 깨끗한 데이터 계층 위에 올라갈 수 있도록 `apps/frontend/src/stores/`를 재구성한다.

- [x] `deepMerge` + `intObjectToArray` 폐기 (`utils.js` 정리, `usePageSwitcher` Composable 전환으로 `#21` 해소)
- [x] 도메인 분리 스토어 구성 (**`shallowRef` + 불변 스냅샷 교체**, 백엔드 `{ state, live, history }`와 1:1 일치):
  - `useSocketStore` (`stores/socket.js`): 연결 상태, `sync`/`live`/`state`/`history:update` 수신 및 각 도메인 스토어에 직접 대입(배열 원본 유지!)
  - `useLiveStore` (`stores/live.js`): `now_playing`, `lobby`, `ipcState` (`shallowRef`)
  - `useMatchStore` (`stores/match.js`): `teams`, `mappool`, `progress`, `schedule`, `stream_title`, `chat`, `CSL.matches`, `CSL.teams`, `CSL.people` (`shallowRef`)
  - `useHistoryStore` (`stores/history.js`): `/api/history` 초기 로드 + `history:update` 반응형 갱신 (`shallowRef`)
- [x] **`OverlayDataPreview` 개편 (구 `vue3-json-viewer` `JsonArray` 초기화 문제 근본 해결)**:
  - `vue3-json-viewer`를 **경로 문자열(`Set<string>`) 기반 자체 경량 `JsonTree.vue`**로 교체해 배열/객체 참조가 30Hz로 바뀌어도 펼침 상태를 100% 유지(Chromium 실브라우저 검증 완료).
  - **`state` / `live` / `history` 탭 분리** + **`live` Freeze(일시정지) 토글** 추가 (고속 변동 값 확인·복사 편의, M5 `apps/control` 이관에도 그대로 재사용).
- [x] 기존 6개 씬(`Countdown`, `Outro`, `Intro`, `Brackets`, `Analysis`, `Camera`)은 **디자인 변경 없이** 새 스토어 데이터 바인딩으로만 교체하고(`#18`, `#22` 함께 수정), 2027 신규 3개 씬(`Ban&Pick`, `Ingame`, `Post-match`)은 섹션 5 확정 방침에 따라 M4에서 전환(호환 임포트만 정리).

---

## 4. Milestone 3 완료 검증 기준 (Definition of Done)

1. **린트 & 기동**: `npm run lint` 2/2 통과, `npm run dev` 및 `npm run dev:mock` 오류 없이 기동.
2. **트래픽 & 지연 검증 (`T-10` 사전 검증)**:
   - 인게임 `live` 패킷 크기 **3KB 미만**, 비플레이 시 `state` 불필요 브로드캐스트 **0건/초**.
   - `tosu`(또는 `--mock`) 점수 변경 → 프론트 스토어 반영 지연 **50ms 이내** 확인.
3. **2027 히스토리 계약 검증**: `GET /api/history/:matchCode` 응답에 `log`, `breaks`, `score`, `acc`, `combo`, `miss`, `hits`가 정상 포함되고 기존 `history.M1.json`도 오류 없이 로드됨.
4. **Beefweb 검증**: `foobar2000` 실행/종료 반복 시 SSE 자동 재연결 및 `/api/fb2k/albumart` 정상 동작 (`#04` 완전 Resolve).
5. **KDC Cherry-pick 검증**: `(core)` 커밋과 `(csl)` 커밋이 명확히 분리되어 있음.

---

## 5. 확정된 범위 및 설계 결정 (2026-12-22)

1. **기존 6개 씬 (`Countdown`, `Outro`, `Intro`, `Brackets & Schedules`, `Player Analysis`, `Camera`)**
   - 소폭 수정만 예정되어 있으며 사용자가 직접 디자인을 수정할 예정.
   - 에이전트 작업 범위: **비주얼 디자인은 건드리지 않고, 신규 데이터 구조(Pinia 스토어) 연결 개편에만 집중**.
2. **2027 신규 디자인 3종 (`Post-match`, `Ingame`, `Ban&Pick`)**
   - **`Ban&Pick` / `Ingame`**: 기존 2025 UI를 완전히 비우고, 필요한 2027 데이터를 스토어에서 꺼내 바인딩하는 스캐폴딩까지 구현.
   - **`Post-match`**: 확정된 2027 Final 디자인(`5094:9971`, 컴포넌트 시트 `5094:12029`) 기준으로 **UI 디자인까지 완전 구현** (이후 사용자 리뷰 및 tweak).
3. **`tosu` 프로토콜**: **`tosu` v2 (`/websocket/v2`) 전면 단일화**, 기존 `gosumemory` 호환 잔재 제거 *(문서가 다소 오래되었으므로 실제 `tosu` 연결 후 라이브 테스트 필수)*.
4. **백엔드 모듈 방식**: KDC `cherry-pick` 호환성을 위해 **CommonJS 유지**.
