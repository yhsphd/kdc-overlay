const http = require("http");
const express = require("express");
// REVIEW(csl-2027) [#07 | MEDIUM | deps/security | scope:core] `ip` 패키지(^2.0.1) 미유지보수 및 보안 이슈(CVE-2024-29415)
//   현상: 로컬 LAN IP 출력 용도 하나만을 위해 취약 패키지에 의존 중
//   제안: Node 내장 `os.networkInterfaces()`로 로컬 IPv4 조회 헬퍼를 작성하고 `ip` 의존성 제거
const ip = require("ip");
const { Server } = require("socket.io");
const path = require("path");
const logger = require("winston");

const { Apis } = require("./api");
const { DataUpdater } = require("./update");

async function start(config) {
  const app = express();
  const server = http.createServer(app);
  // REVIEW(csl-2027) [#05 | HIGH | security | scope:core] Socket.IO 전체 Origin 허용(`cors: "*"`) 및 제어 이벤트 무인증
  //   현상: 동일 스태프 LAN/Wi-Fi에서 누구나 `/update` 네임스페이스로 `control` 이벤트를 송신해 타이틀·타이머·PersonCard 조작 가능
  //   제안: `config.yaml`에 선택적 `controlToken`을 도입해 `control` 이벤트(또는 handshake auth)에서 검증하고 필요 시 허용 Origin 제한
  const io = new Server(server, {
    cors: {
      origin: "*",
    },
  });

  // Static Folder
  const publicDir = path.join(__dirname, "..", "public");
  app.use("/", express.static(publicDir));

  // API
  const api = new Apis(config);
  app.use("/api", api.router);

  // Info fetching and sending to browser
  const update = new DataUpdater(config, io.of("/update"));
  update.init();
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
    logger.info(`CSL overlay backend server running at http://${ip.address()}:${config.port}/`);
  });
}

exports = module.exports = { start };
