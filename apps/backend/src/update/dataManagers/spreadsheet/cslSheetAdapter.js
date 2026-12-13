const { get2dValue } = require("../../../utils");

function parseMatchTeamNums(rows) {
  return [parseInt(get2dValue.byRange(rows, "N4")), parseInt(get2dValue.byRange(rows, "S4"))];
}

function getStreamTitle(rows) {
  return get2dValue.byRange(rows, "W2");
}

function buildCslAllTeams(rows, labels) {
  const allTeamsData = [];
  for (let i = 1; i < rows.length; i++) {
    allTeamsData[rows[i][labels.Index]] = {
      id: parseInt(rows[i][labels.uid1]),
      nick: rows[i][labels.Player1],
      rank: 0,
      comment: rows[i][labels.comment],
    };
  }
  return allTeamsData;
}

function applyMatchInfo(session, rows) {
  session.bracket = get2dValue.byRange(rows, "W7");
  session.mappool_name = get2dValue.byRange(rows, "G2");
  session.bo = parseInt(get2dValue.byRange(rows, "W4"));
  const matchSchedule = get2dValue.byRange(rows, "W3");

  // Get Match Progress Data (existing CSL sheet format: B3:C)
  const progressData = get2dValue.byRange(rows, "B3:C");

  session.progress.curmap = parseInt(progressData[0][1]);
  session.progress.first_ban = parseInt(progressData[1][1]);
  session.progress.first_pick = parseInt(progressData[2][1]);

  const order = [];
  for (let i = 3; i < progressData.length; i++) {
    if (!progressData[i][1]) {
      // Stop reading if empty
      break;
    }

    const pick = JSON.parse(progressData[i][1]);

    if (pick.pick !== -1) {
      // pass if invalid pick
      order.push(pick);
    }
  }

  session.progress.order = order;

  return matchSchedule;
}

async function updateOtherMatches(fetcher, session, getColumnLabels) {
  // REVIEW(csl-2027) [#13 | INFO | rule-deferred | scope:csl] `Schedule` 시트 `M1`~`M5` 브래킷 및 컬럼 인덱스(`slice(7, 9)`, `slice(13, 15)`) 하드코딩
  //   현상: 시트에 `Round` 컬럼(`MQF`/`MSF`/`MF` 등)과 헤더명(`Red`, `Blue`, `R`, `B`)이 있는데도 6강(`M1`~`M5`) switch문과 고정 컬럼 인덱스에 의존 중. 시트 열 순서 변경이나 Day 1 결정전/2027 포맷 변경 시 오동작
  //   제안(2027 룰·시트 확정 후): `labels.Red`, `labels.Blue`, `labels.R`, `labels.B`, `labels.Round` 헤더 기반으로 일반화
  if (session.type !== "match") return;

  const range = "Schedule";
  const res = await fetcher.fetchRange(range);
  const rows = res.values;
  const labels = getColumnLabels(rows[0]);

  const matches = {};

  for (let i = 1; i < rows.length; i++) {
    const matchCode = rows[i][labels.Match];
    if (matchCode && matchCode.startsWith("M")) {
      matches[matchCode] = {
        code: matchCode,
        bracket: (() => {
          switch (matchCode) {
            case "M1":
            case "M2":
              return "Quarterfinals";
            case "M3":
            case "M4":
              return "Semifinals";
            case "M5":
              return "Final";
            default:
              return "";
          }
        })(),
        schedule: rows[i][labels.iso],
        players: rows[i].slice(7, 9).map((x) => parseInt(x)),
        result: rows[i].slice(13, 15).map((x) => parseInt(x)),
      };
    }
  }

  Object.assign(session.CSL.matches, matches);
}

exports = module.exports = {
  parseMatchTeamNums,
  getStreamTitle,
  buildCslAllTeams,
  applyMatchInfo,
  updateOtherMatches,
};
