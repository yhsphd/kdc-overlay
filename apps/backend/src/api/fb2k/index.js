const express = require("express");

const { controlserverInterface } = require("./controlserver");
const { beefwebInterface } = require("./beefweb");

class Fb2kApi {
  constructor(fb2kConfig) {
    this.router = express.Router();
    // REVIEW(csl-2027) [#03 | HIGH | bug/compat | scope:core] `foo_controlserver`는 foobar2000 x64 미지원 + `albumart` 없을 때 응답 미종료(hang)
    //   현상: x64 foobar2000에서 `foo_controlserver`(:3333)가 동작하지 않아 5초마다 연결 에러 발생. 또한 `this.controlserver.albumart`가 null일 때 `/albumart` 요청이 응답 없이 영구 대기함
    //   실측 확인 (foobar2000 2.25.10 + foo_beefweb 0.10): `GET http://${host}:${port}/api/artwork/current` (및 `/api/artwork/{playlistId}/{itemIndex}`)가 `200 OK`와 실제 `Content-Type`(image/jpeg 등)을 반환
    //   제안: `controlserver.js` 및 `config.yaml`의 `fb2k.controlserver` 설정을 제거하고, `beefwebInterface`의 `getArtwork()`로 `/albumart` 프록시 통합 + 아트워크 부재 시 `res.status(404).end()` 반환
    this.controlserver = new controlserverInterface(fb2kConfig.controlserver);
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

    this.router.get("/albumart", (req, res) => {
      // REVIEW(csl-2027) [#03 | HIGH | bug/compat | scope:core] `albumart` 부재 시 else 분기 누락으로 HTTP 요청 영구 대기 (위 `foo_beefweb` `/api/artwork/current` 프록시로 교체 권장)
      if (this.controlserver.albumart) {
        const img = Buffer.from(this.controlserver.albumart, "base64");
        res.writeHead(200, {
          "Content-Type": "image/png",
          "Content-Length": img.length,
        });
        res.end(img);
      }
    });
  }
}

exports = module.exports = { Fb2kApi };
