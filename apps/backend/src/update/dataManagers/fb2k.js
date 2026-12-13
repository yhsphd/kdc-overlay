class Fb2kManager {
  constructor(config, session) {
    this.port = config.port;
    this.npData = session.now_playing;
  }

  init() {
    setInterval(() => this.updateData(), 200);
  }

  updateData() {
    // REVIEW(csl-2027) [#04 | HIGH | async/perf | scope:core] 자기 서버 HTTP 루프백 폴링 + `.catch()` 누락
    //   현상: 200ms마다 `127.0.0.1:${port}/api/fb2k/nowplaying`으로 불필요한 HTTP 2중 홉 요청을 보내며, 실패 시 Unhandled Promise Rejection 발생 가능
    //   제안: `beefwebInterface`를 직접 주입받아 호출하고 `try/catch`로 예외 격리 (추후 Milestone 3에서는 Beefweb SSE `/api/query/updates` 전환 권장)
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
        });
    }
  }
}

exports = module.exports = { Fb2kManager };
