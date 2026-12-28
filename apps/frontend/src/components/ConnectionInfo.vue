<script setup>
import { computed } from "vue";
import { useSocketStore } from "@/stores/socket";

const socketStore = useSocketStore();

const currentUri = computed(() => {
  const res = socketStore.getURI();
  return res ? res : "";
});

const connected = computed(() => socketStore.connected);
</script>

<template>
  <div class="master-connection-info">
    Currently {{ connected ? "connected to: " + currentUri : "disconnected" }}
  </div>
</template>

<style scoped></style>
