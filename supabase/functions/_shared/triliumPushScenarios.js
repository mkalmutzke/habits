// For tests only: what writing the tree into Trilium must do, run against
// the in-memory Trilium (triliumPush.test.js, every `npm test`) and against
// a real Trilium in Docker (triliumPush.real.js, `npm run test:trilium`).
import { expect, it } from 'vitest'
import { FULL_TREE, linkStore, outlineOf, sampleData } from './triliumFixtures.js'
import { pushTree } from './triliumPush.js'
import { desiredTree } from './triliumTree.js'

// connect(): → { trilium, root } – a client and a fresh, empty root note
export function pushScenarios(connect) {
  async function setup() {
    const { trilium, root } = await connect()
    const store = linkStore()
    const run = async (data, options = {}) => {
      const result = await pushTree({ trilium, rootNoteId: root, desired: desiredTree(data), links: store.get(), ...options })
      store.save(result)
      return result
    }
    return { trilium, root, store, run, outline: () => outlineOf(trilium, root) }
  }

  it('writes the whole tree into an empty root note', async () => {
    const { store, run, outline } = await setup()
    const result = await run(sampleData())
    expect(await outline()).toEqual(FULL_TREE)
    expect(result).toMatchObject({ finished: true, remaining: 0, changes: 14 })
    expect(store.get()).toHaveLength(14)
  })

  it('changes nothing when nothing changed', async () => {
    const { run, outline } = await setup()
    await run(sampleData())
    expect((await run(sampleData())).changes).toBe(0)
    expect(await outline()).toEqual(FULL_TREE)
  })

  it('renames, moves and ticks off; a deleted step goes; the owner’s own labels stay', async () => {
    const { trilium, store, run, outline } = await setup()
    await run(sampleData())
    const t3 = store.noteOf('t3')
    await trilium.addLabel(t3, 'myOwnLabel', 'keep')
    const data = sampleData()
    data.tasks[2] = { ...data.tasks[2], title: 'Renew passport now', list_id: 'l2' } // renamed, moved to Shopping ideas
    data.tasks[1] = { ...data.tasks[1], completed_at: '2026-12-07T08:00:00Z', important: false } // ticked off
    data.steps = data.steps.filter((step) => step.id !== 's2')
    await run(data)
    expect(await outline()).toEqual([
      'Work',
      '  Project X  #color=teal',
      '    ✓ Done  #habitsFixed=done',
      '      Call supplier  #due=2026-12-10 #repeat=weekly/2/mon,thu',
      '        find number',
      '      Send offer',
      'Home',
      'Ungrouped  #habitsFixed=ungrouped',
      '  No list  #habitsFixed=nolist',
      '    ✓ Done  #habitsFixed=done',
      '  Shopping ideas  #color=amber',
      '    Renew passport now  #myOwnLabel=keep',
      '    ✓ Done  #habitsFixed=done',
    ])
    expect(store.noteOf('t3')).toBe(t3) // the same note, moved
  })

  it('writes a note again (with what is below it) when it was deleted in Trilium', async () => {
    const { trilium, store, run, outline } = await setup()
    await run(sampleData())
    await trilium.deleteNote(store.noteOf('t1'))
    const data = sampleData()
    data.tasks[1] = { ...data.tasks[1], title: 'Call supplier again' }
    await run(data)
    expect((await outline()).slice(2, 5)).toEqual(['    Call supplier again  #important #due=2026-12-10 #repeat=weekly/2/mon,thu', '      find number', '      ask price  #done'])
  })

  it('stops at the deadline and the next run continues', async () => {
    const { run, outline } = await setup()
    // the clock passes the deadline after 6 of the 14 notes
    let ticks = 0
    const first = await run(sampleData(), { deadline: 5, now: () => ticks++ })
    expect(first).toMatchObject({ finished: false, remaining: 8, changes: 6 })
    expect(await run(sampleData())).toMatchObject({ finished: true, changes: 8 })
    expect(await outline()).toEqual(FULL_TREE)
  })

  it('Resync everything deletes notes that belong to no app item; a new root keeps them', async () => {
    const { trilium, root, store, run, outline } = await setup()
    await run(sampleData())
    await trilium.createNote({ parentNoteId: root, title: 'Stranger group' })
    await trilium.createNote({ parentNoteId: store.noteOf('s1'), title: 'Below a step' })
    await run(sampleData(), { mode: 'root' })
    expect(await outline()).toContain('Stranger group')
    await run(sampleData(), { mode: 'resync' })
    expect(await outline()).not.toContain('Stranger group')
    expect(await outline()).toContain('        Below a step')
  })

  it('writes nothing when the root note is missing', async () => {
    const { trilium } = await setup()
    await expect(pushTree({ trilium, rootNoteId: 'missing01', desired: desiredTree(sampleData()), links: [] })).rejects.toMatchObject({ code: 'not-found' })
  })
}
