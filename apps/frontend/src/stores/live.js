/**
 * 고빈도 실시간(`live`) 도메인 Pinia 스토어 (백엔드 `session.live`와 1:1 일치)
 *
 * - `shallowRef`로 서버 스냅샷을 O(1) 참조 교체해 30Hz 갱신 시 깊은 Proxy 래핑 비용을 제거
 * - 컴포넌트는 원시값 `computed`로 구독해 실제 값이 바뀐 요소만 최소 리렌더
 */

import { computed, shallowRef } from "vue";
import { defineStore } from "pinia";

/**
 * 소켓 연결 전 초기 렌더링 안전성을 위한 `live` 기본 스키마
 * - SSOT: `apps/backend/src/templates/session.js` (`live` 도메인)
 *   - `now_playing.osu`: `apps/backend/src/templates/map.js`
 *   - `now_playing.fb2k`: `apps/backend/src/templates/fb2k.js`
 *   - `ipcState`: `apps/backend/src/templates/ipcState.js` (`IPC_STATE`)
 * - 백엔드 스키마 변경 시 이 초기값도 함께 동기화할 것
 */
function createEmptyLive() {
  return {
    now_playing: {
      mode: "osu",
      osu: {
        map_id: 0,
        md5: "",
        mapset_id: 0,
        code: "",
        mods: 0,
        background: "",
        cover: "",
        title: "",
        artist: "",
        mapper: "",
        difficulty: "",
        time: 0,
        length: 0,
        count_circles: 0,
        count_sliders: 0,
        count_spinners: 0,
        stats: {
          cs: 0,
          ar: 0,
          od: 0,
          hp: 0,
          sr: 0,
          bpm: 0,
          length: 0,
          modified: {
            cs: 0,
            ar: 0,
            od: 0,
            hp: 0,
            sr: 0,
            bpm: 0,
            length: 0,
          },
        },
      },
      fb2k: {
        cover: "/api/fb2k/albumart",
        title: "",
        artist: "",
        time: 0,
        length: 0,
      },
    },
    lobby: {
      players: [],
      bo: 0,
      aspect: 1,
      scores: [0, 0],
      set_scores: [0, 0],
    },
    ipcState: "initialising",
  };
}

export const useLiveStore = defineStore("live", () => {
  const live = shallowRef(createEmptyLive());

  const nowPlaying = computed(() => live.value.now_playing);
  const lobby = computed(() => live.value.lobby);
  const ipcState = computed(() => live.value.ipcState);

  /**
   * 소켓 `sync.live` 또는 `live` 이벤트 페이로드를 불변 스냅샷으로 교체
   */
  function applyLive(payload) {
    if (!payload || typeof payload !== "object") return;
    live.value = payload;
  }

  function reset() {
    live.value = createEmptyLive();
  }

  return {
    live,
    nowPlaying,
    lobby,
    ipcState,
    applyLive,
    reset,
  };
});
