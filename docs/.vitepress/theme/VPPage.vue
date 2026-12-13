<template>
  <!-- Replaces VitePress's VPPage (aliased in config) to give page content the vp-doc styles and a main landmark. -->
  <main class="VPPage">
    <slot name="page-top" />
    <Content class="vp-doc page-body" />
    <slot name="page-bottom" />
  </main>
</template>
