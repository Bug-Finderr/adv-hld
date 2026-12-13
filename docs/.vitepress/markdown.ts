import type MarkdownIt from 'markdown-it'
import container from 'markdown-it-container'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function block(md: MarkdownIt, name: string, open: (info: string) => string, close: string) {
  md.use(container, name, {
    render(tokens: any[], idx: number) {
      const t = tokens[idx]
      return t.nesting === 1 ? open(t.info.trim().slice(name.length).trim()) : close
    },
  })
}

// A strip shows what a structure holds, one labelled row per state, as plain HTML so it needs no script.
//   [hash map] menu:42 | menu:7 | menu:9      chips; `|` gap, `<->` linked both ways, `->` points to
//   [after] *menu:9 <-> menu:42 <-> ~menu:7    `*` lit, `~` faded, `!` removed
//   > hit on menu:9 moves it to the front     a note under the strip
function strip(src: string) {
  const chip = (raw: string): string => {
    const group = raw.match(/^\{([^}]*)\}\s*(.*)$/)
    if (group) return `<span class="strip-group">${esc(group[1])}</span>${group[2] ? chip(group[2]) : ''}`
    const mark = raw[0]
    const cls = mark === '*' ? ' hot' : mark === '~' ? ' ghost' : mark === '!' ? ' gone' : ''
    return `<span class="chip${cls}">${esc(cls ? raw.slice(1) : raw)}</span>`
  }
  const rows = src.trim().split('\n').map((line) => {
    line = line.trim()
    if (line.startsWith('>')) return `<p class="strip-note">${esc(line.slice(1).trim())}</p>`
    const m = line.match(/^\[([^\]]*)\]\s*(.*)$/)
    const [label, items] = m ? [m[1], m[2]] : ['', line]
    const parts = items.split(/\s+(<->|->|\|)\s+/).map((p) =>
      p === '<->' ? '<span class="strip-link" aria-label="linked both ways">↔</span>' : p === '->' ? '<span class="strip-link" aria-label="points to">→</span>' : p === '|' ? '' : chip(p),
    )
    return `<div class="strip-row">${label ? `<span class="strip-label">${esc(label)}</span>` : ''}<span class="strip-items">${parts.join('')}</span></div>`
  })
  return `<div class="strip">${rows.join('')}</div>\n`
}

export function markdownPlugins(md: MarkdownIt) {
  // A beat is one text block with the figure that explains it, laid out side by side on wide screens.
  // `fig` closes the text column and opens the figure; the trailing div keeps the beat's two closes balanced.
  block(md, 'beat', () => '<div class="beat"><div class="beat-text">\n', '</div></div>\n')
  block(md, 'fig', (cap) => `</div><figure class="beat-fig${cap ? '' : ' bare'}">${cap ? `<figcaption>${esc(cap)}</figcaption>` : ''}\n`, '</figure><div class="beat-rest">\n')

  block(md, 'predict', () => '<aside class="predict"><p class="predict-label">Predict first</p>\n', '</aside>\n')
  block(md, 'note', (t) => `<aside class="note"><p class="note-title">${esc(t || 'Note')}</p>\n`, '</aside>\n')
  block(md, 'check', (q) => `<details class="check"><summary><span class="check-label">Check yourself</span><span class="check-q">${md.renderInline(q)}</span></summary><div class="check-a">\n`, '</div></details>\n')
  block(md, 'fold', (info) => {
    const [title, chips = ''] = info.split('|').map((s) => s.trim())
    const chipHtml = chips ? `<span class="fold-chips">${chips.split(',').map((c) => `<span>${esc(c.trim())}</span>`).join('')}</span>` : ''
    return `<details class="fold"><summary><span class="fold-title">${md.renderInline(title)}</span>${chipHtml}</summary><div class="fold-body">\n`
  }, '</div></details>\n')

  // Sequence and Mermaid fences become client components; the code travels URI-encoded so Vue never parses it.
  const fence = md.renderer.rules.fence!
  md.renderer.rules.fence = (tokens, idx, opts, env, self) => {
    const t = tokens[idx]
    const lang = t.info.trim().split(/\s+/)[0]
    if (lang === 'seq') return `<Seq code="${encodeURIComponent(t.content)}" />\n`
    if (lang === 'mermaid') return `<Diagram code="${encodeURIComponent(t.content)}" />\n`
    if (lang === 'strip') return strip(t.content)
    return fence(tokens, idx, opts, env, self)
  }
}
