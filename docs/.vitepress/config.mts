import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitepress'
import { markdownPlugins } from './markdown'

export default defineConfig({
  lang: 'en-US',
  title: 'Advanced HLD, read not watched',
  description: 'Reading notes for every Advanced High Level Design session.',
  // Served from https://bug-finderr.github.io/adv-hld/; assets break without this prefix.
  base: '/adv-hld/',
  cleanUrls: true,
  lastUpdated: true,
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/adv-hld/favicon.svg' }],
    ['meta', { name: 'color-scheme', content: 'light dark' }],
  ],
  // The default GitHub themes draw comments below 4.5:1 contrast on our code background.
  markdown: { config: markdownPlugins, theme: { light: 'github-light-high-contrast', dark: 'github-dark-high-contrast' } },
  transformPageData(page) {
    const fm = page.frontmatter
    // Pages under sessions/<slug>/ use the full-width page layout; the theme draws their chrome.
    const m = page.relativePath.match(/^sessions\/[^/]+\/(.+)\.md$/)
    if (m) {
      fm.layout ??= 'page'
      fm.pageClass ??= m[1] === 'index' ? 'is-session' : /^\d\d-/.test(m[1]) ? 'is-unit' : 'is-extra'
    } else if (fm.home) {
      fm.layout ??= 'page'
      fm.pageClass ??= 'is-home'
    }
  },
  vite: {
    resolve: {
      alias: [{ find: /^.*\/VPPage\.vue$/, replacement: fileURLToPath(new URL('./theme/VPPage.vue', import.meta.url)) }],
    },
  },
  themeConfig: {
    nav: [
      { text: 'Sessions', link: '/' },
      { text: 'Basics', link: '/basics' },
      { text: 'Glossary', link: '/glossary' },
      { text: 'Interview bank', link: '/interview-bank' },
    ],
    outline: { level: [2, 2], label: 'On this page' },
    search: {
      provider: 'local',
      options: {
        // Unit and session titles live in frontmatter (the theme draws the h1), and search drops text before the
        // first heading; prepend the title so titles and opening paragraphs are indexed.
        _render(src, env, md) {
          const html = md.render(src, env)
          if (env.frontmatter?.search === false) return ''
          return env.frontmatter?.title && !html.includes('<h1') ? md.render(`# ${env.frontmatter.title}`) + html : html
        },
      },
    },
    docFooter: { prev: 'Previous', next: 'Next' },
  },
})
