<script setup lang="ts">
import { computed } from 'vue'
import { withBase } from 'vitepress'
import type { Session, Unit } from '../sessions.data'
import { progress, setDone } from './progress'

const props = defineProps<{ session: Session; unit: Unit }>()
const done = computed(() => !!progress.done[props.unit.id])
const next = computed(() => props.session.units[props.unit.n] ?? null)
const prev = computed(() => props.session.units[props.unit.n - 2] ?? null)
</script>

<template>
  <footer class="unit-foot">
    <div class="unit-done">
      <button type="button" class="done-btn" :class="{ on: done }" :aria-pressed="done" @click="setDone(unit.id, !done)">
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5 L8.5 15 L16 5.5" /></svg>
        {{ done ? 'Done' : 'Mark unit done' }}
      </button>
      <p class="unit-done-hint">{{ done ? 'Saved in this browser. Tap again to undo.' : 'Tap when you could explain this to a friend.' }}</p>
    </div>
    <nav class="unit-pager" aria-label="Units">
      <a v-if="prev" class="next-link prev" :href="withBase(prev.url)"><span>Previous</span>{{ prev.title }}</a>
      <a v-if="next" class="next-link next" :href="withBase(next.url)"><span>Next · Unit {{ next.n }}</span>{{ next.title }}</a>
      <a v-else class="next-link next" :href="withBase(session.url)"><span>End of session {{ session.n }}</span>Back to the session: drills and cheat sheet</a>
    </nav>
  </footer>
</template>
