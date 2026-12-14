const { Readable } = require("node:stream");
const express = require("express");

const { beefwebInterface } = require("./beefweb");

class Fb2kApi {
  constructor(fb2kConfig) {
    this.router = express.Router();
    this.beefweb = new beefwebInterface(fb2kConfig.beefweb);

    this.setup();
  }

  setup() {
    this.router.get("/nowplaying", (req, res) => {
      this.beefweb
        .getNowPlaying()
        .then((data) =>
          res.json({
            fb2k_running: true,
            player: data.player,
          })
        )
        .catch(() => {
          res.json({
            fb2k_running: false,
          });
        });
    });

    this.router.get("/albumart", async (req, res) => {
      try {
        const upstream = await this.beefweb.getArtworkResponse();

        if (!upstream.ok || !upstream.body) {
          return res.status(upstream.status === 404 ? 404 : 502).end();
        }

        // 원본 Content-Type(image/jpeg, image/png 등) 및 길이 전달
        const contentType = upstream.headers.get("content-type");
        const contentLength = upstream.headers.get("content-length");
        if (contentType) res.setHeader("Content-Type", contentType);
        if (contentLength) res.setHeader("Content-Length", contentLength);

        res.status(upstream.status);
        Readable.fromWeb(upstream.body).pipe(res);
      } catch {
        // foobar2000 미실행 또는 타임아웃 시 hang 방지
        res.status(502).end();
      }
    });
  }
}

exports = module.exports = { Fb2kApi };
