<script setup lang="ts">
// A frame from the lecture whiteboard, with the moment it appeared in the recording.
import { withBase } from 'vitepress'

defineProps<{ src: string; at: string; caption: string }>()
</script>

<template>
  <figure class="board">
    <a :href="withBase(src)" target="_blank" rel="noopener">
      <img :src="withBase(src)" :alt="caption" loading="lazy" />
    </a>
    <figcaption>
      <span class="at">Board · {{ at }}</span>
      {{ caption }}
    </figcaption>
  </figure>
</template>

<style scoped>
.board {
  margin: 20px 0;
}
.board img {
  width: 100%;
  border-radius: 10px;
  border: 1px solid var(--vp-c-divider);
  background: #000;
}
.board figcaption {
  margin-top: 8px;
  font-size: 14px;
  color: var(--vp-c-text-2);
}
.at {
  margin-right: 8px;
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--vp-c-default-soft);
  font-variant-numeric: tabular-nums;
  font-size: 12px;
}
</style>
