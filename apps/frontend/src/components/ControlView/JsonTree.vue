<!--
  경로 문자열(`Set<string>`) 기반 경량 재귀 JSON 트리 뷰어
  - 펼침 상태를 컴포넌트 내부 로컬 상태가 아닌 루트 `expandedPaths` Set으로 관리하여,
    30Hz `live` 스냅샷처럼 배열·객체 참조가 매 틱 통째로 교체되어도 펼침 상태가 초기화되지 않음
-->
<script setup>
import { computed } from "vue";

defineOptions({ name: "JsonTree" });

const props = defineProps({
  name: { type: [String, Number], default: "" },
  value: { default: null },
  path: { type: String, required: true },
  expandedPaths: { type: Object, required: true },
});

const emit = defineEmits(["toggle"]);

const isArray = computed(() => Array.isArray(props.value));
const isObject = computed(
  () => props.value !== null && typeof props.value === "object" && !isArray.value
);
const isExpandable = computed(() => isArray.value || isObject.value);

const entries = computed(() => {
  if (isArray.value) {
    return props.value.map((val, idx) => ({
      key: idx,
      val,
      childPath: `${props.path}[${idx}]`,
    }));
  }
  if (isObject.value) {
    return Object.keys(props.value).map((key) => ({
      key,
      val: props.value[key],
      childPath: `${props.path}.${key}`,
    }));
  }
  return [];
});

const isExpanded = computed(() => props.expandedPaths.has(props.path));

const primitiveClass = computed(() => {
  if (props.value === null || props.value === undefined) return "jt-null";
  switch (typeof props.value) {
    case "string":
      return "jt-string";
    case "number":
      return "jt-number";
    case "boolean":
      return "jt-boolean";
    default:
      return "jt-other";
  }
});

const formattedPrimitive = computed(() => {
  if (props.value === null) return "null";
  if (props.value === undefined) return "undefined";
  if (typeof props.value === "string") return JSON.stringify(props.value);
  return String(props.value);
});
</script>

<template>
  <div class="jt-node">
    <div v-if="isExpandable" class="jt-line">
      <button type="button" class="jt-toggle" @click="emit('toggle', path)">
        {{ isExpanded ? "▾" : "▸" }}
      </button>
      <span v-if="name !== ''" class="jt-key">{{ name }}: </span>
      <span class="jt-bracket">{{ isArray ? "[" : "{" }}</span>
      <span v-if="!isExpanded" class="jt-summary" @click="emit('toggle', path)">
        {{ isArray ? `${entries.length} items` : `${entries.length} keys` }}
      </span>
      <span v-if="!isExpanded" class="jt-bracket">{{ isArray ? "]" : "}" }}</span>
    </div>

    <div v-else class="jt-line jt-leaf">
      <span v-if="name !== ''" class="jt-key">{{ name }}: </span>
      <span :class="primitiveClass">{{ formattedPrimitive }}</span>
    </div>

    <div v-if="isExpandable && isExpanded" class="jt-children">
      <JsonTree
        v-for="item in entries"
        :key="item.childPath"
        :name="item.key"
        :value="item.val"
        :path="item.childPath"
        :expanded-paths="expandedPaths"
        @toggle="emit('toggle', $event)"
      />
      <div class="jt-line">
        <span class="jt-bracket">{{ isArray ? "]" : "}" }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.jt-node {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 13px;
  line-height: 1.45;
  color: #222;
}

.jt-line {
  white-space: pre-wrap;
  word-break: break-all;
}

.jt-leaf {
  padding-left: 16px;
}

.jt-children {
  padding-left: 18px;
  border-left: 1px dotted #d0d0d0;
  margin-left: 6px;
}

.jt-toggle {
  display: inline-block;
  width: 16px;
  padding: 0;
  border: none;
  background: transparent;
  cursor: pointer;
  color: #555;
  font-size: 12px;
  text-align: left;
}

.jt-key {
  color: #0b5394;
  font-weight: 600;
}

.jt-bracket {
  color: #666;
}

.jt-summary {
  color: #888;
  font-style: italic;
  cursor: pointer;
  margin: 0 4px;
}

.jt-string {
  color: #137333;
}

.jt-number {
  color: #c5221f;
}

.jt-boolean {
  color: #7627bb;
}

.jt-null {
  color: #80868b;
}
</style>
