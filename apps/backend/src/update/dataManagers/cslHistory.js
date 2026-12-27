/**
 * CSL 매치별 플레이 히스토리(점수 차 그래프 로그, 콤보 브레이크 마커, 맵 최종 스탯·판정 수)를
 * 기록·정규화·조회·저장하는 레코더
 *
 * [기록 생명주기 (osu!tourney ipcState Enum 기준)]
 * - "playing" (3): 현재 맵 히스토리 초기화 후 diff·콤보 브레이크 기록 시작 (재경기 시 기존 기록 리셋)
 * - "idle" (1):    기록 중단 및 직전 플레이어 상태 리셋
 * - "ranking" (4): 기록 중단, 최종 score/acc/maxCombo/miss/hits 기록 후 디스크 저장 및 "updated" 이벤트 발행
 *
 * [CSL 2027 히스토리 레코드 스키마]
 * - log:    [timeMs, p1Score - p2Score][]  (diffSampleIntervalMs 간격 샘플링)
 * - breaks: { time, diff, player }[]       (콤보 급락 또는 miss/sliderBreaks 증가 시점 기록, 플레이어별 쿨다운 적용)
 * - score:  number[]                       (최종 점수)
 * - acc:    number[]                       (최종 정확도)
 * - combo:  number[]                       (최종 최대 콤보)
 * - miss:   number[]                       (최종 미스 수)
 * - hits:   { "300", "100", "50", miss }[] | null (2025 구버전·미완료 엔트리는 null로 보정)
 *
 * [저장 전략]
 * - 메모리 diff 샘플링: diffSampleIntervalMs(1000ms) 간격으로 [time, p1Score - p2Score] 누적
 * - 콤보 브레이크 감지: 매 tosu 틱마다 실시간 감지 (breakCooldownMs 내 중복 마커 억제)
 * - 디스크 플러시: tickFlushIntervalMs(5000ms) 간격 + Ranking 종료 시 비동기 원자적 저장(tmp -> rename)
 * - 동시 쓰기 방지: isSaving / pendingSave 직렬 큐로 중복 저장 요청을 최신 스냅샷 1회로 병합
 *
 * 발행 이벤트:
 * - "loaded":  매치 히스토리 파일 로드·초기화 시 ({ matchCode, full })
 * - "updated": 맵 종료(Ranking)로 단건 엔트리 확정 시 ({ matchCode, mapId, entry })
 */

const { EventEmitter } = require("events");
const fs = require("fs");
const path = require("path");
const logger = require("winston");

const { IPC_STATE, normalizeIpcState } = require("../../templates/ipcState");

const consolePrefix = "[CSL History] ";
const diffSampleIntervalMs = 1000;
const tickFlushIntervalMs = 5000;
const comboBreakMinCombo = 10;
const breakCooldownMs = 500;
const validMatchCodePattern = /^[A-Za-z0-9_-]+$/;

/**
 * 신규 플레이 시작 시 사용할 빈 맵 히스토리 레코드 생성
 */
function createEmptyMapHistory() {
  return {
    log: [],
    breaks: [],
    score: [0, 0],
    acc: [0, 0],
    combo: [0, 0],
    miss: [0, 0],
    hits: null,
  };
}

/**
 * tosu v2 클라이언트 객체에서 2027 스키마용 판정 수(300/100/50/miss) 추출
 */
function extractClientHits(client) {
  const hits = client?.play?.hits || {};
  return {
    300: hits["300"] ?? 0,
    100: hits["100"] ?? 0,
    50: hits["50"] ?? 0,
    miss: hits["0"] ?? 0,
  };
}

/**
 * 단일 맵 히스토리 엔트리를 2027 스키마로 정규화
 * - 구 2025 `history.*.json`에 없는 `breaks`는 `[]`, `hits`는 `null`로 안전 보정
 */
function normalizeHistoryEntry(entry) {
  const src = entry && typeof entry === "object" ? entry : {};
  return {
    log: Array.isArray(src.log) ? src.log : [],
    breaks: Array.isArray(src.breaks) ? src.breaks : [],
    score: Array.isArray(src.score) ? src.score : [0, 0],
    acc: Array.isArray(src.acc) ? src.acc : [0, 0],
    combo: Array.isArray(src.combo) ? src.combo : [0, 0],
    miss: Array.isArray(src.miss) ? src.miss : [0, 0],
    hits: Array.isArray(src.hits) ? src.hits : null,
  };
}

/**
 * 매치 전체 히스토리 맵(`{ [mapId]: entry }`)의 모든 엔트리를 2027 스키마로 정규화
 */
function normalizeHistoryMap(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const normalized = {};
  for (const [mapId, entry] of Object.entries(raw)) {
    normalized[mapId] = normalizeHistoryEntry(entry);
  }
  return normalized;
}

/**
 * 매치 코드가 파일명 안전 문자(`A-Z`, `a-z`, `0-9`, `_`, `-`)로만 구성되었는지 검증
 * (REST API 경로 탐색 공격 방지용)
 */
function isValidMatchCode(matchCode) {
  return typeof matchCode === "string" && validMatchCodePattern.test(matchCode);
}

class CslHistoryRecorder extends EventEmitter {
  constructor(config, session, { readOnlyDisk = false } = {}) {
    super();
    this.config = config;
    this.session = session;
    this.readOnlyDisk = readOnlyDisk;
    this.lastDiffSaveTime = -diffSampleIntervalMs;
    this.lastDiskFlushTime = -tickFlushIntervalMs;
    this.recordingDiff = false;
    this.prevPlayerStates = [];
    this.isSaving = false;
    this.pendingSave = false;
  }

  /**
   * 매치 코드에 해당하는 히스토리 파일 경로 반환 (`temp=true`면 임시 저장용 `.tmp.json`)
   */
  getHistoryFilePath(matchCode = this.session.state.match_code, temp = false) {
    const baseDir = this.config.paths?.dataDir || process.cwd();
    return path.join(baseDir, `history.${matchCode}${temp ? ".tmp" : ""}.json`);
  }

  /**
   * 기존 매치 히스토리 파일이 존재하면 2027 스키마로 정규화해 `session.history`로 복원
   * - 파일이 없거나 매치 코드가 비어 있으면 이전 매치 데이터가 남지 않도록 빈 객체로 초기화
   */
  loadHistoryFile(matchCode) {
    if (!matchCode) {
      this.session.history = {};
      this.emit("loaded", { matchCode: "", full: this.session.history });
      return;
    }

    const historyPath = this.getHistoryFilePath(matchCode);
    if (fs.existsSync(historyPath)) {
      try {
        const parsed = JSON.parse(
          fs.readFileSync(historyPath, {
            encoding: "utf8",
            flag: "r",
          })
        );
        this.session.history = normalizeHistoryMap(parsed);
        logger.info(consolePrefix + `Loaded match history from ${path.basename(historyPath)}!`);
      } catch (err) {
        logger.error(
          consolePrefix +
            `Failed to load match history from ${path.basename(historyPath)}: ${err?.message || err}`
        );
        this.session.history = {};
      }
    } else {
      // 이전 매치 히스토리가 새 매치 파일로 덮어쓰여 오염되는 것을 방지하기 위해 명시적으로 초기화
      this.session.history = {};
      logger.verbose(
        consolePrefix + `No history file found for match ${matchCode}; starting with empty history.`
      );
    }

    this.emit("loaded", { matchCode, full: this.session.history });
  }

  /**
   * 현재 활성 매치의 정규화된 히스토리 스냅샷 반환 (`GET /api/history`용)
   */
  getCurrentHistory() {
    return {
      matchCode: this.session.state.match_code || "",
      history: normalizeHistoryMap(this.session.history),
    };
  }

  /**
   * 지정한 매치 코드의 정규화된 히스토리 비동기 조회 (`GET /api/history/:matchCode`용)
   */
  async getHistoryByMatchCode(matchCode) {
    if (!isValidMatchCode(matchCode)) {
      const err = new Error("Invalid match code");
      err.code = "INVALID_MATCH_CODE";
      throw err;
    }

    if (matchCode === this.session.state.match_code) {
      // 현재 진행 중인 매치와 일치하면 디스크 플러시 전 최신 데이터를 포함한 인메모리 스냅샷을 반환
      return this.getCurrentHistory();
    }

    // 다른 매치 코드이면 런타임 디렉터리의 `history.<matchCode>.json`을 읽어 정규화 반환
    const baseDir = path.resolve(this.config.paths?.dataDir || process.cwd());
    const historyPath = path.resolve(this.getHistoryFilePath(matchCode));
    // 정규식 검증에 더해 최종 해석 경로가 dataDir 내부인지 이중 확인
    if (path.dirname(historyPath) !== baseDir) {
      const err = new Error("Invalid match code");
      err.code = "INVALID_MATCH_CODE";
      throw err;
    }

    try {
      const raw = await fs.promises.readFile(historyPath, "utf8");
      const parsed = JSON.parse(raw);
      return {
        matchCode,
        history: normalizeHistoryMap(parsed),
      };
    } catch (err) {
      if (err?.code === "ENOENT") {
        // 파일이 없으면 `null` 반환
        return null;
      }
      throw err;
    }
  }

  /**
   * 히스토리 비동기 디스크 저장 요청 (이미 저장 중이면 pendingSave 플래그만 세워 직렬화)
   */
  saveHistoryFile() {
    // `--mock` 모드(`readOnlyDisk: true`)에서는 로컬 `runtime/history.*.json` 보호를 위해 디스크 쓰기를 생략
    if (this.readOnlyDisk || !this.session.state.match_code) return;

    if (this.isSaving) {
      this.pendingSave = true; // flushHistoryQueue의 do-while 루프에서 후속 1회 재실행
      return;
    }

    this.flushHistoryQueue();
  }

  /**
   * 임시 파일 작성 후 rename으로 원자적 교체 (충돌·중단 시 JSON 파일 손상 방지)
   */
  async flushHistoryQueue() {
    this.isSaving = true;
    try {
      do {
        this.pendingSave = false;
        const matchCode = this.session.state.match_code;
        if (!matchCode) break;

        const tmpPath = this.getHistoryFilePath(matchCode, true);
        const finalPath = this.getHistoryFilePath(matchCode);
        const content = JSON.stringify(this.session.history);

        await fs.promises.writeFile(tmpPath, content, "utf8");
        await fs.promises.rename(tmpPath, finalPath);
      } while (this.pendingSave);
    } catch (err) {
      logger.error(consolePrefix + `Failed to save history file: ${err?.message || err}`);
    } finally {
      this.isSaving = false;
    }
  }

  /**
   * 특정 맵의 히스토리 엔트리 및 샘플링/브레이크 추적 상태 초기화
   */
  initMapHistory(mapId) {
    if (!mapId) return;
    this.lastDiffSaveTime = -diffSampleIntervalMs;
    this.lastDiskFlushTime = -tickFlushIntervalMs;
    this.prevPlayerStates = [];
    this.session.history[mapId] = createEmptyMapHistory();
  }

  /**
   * osu!tourney ipcState 전환 시 기록 시작/중단 및 Ranking 최종 결과 저장 처리
   */
  onIpcStateChanged(newState, data) {
    const stateName = normalizeIpcState(newState);
    const mapId = data?.beatmap?.id;
    const clients = Array.isArray(data?.tourney?.clients) ? data.tourney.clients : [];
    if (stateName === IPC_STATE.PLAYING) {
      // Playing 진입 (같은 맵 재경기 시에도 기존 기록 초기화)
      logger.info(`[tourney] Started playing map ${mapId}!`);
      this.initMapHistory(mapId);
      this.recordingDiff = true;
    } else if (stateName === IPC_STATE.IDLE) {
      // Idle
      logger.info("[tourney] osu!tourney now idle!");
      this.recordingDiff = false;
      this.prevPlayerStates = [];
    } else if (stateName === IPC_STATE.RANKING) {
      // Ranking
      logger.info("[tourney] Finished playing the map!");
      this.recordingDiff = false;
      this.prevPlayerStates = [];
      const entry = this.session.history[mapId];
      if (entry) {
        entry.score = clients.map((x) => x?.play?.score ?? 0);
        entry.acc = clients.map((x) => x?.play?.accuracy ?? 0);
        entry.combo = clients.map((x) => x?.play?.combo?.max ?? 0);
        entry.miss = clients.map((x) => x?.play?.hits?.["0"] ?? 0);
        entry.hits = clients.map((x) => extractClientHits(x));
        this.saveHistoryFile();
        this.emit("updated", {
          matchCode: this.session.state.match_code || "",
          mapId: String(mapId),
          entry,
        });
      }
    }
  }

  /**
   * 플레이어별 마지막 콤보 브레이크 기록 시각 조회 (쿨다운 판정용)
   */
  getLastBreakTimeForPlayer(breaks, playerIndex) {
    for (let i = breaks.length - 1; i >= 0; i--) {
      if (breaks[i].player === playerIndex) {
        return breaks[i].time;
      }
    }
    return -Infinity;
  }

  /**
   * 각 플레이어의 콤보 급락(`prevCombo >= 10 && currCombo < prevCombo`) 또는
   * `miss`/`sliderBreaks` 증가를 감지해 `entry.breaks`에 `{ time, diff, player }` 기록
   */
  recordComboBreaks(entry, clients, time, diff) {
    for (let i = 0; i < clients.length; i++) {
      const play = clients[i]?.play || {};
      const currCombo = play.combo?.current ?? 0;
      const currMiss = play.hits?.["0"] ?? 0;
      const currSliderBreaks = play.hits?.sliderBreaks ?? 0;

      const prev = this.prevPlayerStates[i];
      if (prev) {
        const comboDropped = prev.combo >= comboBreakMinCombo && currCombo < prev.combo;
        const missIncreased = currMiss > prev.miss;
        const sliderBreakIncreased = currSliderBreaks > prev.sliderBreaks;

        if (comboDropped || missIncreased || sliderBreakIncreased) {
          // osu! 메모리 읽기 타이밍 차이로 miss 증가와 combo 급락이 1틱 어긋나거나
          // 연타 미스가 발생해도 그래프 마커가 중복 누적되지 않도록 플레이어별 쿨다운 적용
          const lastBreakTime = this.getLastBreakTimeForPlayer(entry.breaks, i);
          if (time - lastBreakTime >= breakCooldownMs) {
            entry.breaks.push({ time, diff, player: i });
          }
        }
      }

      this.prevPlayerStates[i] = {
        combo: currCombo,
        miss: currMiss,
        sliderBreaks: currSliderBreaks,
      };
    }
  }

  /**
   * 플레이 중 매 tosu 틱마다 호출되어 콤보 브레이크 실시간 감지,
   * 일정 간격 점수 차 로그 누적 및 주기적 디스크 플러시 수행
   */
  onTick(data) {
    if (!this.recordingDiff) return;
    const mapId = data?.beatmap?.id;
    const entry = this.session.history[mapId];
    const clients = Array.isArray(data?.tourney?.clients) ? data.tourney.clients : [];
    if (!entry || clients.length < 2) return;

    const time = data?.beatmap?.time?.live ?? 0;
    const diff = (clients[0]?.play?.score ?? 0) - (clients[1]?.play?.score ?? 0);

    // 관전 클라이언트 간 동기화로 미세한 시간 되감기가 발생할 수 있어
    // 현재 시각을 초과한 구간 로그·브레이크 마커와 플러시 기준 시각을 함께 롤백
    if (this.lastDiffSaveTime > time) {
      while (entry.log.length > 0 && entry.log[entry.log.length - 1][0] > time) {
        entry.log.pop();
      }
      this.lastDiffSaveTime =
        entry.log.length > 0 ? entry.log[entry.log.length - 1][0] : -diffSampleIntervalMs;
      this.lastDiskFlushTime = this.lastDiffSaveTime - tickFlushIntervalMs;
    }
    while (entry.breaks.length > 0 && entry.breaks[entry.breaks.length - 1].time > time) {
      entry.breaks.pop();
    }

    // 콤보 브레이크는 1초 샘플링 주기와 무관하게 정확한 시점(ms)을 포착하도록 매 틱 판정
    this.recordComboBreaks(entry, clients, time, diff);

    if (this.lastDiffSaveTime + diffSampleIntervalMs <= time) {
      entry.log.push([time, diff]);
      this.lastDiffSaveTime = time;
      if (this.lastDiskFlushTime + tickFlushIntervalMs <= time) {
        this.lastDiskFlushTime = time;
        this.saveHistoryFile();
      }
    }
  }
}

exports = module.exports = {
  CslHistoryRecorder,
  normalizeHistoryEntry,
  normalizeHistoryMap,
  isValidMatchCode,
};
