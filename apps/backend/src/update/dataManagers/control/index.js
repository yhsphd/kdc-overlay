const chokidar = require("chokidar");
const csv = require("csvtojson");
const logger = require("winston");

const { ControlEventHandlers } = require("./eventHandlers");

class ControlManager {
  constructor(config, session, io) {
    this.config = config;
    this.session = session;
    this.io = io;
    this.handlers = new ControlEventHandlers(config, session);
  }

  init() {
    this.setup();
    this.CSL_watchPeopleList();
  }

  setup() {
    // REVIEW(csl-2027) [#05 | HIGH | security | scope:core] `control` 소켓 이벤트 무인증 처리
    //   현상: 검증 없이 모든 클라이언트의 `control` 요청을 즉시 수락
    //   제안: `config.controlToken` 설정 시 `res.token` 또는 `socket.handshake.auth.token` 검증 추가
    this.io.on("connection", (socket) => {
      socket.on("control", (res) => {
        this.handleControlEvent(res, this.io);
      });
    });
  }

  CSL_watchPeopleList() {
    // REVIEW(csl-2027) [#10 | MEDIUM | async | scope:csl] `people.csv` 감시 에러 처리 누락 및 `all` 이벤트 중복 실행
    //   현상: `csv().fromFile()`에 `.catch()`가 없어 파일 삭제(`unlink`) 또는 에디터 저장 중 임시 잠금 시 Unhandled Rejection 발생 가능
    //   제안: 초기 1회 안전 로드 후 `add`/`change` 이벤트만 구독 + `fs.existsSync` 확인 및 `.catch()` 로깅 추가
    chokidar.watch(this.config.paths.peopleCsv).on("all", () => {
      csv()
        .fromFile(this.config.paths.peopleCsv)
        .then((jsonObj) => {
          this.session.CSL.people = jsonObj;
        });
    });
  }

  handleControlEvent(data, io) {
    logger.verbose(data);
    switch (data.type) {
      case "titleUpdate":
        this.handlers.updateTitle(data.data); // data: <String> new Stream Title
        break;
      case "scheduleUpdate":
        this.handlers.updateSchedule(data.data); // data: <String> new schedule in ISO
        break;
      case "showPersonCards":
        this.handlers.showPersonCards(data.data, io); // "data":{"duration":5,"people":[{"nick":"Fuvell","pfp":"https://a.ppy.sh/10220343","uid":"10220343","desc":"Host"}]}
        break;
    }
  }
}

exports = module.exports = { ControlManager };
