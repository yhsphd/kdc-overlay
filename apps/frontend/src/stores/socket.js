/**
 * Socket.IO `/update` 네임스페이스 연결 관리 및 도메인 스토어 분배 허브
 *
 * [수신 이벤트 -> 대상 스토어]
 * - `sync`:           `useMatchStore.applyState` + `useLiveStore.applyLive` + `useHistoryStore.fetchHistory`
 * - `state`:          `useMatchStore.applyState`
 * - `live`:           `useLiveStore.applyLive`
 * - `history:update`: `useHistoryStore.applyUpdate`
 */

import { ref } from "vue";
import { io } from "socket.io-client";
import { defineStore } from "pinia";

import { rootUrl } from "@/assets/utils";
import { useLiveStore } from "./live";
import { useMatchStore } from "./match";
import { useHistoryStore } from "./history";

const URL = rootUrl + "/update";

export const socket = io(URL, { autoConnect: false });

export const useSocketStore = defineStore("socket", () => {
  const connected = ref(false);
  const currentBaseUrl = ref(rootUrl);

  const liveStore = useLiveStore();
  const matchStore = useMatchStore();
  const historyStore = useHistoryStore();

  let bound = false;

  const onConnect = () => {
    connected.value = true;
  };

  const onDisconnect = () => {
    connected.value = false;
  };

  const onSync = (payload) => {
    if (!payload || typeof payload !== "object") return;
    matchStore.applyState(payload.state);
    liveStore.applyLive(payload.live);
    // 43KB+ 히스토리는 sync에 포함되지 않으므로 연결 시 REST로 1회 초기 로드
    historyStore.fetchHistory("", currentBaseUrl.value);
  };

  const onState = (payload) => {
    matchStore.applyState(payload);
  };

  const onLive = (payload) => {
    liveStore.applyLive(payload);
  };

  const onHistoryUpdate = (payload) => {
    historyStore.applyUpdate(payload);
  };

  /**
   * 도메인 채널 리스너 바인딩 (HMR 재실행 시에도 중복 등록 없이 안전 재바인딩)
   */
  function bindEvents() {
    if (bound) {
      unbindEvents();
    }
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("sync", onSync);
    socket.on("state", onState);
    socket.on("live", onLive);
    socket.on("history:update", onHistoryUpdate);
    bound = true;
  }

  function unbindEvents() {
    socket.off("connect", onConnect);
    socket.off("disconnect", onDisconnect);
    socket.off("sync", onSync);
    socket.off("state", onState);
    socket.off("live", onLive);
    socket.off("history:update", onHistoryUpdate);
    bound = false;
  }

  function sendEvent(name, value) {
    socket.emit(name, value);
  }

  function sendControlEvent(type, data) {
    sendEvent("control", { type, data });
  }

  function connect() {
    if (!socket.connected) {
      socket.connect();
    }
  }

  function getURI() {
    return socket.io.uri;
  }

  function reconnectTo(url) {
    const trimmed = String(url || "").replace(/\/+$/, "");
    currentBaseUrl.value = trimmed;
    socket.io.uri = trimmed + "/update";
    socket.disconnect().connect();
  }

  return {
    connected,
    currentBaseUrl,
    bindEvents,
    unbindEvents,
    sendEvent,
    sendControlEvent,
    connect,
    getURI,
    reconnectTo,
  };
});
