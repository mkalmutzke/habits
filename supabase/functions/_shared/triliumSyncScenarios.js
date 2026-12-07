// For tests only: what a two-way sync run must do (v4.0, part 3), run against
// the in-memory Trilium (triliumSync.test.js, every `npm test`) and against a
// real Trilium in Docker (triliumSync.real.js, `npm run test:trilium`).
import { expect, it } from 'vitest'
import { FULL_TREE, memoryApp, outlineOf } from './triliumFixtures.js'
import { syncRun } from './triliumSync.js'

const pause = () => new Promise((resolve) => setTimeout(resolve, 25))

// connect(): → { trilium, root } – a client and a fresh, empty root note
export function syncScenarios(connect) {
  async function setup() {
    const { trilium, root } = await connect()
    const app = memoryApp()
    let ids = 0
    const newId = () => `00000000-0000-4000-8000-${String(++ids).padStart(12, '0')}`
    const sync = (options = {}) => syncRun({ trilium, rootNoteId: root, app, newId, ...options })
    await sync()
    const label = async (noteId, name) => (await trilium.getNote(noteId)).attributes.find((a) => a.name === name && a.noteId === noteId)
    const childrenOf = async (noteId) => (await trilium.getNote(noteId)).childNoteIds
    // moves a note in Trilium the way the tree does: new place first, then the old one goes
    const move = async (noteId, from, to, position) => {
      await trilium.addBranch(noteId, to, position)
      await trilium.deleteBranch(`${from}_${noteId}`)
    }
    return { trilium, root, app, sync, label, childrenOf, move, outline: () => outlineOf(trilium, root) }
  }

  it('the first run writes the tree; the next one changes nothing on either side', async () => {
    const { app, sync, outline } = await setup()
    expect(await outline()).toEqual(FULL_TREE)
    app.applied.length = 0
    expect(await sync()).toMatchObject({ changes: 0, fromTrilium: 0, finished: true })
    expect(app.applied).toEqual([])
    expect(await outline()).toEqual(FULL_TREE)
  })

  it('brings changes made in Trilium into the app: title, labels, text, a step ticked off', async () => {
    const { trilium, app, sync, label, outline } = await setup()
    const t1 = app.noteOf('t1')
    await trilium.setTitle(t1, 'Call the supplier')
    await trilium.setAttributeValue((await label(t1, 'due')).attributeId, '2026-12-12')
    await trilium.deleteAttribute((await label(t1, 'important')).attributeId)
    await trilium.setContent(t1, '<p>New <strong>bold</strong> text</p><ul><li>one</li><li>two</li></ul>')
    await trilium.addLabel(app.noteOf('s1'), 'done', '')
    const result = await sync()
    expect(result.fromTrilium).toBeGreaterThan(0)
    expect(app.row('task', 't1')).toMatchObject({ title: 'Call the supplier', due_date: '2026-12-12', important: false, notes: 'New bold text\none\ntwo' })
    expect(app.row('step', 's1').done).toBe(true)
    // the formatting made in Trilium stays there
    expect(await trilium.getContent(t1)).toContain('<strong>bold</strong>')
    expect((await outline())[2]).toBe('    Call the supplier  #due=2026-12-12 #repeat=weekly/2/mon,thu')
    app.applied.length = 0
    expect((await sync()).changes).toBe(0)
  })

  it('makes new notes in Trilium into groups, lists, tasks and steps by their level', async () => {
    const { trilium, root, app, sync, childrenOf, outline } = await setup()
    const { note: group } = await trilium.createNote({ parentNoteId: root, title: 'Garden', notePosition: 15 })
    const { note: list } = await trilium.createNote({ parentNoteId: group.noteId, title: 'Spring' })
    const { note: task } = await trilium.createNote({ parentNoteId: list.noteId, title: 'Cut the hedge', content: '<p>before May</p>' })
    await trilium.addLabel(task.noteId, 'due', '2026-12-20')
    await trilium.createNote({ parentNoteId: task.noteId, title: 'buy shears' })
    const noList = (await childrenOf((await childrenOf(root)).at(-1)))[0]
    await trilium.createNote({ parentNoteId: noList, title: 'Water plants', notePosition: 1 })
    await sync()

    const newGroup = app.db.groups.find((row) => row.name === 'Garden')
    const newList = app.db.lists.find((row) => row.name === 'Spring')
    const newTask = app.db.tasks.find((row) => row.title === 'Cut the hedge')
    expect(newList.group_id).toBe(newGroup.id)
    expect(newTask).toMatchObject({ list_id: newList.id, notes: 'before May', due_date: '2026-12-20', completed_at: null })
    expect(app.db.steps.find((row) => row.title === 'buy shears').task_id).toBe(newTask.id)
    expect(app.db.tasks.find((row) => row.title === 'Water plants')).toMatchObject({ list_id: null })
    // Trilium's order: Work, Garden, Home – and the new notes got their labels and a ✓ Done
    expect(app.db.groups.sort((a, b) => a.position - b.position).map((row) => row.name)).toEqual(['Work', 'Garden', 'Home'])
    expect((await outline()).slice(7, 13)).toEqual(['Garden', '  Spring  #color=amber', '    Cut the hedge  #due=2026-12-20', '      buy shears', '    ✓ Done  #habitsFixed=done', 'Home'])
    expect((await trilium.getNote(task.noteId)).attributes.find((a) => a.name === 'habitsId').value).toBe(newTask.id)
    // nothing is made twice
    const counts = () => [app.db.groups.length, app.db.lists.length, app.db.tasks.length, app.db.steps.length]
    const before = counts()
    expect((await sync()).changes).toBe(0)
    expect(counts()).toEqual(before)
  })

  it('moving a task into “✓ Done” ticks it off – a repeating one gets its next task; moving it out reopens it', async () => {
    const { app, sync, childrenOf, move } = await setup()
    const list = app.noteOf('l1')
    const done = (await childrenOf(list)).at(-1)
    const t1 = app.noteOf('t1')
    await move(t1, list, done, 1)
    await sync()
    expect(app.row('task', 't1').completed_at).not.toBeNull()
    const next = app.db.tasks.find((row) => row.title === 'Call supplier' && row.id !== 't1')
    expect(next).toMatchObject({ completed_at: null, due_date: '2026-12-21', list_id: 'l1' })
    expect(app.noteOf(next.id)).toBeTruthy()

    await move(app.noteOf('t2'), done, list, 5)
    await sync()
    expect(app.row('task', 't2').completed_at).toBeNull()
  })

  it('takes the order from Trilium when notes were reordered there', async () => {
    const { trilium, root, app, sync, outline } = await setup()
    // Home before Work
    await trilium.setPosition(`${root}_${app.noteOf('g2')}`, 1)
    await sync()
    expect(app.row('group', 'g2').position).toBeLessThan(app.row('group', 'g1').position)
    expect((await outline())[0]).toBe('Home')
    expect((await sync()).changes).toBe(0)
  })

  it('a note deleted in Trilium deletes the item – unless it was edited in the app since', async () => {
    const { trilium, app, sync, outline } = await setup()
    await trilium.deleteNote(app.noteOf('t3'))
    await trilium.deleteNote(app.noteOf('s2'))
    await pause()
    app.edit('step', 's2', { title: 'ask the price' })
    await sync()
    expect(app.row('task', 't3').deleted_at).not.toBeNull()
    expect(app.row('step', 's2')).toBeTruthy()
    expect(await outline()).not.toContain('    Renew passport')
    expect(await outline()).toContain('      ask the price  #done')
  })

  it('a list deleted in Trilium stays when one of its tasks was edited in the app', async () => {
    const { trilium, app, sync, outline } = await setup()
    await trilium.deleteNote(app.noteOf('l1'))
    await pause()
    app.edit('task', 't1', { title: 'Call supplier today' })
    await sync()
    expect(app.row('list', 'l1')).toBeTruthy()
    expect(app.row('task', 't2').deleted_at).not.toBeNull() // went with the list in Trilium, not edited
    expect((await outline()).slice(1, 3)).toEqual(['  Project X  #color=teal', '    Call supplier today  #important #due=2026-12-10 #repeat=weekly/2/mon,thu'])
  })

  it('an item deleted in the app comes back when its note was edited in Trilium since', async () => {
    const { trilium, app, sync, outline } = await setup()
    app.edit('task', 't3', { deleted_at: new Date().toISOString() })
    const s1 = app.noteOf('s1')
    app.edit('step', 's2', {})
    await trilium.setTitle(s1, 'find the number')
    // the step's task is deleted too: it comes back with it
    app.edit('task', 't1', { deleted_at: new Date().toISOString() })
    await sync()
    expect(app.row('task', 't3').deleted_at).not.toBeNull()
    expect(await outline()).not.toContain('    Renew passport')
    expect(app.row('task', 't1').deleted_at).toBeNull()
    expect(app.row('step', 's1').title).toBe('find the number')
  })

  it('changed on both sides: the later change wins', async () => {
    const { trilium, app, sync } = await setup()
    app.edit('task', 't1', { title: 'App title' })
    await pause()
    await trilium.setTitle(app.noteOf('t1'), 'Trilium title')
    await trilium.setTitle(app.noteOf('t3'), 'Trilium passport')
    await pause()
    app.edit('task', 't3', { title: 'App passport' })
    await sync()
    expect(app.row('task', 't1').title).toBe('Trilium title')
    expect(app.row('task', 't3').title).toBe('App passport')
    expect((await trilium.getNote(app.noteOf('t3'))).title).toBe('App passport')
  })

  it('after a new root note, notes already there are linked again by their habitsId, not made twice', async () => {
    const { app, sync, outline } = await setup()
    app.forgetLinks()
    const before = [app.db.groups.length, app.db.lists.length, app.db.tasks.length, app.db.steps.length]
    await sync()
    expect([app.db.groups.length, app.db.lists.length, app.db.tasks.length, app.db.steps.length]).toEqual(before)
    expect(await outline()).toEqual(FULL_TREE)
  })
}
