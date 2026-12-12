<script setup lang="ts">
// "Continue" link to the last session page this browser opened. Hidden until there is one.
import { onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
import { lectures } from '../lectures'

const last = ref<(typeof lectures)[number] | null>(null)

onMounted(() => {
  try {
    const path = localStorage.getItem('adv-hld:last')
    last.value = lectures.find((l) => l.link === path) ?? null
  } catch {}
})
</script>

<template>
  <a v-if="last" class="continue" :href="withBase(last.link)">
    <span class="label">Continue where you stopped</span>
    <span class="title">Session {{ last.n }}: {{ last.title }}</span>
  </a>
</template>

<style scoped>
.continue {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 16px 0 24px;
  padding: 14px 18px;
  border-radius: 12px;
  background: var(--vp-c-brand-soft);
  text-decoration: none !important;
}
.label {
  font-size: 13px;
  color: var(--vp-c-text-2);
}
.title {
  font-size: 17px;
  font-weight: 600;
  color: var(--vp-c-brand-1);
}
</style>
