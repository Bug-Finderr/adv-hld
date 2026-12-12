import { withMermaid } from 'vitepress-plugin-mermaid'
import { lectures } from './lectures'

export default withMermaid({
  lang: 'en-US',
  title: 'Advanced HLD, read not watched',
  description: 'Reading notes for every Advanced High Level Design session.',
  // Served from https://bug-finderr.github.io/adv-hld/; assets break without this prefix.
  base: '/adv-hld/',
  cleanUrls: true,
  head: [['link', { rel: 'icon', type: 'image/svg+xml', href: '/adv-hld/favicon.svg' }]],
  lastUpdated: true,
  themeConfig: {
    nav: [
      { text: 'Start here', link: '/' },
      { text: 'Sessions', link: lectures[0].link },
      { text: 'Glossary', link: '/glossary' },
      { text: 'Interview bank', link: '/interview-bank' },
    ],
    sidebar: [
      { text: 'Start', items: [
        { text: 'Start here', link: '/' },
        { text: 'Basics you need first', link: '/basics' },
        { text: 'Glossary', link: '/glossary' },
        { text: 'Interview bank', link: '/interview-bank' },
      ] },
      { text: 'Sessions', items: lectures.map((l) => ({
        text: `${l.n}. ${l.title}${l.noRecording ? ' (cancelled)' : l.held ? '' : ' (upcoming)'}`,
        link: l.link,
      })) },
    ],
    outline: { level: [2, 2], label: 'In this session' },
    search: { provider: 'local' },
    docFooter: { prev: 'Previous', next: 'Next' },
  },
  mermaid: {},
})
