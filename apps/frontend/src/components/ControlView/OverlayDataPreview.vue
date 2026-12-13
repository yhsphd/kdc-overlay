<script setup>
import { useOverlayDataStore } from "@/stores/socket";
import { JsonViewer } from "vue3-json-viewer";
import "vue3-json-viewer/dist/vue3-json-viewer.css";

const state = useOverlayDataStore();
</script>

<template>
  <div class="master-overlaydata-preview">
    <div class="wrapper">
      <JsonViewer :value="state.data"></JsonViewer>
    </div>
  </div>
</template>

<style scoped>
.wrapper {
  border: solid gray 1px;
  overflow-y: scroll;
}
</style>
