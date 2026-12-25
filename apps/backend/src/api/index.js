const express = require("express");

const { Fb2kApi } = require("./fb2k");
const { HistoryApi } = require("./history");

class Apis {
  constructor(config, { beefweb, historyRecorder } = {}) {
    this.router = express.Router();
    this.fb2k = new Fb2kApi({ beefweb });

    this.router.use("/fb2k", this.fb2k.router);

    if (historyRecorder) {
      this.history = new HistoryApi({ historyRecorder });
      this.router.use("/history", this.history.router);
    }
  }
}

exports = module.exports = { Apis };
