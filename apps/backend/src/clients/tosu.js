const { EventEmitter } = require("events");
const logger = require("winston");

const consolePrefix = "[tosu] ";
const reconnectDelayMs = 1500;
const dataTimeoutMs = 1500;

/**
 * tosu v2 WebSocket(`/websocket/v2`)과 통신하는 순수 외부 I/O 클라이언트
 *
 * 발행 이벤트:
 * - "connected": WebSocket 연결 후 첫 유효 JSON 프레임 수신 시 (미연결 → 연결 전환 시 1회, data 전달)
 * - "disconnected": 소켓 종료·데이터 타임아웃(osu! 종료 등)·stop() 호출 시 (연결 → 미연결 전환 시 1회)
 * - "data": 유효한 JSON 프레임 수신 시마다 (data 객체 전달)
 *
 * 참고:
 * - config.tosu.{host, port} 우선 사용, 미설정 시 구 config.{gosumemoryHost, gosumemoryPort}로 폴백
 * - tosu는 osu! 클라이언트가 꺼져도 소켓은 열어두고 데이터 송신만 멈추므로 dataTimeoutMs로 별도 감지
 */
class TosuClient extends EventEmitter {
  constructor(config = {}) {
    super();
    const tosuConfig = config.tosu || {};
    this.host = tosuConfig.host || config.gosumemoryHost || "127.0.0.1";
    this.port = tosuConfig.port || config.gosumemoryPort || 24050;
    this.filters = Array.isArray(tosuConfig.filters) ? tosuConfig.filters : null; // tosu에서 선택한 field만 수신. 현재는 null

    this.ws = null;
    this.connected = false;
    this.hasConnectedOnce = false;
    this.stopped = false;
    this.reconnectTimer = null;
    this.dataTimeout = null;
  }

  get wsUrl() {
    return `ws://${this.host}:${this.port}/websocket/v2`;
  }

  /**
   * tosu v2 WebSocket 연결 시작
   */
  start() {
    if (!this.stopped && (this.ws || this.reconnectTimer)) return; // 이미 활성 소켓이나 재연결 타이머가 돌고 있으면 중복 연결 무시
    this.stopped = false;
    this.connect();
  }

  /**
   * WebSocket 연결 및 자동 재연결을 명시적으로 중단
   */
  stop() {
    this.stopped = true;
    clearTimeout(this.reconnectTimer);
    clearTimeout(this.dataTimeout);
    this.reconnectTimer = null;
    this.dataTimeout = null;
    // ws.close() 전에 this.ws를 먼저 null로 비워 이전 소켓의 onclose 콜백이
    // stop() 직후 start()로 열린 새 연결에 간섭하지 않도록 보장
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      ws.close();
    }
    this.markDisconnected();
  }

  /**
   * tosu v2 WebSocket에 연결하고 이벤트 핸들러 바인딩
   */
  connect() {
    if (this.stopped) return;

    const ws = new WebSocket(this.wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      if (this.ws !== ws) return; // 교체/중단된 이전 소켓 콜백 무시
      logger.info(consolePrefix + `Connected to tosu v2 WebSocket (${this.wsUrl}).`);
      this.hasConnectedOnce = true;
      if (this.filters && this.filters.length > 0) {
        ws.send(`applyFilters:${JSON.stringify(this.filters)}`);
      }
      this.resetDataTimeout();
    };

    ws.onmessage = (event) => {
      if (this.ws !== ws) return;
      let data;
      try {
        data = JSON.parse(event.data);
      } catch {
        this.markDisconnected();
        return;
      }

      this.resetDataTimeout();
      if (!this.connected) {
        this.connected = true;
        this.emit("connected", data);
      }
      this.emit("data", data);
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.connected || this.hasConnectedOnce) {
        logger.warn(consolePrefix + "tosu v2 WebSocket connection closed.");
      }
      this.markDisconnected();
      this.scheduleReconnect();
    };

    ws.onerror = () => {
      if (this.ws !== ws) return;
      if (this.connected || this.hasConnectedOnce) {
        logger.error(consolePrefix + "tosu v2 WebSocket connection error.");
      } else {
        logger.verbose(consolePrefix + `Waiting for tosu v2 WebSocket (${this.wsUrl})...`);
      }
    };
  }

  /**
   * 데이터 무수신 타임아웃 타이머 갱신 (osu! 종료/재시작 감지용)
   */
  resetDataTimeout() {
    clearTimeout(this.dataTimeout);
    this.dataTimeout = setTimeout(() => {
      if (this.connected) {
        logger.warn(consolePrefix + "No data received from tosu (osu! may be closed).");
      }
      this.markDisconnected();
    }, dataTimeoutMs);
  }

  /**
   * 연결됨 → 끊김 상태 전환 시 1회 "disconnected" 발행
   */
  markDisconnected() {
    clearTimeout(this.dataTimeout);
    this.dataTimeout = null;
    if (this.connected) {
      this.connected = false;
      this.emit("disconnected");
    }
  }

  /**
   * 명시적 중단(this.stopped)이 아닐 때만 단일 타이머로 재연결 예약
   */
  scheduleReconnect() {
    if (this.stopped || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, reconnectDelayMs);
  }
}

exports = module.exports = { TosuClient };
