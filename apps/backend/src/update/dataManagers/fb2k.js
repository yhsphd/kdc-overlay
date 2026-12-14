const logger = require("winston");

class Fb2kManager {
  constructor(config, session) {
    this.port = config.port;
    this.npData = session.now_playing;
  }

  init() {
    setInterval(() => this.updateData(), 200);
  }

  updateData() {
    // REVIEW(csl-2027) [#04 | HIGH | async/perf | scope:core] 자기 서버 HTTP 루프백 폴링 + `.catch()` 누락 (구조 개편은 Milestone 3 통합 예정)
    //   현상: 200ms마다 `127.0.0.1:${port}/api/fb2k/nowplaying`으로 불필요한 HTTP 2중 홉 요청을 보내며, 실패 시 Unhandled Promise Rejection 발생 가능
    //   제안: 지금 단계에서는 `.catch()`로 크래시만 우선 방어하고, `src/clients/beefweb.js` DI 분리 및 Beefweb SSE(`/api/query/updates`) 전환은 Milestone 3에서 `tosu`/`sheets`/`osuApi` 클라이언트 계층 개편과 일괄 진행
    // Use own api endpoint
    if (this.port) {
      fetch(`http://127.0.0.1:${this.port}/api/fb2k/nowplaying`)
        .then((response) => response.json())
        .then((data) => {
          if (
            data.fb2k_running &&
            data.player.activeItem.index !== -1 &&
            data.player.playbackState !== "stopped"
          ) {
            this.npData.mode = "fb2k";
            this.npData.fb2k.title = data.player.activeItem.columns[1];
            this.npData.fb2k.artist = data.player.activeItem.columns[0];
            this.npData.fb2k.time = data.player.activeItem.position * 1000;
            this.npData.fb2k.length = data.player.activeItem.duration * 1000;
          } else {
            this.npData.mode = "osu";
          }
        })
        .catch((err) => {
          logger.error(`[fb2k] Now playing data pull failed. ${err?.message || err}`);
        });
    }
  }
}

exports = module.exports = { Fb2kManager };
