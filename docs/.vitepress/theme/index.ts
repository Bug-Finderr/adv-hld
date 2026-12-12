import DefaultTheme from 'vitepress/theme'
import { inBrowser } from 'vitepress'
import Done from './Done.vue'
import Board from './Board.vue'
import Continue from './Continue.vue'
import './custom.css'

export default {
  extends: DefaultTheme,
  enhanceApp({ app, router }) {
    app.component('Done', Done)
    app.component('Board', Board)
    app.component('Continue', Continue)
    if (!inBrowser) return
    // Remember the last session page for the home page's Continue link.
    router.onAfterRouteChange = (to: string) => {
      const m = to.match(/\/sessions\/[^/.#?]+/)
      if (!m) return
      try { localStorage.setItem('adv-hld:last', m[0].replace(/\.html$/, '')) } catch {}
    }
  },
}
