const fs = require("fs");
const path = require("path");
const yaml = require("js-yaml");
const parseArgs = require("minimist");

const { initializeLogger } = require("./logger");
const { OsuApiClient } = require("./clients");

const { start } = require("./entry");
const { mappoolgen } = require("./scripts/mappoolgen");

const VERSION = "CSL Overlay v2027.0.0";
const HELP = `
csl-overlay
Circles in SEOUL 2027 Broadcasting Tool

Usage:
  csl-overlay                   # Runs the program.
  csl-overlay mappoolgen        # Generates mappool.json file from mappool.csv.
  csl-overlay -h | --help
  csl-overlay -v | --version

Options:
  -d --data-dir <dir>  Directory for configs, credentials, runtime data, and logs (default: cwd)
  -h --help            Show this screen.
  -v --version         Show version.
`;

const argv = parseArgs(process.argv.slice(2), {
  alias: { d: "data-dir", h: "help", v: "version" },
  boolean: ["help", "version"],
  string: ["data-dir"],
});

async function entry() {
  // Help and version
  if (argv.help) {
    console.log(HELP);
    process.exit(0);
  }

  if (argv.version) {
    console.log(VERSION);
    process.exit(0);
  }

  const command = argv._[0];

  // Error out when unknown command, should be updated when adding new commands
  if (command && command !== "mappoolgen") {
    console.error(`Unknown command: ${command}`);
    console.log(HELP);
    process.exit(1);
  }

  // Main setup (always runs before any command)
  const dataDir = path.resolve(argv["data-dir"] || process.env.OVERLAY_DATA_DIR || process.cwd());
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const configFilePath = path.join(dataDir, "config.yaml");
  const streamConfigPath = path.join(dataDir, "config_stream.yaml");
  const configFileExists = fs.existsSync(configFilePath);
  const streamConfigFileExists = fs.existsSync(streamConfigPath);
  const firstRun = !(configFileExists && streamConfigFileExists);

  if (firstRun) {
    if (!configFileExists) {
      fs.copyFileSync(
        path.join(__dirname, "templates/configs/config.default.yaml"),
        configFilePath
      );
      console.log("Default config file created! Please re-run the program after you complete!");
    }

    if (!streamConfigFileExists) {
      fs.copyFileSync(
        path.join(__dirname, "templates/configs/config_stream.default.yaml"),
        streamConfigPath
      );
      console.log(
        "Default streamConfig file created! Please re-run the program after you complete!"
      );
    }

    process.exit(0);
  }

  // We can load config
  const config = yaml.load(fs.readFileSync(configFilePath, { encoding: "utf8", flag: "r" }));
  config.paths = {
    dataDir,
    configFile: configFilePath,
    streamConfig: streamConfigPath,
    mappool: path.join(dataDir, "mappool.json"),
    mappoolCsv: path.join(dataDir, "mappool.csv"),
    peopleCsv: path.join(dataDir, "people.csv"),
    credentials: path.join(dataDir, "credentials.json"),
    osuApiTokenCache: path.join(dataDir, "credentials_osuapi.json"),
    logs: path.join(dataDir, "logs"),
  };

  initializeLogger(config.logLevel, config.paths.logs);
  const osuApi = new OsuApiClient(config);
  await osuApi.initialize();

  // Mappoolgen script
  if (command === "mappoolgen") {
    mappoolgen(config, osuApi);
    return;
  }

  // Main entry point when no args or command
  start(config, { osuApi });
}

entry();
