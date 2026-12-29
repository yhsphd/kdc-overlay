<script setup>
import { onMounted, onUnmounted, ref } from "vue";
import LogoComponent from "@/components/LogoComponent.vue";

const words = ["WATCHING", "PLAYING", "ATTENDING", "SUPPORTING", "STAFFING"];
const ind = ref(0);

const liftRef = ref();

const height = ref();
const hold = 1500;
const swipe = 500;

let swipeTimer = null;
let holdTimer = null;

const cycle = () => {
  swipeTimer = setTimeout(() => {
    if (!liftRef.value) return;
    liftRef.value.style.transitionDuration = swipe + "ms";
    liftRef.value.style.transform = "translateY(-50%)";
    holdTimer = setTimeout(() => {
      if (!liftRef.value) return;
      liftRef.value.style.transitionDuration = "0ms";
      ind.value = ind.value == words.length - 1 ? 0 : ind.value + 1;
      liftRef.value.style.transform = "translateY(0)";
      cycle();
    }, hold);
  }, swipe);
};

onMounted(() => {
  height.value = liftRef.value?.clientHeight;
  cycle();
});

onUnmounted(() => {
  clearTimeout(swipeTimer);
  clearTimeout(holdTimer);
});
</script>

<template>
  <div class="master-outro-scene scene">
    <LogoComponent class="logo absolute-center-horizontal" type="year"></LogoComponent>
    <!--TODO: Ability to change text from control panel -->
    <div class="header absolute-center">See you tomorrow!</div>
    <LogoComponent class="sponsor absolute-center-horizontal" type="sponsor"></LogoComponent>

    <div class="wrapper absolute-center">
      <div class="line">THANKS FOR</div>
      <div class="line">
        <div class="lift" ref="liftRef">
          <div>{{ words[ind] }}</div>
          <div>{{ words[(ind + 1) % words.length] }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.master-outro-scene {
  position: absolute;
  color: white;
  font-family: "Novecento";
}

.logo {
  top: 92px;
  height: 56px;
}

.header {
  top: 228px;
  font-family: "theJamsil", "Noto Sans KR";
  font-size: 64px;
  font-weight: 800;
  letter-spacing: 8px;
}

.sponsor {
  position: absolute;
  width: 400px;
  top: 900px;
}

.wrapper {
  top: 560px;
  width: 100%;
  text-align: center;
}

.wrapper * {
  font-weight: 800;
  font-size: 200px;
  letter-spacing: 24px;
}

.line {
  position: relative;
  margin: 36px 0 36px 0;
  width: 100%;
  height: 200px;
  line-height: 200px;
  overflow: hidden;
}

.lift {
  width: 100%;
  text-align: center;
  transform: translateY(0);
  transition-property: transform;
}
</style>
