import { defineConfig } from 'vitest/config'

// npm run test:trilium – the Trilium sync against a real Trilium in Docker
// (see scripts/trilium-local.mjs). Not part of `npm test`.
export default defineConfig({
  test: {
    include: ['supabase/functions/_shared/**/*.real.js', 'trilium-widget/**/*.real.js'],
    testTimeout: 60_000,
  },
})
