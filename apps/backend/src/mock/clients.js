/**
 * `--mock` 모드에서 외부 I/O(`tosu`, `foobar2000 Beefweb`, `osu!api v2`)를 대체하는 순수 Mock 클라이언트 모음
 *
 * [설계 의도]
 * - 실제 `src/clients/`와 동일한 EventEmitter·메서드 계약을 구현해 DI로 주입함으로써
 *   `TosuManager` -> `CslHistoryRecorder` -> `Fb2kManager` -> `DataUpdater` 프로덕션 파이프라인을
 *   그대로 통과시키면서도 네트워크·자격 증명·osu! 없이 오프라인 단독 실행을 보장
 */

const { EventEmitter } = require("events");

/**
 * `TosuClient` 대체용 Mock 클라이언트 (WebSocket 연결 없이 시뮬레이터가 직접 프레임 푸시)
 */
class MockTosuClient extends EventEmitter {
  constructor() {
    super();
    this.connected = false;
    this.started = false;
  }

  start() {
    this.started = true;
  }

  stop() {
    this.started = false;
    if (this.connected) {
      this.connected = false;
      this.emit("disconnected");
    }
  }

  /**
   * tosu v2 형식 프레임을 파이프라인에 주입 (최초 프레임 시 `connected` 1회 발행)
   */
  pushFrame(frame) {
    if (!this.connected) {
      this.connected = true;
      this.emit("connected", frame);
    }
    this.emit("data", frame);
  }
}

/**
 * `BeefwebClient` 대체용 Mock 클라이언트 (foobar2000 SSE 없이 BGM 상태 토글 지원)
 */
class MockBeefwebClient extends EventEmitter {
  constructor() {
    super();
    this.connected = false;
  }

  startUpdates() {
    this.connected = true;
  }

  stopUpdates() {
    if (this.connected) {
      this.connected = false;
      this.emit("disconnected");
    }
  }

  /**
   * Beefweb SSE `player` 객체 형식 페이로드를 `Fb2kManager`에 푸시
   */
  pushPlayer(player) {
    if (!this.connected) {
      this.connected = true;
      this.emit("connected");
    }
    this.emit("player", player);
  }

  /**
   * 재생 정지 상태 전송 (`Fb2kManager`가 `now_playing.mode`를 `"osu"`로 복귀)
   */
  stopPlayback() {
    this.pushPlayer({
      playbackState: "stopped",
      activeItem: { index: -1 },
    });
  }

  /**
   * `/api/fb2k/albumart` 프록시 요청 시 에러 대신 깔끔한 404 응답 반환
   */
  async getArtworkResponse() {
    return new Response(null, { status: 404 });
  }
}

/**
 * `OsuApiClient` 대체용 Mock 클라이언트 (인증 없이 맵풀 SR·더미 유저 스탯 반환)
 */
class MockOsuApiClient {
  constructor(getMappool) {
    this.getMappool = getMappool;
  }

  async initialize() {}

  async getBeatmapDifficulty(mapId) {
    const mappool = this.getMappool?.() || [];
    const found = mappool.find((m) => m.map_id === mapId);
    return {
      difficulty_rating: found?.stats?.sr ?? 7.25,
    };
  }

  async getUserDetails() {
    return {
      statistics: {
        global_rank: 500,
        pp: 11500,
      },
    };
  }
}

exports = module.exports = {
  MockTosuClient,
  MockBeefwebClient,
  MockOsuApiClient,
};
