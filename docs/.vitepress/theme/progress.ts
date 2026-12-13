import { reactive } from 'vue'

// Per-reader progress, kept only in this browser. Blocked storage just means nothing is remembered.
const KEY = 'adv-hld:progress'
const LAST = 'adv-hld:last-unit'

export const progress = reactive<{ done: Record<string, true>; last: string; ready: boolean }>({ done: {}, last: '', ready: false })

function load() {
  try {
    progress.done = JSON.parse(localStorage.getItem(KEY) || '{}')
    progress.last = localStorage.getItem(LAST) || ''
  } catch {}
  progress.ready = true
}

// Called once the app has mounted. Loading earlier would make the first client render differ from
// the prerendered HTML, and Vue keeps the server's classes on mismatch, so the wrong row stays lit.
export function initProgress() {
  if (progress.ready) return
  load()
  // Another tab ticking a unit updates this one too.
  addEventListener('storage', (e) => (e.key === KEY || e.key === LAST) && load())
}

export function setDone(id: string, on: boolean) {
  on ? (progress.done[id] = true) : delete progress.done[id]
  try { localStorage.setItem(KEY, JSON.stringify(progress.done)) } catch {}
}

export function setLast(id: string) {
  progress.last = id
  try { localStorage.setItem(LAST, id) } catch {}
}
