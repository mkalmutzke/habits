import { defineConfig } from 'vitest/config'

// npm run test:trilium – the widget package imported into a real Trilium in Docker
// (see scripts/trilium-local.mjs). Not part of `npm test`.
export default defineConfig({
  test: {
    include: ['trilium-widget/**/*.real.js'],
    testTimeout: 60_000,
  },
})
