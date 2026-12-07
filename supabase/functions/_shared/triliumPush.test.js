import { describe, expect, it } from 'vitest'
import { fakeTrilium } from './triliumFake.js'
import { FULL_TREE, linkStore, outlineOf, sampleData } from './triliumFixtures.js'
import { pushTree } from './triliumPush.js'
import { pushScenarios } from './triliumPushScenarios.js'
import { desiredTree } from './triliumTree.js'

// Writing the tree into Trilium (v4.0, part 2), with the in-memory Trilium.
// The same scenarios run against a real Trilium: triliumPush.real.js.
describe('pushTree (in-memory Trilium)', () => {
  pushScenarios(async () => {
    const trilium = fakeTrilium()
    const { note } = await trilium.createNote({ parentNoteId: 'root', title: 'Todos' })
    return { trilium, root: note.noteId }
  })

  it('makes no calls but the root check when nothing changed', async () => {
    const trilium = fakeTrilium()
    const { note } = await trilium.createNote({ parentNoteId: 'root', title: 'Todos' })
    const store = linkStore()
    const run = async () => store.save(await pushTree({ trilium, rootNoteId: note.noteId, desired: desiredTree(sampleData()), links: store.get() }))
    await run()
    trilium.calls.length = 0
    await run()
    expect(trilium.calls).toEqual(['getNote'])
  })

  it('keeps what was written when Trilium fails halfway, and the next run doesn’t write it twice', async () => {
    const trilium = fakeTrilium()
    const { note } = await trilium.createNote({ parentNoteId: 'root', title: 'Todos' })
    const store = linkStore()
    const createNote = trilium.createNote
    let created = 0
    trilium.createNote = async (args) => {
      if (++created === 4) throw Object.assign(new Error('unreachable'), { code: 'unreachable' })
      return createNote(args)
    }
    const failure = await pushTree({ trilium, rootNoteId: note.noteId, desired: desiredTree(sampleData()), links: store.get() }).catch((error) => error)
    expect(failure.code).toBe('unreachable')
    expect(failure.partial.stored).toHaveLength(3)
    store.save(failure.partial)
    trilium.createNote = createNote
    await pushTree({ trilium, rootNoteId: note.noteId, desired: desiredTree(sampleData()), links: store.get() }).then((result) => store.save(result))
    expect(await outlineOf(trilium, note.noteId)).toEqual(FULL_TREE)
  })

  it('writes the task’s notes as Trilium text', async () => {
    const trilium = fakeTrilium()
    const { note } = await trilium.createNote({ parentNoteId: 'root', title: 'Todos' })
    const result = await pushTree({ trilium, rootNoteId: note.noteId, desired: desiredTree(sampleData()), links: [] })
    const task = result.stored.find((link) => link.app_id === 't1')
    expect(trilium.note(task.note_id).content).toBe('<p>Ask for &lt;price&gt; &amp; date</p><p>second line</p>')
  })
})
