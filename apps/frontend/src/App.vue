<script setup>
import { RouterView } from "vue-router";
import { useSocketStore } from "@/stores/socket";

const socketStore = useSocketStore();
socketStore.bindEvents();
socketStore.connect();
</script>

<template>
  <RouterView />
</template>

<style scoped>
RouterView {
  margin: 0;
  padding: 0;
}
</style>
