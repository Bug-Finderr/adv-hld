// House-style check for session units. Usage: bun run lint [docs/sessions/<folder> ...]
// Errors break a house rule; warnings need a look. Exit code 1 if any error.
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join, basename } from 'node:path'
import { ACTORS } from '../docs/.vitepress/theme/actors.ts'

const root = join(import.meta.dir, '..')
const sessionsDir = join(root, 'docs/sessions')
const folders = process.argv.slice(2).map((p) => basename(p.replace(/[\\/]+$/, '')))
const targets = folders.length ? folders : readdirSync(sessionsDir)

// One name per role across the whole site. Labels outside these patterns are errors.
const DEFAULT_LABELS = new Set(Object.values(ACTORS).map((a) => a.label))
const ALLOWED_LABEL = [
  /^(App|Shard|Replica|Follower|Peer|Node|Edge|Worker|Phone|User|Browser|CDN|Router|Laptop|NAT|Shard router|Home router|Orders|Partner|Sensor|Resolver|Root server|Authoritative server) \d$/,
  /^Backend [ABC]$/,
  /^[a-z]{2}-[a-z]+-\d$/, // an AWS region code, where the region itself is the actor
  /^(Users|Origin|Shard router|Leader|Follower|Signalling server|STUN server|TURN server|SFU|Encoder|Player|Packager|Upload service|Metadata DB|Flush job|Refresh job|Primary|Standby|Client|Router|Laptop|Home router|Resolver|Root server|TLD server|Authoritative server|Domain owner|Registrar|Registry|Push service|Coordinator|Sidebar store|TV|Creator|Origin shield|Warm-up job|QoS routing manager|ALB|Primary ALB|Secondary ALB|NLB|L7 proxy|Route 53|API gateway|Rate counter|Firewall|Load generator)$/,
]
const BANNED_LABEL = /^(Balancer|LB|App|Backend|API|Job|Server \d|DB|Cache server)$/

let errors = 0
let warnings = 0
const labelsByIcon = new Map<string, Set<string>>()

function report(kind: 'error' | 'warn', file: string, msg: string) {
  kind === 'error' ? errors++ : warnings++
  console.log(`${kind === 'error' ? 'ERROR' : 'warn '} ${file}: ${msg}`)
}

function parseActors(line: string): { id: string; label?: string; icon?: string }[] {
  const body = line.replace(/^actors:\s*\[/, '').replace(/\]\s*$/, '')
  const out: { id: string; label?: string; icon?: string }[] = []
  for (const m of body.matchAll(/\{([^}]*)\}|([A-Za-z0-9_]+)/g)) {
    if (m[2]) { out.push({ id: m[2] }); continue }
    const get = (k: string) => m[1].match(new RegExp(`${k}:\\s*"?([^",]+)"?`))?.[1]?.trim()
    out.push({ id: get('id') ?? '?', label: get('label'), icon: get('icon') })
  }
  return out
}

for (const folder of targets) {
  const dir = join(sessionsDir, folder)
  if (!existsSync(dir)) { report('error', folder, 'no such session folder'); continue }
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.md')).sort()) {
    const file = `${folder}/${name}`
    const src = readFileSync(join(dir, name), 'utf8')
    const isUnit = /^\d\d-/.test(name)
    const fm = src.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? ''
    const prose = src.replace(/^---\n[\s\S]*?\n---/, '').replace(/^(```|~~~)[\s\S]*?^\1/gm, '')

    if (src.includes('—')) report('error', file, 'em dash')
    if (/–/.test(prose)) report('warn', file, 'en dash in prose; write "to"')
    for (const m of prose.matchAll(/\bSessions? \d+\b/g)) report('error', file, `"${m[0]}": refer to sessions by title and link`)
    if (/bite ?buddy/i.test(src)) report('warn', file, 'Bitebuddy: the class never used it; prefer the class\'s examples or a real product')
    for (const m of prose.matchAll(/\bthe lecture\b(?!r)/gi)) report('warn', file, `"${m[0]}": say "the lecturer" for their words, "the class" for the session`)
    for (const m of src.matchAll(/<Board src="([^"]+)"/g))
      if (!existsSync(join(root, 'docs/public', m[1]))) report('error', file, `missing board image ${m[1]}`)

    if (!isUnit) continue
    const title = fm.match(/^title:\s*"?(.*?)"?\s*$/m)?.[1] ?? ''
    if (!title) report('error', file, 'no title')
    else {
      if (!title.endsWith('?')) report('error', file, `title is not a question: "${title}"`)
      if ((title.match(/\?/g) ?? []).length > 1 || /[.:]\s/.test(title)) report('error', file, `title should be one question with no setup sentence: "${title}"`)
      if (title.length > 64) report('warn', file, `title is ${title.length} chars; aim for 64 or fewer`)
    }
    if (/^minutes:/m.test(fm)) report('error', file, 'minutes is computed; remove it')

    const actorLine = fm.match(/^actors:.*$/m)?.[0]
    if (!actorLine) report('warn', file, 'no actors: the unit gets no lifeline rail')
    else {
      const actors = parseActors(actorLine)
      if (actors.length > 6) report('error', file, `${actors.length} actors; at most 6`)
      for (const a of actors) {
        const base = ACTORS[a.icon ?? a.id] ?? ACTORS[a.id]
        if (!base && !a.icon) report('error', file, `actor "${a.id}" has no known icon`)
        const label = a.label ?? base?.label ?? a.id
        const icon = a.icon ?? base?.icon ?? '?'
        if (!labelsByIcon.has(icon)) labelsByIcon.set(icon, new Set())
        labelsByIcon.get(icon)!.add(label)
        if (BANNED_LABEL.test(label) || (/^Router( \d)?$/.test(label) && icon !== 'router')) report('error', file, `actor label "${label}": use a house name (ALLOWED_LABEL above)`)
        else if (!DEFAULT_LABELS.has(label) && !ALLOWED_LABEL.some((r) => r.test(label)))
          report('warn', file, `actor label "${label}" is not a house name; add it to ALLOWED_LABEL if it is a new role`)
      }
    }

    const quotes = prose.split('\n').filter((l) => /^> /.test(l)).length
    if (quotes !== 1) report('error', file, `${quotes} key-line blockquotes; exactly 1`)
    const checks = (src.match(/^::: check/gm) ?? []).length
    if (checks < 2 || checks > 3) report('error', file, `${checks} checks; 2 or 3`)
    if (checks === 2) report('warn', file, '2 checks; most units have 3')
    if (!/^::: predict/m.test(src)) report('warn', file, 'no predict block')
    const h2 = (prose.match(/^## /gm) ?? []).length
    if (h2 < 3 || h2 > 7) report('warn', file, `${h2} h2 headings; most units have 3 to 7`)
    if (/^# /m.test(prose)) report('error', file, 'h1 in body; the title comes from frontmatter')
    for (const m of src.matchAll(/^::: fold\s*(.*)$/gm)) if (!m[1].trim()) report('error', file, 'fold without a title')
    // A link inside a check question nests a link in the summary button (axe: nested-interactive).
    for (const m of src.matchAll(/^::: check .*\]\(/gm)) report('error', file, 'link in a check question; move it to the answer')
  }
}

if (!folders.length || folders.length > 1) {
  console.log('\nActor labels by icon (one name per role):')
  for (const [icon, labels] of [...labelsByIcon].sort()) console.log(`  ${icon}: ${[...labels].sort().join(', ')}`)
}
console.log(`\n${errors} errors, ${warnings} warnings`)
process.exit(errors ? 1 : 0)
