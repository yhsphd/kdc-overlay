/**
 * 오버레이 세션(`{ state, live, history }`)을 수집·관리하고
 * 도메인별로 분리된 Socket.IO 채널(`/update`)로 송신하는 허브
 *
 * [SSOT 설계 원칙]
 * - 백엔드 `this.session` 자체를 `{ state, live, history }` 3개 도메인으로 구조화하여
 *   수동 필드 조립(projection) 없이 백엔드 저장 구조 === Socket.IO 페이로드 === `GET /json` === 프론트 스토어를 1:1 일치시킴
 * - `ControlManager`/`SpreadsheetManager`에는 `session.state`, `Fb2kManager`에는 `session.live` 슬라이스만 주입해
 *   기존 KDC 매니저 내부 코드 호환성 유지
 *
 * [도메인 분리 통신 프로토콜 (구 100ms 전체 session 풀 브로드캐스트 대체)]
 * - `sync`:            클라이언트 최초 연결 시 해당 소켓에만 1회 송신 (`{ state, live }`, history 제외)
 * - `live`:            tosu/fb2k 등 고빈도 상태 변경 시 leading+trailing 스로틀(33ms, ~30Hz)로
 *                      `session.live`(~1KB) 송신 (직렬화 동일 시 스킵 -> 대기 중 0Hz)
 * - `state`:           시트/설정/컨트롤/채팅 변경 시 SHA-256 해시 비교 후 실제 변화가 있을 때만
 *                      `session.state` 송신 (평상시 트래픽 0)
 * - `history:update`:  맵 종료(ranking) 단건 확정 또는 매치 전환 로드 시 1회 송신 (`{ matchCode, mapId?, entry?, full? }`)
 * - `showPersonCards`: 컨트롤 트리거 시 1회 송신 (ControlManager에서 발행)
 *
 * [디버그 엔드포인트]
 * - `GET /json`: 브라우저 디버깅 편의를 위해 통합 `{ state, live, history }` 스냅샷 반환
 */

const crypto = require("crypto");
const express = require("express");
const fs = require("fs");
const chokidar = require("chokidar");
const yaml = require("js-yaml");
const logger = require("winston");

const dataManagers = require("./dataManagers");
const sessionTemplate = require("../templates/session");

const consolePrefix = "[Update] ";
const liveThrottleMs = 33;

class DataUpdater {
  constructor(config, io, clients, { mock = false } = {}) {
    this.config = config;
    this.mock = mock;
    // (Deep Copy) 모듈 캐시 싱글톤 오염 방지(테스트 격리 및 재초기화 안전성 확보)
    this.session = structuredClone(sessionTemplate);
    this.io = io;

    this.router = express.Router();
    // 브라우저 디버깅용 통합 스냅샷 엔드포인트 유지
    this.router.get("/", (req, res) => {
      res.json(this.session);
    });

    // 도메인별 변경 감지 및 스로틀 상태
    this.lastStateHash = "";
    this.lastLiveSerialized = "";
    this.lastLiveEmitAt = 0;
    this.liveThrottleTimer = null;

    const callbacks = {
      onStateChange: () => this.notifyStateChange(),
      onLiveChange: () => this.notifyLiveChange(),
    };

    this.managers = {
      control: new dataManagers.ControlManager(this.config, this.session.state, this.io, {
        onStateChange: callbacks.onStateChange,
      }),
      spreadsheet: new dataManagers.SpreadsheetManager(this.config, this.session.state, {
        sheets: clients.sheets,
        osuApi: clients.osuApi,
        onStateChange: callbacks.onStateChange,
      }),
      fb2k: new dataManagers.Fb2kManager(this.config, this.session.live, {
        beefweb: clients.beefweb,
        onLiveChange: callbacks.onLiveChange,
      }),
      tosu: new dataManagers.TosuManager(this.config, this.session, {
        tosu: clients.tosu,
        osuApi: clients.osuApi,
        onLiveChange: callbacks.onLiveChange,
        onStateChange: callbacks.onStateChange,
        readOnlyHistoryDisk: this.mock,
      }),
    };
  }

  /**
   * 소켓 초기 동기화, 히스토리 단건/전체 이벤트 중계, 파일 감시 및 각 매니저 초기화
   */
  init() {
    this.bindSocketSync();
    this.bindHistoryEvents();
    this.setup();

    Object.values(this.managers).forEach((manager) => {
      manager.init();
    });
  }

  /**
   * 신규 소켓 접속 시 현재 `state` + `live` 초기 스냅샷을 해당 소켓에만 1회 송신
   */
  bindSocketSync() {
    this.io.on("connection", (socket) => {
      socket.emit("sync", {
        state: this.session.state,
        live: this.session.live,
      });
    });
  }

  /**
   * CslHistoryRecorder의 히스토리 확정/전환 이벤트를 `history:update` 채널로 중계
   */
  bindHistoryEvents() {
    const historyRecorder = this.managers.tosu.historyRecorder;
    historyRecorder.on("updated", ({ matchCode, mapId, entry }) => {
      this.io.emit("history:update", { matchCode, mapId, entry });
    });
    historyRecorder.on("loaded", ({ matchCode, full }) => {
      this.io.emit("history:update", { matchCode, full });
    });
  }

  /**
   * 초기 설정·수동 맵풀 동기 로드 및 파일 변경 감시 등록
   */
  setup() {
    // --mock 모드에서는 시뮬레이터가 매치 시드·히스토리를 소유하므로 streamConfig 로드·감시를 건너뜀
    if (!this.mock) {
      // Load initial config synchronously before managers start polling
      this.loadStreamConfig();
    }
    this.loadManualMappool();

    // 초기 해시 기준점 고정 (초기 로드 직후 불필요한 중복 state 브로드캐스트 방지)
    this.lastStateHash = this.hashPayload(this.session.state);

    // Load streamConfig values and try to get mappool data from mappool.json
    // Update data whenever the files are changed
    if (!this.mock) {
      chokidar
        .watch(this.config.paths.streamConfig, { awaitWriteFinish: { stabilityThreshold: 100 } })
        .on("change", () => {
          this.loadStreamConfig();
          this.managers.spreadsheet.reloadMatchData(); // Will exit by itself if not in match mode
        });
    }
    chokidar
      .watch(this.config.paths.mappool, {
        ignoreInitial: true,
        awaitWriteFinish: { stabilityThreshold: 100 },
      })
      .on("all", () => this.loadManualMappool());
  }

  /**
   * 페이로드 직렬화 문자열의 SHA-256 해시 계산 (`state` 변경 여부 판정용)
   */
  hashPayload(payload) {
    return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");
  }

  /**
   * `live` 도메인 변경 알림 수신 시 leading + trailing 스로틀(33ms)로 브로드캐스트 예약
   * - 이전 송신 후 33ms 이상 경과했다면 지연 없이 즉시 송신(leading edge -> T-10 100ms 이내 충족)
   * - 33ms 이내 연달아 들어온 변경은 윈도우 끝 시점에 최신 상태로 1회 송신(trailing edge)
   */
  notifyLiveChange() {
    const now = Date.now();
    const elapsed = now - this.lastLiveEmitAt;

    if (elapsed >= liveThrottleMs) {
      if (this.liveThrottleTimer) {
        clearTimeout(this.liveThrottleTimer);
        this.liveThrottleTimer = null;
      }
      this.emitLiveIfChanged();
      return;
    }

    if (!this.liveThrottleTimer) {
      this.liveThrottleTimer = setTimeout(() => {
        this.liveThrottleTimer = null;
        this.emitLiveIfChanged();
      }, liveThrottleMs - elapsed);
    }
  }

  /**
   * `session.live`가 직전 송신본과 달라진 경우에만 소켓으로 송신
   * - 대기/정지 상태에서 동일 프레임이 반복 유입돼도 네트워크/직렬화 트래픽 0 유지
   * - 실제로 송신했을 때만 `lastLiveEmitAt`을 갱신해 무변화 프레임이 다음 스로틀 창을 점유하지 않도록 보장
   */
  emitLiveIfChanged() {
    const serialized = JSON.stringify(this.session.live);
    if (serialized === this.lastLiveSerialized) return;

    this.lastLiveSerialized = serialized;
    this.lastLiveEmitAt = Date.now();
    this.io.emit("live", this.session.live);
  }

  /**
   * `session.state` 변경 알림 수신 시 해시 비교 후 실제로 달라졌을 때만 송신
   */
  notifyStateChange() {
    const hash = this.hashPayload(this.session.state);
    if (hash === this.lastStateHash) return;

    this.lastStateHash = hash;
    this.io.emit("state", this.session.state);
  }

  /**
   * `config_stream.yaml`을 읽어 세션 메타데이터 갱신 및 해당 매치 히스토리 로드
   */
  loadStreamConfig() {
    logger.info(consolePrefix + "streamConfig file updated!");
    try {
      const streamConfig = yaml.load(
        fs.readFileSync(this.config.paths.streamConfig, {
          encoding: "utf8",
          flag: "r",
        })
      );
      if (!streamConfig || typeof streamConfig !== "object") return;

      Object.assign(this.session.state, {
        type: streamConfig.type,
        match_code: streamConfig.match_code,
        mappool_name: streamConfig.mappool_name,
        bracket: streamConfig.mappool_name,
        schedule: streamConfig.schedule,
        stream_title: streamConfig.title,
      });
      this.managers.tosu.historyRecorder.loadHistoryFile(streamConfig.match_code);
      this.notifyStateChange();
    } catch (err) {
      logger.error(consolePrefix + `Failed to load streamConfig: ${err?.message || err}`);
    }
  }

  /**
   * `mappool.json` 수동 맵풀 파일 존재 시 로드 (삭제 시 자동 시트 모드로 복귀)
   */
  loadManualMappool() {
    // Get mappool data from mappool.json if exists
    if (fs.existsSync(this.config.paths.mappool)) {
      try {
        logger.warn(consolePrefix + "Manual mappool: got mappool data from the mappool.json");
        this.session.state.mappool_manual = true;
        this.session.state.mappool = JSON.parse(
          fs.readFileSync(this.config.paths.mappool, "utf-8")
        ).mappool;
      } catch (err) {
        logger.error(consolePrefix + `Failed to load manual mappool.json: ${err?.message || err}`);
      }
    } else {
      this.session.state.mappool_manual = false;
    }
    this.notifyStateChange();
  }

  /**
   * 예약된 스로틀 타이머 정리 (종료·테스트 정리용)
   */
  destroy() {
    if (this.liveThrottleTimer) {
      clearTimeout(this.liveThrottleTimer);
      this.liveThrottleTimer = null;
    }
  }
}

exports = module.exports = { DataUpdater };
