// trilium-sync (v4.0, part 3): reads the to-do tree as it is in Trilium.
// One search returns every note under the root; a note's level and parent
// say what it is (design "Trilium sync"):
//
//   level 1  group                ("Ungrouped" is fixed)
//   level 2  list                 (in Ungrouped: "No list" is fixed)
//   level 3  open task            ("✓ Done" is fixed)
//   level 4  step, or a ticked-off task inside "✓ Done"
//   level 5  step of a ticked-off task
// Notes further down belong to the owner and are left alone.
//
// Each note gets the key of its app item: from the stored link, else from its
// habitsId label when that item exists and has no note in the tree (after a
// new root note), else a new app item with a new ID. Text is fetched only for
// tasks whose content changed since the last sync (blobId).

import { htmlToText, ownLabels, stateOfNote, triliumTime } from './triliumState.js'
import { MANAGED_LABELS, NOLIST, ROOT, linkKey } from './triliumTree.js'

const CHILD_KIND = { root: 'group', group: 'list', ungrouped: 'list', list: 'task', nolist: 'task', done: 'task', task: 'step' }
// the fixed note that may stand at this place, and its label
const FIXED_CHILD = { root: 'ungrouped', ungrouped: 'nolist', list: 'done', nolist: 'done' }

// → { items: [{ key, kind, appId, noteId, parentKey, index, state, time, how }], contents: Map(noteId → html), blobs: Map(noteId → blobId) }
//   how: 'linked' (stored link) | 'relinked' (by habitsId) | 'new' | 'fixed'
//   appKeys: keys of the app's items ("task:<id>", …), for relinking
export async function readTree({ trilium, rootNoteId, links, appKeys, newId }) {
  const found = await trilium.searchSubtree(rootNoteId)
  const byId = new Map(found.map((note) => [note.noteId, note]))
  const root = byId.get(rootNoteId) ?? (await trilium.getNote(rootNoteId))
  const linkByNote = new Map(links.map((link) => [link.note_id, link]))
  // items whose linked note is in the tree can't be taken by another note
  const taken = new Set(links.filter((link) => byId.has(link.note_id)).map(linkKey))
  const used = new Set()
  const items = []
  const contents = new Map()
  const blobs = new Map()
  const visited = new Set([rootNoteId])
  const queue = [{ kind: 'root', key: ROOT, appId: null, note: root }]

  while (queue.length) {
    const parent = queue.shift()
    const fixedHere = FIXED_CHILD[parent.kind]
    let fixedSeen = false
    let index = 0
    for (const childId of parent.note.childNoteIds ?? []) {
      const note = byId.get(childId)
      if (!note || visited.has(childId)) continue // a clone shown twice counts once
      visited.add(childId)
      const link = linkByNote.get(childId)
      const labels = ownLabels(note)
      let kind = CHILD_KIND[parent.kind]
      if (fixedHere && !fixedSeen && (link?.kind === fixedHere || labels.habitsFixed === fixedHere)) {
        kind = fixedHere
        fixedSeen = true
      }
      const item = { kind, noteId: childId, parentKey: parent.key, index: index++, time: noteTime(note) }

      if (kind === 'ungrouped' || kind === 'nolist') {
        Object.assign(item, { key: kind, appId: null, how: 'fixed', state: null })
      } else if (kind === 'done') {
        const appId = parent.kind === 'nolist' ? null : parent.appId
        Object.assign(item, { key: `done:${appId ?? NOLIST}`, appId, how: 'fixed', state: null })
      } else {
        const habitsKey = labels.habitsId ? `${kind}:${labels.habitsId}` : null
        if (link?.kind === kind && !used.has(linkKey(link))) {
          Object.assign(item, { key: linkKey(link), appId: link.app_id, how: 'linked' })
        } else if (habitsKey && appKeys.has(habitsKey) && !taken.has(habitsKey) && !used.has(habitsKey)) {
          Object.assign(item, { key: habitsKey, appId: labels.habitsId, how: 'relinked' })
        } else {
          const appId = newId()
          Object.assign(item, { key: `${kind}:${appId}`, appId, how: 'new' })
        }
        used.add(item.key)
        let text = ''
        if (kind === 'task') {
          blobs.set(childId, note.blobId ?? null)
          const same = item.how === 'linked' && link.state && link.blob_id && link.blob_id === note.blobId
          if (same) text = link.state.text ?? ''
          else {
            const html = await trilium.getContent(childId)
            contents.set(childId, html)
            text = htmlToText(html)
          }
        }
        item.state = stateOfNote(kind, note, parent.key, text)
      }
      items.push(item)
      if (item.kind !== 'step') queue.push({ kind: item.kind, key: item.key, appId: item.appId, note })
    }
  }
  return { items, contents, blobs }
}

// When the note was last changed in Trilium: its title or text, or one of the
// labels the sync uses (adding a label doesn't change the note's own time).
function noteTime(note) {
  let time = triliumTime(note.utcDateModified)
  for (const attribute of note.attributes ?? []) {
    if (attribute.noteId === note.noteId && MANAGED_LABELS.includes(attribute.name)) time = Math.max(time, triliumTime(attribute.utcDateModified))
  }
  return time
}
