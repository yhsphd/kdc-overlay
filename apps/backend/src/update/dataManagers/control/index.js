const fs = require("fs");
const chokidar = require("chokidar");
const csv = require("csvtojson");
const logger = require("winston");

const { ControlEventHandlers } = require("./eventHandlers");

const consolePrefix = "[Control] ";

class ControlManager {
  constructor(config, session, io, { onStateChange } = {}) {
    this.config = config;
    this.session = session;
    this.io = io;
    this.onStateChange = onStateChange;
    this.handlers = new ControlEventHandlers(config, session);
  }

  init() {
    this.setup();
    this.CSL_watchPeopleList();
  }

  setup() {
    // REVIEW(csl-2027) [#05 | HIGH | security | scope:core] `control` 소켓 이벤트 무인증 처리 (신규 Control 체계 구축 시 통합 예정)
    //   현상: 검증 없이 모든 클라이언트의 `control` 요청을 즉시 수락
    //   제안: Milestone 3~4 `apps/control` + Companion HTTP API 구축 시 `config.controlToken` 공통 인증 미들웨어로 통합 적용
    this.io.on("connection", (socket) => {
      socket.on("control", (res) => {
        this.handleControlEvent(res, this.io);
      });
    });
  }

  async loadPeopleList() {
    const csvPath = this.config.paths.peopleCsv;
    if (!fs.existsSync(csvPath)) {
      logger.warn(consolePrefix + "people.csv not found; skipping.");
      this.session.CSL.people = [];
      this.onStateChange?.();
      return;
    }

    try {
      this.session.CSL.people = await csv().fromFile(csvPath);
      logger.info(
        consolePrefix + `Loaded ${this.session.CSL.people.length} entries from people.csv`
      );
      this.onStateChange?.();
    } catch (err) {
      logger.error(consolePrefix + `Failed to load people.csv: ${err?.message || err}`);
    }
  }

  CSL_watchPeopleList() {
    this.loadPeopleList();

    chokidar
      .watch(this.config.paths.peopleCsv, {
        ignoreInitial: true,
        awaitWriteFinish: { stabilityThreshold: 100 },
      })
      .on("add", () => this.loadPeopleList())
      .on("change", () => this.loadPeopleList())
      .on("unlink", () => {
        // Cannot read people.csv in the first time; not running loadPeopleList()
        logger.warn(consolePrefix + "people.csv removed.");
        this.session.CSL.people = [];
        this.onStateChange?.();
      });
  }

  handleControlEvent(data, io) {
    logger.verbose(data);
    switch (data.type) {
      case "titleUpdate":
        this.handlers.updateTitle(data.data); // data: <String> new Stream Title
        this.onStateChange?.();
        break;
      case "scheduleUpdate":
        this.handlers.updateSchedule(data.data); // data: <String> new schedule in ISO
        this.onStateChange?.();
        break;
      case "showPersonCards":
        this.handlers.showPersonCards(data.data, io); // "data":{"duration":5,"people":[{"nick":"Fuvell","pfp":"https://a.ppy.sh/10220343","uid":"10220343","desc":"Host"}]}
        break;
    }
  }
}

exports = module.exports = { ControlManager };
