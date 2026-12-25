/**
 * CSL 매치 히스토리 조회용 REST API (`/api/history`, `/api/history/:matchCode`)
 *
 * [설계 배경]
 * - `history.*.json`은 단일 매치만 43KB+에 달하므로 Socket.IO로 고빈도 반복 송신하지 않고,
 *   프론트엔드 씬 진입 시 REST로 1회 초기 로드한 뒤 맵 종료(`history:update`) 단건 push와 조합해 사용
 *
 * [엔드포인트]
 * - `GET /api/history`:            현재 활성 매치의 정규화된 히스토리 반환 (`{ matchCode, history }`)
 * - `GET /api/history/:matchCode`: 특정 매치 코드의 정규화된 히스토리 반환
 *   (현재 매치는 인메모리 최신 스냅샷, 타 매치는 런타임 디렉터리의 `history.<matchCode>.json` 조회)
 */

const express = require("express");
const logger = require("winston");

class HistoryApi {
  constructor({ historyRecorder }) {
    this.router = express.Router();
    this.historyRecorder = historyRecorder;

    this.setup();
  }

  /**
   * 히스토리 조회 라우트 등록
   */
  setup() {
    this.router.get("/", (req, res) => {
      // OBS 브라우저 소스가 이전 매치/맵 응답을 캐시하지 않도록 명시적 비활성화
      res.setHeader("Cache-Control", "no-store");
      res.json(this.historyRecorder.getCurrentHistory());
    });

    this.router.get("/:matchCode", async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      const { matchCode } = req.params;

      try {
        const result = await this.historyRecorder.getHistoryByMatchCode(matchCode);
        if (!result) {
          return res.status(404).json({ error: "History not found", matchCode });
        }
        return res.json(result);
      } catch (err) {
        if (err?.code === "INVALID_MATCH_CODE") {
          return res.status(400).json({ error: "Invalid match code" });
        }
        logger.error(
          `[History API] Failed to read history for ${matchCode}: ${err?.message || err}`
        );
        return res.status(500).json({ error: "Failed to read match history" });
      }
    });
  }
}

exports = module.exports = { HistoryApi };
