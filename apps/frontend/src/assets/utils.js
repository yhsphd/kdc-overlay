// "undefined" means the URL will be computed from the `window.location` object
export const rootUrl = import.meta.env.PROD ? "" : "http://localhost:3000";

export function secondsToMMSS(seconds) {
  if (!seconds) return "00:00";
  return new Date(seconds * 1000).toISOString().substring(14, 19);
}

export function clamp(number, min, max) {
  return Math.max(min, Math.min(number, max));
}

export function teamName2color(overlayData, mode, name) {
  let names;

  if (mode === 0) {
    // Team Name
    names = [overlayData.teams[0].name, overlayData.teams[1].name];
  } else if (mode === 1) {
    // Team Acronym
    names = [overlayData.teams[0].acronym, overlayData.teams[1].acronym];
  }

  if (name === names[0]) {
    return "red";
  } else if (name === names[1]) {
    return "blue";
  }
  return "";
}

export function teamName2acronym(overlayData, name) {
  for (let i = 0; i < overlayData.teams.length; i++) {
    if (overlayData.teams[i].name === name) {
      return overlayData.teams[i].acronym;
    }
  }
  return "";
}

export function getMappool(mappool, code) {
  if (!Array.isArray(mappool)) return {};
  for (let i = 0; i < mappool.length; i++) {
    if (mappool[i].code === code) {
      return mappool[i];
    }
  }
  return {};
}

export function rankDuplicate(arr) {
  const sorted = [...new Set(arr)].sort((a, b) => b - a);
  const rank = new Map(sorted.map((x, i) => [x, i + 1]));
  return arr.map((x) => rank.get(x));
}

export function splitCode(code) {
  const mod = code.match(/[a-zA-Z]+/g)[0];
  const index = code.match(/\d+/g);
  return [mod, index !== "" ? parseInt(index) : 1];
}

export function toISOStringTimezoneOffset(dateVal) {
  if (typeof dateVal === "string") dateVal = new Date(dateVal);
  if (isNaN(dateVal)) return "";

  let timezoneOffset = dateVal.getTimezoneOffset();
  let timezoneDateString = new Date(dateVal - timezoneOffset * 60000).toISOString().slice(0, -5);

  return (
    timezoneDateString +
    (timezoneOffset == 0 ? "Z" : timezoneOffset > 0 ? "-" : "+") +
    secondsToMMSS(Math.abs(timezoneOffset))
  );
}

export function secondsLeft(dateVal) {
  if (typeof dateVal === "string") dateVal = new Date(dateVal);
  if (isNaN(dateVal)) return 0;

  return (dateVal - new Date()) / 1000;
}

export function osuPfpUrl(uid) {
  if (!uid) {
    return "/nopfp.png";
  }
  return "https://a.ppy.sh/" + uid;
}

export const colors = {
  cslRed: "#cd2e3a",
  cslRedLight: "#d1564f",
  cslBlue: "#0047a0",
  cslBlueLight: "#6973b9",
};

export const range = (start, stop, step = 1) =>
  Array(Math.ceil((stop - start) / step))
    .fill(start)
    .map((x, y) => x + y * step);

export const flipColor = (col) => {
  if (col === "red") return "blue";
  else if (col === "blue") return "red";
  return "";
};

export const numToTeamCol = (num) => {
  switch (num) {
    case 0:
      return "red";
    case 1:
      return "blue";
    default:
      return "";
  }
};
