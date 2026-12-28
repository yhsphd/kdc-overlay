import { computed } from "vue";
import { defineStore } from "pinia";
import { numToTeamCol } from "@/assets/utils";
import { useMatchStore } from "./match";
import { useLiveStore } from "./live";

export const useOrderStore = defineStore("order", () => {
  const matchStore = useMatchStore();
  const liveStore = useLiveStore();

  const firstBan = computed(() => numToTeamCol(matchStore.progress?.first_ban));
  const firstPick = computed(() => numToTeamCol(matchStore.progress?.first_pick));

  const teams = computed(() => matchStore.teams);

  const order = computed(() => matchStore.progress?.order || []);

  const setScores = computed(() => liveStore.lobby?.set_scores || [0, 0]);
  const bo = computed(() => matchStore.bo);

  // REVIEW(csl-2027) [#25 | INFO | rule-deferred | scope:csl] 밴픽 규칙(ABBA 4밴, `order.length < 4`, BO 승수 계산) 하드코딩
  //   현상: 2025년 규칙(팀당 2밴 ABBA + 교차 픽)이 고정되어 있어 2027년 밴 수/프로텍트/페이즈 룰 변경 시 수정 필요
  //   제안(2027 운영 룰 확정 후): 룰 파라미터를 설정화하거나 백엔드/시트 페이즈 구조와 동기화 (KDC 2026 `useMatchProgressModel` 패턴 참고 가능)
  const turn = computed(() => {
    if (finished.value) return "";

    const count = order.value.length;

    if (defending.value) {
      // Ban phase
      // if firstBan is 1(Blue), count 0 - Blue / 1 - Red  / 2 - Red  / 3 - Red
      // if firstBan is 2(Red),  count 1 - Red  / 2 - Blue / 3 - Blue / 4 - Red
      return (firstBan.value === "blue" ? count === 0 || count === 3 : count === 1 || count === 2)
        ? "blue"
        : "red";
    } else {
      // Pick phase
      // if firstPick is 1(Blue), count-4 even - Blue / odd - Red
      // if firstPick is 0(Red),  count-4 even - Red  / odd - Blue
      return (firstPick.value === "blue" ? (count - 4) % 2 === 0 : (count - 4) % 2 === 1)
        ? "blue"
        : "red";
    }
  });

  const defending = computed(() => order.value.length < 4);
  const playing = computed(() => {
    if (!order.value) return null;

    if (order.value.length === 4) return false;

    return !finished.value && !defending.value && order.value[order.value.length - 1]?.win === -1;
  });
  const finished = computed(() => {
    if (!setScores.value || !bo.value) return false;

    return setScores.value[0] === (bo.value + 1) / 2 || setScores.value[1] === (bo.value + 1) / 2;
  });

  const win = computed(() =>
    finished.value ? (setScores.value[0] > setScores.value[1] ? "red" : "blue") : null
  );

  const curmap = computed(() => matchStore.progress?.curmap);
  const unavailableMaps = computed(() => {
    const uMaps = { banned: [], red: [], blue: [], highlight: "" };

    for (let i = 0; i < order.value.length; i++) {
      const pick = order.value[i];
      if (pick.pick) {
        // picked map
        if (pick.win === -1) {
          // just have been picked
          uMaps.highlight = pick.code;
        } else {
          // there is winner
          uMaps[pick.win ? "blue" : "red"].push(pick.code);
        }
      } else {
        // banned map
        uMaps.banned.push(pick.code);
      }
    }
    return uMaps;
  });
  const tb = computed(
    () =>
      bo.value > 0 &&
      (setScores.value?.[0] + setScores.value?.[1] >= bo.value ||
        (setScores.value?.[0] === (bo.value - 1) / 2 &&
          setScores.value?.[1] === (bo.value - 1) / 2))
  );
  const lastPick = computed(() => order.value.at(-1));
  const mappool = computed(() => matchStore.mappool);
  const currentMap = computed(() => liveStore.nowPlaying?.osu);
  const lastPickedMap = computed(() => {
    for (let i = 0; i < mappool.value.length; i++) {
      if (mappool.value[i].code === lastPick.value?.code) {
        return mappool.value[i];
      }
    }
    return {};
  });

  return {
    firstBan,
    firstPick,
    teams,
    order,
    setScores,
    bo,
    turn,
    defending,
    playing,
    finished,
    win,
    curmap,
    unavailableMaps,
    tb,
    lastPick,
    mappool,
    currentMap,
    lastPickedMap,
  };
});
