const http = require("http");
const os = require("os");
const express = require("express");
const { Server } = require("socket.io");
const path = require("path");
const logger = require("winston");

const { Apis } = require("./api");
const { DataUpdater } = require("./update");
const { BeefwebClient, TosuClient, SheetsClient } = require("./clients");

function getLocalIpAddress() {
  const interfaces = os.networkInterfaces();
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const iface of entries) {
      if (iface.family === "IPv4" && !iface.internal) {
        return iface.address;
      }
    }
  }
  return "127.0.0.1";
}

async function start(config, { osuApi }) {
  const app = express();
  const server = http.createServer(app);
  // REVIEW(csl-2027) [#05 | HIGH | security | scope:core] Socket.IO 전체 Origin 허용(`cors: "*"`) 및 제어 이벤트 무인증 (신규 Control 체계 구축 시 통합 예정)
  //   현상: 동일 스태프 LAN/Wi-Fi에서 누구나 `/update` 네임스페이스로 `control` 이벤트를 송신해 타이틀·타이머·PersonCard 조작 가능
  //   제안: Milestone 3~4 `apps/control` + Companion HTTP API 구축 시 `config.controlToken` 공통 검증 및 프로덕션 동일 Origin 제한 적용
  const io = new Server(server, {
    cors: {
      origin: "*",
    },
  });

  // Static Folder
  const publicDir = path.join(__dirname, "..", "public");
  app.use("/", express.static(publicDir));

  // Shared external I/O clients
  const clients = {
    beefweb: new BeefwebClient(config.fb2k?.beefweb),
    tosu: new TosuClient(config),
    sheets: new SheetsClient(config),
    osuApi, // osu!APU client is initialized in index.js
  };

  // Info fetching and browser connection
  const update = new DataUpdater(config, io.of("/update"), clients);
  update.init();

  // API
  const api = new Apis(config, {
    beefweb: clients.beefweb,
    historyRecorder: update.managers.tosu.historyRecorder,
  });
  app.use("/api", api.router);
  app.use("/json", update.router);

  // SPA fallback for Vue Router history mode (exclude /api, /json, /socket.io)
  app.use((req, res, next) => {
    if (
      req.method !== "GET" ||
      req.path.startsWith("/api") ||
      req.path.startsWith("/json") ||
      req.path.startsWith("/socket.io")
    ) {
      return next();
    }
    res.sendFile(path.join(publicDir, "index.html"), (err) => {
      if (err) next();
    });
  });

  // Run Server
  server.listen(config.port, () => {
    logger.info(
      `CSL overlay backend server running at http://${getLocalIpAddress()}:${config.port}/`
    );
  });
}

exports = module.exports = { start };
