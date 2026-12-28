<script setup>
import { ref, computed, onMounted, onUnmounted } from "vue";
import { useMatchStore } from "@/stores/match";
import { useSocketStore } from "@/stores/socket";
import { secondsToMMSS, toISOStringTimezoneOffset } from "@/assets/utils";
import HmsSelection from "./HmsSelection.vue";

const matchStore = useMatchStore();
const socketStore = useSocketStore();

const secondsLeft = ref(0);
const durationSelection = ref([0, 0, 0]);
const deadlineSelection = ref([0, 0, 0]);

let timerId = null;

const timeLeftString = computed(() => {
  return (secondsLeft.value < 0 ? "-" : "") + secondsToMMSS(secondsLeft.value);
});

function setValue(type) {
  let target = new Date();
  const durationMs =
    1000 *
    (durationSelection.value[2] +
      60 * (durationSelection.value[1] + 60 * durationSelection.value[0]));
  switch (type) {
    case "duration":
      target = new Date(new Date().getTime() + durationMs);
      break;
    case "deadline":
      target.setHours(deadlineSelection.value[0]);
      target.setMinutes(deadlineSelection.value[1]);
      target.setSeconds(deadlineSelection.value[2]);
      break;
  }
  // SEND EVENT TO BACKEND
  socketStore.sendControlEvent("scheduleUpdate", target.toISOString());
  alert("Timer updated to " + toISOStringTimezoneOffset(target));
}

function resetValue(type) {
  const curr = new Date();
  switch (type) {
    case "duration":
      durationSelection.value = [0, 0, 0];
      break;
    case "deadline":
      deadlineSelection.value = [curr.getHours(), curr.getMinutes(), curr.getSeconds()];
      break;
  }
}

onMounted(() => {
  timerId = setInterval(() => {
    secondsLeft.value = (new Date(matchStore.schedule) - new Date()) / 1000;
  }, 100);

  resetValue("deadline");
});

onUnmounted(() => {
  if (timerId !== null) {
    clearInterval(timerId);
    timerId = null;
  }
});
</script>

<template>
  <div class="master-timerset-control">
    <table class="wrapper">
      <tbody>
        <tr>
          <td colspan="2">
            <div>Current Time</div>
            <div class="mono">{{ toISOStringTimezoneOffset(new Date()) }}</div>
          </td>
        </tr>
        <tr>
          <td colspan="2">
            <div>Current Timer</div>
            <div class="mono">{{ toISOStringTimezoneOffset(matchStore.schedule) }}</div>
          </td>
        </tr>
        <tr>
          <td colspan="2">
            <div>Time Left</div>
            <div class="mono">{{ timeLeftString }}</div>
          </td>
        </tr>
        <tr>
          <td>
            <div>Set by Duration</div>
            <HmsSelection class="hms" v-model="durationSelection"></HmsSelection>
            <!-- <div>{{ durationSelection }}</div> -->
            <button @click="resetValue('duration')">Reset</button>
            <button @click="setValue('duration')" class="control-trigger">S E T</button>
          </td>
          <td>
            <div>Set by Deadline</div>
            <HmsSelection class="hms" v-model="deadlineSelection"></HmsSelection>
            <!-- <div>{{ deadlineSelection }}</div> -->
            <button @click="resetValue('deadline')">Reset</button>
            <button @click="setValue('deadline')" class="control-trigger">S E T</button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.master-timerset-control {
  display: flex;
}

table,
th,
td {
  border: 2px solid gray;
  border-collapse: collapse;
  text-align: center;
}

table {
  margin: 8px;
}

td {
  padding: 4px;
}

.hms {
  margin: 8px;
}
</style>
