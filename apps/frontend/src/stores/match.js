/**
 * 저빈도 경기·시트·설정·컨트롤(`state`) 도메인 Pinia 스토어 (백엔드 `session.state`와 1:1 일치)
 *
 * - 백엔드가 SHA-256 해시 비교 후 변경 시에만 `state`를 송신하므로 평상시 리렌더 0
 * - `shallowRef` 스냅샷 교체로 배열 원본 유지
 */

import { computed, shallowRef } from "vue";
import { defineStore } from "pinia";

/**
 * 소켓 연결 전 초기 렌더링 안전성을 위한 `state` 기본 스키마
 * - SSOT: `apps/backend/src/templates/session.js` (`state` 도메인)
 * - 백엔드 스키마 변경 시 이 초기값도 함께 동기화할 것
 */
function createEmptyState() {
  return {
    type: "",
    match_code: "",
    bracket: "",
    mappool_name: "",
    mappool_manual: false,
    bo: 0,
    stream_title: "",
    schedule: "",
    teams: [],
    mappool: [],
    progress: {
      phase: "",
      curmap: 0,
      first_pick: 0,
      first_ban: 0,
      order: [],
      phases: [],
    },
    chat: [],
    CSL: {
      people: [],
      teams: [],
      matches: {},
    },
  };
}

export const useMatchStore = defineStore("match", () => {
  const state = shallowRef(createEmptyState());

  const matchCode = computed(() => state.value.match_code);
  const bracket = computed(() => state.value.bracket);
  const mappoolName = computed(() => state.value.mappool_name);
  const bo = computed(() => state.value.bo);
  const streamTitle = computed(() => state.value.stream_title);
  const schedule = computed(() => state.value.schedule);
  const teams = computed(() => state.value.teams || []);
  const mappool = computed(() => state.value.mappool || []);
  const progress = computed(() => state.value.progress);
  const chat = computed(() => state.value.chat || []);
  const csl = computed(() => state.value.CSL);

  /**
   * 소켓 `sync.state` 또는 `state` 이벤트 페이로드를 불변 스냅샷으로 교체
   */
  function applyState(payload) {
    if (!payload || typeof payload !== "object") return;
    state.value = payload;
  }

  function reset() {
    state.value = createEmptyState();
  }

  return {
    state,
    matchCode,
    bracket,
    mappoolName,
    bo,
    streamTitle,
    schedule,
    teams,
    mappool,
    progress,
    chat,
    csl,
    applyState,
    reset,
  };
});
