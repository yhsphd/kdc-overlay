const http = require("http");
const express = require("express");
const ip = require("ip");
const { Server } = require("socket.io");
const path = require("path");
const logger = require("winston");

const { Apis } = require("./api");
const { DataUpdater } = require("./update");

async function start(config) {
  const app = express();
  const server = http.createServer(app);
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
