const express = require("express");
const fs = require("fs");
const chokidar = require("chokidar");
const yaml = require("js-yaml");
const logger = require("winston");

const dataManagers = require("./dataManagers");
const sessionTemplate = require("../templates/session");

class DataUpdater {
  constructor(config, io, clients) {
    this.config = config;
    this.session = sessionTemplate;
    this.io = io;

    this.router = express.Router();

    this.managers = {
      control: new dataManagers.ControlManager(this.config, this.session, this.io),
      spreadsheet: new dataManagers.SpreadsheetManager(this.config, this.session, {
        sheets: clients.sheets,
        osuApi: clients.osuApi,
      }),
      fb2k: new dataManagers.Fb2kManager(this.config, this.session, {
        beefweb: clients.beefweb,
      }),
      tosu: new dataManagers.TosuManager(this.config, this.session, {
        tosu: clients.tosu,
        osuApi: clients.osuApi,
      }),
    };

    // REVIEW(csl-2027) [#11 | HIGH | perf | scope:core] 100ms 주기 전체 `session` 풀 브로드캐스트 병목
    //   현상: `CSL.history`(43KB+), `mappool`(12KB+), 무한 누적 `chat`까지 포함한 전체 객체를 매 100ms마다 모든 OBS 브라우저 소스에 직렬화 송신 (GPD Win Max 2 25~28W 부하 + T-10 100ms 지연 기준 저해)
    //   제안: Milestone 3에서 `sync`(초기 1회) / `live`(tosu 즉시 초경량) / `state`(변경 감지 시) / `history`(맵 종료 1회 + REST 조회)로 채널 분리 및 `chat` 최대 길이 제한
    setInterval(() => this.broadcastUpdate(), 100);
  }

  init() {
    this.setup();

    Object.values(this.managers).forEach((manager) => {
      manager.init();
    });

    this.router.get("/", (req, res) => {
      res.json(this.session);
    });
  }

  setup() {
    // Load initial config synchronously before managers start polling
    this.loadStreamConfig();
    this.loadManualMappool();

    // Load streamConfig values and try to get mappool data from mappool.json
    // Update data whenever the files are changed
    chokidar
      .watch(this.config.paths.streamConfig, { awaitWriteFinish: { stabilityThreshold: 100 } })
      .on("change", () => {
        this.loadStreamConfig();
        this.managers.spreadsheet.reloadMatchData(); // Will exit by itself if not in match mode
      });
    chokidar.watch(this.config.paths.mappool).on("all", () => this.loadManualMappool());
  }

  /**
   * Broadcast session data
   */
  broadcastUpdate() {
    this.io.emit("update", this.session);
  }

  loadStreamConfig() {
    logger.info("streamConfig file updated!");
    const streamConfig = yaml.load(
      fs.readFileSync(this.config.paths.streamConfig, {
        encoding: "utf8",
        flag: "r",
      })
    );
    Object.assign(this.session, {
      type: streamConfig.type,
      match_code: streamConfig.match_code,
      mappool_name: streamConfig.mappool_name,
      bracket: streamConfig.mappool_name,
      schedule: streamConfig.schedule,
      stream_title: streamConfig.title,
    });
    this.managers.tosu.historyRecorder.loadHistoryFile(streamConfig.match_code);
  }

  loadManualMappool() {
    // Get mappool data from mappool.json if exists
    if (fs.existsSync(this.config.paths.mappool)) {
      logger.warn("Manual mappool: got mappool data from the mappool.json");
      this.session.mappool_manual = true;
      this.session.mappool = JSON.parse(
        fs.readFileSync(this.config.paths.mappool, "utf-8")
      ).mappool;
    } else {
      this.session.mappool_manual = false;
    }
  }
}

exports = module.exports = { DataUpdater };
