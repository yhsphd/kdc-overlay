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

  getHistoryFilePath(matchCode = this.session.match_code, temp = false) {
    const baseDir = this.config.paths?.dataDir || process.cwd();
    return path.join(baseDir, `history.${matchCode}${temp ? ".tmp" : ""}.json`);
  }

  loadHistoryFile(matchCode) {
    if (!matchCode) return; // Don't run if we don't have match code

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

  saveHistoryFile() {
    if (!this.session.match_code) return; // Don't run if we don't have match code

    if (this.isSaving) {
      this.pendingSave = true;  // For the do-while loop below
      return;
    }

    this.flushHistoryQueue();
  }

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
      } while (this.pendingSave); // Do it again if there's pending save task
    } catch (err) {
      logger.error(consolePrefix + `Failed to save history file: ${err?.message || err}`);
    } finally {
      this.isSaving = false;
    }
  }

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

  onIpcStateChanged(newState, data) {
    const mapId = data.menu.bm.id;
    if (newState === 3) {
      // Started Playing (also resets history on abort/rematch of the same map)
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
        this.session.CSL.history[mapId].score = data.tourney.ipcClients.map(
          (x) => x.gameplay.score
        );
        this.session.CSL.history[mapId].acc = data.tourney.ipcClients.map(
          (x) => x.gameplay.accuracy
        );
        this.session.CSL.history[mapId].combo = data.tourney.ipcClients.map(
          (x) => x.gameplay.combo.max
        );
        this.session.CSL.history[mapId].miss = data.tourney.ipcClients.map(
          (x) => x.gameplay.hits[0]
        );
        this.saveHistoryFile();
      }
    }
  }

  onTick(data) {
    if (!this.recordingDiff) return;
    const mapId = data.menu.bm.id;
    const entry = this.session.CSL.history[mapId];
    if (!entry || data.tourney.ipcClients.length < 2) return;

    const time = data.menu.bm.time.current;

    // Handle minor backward time jumps caused by osu!tourney spectator client synchronization or panic
    if (this.lastDiffSaveTime > time) {
      while (entry.log.pop()?.[0] > time);
      this.lastDiffSaveTime = time;
      this.lastDiskFlushTime = time - tickFlushIntervalMs;
    }

    if (this.lastDiffSaveTime + diffSampleIntervalMs <= time) {
      entry.log.push([
        time,
        data.tourney.ipcClients[0].gameplay.score - data.tourney.ipcClients[1].gameplay.score,
      ]);
      this.lastDiffSaveTime = time;
      if (this.lastDiskFlushTime + tickFlushIntervalMs <= time) {
        this.lastDiskFlushTime = time;
        this.saveHistoryFile();
      }
    }
  }
}

exports = module.exports = { CslHistoryRecorder };
