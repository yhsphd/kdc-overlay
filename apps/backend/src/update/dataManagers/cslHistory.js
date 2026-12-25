/**
 * CSL 매치별 플레이 히스토리(점수 차 그래프 로그 및 맵 최종 결과)를 기록·저장하는 레코더
 *
 * [기록 생명주기 (osu!tourney ipcState 기준)]
 * - ipcState === 3 (Playing): 현재 맵 히스토리 초기화 후 diff 기록 시작 (재경기 시 기존 기록 리셋)
 * - ipcState === 1 (Idle): diff 기록 중단
 * - ipcState === 4 (Ranking): diff 기록 중단, 최종 score/acc/maxCombo/miss 기록 후 디스크 저장
 *
 * [저장 전략]
 * - 메모리 diff 샘플링: diffSampleIntervalMs(1000ms) 간격으로 [time, p1Score - p2Score] 누적
 * - 디스크 플러시: tickFlushIntervalMs(5000ms) 간격 + Ranking 종료 시 비동기 원자적 저장(tmp -> rename)
 * - 동시 쓰기 방지: isSaving / pendingSave 직렬 큐로 중복 저장 요청을 최신 스냅샷 1회로 병합
 */

const fs = require("fs");
const path = require("path");
const logger = require("winston");

const consolePrefix = "[CSL History] ";
const diffSampleIntervalMs = 1000;
const tickFlushIntervalMs = 5000;

class CslHistoryRecorder {
  constructor(config, session) {
    this.config = config;
    this.session = session;
    this.lastDiffSaveTime = -diffSampleIntervalMs;
    this.lastDiskFlushTime = -tickFlushIntervalMs;
    this.recordingDiff = false;
    this.isSaving = false;
    this.pendingSave = false;
  }

  /**
   * 매치 코드에 해당하는 히스토리 파일 경로 반환 (`temp=true`면 임시 저장용 `.tmp.json`)
   */
  getHistoryFilePath(matchCode = this.session.match_code, temp = false) {
    const baseDir = this.config.paths?.dataDir || process.cwd();
    return path.join(baseDir, `history.${matchCode}${temp ? ".tmp" : ""}.json`);
  }

  /**
   * 기존 매치 히스토리 파일이 존재하면 `session.CSL.history`로 복원 (서버 재시작·매치 전환 시 호출)
   */
  loadHistoryFile(matchCode) {
    if (!matchCode) return;

    const historyPath = this.getHistoryFilePath(matchCode);
    if (fs.existsSync(historyPath)) {
      this.session.CSL.history = JSON.parse(
        fs.readFileSync(historyPath, {
          encoding: "utf8",
          flag: "r",
        })
      );
      logger.info(consolePrefix + `Loaded match history from ${path.basename(historyPath)}!`);
    }
  }

  /**
   * 히스토리 비동기 디스크 저장 요청 (이미 저장 중이면 pendingSave 플래그만 세워 직렬화)
   */
  saveHistoryFile() {
    if (!this.session.match_code) return;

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
        const matchCode = this.session.match_code;
        if (!matchCode) break;

        const tmpPath = this.getHistoryFilePath(matchCode, true);
        const finalPath = this.getHistoryFilePath(matchCode);
        const content = JSON.stringify(this.session.CSL.history);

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
   * 특정 맵의 히스토리 엔트리 및 샘플링/플러시 타임스탬프 초기화
   */
  initMapHistory(mapId) {
    if (!mapId) return;
    this.lastDiffSaveTime = -diffSampleIntervalMs;
    this.lastDiskFlushTime = -tickFlushIntervalMs;
    this.session.CSL.history[mapId] = {
      log: [],
      score: [0, 0],
      acc: [0, 0],
      combo: [0, 0],
      miss: [0, 0],
    };
  }

  /**
   * osu!tourney ipcState 전환 시 기록 시작/중단 및 Ranking 최종 결과 저장 처리
   */
  onIpcStateChanged(newState, data) {
    const mapId = data?.beatmap?.id;
    const clients = Array.isArray(data?.tourney?.clients) ? data.tourney.clients : [];
    if (newState === 3) {
      // Playing 진입 (같은 맵 재경기 시에도 기존 기록 초기화)
      logger.info(`[tourney] Started playing map ${mapId}!`);
      this.initMapHistory(mapId);
      this.recordingDiff = true;
    } else if (newState === 1) {
      // Idle
      logger.info("[tourney] osu!tourney now idle!");
      this.recordingDiff = false;
    } else if (newState === 4) {
      // Ranking
      logger.info("[tourney] Finished playing the map!");
      this.recordingDiff = false;
      if (this.session.CSL.history[mapId]) {
        this.session.CSL.history[mapId].score = clients.map((x) => x?.play?.score ?? 0);
        this.session.CSL.history[mapId].acc = clients.map((x) => x?.play?.accuracy ?? 0);
        this.session.CSL.history[mapId].combo = clients.map((x) => x?.play?.combo?.max ?? 0);
        this.session.CSL.history[mapId].miss = clients.map((x) => x?.play?.hits?.["0"] ?? 0);
        this.saveHistoryFile();
      }
    }
  }

  /**
   * 플레이 중 매 tosu 틱마다 호출되어 일정 간격으로 점수 차 로그 누적 및 주기적 디스크 플러시
   */
  onTick(data) {
    if (!this.recordingDiff) return;
    const mapId = data?.beatmap?.id;
    const entry = this.session.CSL.history[mapId];
    const clients = Array.isArray(data?.tourney?.clients) ? data.tourney.clients : [];
    if (!entry || clients.length < 2) return;

    const time = data?.beatmap?.time?.live ?? 0;

    // 관전 클라이언트 간 동기화로 미세한 시간 되감기가 발생할 수 있어 초과 구간 로그와 플러시 기준 시각을 함께 롤백
    if (this.lastDiffSaveTime > time) {
      while (entry.log.pop()?.[0] > time);
      this.lastDiffSaveTime = time;
      this.lastDiskFlushTime = time - tickFlushIntervalMs;
    }

    if (this.lastDiffSaveTime + diffSampleIntervalMs <= time) {
      entry.log.push([time, (clients[0]?.play?.score ?? 0) - (clients[1]?.play?.score ?? 0)]);
      this.lastDiffSaveTime = time;
      if (this.lastDiskFlushTime + tickFlushIntervalMs <= time) {
        this.lastDiskFlushTime = time;
        this.saveHistoryFile();
      }
    }
  }
}

exports = module.exports = { CslHistoryRecorder };
