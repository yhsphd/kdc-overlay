import { computed, ref } from "vue";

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

// REVIEW(csl-2027) [#21 | HIGH | perf/bug | scope:csl] `deepMerge`의 배열→객체 오염 및 `intObjectToArray` 우회 구조
//   현상: L89 `target[key] || {}`가 배열 프로퍼티를 일반 객체(`{0: ..., 1: ...}`)로 변환시켜 전역에서 매 100ms마다 `intObjectToArray()`를 호출해야 함
//   제안: 단기적으로는 `Array.isArray(source[key]) ? [] : {}`로 수정, Milestone 3 통신 개편 시 `deepMerge`와 `intObjectToArray` 전면 폐기
export function deepMerge(target, source) {
  if (typeof target !== "object" || target === null) {
    // If the target is not an object or is null, replace it entirely
    return source;
  }

  if (Array.isArray(target) && Array.isArray(source)) {
    // For arrays, replace with the source array or implement custom merging logic if needed
    if (target.length <= source.length) {
      return [...source];
    }
    return source;
  }

  // Remove keys from the target that are not in the source
  for (const key of Object.keys(target)) {
    if (!(key in source)) {
      delete target[key];
    }
  }

  // Merge each key in the source into the target
  for (const key of Object.keys(source)) {
    if (typeof source[key] === "object" && source[key] !== null) {
      // Recursively merge objects
      target[key] = deepMerge(target[key] || {}, source[key]);
    } else {
      // Replace primitives and non-object values
      target[key] = source[key];
    }
  }

  return target;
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

export function intObjectToArray(obj) {
  if (!obj || Object.keys(obj).length === 0) {
    return [];
  }

  const elems = Math.max(...Object.keys(obj).map((x) => parseInt(x)));
  const res = new Array(elems + 1);

  for (let key in Object.keys(obj)) {
    res[key] = obj[key];
  }

  return res;
}

// REVIEW(csl-2027) [#21 | MEDIUM | bug/memory | scope:csl] `pageSwitcher` 클래스의 `ref` 언래핑 의존 및 타이머 해제 메서드 부재
//   현상: 내부 `ref()` 필드를 `this.currPageInd = ...`로 직접 대입해 외부 `ref(new pageSwitcher())` 자동 언래핑에만 의존하며 `onUnmounted` 시 `clearTimeout` 경로가 없음
//   제안: `usePageSwitcher(pages, intervals)` Composable 함수로 전환해 `onUnmounted` 자동 해제 처리
export class pageSwitcher {
  constructor(activePages, intervals) {
    this.intervals = ref(intervals);
    this.activePages = ref(activePages);
    this.currPageInd = ref(0);
    this.currPage = computed(() => this.activePages.value[this.currPageInd.value]);
    this.advancePageTimeout = ref();
  }

  init() {
    this.advancePageTimeout = setTimeout(() => this.advancePage(), this.intervals[0]);
  }

  advancePage() {
    this.currPageInd = (this.currPageInd + 1) % this.activePages.length;
    clearTimeout(this.advancePageTimeout);
    this.advancePageTimeout = setTimeout(
      () => this.advancePage(),
      this.intervals[this.currPageInd]
    );
  }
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
