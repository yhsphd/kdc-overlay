<script setup>
import { computed, onMounted, onUnmounted, ref } from "vue";

const props = defineProps({
  speed: { type: Number, default: 20 },
  wait: { type: Number, default: 5000 },
});

const masterRef = ref();
const contentRef = ref();
const fadeLeft = ref(false);
const fadeRight = ref(false);
const instantFade = ref(false);
let timerId = null;
let rafId = null;

const calcLenDiff = () => {
  if (!masterRef.value || !contentRef.value) return 0;
  return contentRef.value.clientWidth - masterRef.value.clientWidth;
};
const lenDiff = ref();
const scrollDuration = computed(() => lenDiff.value / props.speed);

const scroll = () => {
  if (!contentRef.value || lenDiff.value <= 0) return;

  instantFade.value = false;
  fadeLeft.value = true;
  fadeRight.value = true;
  contentRef.value.style.transform = `translateX(-${lenDiff.value}px)`;
  contentRef.value.style.transitionDuration = scrollDuration.value + "s";

  timerId = setTimeout(() => {
    if (!contentRef.value) return;
    fadeRight.value = false;

    timerId = setTimeout(() => {
      if (!contentRef.value) return;
      instantFade.value = true;
      fadeLeft.value = false;
      fadeRight.value = true;
      contentRef.value.style.transitionDuration = "0s";
      contentRef.value.style.transform = "translateX(0)";
      timerId = setTimeout(scroll, props.wait);
    }, props.wait);
  }, scrollDuration.value * 1000);
};

onMounted(() => {
  lenDiff.value = calcLenDiff();
  if (lenDiff.value > 0) {
    fadeRight.value = true;
    rafId = requestAnimationFrame(() => {
      rafId = null;
      scroll();
    });
  }
});

onUnmounted(() => {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  if (timerId !== null) {
    clearTimeout(timerId);
    timerId = null;
  }
});
</script>

<template>
  <div
    class="master-overflow-text"
    :class="{
      'fade-left': fadeLeft,
      'fade-right': fadeRight,
      'instant-fade': instantFade,
    }"
    ref="masterRef"
  >
    <div class="content" ref="contentRef">
      <slot></slot>
    </div>
  </div>
</template>

<style>
@property --overflow-fade-left {
  syntax: "<color>";
  inherits: false;
  initial-value: black;
}

@property --overflow-fade-right {
  syntax: "<color>";
  inherits: false;
  initial-value: black;
}
</style>

<style scoped>
.master-overflow-text {
  --overflow-fade-size: min(1em, 15%);
  --overflow-fade-left: black;
  --overflow-fade-right: black;
  position: relative;
  overflow: hidden;
  -webkit-mask-image: linear-gradient(
    to right,
    var(--overflow-fade-left) 0,
    black var(--overflow-fade-size),
    black calc(100% - var(--overflow-fade-size)),
    var(--overflow-fade-right) 100%
  );
  mask-image: linear-gradient(
    to right,
    var(--overflow-fade-left) 0,
    black var(--overflow-fade-size),
    black calc(100% - var(--overflow-fade-size)),
    var(--overflow-fade-right) 100%
  );
  transition:
    --overflow-fade-left 250ms ease,
    --overflow-fade-right 250ms ease;
}

.master-overflow-text.fade-left {
  --overflow-fade-left: transparent;
}

.master-overflow-text.fade-right {
  --overflow-fade-right: transparent;
}

.master-overflow-text.instant-fade {
  transition: none;
}

.content {
  position: relative;
  white-space: nowrap;
  width: max-content;
  transform: translateX(0); /* move element with this property */
  transition-property: transform;
  transition-timing-function: linear;
  transition-duration: 1s; /* move element with this property */
}
</style>
