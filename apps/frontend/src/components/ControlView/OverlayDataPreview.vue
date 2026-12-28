<!--
  도메인 분리 오버레이 데이터 디버그 프리뷰 (`state` / `live` / `history` 탭 + `live` Freeze 토글)
  - 구 `vue3-json-viewer`의 `JsonArray` 초기화 문제를 없애기 위해 경로 Set 기반 `JsonTree.vue` 사용
-->
<script setup>
import { computed, ref, shallowRef } from "vue";
import { useMatchStore } from "@/stores/match";
import { useLiveStore } from "@/stores/live";
import { useHistoryStore } from "@/stores/history";
import { useSocketStore } from "@/stores/socket";
import JsonTree from "./JsonTree.vue";

const matchStore = useMatchStore();
const liveStore = useLiveStore();
const historyStore = useHistoryStore();
const socketStore = useSocketStore();

const activeTab = ref("state");
const liveFrozen = ref(false);
const frozenLive = shallowRef(null);

// 탭별 루트 및 자주 확인하는 상위 경로를 기본 펼침 상태로 초기화
const expandedPaths = ref(new Set(["state", "live", "live.lobby", "history"]));

const currentData = computed(() => {
  if (activeTab.value === "state") return matchStore.state;
  if (activeTab.value === "live") return liveFrozen.value ? frozenLive.value : liveStore.live;
  return {
    matchCode: historyStore.matchCode,
    history: historyStore.history,
  };
});

function togglePath(path) {
  const next = new Set(expandedPaths.value);
  if (next.has(path)) {
    next.delete(path);
  } else {
    next.add(path);
  }
  expandedPaths.value = next;
}

function toggleFreeze() {
  if (!liveFrozen.value) {
    frozenLive.value = liveStore.live;
    liveFrozen.value = true;
  } else {
    liveFrozen.value = false;
    frozenLive.value = null;
  }
}

function refreshFrozenSnapshot() {
  frozenLive.value = liveStore.live;
}

function collapseCurrentTab() {
  const prefix = activeTab.value;
  const next = new Set();
  for (const p of expandedPaths.value) {
    if (p !== prefix && !p.startsWith(prefix + ".") && !p.startsWith(prefix + "[")) {
      next.add(p);
    }
  }
  next.add(prefix);
  expandedPaths.value = next;
}

function refreshHistory() {
  historyStore.fetchHistory("", socketStore.currentBaseUrl);
}
</script>

<template>
  <div class="master-overlaydata-preview">
    <div class="toolbar">
      <button type="button" :class="{ active: activeTab === 'state' }" @click="activeTab = 'state'">
        state
      </button>
      <button type="button" :class="{ active: activeTab === 'live' }" @click="activeTab = 'live'">
        live ({{ liveStore.ipcState }})
      </button>
      <button
        type="button"
        :class="{ active: activeTab === 'history' }"
        @click="activeTab = 'history'"
      >
        history ({{ Object.keys(historyStore.history || {}).length }})
      </button>

      <span class="spacer"></span>

      <template v-if="activeTab === 'live'">
        <button type="button" :class="{ frozen: liveFrozen }" @click="toggleFreeze()">
          {{ liveFrozen ? "Resume Live" : "Freeze Live" }}
        </button>
        <button v-if="liveFrozen" type="button" @click="refreshFrozenSnapshot()">
          Capture Snapshot
        </button>
      </template>

      <button v-if="activeTab === 'history'" type="button" @click="refreshHistory()">
        Refresh /api/history
      </button>

      <button type="button" @click="collapseCurrentTab()">Collapse</button>
    </div>

    <div class="wrapper">
      <JsonTree
        :name="activeTab"
        :value="currentData"
        :path="activeTab"
        :expanded-paths="expandedPaths"
        @toggle="togglePath"
      />
    </div>
  </div>
</template>

<style scoped>
.master-overlaydata-preview {
  margin: 12px 16px;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
}

.toolbar button.active {
  font-weight: bold;
  outline: 2px solid #0047a0;
}

.toolbar button.frozen {
  background-color: #ffe8e8;
  border-color: #cd2e3a;
  color: #cd2e3a;
  font-weight: bold;
}

.spacer {
  flex-grow: 1;
}

.wrapper {
  border: solid gray 1px;
  padding: 10px;
  max-height: 520px;
  overflow-y: auto;
  background-color: #fafafa;
}
</style>
