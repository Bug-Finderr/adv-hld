<script setup lang="ts">
import { computed } from 'vue'
import { withBase } from 'vitepress'
import type { Session } from '../sessions.data'
import { progress } from './progress'
import Cubes from './Cubes.vue'
import { slug } from './slug'

const props = defineProps<{ session: Session; part: 'head' | 'units' }>()
const date = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
const total = computed(() => props.session.units.reduce((m, u) => m + u.minutes, 0))
// The first unit not yet done; null once the whole session is done.
const next = computed(() => props.session.units.find((u) => !progress.done[u.id]) ?? null)
const started = computed(() => props.session.units.some((u) => progress.done[u.id]))
</script>

<template>
  <header v-if="part === 'head'" class="session-head">
    <img class="session-part" :src="withBase(`/parts/${session.part}.webp`)" alt="" width="120" height="120" />
    <div>
      <p class="session-kicker">Session {{ session.n }} · {{ date(session.date) }} · {{ session.cancelled ? 'Cancelled' : `${session.units.length} units, about ${total} min` }}</p>
      <h1 :id="slug(session.title)">{{ session.title }}</h1>
      <p v-if="session.summary" class="session-summary">{{ session.summary }}</p>
      <div class="session-go">
        <a v-if="next" class="continue" :href="withBase(next.url)">{{ started ? `Continue: unit ${next.n}` : 'Start with unit 1' }}</a>
        <Cubes v-if="session.units.length" :units="session.units" :size="22" />
      </div>
    </div>
  </header>
  <section v-else-if="session.units.length || session.extras.length" class="session-units" aria-labelledby="units-h">
    <h2 id="units-h">Units</h2>
    <ol class="unit-list">
      <li v-for="u in session.units" :key="u.id" :class="{ done: progress.done[u.id] }">
        <a :href="withBase(u.url)">
          <span class="unit-list-n">{{ u.n }}</span>
          <span class="unit-list-title">{{ u.title }}</span>
          <span class="unit-list-meta">{{ progress.done[u.id] ? 'Done' : `${u.minutes} min` }}</span>
        </a>
      </li>
    </ol>
    <template v-if="session.extras.length">
      <h2>Practice</h2>
      <ul class="extra-list">
        <li v-for="x in session.extras" :key="x.url"><a :href="withBase(x.url)">{{ x.title }}</a></li>
      </ul>
    </template>
  </section>
</template>
