const path = require("path");
const chokidar = require("chokidar");
const { google } = require("googleapis");
const { v2 } = require("osu-api-extended");
const eaw = require("eastasianwidth");
const logger = require("winston");

const { SlottedSheetsFetcher } = require("./sheetsApi");
const cslSheetAdapter = require("./cslSheetAdapter");
const { getRandomInt } = require("../../../utils");

const interval = 1500;
const consolePrefix = "[Spreadsheets] ";

function getColumnLabels(firstRow) {
  const data = {};
  for (let i = 0; i < firstRow.length; i++) {
    if (firstRow[i].length > 0) data[firstRow[i]] = i;
  }
  return data;
}

class SpreadsheetManager {
  constructor(config, session) {
    this.config = config;
    this.session = session;
    this.matchInfo = [];
    this.allTeams = [];
    this.matchSchedule = ""; // CSL - Keep sheet's schedule separated with actual schedule in session
    const auth = new google.auth.GoogleAuth({
      keyFile: config.paths?.credentials || path.join(process.cwd(), "credentials.json"),
      scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
    });
    const sheets = google.sheets({ version: "v4", auth });
    this.fetcher = new SlottedSheetsFetcher(sheets, config.sheet);
  }

  async init() {
    this.setup();

    // REVIEW(csl-2027) [#01 | HIGH | async | scope:core] Google Sheets 폴링 루프 및 `matchChanged()`에 `.catch()` / `try-catch` 누락
    //   현상: Google Sheets API가 네트워크 튐·쿼터·인증 오류 등으로 1회만 실패해도 Unhandled Promise Rejection으로 프로세스가 크래시되거나 폴링 루프가 영구 정지함 (스모크 테스트에서 실재현)
    //   제안: 각 루프를 `async/await` + `try/catch`로 감싸 오류 로깅 후 `finally`에서 다음 `setTimeout` 예약 (실패 시 백오프), `setup()`의 `this.matchChanged()`에도 `.catch()` 추가
    const updateMatchInfoLoop = () => {
      this.updateMatchInfo().then(() => {
        setTimeout(updateMatchInfoLoop, interval + getRandomInt(100));
      });
    };

    const cslUpdateOtherMatchesLoop = () => {
      cslSheetAdapter.updateOtherMatches(this.fetcher, this.session, getColumnLabels).then(() => {
        setTimeout(cslUpdateOtherMatchesLoop, interval + getRandomInt(100));
      });
    };

    cslUpdateOtherMatchesLoop();
    updateMatchInfoLoop();
  }

  setup() {
    chokidar.watch(this.config.paths.streamConfig).on("all", () => {
      if (this.session.type === "match") {
        // Fetch match info only when match mode
        this.matchChanged();
      }
    });
  }

  async updateTeams(teams) {
    if (this.session.type !== "match") return;

    const range = "Teams"; // Specifying only the sheet name as range to get the whole cells in the sheet
    const res = await this.fetcher.fetchRange(range);
    const rows = res.values; // Got data from the sheet

    const labels = getColumnLabels(rows[0]);

    const teamsData = new Array(teams.length);

    for (let i = 1; i < rows.length; i++) {
      const teamData = {
        name: rows[i][labels.TeamName],
        acronym: rows[i][labels.Acronym],
        seed: parseInt(rows[i][labels.Seed]),
        // REVIEW(csl-2027) [#14 | INFO | rule-deferred | scope:csl] KDC 2v2 유산의 `players[1]`(`uid2`, `Player2`) 슬롯 생성
        //   현상: 1v1 대회 시트에서 `uid2`/`Player2`가 비어 있어 `players[1]`에 `{ id: NaN, nick: undefined }` 엔트리가 항상 포함됨 (`if (!id) continue`로 API 호출은 스킵되나 불필요한 더미 존재)
        //   제안(2027 포맷 확정 후): 1v1 고정 시 유효한 `uid`가 있는 플레이어만 `players` 배열에 포함하도록 정리
        players: [
          { id: parseInt(rows[i][labels.uid1]), nick: rows[i][labels.Player1], rank: 0 },
          { id: parseInt(rows[i][labels.uid2]), nick: rows[i][labels.Player2], rank: 0 },
        ],
        comment: rows[i][labels.comment],
      };

      if (!teamData) continue;

      if (teams.includes(parseInt(rows[i][labels.Index])))
        teamsData[teams.indexOf(parseInt(rows[i][labels.Index]))] = teamData;
    }

    for (let i = 0; i < teamsData.length; i++) {
      for (let j = 0; j < 2; j++) {
        if (!teamsData[i].players[j].id) continue;
        logger.verbose(
          consolePrefix + `Querying rank and pp of player id ${teamsData[i].players[j].id}`
        );
        const playerdata = await v2.users.details({
          user: teamsData[i].players[j].id,
          mode: "osu",
          key: "id",
        });
        teamsData[i].players[j].rank = playerdata.statistics.global_rank;
        teamsData[i].players[j].pp = playerdata.statistics.pp;
      }
    }

    this.allTeams = cslSheetAdapter.buildCslAllTeams(rows, labels);
    this.session.teams = teamsData;
    this.session.CSL.teams = this.allTeams;
    logger.info(consolePrefix + `Found teams ${teams} on sheet!`);
  }

  async matchChanged() {
    await this.updateMatchInfo(); // Update match info first

    this.session.schedule = this.matchSchedule; // CSL temporal change: timer control - update schedule value with on on sheet only when the matchCode has changed

    const rows = this.matchInfo;

    logger.info(consolePrefix + `Found match <${this.session.match_code}> on sheet!`);
    const teamNums = cslSheetAdapter.parseMatchTeamNums(rows);
    logger.verbose(consolePrefix + "Going to query teams " + teamNums);

    await this.updateTeams(teamNums);
    await this.updateMappool(this.session.mappool_name);

    const streamTitle = cslSheetAdapter.getStreamTitle(rows) || "";
    const titleLen = Math.max(eaw.length(streamTitle), 2);
    const lines = [];

    lines.push("┌" + "─".repeat(titleLen - 2) + "┐");
    lines.push(streamTitle);
    lines.push("└" + "─".repeat(titleLen - 2) + "┘");

    logger.warn(
      consolePrefix +
        "Stream title generated. Copy & paste the following to your streamer dashboard:\n" +
        lines.join("\n")
    );
    this.session.stream_title = streamTitle;
  }

  async updateMappool(mappoolName) {
    // REVIEW(csl-2027) [#12 | INFO | rule-deferred | scope:csl] `Mappool` 시트 스키마 불일치로 인한 `mappool.json` 수동 의존
    //   현상: 실제 시트의 `Mappool` 탭 컬럼은 `RoundCode, Code, map_id, meta` 4개뿐이어서 `mappool.json`이 없으면 `mapset_id/cs/ar/od/hp/sr/bpm/length`가 전부 undefined/NaN으로 깨짐
    //   제안(2027 시트 확정 후): 시트에서 `RoundCode`, `Code`, `map_id`만 읽고 백엔드에서 `osu!api v2`로 메타데이터를 자동 조회·캐싱하도록 개선 (또는 `mappool.json` 전용 정책 명시)
    if (this.session.mappool_manual) return; // Don't get mappool info from the sheet if it is provided manually

    const range = "Mappool"; // Specifying only the sheet name as range to get the whole cells in the sheet
    const res = await this.fetcher.fetchRange(range);
    const rows = res.values; // Got data from the sheet

    const labels = getColumnLabels(rows[0]);

    let mappool = [];

    let gettingMappool = false;
    for (let i = 1; i < rows.length; i++) {
      if (rows[i][labels.RoundCode] === mappoolName) {
        if (!gettingMappool) gettingMappool = true;
      } else if (gettingMappool) {
        // Finished reading current bracket's mappool
        break;
      }

      if (gettingMappool) {
        mappool.push({
          map_id: parseInt(rows[i][labels.map_id]),
          mapset_id: parseInt(rows[i][labels.mapset_id]),
          code: rows[i][labels.Code],
          background: rows[i][labels.background],
          cover: rows[i][labels.cover],
          title: rows[i][labels.title],
          artist: rows[i][labels.artist],
          mapper: rows[i][labels.mapper],
          difficulty: rows[i][labels.difficulty],
          stats: {
            cs: parseFloat(rows[i][labels.cs]),
            ar: parseFloat(rows[i][labels.ar]),
            od: parseFloat(rows[i][labels.od]),
            hp: parseFloat(rows[i][labels.hp]),
            sr: parseFloat(rows[i][labels.sr]),
            bpm: parseFloat(rows[i][labels.bpm]),
            length: parseFloat(rows[i][labels.length]),
          },
        });
      }
    }

    if (mappool.length) {
      this.session.mappool = mappool;
      logger.info(
        consolePrefix + `Found mappool <${mappoolName}> (size: ${mappool.length}) on sheet!`
      );
    }
  }

  async updateMatchInfo() {
    if (this.session.type !== "match") return; // Not accessing the sheet if not in match mode

    const range = this.session.match_code; // Specifying only the sheet name (which is same with the match code) as range to get the whole cells in the sheet
    const res = await this.fetcher.fetchRange(range);

    const rows = res.values; // Got data from the sheet

    this.matchInfo = rows;
    this.matchSchedule = cslSheetAdapter.applyMatchInfo(this.session, rows);
  }
}

exports = module.exports = { SpreadsheetManager };
