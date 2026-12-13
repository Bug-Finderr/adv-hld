<template>
  <!-- Replaces VitePress's VPPage (aliased in config) only to give page content the vp-doc styles. -->
  <div class="VPPage">
    <slot name="page-top" />
    <Content class="vp-doc page-body" />
    <slot name="page-bottom" />
  </div>
</template>
