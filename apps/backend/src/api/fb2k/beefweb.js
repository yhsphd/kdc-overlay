class beefwebInterface {
  constructor(beefwebConfig) {
    this.host = beefwebConfig.host;
    this.port = beefwebConfig.port;
  }

  async getNowPlaying() {
    const res = await fetch(
      `http://${this.host}:${this.port}/api/query?player=true&trcolumns=%25artist%25,%25title%25`
    );

    return res.json();
  }

  async getArtworkResponse() {
    return fetch(`http://${this.host}:${this.port}/api/artwork/current`, {
      signal: AbortSignal.timeout(3000),
    });
  }
}

exports = module.exports = { beefwebInterface };
