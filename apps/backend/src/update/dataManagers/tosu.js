/**
 * tosu v2 WebSocket 데이터를 session(`live.now_playing.osu`, `live.lobby`, `live.ipcState`, `state.chat`)에 매핑하는 매니저
 *
 * [주요 처리]
 * - 비트맵 메타데이터·스탯 매핑: `state.mappool` 매칭(map_id 우선, 커스텀 맵은 md5 폴백) 및 모드 코드(HD/HR/EZ/DT/HT) 반영
 * - 원본 SR 조회: tosu의 `stats.stars.total`은 모드 적용 값이므로, 맵 변경 시 osu!api v2로 노모드 원본 SR 1회 조회
 *   (in-flight 중복 호출 가드 + 실패 시 5초 쿨다운)
 * - 투어니 모드(`state.number === 22`): 클라이언트 슬롯 동기화, `tournament.cfg` Aspect 파싱,
 *   채팅 증분 수집(최근 100줄 상한), 실시간 플레이어/팀 점수 갱신, `tourney.ipcState` camelCase Enum 변환 및 `CslHistoryRecorder` 훅 호출
 */

const path = require("path");
const fs = require("fs");
const logger = require("winston");

const { CslHistoryRecorder } = require("./cslHistory");
const { normalizeIpcState } = require("../../templates/ipcState");

const consolePrefix = "[tosu] ";
const maxChatLines = 100;

class TosuManager {
  constructor(
    config,
    session,
    { tosu, osuApi, onLiveChange, onStateChange, readOnlyHistoryDisk = false }
  ) {
    this.config = config;
    this.session = session;
    this.state = session.state;
    this.live = session.live;
    this.tosu = tosu;
    this.osuApi = osuApi;
    this.onLiveChange = onLiveChange;
    this.onStateChange = onStateChange;

    this.chatCount = 0;
    this.currentMapId = 0;
    this.srFetchedMapId = 0;
    this.srFetchingMapId = null;
    this.srRetryAfter = 0;
    this.aspectLoaded = false;
    this.historyRecorder = new CslHistoryRecorder(config, session, {
      readOnlyDisk: readOnlyHistoryDisk,
    });
  }

  /**
   * TosuClient 이벤트 구독 및 WebSocket 연결 시작
   */
  init() {
    this.tosu.on("connected", (data) => {
      if (data?.state?.number === 22) {
        this.updateAspect(data);
        this.aspectLoaded = true;
      }
    });

    this.tosu.on("disconnected", () => {
      this.aspectLoaded = false; // 재연결 시 tournament.cfg Aspect를 다시 읽도록 리셋
    });

    this.tosu.on("data", (data) => this.onData(data));
    this.tosu.start();
  }

  /**
   * tosu v2 프레임 수신 시 now_playing.osu, 원본 SR, 투어니 로비·채팅·히스토리 갱신
   */
  onData(data) {
    if (!data || typeof data !== "object") return;

    const beatmap = data.beatmap || {};
    const time = beatmap.time || {};
    const stats = beatmap.stats || {};
    const objects = stats.objects || {};
    const mapId = beatmap.id ?? 0;
    const checksum = beatmap.checksum ?? "";
    const mapsetId = beatmap.set ?? 0;

    // 현재 맵이 mappool에 속하는지 확인 (업로드 맵은 map_id, 커스텀 맵은 md5로 매칭)
    let code = "";
    for (let i = 0; i < this.state.mappool.length; i++) {
      if (
        (mapId && this.state.mappool[i].map_id === mapId) ||
        (checksum && this.state.mappool[i].md5 === checksum)
      ) {
        code = this.state.mappool[i].code;
        break;
      }
    }

    // 맵풀 코드 접두사가 있으면 해당 모드 비트마스크 우선 적용, 없으면 osu! 클라이언트 활성 모드 사용
    let mods;
    if (code.startsWith("HD")) {
      mods = 8;
    } else if (code.startsWith("HR")) {
      mods = 16;
    } else if (code.startsWith("EZ")) {
      mods = 2;
    } else if (code.startsWith("DT")) {
      mods = 64;
    } else if (code.startsWith("HT")) {
      mods = 256;
    } else {
      mods = data.play?.mods?.number ?? 0;
    }

    const dt = (mods >> 6) % 2 === 1;
    const bpmCommon = stats.bpm?.common ?? 0;
    const fullLength = time.lastObject ?? time.mp3Length ?? 0;
    const mp3Length = time.mp3Length ?? time.lastObject ?? 0;

    // live.now_playing.osu 메타데이터 갱신
    Object.assign(this.live.now_playing.osu, {
      map_id: mapId,
      md5: checksum,
      mapset_id: mapsetId,
      mods,
      code,
      background: `https://assets.ppy.sh/beatmaps/${mapsetId}/covers/raw.jpg`,
      cover: `https://assets.ppy.sh/beatmaps/${mapsetId}/covers/cover.jpg`,
      title: beatmap.title ?? "",
      artist: beatmap.artist ?? "",
      mapper: beatmap.mapper ?? "",
      difficulty: beatmap.version ?? "",
      length: mp3Length,
      time: time.live ?? 0,
      count_circles: objects.circles ?? 0,
      count_sliders: objects.sliders ?? 0,
      count_spinners: objects.spinners ?? 0,
    });

    // 원본(original) 및 모드 반영(converted) 스탯 갱신
    Object.assign(this.live.now_playing.osu.stats, {
      cs: stats.cs?.original ?? 0,
      ar: stats.ar?.original ?? 0,
      od: stats.od?.original ?? 0,
      hp: stats.hp?.original ?? 0,
      bpm: bpmCommon * (dt ? 2 / 3 : 1),
      length: fullLength,
      modified: {
        cs: stats.cs?.converted ?? stats.cs?.original ?? 0,
        ar: stats.ar?.converted ?? stats.ar?.original ?? 0,
        od: stats.od?.converted ?? stats.od?.original ?? 0,
        hp: stats.hp?.converted ?? stats.hp?.original ?? 0,
        sr: stats.stars?.total ?? 0,
        bpm: bpmCommon,
        length: fullLength * (dt ? 2 / 3 : 1),
      },
    });

    // 맵 변경 감지 시 실패 쿨다운 초기화
    if (this.currentMapId !== mapId) {
      this.currentMapId = mapId;
      this.srRetryAfter = 0;
    }

    // osu!api v2에서 노모드 원본 SR 조회 (중복 호출 가드 + 실패 시 5초 쿨다운)
    const now = Date.now();
    if (
      mapId &&
      this.srFetchedMapId !== mapId &&
      this.srFetchingMapId !== mapId &&
      now >= this.srRetryAfter
    ) {
      this.srFetchingMapId = mapId;
      logger.verbose(`[osu!api] Going to query beatmap id ${mapId}!`);
      this.osuApi
        .getBeatmapDifficulty(mapId)
        .then((res) => {
          if (this.currentMapId !== mapId) return; // 응답 대기 중 다른 맵으로 바뀐 경우 폐기
          const sr = res?.difficulty_rating ?? res?.attributes?.star_rating;
          if (sr != null) {
            this.live.now_playing.osu.stats.sr = sr;
            this.srFetchedMapId = mapId;
            this.onLiveChange?.();
          } else {
            this.srRetryAfter = Date.now() + 5000;
          }
        })
        .catch((err) => {
          logger.error(
            `[osu!api] API query failed for the beatmap ${mapId}: ${err?.message || err}`
          );
          this.srRetryAfter = Date.now() + 5000;
        })
        .finally(() => {
          if (this.srFetchingMapId === mapId) {
            this.srFetchingMapId = null;
          }
        });
    }

    // 투어니 모드(state.number === 22) 전용 처리
    const tourney = data.tourney;
    const isTourney = data.state?.number === 22 && Boolean(tourney);
    if (isTourney) {
      const clients = Array.isArray(tourney.clients) ? tourney.clients : [];

      // tosu 클라이언트 슬롯 수와 live.lobby.players 길이 동기화
      if (this.live.lobby.players.length !== clients.length) {
        logger.warn(
          consolePrefix +
            `Client slots count mismatch between local(${this.live.lobby.players.length}) and tosu(${clients.length}).`
        );
        this.live.lobby.players = [];
        for (let i = 0; i < clients.length; i++) {
          this.live.lobby.players.push({});
        }
        // 슬롯 수 변경은 주로 osu!tourney 재시작 시 발생하므로 Aspect도 재조회
        this.updateAspect(data);
        this.aspectLoaded = true;
      }

      if (!this.aspectLoaded) {
        this.updateAspect(data);
        this.aspectLoaded = true;
      }

      // 투어니 채팅 증분 수집 (길이가 줄어들면 새 로비/리셋으로 간주해 초기화, 최근 100줄 상한 유지)
      let chatChanged = false;
      if (Array.isArray(tourney.chat)) {
        if (tourney.chat.length > this.chatCount) {
          const prevCount = this.chatCount;
          this.chatCount = tourney.chat.length;

          for (let i = prevCount; i < tourney.chat.length; i++) {
            const item = tourney.chat[i];
            this.state.chat.push([
              new Date(),
              item?.name ?? "",
              item?.message ?? item?.messageBody ?? "",
            ]);
          }
          // 장시간 방송 중 채팅 무한 누적 방지 (chatCount는 원본 배열 길이 기준이므로 유지)
          if (this.state.chat.length > maxChatLines) {
            this.state.chat.splice(0, this.state.chat.length - maxChatLines);
          }
          chatChanged = true;
        } else if (tourney.chat.length < this.chatCount) {
          this.state.chat = [];
          this.chatCount = 0;
          chatChanged = true;
        }
      }

      // 각 관전 클라이언트의 실시간 플레이 데이터 매핑
      for (let i = 0; i < clients.length; i++) {
        const client = clients[i];
        this.live.lobby.players[i] = {
          id: client?.user?.id ?? 0,
          nick: client?.user?.name ?? "",
          score: client?.play?.score ?? 0,
          combo: client?.play?.combo?.current ?? 0,
          acc: client?.play?.accuracy ?? 0,
        };
      }

      // 매치 매니저 데이터(Bo, 세트 스코어, 팀 합산 점수) 매핑
      this.live.lobby.bo = tourney.bestOF ?? 0;
      this.live.lobby.set_scores = [tourney.points?.left ?? 0, tourney.points?.right ?? 0];
      this.live.lobby.scores = [tourney.totalScore?.left ?? 0, tourney.totalScore?.right ?? 0];

      // tosu 숫자 ipcState를 camelCase Enum으로 변환해 전환 감지 및 히스토리 레코더 호출
      if (tourney.ipcState != null) {
        const ipcState = normalizeIpcState(tourney.ipcState);
        if (this.live.ipcState !== ipcState) {
          this.historyRecorder.onIpcStateChanged(ipcState, data);
          this.live.ipcState = ipcState;
        }
      }

      this.historyRecorder.onTick(data);

      if (chatChanged) {
        this.onStateChange?.();
      }
    }

    // live 도메인 갱신 알림 (DataUpdater가 33ms 스로틀 + 변경 비교 후 송신)
    this.onLiveChange?.();
  }

  /**
   * osu! 설치 폴더의 `tournament.cfg`에서 `Aspect` 값을 읽어 `live.lobby.aspect`에 반영
   * (파일 없음·원격 tosu 실행 등으로 읽기 실패 시 기본값 1로 폴백)
   */
  updateAspect(tosuData) {
    const osuPath = tosuData?.folders?.game;
    if (!osuPath) {
      logger.warn(consolePrefix + "osu! game folder path is empty. Defaulting aspect to 1.");
      this.live.lobby.aspect = 1;
      this.onLiveChange?.();
      return;
    }

    fs.readFile(path.join(osuPath, "tournament.cfg"), (err, data) => {
      if (err) {
        logger.error(
          consolePrefix +
            "Cannot read tournament.cfg to get the aspect value. Defaulting to 1. Is tosu running remotely?"
        );
        this.live.lobby.aspect = 1;
        this.onLiveChange?.();
        return;
      }
      data
        .toString()
        .split(/\r?\n/)
        .forEach((x) => {
          if (x.startsWith("Aspect")) {
            this.live.lobby.aspect = parseFloat(x.replace("Aspect", "").replace(/[^\d.-]/g, ""));
          }
        });
      this.onLiveChange?.();
    });
  }
}

exports = module.exports = { TosuManager };
