<script setup>
import { computed } from "vue";

const props = defineProps({
  data: Array,
});

const safeData = computed(() => {
  if (props.data.length < 2) {
    return [
      [0, 0],
      [1, 1],
    ];
  } else {
    return props.data;
  }
});

// REVIEW(csl-2027) [#16 | CRITICAL | bug | scope:csl] `minX/maxX/minY/maxY` 비반응형 상수 + 0-span viewBox 위험 (2025 현장 비활성화 기능)
//   현상: `props.data`가 변경되어도 setup 1회만 계산되어 그래프 스케일이 갱신되지 않으며, `maxX === minX` 또는 `maxY === minY`일 때 SVG viewBox 크기가 0이 됨
//   제안: `minX/maxX/minY/maxY`를 모두 `computed`로 전환하고, `width = Math.max(maxX - minX, 1)`, `height = Math.max(maxY - minY, 1)` 0-span 가드 추가
// Get min and max values for scaling
const minX = Math.min(...safeData.value.map((d) => d[0]));
const maxX = Math.max(...safeData.value.map((d) => d[0]));
const minY = Math.min(...safeData.value.map((d) => d[1]));
const maxY = Math.max(...safeData.value.map((d) => d[1]));
const yZero = computed(() => maxY);

const scaleddata = computed(() => safeData.value.map(([x, y]) => [x - minX, maxY - y]));

const generateFilledPath = (condition) => {
  const points = scaleddata.value.map(([x, y]) => `${x},${condition(y) ? y : yZero.value}`);
  return `M ${points.join(" ")} L ${points[points.length - 1].split(",")[0]},${yZero.value} Z`;
};

const positivePath = computed(() => generateFilledPath((y) => y < yZero.value));
const negativePath = computed(() => generateFilledPath((y) => y > yZero.value));
</script>

<template>
  <div class="master-scorediff-graph">
    <svg :viewBox="`0 0 ${maxX - minX} ${maxY - minY}`" preserveAspectRatio="none">
      <!-- Draw the baseline -->
      <line
        :x1="0"
        :y1="yZero"
        :x2="maxX - minX"
        :y2="yZero"
        stroke="white"
        :stroke-width="(maxY - minY) * 0.02"
      />

      <!-- Render positive and negative areas -->
      <path :d="positivePath" fill="var(--csl-red)" opacity="0.8" stroke="none" />
      <path :d="negativePath" fill="var(--csl-blue)" opacity="0.8" stroke="none" />
    </svg>
  </div>
</template>

<style scoped>
svg {
  width: 100%;
  height: 100%;
}
</style>
