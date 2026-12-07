import { describe, expect, it } from 'vitest'
import { fakeTrilium } from './triliumFake.js'
import { memoryApp, outlineOf, sampleData } from './triliumFixtures.js'
import { syncRun } from './triliumSync.js'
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

// Safety brake (v4.0, part 4): a run that would delete more than 20 items
// changes nothing until the owner confirms.
describe('syncRun – safety brake', () => {
  async function synced(tasks) {
    const trilium = fakeTrilium()
    const { note } = await trilium.createNote({ parentNoteId: 'root', title: 'Todos' })
    const data = sampleData()
    for (let i = 0; i < tasks; i++) data.tasks.push({ id: `x${i}`, list_id: 'l2', title: `Idea ${i}`, notes: '', due_date: null, important: false, repeat_rule: null, completed_at: null, position: 10 + i })
    const app = memoryApp(data)
    const run = (options) => syncRun({ trilium, rootNoteId: note.noteId, app, ...options })
    await run()
    return { trilium, app, run, root: note.noteId }
  }

  it('stops before changing anything when a list with 25 tasks was deleted in Trilium', async () => {
    const { trilium, app, run, root } = await synced(25)
    await trilium.deleteNote(app.noteOf('l2'))
    const before = JSON.stringify(app.db)
    const held = await run().catch((error) => error)
    expect(held).toMatchObject({ code: 'brake', count: 26 })
    expect(JSON.stringify(app.db)).toBe(before)
    expect((await outlineOf(trilium, root)).join('\n')).not.toContain('Shopping ideas')
    // confirmed: the deletions happen
    await run({ allowDeletes: true })
    expect(app.row('list', 'l2')).toBeUndefined()
  })

  it('lets up to 20 deletions through, and deletions in the app count too', async () => {
    const { app, run } = await synced(20)
    for (let i = 0; i < 20; i++) app.edit('task', `x${i}`, { deleted_at: new Date().toISOString() })
    await expect(run()).resolves.toMatchObject({ finished: true })
    const more = await synced(21)
    for (let i = 0; i < 21; i++) more.app.edit('task', `x${i}`, { deleted_at: new Date().toISOString() })
    await expect(more.run()).rejects.toMatchObject({ code: 'brake', count: 21 })
  })
})
