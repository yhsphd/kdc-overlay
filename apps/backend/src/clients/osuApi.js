const { v2, auth } = require("osu-api-extended");
const path = require("path");
const logger = require("winston");

const consolePrefix = "[osu!api] ";

class OsuApiClient {
  constructor(config) {
    this.clientID = config.clientID;
    this.clientSecret = config.clientSecret;
    this.cachedTokenPath =
      config.paths?.osuApiTokenCache || path.join(process.cwd(), "credentials_osuapi.json");
  }

  async initialize() {
    try {
      await auth.login({
        type: "v2",
        client_id: this.clientID,
        client_secret: this.clientSecret,
        cachedTokenPath: this.cachedTokenPath,
      });

      const result = await v2.users.details({ user: "peppy", mode: "osu", key: "@" });
      if (result?.id === 2) {
        logger.info(consolePrefix + "Authentication success!");
        return true;
      }
      logger.error(consolePrefix + "Authentication failure");
      return false;
    } catch (error) {
      logger.error(consolePrefix + error);
      return false;
    }
  }

  getUserDetails(userId, mode = "osu") {
    return v2.users.details({ user: userId, mode, key: "id" });
  }

  getBeatmapDifficulty(beatmapId) {
    return v2.beatmaps.details({ type: "difficulty", id: beatmapId });
  }

  getBeatmapDetails(beatmapId) {
    return v2.beatmaps.details({ type: "beatmap", id: beatmapId });
  }
}

exports = module.exports = { OsuApiClient };
