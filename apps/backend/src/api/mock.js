/**
 * `--mock` 모드 전용 디버그 HTTP 제어 API (`/api/mock/*`)
 *
 * [보안·격리 원칙]
 * - 일반/프로덕션 실행에서는 `Apis`에 `mockSimulator`가 주입되지 않으므로 이 라우터 자체가 마운트되지 않음
 * - `<MockControl />` 또는 `curl`에서 씬 프리셋 전환, 밴픽 진행, 인게임 배속 재생,
 *   점수·콤보 브레이크 주입, 맵 종료(`Ranking`), BGM/PersonCard 시뮬레이션을 즉시 트리거 가능
 *
 * [엔드포인트]
 * - `GET  /api/mock/status`       현재 시뮬레이터 상태 및 프리셋/맵풀 목록 조회
 * - `POST /api/mock/preset`       씬별 원클릭 프리셋 적용 (`{ name }`)
 * - `POST /api/mock/banpick`      밴픽 1스텝 조작 (`{ action, team, mapCode, winner }`)
 * - `POST /api/mock/play`         인게임 배속 재생 시작 또는 중단 (`{ mapCode, mapId, speed, autoFinish, stop }`)
 * - `POST /api/mock/score`        실시간 점수 변동 및 콤보 브레이크 주입 (`{ player, scoreDelta, break, miss, sliderBreak }`)
 * - `POST /api/mock/finish`       현재 맵 즉시 Ranking 종료 (`{ winner }`)
 * - `POST /api/mock/phase`        저수준 `ipcState`/페이즈 전환 (`{ ipcState, phase, curmap }`)
 * - `POST /api/mock/fb2k`         foobar2000 BGM 재생/정지 토글 (`{ playing, artist, title, durationSec }`)
 * - `POST /api/mock/person-cards` `showPersonCards` 이벤트 트리거 (`{ duration, people }`)
 */

const express = require("express");

class MockApi {
  constructor({ mockSimulator }) {
    this.router = express.Router();
    this.simulator = mockSimulator;

    this.setup();
  }

  /**
   * `/api/mock/*` 라우트 등록
   */
  setup() {
    this.router.use((req, res, next) => {
      res.setHeader("Cache-Control", "no-store");
      next();
    });

    this.router.get("/status", (req, res) => {
      res.json(this.simulator.getStatus());
    });

    this.router.post("/preset", (req, res) => {
      try {
        const name = req.body?.name;
        if (!name) {
          return res.status(400).json({ error: "Preset name is required" });
        }
        return res.json(this.simulator.applyPreset(name));
      } catch (err) {
        if (err?.code === "INVALID_PRESET") {
          return res.status(400).json({ error: err.message });
        }
        return res.status(500).json({ error: err?.message || "Failed to apply preset" });
      }
    });

    this.router.post("/banpick", (req, res) => {
      res.json(this.simulator.applyBanpick(req.body || {}));
    });

    this.router.post("/play", (req, res) => {
      const body = req.body || {};
      if (body.stop) {
        return res.json(this.simulator.stopPlay());
      }
      return res.json(this.simulator.startPlay(body));
    });

    this.router.post("/score", (req, res) => {
      res.json(this.simulator.injectScore(req.body || {}));
    });

    this.router.post("/finish", (req, res) => {
      res.json(this.simulator.finishPlay(req.body || {}));
    });

    this.router.post("/phase", (req, res) => {
      res.json(this.simulator.setPhase(req.body || {}));
    });

    this.router.post("/fb2k", (req, res) => {
      res.json(this.simulator.setFb2k(req.body || {}));
    });

    this.router.post("/person-cards", (req, res) => {
      res.json(this.simulator.triggerPersonCards(req.body || {}));
    });
  }
}

exports = module.exports = { MockApi };
