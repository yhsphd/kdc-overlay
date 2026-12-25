# [LEGACY / ARCHIVED] Circles in SEOUL 2027 — 초기 진단 및 통합 마스터 플랜

> **상태**: **아카이브 (2026-12-25)** — 초기 코드베이스 진단, Notion SSOT 요약, 업스트림(`v2026.3.0`) 선별 통합 기준의 역사적 참조 문서로 보존.  
> **대체 문서**: 현행 6단계 로드맵 및 활성 실행 계획은 [`../02-m3-transport-and-data-contract-plan.md`](../02-m3-transport-and-data-contract-plan.md), 이슈 추적은 [`../review-index.md`](../review-index.md)를 참조할 것.  
> *(이 문서의 `1.1 기준점`, `5.1/5.3 구 구조·구 Figma 노드`, `6. 구 Phase 0~4 로드맵`, `7. Open Decisions`는 모두 완료되었거나 최신 계획서로 대체됨.)*

> **최초 작성일**: 2026-12-12  
> **대상 워크스페이스**: `csl-overlay` (백엔드) + `csl-overlay-front` (프론트엔드)  
> **목적**: 2025년 행사 버전 기반의 현행 오버레이를 진단하고, `kdc-overlay` 업스트림(`v2026.3.0`)의 유용한 변경점을 선별 통합하여 **Circles in SEOUL 2027** 오프라인 방송 환경에 맞춘 모노레포·고신뢰성 오버레이 시스템으로 재구축하기 위한 단일 기준 계획서.

---

## 1. 기준 현황 및 참조 리소스

### 1.1 코드베이스 및 Git 기준점
| 구분 | 경로 / 원격 | 현재 브랜치 | 기준 커밋 | 비고 |
| --- | --- | --- | --- | --- |
| 백엔드 (현행) | `csl-overlay` (`origin`) | `Circles-in-SEOUL` | `fb468c4` | `upstream/main`의 직계 조상(merge-base) |
| 프론트엔드 (현행) | `../csl-overlay-front` | `main` | `96f3a81` | 별도 레포 (Vue 3 + Vite 6 + Pinia + Vue Router SPA) |
| 업스트림 | `upstream` (`Duo-Cup-Korea/kdc-overlay`) | `upstream/main` | `0a6011b` (`v2026.3.0`) | Turborepo 모노레포, Node 24, YAML 설정, `dataManagers` 구조화 완료 |

### 1.2 외부 기준 리소스
- **Notion (기술 사양 SSOT)**: `CSL 2027 Engineering — 프로젝트 홈` 및 하위 문서(영상·캡처·디스플레이, 방송 제어 패드, 사전·현장 검증 Prove Items)
- **Figma (2027 디자인)**: `CSL-2027` (`fileKey: <FIGMA_FILE_KEY>` — `_ai-artifacts/local-refs.md` 참조, `Page 1` 내 1920×1080 씬 프레임 구성)
- **Google Sheets (2025 참조 시트, 읽기 전용)**: `CSL2024 OQ Staff` (`<SHEET_ID>` — `_ai-artifacts/local-refs.md` 참조, 33개 탭)

---

## 2. CSL 2027 현장 기술 사양 및 제약사항 (Notion SSOT 요약)

| 항목 | 확정 사양 / 제약 | 오버레이 설계 시사점 |
| --- | --- | --- |
| **Main PC** | `GPD Win Max 2 2025` (Ryzen AI 9 HX 370 / 32GB, **TDP 25~28W 고정**) | `osu!tourney` + `tosu` + `csl-overlay` + `OBS Studio` 단일 머신 동시 구동. CPU 직렬화 부하·GPU 합성 부하(과도한 `backdrop-filter` 등) 엄격 통제 필수 |
| **해상도 & 출력** | OBS Base/Output `1920×1080@60fps` 고정, 본체 HDMI → `EPSON EB-1985WU` (1920×1200 16:10 레터박스 직결) | 현장 프로젝터(4,800 lm) 원거리 시인성·대비 확보 (`T-26`), 16:9 안전 영역 준수 |
| **실시간 지연 (`T-10`)** | `tosu` WebSocket 데이터가 Main PC OBS 오버레이에 **100ms 이내** 실시간 반영 | 기존 100ms 고정 폴링 브로드캐스트 + 60KB+ 풀 페이로드 방식 제거, 고빈도 `live` 이벤트 즉시 전송 필수 |
| **장시간 안정성 (`T-27`, `T-28`)** | 4~6시간 연속 방송 + 로컬 3트랙 `.mkv` 녹화 + OCI SRT 15M + Twitch 8M 이중 송출 | 메모리 누수(타이머/리스너 미해제), 폴링 루프 정지, 동기 디스크 I/O 블로킹 원천 차단 |
| **제어 연동 (`T-17`)** | `MiraBox 293S` + `Bitfocus Companion` 연동 예정 | OBS 씬 전환 외에도 타이머, Person Card, 웹캠 폴백, 타이틀 등 오버레이 제어를 HTTP/WS API로 노출해 원터치 매크로화 |
| **선수 웹캠 (`TFG5475H`)** | P1/P2 웹캠 `3840×1080` SRT 합성 송출 → OBS 크롭. 장애 시 웹캠 숨김/프로필 이미지 폴백 | 인게임/밴픽 씬의 웹캠 프레임 영역 정합성 유지 및 프로필 이미지 폴백 대응 |
| **Day 1 / Day 2 병용** | Day 1 1v1 본선 진출자 결정전에서도 Day 2와 동일 파이프라인 재사용 | 6강(`M1`~`M5`) 하드코딩 제거, 임의 라운드/매치 구성 유연 대응 |

---

## 3. 현행 코드베이스 및 실데이터 진단 결과

### 3.1 데이터 송수신 구조 비효율
1. **100ms 전체 `session` 풀 브로드캐스트** (`src/update/index.js:84-88`)
   - 매 100ms마다 `CSL.history`(`history.M1.json`만 ~43KB), `mappool`(~12KB), `CSL.teams`, `CSL.people`, 무한 누적되는 `chat`까지 통째로 직렬화하여 모든 연결 클라이언트에 `io.emit("update", session)` 전송.
   - OBS 브라우저 소스 6~9개가 상시 활성 상태일 경우 초당 수 MB의 JSON 파싱 및 Vue 반응형 트리 순회 부하 발생.
2. **배열 오염과 `intObjectToArray` 우회** (`csl-overlay-front/src/assets/utils.js:86-90`)
   - `deepMerge()`가 배열 프로퍼티를 `target[key] || {}`로 병합하면서 배열이 `{0: ..., 1: ...}` 객체로 오염되고, 이를 되돌리기 위해 프론트엔드 곳곳에서 매 틱 `intObjectToArray()`를 반복 호출.
3. **`fb2k` 자기 자신 HTTP 루프백 폴링** (`src/update/fb2k.js:4-26`)
   - 백엔드 내부에서 200ms마다 `http://127.0.0.1:${config.port}/api/fb2k/nowplaying`을 다시 HTTP `fetch`하는 이중 홉 구조.
4. **고정 인터벌 지연**
   - `tosu` 수신 시점과 무관하게 100ms 타이머 틱을 기다리므로 `T-10`(100ms 이내 반영) 기준 충족에 불리.

### 3.2 비동기 처리 및 에러 핸들링 결함
| 위치 | 문제 내용 | 현장 장애 영향 |
| --- | --- | --- |
| `src/update/spreadsheets.js:37-50` | `updateMatchInfoLoop` / `CSL_UpdateOtherMatchesLoop` `.catch()` 누락 | Google Sheets API 1회 오류 시 **폴링 루프 영구 정지** |
| `src/update/gosumemory.js:181-200` | `v2.beatmap.id.attributes().then()` `.catch()` 누락 | API 실패 시 `fetchingBeatmapInfo = true` **영구 락** → 이후 맵 변경 미감지 |
| `src/update/fb2k.js:5-23` | `fetch().then().then()` `.catch()` 누락 | 서버 기동 직후 또는 장애 시 Unhandled Promise Rejection |
| `src/index.js:44` | `require("./osuAPI")(config)`의 `authenticate()` 미 `await` | 토큰 발급 전 초기 Sheets/Gosumemory API 호출 레이스 컨디션 |
| `src/update/index.js:60-81` | `chokidar` 콜백에서 후방 선언 `const sheets` 참조 + 디바운스 없음 | 파일 변경 이벤트 중복 트리거 및 초기화 순서에 따른 TDZ 위험 |
| `src/update/gosumemory.js:52-57` | 플레이 중 1초마다 `fs.writeFileSync`로 `history.*.json` 동기 덮어쓰기 | 메인 스레드 블로킹 및 비정상 종료 시 히스토리 JSON 손상 위험 |
| `csl-overlay-front` 다수 씬 | `setInterval`, `setTimeout`, `socket.on("showPersonCards")`의 `onUnmounted` 미해제 | 씬 전환/리로드 시 타이머·리스너 누적 및 언마운트 후 null ref 오류 (`PersonCard.vue`) |

### 3.3 확인된 코드 버그 (2025 행사 현장 임시 패치 유력 후보 포함)
| 구분 | 파일 및 위치 | 버그 내용 | 수정 방향 |
| --- | --- | --- | --- |
| **치명** | `ResultDiffComponent.vue:33`, `MapBox.vue:47` | `computed` ref인 `history`에 `.value` 누락 (`history[map.value.map_id]`) → **이전 맵 결과/점수차 그래프 항상 빈 값** | `history.value?.[map.value?.map_id]`로 수정 |
| **치명** | `ScoreDiffGraph.vue:20-23` | `minX/maxX/minY/maxY`가 `computed`가 아니어 데이터 변경 미반영 + `maxY === minY` 시 SVG `viewBox` 높이 `0` | 전부 `computed`화 및 0-span 분모 가드 |
| **치명** | `PostmatchScene.vue:37` | `maxPages`가 `computed`가 아니어 비동기 데이터 수신 후에도 `0` 고정 (페이지네이션 불가) | `computed(() => Math.max(1, Math.ceil(...)))` |
| **중요** | `CountdownScene.vue:35-41` | `Object.keys(matches.value).sort((a, b) => new Date(a.schedule) - ...)` — 문자열 키에 `.schedule` 접근 | `matches.value[a].schedule` 참조 및 예정 경기 필터링 |
| **중요** | `IngameBar.vue:38,52` | `(ov.bo ? ov.bo : 0 + 1) / 2 + 1` 삼항 연산자 우선순위 오류 | `ov.bo ? Math.ceil(ov.bo / 2) : 0` 기준 명확화 |
| **중요** | `IngameBottomBar.vue:17-23` | `computed` 내부 자기참조(`liveScores.value`) 및 `liveScoresBak` 사이드이펙트 변이 | `watch`로 이전 점수 스냅샷 분리 |
| **중요** | `sheetsAPI.js:16` | `range.includes("!") ? "range" : ...` 문자열 리터럴 오타 | 변수 `range` 반환으로 수정 |
| **중요** | `get2dValue.js:47` | 미정의 함수 `get2dValueByIndex` 호출 (`ReferenceError`) | `byIndex(data, [])`로 수정 |
| **중요** | `spreadsheets.js:86-92` | 1v1 시트에서 빈 `uid2`에 대해 `v2.user.details(NaN)` 호출 | `if (!player.id || Number.isNaN(player.id)) continue` |
| **일반** | `session.js:1`, `index.js:44,47` | 암묵적 전역 `path`, `require("./osuAPI")` 대소문자 불일치, `../public` vs `src/public` 경로 불일치 | 명시적 `const path`, 파일명 통일, 모노레포 `public/` 일원화 |

### 3.4 실제 Google Sheets 교차 검증 결과 (`<SHEET_ID>`)
- **`Teams` 시트**: `Index, Seed, TeamName, Acronym, Player1, Player2(빈값), uid1, uid2(빈값), ..., comment`. 1v1 구조임에도 코드가 2v2 루프(`j < 2`)를 돌고 있음.
- **`Mappool` 시트**: 실제 컬럼이 **`RoundCode`, `Code`, `map_id`, `meta` 4개뿐**. 코드가 기대하는 `mapset_id/background/cs/ar/od/hp/sr/bpm/length` 컬럼이 없어 수동 `mappool.json` 없이는 시트 파싱이 전면 실패함 → **시트의 `map_id`만 읽고 백엔드에서 osu!api v2 메타데이터 자동 조회·로컬 캐싱**으로 개선 권장.
- **`Schedule` 시트**: `Round` 컬럼(`MQF`, `MSF`, `MF`, `LCQ` 등)이 존재함에도 `spreadsheets.js`가 `M1`~`M5` `switch`문과 고정 인덱스(`slice(7, 9)`, `slice(13, 15)`)에 하드코딩 의존 → 헤더 라벨 + `Round` 컬럼 기반으로 일반화 필요.
- **매치 시트 (`M1` 등)**: `B3:C`(진행 상태 및 ABBA 4밴 + 픽 JSON), `G2`(`poolName`), `N4`/`S4`(Red/Blue 인덱스), `W2`/`W3`/`W4`/`W7`(타이틀/스케줄/Bo/스테이지) 매핑 확인 완료.

### 3.5 의존성 및 보안·성능 이슈
- **제어 무인증 + `cors: "*"`**: 동일 LAN 내 누구나 Socket.IO `control` 이벤트를 무제한 송신 가능 → 컨트롤 토큰(공유 시크릿 헤더/페이로드) 검증 추가.
- **응답 미종료(Hang)**: `src/api/fb2k.js:119-128`에서 `albumart` 부재 시 응답 미종료 → `404` 반환.
- **자격 증명 평문 번들링**: `package.json`의 `pkg.assets`에 `"credentials.json"` 포함 → 빌드 산출물에 서비스 계정 키 노출. 외부 런타임 파일로 완전 분리 필수.
- **실행 코드 형태 설정 파일**: `config.js` / `streamConfig.js` (`require` 실행) → `config.yaml` / `config_stream.yaml`로 전환.
- **노후/취약 패키지**:
  - `pkg` (`^5.8.1`, 공식 단종, Node 18 한계) → `@yao-pkg/pkg` (Node 24) 또는 Node 런타임 직접 실행.
  - `ip` (`^2.0.1`, CVE-2024-29415) → Node 내장 `os.networkInterfaces()`로 대체.
  - `websocket` (`^1.0.34`, 미유지보수) → Node 24 내장 `WebSocket` 또는 `ws`로 교체.
  - `osu-api-extended` v2 + `patch-package`(`+2.8.4.patch`) → `osu-api-extended` v3 업그레이드(토큰 캐시 지원, 패치 불필요 여부 확인) 또는 경량 자체 클라이언트.
- **정적 번들 데이터 혼재**: `csl-overlay-front/src/assets/badges_separated.csv`가 소스 코드에 커밋·번들됨 → 백엔드 서빙/런타임 데이터로 분리.
- **OBS 브라우저 소스 GPU 부하**: 다수 컴포넌트의 `backdrop-filter: blur(12px)` 사용량 점검 및 저부하 대안 검토.

---

## 4. `kdc-overlay` 업스트림(`v2026.3.0`) 선별 통합 기준

### 4.1 Adopt (반드시 도입)
- **Turborepo + npm workspaces 모노레포** (`143dea9`, `a30f59f`, `a3d38c3`): 루트 `package.json`, `turbo.json`, `apps/backend` + `apps/frontend`, `copy-front` 빌드 파이프라인, `.github/workflows/release.yml` 기반 CI/CD.
- **Node 24 + 최신 의존성** (`2193e94`, `69f202f`, `e4a6b2a`): `@yao-pkg/pkg`(`node24-win-x64`), `express` v5, `chokidar` v4, `googleapis` v148, `osu-api-extended` v3 + `credentials_osuapi.json` 토큰 캐시 + `await initializeOsuApi()`, ESLint v9 flat config(`eslint.config.mjs`).
- **YAML 설정 & CLI 진입점 통합** (`3a0e393`, `2922c88`, `9dd4228`): `config.yaml` / `config_stream.yaml`, `config.paths` 절대 경로 중앙 관리, `mappoolgen` 서브커맨드 내장, `/json` 디버그 엔드포인트.
- **백엔드 모듈화 & 예외 처리** (`8b6b44a`~`4f197e1`, `30dfcea`, `b427510`, `b517692`): `dataManagers/{control, fb2k, gosumemory, spreadsheet}`, `api/fb2k/{beefweb, controlserver}`, `utils/`, **MD5 기반 커스텀 맵풀 매칭**, `showcase`/비토너먼트 모드 크래시 방어, 1v1 빈 `uid2` 스킵 가드.

### 4.2 Adapt (CSL에 맞게 변형·복원)
- **프론트엔드 SPA 유지**: 업스트림 MPA(`ingame.html` 등) 대신 `csl-overlay-front`의 `vue-router` SPA(`/control`, `/overlay/*`)와 Control Panel을 `apps/frontend`로 이관하고, Express에 SPA fallback 라우트(`/*` → `index.html`, `/api`·`/json` 제외) 추가.
- **Revert된 CSL 고유 기능 복원**:
  - `8c37b72`에서 제거된 **점수차 히스토리 기록 (`history.<match_code>.json`)** → 비동기 원자적 저장(`tmp` → `rename`)으로 개선 복원.
  - `6637be9`에서 제거된 **CSL 시트 연동 (`Schedule` 타 경기 폴링, `CSL.teams`, `matchSchedule`/`stream_title` 제어 분리, `people.csv`)** 복원 및 일반화.
- **리퍼리 시트 어댑터**: 2027년 확정 시트 템플릿(기존 CSL vs KDC 2026 신규)에 맞춰 `SpreadsheetManager` 파서 선택/설정화.

### 4.3 Skip (제외)
- KDC 2026 전용 2v2 UI/씬/에셋 전체 및 `@kdc/*` 브랜딩. (단, 업스트림의 **MVVM Composable 패턴** `composables/use*ViewModel.js`는 CSL 프론트엔드 리팩토링에 구조만 차용)

### 4.4 Fix on Top (업스트림에도 잔존하여 통합 시 함께 수정)
- `100ms` 풀 `session` 브로드캐스트 → 도메인별 이벤트 분리 (`live` / `state` / `history`)
- `sheetsApi.js` `"range"` 오타, `SpreadsheetManager` / `Fb2kManager` `.catch()` 누락, `fb2k` 루프백 폴링 제거
- `ip` → `os.networkInterfaces()`, `websocket` → Node 24 내장 `WebSocket` 또는 `ws`, `pkg.assets`에서 `credentials.json` 제외
- 컨트롤 이벤트 토큰 인증 및 Companion HTTP 제어 API 추가

---

## 5. 목표 아키텍처 (To-Be)

### 5.1 모노레포 디렉터리 구조
```text
csl-overlay/
├── .github/workflows/release.yml
├── _ai-artifacts/
├── package.json                  # npm workspaces ("apps/*"), turbo scripts
├── turbo.json
└── apps/
    ├── backend/                  # @csl/backend (Node 24, Express 5, Socket.IO)
    │   ├── package.json
    │   ├── eslint.config.mjs
    │   └── src/
    │       ├── index.js          # CLI 진입점 (server / mappoolgen / mock)
    │       ├── entry.js          # Express + Socket.IO + SPA fallback
    │       ├── logger.js
    │       ├── clients/          # 순수 외부 통신 클라이언트 (session 비의존, entry.js에서 DI)
    │       │   ├── beefweb.js    # foobar2000 Beefweb HTTP / SSE 클라이언트
    │       │   ├── tosu.js       # tosu v2 WebSocket 클라이언트
    │       │   ├── sheets.js     # Google Sheets SlottedFetcher 클라이언트
    │       │   └── osuApi.js     # osu!api v2 클라이언트 (토큰 캐시)
    │       ├── api/
    │       │   ├── fb2k/
    │       │   ├── history.js    # GET /api/history/:matchCode
    │       │   └── control.js    # POST /api/control/* (Companion/MiraBox 연동)
    │       ├── scripts/
    │       ├── templates/configs/
    │       ├── update/
    │       │   ├── index.js      # 도메인별 변경 감지 브로드캐스터
    │       │   └── dataManagers/
    │       │       ├── control/
    │       │       ├── fb2k.js
    │       │       ├── gosumemory.js   # tosu v2 연동 + 비동기 history 저장
    │       │       └── spreadsheet/
    │       └── utils/
    ├── frontend/                 # @csl/frontend (순수 1920×1080 OBS 오버레이 전용, 경량 유지)
    │   ├── package.json
    │   ├── vite.config.js
    │   └── src/
    │       ├── stores/           # 도메인 분리 스토어 (socket / live / match / history)
    │       ├── composables/      # MVVM ViewModel (useOrderViewModel 등)
    │       ├── views/
    │       │   └── Scenes/       # 9개 씬 (countdown~postmatch)
    │       └── components/
    └── control/                  # @csl/control (아이패드/노트북 전용 컨트롤 대시보드 PWA)
        ├── package.json
        ├── vite.config.js
        └── src/                  # 터치 최적화 UI, controlToken 인증, JSON 프리뷰
```

### 5.2 도메인 분리 통신 프로토콜 (Socket.IO `/update` + REST)
| 채널 / 엔드포인트 | 주기 / 트리거 | 페이로드 내용 | 기대 효과 |
| --- | --- | --- | --- |
| `sync` (Socket.IO) | 클라이언트 최초 접속 시 1회 | `state` + `live` 초기 스냅샷 | 접속 즉시 완전한 화면 복원 |
| `live` (Socket.IO) | `tosu` 수신 즉시 (스로틀 33~50ms) | 현재 점수, 콤보, 정확도, 진행 시간, `ipcState`, `now_playing` 진행률 등 초경량 객체 | **< 50ms 반응성 (`T-10` 여유 충족)**, 직렬화 부하 대폭 감소 |
| `state` (Socket.IO) | 실제 변경(hash/diff) 발생 시만 | 매치 정보, 팀, 맵풀, 밴픽 순서, 스케줄, 타이틀, `people`, `matches` | 평상시 트래픽 거의 0, `deepMerge`/`intObjectToArray` 완전 폐기 |
| `history:update` + `GET /api/history/:matchCode` | 맵 종료 시 1회 push + 씬 진입 시 조회 | 맵별 점수차 로그 및 최종 스탯 | 매 100ms 43KB+ 반복 송신 완전 제거 |
| `control` (WS) / `POST /api/control/*` (HTTP) | 컨트롤 패널 또는 `Bitfocus Companion` | `title`, `schedule`, `personCards`, `webcamFallback` 등 (공유 토큰 검증) | `MiraBox 293S` 물리 버튼 원터치 제어 (`T-17`) |

### 5.3 Figma `CSL-2027` ↔ 오버레이 씬 매핑
| 라우트 (`/overlay/*`) | 현행 Vue 씬 | Figma `CSL-2027` (`Page 1`) 후보 프레임 |
| --- | --- | --- |
| `/overlay/countdown` | `CountdownScene.vue` | `Pre-event Countdown // Design Variation 2` (`360:2`), `2A` (`363:20`) |
| `/overlay/intro` | `IntroScene.vue` | `Intro // Design Variation 1` (`472:4`), `2` (`5019:122`), `3` (`363:37`) |
| `/overlay/brackets` | `BracketsScene.vue` | `Brackets & Schedules // Design Variation 1` (`594:71`) |
| `/overlay/analysis` | `AnalysisScene.vue` | `Player Analysis // Design Variation 1` (`524:333`), `2` (`596:147`) |
| `/overlay/camera` | `CameraScene.vue` | `Camera_full_single` (`25:37`), `Camera_full_double` (`127:203`), `Camera_PIP` (`5019:277`) |
| `/overlay/banpick` | `BanpickScene.vue` | `Ban&Pick // Design Variation 1a` (`569:30`, `644:353`, `644:559`), `1b` (`608:2`) |
| `/overlay/ingame` | `IngameScene.vue` | `Ingame // Design Variation 1` (`409:268`) |
| `/overlay/postmatch` | `PostmatchScene.vue` | `Post-match // Design Variation 1` (`637:555`), `6` (`663:1182`) |
| `/overlay/outro` | `OutroScene.vue` | `Outro // Sample Design` (`126:134`) |

---

## 6. 단계별 실행 로드맵 및 체크리스트

### Phase 0 — 브랜치 정비 · 모노레포 통합 · 로컬 테스트 기반
- [ ] 작업 브랜치 생성 (`csl-2027` 등 확정명)
- [ ] `upstream/main`의 루트(`package.json`, `turbo.json`, `release.yml`, `.gitignore`) 및 `apps/backend` 코어 이식 + `@csl/*` 리브랜딩
- [ ] `csl-overlay-front`를 `apps/frontend`로 통합 (히스토리 보존 방식 확정 후 진행)
- [ ] 기존 `config.js` / `streamConfig.js` 값을 `config.yaml` / `config_stream.yaml`로 마이그레이션 (git 미추적 유지)
- [ ] 루트 `npm install`, `npm run dev`, `npm run build` 정상 동작 확인
- [ ] `tosu`/Sheets 없이 9개 씬을 검증할 수 있는 **로컬 Mock / Replay 모드** 구현 (`history.M1.json`, `mappool.json` 활용)

### Phase 1 — CSL 기능 복원 · 치명적 버그 수정 · 안정성/보안 강화
- [ ] 백엔드 CSL 고유 기능 복원 (`history` 비동기 원자적 저장, `Schedule` 타 경기 폴링, `people.csv`, `stream_title`/`schedule` 제어 분리, Express SPA fallback)
- [ ] 백엔드 비동기/에러 방어 (`SpreadsheetManager` 루프 `.catch()`, `GosumemoryManager` `fetchingBeatmapInfo` `.finally()` 해제, `fb2k` 직접 호출 + `404` 응답, `sheetsApi.js` `"range"` 및 `get2dValue.js` 수정)
- [ ] 보안/의존성 정리 (`ip` → `os.networkInterfaces()`, `websocket` → 네이티브 `WebSocket`/`ws`, `pkg.assets`에서 `credentials.json` 제거, `control` 토큰 검증 추가)
- [ ] 프론트엔드 6건 버그 수정 (`ResultDiffComponent`, `MapBox`, `ScoreDiffGraph`, `PostmatchScene`, `CountdownScene`, `IngameBar`, `IngameBottomBar`) 및 전체 씬 `onUnmounted` 정리

### Phase 2 — 통신 · 클라이언트 계층 아키텍처 개편 (`T-10` & 25~28W 최적화)
- [ ] 백엔드 외부 통신 클라이언트 계층(`src/clients/`) 도입 및 `entry.js` DI 통일 (`beefweb` 루프백 제거 및 SSE 전환 `#04` 포함, `tosu` v2, `sheets`, `osuApi` 경계 분리)
- [ ] `deepMerge` / `intObjectToArray` 폐기 → `sync` / `live` / `state` / `history` 채널 분리
- [ ] `tosu` v2 (`/websocket/v2`) 연동 전환 (또는 v1/v2 호환 어댑터) 및 연결 끊김/재연결 상태 UI 강화
- [ ] `Mappool` 시트 `map_id` 기반 osu!api v2 메타데이터 자동 조회 + 로컬 캐싱 추가 (`mappool.json` 수동 의존 완화)
- [ ] `badges_separated.csv` 런타임 데이터 분리 및 OBS 브라우저 소스 GPU 부하(`backdrop-filter` 등) 최적화

### Phase 3 — CSL 2027 디자인(Figma) 반영 · 포맷 일반화 · 신규 Control 체계
- [ ] Figma `CSL-2027` 확정 Variation별 디자인 토큰·레이아웃·에셋·스폰서 반영
- [ ] 브래킷/스케줄 하드코딩(`M1`~`M5`) 제거 → Day 1(1v1 결정전) / Day 2(본선) 포맷 유연 대응
- [ ] **`apps/control` 별도 웹 앱(PWA) 분리**: 아이패드/노트북 터치 최적화 UI 구축 (`apps/frontend`와 CSS/의존성 완전 격리)
- [ ] **Bitfocus Companion / MiraBox 293S 제어용 HTTP/WS API (`T-17`) + `#05` 인증 통합**: 백엔드 단일 제어 계층(`POST /api/control/*` + Socket.IO `control`)에 `controlToken` 공통 검증 및 프로덕션 CORS 제한 적용 (OBS 오버레이 읽기는 무인증 유지)
- [ ] 프론트엔드 복잡한 씬 로직 MVVM Composable(`use*ViewModel.js`)로 정리

### Phase 4 — 실장비 리허설 및 Prove Items 검증
- [ ] **`T-10`**: `tosu` WebSocket → Main PC OBS 오버레이 반영 지연 **100ms 이내** 실측 및 증빙 기록
- [ ] **`T-17`**: `MiraBox 293S` + `Bitfocus Companion` → OBS 씬 + 오버레이 제어 API 통합 검증
- [ ] **`T-26`**: `EPSON EB-1985WU` (1920×1200 레터박스) 암전/조명 환경 시인성·가독성 점검
- [ ] **`T-27`, `T-28`**: `GPD Win Max 2` (TDP 25~28W) 1080p60 이중 송출 + 로컬 녹화 + 4~6시간 연속 부하 및 재접속/복구 검증

---

## 7. 착수 전 확정 필요 의사결정 (Open Decisions)

1. **작업 브랜치명**: `Circles-in-SEOUL`에서 새 브랜치(`csl-2027`)를 분기할지, 기존 `Circles-in-SEOUL` 브랜치에 바로 작업할지
2. **`csl-overlay-front` 이관 방식**: `git subtree`로 기존 프론트엔드 커밋 히스토리를 보존할지, 깔끔하게 단일 커밋으로 이관할지
3. **2027 리퍼리 시트 템플릿**: 기존 CSL 2025 형식(`N4/S4/W2~W7`, `B3:C`) 유지 vs KDC 2026 신규 템플릿(`P4/P14/P30~33`, `U2:V` 멀티 페이즈) 도입 여부
4. **Figma 최종 디자인 Variation**: 다중 Variation이 존재하는 씬(`Countdown`, `Intro`, `Analysis`, `Camera`, `Postmatch`) 중 2027년 채택 버전 확정
5. **2025년 현장 임시 수정/비활성화 내역**: 기억나는 현장 이슈나 의도적 비활성화 기능 유무 (있다면 Phase 1 최우선 반영)
