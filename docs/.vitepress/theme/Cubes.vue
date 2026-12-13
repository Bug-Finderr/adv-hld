<script setup lang="ts">
// One small cube per unit: filled when done, ringed when it is the page you are on.
import { computed } from 'vue'
import { withBase } from 'vitepress'
import type { Unit } from '../sessions.data'
import { progress } from './progress'

const props = defineProps<{ units: Unit[]; current?: string; size?: number; links?: boolean }>()
const done = computed(() => props.units.filter((u) => progress.done[u.id]).length)
</script>

<template>
  <span class="cubes" :style="{ '--cube': (size ?? 18) + 'px' }">
    <component
      :is="links ? 'a' : 'span'"
      v-for="u in units"
      :key="u.id"
      class="cube"
      :class="{ done: progress.done[u.id], current: u.id === current }"
      :href="links ? withBase(u.url) : undefined"
      :title="`${u.n}. ${u.title}`"
      :aria-current="u.id === current ? 'page' : undefined"
    >
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path class="top" d="M10 2 L18 6 L10 10 L2 6 Z" />
        <path class="left" d="M2 6 L10 10 L10 18 L2 14 Z" />
        <path class="right" d="M18 6 L10 10 L10 18 L18 14 Z" />
      </svg>
      <span class="sr-only">{{ u.n }}. {{ u.title }}{{ progress.done[u.id] ? ', done' : '' }}</span>
    </component>
    <span class="cubes-count">{{ done }} of {{ units.length }} done</span>
  </span>
</template>
