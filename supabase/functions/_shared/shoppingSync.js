// v4.1 (owner, Step 44): one shopping list sync run, both ways. First the
// note's changes come into the app (read → compare → apply), then the app's
// open items are written into the note – only when its text differs.
//
// `app` is the database side, passed in so the run can be tested without one:
//   load()       → all shopping items of the user ({ id, title, position, ticked_at, updated_at })
//   apply(ops)   apply_shopping_changes()
// `base` is what the last run wrote ({ synced_at, entries }) or null.

import { mergeShopping, openAfter } from './shoppingMerge.js'
import { parseShoppingNote, shoppingNoteHtml } from './shoppingNote.js'
import { TriliumError, triliumErrorText } from './trilium.js'

const sameList = (lines, titles) => lines.length === titles.length && lines.every((line, index) => !line.checked && line.title === titles[index])

// → { changes, base, notice }; throws TriliumError (nothing changed in the app then)
export async function shoppingRun({ trilium, noteId, app, base, newId = () => crypto.randomUUID() }) {
  const note = await trilium.getNote(noteId)
  if ((note?.type ?? 'text') !== 'text') throw new TriliumError('not-text')
  const html = await trilium.getContent(noteId)
  const lines = parseShoppingNote(html)

  const items = await app.load()
  const { ops, notice } = mergeShopping({ items, base, lines, newId })
  if (ops.length) await app.apply(ops)

  const entries = openAfter(await app.load(), [])
  const titles = entries.map((entry) => entry.title)
  if (!sameList(lines, titles)) await trilium.setContent(noteId, shoppingNoteHtml(titles))
  return { changes: ops.length, base: { synced_at: new Date().toISOString(), entries }, notice }
}

// What the owner reads under Settings → Shopping list sync (at most 200 characters).
export function shoppingErrorText(error) {
  const code = error instanceof TriliumError ? error.code : ''
  if (code === 'not-found') return 'Shopping note not found in Trilium – check the link, or choose another note.'
  if (code === 'not-text') return 'That note isn’t a text note – choose a text note for your shopping list.'
  return triliumErrorText(error)
}

// The notice for the status line.
export const SHOPPING_NOTICES = { emptied: 'The note was empty – it was written again from the app.' }
