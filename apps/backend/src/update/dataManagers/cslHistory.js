const fs = require("fs");
const path = require("path");
const logger = require("winston");

const consolePrefix = "[CSL History] ";

class CslHistoryRecorder {
  constructor(config, session) {
    this.config = config;
    this.session = session;
    this.lastDiffSaveTime = -2000;
    this.recordingDiff = false;
  }

  getHistoryFilePath(matchCode = this.session.match_code) {
    const baseDir = this.config.paths?.dataDir || process.cwd();
    return path.join(baseDir, `history.${matchCode}.json`);
  }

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
      logger.info(consolePrefix + `Loaded match history from history.${matchCode}.json`);
    }
  }

  saveHistoryFile() {
    if (!this.session.match_code) return;
    fs.writeFileSync(
      this.getHistoryFilePath(this.session.match_code),
      JSON.stringify(this.session.CSL.history)
    );
  }

  onBeatmapChanged(mapId) {
    if (!mapId) return;
    this.lastDiffSaveTime = -2000;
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
      // Started Playing
      logger.info(`[tourney] Started playing map ${mapId}!`);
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

    if (this.lastDiffSaveTime > time) {
      while (entry.log.pop()?.[0] > time);
      this.lastDiffSaveTime = time;
    }

    if (this.lastDiffSaveTime + 1000 <= time) {
      entry.log.push([
        time,
        data.tourney.ipcClients[0].gameplay.score - data.tourney.ipcClients[1].gameplay.score,
      ]);
      this.lastDiffSaveTime = time;
      this.saveHistoryFile();
    }
  }
}

exports = module.exports = { CslHistoryRecorder };
