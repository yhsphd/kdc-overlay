<script setup>
import { computed, ref } from "vue";
import { useMatchStore } from "@/stores/match";
import { useSocketStore } from "@/stores/socket";

const matchStore = useMatchStore();
const socketStore = useSocketStore();

const currentTitle = computed(() => matchStore.streamTitle);
const stagedTitle = ref("");

function change() {
  // SEND EVENT TO BACKEND
  socketStore.sendControlEvent("titleUpdate", stagedTitle.value);
  alert("Stream title changed to " + stagedTitle.value);
}
</script>

<template>
  <div class="master-titleset-control">
    <div class="control">Current title: {{ currentTitle }}</div>
    <div class="horizontal-box control">
      <div>Change Stream Title:</div>
      <div style="width: 8px"></div>
      <input v-model="stagedTitle" @keyup.enter="change()" />
      <button @click="change()">Change</button>
    </div>
  </div>
</template>

<style scoped>
.control {
  margin: 16px;
}

input {
  width: 400px;
}
</style>
