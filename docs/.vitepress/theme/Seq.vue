<script setup lang="ts">
// A slice of the unit's sequence diagram, drawn on the same lanes as the unit's heads.
// Syntax, one step per line:
//   a -> b: label      request          a --> b: label    reply (dashed)
//   a -x b: label      message lost     a -> a: label     work inside a
//   note a: text       ok a: text       bad a: text       (tags on a lane; "a,b" spans two)
//   gap                extra space      actors: a b c     (first line only: overrides the page's heads)
import { computed, onBeforeUnmount, onMounted, ref, useId } from 'vue'
import { useData } from 'vitepress'
import { resolveActors } from './actors'

const props = defineProps<{ code: string }>()
const { frontmatter } = useData()
const head = `seq-head-${useId()}`

const lines = computed(() => decodeURIComponent(props.code).split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')))
// A slice with its own `actors:` line, or on a page without heads, draws its own lanes and labels.
const ownLine = computed(() => lines.value[0]?.startsWith('actors:') ?? false)
const own = computed(() => ownLine.value || !frontmatter.value.actors?.length)
const actors = computed(() => resolveActors(ownLine.value ? lines.value[0].slice(7).trim().split(/[\s,]+/) : frontmatter.value.actors))
const actorIds = computed(() => actors.value.map((a) => a.id))

type Step =
  | { kind: 'msg'; from: number; to: number; label: string; style: 'req' | 'rep' | 'lost' }
  | { kind: 'tag'; at: number[]; label: string; tone: 'note' | 'ok' | 'bad' }
  | { kind: 'gap' }

const steps = computed<Step[]>(() => {
  const idx = (name: string) => actorIds.value.indexOf(name.trim())
  const out: Step[] = []
  for (const l of lines.value) {
    if (l.startsWith('actors:')) continue
    if (l === 'gap') { out.push({ kind: 'gap' }); continue }
    let m = l.match(/^(note|ok|bad)\s+([\w,\s-]+):\s*(.*)$/)
    if (m) { out.push({ kind: 'tag', tone: m[1] as any, at: m[2].split(',').map(idx).filter((i) => i >= 0), label: m[3] }); continue }
    m = l.match(/^([\w-]+)\s*(-->|-x|->)\s*([\w-]+)\s*:?\s*(.*)$/)
    if (m) {
      const from = idx(m[1]), to = idx(m[3])
      if (from >= 0 && to >= 0) out.push({ kind: 'msg', from, to, label: m[4], style: m[2] === '-->' ? 'rep' : m[2] === '-x' ? 'lost' : 'req' })
    }
  }
  return out
})

const root = ref<HTMLElement>()
const width = ref(560)
let ro: ResizeObserver | undefined
onMounted(() => {
  ro = new ResizeObserver(([e]) => (width.value = Math.max(200, Math.round(e.contentRect.width))))
  ro.observe(root.value!)
})
onBeforeUnmount(() => ro?.disconnect())

const ROW = 46
const n = computed(() => Math.max(1, actorIds.value.length))
const laneX = (i: number) => ((i + 0.5) * width.value) / n.value
const side = (i: number) => (i < (n.value - 1) / 2 || n.value === 1 ? 1 : -1)
// Centred text is nudged inward so labels on edge lanes stay inside a narrow (phone) slice.
// Widths are estimates for the mono font: 8.6px a character at 14px, 7.9px at 13px plus the tag's padding.
const fit = (x: number, w: number) => Math.min(Math.max(x, w / 2 + 2), width.value - w / 2 - 2)
// A label wider than the room it has breaks once, at the space nearest its middle.
const wrap = (label: string, room: number, ch = 8.6) => {
  if (label.length * ch <= room) return [label]
  const spaces = [...label.matchAll(/ /g)].map((m) => m.index!)
  if (!spaces.length) return [label]
  const at = spaces.reduce((a, b) => (Math.abs(b - label.length / 2) < Math.abs(a - label.length / 2) ? b : a))
  return [label.slice(0, at), label.slice(at + 1)]
}
const msgLines = (s: { label: string }) => wrap(s.label, width.value - 8)
const labelX = (s: { from: number; to: number; label: string }) =>
  fit((laneX(s.from) + laneX(s.to)) / 2, Math.max(...msgLines(s).map((l) => l.length)) * 8.6)
const loopLines = (s: { from: number; label: string }) =>
  wrap(s.label, side(s.from) > 0 ? width.value - laneX(s.from) - 40 : laneX(s.from) - 40)
const tagLines = (s: { label: string }) => wrap(s.label, width.value - 28, 7.9)
const tagBox = (s: { at: number[]; label: string }) => {
  const xs = s.at.map(laneX)
  const tw = Math.max(...tagLines(s).map((l) => l.length)) * 7.9 + 24
  // The box hugs the tag and stays inside the slice: a wider invisible box would widen the page on small phones.
  const w = Math.min(tw + 8, width.value)
  return { x: fit((Math.max(...xs) + Math.min(...xs)) / 2, w), w, extra: (tagLines(s).length - 1) * 16 }
}

// What a screen reader hears: the steps in words, with the actors' names instead of their ids.
const spoken = computed(() => {
  const name = (i: number) => actors.value[i]?.label ?? ''
  return steps.value
    .map((s) => {
      if (s.kind === 'gap') return ''
      if (s.kind === 'tag') return `${s.at.map(name).join(' and ')}${s.tone === 'bad' ? ', problem' : ''}: ${s.label}`
      if (s.from === s.to) return `${name(s.from)}: ${s.label}`
      return `${name(s.from)} to ${name(s.to)}${s.style === 'rep' ? ', reply' : ''}: ${s.label}${s.style === 'lost' ? ' (lost)' : ''}`
    })
    .filter(Boolean)
    .join('. ')
})

const rows = computed(() => {
  let y = 14
  return steps.value.map((s) => {
    const top = y
    y += s.kind === 'gap' ? ROW / 2 : s.kind === 'msg' && s.from === s.to ? ROW + 8 : ROW
    return { s, y: top }
  })
})
const height = computed(() => (rows.value.at(-1)?.y ?? 0) + ROW + 4)
</script>

<template>
  <div ref="root" class="seq" :class="{ own }" role="img" :aria-label="spoken">
    <div class="seq-heads" :style="{ '--lanes': n }" aria-hidden="true"><span v-for="a in actors" :key="a.id">{{ a.label }}</span></div>
    <svg :width="width" :height="height" :viewBox="`0 0 ${width} ${height}`" aria-hidden="true">
      <defs>
        <marker :id="head" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" class="seq-head" />
        </marker>
      </defs>
      <line v-for="(a, i) in actors" :key="'l' + i" :class="['seq-lane', { focus: !own && a.id === frontmatter.focus }]" :x1="laneX(i)" :x2="laneX(i)" y1="0" :y2="height" />
      <g v-for="({ s, y }, k) in rows" :key="k">
        <template v-if="s.kind === 'msg' && s.from !== s.to">
          <!-- A lost message stops short with a cross and no arrowhead, so the two never overlap. -->
          <line :class="['seq-msg', s.style]" :x1="laneX(s.from)" :x2="laneX(s.to) + (s.to > s.from ? -1 : 1) * (s.style === 'lost' ? 26 : 3)" :y1="y + 30" :y2="y + 30" :marker-end="s.style === 'lost' ? undefined : `url(#${head})`" />
          <text class="seq-label" :y="y + 22 - (msgLines(s).length - 1) * 16" text-anchor="middle">
            <tspan v-for="(l, j) in msgLines(s)" :key="j" :x="labelX(s)" :dy="j ? 16 : 0">{{ l }}</tspan>
          </text>
          <text v-if="s.style === 'lost'" class="seq-x" :x="laneX(s.to) + (s.to > s.from ? -16 : 16)" :y="y + 35" text-anchor="middle">✕</text>
        </template>
        <template v-else-if="s.kind === 'msg'">
          <!-- Loops on the right half of the slice turn left so their label stays inside it. -->
          <path :class="['seq-msg', s.style]" :d="`M ${laneX(s.from)} ${y + 18} h ${side(s.from) * 30} v 22 h ${side(s.from) * -27}`" fill="none" :marker-end="`url(#${head})`" />
          <text class="seq-label" :y="y + 34 - (loopLines(s).length - 1) * 8" :text-anchor="side(s.from) > 0 ? 'start' : 'end'">
            <tspan v-for="(l, j) in loopLines(s)" :key="j" :x="laneX(s.from) + side(s.from) * 38" :dy="j ? 16 : 0">{{ l }}</tspan>
          </text>
        </template>
        <template v-else-if="s.kind === 'tag' && s.at.length">
          <!-- Unclipped, so a width estimate that runs short never cuts the tag's border. -->
          <foreignObject :x="tagBox(s).x - tagBox(s).w / 2" :y="y + 12 - tagBox(s).extra / 2" :width="tagBox(s).w" :height="30 + tagBox(s).extra" style="overflow: visible">
            <div class="seq-tag-wrap">
              <span :class="['seq-tag', s.tone]"><template v-for="(l, j) in tagLines(s)" :key="j"><br v-if="j" />{{ l }}</template></span>
            </div>
          </foreignObject>
        </template>
      </g>
    </svg>
  </div>
</template>
