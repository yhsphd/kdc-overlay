/**
 * foobar2000 Now Playing 상태를 session.now_playing에 반영하는 매니저
 *
 * [now_playing.mode 전환 조건 (osu <-> fb2k)]
 * 1. osu -> fb2k (아래 3가지 모두 충족 시):
 *    - BeefwebClient로부터 "player" SSE 이벤트를 수신함
 *    - player.activeItem이 존재하고 activeItem.index !== -1 (선택된 트랙 있음)
 *    - player.playbackState !== "stopped" ("playing" 또는 "paused")
 *      * 참고: "paused" 상태에서는 fb2k 모드를 유지하되 로컬 시간 보간만 멈춤
 *
 * 2. fb2k -> osu (아래 중 하나라도 해당 시):
 *    - player.playbackState === "stopped" (foobar2000에서 재생 정지)
 *    - player.activeItem이 없거나 activeItem.index === -1 (활성 트랙 없음)
 *    - BeefwebClient에서 "disconnected" 이벤트 발생 (foobar2000 종료 또는 연결 끊김)
 *
 * [앨범아트 캐시 버스팅]
 * - 곡 제목이 같은 서로 다른 트랙도 구분할 수 있도록
 *   (playlistId, index, artist, title, duration) 복합 키로 트랙 변경을 감지
 * - 트랙이 바뀔 때만 단조 증가 버전(`/api/fb2k/albumart?v=N`)을 갱신해
 *   재생 중 불필요한 이미지 재요청 없이 브라우저 캐시를 안전하게 무효화
 */

const positionTickMs = 250;
const albumArtBaseUrl = "/api/fb2k/albumart";

class Fb2kManager {
  constructor(config, session, { beefweb, onLiveChange }) {
    this.beefweb = beefweb;
    this.npData = session.now_playing;
    this.onLiveChange = onLiveChange;

    this.isPlaying = false;
    this.basePositionMs = 0;
    this.lastSyncAt = 0;
    this.positionTimer = null;
    this.currentTrackKey = "";
    this.coverVersion = 0;
  }

  init() {
    this.beefweb.on("player", (player) => this.handlePlayerUpdate(player));
    this.beefweb.on("disconnected", () => this.resetToOsu());
    this.beefweb.startUpdates();

    // Beefweb SSE는 재생 중 약 1초 간격(~1Hz)으로만 position을 푸시하므로
    // 프로그레스 바가 부드럽게 움직이도록 이벤트 사이를 로컬에서 보간
    this.positionTimer = setInterval(() => this.interpolatePosition(), positionTickMs);
  }

  handlePlayerUpdate(player) {
    const activeItem = player?.activeItem;
    if (activeItem && activeItem.index !== -1 && player.playbackState !== "stopped") {
      const columns = Array.isArray(activeItem.columns) ? activeItem.columns : [];
      const artist = columns[0] ?? "";
      const title = columns[1] ?? "";
      const positionMs = (activeItem.position ?? 0) * 1000;
      const durationMs = (activeItem.duration ?? 0) * 1000;

      const trackKey = [
        activeItem.playlistId ?? "",
        activeItem.index,
        artist,
        title,
        activeItem.duration ?? "",
      ].join("\0");

      if (trackKey !== this.currentTrackKey) {
        this.currentTrackKey = trackKey;
        this.coverVersion += 1;
        this.npData.fb2k.cover = `${albumArtBaseUrl}?v=${this.coverVersion}`;
      }

      this.npData.mode = "fb2k";
      this.npData.fb2k.artist = artist;
      this.npData.fb2k.title = title;
      this.npData.fb2k.time = positionMs;
      this.npData.fb2k.length = durationMs;

      this.basePositionMs = positionMs;
      this.lastSyncAt = Date.now();
      this.isPlaying = player.playbackState === "playing";
      this.onLiveChange?.();
    } else {
      this.resetToOsu();
    }
  }

  interpolatePosition() {
    if (!this.isPlaying || this.npData.mode !== "fb2k") return;
    const elapsed = Date.now() - this.lastSyncAt;
    const nextTime = this.basePositionMs + elapsed;
    this.npData.fb2k.time =
      this.npData.fb2k.length > 0 ? Math.min(nextTime, this.npData.fb2k.length) : nextTime;
    this.onLiveChange?.();
  }

  resetToOsu() {
    this.isPlaying = false;
    this.currentTrackKey = "";
    this.npData.mode = "osu";
    this.onLiveChange?.();
  }
}

exports = module.exports = { Fb2kManager };
