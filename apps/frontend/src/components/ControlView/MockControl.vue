<!--
  `--mock` 모드 전용 자립형 개발자 시뮬레이터 제어 UI
  - Pinia 스토어에 의존하지 않고 `/api/mock/*` REST API만 직접 호출 (Step 3.5 스토어 개편·M5 Control 분리 영향 최소화)
  - 마운트 시 `GET /api/mock/status`가 200 OK를 반환할 때만 표시되며, 일반 모드에서는 아무것도 렌더링하지 않음
-->
<script setup>
import { onMounted, onUnmounted, ref } from "vue";
import { rootUrl, secondsToMMSS } from "@/assets/utils";

const mockApiBase = `${rootUrl}/api/mock`;

const enabled = ref(false);
const busy = ref(false);
const errorMsg = ref("");
const status = ref(null);

const selectedMap = ref("");
const playSpeed = ref(1);
const banpickTeam = ref(0);
const fb2kArtist = ref("Camellia");
const fb2kTitle = ref("Circles in SEOUL 2027 BGM");

let pollTimer = null;

async function fetchStatus() {
  try {
    const res = await fetch(`${mockApiBase}/status`, { cache: "no-store" });
    if (!res.ok) {
      enabled.value = false;
      return;
    }
    const data = await res.json();
    status.value = data;
    enabled.value = Boolean(data?.mock);
    if (!selectedMap.value && data?.mappoolCodes?.length) {
      selectedMap.value = data.currentMapCode || data.mappoolCodes[0];
    }
    errorMsg.value = "";
  } catch {
    enabled.value = false;
  }
}

async function postMock(endpoint, payload = {}) {
  busy.value = true;
  errorMsg.value = "";
  try {
    const res = await fetch(`${mockApiBase}/${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      errorMsg.value = data?.error || `HTTP ${res.status}`;
      return;
    }
    status.value = data;
    if (data?.currentMapCode && !selectedMap.value) {
      selectedMap.value = data.currentMapCode;
    }
  } catch (err) {
    errorMsg.value = err?.message || "Mock API request failed";
  } finally {
    busy.value = false;
  }
}

function formatMs(ms) {
  return secondsToMMSS(Math.floor((ms || 0) / 1000));
}

onMounted(async () => {
  await fetchStatus();
  // 재생 중 시간·점수 진행도를 가볍게 표시 (mock 모드일 때만 활성)
  pollTimer = setInterval(() => {
    if (enabled.value && status.value?.playing) {
      fetchStatus();
    }
  }, 1000);
});

onUnmounted(() => {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
});
</script>

<template>
  <section v-if="enabled" class="mock-control">
    <div class="mock-header">
      <h3>Mock Simulator Control (DEV ONLY)</h3>
      <button :disabled="busy" @click="fetchStatus()">Refresh Status</button>
    </div>

    <div v-if="status" class="mock-status">
      <span><strong>Preset:</strong> {{ status.activePreset }}</span>
      <span><strong>ipcState:</strong> {{ status.ipcState }}</span>
      <span><strong>Map:</strong> {{ status.currentMapCode || "-" }}</span>
      <span>
        <strong>Time:</strong> {{ formatMs(status.liveTimeMs) }} /
        {{ formatMs(status.mapLengthMs) }} ({{ status.speed }}x)
      </span>
      <span>
        <strong>Set:</strong> {{ status.setScores?.[0] ?? 0 }} - {{ status.setScores?.[1] ?? 0 }}
      </span>
      <span>
        <strong>Score:</strong> {{ (status.liveScores?.[0] ?? 0).toLocaleString() }} vs
        {{ (status.liveScores?.[1] ?? 0).toLocaleString() }}
      </span>
      <span><strong>NP Mode:</strong> {{ status.nowPlayingMode }}</span>
      <span><strong>History Maps:</strong> {{ status.historyMapCount }}</span>
    </div>

    <p v-if="errorMsg" class="mock-error">{{ errorMsg }}</p>

    <div class="mock-row">
      <strong>Scene Presets:</strong>
      <button
        v-for="preset in status?.presets || []"
        :key="preset"
        :class="{ active: status?.activePreset === preset }"
        :disabled="busy"
        @click="postMock('preset', { name: preset })"
      >
        {{ preset }}
      </button>
    </div>

    <div class="mock-row">
      <strong>Ingame Play:</strong>
      <select v-model="selectedMap">
        <option v-for="code in status?.mappoolCodes || []" :key="code" :value="code">
          {{ code }}
        </option>
      </select>
      <select v-model.number="playSpeed">
        <option :value="1">1x</option>
        <option :value="5">5x</option>
        <option :value="10">10x</option>
      </select>
      <button
        :disabled="busy"
        @click="postMock('play', { mapCode: selectedMap, speed: playSpeed, autoFinish: true })"
      >
        Start Play
      </button>
      <button :disabled="busy" @click="postMock('play', { stop: true })">Stop (Idle)</button>
      <button :disabled="busy" @click="postMock('finish', { winner: 0 })">Finish (P1 Win)</button>
      <button :disabled="busy" @click="postMock('finish', { winner: 1 })">Finish (P2 Win)</button>
    </div>

    <div class="mock-row">
      <strong>Live Score / Break:</strong>
      <button :disabled="busy" @click="postMock('score', { player: 0, break: true })">
        P1 Break + Miss
      </button>
      <button :disabled="busy" @click="postMock('score', { player: 1, break: true })">
        P2 Break + Miss
      </button>
      <button :disabled="busy" @click="postMock('score', { player: 0, scoreDelta: 50000 })">
        P1 +50k
      </button>
      <button :disabled="busy" @click="postMock('score', { player: 1, scoreDelta: 50000 })">
        P2 +50k
      </button>
      <button :disabled="busy" @click="postMock('score', { player: 0, sliderBreak: 1 })">
        P1 SliderBreak
      </button>
      <button :disabled="busy" @click="postMock('score', { player: 1, sliderBreak: 1 })">
        P2 SliderBreak
      </button>
    </div>

    <div class="mock-row">
      <strong>Ban / Pick:</strong>
      <select v-model.number="banpickTeam">
        <option :value="0">P1 (Red)</option>
        <option :value="1">P2 (Blue)</option>
      </select>
      <button
        :disabled="busy"
        @click="postMock('banpick', { action: 'ban', team: banpickTeam, mapCode: selectedMap })"
      >
        Ban
      </button>
      <button
        :disabled="busy"
        @click="postMock('banpick', { action: 'pick', team: banpickTeam, mapCode: selectedMap })"
      >
        Pick (Pending)
      </button>
      <button
        :disabled="busy"
        @click="
          postMock('banpick', {
            action: 'pick',
            team: banpickTeam,
            mapCode: selectedMap,
            winner: 0,
          })
        "
      >
        Pick + P1 Win
      </button>
      <button
        :disabled="busy"
        @click="
          postMock('banpick', {
            action: 'pick',
            team: banpickTeam,
            mapCode: selectedMap,
            winner: 1,
          })
        "
      >
        Pick + P2 Win
      </button>
      <button :disabled="busy" @click="postMock('banpick', { action: 'undo' })">Undo</button>
      <button :disabled="busy" @click="postMock('banpick', { action: 'reset' })">Reset</button>
    </div>

    <div class="mock-row">
      <strong>BGM (fb2k) &amp; Cards:</strong>
      <input v-model="fb2kArtist" placeholder="Artist" />
      <input v-model="fb2kTitle" placeholder="Title" />
      <button
        :disabled="busy"
        @click="postMock('fb2k', { playing: true, artist: fb2kArtist, title: fb2kTitle })"
      >
        Play fb2k
      </button>
      <button :disabled="busy" @click="postMock('fb2k', { playing: false })">
        Stop fb2k (osu)
      </button>
      <button :disabled="busy" @click="postMock('person-cards', { duration: 5 })">
        Trigger PersonCards
      </button>
    </div>
  </section>
</template>

<style scoped>
.mock-control {
  margin: 16px;
  padding: 12px 16px;
  border: 2px dashed #cd2e3a;
  background-color: #fff8f8;
}

.mock-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.mock-header h3 {
  margin: 0;
  color: #cd2e3a;
}

.mock-status {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  margin-bottom: 10px;
  padding: 6px 10px;
  background-color: #ffffff;
  border: 1px solid #ddd;
  font-size: 0.9em;
}

.mock-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
}

.mock-row button.active {
  font-weight: bold;
  outline: 2px solid #0047a0;
}

.mock-error {
  color: #cd2e3a;
  font-weight: bold;
  margin: 6px 0;
}
</style>
