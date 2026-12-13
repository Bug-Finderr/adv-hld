<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useData, withBase } from 'vitepress'
import { data as sessions } from '../sessions.data'
import { progress } from './progress'
import Cubes from './Cubes.vue'
import { slug } from './slug'

const { frontmatter } = useData()
const siteTitle = computed(() => frontmatter.value.title as string)

type S = (typeof sessions)[number]
const all = sessions.flatMap((s) => s.units.map((u) => ({ s, u })))
const doneCount = computed(() => all.filter(({ u }) => progress.done[u.id]).length)

// Continue where the reader stopped: that unit if unfinished, else the next unfinished one after it,
// else the first unfinished one anywhere.
const next = computed(() => {
  const at = all.findIndex(({ u }) => u.id === progress.last)
  const open = (i: number) => !progress.done[all[i].u.id]
  if (at >= 0 && open(at)) return { ...all[at], resume: true }
  const after = all.findIndex(({ u }, i) => i > at && !progress.done[u.id])
  const first = after >= 0 ? after : all.findIndex(({ u }) => !progress.done[u.id])
  return first >= 0 ? { ...all[first], resume: at >= 0 } : null
})

const doneIn = (s: S) => s.units.filter((u) => progress.done[u.id]).length
const state = (s: S) => {
  if (s.cancelled) return 'cancelled'
  const d = doneIn(s)
  if (d === s.units.length) return 'done'
  if (s.slug === next.value?.s.slug) return 'current'
  return d ? 'started' : 'unread'
}
// On narrow screens the band scrolls sideways; keep the current session in view.
const band = ref<HTMLOListElement>()
watch(
  () => next.value?.s.slug,
  async () => {
    await nextTick()
    const el = band.value
    const cur = el?.querySelector<HTMLElement>('li.current')
    if (!el || !cur || el.scrollWidth <= el.clientWidth) return
    el.scrollLeft += cur.getBoundingClientRect().left - el.getBoundingClientRect().left - (el.clientWidth - cur.offsetWidth) / 2
  },
  { immediate: true },
)

const date = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
</script>

<template>
  <section class="board-home">
    <h1 :id="slug(siteTitle)" class="sr-only">{{ siteTitle }}</h1>

    <ol ref="band" class="band" aria-label="Sessions">
      <li v-for="s in sessions" :key="s.slug" :class="state(s)">
        <a :href="withBase(s.url)" :aria-label="`Session ${s.n}: ${s.title}, ${s.cancelled ? 'cancelled' : `${doneIn(s)} of ${s.units.length} units done`}`">
          <span class="band-n">{{ s.n }}</span>
          <span v-if="s.cancelled" class="band-ghost" />
          <img v-else :src="withBase(`/parts/${s.part}.webp`)" alt="" width="104" height="104" />
        </a>
      </li>
    </ol>

    <div v-if="next" class="board-next">
      <div>
        <p class="board-kicker">Session {{ next.s.n }}: {{ next.s.title }}, unit {{ next.u.n }} of {{ next.s.units.length }}</p>
        <p class="board-next-title">{{ next.u.title }}</p>
      </div>
      <a class="continue" :href="withBase(next.u.url)">{{ next.resume || doneCount ? 'Continue' : 'Start reading' }}</a>
    </div>

    <div class="board-grid">
      <div class="status-table" role="table" aria-label="Sessions and progress">
        <div class="status-row status-headrow" role="row">
          <span role="columnheader">#</span>
          <span role="columnheader">Session</span>
          <span role="columnheader">Class</span>
          <span role="columnheader">Units</span>
        </div>
        <a v-for="s in sessions" :key="s.slug" class="status-row" :class="state(s)" role="row" :href="withBase(s.url)">
          <span role="cell" class="status-n">{{ s.n }}</span>
          <span role="cell" class="status-title">{{ s.title }}</span>
          <span role="cell" class="status-date">{{ date(s.date) }}</span>
          <span role="cell" class="status-units"><span v-if="s.cancelled" class="status-cancelled">Cancelled</span><Cubes v-else :units="s.units" /></span>
        </a>
      </div>

      <aside class="board-side">
        <p class="board-total">{{ doneCount }} of {{ all.length }} units done. Progress stays in this browser.</p>
        <nav class="board-more" aria-label="Reference">
          <a :href="withBase('/basics')"><strong>Basics</strong><span>The networking and web ideas every session leans on.</span></a>
          <a :href="withBase('/glossary')"><strong>Glossary</strong><span>Every term from the classes, in one line each.</span></a>
          <a :href="withBase('/interview-bank')"><strong>Interview bank</strong><span>Questions you should be able to answer out loud.</span></a>
        </nav>
      </aside>
    </div>
  </section>
</template>
