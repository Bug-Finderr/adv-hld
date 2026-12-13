import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import '@fontsource-variable/literata'
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import './style.css'
import Layout from './Layout.vue'
import Seq from './Seq.vue'
import Diagram from './Diagram.vue'
import Board from './Board.vue'

export default {
  extends: DefaultTheme,
  Layout,
  enhanceApp({ app }) {
    app.component('Seq', Seq)
    app.component('Diagram', Diagram)
    app.component('Board', Board)
  },
} satisfies Theme
