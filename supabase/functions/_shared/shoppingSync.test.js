import { describe, expect, it } from 'vitest'
import { TriliumError } from './trilium.js'
import { fakeTrilium } from './triliumFake.js'
import { shoppingErrorText } from './shoppingSync.js'
import { shoppingScenarios } from './shoppingScenarios.js'

// The shopping list sync (v4.1), with the in-memory Trilium.
// The same scenarios run against a real Trilium: triliumSync.real.js.
describe('shoppingRun (in-memory Trilium)', () => {
  shoppingScenarios(async () => {
    const trilium = fakeTrilium()
    const { note } = await trilium.createNote({ parentNoteId: 'root', title: 'Tests' })
    return { trilium, parent: note.noteId }
  })
})

describe('shoppingErrorText', () => {
  it('names the shopping note, not the root note', () => {
    expect(shoppingErrorText(new TriliumError('not-found'))).toBe('Shopping note not found in Trilium – check the link, or choose another note.')
    expect(shoppingErrorText(new TriliumError('not-text'))).toBe('That note isn’t a text note – choose a text note for your shopping list.')
    expect(shoppingErrorText(new TriliumError('unreachable'))).toContain('Trilium not reachable')
  })
})
