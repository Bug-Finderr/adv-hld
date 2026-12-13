<script setup lang="ts">
// A frame from the lecture whiteboard. Click opens it full size; Esc or a click outside closes it.
import { ref } from 'vue'
import { withBase } from 'vitepress'

defineProps<{ src: string; at: string; caption: string }>()
const dlg = ref<HTMLDialogElement>()
// closedby="any" handles outside clicks where supported; this covers browsers without it.
const outside = (e: MouseEvent) => e.target === dlg.value && dlg.value?.close()
</script>

<template>
  <figure class="board">
    <button type="button" class="board-open" @click="dlg?.showModal()">
      <img :src="withBase(src)" :alt="caption" loading="lazy" />
      <span class="board-zoom">Open full size</span>
    </button>
    <figcaption><span class="board-at">Board · {{ at }}</span> {{ caption }}</figcaption>
    <dialog ref="dlg" class="board-dialog" closedby="any" :aria-label="caption" @click="outside">
      <img :src="withBase(src)" :alt="caption" />
      <form method="dialog"><button class="board-close">Close</button></form>
    </dialog>
  </figure>
</template>
