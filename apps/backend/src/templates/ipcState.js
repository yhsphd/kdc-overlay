/**
 * osu!tourney `ipcState` 정수 코드 ↔ 문자열 Enum 매핑
 *
 * - tosu v2(`/websocket/v2`)는 `tourney.ipcState`를 숫자(0~4)로만 노출하므로
 *   `TosuManager` 경계에서 1회 문자열 Enum으로 정규화해 백엔드·소켓·프론트 전역에서 공유
 * - 네이밍은 tosu `packages/common/enums/osu.ts`의 camelCase 규칙을 따름
 */

const IPC_STATE = Object.freeze({
  INITIALISING: "initialising",
  IDLE: "idle",
  WAITING_FOR_CLIENTS: "waitingForClients",
  PLAYING: "playing",
  RANKING: "ranking",
  UNKNOWN: "unknown",
});

const IPC_STATE_BY_CODE = Object.freeze({
  0: IPC_STATE.INITIALISING,
  1: IPC_STATE.IDLE,
  2: IPC_STATE.WAITING_FOR_CLIENTS,
  3: IPC_STATE.PLAYING,
  4: IPC_STATE.RANKING,
});

const VALID_IPC_STATES = new Set(Object.values(IPC_STATE));

/**
 * tosu v2 `tourney.ipcState` 숫자(또는 이미 정규화된 문자열)를 표준 camelCase Enum 문자열로 변환
 */
function normalizeIpcState(value) {
  if (typeof value === "string") {
    return VALID_IPC_STATES.has(value) ? value : IPC_STATE.UNKNOWN;
  }
  return IPC_STATE_BY_CODE[value] ?? IPC_STATE.UNKNOWN;
}

exports = module.exports = {
  IPC_STATE,
  IPC_STATE_BY_CODE,
  normalizeIpcState,
};
