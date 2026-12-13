// VitePress's heading slugger (@mdit-vue/shared). The theme draws page h1s itself, so their ids must match the
// anchors search builds from frontmatter titles (config.mts _render); a different slug makes title hits go nowhere.
const rSpecial = /[\s~`!@#$%^&*()\-_+=[\]{}|\\;:"'“”‘’<>,.?/]+/g
export const slug = (s: string) =>
  s.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(rSpecial, '-').replace(/-{2,}/g, '-').replace(/^-+|-+$/g, '').replace(/^(\d)/, '_$1').toLowerCase()
