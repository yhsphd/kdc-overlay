<script setup>
import { ref, computed, onMounted, onUnmounted } from "vue";
import { secondsToMMSS, secondsLeft } from "@/assets/utils";
import { usePageSwitcher } from "@/composables/usePageSwitcher";
import { useLiveStore } from "@/stores/live";
import { useMatchStore } from "@/stores/match";

import LogoComponent from "@/components/LogoComponent.vue";
import OverflowText from "@/components/OverflowText.vue";

const liveStore = useLiveStore();
const matchStore = useMatchStore();

const timeLeftString = ref("");
let timerId = null;

const np = computed(() => {
  const fallback = {
    cover: "",
    title: "",
    artist: "",
    time: 0,
    length: 1,
  };
  const nowPlaying = liveStore.nowPlaying;
  if (!nowPlaying) return fallback;
  return nowPlaying[nowPlaying.mode || "osu"] || fallback;
});

const title = computed(() => np.value?.title || "");
const artist = computed(() => np.value?.artist || "");

const switcher = usePageSwitcher(["nowPlaying", "nextMatch"], [10000, 50000]);

const matches = computed(() => matchStore.csl?.matches || {});
const orderedCodes = computed(() => {
  const m = matches.value;
  return Object.keys(m).sort((a, b) => {
    const dateA = new Date(m[a]?.schedule);
    const dateB = new Date(m[b]?.schedule);
    return dateA - dateB;
  });
});
const teams = computed(() => matchStore.csl?.teams || []);
const nextMatch = computed(() => matches.value[orderedCodes.value[0]]);
const bracket = computed(() => {
  switch (nextMatch.value?.bracket) {
    case "Quarterfinals":
      return "QF";
    case "Semifinals":
      return "SF";
    case "Final":
      return "F";
    default:
      return "";
  }
});

onMounted(() => {
  timerId = setInterval(() => {
    const diff = secondsLeft(matchStore.schedule);
    timeLeftString.value = diff >= 0 ? secondsToMMSS(diff) : "00:00";
  }, 1000);

  switcher.init();
});

onUnmounted(() => {
  if (timerId !== null) {
    clearInterval(timerId);
    timerId = null;
  }
});
</script>

<template>
  <div class="master-countdown-scene scene">
    <LogoComponent class="logo absolute-center-horizontal" type="year"></LogoComponent>
    <!--TODO: Ability to change text from control panel -->
    <div class="header absolute-center">Time to Event</div>
    <div class="timeLeft absolute-center-horizontal">{{ timeLeftString }}</div>
    <div class="middleArea" @click="switcher.advancePage()">
      <Transition name="switchPage" mode="out-in">
        <div
          v-if="switcher.currPage.value === 'nowPlaying'"
          class="nowPlaying"
          :key="switcher.currPage.value"
        >
          <span class="label">Now Playing</span>
          <span class="divider"></span>
          <OverflowText class="value" :speed="100" :key="artist + title">
            {{ artist }} - {{ title }}
          </OverflowText>
        </div>
      </Transition>
      <Transition name="switchPage" mode="out-in">
        <div
          v-if="switcher.currPage.value === 'nextMatch'"
          class="nextMatch"
          :key="switcher.currPage.value"
        >
          <span class="label">Next Match</span>
          <span class="divider"></span>
          <OverflowText
            class="value"
            :speed="100"
            :key="`${nextMatch?.code}-${teams?.[nextMatch?.players?.[0]]?.nick}-${teams?.[nextMatch?.players?.[1]]?.nick}`"
          >
            [{{ bracket }}] {{ teams?.[nextMatch?.players?.[0]]?.nick || "???" }} vs.
            {{ teams?.[nextMatch?.players?.[1]]?.nick || "???" }}
          </OverflowText>
        </div>
      </Transition>
    </div>
    <LogoComponent class="sponsor absolute-center-horizontal" type="sponsor"></LogoComponent>
  </div>
</template>

<style scoped>
.master-countdown-scene {
  position: absolute;
  color: white;
  font-family: "theJamsil", "Noto Sans KR";
}

.logo {
  top: 92px;
  height: 56px;
}

.header {
  top: 228px;
  font-size: 64px;
  font-weight: 800;
  letter-spacing: 8px;
}

.timeLeft {
  top: 320px;
  font-weight: 800;
  font-size: 360px;
  letter-spacing: 20px;
}

.middleArea {
  position: absolute;
  top: 760px;
  height: 60px;
  width: 100%;
  font-weight: 800;
  font-size: 40px;
  letter-spacing: 4px;
}

.middleArea > div {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  justify-content: center;
  white-space: nowrap;
}

.label {
  flex-shrink: 0;
}

.divider {
  height: 36px;
  width: 2px;
  background: white;
  opacity: 0.75;
  margin: 0 32px;
}

.value {
  font-weight: 400;
  width: fit-content;
  max-width: 1200px;
  line-height: 50px;
}

.title {
  font-size: 32px;
  height: 32px;
  width: inherit;
  line-height: 32px;
}

.sponsor {
  position: absolute;
  width: 400px;
  top: 900px;
}
</style>
