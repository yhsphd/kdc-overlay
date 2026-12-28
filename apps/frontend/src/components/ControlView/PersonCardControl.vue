<script setup>
import { ref, computed } from "vue";
import { useMatchStore } from "@/stores/match";
import { useSocketStore } from "@/stores/socket";
import RangeDropdown from "../RangeDropdown.vue";

const matchStore = useMatchStore();
const socketStore = useSocketStore();

const defaultDuration = 5;
const duration = ref(defaultDuration);
const count = ref(1);
const people = computed(() => matchStore.csl?.people || []);
const selected = ref([0, 0, 0]);

function reset() {
  duration.value = defaultDuration;
  count.value = 1;
  for (let i = 0; i < selected.value.length; i++) {
    selected.value[i] = 0;
  }
}

function sendTrigger() {
  socketStore.sendControlEvent("showPersonCards", {
    duration: duration.value,
    people: selected.value
      .slice(0, count.value)
      .map((x) => people.value[x])
      .filter(Boolean),
  });
}
</script>

<template>
  <div class="master-personcard-control">
    <div class="horizontal-box control">
      <div>Count:</div>
      <RangeDropdown class="numInput" v-model="count" range="4"></RangeDropdown>
      <div class="vertical-divider"></div>
      <div>Duration (s):</div>
      <input class="numInput" type="number" v-model="duration" />
      <div class="vertical-divider"></div>
      <button @click="reset()">Reset</button>
      <button @click="sendTrigger()" class="control-trigger">S H O W</button>
    </div>
    <table class="stage">
      <tbody>
        <tr>
          <td class="stageElement" v-for="(personI, i) in selected.slice(0, count)" :key="i">
            <img class="pfp" :src="people?.[personI]?.pfp" />
            <table class="attributes">
              <tbody>
                <tr v-for="(attr, label) in people?.[personI]" :key="label">
                  <td>{{ label }}</td>
                  <td>
                    <a v-if="label === 'pfp'" :href="attr">{{ attr }}</a>
                    <a
                      v-else-if="label === 'uid' && attr !== '-1'"
                      :href="'https://osu.ppy.sh/u/' + attr"
                    >
                      {{ attr }}
                    </a>
                    <div v-else :href="attr">{{ attr }}</div>
                  </td>
                </tr>
              </tbody>
            </table>
            <div>
              <select v-model="selected[i]">
                <option v-for="(person, j) in people" :key="j" :value="j">
                  {{ j + " - " + person.nick }}
                </option>
              </select>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
table,
th,
td {
  border-collapse: collapse;
  border: solid gray 2px;
}

th {
  font-size: 8pt;
}

.control {
  align-items: center;
}

.control > * {
  margin: 4px;
}

.control > .vertical-divider {
  height: 24px;
  width: 2px;
  margin: 0 16px 0 16px;
  background-color: gray;
}

.numInput {
  width: 40px;
}

.stage {
  margin: 8px;
}

.stageElement {
  max-width: 200px;
  overflow: hidden;
}

.pfp {
  width: 200px;
}
</style>
