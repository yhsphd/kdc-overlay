/**
 * 오버레이 세션의 도메인 분리 루트 템플릿 (SSOT)
 *
 * - `state`:   저빈도 경기·시트·설정·컨트롤·채팅 상태 (Socket.IO `state` 채널 및 `useMatchStore`와 1:1 일치)
 * - `live`:    고빈도 실시간 상태 — tosu/fb2k (Socket.IO `live` 채널 및 `useLiveStore`와 1:1 일치)
 * - `history`: 매치별 맵 플레이 히스토리 (REST `/api/history` + `history:update` 및 `useHistoryStore`와 1:1 일치)
 */

const { IPC_STATE } = require("./ipcState");

exports = module.exports = {
  state: {
    type: "",
    match_code: "",
    bracket: "0",
    mappool_name: "",
    mappool_manual: false,
    bo: 0,
    stream_title: "",
    schedule: "2023-04-05T16:00:00+09:00",
    teams: [
      {
        name: "",
        acronym: "",
        seed: 0,
        players: [
          {
            id: 0,
            nick: "",
            rank: 0,
          },
          {
            id: 0,
            nick: "",
            rank: 0,
          },
        ],
      },
      {
        name: "",
        acronym: "",
        seed: 0,
        players: [
          {
            id: 0,
            nick: "",
            rank: 0,
          },
          {
            id: 0,
            nick: "",
            rank: 0,
          },
        ],
      },
    ],
    mappool: [],
    progress: {
      phase: "",
      curmap: 0,
      first_pick: 0,
      first_ban: 0,
      order: [],
      phases: [
        {
          label: "",
          order: [],
        },
      ],
    },
    chat: [],
    CSL: {
      people: [],
      teams: [],
      matches: {},
    },
  },
  live: {
    now_playing: {
      mode: "",
      osu: require("./map"),
      fb2k: require("./fb2k"),
    },
    lobby: {
      players: [],
      bo: 0,
      aspect: 1,
      scores: [0, 0],
      set_scores: [0, 0],
    },
    ipcState: IPC_STATE.INITIALISING,
  },
  history: {},
};
