<script setup lang="ts">
import DefaultTheme from 'vitepress/theme'
import { computed, onMounted, watch } from 'vue'
import { useData, withBase } from 'vitepress'
import { data as sessions } from '../sessions.data'
import { initProgress, setLast } from './progress'
import UnitHead from './UnitHead.vue'
import UnitFoot from './UnitFoot.vue'
import UnitNav from './UnitNav.vue'
import SessionPage from './SessionPage.vue'
import HomeBoard from './HomeBoard.vue'

const { page, frontmatter } = useData()

// Which session and unit this page is, read from its path: sessions/<slug>/<NN-unit>.md
const here = computed(() => {
  const m = page.value.relativePath.match(/^sessions\/([^/]+)\/(.+)\.md$/)
  if (!m) return null
  const session = sessions.find((s) => s.slug === m[1])
  if (!session) return null
  const unit = session.units.find((u) => u.id === `${m[1]}/${m[2]}`) ?? null
  return { session, unit, isIndex: m[2] === 'index' }
})

const remember = () => here.value?.unit && setLast(here.value.unit.id)
onMounted(() => {
  initProgress()
  remember()
})
watch(here, remember)
</script>

<template>
  <DefaultTheme.Layout>
    <template #nav-bar-content-before>
      <UnitNav v-if="here" :session="here.session" :unit="here.unit" />
    </template>
    <template #page-top>
      <HomeBoard v-if="frontmatter.home" />
      <UnitHead v-else-if="here?.unit" :session="here.session" :unit="here.unit" />
      <SessionPage v-else-if="here?.isIndex" :session="here.session" part="head" />
      <p v-else-if="here" class="extra-back"><a :href="withBase(here.session.url)">Session {{ here.session.n }} · {{ here.session.title }}</a></p>
    </template>
    <template #page-bottom>
      <UnitFoot v-if="here?.unit" :session="here.session" :unit="here.unit" />
      <SessionPage v-else-if="here?.isIndex" :session="here.session" part="units" />
    </template>
  </DefaultTheme.Layout>
</template>
