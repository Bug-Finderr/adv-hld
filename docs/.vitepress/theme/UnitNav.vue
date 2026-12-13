<script setup lang="ts">
import { withBase } from 'vitepress'
import type { Session, Unit } from '../sessions.data'
import Cubes from './Cubes.vue'

defineProps<{ session: Session; unit: Unit | null }>()
</script>

<template>
  <div class="unit-nav">
    <a class="unit-nav-session" :href="withBase(session.url)">
      <span class="unit-nav-n">Session {{ session.n }}</span>
      <span class="unit-nav-title">{{ session.title }}</span>
    </a>
    <template v-if="unit">
      <Cubes :units="session.units" :current="unit.id" links />
      <span class="unit-nav-pos">Unit {{ unit.n }} of {{ session.units.length }} · {{ unit.minutes }} min</span>
    </template>
  </div>
</template>
