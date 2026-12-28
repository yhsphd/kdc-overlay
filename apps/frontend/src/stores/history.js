/**
 * 매치 플레이 히스토리(`history`) 도메인 Pinia 스토어 (백엔드 `/api/history` + `history:update`와 1:1 일치)
 *
 * - 엔트리 스키마 SSOT: `apps/backend/src/update/dataManagers/cslHistory.js` (`createEmptyMapHistory` / `normalizeHistoryEntry`)
 * - 최초 소켓 연결(`sync`) 시 REST `GET /api/history`로 1회 초기 로드
 * - 이후 맵 종료(`Ranking`) 또는 매치 전환 시 `history:update` 이벤트로 단건/전체 반응형 갱신
 * - `shallowRef`를 사용해 43KB+ 히스토리 로그 배열의 깊은 Proxy 래핑 오버헤드를 방지
 */

import { ref, shallowRef } from "vue";
import { defineStore } from "pinia";
import { rootUrl } from "@/assets/utils";

export const useHistoryStore = defineStore("history", () => {
  const matchCode = ref("");
  const history = shallowRef({});
  const loading = ref(false);
  const error = ref("");

  /**
   * REST API에서 현재 매치(또는 지정 매치 코드)의 정규화된 히스토리를 조회 (2027 포맷)
   */
  async function fetchHistory(targetMatchCode = "", baseUrl = rootUrl) {
    loading.value = true;
    error.value = "";
    try {
      const normalizedBase = baseUrl || "";
      const url = targetMatchCode
        ? `${normalizedBase}/api/history/${encodeURIComponent(targetMatchCode)}`
        : `${normalizedBase}/api/history`;
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) {
        if (res.status === 404) {
          matchCode.value = targetMatchCode;
          history.value = {};
          return;
        }
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json();
      matchCode.value = data?.matchCode ?? targetMatchCode ?? "";
      history.value = data?.history && typeof data.history === "object" ? data.history : {};
    } catch (err) {
      error.value = err?.message || "Failed to fetch match history";
    } finally {
      loading.value = false;
    }
  }

  /**
   * Socket.IO `history:update` 이벤트 반영 (`{ matchCode, mapId?, entry?, full? }`)
   */
  function applyUpdate(payload) {
    if (!payload || typeof payload !== "object") return;

    if (payload.full && typeof payload.full === "object") {
      matchCode.value = payload.matchCode ?? matchCode.value;
      history.value = payload.full;
      return;
    }

    if (payload.mapId != null && payload.entry) {
      const mapKey = String(payload.mapId);
      // 매치가 전환된 상태에서 단건이 도착한 경우 이전 매치 엔트리와 섞이지 않도록 초기화
      if (payload.matchCode && matchCode.value && payload.matchCode !== matchCode.value) {
        matchCode.value = payload.matchCode;
        history.value = { [mapKey]: payload.entry };
      } else {
        if (payload.matchCode) matchCode.value = payload.matchCode;
        history.value = { ...history.value, [mapKey]: payload.entry };
      }
    }
  }

  function getMapHistory(mapId) {
    if (mapId == null) return null;
    return history.value?.[String(mapId)] ?? null;
  }

  function reset() {
    matchCode.value = "";
    history.value = {};
    error.value = "";
  }

  return {
    matchCode,
    history,
    loading,
    error,
    fetchHistory,
    applyUpdate,
    getMapHistory,
    reset,
  };
});
