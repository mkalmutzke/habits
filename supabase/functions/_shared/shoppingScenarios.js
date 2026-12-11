// For tests only: what a shopping sync run must do (v4.1, Step 44), run against
// the in-memory Trilium (shoppingSync.test.js, every `npm test`) and against a
// real Trilium in Docker (triliumSync.real.js, `npm run test:trilium`).
import { expect, it } from 'vitest'
import { parseShoppingNote } from './shoppingNote.js'
import { memoryShopping } from './triliumFixtures.js'
import { shoppingRun } from './shoppingSync.js'

const pause = () => new Promise((resolve) => setTimeout(resolve, 25))

// a note as the owner might leave it in Trilium: [title, ticked?] per line
const todoList = (lines) =>
  `<ul class="todo-list">${lines
    .map(([title, ticked]) => `<li><label class="todo-list__label"><input type="checkbox"${ticked ? ' checked="checked"' : ''} disabled="disabled"><span class="todo-list__label__description">${title}</span></label></li>`)
    .join('')}</ul>`

// connect(): → { trilium, parent } – a client and a fresh note to put test notes under
export function shoppingScenarios(connect) {
  async function setup(app = memoryShopping()) {
    const { trilium, parent } = await connect()
    const { note } = await trilium.createNote({ parentNoteId: parent, title: 'Shopping list' })
    let ids = 0
    let base = null
    const newId = () => `00000000-0000-4000-8000-${String(++ids).padStart(12, '0')}`
    const sync = async () => {
      const result = await shoppingRun({ trilium, noteId: note.noteId, app, base, newId })
      base = result.base
      await pause() // later changes come after the base's time
      return result
    }
    const lines = async () => parseShoppingNote(await trilium.getContent(note.noteId))
    const titles = async () => (await lines()).map((line) => line.title)
    await sync()
    return { trilium, noteId: note.noteId, parent, app, sync, lines, titles, write: (rows) => trilium.setContent(note.noteId, todoList(rows)) }
  }

  it('the first run writes the open items, unticked; the next one changes nothing', async () => {
    const { trilium, noteId, sync, lines } = await setup()
    expect(await lines()).toEqual([
      { title: 'Milk', checked: false },
      { title: 'Tomatoes', checked: false },
      { title: 'Soap', checked: false },
    ])
    const before = (await trilium.getNote(noteId)).utcDateModified
    expect(await sync()).toMatchObject({ changes: 0, notice: null })
    expect((await trilium.getNote(noteId)).utcDateModified).toBe(before)
  })

  it('brings Trilium’s changes into the app: ticked, new, renamed, deleted', async () => {
    const { app, sync, write, titles } = await setup()
    // Soap's line is gone and two new lines take its place: Soap is ticked, both are new
    await write([['Oat milk'], ['Tomatoes', true], ['Batteries AA'], ['Bread']])
    const result = await sync()
    expect(result.changes).toBe(5)
    expect(app.row('m').title).toBe('Oat milk')
    expect(app.row('t').ticked_at).not.toBeNull()
    expect(app.row('s').ticked_at).not.toBeNull() // deleted line → ticked (owner: 1a)
    expect(app.open()).toEqual(['Oat milk', 'Batteries AA', 'Bread'])
    // ticked items leave the note
    expect(await titles()).toEqual(['Oat milk', 'Batteries AA', 'Bread'])
    expect((await sync()).changes).toBe(0)
  })

  it('brings the app’s changes into the note, in the app’s order', async () => {
    const { app, sync, titles } = await setup()
    app.edit('m', { title: 'Milk 2l' })
    app.edit('t', { ticked_at: new Date().toISOString() })
    app.add('b', 'Bread')
    app.edit('c', { ticked_at: null })
    await sync()
    expect(await titles()).toEqual(['Milk 2l', 'Soap', 'Coffee', 'Bread'])
  })

  it('the app wins when the same item changed on both sides', async () => {
    const { app, sync, write, titles } = await setup()
    await write([['Milk'], ['Cherry tomatoes'], ['Soap']])
    app.edit('t', { title: 'Plum tomatoes' })
    await sync()
    expect(app.row('t').title).toBe('Plum tomatoes')
    expect(await titles()).toEqual(['Milk', 'Plum tomatoes', 'Soap'])
  })

  it('an emptied note ticks nothing when 5 or more items are open – the list is written again', async () => {
    const rows = ['A', 'B', 'C', 'D', 'E'].map((title, index) => ({ id: title.toLowerCase(), title, position: index + 1, ticked_at: null }))
    const { app, sync, trilium, noteId, titles } = await setup(memoryShopping(rows))
    await trilium.setContent(noteId, '<p></p>')
    expect(await sync()).toMatchObject({ changes: 0, notice: 'emptied' })
    expect(app.open()).toEqual(['A', 'B', 'C', 'D', 'E'])
    expect(await titles()).toEqual(['A', 'B', 'C', 'D', 'E'])
  })

  it('a note that isn’t a text note is refused; the app stays as it is', async () => {
    const { trilium, parent } = await connect()
    const { note } = await trilium.createNote({ parentNoteId: parent, title: 'Code', type: 'code', content: 'x' })
    const app = memoryShopping()
    await expect(shoppingRun({ trilium, noteId: note.noteId, app, base: null, newId: () => 'x' })).rejects.toMatchObject({ code: 'not-text' })
    expect(app.applied).toEqual([])
  })

  it('a deleted note is reported; the app stays as it is', async () => {
    const { trilium, noteId, app } = await setup()
    await trilium.deleteNote(noteId)
    app.applied.length = 0
    await expect(shoppingRun({ trilium, noteId, app, base: null, newId: () => 'x' })).rejects.toMatchObject({ code: 'not-found' })
    expect(app.applied).toEqual([])
  })
}
