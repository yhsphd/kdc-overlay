/**
 * 지정된 페이지 키 목록을 각 주기(ms)에 따라 순환하는 Vue Composable
 * - 컴포넌트 언마운트 시 `setTimeout`을 자동 해제해 백그라운드 타이머 누수를 방지 (#21, #22)
 */

import { computed, onUnmounted, ref } from "vue";

export function usePageSwitcher(activePages, intervals) {
  const pages = ref(activePages);
  const durations = ref(intervals);
  const currPageInd = ref(0);
  const currPage = computed(() => pages.value[currPageInd.value]);

  let timerId = null;

  function stop() {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  }

  function scheduleNext() {
    stop();
    const delay = durations.value[currPageInd.value] ?? durations.value[0] ?? 10000;
    timerId = setTimeout(() => {
      advancePage();
    }, delay);
  }

  function init() {
    scheduleNext();
  }

  function advancePage() {
    if (!pages.value.length) return;
    currPageInd.value = (currPageInd.value + 1) % pages.value.length;
    scheduleNext();
  }

  onUnmounted(() => {
    stop();
  });

  return {
    currPageInd,
    currPage,
    init,
    advancePage,
    stop,
  };
}
