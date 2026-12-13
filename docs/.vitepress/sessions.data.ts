import { createContentLoader } from 'vitepress'

export interface Unit {
  id: string
  n: number
  title: string
  minutes: number
  url: string
}

export interface Session {
  slug: string
  n: number
  title: string
  date: string
  part: string
  summary: string
  cancelled: boolean
  url: string
  units: Unit[]
  extras: { title: string; url: string; order: number }[]
}

declare const data: Session[]
export { data }

// Minutes for the core path of a unit: what a first read goes through. Fold bodies and check
// answers are optional depth, and diagrams, markup and link targets are not read as words.
// 200 words a minute suits study reading. Computed so it never drifts from the text.
function readingMinutes(src: string) {
  let skip = false
  const kept: string[] = []
  for (const line of src.replace(/^---[\s\S]*?\n---/, '').replace(/```[\s\S]*?```/g, '').split('\n')) {
    if (skip) {
      if (/^:::\s*$/.test(line)) skip = false
      continue
    }
    const open = line.match(/^:::\s*(fold|check)\b\s*(.*)$/)
    if (open) {
      skip = true
      if (open[1] === 'check') kept.push(open[2]) // the question is read; the answer is opened on demand
      continue
    }
    kept.push(line)
  }
  const prose = kept.join('\n').replace(/<[^>]+>/g, ' ').replace(/\]\([^)]*\)/g, ']').replace(/^:{3,}\s*\w*/gm, '')
  return Math.max(2, Math.round(prose.split(/\s+/).filter((w) => /\w/.test(w)).length / 200))
}

// Sessions are whatever folders exist under docs/sessions/, numbered by date, so a rescheduled or
// added class needs no edits outside its own folder. A cancelled class keeps a folder with only
// index.md, so the numbers match the class's own count.
export default createContentLoader('sessions/**/*.md', {
  includeSrc: true,
  transform(pages): Session[] {
    const bySlug = new Map<string, Session>()
    const get = (slug: string) => {
      if (!bySlug.has(slug)) bySlug.set(slug, { slug, n: 0, title: slug, date: '', part: 'app', summary: '', cancelled: false, url: '', units: [], extras: [] })
      return bySlug.get(slug)!
    }
    for (const p of pages) {
      const m = p.url.match(/^\/sessions\/([^/]+)\/(.*)$/)
      if (!m) continue
      const [, slug, rest] = m
      const s = get(slug)
      const fm = p.frontmatter
      if (rest === '' || rest === 'index') {
        // An unquoted YAML date arrives as a Date object.
        const date = fm.date instanceof Date ? fm.date.toISOString() : String(fm.date ?? '')
        Object.assign(s, { title: fm.title, date: date.slice(0, 10), part: fm.part ?? 'app', summary: fm.summary ?? '', cancelled: !!fm.cancelled, url: p.url })
      } else if (/^\d\d-/.test(rest)) {
        s.units.push({ id: `${slug}/${rest}`, n: 0, title: fm.title, minutes: readingMinutes(p.src ?? ''), url: p.url })
      } else {
        s.extras.push({ title: fm.title, url: p.url, order: fm.order ?? 99 })
      }
    }
    const sessions = [...bySlug.values()].filter((s) => s.url).sort((a, b) => a.date.localeCompare(b.date))
    sessions.forEach((s, i) => {
      s.n = i + 1
      s.units.sort((a, b) => a.url.localeCompare(b.url)).forEach((u, j) => (u.n = j + 1))
      s.extras.sort((a, b) => a.order - b.order)
    })
    return sessions
  },
})
