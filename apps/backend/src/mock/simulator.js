/**
 * CSL 2027 로컬 Mock / Replay 시뮬레이터 엔진 (`--mock` 전용)
 *
 * [동작 방식]
 * - `MockTosuClient` / `MockBeefwebClient` / `MockOsuApiClient`를 `DataUpdater`에 DI 주입한 뒤,
 *   실제 `tosu` v2 JSON 프레임을 ~30Hz(33ms)로 밀어 넣어 `TosuManager` -> `CslHistoryRecorder` ->
 *   `DataUpdater`(`live`/`state`/`history:update`) 전체 파이프라인을 그대로 구동
 * - `runtime/history.*.json` 보호를 위해 디스크 저장은 비활성화(`readOnlyDisk: true`)하고 메모리 전용 운용
 *
 * [제어 기능 (`/api/mock/*` 연동)]
 * - 프리셋 원클릭 전환 (`countdown`, `banpick-start`, `banpick-mid`, `ingame`, `postmatch`)
 * - 밴픽 단계 추가/되돌리기/초기화 (`applyBanpick`)
 * - 인게임 배속 재생/중단/강제 종료 (`startPlay`, `stopPlay`, `finishPlay`)
 * - 실시간 점수차 변동 및 콤보 브레이크 수동 주입 (`injectScore`)
 * - 저수준 `ipcState`/페이즈 전환 (`setPhase`), foobar2000 BGM 토글 (`setFb2k`), PersonCard 트리거
 */

const logger = require("winston");

const { IPC_STATE, IPC_STATE_BY_CODE, normalizeIpcState } = require("../templates/ipcState");
const { MockTosuClient, MockBeefwebClient, MockOsuApiClient } = require("./clients");
const {
  PRESET_NAMES,
  getFallbackMappool,
  futureIsoKst,
  buildSeedState,
  buildSeedHistoryForMap,
  pickAvailableCodes,
} = require("./fixtures");

const consolePrefix = "[Mock] ";
const tickIntervalMs = 33;

const IPC_CODE_BY_NAME = Object.freeze(
  Object.fromEntries(Object.entries(IPC_STATE_BY_CODE).map(([code, name]) => [name, Number(code)]))
);

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function toIpcCode(value) {
  if (typeof value === "number" && IPC_STATE_BY_CODE[value]) return value;
  const normalized = normalizeIpcState(value);
  return IPC_CODE_BY_NAME[normalized] ?? 1;
}

class MockSimulator {
  constructor() {
    this.tosuClient = new MockTosuClient();
    this.beefwebClient = new MockBeefwebClient();
    this.osuApiClient = new MockOsuApiClient(() => this.dataUpdater?.session?.state?.mappool || []);

    this.dataUpdater = null;
    this.activePreset = "banpick-mid";
    this.playTimer = null;

    // 현재 인게임 재생 시뮬레이션 상태
    this.playback = {
      playing: false,
      map: null,
      liveTimeMs: 0,
      mapLengthMs: 180000,
      speed: 1,
      autoFinish: true,
      tickCount: 0,
      players: [this.createInitialPlayer(0), this.createInitialPlayer(1)],
    };
  }

  /**
   * `DataUpdater` 인스턴스에 연결해 초기 시드 및 기본 프리셋(`banpick-mid`) 적용
   */
  attach(dataUpdater) {
    this.dataUpdater = dataUpdater;

    // `runtime/mappool.json`이 이미 로드됐으면 실데이터 유지, 없으면 내장 샘플 맵풀 사용
    if (!this.session.state.mappool || this.session.state.mappool.length === 0) {
      this.session.state.mappool = getFallbackMappool();
      this.session.state.mappool_manual = true;
    }

    const seed = buildSeedState(this.session.state.mappool);
    Object.assign(this.session.state, {
      type: seed.type,
      match_code: seed.match_code,
      bracket: seed.bracket,
      mappool_name: seed.mappool_name,
      mappool_manual: true,
      bo: seed.bo,
      stream_title: seed.stream_title,
      schedule: seed.schedule,
      teams: seed.teams,
      progress: seed.progress,
    });
    this.session.state.CSL.teams = seed.CSL.teams;
    this.session.state.CSL.matches = seed.CSL.matches;

    this.applyPreset("banpick-mid");
    logger.info(
      consolePrefix +
        `MockSimulator initialized with ${this.session.state.mappool.length} maps (preset: ${this.activePreset}).`
    );
  }

  get session() {
    return this.dataUpdater.session;
  }

  createInitialPlayer(index) {
    const team = this.dataUpdater?.session?.state?.teams?.[index];
    const p = team?.players?.[0];
    return {
      id: p?.id || (index === 0 ? 10220343 : 4585186),
      name: p?.nick || (index === 0 ? "Fuvell" : "Nopekjk"),
      score: 0,
      combo: 0,
      maxCombo: 0,
      h300: 0,
      h100: 0,
      h50: 0,
      miss: 0,
      sliderBreaks: 0,
      accuracy: 100,
    };
  }

  findMap({ mapCode, mapId } = {}) {
    const pool = this.session.state.mappool || [];
    if (mapCode) {
      const upper = String(mapCode).toUpperCase();
      const found = pool.find((m) => String(m.code).toUpperCase() === upper);
      if (found) return found;
    }
    if (mapId != null) {
      const numId = Number(mapId);
      const found = pool.find((m) => m.map_id === numId);
      if (found) return found;
    }
    return pool[0] || getFallbackMappool()[0];
  }

  /**
   * `state.progress.order`의 픽 승리 기록으로부터 현재 세트 스코어 `[p1Wins, p2Wins]` 계산
   */
  computeSetScores() {
    const order = this.session.state.progress.order || [];
    let left = 0;
    let right = 0;
    for (const item of order) {
      if (item.pick === 1) {
        if (item.win === 0) left += 1;
        else if (item.win === 1) right += 1;
      }
    }
    return [left, right];
  }

  /**
   * 현재 시뮬레이터 상태로부터 `tosu` v2 `/websocket/v2` 규격 프레임 생성
   */
  buildTosuFrame(ipcCode) {
    const map = this.playback.map || this.findMap();
    const stats = map.stats || {};
    const mapLength = stats.length || 180000;
    const [leftPoints, rightPoints] = this.computeSetScores();
    const p0 = this.playback.players[0];
    const p1 = this.playback.players[1];

    return {
      state: { number: 22, name: "tourney" },
      folders: { game: "" },
      beatmap: {
        id: map.map_id,
        set: map.mapset_id,
        checksum: map.md5 || `mock-${map.map_id}`,
        title: map.title || "",
        artist: map.artist || "",
        mapper: map.mapper || "",
        version: map.difficulty || "",
        time: {
          live: Math.round(this.playback.liveTimeMs),
          lastObject: mapLength,
          mp3Length: mapLength + 3000,
        },
        stats: {
          cs: { original: stats.cs ?? 4, converted: stats.cs ?? 4 },
          ar: { original: stats.ar ?? 9.5, converted: stats.ar ?? 9.5 },
          od: { original: stats.od ?? 8.5, converted: stats.od ?? 8.5 },
          hp: { original: stats.hp ?? 5, converted: stats.hp ?? 5 },
          stars: { total: stats.sr ?? 7.5 },
          bpm: { common: stats.bpm ?? 180 },
          objects: {
            circles: map.count_circles ?? 700,
            sliders: map.count_sliders ?? 320,
            spinners: map.count_spinners ?? 2,
          },
        },
      },
      play: { mods: { number: 0 } },
      tourney: {
        ipcState: ipcCode,
        bestOF: this.session.state.bo || 13,
        points: { left: leftPoints, right: rightPoints },
        totalScore: { left: Math.round(p0.score), right: Math.round(p1.score) },
        chat: [],
        clients: [p0, p1].map((p, idx) => ({
          ipcId: idx,
          team: idx === 0 ? "left" : "right",
          user: { id: p.id, name: p.name },
          play: {
            score: Math.round(p.score),
            accuracy: p.accuracy,
            combo: { current: p.combo, max: p.maxCombo },
            hits: {
              300: p.h300,
              100: p.h100,
              50: p.h50,
              0: p.miss,
              sliderBreaks: p.sliderBreaks,
            },
          },
        })),
      },
    };
  }

  /**
   * 씬별 원클릭 프리셋 적용 (`countdown` | `banpick-start` | `banpick-mid` | `ingame` | `postmatch`)
   */
  applyPreset(name) {
    if (!PRESET_NAMES.includes(name)) {
      const err = new Error(`Unknown preset: ${name}`);
      err.code = "INVALID_PRESET";
      throw err;
    }

    this.stopPlayLoop();
    this.activePreset = name;

    const pool = this.session.state.mappool;
    const codes = pickAvailableCodes(pool, [
      "HR2",
      "DT3",
      "FM2",
      "HD2",
      "NM1",
      "HD1",
      "HR1",
      "DT1",
      "NM2",
      "DT2",
      "FM1",
      "NM3",
      "NM4",
      "TB",
    ]);

    const bans = [
      { code: codes[0], team: 0, pick: 0, win: -1 },
      { code: codes[1], team: 1, pick: 0, win: -1 },
      { code: codes[2], team: 1, pick: 0, win: -1 },
      { code: codes[3], team: 0, pick: 0, win: -1 },
    ];

    const pickSpecs = [
      { code: codes[4], team: 1, win: 0 },
      { code: codes[5], team: 0, win: 1 },
      { code: codes[6], team: 1, win: 0 },
      { code: codes[7], team: 0, win: 0 },
      { code: codes[8], team: 1, win: 1 },
      { code: codes[9], team: 0, win: 0 },
      { code: codes[10], team: 1, win: 0 },
      { code: codes[11], team: 0, win: 1 },
      { code: codes[12], team: 1, win: 0 },
      { code: codes[13], team: 0, win: 0 },
    ];

    // 히스토리 및 order 초기화
    this.session.history = {};
    this.session.state.progress.first_ban = 0;
    this.session.state.progress.first_pick = 1;
    this.session.state.progress.order = [];
    this.session.state.progress.curmap = 0;
    this.playback.players = [this.createInitialPlayer(0), this.createInitialPlayer(1)];
    this.playback.liveTimeMs = 0;

    if (name === "countdown") {
      this.session.state.schedule = futureIsoKst(5);
      this.playback.map = this.findMap({ mapCode: codes[4] });
      this.setFb2k({
        playing: true,
        artist: "Camellia",
        title: "Circles in SEOUL 2027 Waiting Theme (Mock BGM)",
        durationSec: 215,
      });
      this.tosuClient.pushFrame(this.buildTosuFrame(1));
    } else if (name === "banpick-start") {
      this.beefwebClient.stopPlayback();
      this.playback.map = this.findMap({ mapCode: codes[4] });
      this.tosuClient.pushFrame(this.buildTosuFrame(1));
    } else if (name === "banpick-mid") {
      this.beefwebClient.stopPlayback();
      const played = pickSpecs.slice(0, 5); // 3-2 접전 상황
      this.populateOrderAndHistory(bans, played);
      this.playback.map = this.findMap({ mapCode: codes[9] });
      this.tosuClient.pushFrame(this.buildTosuFrame(1));
    } else if (name === "ingame") {
      this.beefwebClient.stopPlayback();
      const played = pickSpecs.slice(0, 5); // 3-2 상황에서 6번째 맵 진행 중
      this.populateOrderAndHistory(bans, played);
      this.session.state.progress.order.push({
        code: codes[9],
        team: 0,
        pick: 1,
        win: -1,
      });
      this.session.state.progress.curmap = this.session.state.progress.order.length - 1;
      this.syncMatchSummaryAndBroadcast();
      this.startPlay({ mapCode: codes[9], speed: 1, autoFinish: true });
      return this.getStatus();
    } else if (name === "postmatch") {
      this.beefwebClient.stopPlayback();
      // Bo13 7-3 종료 시나리오 (Post-match Final 캐러셀/타임라인/그래프 풀 검증용)
      const played = pickSpecs.slice(0, 10);
      this.populateOrderAndHistory(bans, played);
      this.playback.map = this.findMap({ mapCode: played[played.length - 1].code });
      this.tosuClient.pushFrame(this.buildTosuFrame(1));
    }

    this.syncMatchSummaryAndBroadcast();
    return this.getStatus();
  }

  /**
   * 프리셋용 밴/픽 목록과 2027 히스토리 일괄 채우기
   */
  populateOrderAndHistory(bans, playedPicks) {
    const order = [...bans];
    playedPicks.forEach((spec, idx) => {
      order.push({ code: spec.code, team: spec.team, pick: 1, win: spec.win });
      const map = this.findMap({ mapCode: spec.code });
      if (map) {
        this.session.history[map.map_id] = buildSeedHistoryForMap(map, spec.win, idx);
      }
    });
    this.session.state.progress.order = order;
    this.session.state.progress.curmap = Math.max(0, order.length - 1);
  }

  /**
   * 브래킷 결과 동기화 + `state` 및 `history:update` (full) 브로드캐스트
   */
  syncMatchSummaryAndBroadcast() {
    const [left, right] = this.computeSetScores();
    if (this.session.state.CSL.matches?.M5) {
      this.session.state.CSL.matches.M5.result = [left, right];
    }
    this.dataUpdater.notifyStateChange();
    this.dataUpdater.io.emit("history:update", {
      matchCode: this.session.state.match_code,
      full: this.session.history,
    });
  }

  /**
   * 밴픽 1스텝 조작 (`ban` | `pick` | `undo` | `reset`)
   */
  applyBanpick({ action = "pick", team = 0, mapCode, winner } = {}) {
    const order = this.session.state.progress.order;

    if (action === "reset") {
      this.stopPlayLoop();
      this.session.state.progress.order = [];
      this.session.state.progress.curmap = 0;
      this.session.history = {};
      this.tosuClient.pushFrame(this.buildTosuFrame(1));
      this.syncMatchSummaryAndBroadcast();
      return this.getStatus();
    }

    if (action === "undo") {
      const removed = order.pop();
      if (removed?.pick === 1) {
        const map = this.findMap({ mapCode: removed.code });
        if (map && this.session.history[map.map_id]) {
          delete this.session.history[map.map_id];
        }
      }
      this.session.state.progress.curmap = Math.max(0, order.length - 1);
      this.tosuClient.pushFrame(this.buildTosuFrame(1));
      this.syncMatchSummaryAndBroadcast();
      return this.getStatus();
    }

    const usedCodes = new Set(order.map((x) => x.code));
    const targetMap = mapCode
      ? this.findMap({ mapCode })
      : this.session.state.mappool.find((m) => !usedCodes.has(m.code)) || this.findMap();

    const teamIndex = Number(team) === 1 ? 1 : 0;
    const isPick = action === "pick";
    const resolvedWin = isPick && (winner === 0 || winner === 1) ? winner : -1;

    order.push({
      code: targetMap.code,
      team: teamIndex,
      pick: isPick ? 1 : 0,
      win: resolvedWin,
    });
    this.session.state.progress.curmap = order.length - 1;
    this.playback.map = targetMap;

    // 픽과 동시에 승리자가 지정된 경우 Post-match 검증용 2027 히스토리 엔트리도 함께 생성
    if (isPick && (resolvedWin === 0 || resolvedWin === 1)) {
      this.session.history[targetMap.map_id] = buildSeedHistoryForMap(
        targetMap,
        resolvedWin,
        order.length
      );
    }

    this.tosuClient.pushFrame(this.buildTosuFrame(1));
    this.syncMatchSummaryAndBroadcast();
    return this.getStatus();
  }

  /**
   * 지정 맵의 실시간 인게임 플레이 시뮬레이션 시작 (~30Hz, `speed` 배속 지원)
   */
  startPlay({ mapCode, mapId, speed = 1, autoFinish = true } = {}) {
    this.stopPlayLoop();
    this.beefwebClient.stopPlayback();

    const map = this.findMap({ mapCode, mapId });
    const mapLengthMs = Math.max(20000, map?.stats?.length || 180000);

    this.playback = {
      playing: true,
      map,
      liveTimeMs: 0,
      mapLengthMs,
      speed: clamp(Number(speed) || 1, 0.25, 20),
      autoFinish: autoFinish !== false,
      tickCount: 0,
      players: [this.createInitialPlayer(0), this.createInitialPlayer(1)],
    };

    // ipcState 3 (Playing) 프레임 발행 -> TosuManager & CslHistoryRecorder 초기화 트리거
    this.tosuClient.pushFrame(this.buildTosuFrame(3));

    this.playTimer = setInterval(() => this.stepPlayback(), tickIntervalMs);
    logger.info(
      consolePrefix + `Started mock play on ${map.code} (${map.map_id}) at ${this.playback.speed}x.`
    );
    return this.getStatus();
  }

  /**
   * 33ms마다 호출되어 시간·점수·콤보·판정 수를 자연스럽게 진행시키고 `tosu` v2 프레임 발행
   */
  stepPlayback() {
    if (!this.playback.playing) return;

    this.playback.tickCount += 1;
    const dtMs = tickIntervalMs * this.playback.speed;
    this.playback.liveTimeMs = Math.min(this.playback.mapLengthMs, this.playback.liveTimeMs + dtMs);

    const progress = this.playback.liveTimeMs / this.playback.mapLengthMs;
    const hitRateScale = Math.max(1, Math.round(dtMs / 160));

    // 플레이어별 점수·콤보·판정 누적 (자연스러운 리드 변화를 위해 위상차 부여)
    this.playback.players.forEach((p, idx) => {
      const wave = Math.sin(progress * Math.PI * 3 + idx * 1.3);
      const gain = Math.max(
        120,
        Math.round((3200 + wave * 1100) * (dtMs / 1000) * (1 + p.combo * 0.004))
      );
      p.score += gain;
      p.combo += hitRateScale;
      if (p.combo > p.maxCombo) p.maxCombo = p.combo;

      // 300/100/50 판정 비율 시뮬레이션
      if ((this.playback.tickCount + idx * 3) % 19 === 0) {
        p.h100 += 1;
      } else if ((this.playback.tickCount + idx * 7) % 97 === 0) {
        p.h50 += 1;
      } else {
        p.h300 += hitRateScale;
      }

      const denom = 300 * (p.h300 + p.h100 + p.h50 + p.miss);
      p.accuracy = denom
        ? Number((((300 * p.h300 + 100 * p.h100 + 50 * p.h50) / denom) * 100).toFixed(2))
        : 100;
    });

    this.tosuClient.pushFrame(this.buildTosuFrame(3));

    if (this.playback.liveTimeMs >= this.playback.mapLengthMs && this.playback.autoFinish) {
      this.finishPlay();
    }
  }

  /**
   * 플레이 루프 중단 및 Idle(1) 복귀
   */
  stopPlay() {
    this.stopPlayLoop();
    this.tosuClient.pushFrame(this.buildTosuFrame(1));
    return this.getStatus();
  }

  stopPlayLoop() {
    if (this.playTimer) {
      clearInterval(this.playTimer);
      this.playTimer = null;
    }
    this.playback.playing = false;
  }

  /**
   * 인게임 중 실시간 점수차 변동 또는 콤보 브레이크(`miss` / `sliderBreak`) 수동 주입
   */
  injectScore({
    player = 0,
    scoreDelta = 0,
    break: triggerBreak = false,
    miss = 0,
    sliderBreak = 0,
  } = {}) {
    const idx = Number(player) === 1 ? 1 : 0;
    const p = this.playback.players[idx];

    if (Number.isFinite(Number(scoreDelta))) {
      p.score = Math.max(0, p.score + Number(scoreDelta));
    }

    const addMiss = Math.max(0, Number(miss) || 0);
    const addSb = Math.max(0, Number(sliderBreak) || 0);
    if (triggerBreak || addMiss > 0 || addSb > 0) {
      p.combo = 0;
      p.miss += addMiss || (triggerBreak && addSb === 0 ? 1 : 0);
      p.sliderBreaks += addSb;
    }

    const denom = 300 * (p.h300 + p.h100 + p.h50 + p.miss);
    p.accuracy = denom
      ? Number((((300 * p.h300 + 100 * p.h100 + 50 * p.h50) / denom) * 100).toFixed(2))
      : 100;

    const ipcCode = this.playback.playing ? 3 : toIpcCode(this.session.live.ipcState);
    this.tosuClient.pushFrame(this.buildTosuFrame(ipcCode));
    return this.getStatus();
  }

  /**
   * 현재 플레이 중인 맵을 즉시 `Ranking(4)`으로 종료 처리
   * - `CslHistoryRecorder`가 최종 `hits`/`breaks`를 확정하고 `history:update`를 자동 발행
   * - `progress.order` 승패 및 세트 스코어를 갱신해 `state`도 동기화
   */
  finishPlay({ winner } = {}) {
    this.stopPlayLoop();

    const p0 = this.playback.players[0];
    const p1 = this.playback.players[1];

    // 명시적 승자가 지정된 경우 최종 점수가 승패와 일치하도록 보정
    if (winner === 0 && p0.score <= p1.score) {
      p0.score = p1.score + 50000;
    } else if (winner === 1 && p1.score <= p0.score) {
      p1.score = p0.score + 50000;
    }

    const finalWinner = winner === 0 || winner === 1 ? winner : p0.score >= p1.score ? 0 : 1;

    // 1. 먼저 Ranking(4) 프레임 발행 -> CslHistoryRecorder가 최종 hits/breaks 확정 및 history:update 송신
    this.tosuClient.pushFrame(this.buildTosuFrame(4));

    // 2. progress.order에 승패 반영 (진행 중인 픽이 있으면 갱신, 없으면 추가)
    const map = this.playback.map || this.findMap();
    const order = this.session.state.progress.order;
    const pendingIdx = order.findIndex(
      (item) => item.pick === 1 && item.code === map.code && item.win === -1
    );
    if (pendingIdx !== -1) {
      order[pendingIdx].win = finalWinner;
    } else {
      order.push({ code: map.code, team: order.length % 2, pick: 1, win: finalWinner });
    }
    this.session.state.progress.curmap = Math.max(0, order.length - 1);

    // 3. 갱신된 세트 스코어를 반영한 최종 Ranking 프레임 재발행 및 state 전파
    this.tosuClient.pushFrame(this.buildTosuFrame(4));
    const [left, right] = this.computeSetScores();
    if (this.session.state.CSL.matches?.M5) {
      this.session.state.CSL.matches.M5.result = [left, right];
    }
    this.dataUpdater.notifyStateChange();

    logger.info(
      consolePrefix +
        `Finished mock map ${map.code} (winner: P${finalWinner + 1}, set: ${left}-${right}).`
    );
    return this.getStatus();
  }

  /**
   * 저수준 `ipcState` 및 `state.progress` 필드 직접 전환
   */
  setPhase({ ipcState, phase, curmap } = {}) {
    if (typeof phase === "string") {
      this.session.state.progress.phase = phase;
    }
    if (curmap != null && Number.isFinite(Number(curmap))) {
      this.session.state.progress.curmap = Number(curmap);
    }
    if (ipcState != null) {
      const code = toIpcCode(ipcState);
      if (code !== 3) {
        this.stopPlayLoop();
      }
      this.tosuClient.pushFrame(this.buildTosuFrame(code));
    }
    this.dataUpdater.notifyStateChange();
    return this.getStatus();
  }

  /**
   * foobar2000 Now Playing BGM 시뮬레이션 토글 (`playing: true` -> fb2k 모드, `false` -> osu 모드)
   */
  setFb2k({
    playing = true,
    artist = "Camellia",
    title = "Circles in SEOUL 2027 BGM",
    durationSec = 210,
  } = {}) {
    if (!playing) {
      this.beefwebClient.stopPlayback();
      return this.getStatus();
    }

    this.beefwebClient.pushPlayer({
      playbackState: "playing",
      activeItem: {
        playlistId: "mock-playlist",
        index: 0,
        position: 12,
        duration: Number(durationSec) || 210,
        columns: [artist, title],
      },
    });
    return this.getStatus();
  }

  /**
   * `showPersonCards` 소켓 이벤트 시뮬레이션 발행
   */
  triggerPersonCards({ duration = 5, people } = {}) {
    const list =
      Array.isArray(people) && people.length > 0
        ? people
        : (this.session.state.CSL.people || []).slice(0, 2);

    this.dataUpdater.io.emit("showPersonCards", {
      duration: Number(duration) || 5,
      people: list,
    });
    return this.getStatus();
  }

  /**
   * 현재 시뮬레이터 상태 스냅샷 반환 (`GET /api/mock/status` 및 `<MockControl />`용)
   */
  getStatus() {
    const [left, right] = this.computeSetScores();
    return {
      mock: true,
      activePreset: this.activePreset,
      matchCode: this.session.state.match_code,
      ipcState: this.session.live.ipcState,
      nowPlayingMode: this.session.live.now_playing.mode || "osu",
      playing: this.playback.playing,
      currentMapCode: this.playback.map?.code || "",
      currentMapId: this.playback.map?.map_id || 0,
      liveTimeMs: Math.round(this.playback.liveTimeMs),
      mapLengthMs: this.playback.mapLengthMs,
      speed: this.playback.speed,
      setScores: [left, right],
      liveScores: [
        Math.round(this.playback.players[0].score),
        Math.round(this.playback.players[1].score),
      ],
      historyMapCount: Object.keys(this.session.history || {}).length,
      presets: PRESET_NAMES,
      mappoolCodes: (this.session.state.mappool || []).map((m) => m.code),
    };
  }

  /**
   * 시뮬레이터 타이머 정리 (종료·테스트 정리용)
   */
  destroy() {
    this.stopPlayLoop();
    this.tosuClient.stop();
    this.beefwebClient.stopUpdates();
  }
}

exports = module.exports = { MockSimulator, IPC_STATE };
