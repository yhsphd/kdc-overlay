const http = require("http");
const os = require("os");
const express = require("express");
const { Server } = require("socket.io");
const path = require("path");
const logger = require("winston");

const { Apis } = require("./api");
const { DataUpdater } = require("./update");
const { BeefwebClient, TosuClient, SheetsClient } = require("./clients");
const { MockSimulator } = require("./mock");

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

async function start(config, { osuApi, mock = false }) {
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

  app.use(express.json());

  // Vite 개발 서버(:5173) 및 동일 LAN 컨트롤 UI에서 REST API(`/api/history`, `/api/mock/*`) 호출 허용
  // (M5 신규 Control 체계 도입 시 `#05` CORS 제한 정책과 함께 통합 관리 예정)
  app.use("/api", (req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }
    return next();
  });

  // Static Folder
  const publicDir = path.join(__dirname, "..", "public");
  app.use("/", express.static(publicDir));

  // Shared external I/O clients (--mock 모드에서는 MockSimulator 클라이언트 주입)
  let mockSimulator = null;
  let clients;
  if (mock) {
    mockSimulator = new MockSimulator();
    clients = {
      beefweb: mockSimulator.beefwebClient,
      tosu: mockSimulator.tosuClient,
      sheets: null,
      osuApi: mockSimulator.osuApiClient,
    };
  } else {
    clients = {
      beefweb: new BeefwebClient(config.fb2k?.beefweb),
      tosu: new TosuClient(config),
      sheets: new SheetsClient(config),
      osuApi, // osu!API client is initialized in index.js
    };
  }

  // Info fetching and browser connection
  const update = new DataUpdater(config, io.of("/update"), clients, { mock });
  update.init();

  if (mockSimulator) {
    mockSimulator.attach(update);
    logger.warn(
      "[Mock] Running in MOCK mode — external tosu/Sheets/fb2k/osu!api disabled; /api/mock/* enabled (disk history writes disabled)."
    );
  }

  // API
  const api = new Apis(config, {
    beefweb: clients.beefweb,
    historyRecorder: update.managers.tosu.historyRecorder,
    mockSimulator,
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
