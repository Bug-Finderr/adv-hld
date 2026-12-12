---
title: Start here
description: Reading notes for every Advanced High Level Design session, built for reading in short bursts.
outline: false
---

# Advanced HLD, read not watched

Every session of the course as short, visual reading units instead of 3-hour recordings. Each unit is one real problem, takes 5 to 8 minutes, and ends with a quick self-check and a Done button, so you can stop anywhere and pick up later.

<Continue />

## How to use this

1. **New to servers and databases?** Spend 15 minutes on [Basics you need first](./basics). Everything else builds on it.
2. **Pick one unit, not one session.** Each `##` heading inside a session is a standalone stopping point.
3. **Answer "Predict first" before reading on.** Guessing wrong and then reading the answer is what makes it stick.
4. **Open the Check yourself answers only after you've tried.** If you can explain it out loud, tap Done.
5. **Before an exam or interview,** read each session's cheat sheet, then the [interview bank](./interview-bank).

## The running example

Every session uses one app to motivate its problems: **Bitebuddy**, a food delivery app with customers, restaurants, delivery partners, payments and live order tracking. As the course goes on, Bitebuddy grows from one server to a global system, and each session solves the next thing that breaks.

## Course map

```mermaid
flowchart LR
  B["Basics"] --> N["1. Networks"]
  N --> A["2. Application layer"]
  A --> H2["4. WebRTC, scaling, hashing"]
  H2 --> C["5. Caching and sharding"]
  C --> H3["6. Replication, CAP, quorums"]
  H3 --> CS["7. Case study: streaming"]
  CS --> LB["8. Load balancing"]
  LB --> SD["9. Sharding and transactions"]
  SD --> DC["10. Consensus"]
  DC --> D1["11-12. Large-scale data"]
  D1 --> MS["13. Microservices"]
```

## Sessions

<script setup>
import { lectures } from './.vitepress/lectures'
</script>

<div class="session-list">
  <a v-for="l in lectures" :key="l.n" :href="'.' + l.link" class="session-row">
    <span class="n">{{ l.n }}</span>
    <span class="t">{{ l.title }}</span>
    <span class="d">{{ l.date }}</span>
    <span class="s" :class="{ up: !l.held || l.noRecording }">{{ l.noRecording ? 'Cancelled' : l.held ? 'Notes ready' : 'Upcoming' }}</span>
  </a>
</div>

<style scoped>
.session-list { display: grid; gap: 6px; margin-top: 12px; }
.session-row {
  display: grid;
  grid-template-columns: 28px 1fr auto auto;
  gap: 12px;
  align-items: center;
  padding: 10px 14px;
  border-radius: 10px;
  background: var(--vp-c-bg-soft);
  text-decoration: none !important;
  color: var(--vp-c-text-1) !important;
}
.session-row:hover { background: var(--vp-c-default-soft); }
.n { color: var(--vp-c-text-3); font-variant-numeric: tabular-nums; }
.t { font-weight: 500; }
.d { color: var(--vp-c-text-2); font-size: 14px; }
.s { font-size: 12px; padding: 2px 8px; border-radius: 6px; background: var(--vp-c-green-soft); color: var(--vp-c-green-1); }
.s.up { background: var(--vp-c-default-soft); color: var(--vp-c-text-2); }
@media (max-width: 520px) {
  .session-row { grid-template-columns: 24px 1fr auto; }
  .d { display: none; }
}
</style>
