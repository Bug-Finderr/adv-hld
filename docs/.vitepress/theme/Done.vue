<script setup lang="ts">
// Per-reader progress tick. Stored only in this browser; a blocked storage just means no memory.
import { onMounted, ref } from 'vue'

const props = defineProps<{ id: string }>()
const key = `adv-hld:done:${props.id}`
const done = ref(false)

onMounted(() => {
  try { done.value = localStorage.getItem(key) === '1' } catch {}
})

function toggle() {
  done.value = !done.value
  try { done.value ? localStorage.setItem(key, '1') : localStorage.removeItem(key) } catch {}
}
</script>

<template>
  <button class="done" :class="{ on: done }" type="button" :aria-pressed="done" @click="toggle">
    <span class="tick" aria-hidden="true">{{ done ? '✓' : '' }}</span>
    {{ done ? 'Done' : 'Mark section done' }}
  </button>
</template>

<style scoped>
.done {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 12px;
  margin: 8px 0 24px;
  border-radius: 8px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-2);
  font-size: 14px;
  cursor: pointer;
}
.done.on {
  border-color: transparent;
  background: var(--vp-c-green-soft);
  color: var(--vp-c-green-1);
}
.tick {
  display: inline-grid;
  place-items: center;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 1.5px solid currentColor;
  font-size: 11px;
}
@media (pointer: coarse) {
  .done { min-height: 44px; }
}
</style>
