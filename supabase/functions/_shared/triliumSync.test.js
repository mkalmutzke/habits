import { describe } from 'vitest'
import { fakeTrilium } from './triliumFake.js'
import { syncScenarios } from './triliumSyncScenarios.js'

// Both ways (v4.0, part 3), with the in-memory Trilium.
// The same scenarios run against a real Trilium: triliumSync.real.js.
describe('syncRun (in-memory Trilium)', () => {
  syncScenarios(async () => {
    const trilium = fakeTrilium()
    const { note } = await trilium.createNote({ parentNoteId: 'root', title: 'Todos' })
    return { trilium, root: note.noteId }
  })
})
