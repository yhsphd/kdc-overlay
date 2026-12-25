const { EventEmitter } = require("events");
const logger = require("winston");

const consolePrefix = "[Beefweb] ";
const reconnectDelayMs = 3000;
const sseQueryParams = "player=true&trcolumns=%25artist%25,%25title%25";

/**
 * foobar2000 foo_beefweb 플러그인과 통신하는 순수 외부 I/O 클라이언트.
 *
 * 발행 이벤트:
 * - "connected": Beefweb SSE 스트림 연결 성공 시 (미연결 → 연결 전환 시 1회)
 * - "disconnected": foobar2000 종료·네트워크 단절 또는 stopUpdates() 호출 시 (연결 → 미연결 전환 시 1회)
 * - "player": SSE 페이로드에 player 상태가 포함되어 수신될 때마다 (player 객체 전달)
 *
 * 참고 — "정지(stopped)" vs "foobar2000 종료(disconnected)" 구분:
 * - 정지 상태: SSE 연결은 유지(this.connected === true)되며 "player" 이벤트로 playbackState === "stopped" 수신
 * - 종료 상태: SSE 스트림이 닫히거나 연결 실패하여 this.connected === false가 되고 "disconnected" 이벤트 발행
 */
class BeefwebClient extends EventEmitter {
  constructor(beefwebConfig = {}) {
    super();
    this.host = beefwebConfig.host || "127.0.0.1";
    this.port = beefwebConfig.port || 8880;
    this.connected = false;
    this.stopped = false;
    this.abortController = null;
    this.reconnectTimer = null;
  }

  get baseUrl() {
    return `http://${this.host}:${this.port}`;
  }

  /**
   * 현재 재생 중인 트랙의 앨범아트를 foobar2000 Beefweb에서 그대로 조회
   */
  async getArtworkResponse() {
    return fetch(`${this.baseUrl}/api/artwork/current`, {
      signal: AbortSignal.timeout(3000),
    });
  }

  /**
   * Beefweb SSE 스트림 구독을 시작
   */
  startUpdates() {
    if (!this.stopped && (this.abortController || this.reconnectTimer)) return; //이미 활성 스트림이나 재연결 타이머가 돌고 있으면 중복 연결을 막기 위해 무시
    this.stopped = false;
    this.connectStream();
  }

  /**
   * SSE 구독 및 자동 재연결을 명시적으로 중단
   */
  stopUpdates() {
    this.stopped = true;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    // abort() 호출 전에 this.abortController를 먼저 null로 비워야
    // stopUpdates() 직후 startUpdates()가 호출되더라도 이전 스트림의 finally 블록이
    // 새 연결의 상태를 건드리지 않음
    const controller = this.abortController;
    this.abortController = null;
    if (controller) {
      controller.abort();
    }
    this.setDisconnected();
  }

  /**
   * 연결됨 → 끊김 상태 전환 시 1회 경고 로그를 남기고 "disconnected" 발행
   */
  setDisconnected() {
    if (this.connected) {
      this.connected = false;
      logger.warn(consolePrefix + "Disconnected from foobar2000 Beefweb SSE stream.");
      this.emit("disconnected");
    }
  }

  /**
   * 명시적 중단(this.stopped)이 아닐 때만 단일 타이머로 재연결을 예약
   */
  scheduleReconnect() {
    if (this.stopped || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connectStream();
    }, reconnectDelayMs);
  }

  /**
   * `/api/query/updates` SSE 스트림에 연결해 이벤트 프레임을 지속적으로 파싱
   * - 재생 중에는 position 변경으로 약 1초 주기(~1Hz) + 트랙/상태 변경 즉시 이벤트 도착
   * - 일시정지·정지 중에는 상태 변경이 없어 이벤트가 수신되지 않음 (0Hz)
   */
  async connectStream() {
    if (this.stopped) return;

    const controller = new AbortController();
    this.abortController = controller;

    try {
      const url = `${this.baseUrl}/api/query/updates?${sseQueryParams}`;
      const res = await fetch(url, {
        headers: { Accept: "text/event-stream" },
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        throw new Error(`Unexpected SSE status ${res.status}`);
      }

      if (!this.connected) {
        this.connected = true;
        logger.info(consolePrefix + `Connected to foobar2000 Beefweb SSE (${this.baseUrl}).`);
        this.emit("connected");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (!this.stopped) {
        const { done, value } = await reader.read();
        if (done) break;

        // SSE 프레임 구분자는 빈 줄("\n\n"). Windows CRLF를 LF로 정규화한 뒤 분리
        buffer += decoder.decode(value, { stream: true });
        buffer = buffer.replace(/\r\n/g, "\n");

        let boundary = buffer.indexOf("\n\n");
        while (boundary !== -1) {
          const rawEvent = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          this.handleSseEvent(rawEvent);
          boundary = buffer.indexOf("\n\n");
        }
      }
    } catch (err) {
      if (this.abortController === controller && !this.stopped) {
        // `this.abortController === controller` 확인 ->  이미 교체/중단된 이전 스트림의 정리 로직이 현재 스트림에 간섭 X
        if (this.connected) {
          logger.warn(consolePrefix + `SSE stream error: ${err?.message || err}`);
        } else {
          logger.verbose(consolePrefix + `Waiting for foobar2000 Beefweb (${err?.message || err})`);
        }
      }
    } finally {
      if (this.abortController === controller) {
        this.abortController = null;
        this.setDisconnected();
        this.scheduleReconnect();
      }
    }
  }

  /**
   * 단일 SSE 이벤트 블록에서 `data:` 라인들을 추출해 JSON 파싱 후 "player" 이벤트를 발행
   */
  handleSseEvent(rawEvent) {
    const dataLines = [];
    for (const line of rawEvent.split("\n")) {
      if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trimStart());
      }
    }
    if (!dataLines.length) return;

    try {
      const payload = JSON.parse(dataLines.join("\n"));
      if (payload?.player) {
        this.emit("player", payload.player);
      }
    } catch (err) {
      logger.warn(consolePrefix + `Failed to parse SSE payload: ${err?.message || err}`);
    }
  }
}

exports = module.exports = { BeefwebClient };
