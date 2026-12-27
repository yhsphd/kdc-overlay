const express = require("express");

const { Fb2kApi } = require("./fb2k");
const { HistoryApi } = require("./history");
const { MockApi } = require("./mock");

class Apis {
  constructor(config, { beefweb, historyRecorder, mockSimulator } = {}) {
    this.router = express.Router();
    this.fb2k = new Fb2kApi({ beefweb });

    this.router.use("/fb2k", this.fb2k.router);

    if (historyRecorder) {
      this.history = new HistoryApi({ historyRecorder });
      this.router.use("/history", this.history.router);
    }

    // --mock 모드에서만 디버그 제어 API 마운트 (일반 실행에서는 404 유지)
    if (mockSimulator) {
      this.mock = new MockApi({ mockSimulator });
      this.router.use("/mock", this.mock.router);
    }
  }
}

exports = module.exports = { Apis };
