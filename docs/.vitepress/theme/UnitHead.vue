<script setup lang="ts">
import { computed } from 'vue'
import { useData, withBase } from 'vitepress'
import type { Session, Unit } from '../sessions.data'
import { resolveActors } from './actors'
import Cubes from './Cubes.vue'
import { slug } from './slug'

defineProps<{ session: Session; unit: Unit }>()
const { frontmatter } = useData()
const actors = computed(() => resolveActors(frontmatter.value.actors))
// The part this unit is about gets a solid, lit lifeline.
const focus = computed(() => frontmatter.value.focus as string | undefined)
</script>

<template>
  <header class="unit-title">
    <p class="unit-kicker">
      <a :href="withBase(session.url)">Session {{ session.n }} · {{ session.title }}</a>
      <span>Unit {{ unit.n }} of {{ session.units.length }} · {{ unit.minutes }} min</span>
    </p>
    <!-- Touch screens get plain cubes (24px links fail touch-size checks); laptops below the bar strip get links. -->
    <Cubes class="unit-title-cubes cubes-touch" :units="session.units" :current="unit.id" />
    <Cubes class="unit-title-cubes cubes-pointer" :units="session.units" :current="unit.id" links />
    <h1 :id="slug(unit.title)">{{ unit.title }}</h1>
  </header>
  <div v-if="actors.length" class="unit-rail" :style="{ '--lanes': actors.length }" aria-hidden="true">
    <span v-for="(a, i) in actors" :key="a.id" class="lane" :class="{ focus: a.id === focus }" :style="{ '--i': i }" />
    <div class="unit-heads">
      <div v-for="a in actors" :key="a.id" class="head" :class="{ focus: a.id === focus }">
        <img :src="withBase(`/parts/${a.icon}.webp`)" alt="" width="64" height="64" />
        <span>{{ a.label }}</span>
      </div>
    </div>
  </div>
</template>
