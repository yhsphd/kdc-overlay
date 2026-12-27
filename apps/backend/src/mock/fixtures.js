/**
 * CSL 2027 로컬 Mock 시뮬레이터용 시드 데이터 및 프리셋 생성기
 *
 * [구성]
 * - `getFallbackMappool()`: `runtime/mappool.json` 미존재 시 사용할 Bo13 1v1 샘플 맵풀
 * - `buildSeedState(mappool)`: 1v1 팀, 6강 브래킷(`CSL.teams`, `CSL.matches`), 스케줄·타이틀 생성
 * - `buildSeedHistoryForMap(map, winner, variant)`: 2027 스키마(`log`, `breaks`, `score`, `acc`,
 *   `combo`, `miss`, `hits`)가 수학적으로 일관되게 채워진 맵 히스토리 엔트리 생성
 * - `PRESET_NAMES`: 원클릭 씬 검증용 프리셋 목록 (`countdown`, `banpick-start`, `banpick-mid`, `ingame`, `postmatch`)
 */

const PRESET_NAMES = Object.freeze([
  "countdown",
  "banpick-start",
  "banpick-mid",
  "ingame",
  "postmatch",
]);

/**
 * `runtime/mappool.json`이 없을 때 사용할 내장 Bo13 샘플 맵풀
 */
function getFallbackMappool() {
  const templates = [
    [
      "NM1",
      403050,
      165610,
      "anoko dokonoko",
      "Iwami Takeshi",
      "melon boy",
      "WOAHZA",
      4,
      9.8,
      9,
      5,
      7.71,
      132,
      195000,
    ],
    [
      "NM2",
      3890663,
      1889095,
      "Myths Orbis",
      "Raimukun",
      "knowledgeking",
      "Triangulum Majus",
      4,
      9.5,
      8.8,
      5.5,
      7.52,
      185,
      210000,
    ],
    [
      "NM3",
      2930508,
      1421593,
      "Nhelv",
      "Silentroom",
      "Kujinn",
      "Extra",
      4.2,
      9.6,
      8.5,
      5,
      7.45,
      174,
      198000,
    ],
    [
      "NM4",
      2210845,
      1054211,
      "Astral Empire",
      "DragonForce",
      "ItsWinter",
      "Extreme",
      4.3,
      9.7,
      9.2,
      5.5,
      7.89,
      200,
      224000,
    ],
    [
      "HD1",
      1649593,
      783651,
      "Kegare naki Bara Juuji",
      "Yousei Teikoku",
      "Saut",
      "Insane",
      4,
      9.4,
      8.5,
      5,
      7.12,
      160,
      210000,
    ],
    [
      "HD2",
      2063419,
      987412,
      "Maware! Setsugetsuka",
      "Utagumi",
      "Andrea",
      "Extra",
      4.1,
      9.3,
      8.4,
      5,
      6.95,
      160,
      168000,
    ],
    [
      "HR1",
      3397000,
      1662511,
      "Crystallized",
      "Camellia",
      "Aiceo",
      "Expert",
      4.5,
      9.5,
      9,
      5.5,
      7.64,
      180,
      226000,
    ],
    [
      "HR2",
      4141289,
      1985412,
      "Kyouran Hey Kids!!",
      "THE ORAL CIGARETTES",
      "Monstrata",
      "Extra",
      4.4,
      9.4,
      8.8,
      5,
      7.38,
      142,
      190000,
    ],
    [
      "DT1",
      2118442,
      1012345,
      "Bass Slut",
      "S3RL",
      "Fatfan Kolek",
      "Insane",
      4,
      9.2,
      8.2,
      5,
      7.81,
      175,
      140000,
    ],
    [
      "DT2",
      4368603,
      2081234,
      "Yume Chizu",
      "ORESAMA",
      "Browiec",
      "Expert",
      4.2,
      9.3,
      8.5,
      5.2,
      7.92,
      165,
      147000,
    ],
    [
      "DT3",
      2027827,
      968512,
      "Asu no Yozora Shoukaihan",
      "Orangestar",
      "Akitoshi",
      "Extra",
      4,
      9.4,
      8.6,
      5,
      7.68,
      185,
      193000,
    ],
    [
      "FM1",
      1088291,
      511234,
      "Sound Chimera",
      "Laur",
      "Nathan",
      "Chimera",
      4.2,
      9.5,
      8.7,
      5,
      7.55,
      190,
      243000,
    ],
    [
      "FM2",
      589971,
      256123,
      "Exit This Earth's Atomosphere",
      "Camellia",
      "rrtyui",
      "Atomosphere",
      4,
      9.3,
      8.3,
      5,
      7.41,
      180,
      220000,
    ],
    [
      "TB",
      4862032,
      2281412,
      "Everything Will Freeze",
      "UNDEAD CORPORATION",
      "Ekoro",
      "Time Freeze",
      4.2,
      9.8,
      9.2,
      6,
      8.24,
      240,
      273000,
    ],
  ];

  return templates.map(
    ([
      code,
      map_id,
      mapset_id,
      title,
      artist,
      mapper,
      difficulty,
      cs,
      ar,
      od,
      hp,
      sr,
      bpm,
      length,
    ]) => ({
      map_id,
      mapset_id,
      code,
      background: `https://assets.ppy.sh/beatmaps/${mapset_id}/covers/raw.jpg`,
      cover: `https://assets.ppy.sh/beatmaps/${mapset_id}/covers/cover@2x.jpg`,
      title,
      artist,
      mapper,
      difficulty,
      count_circles: 720,
      count_sliders: 340,
      count_spinners: 2,
      stats: { cs, ar, od, hp, sr, bpm, length },
    })
  );
}

/**
 * 한국 시간(+09:00) 기준 현재 시각 + `offsetMinutes`분의 ISO 문자열 생성
 */
function futureIsoKst(offsetMinutes) {
  const date = new Date(Date.now() + offsetMinutes * 60 * 1000);
  const kst = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 19) + "+09:00";
}

/**
 * CSL 2027 1v1 Bo13 기본 매치·브래킷·팀 시드 생성
 */
function buildSeedState(mappool) {
  const teams = [
    {
      name: "Fuvell",
      acronym: "FUV",
      seed: 1,
      players: [
        { id: 10220343, nick: "Fuvell", rank: 142, pp: 14820 },
        { id: NaN, nick: undefined, rank: 0 },
      ],
      comment: "CSL 2027 1번 시드 (Mock Player 1)",
    },
    {
      name: "Nopekjk",
      acronym: "KJK",
      seed: 2,
      players: [
        { id: 4585186, nick: "Nopekjk", rank: 218, pp: 14190 },
        { id: NaN, nick: undefined, rank: 0 },
      ],
      comment: "CSL 2027 2번 시드 (Mock Player 2)",
    },
  ];

  // BracketsComponent 호환용 1-indexed 6명 로스터
  const cslTeams = [];
  cslTeams[1] = { id: 10220343, nick: "Fuvell", rank: 142, comment: "Seed 1" };
  cslTeams[2] = { id: 4585186, nick: "Nopekjk", rank: 218, comment: "Seed 2" };
  cslTeams[3] = { id: 6665667, nick: "yhsphd", rank: 512, comment: "Seed 3" };
  cslTeams[4] = { id: 8991722, nick: "Atipir", rank: 634, comment: "Seed 4" };
  cslTeams[5] = { id: 757783, nick: "Garalulu", rank: 790, comment: "Seed 5" };
  cslTeams[6] = { id: 10592853, nick: "Piper", rank: 945, comment: "Seed 6" };

  const cslMatches = {
    M1: {
      code: "M1",
      bracket: "Quarterfinals",
      schedule: futureIsoKst(-180),
      players: [3, 6],
      result: [6, 3],
    },
    M2: {
      code: "M2",
      bracket: "Quarterfinals",
      schedule: futureIsoKst(-120),
      players: [4, 5],
      result: [4, 6],
    },
    M3: {
      code: "M3",
      bracket: "Semifinals",
      schedule: futureIsoKst(-60),
      players: [1, 3],
      result: [6, 4],
    },
    M4: {
      code: "M4",
      bracket: "Semifinals",
      schedule: futureIsoKst(-30),
      players: [2, 5],
      result: [6, 2],
    },
    M5: {
      code: "M5",
      bracket: "Final",
      schedule: futureIsoKst(5),
      players: [1, 2],
      result: [3, 2],
    },
  };

  return {
    type: "match",
    match_code: "MOCK1",
    bracket: "Grand Finals",
    mappool_name: "Grand Finals",
    mappool_manual: true,
    bo: 13,
    stream_title: "[MOCK] Circles in SEOUL 2027 — Grand Finals: Fuvell vs Nopekjk",
    schedule: futureIsoKst(5),
    teams,
    mappool,
    progress: {
      phase: "Grand Finals",
      curmap: 0,
      first_ban: 0,
      first_pick: 1,
      order: [],
      phases: [{ label: "Grand Finals", order: [] }],
    },
    CSL: {
      teams: cslTeams,
      matches: cslMatches,
    },
  };
}

/**
 * 특정 맵에 대해 2027 스키마(`log`, `breaks`, `score`, `acc`, `combo`, `miss`, `hits`)가
 * 상호 일관된 샘플 히스토리 엔트리를 결정론적으로 생성
 * - `winner`: 0 (P1 승리) | 1 (P2 승리)
 * - `variant`: 맵마다 다른 리드 전환/브레이크 패턴을 만들기 위한 인덱스
 */
function buildSeedHistoryForMap(map, winner = 0, variant = 0) {
  const durationMs = Math.max(60000, Math.min(map?.stats?.length || 180000, 300000));
  const stepMs = 1000;
  const totalSteps = Math.floor(durationMs / stepMs);
  const totalObjects =
    (map?.count_circles || 650) + (map?.count_sliders || 320) + (map?.count_spinners || 2);

  // 승리자 기준 최종 점수차(양수면 P1 우세, 음수면 P2 우세)
  const direction = winner === 0 ? 1 : -1;
  const targetMargin = (95000 + ((variant * 47000) % 180000)) * direction;

  // 역전·접전 그래프가 잘 보이도록 사인파 스윙 + 최종 리드 보간
  const log = [];
  const swingAmp = 85000 + ((variant * 29000) % 90000);
  const swingFreq = 1.6 + (variant % 3) * 0.5;
  for (let i = 0; i <= totalSteps; i++) {
    const t = i * stepMs;
    const progress = totalSteps > 0 ? i / totalSteps : 1;
    const wave = Math.sin(progress * Math.PI * swingFreq) * swingAmp * (1 - progress * 0.65);
    const diff = i === 0 ? 0 : Math.round(targetMargin * Math.pow(progress, 1.15) + wave);
    log.push([t, diff]);
  }

  // 그래프 상 2~4개의 현실적인 콤보 브레이크 마커를 로그 포인트와 정합되게 배치
  const breakRatios = [
    { ratio: 0.28 + (variant % 3) * 0.04, player: winner === 0 ? 1 : 0 },
    { ratio: 0.54 + (variant % 2) * 0.05, player: winner },
    { ratio: 0.76 + (variant % 3) * 0.03, player: winner === 0 ? 1 : 0 },
  ];
  const breaks = breakRatios.map(({ ratio, player }) => {
    const idx = Math.max(1, Math.min(log.length - 2, Math.floor(log.length * ratio)));
    return {
      time: log[idx][0],
      diff: log[idx][1],
      player,
    };
  });

  const finalDiff = log[log.length - 1][1];
  const baseWinnerScore = 760000 + ((variant * 31500) % 180000);
  const p0Score = winner === 0 ? baseWinnerScore : Math.max(250000, baseWinnerScore + finalDiff);
  const p1Score = winner === 1 ? baseWinnerScore : Math.max(250000, baseWinnerScore - finalDiff);

  // log 마지막 포인트가 최종 score[0] - score[1]과 정확히 일치하도록 보정
  log[log.length - 1][1] = p0Score - p1Score;

  const p0Miss = breaks.filter((b) => b.player === 0).length + (winner === 0 ? 0 : 2);
  const p1Miss = breaks.filter((b) => b.player === 1).length + (winner === 1 ? 0 : 2);
  const p0H100 = 14 + ((variant * 5) % 20) + (winner === 0 ? 0 : 12);
  const p1H100 = 16 + ((variant * 7) % 22) + (winner === 1 ? 0 : 12);
  const p0H50 = variant % 3;
  const p1H50 = (variant + 1) % 3;
  const p0H300 = Math.max(100, totalObjects - p0H100 - p0H50 - p0Miss);
  const p1H300 = Math.max(100, totalObjects - p1H100 - p1H50 - p1Miss);

  const calcAcc = (h300, h100, h50, miss) => {
    const denom = 300 * (h300 + h100 + h50 + miss);
    if (!denom) return 100;
    return Number((((300 * h300 + 100 * h100 + 50 * h50) / denom) * 100).toFixed(2));
  };

  return {
    log,
    breaks,
    score: [p0Score, p1Score],
    acc: [calcAcc(p0H300, p0H100, p0H50, p0Miss), calcAcc(p1H300, p1H100, p1H50, p1Miss)],
    combo: [
      Math.round(totalObjects * (winner === 0 ? 0.72 : 0.48)),
      Math.round(totalObjects * (winner === 1 ? 0.74 : 0.45)),
    ],
    miss: [p0Miss, p1Miss],
    hits: [
      { 300: p0H300, 100: p0H100, 50: p0H50, miss: p0Miss },
      { 300: p1H300, 100: p1H100, 50: p1H50, miss: p1Miss },
    ],
  };
}

/**
 * 코드 배열을 `mappool`에 실제 존재하는 맵 코드로 안전하게 매핑
 */
function pickAvailableCodes(mappool, desiredCodes) {
  const poolCodes = mappool.map((m) => m.code);
  const chosen = [];
  const used = new Set();

  for (const code of desiredCodes) {
    if (poolCodes.includes(code) && !used.has(code)) {
      chosen.push(code);
      used.add(code);
    }
  }
  for (const code of poolCodes) {
    if (chosen.length >= desiredCodes.length) break;
    if (!used.has(code)) {
      chosen.push(code);
      used.add(code);
    }
  }
  return chosen;
}

exports = module.exports = {
  PRESET_NAMES,
  getFallbackMappool,
  futureIsoKst,
  buildSeedState,
  buildSeedHistoryForMap,
  pickAvailableCodes,
};
