<script setup lang="ts">
// Mermaid figures, drawn in the theme's own colours.
// Labels clipped inside boxes when Mermaid measured text before the web font loaded, so render only after it has.
import { onBeforeUnmount, onMounted, ref, useId } from 'vue'

const props = defineProps<{ code: string }>()
const host = ref<HTMLElement>()
const id = `mmd-${useId()}`.replace(/[^\w-]/g, '')
let observer: MutationObserver | undefined

const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

async function draw() {
  const { default: mermaid } = await import('mermaid')
  // fonts.ready alone resolves before the mono face is ever requested, so ask for it by name.
  await Promise.all([document.fonts.load('500 14px "JetBrains Mono Variable"'), document.fonts.ready])
  const dark = document.documentElement.classList.contains('dark')
  mermaid.initialize({
    startOnLoad: false,
    theme: 'base',
    fontFamily: token('--hld-font-mono'),
    flowchart: { htmlLabels: true, padding: 14, nodeSpacing: 36, rankSpacing: 48, curve: 'basis' },
    sequence: { mirrorActors: false, actorMargin: 48 },
    themeVariables: {
      darkMode: dark,
      fontFamily: token('--hld-font-mono'),
      fontSize: '14px',
      background: token('--hld-surface'),
      primaryColor: token('--hld-raised'),
      primaryBorderColor: token('--hld-edge'),
      primaryTextColor: token('--hld-text'),
      secondaryColor: token('--hld-surface'),
      tertiaryColor: token('--hld-surface'),
      lineColor: token('--hld-cyan'),
      textColor: token('--hld-text'),
      clusterBkg: token('--hld-surface'),
      clusterBorder: token('--hld-line'),
      edgeLabelBackground: token('--hld-surface'),
      noteBkgColor: token('--hld-raised'),
      noteTextColor: token('--hld-text'),
      noteBorderColor: token('--hld-cyan'),
      actorBkg: token('--hld-raised'),
      actorBorder: token('--hld-edge'),
      actorTextColor: token('--hld-text'),
      signalColor: token('--hld-cyan'),
      signalTextColor: token('--hld-text'),
      labelBoxBkgColor: token('--hld-raised'),
      labelTextColor: token('--hld-text'),
    },
  })
  try {
    const { svg } = await mermaid.render(`${id}-${dark ? 'd' : 'l'}`, decodeURIComponent(props.code))
    if (host.value) host.value.innerHTML = svg
  } catch (e) {
    if (host.value) host.value.textContent = 'This diagram failed to draw.'
    console.error(e)
  }
}

onMounted(() => {
  draw()
  // VitePress flips the `dark` class on <html> when the theme changes.
  let dark = document.documentElement.classList.contains('dark')
  observer = new MutationObserver(() => {
    const now = document.documentElement.classList.contains('dark')
    if (now !== dark) (dark = now), draw()
  })
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <!-- No role="img": that would hide the drawn labels, which are the diagram's only text. -->
  <div ref="host" class="diagram"><span class="diagram-wait">Drawing the diagram</span></div>
</template>
