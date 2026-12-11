// The scenarios of triliumSync.test.js against a REAL Trilium (Docker), so the
// in-memory stand-in can't hide a wrong idea of how Trilium behaves.
// Run: npm run test:trilium (after scripts/trilium-local.mjs, see there).
// The client is the real one; it insists on https, so its requests to the
// made-up address are sent to the local Trilium instead.
import { readFileSync } from 'node:fs'
import { describe } from 'vitest'
import { triliumClient } from './trilium.js'
import { syncScenarios } from './triliumSyncScenarios.js'
import { shoppingScenarios } from './shoppingScenarios.js'

const local = JSON.parse(readFileSync(new URL('../../../.trilium-local', import.meta.url), 'utf8'))
const FAKE_ORIGIN = 'https://trilium.local-test.example'
const toLocal = (url, init) => fetch(String(url).replace(FAKE_ORIGIN, local.url), init)

describe('syncRun (real Trilium)', () => {
  syncScenarios(async () => {
    const trilium = triliumClient({ server: FAKE_ORIGIN, token: local.token, fetch: toLocal })
    const { note } = await trilium.createNote({ parentNoteId: 'root', title: `Todos test ${Date.now()}` })
    return { trilium, root: note.noteId }
  })
})

// v4.1: the shopping list sync against the real Trilium
describe('shoppingRun (real Trilium)', () => {
  shoppingScenarios(async () => {
    const trilium = triliumClient({ server: FAKE_ORIGIN, token: local.token, fetch: toLocal })
    const { note } = await trilium.createNote({ parentNoteId: 'root', title: `Shopping test ${Date.now()}` })
    return { trilium, parent: note.noteId }
  })
})
