// trilium-sync (v4.0): writes the to-do tree from the app into Trilium
// (design "Trilium sync", part 2). Works with any client that has the
// methods of triliumClient() (trilium.js), so it can be tested with an
// in-memory Trilium and against a real one.
//
// It goes through the wanted tree parents first: a node without a note gets
// one; a node whose fingerprint changed gets its title, text, labels, place
// and order corrected. Notes of app items that are gone are deleted at the
// end. With mode 'resync' (Resync everything), notes under the root that
// belong to no app item are deleted too. A run stops at `deadline` (Edge
// Functions have a time limit) and the next run continues.

import { htmlToText, stateOfNode } from './triliumState.js'
import { MANAGED_LABELS, ROOT, fingerprint, linkKey, planPush } from './triliumTree.js'

const branchId = (parentNoteId, noteId) => `${parentNoteId}_${noteId}`

// Makes the note's managed labels match `labels`; the owner's own labels stay.
async function syncLabels(trilium, note, labels) {
  const seen = new Set()
  for (const attribute of note.attributes ?? []) {
    if (attribute.type !== 'label' || !MANAGED_LABELS.includes(attribute.name) || attribute.noteId !== note.noteId) continue
    const { name } = attribute
    if (!(name in labels) || seen.has(name)) await trilium.deleteAttribute(attribute.attributeId)
    else if (attribute.value !== labels[name]) await trilium.setAttributeValue(attribute.attributeId, labels[name])
    seen.add(name)
  }
  for (const [name, value] of Object.entries(labels)) if (!seen.has(name)) await trilium.addLabel(note.noteId, name, value)
}

// → { stored, removed, changes, finished, remaining }
//   stored:  links to save ({ kind, app_id, note_id, fingerprint, state })
//   removed: note IDs whose links go
//   contents: the text of notes already read in this run (noteId → html)
export async function pushTree({ trilium, rootNoteId, desired, links, mode = 'root', deadline = Infinity, now = Date.now, contents = new Map() }) {
  await trilium.getNote(rootNoteId) // not-found → "Root note not found": nothing is written
  const progress = { stored: [], removed: [] }
  try {
    return await writeTree({ trilium, rootNoteId, desired, links, mode, deadline, now, progress, contents })
  } catch (error) {
    // what was written before the error is kept, so the next run doesn't write it twice
    if (error && typeof error === 'object') error.partial = progress
    throw error
  }
}

async function writeTree({ trilium, rootNoteId, desired, links, mode, deadline, now, progress, contents }) {
  const plan = planPush(desired, links)
  const toCreate = new Set(plan.create.map((node) => node.key))
  const toUpdate = new Map(plan.update.map((item) => [item.node.key, item.noteId]))
  const noteOf = new Map(links.map((link) => [linkKey(link), link.note_id]))
  noteOf.set(ROOT, rootNoteId)
  const managedNotes = () => new Set(noteOf.values())
  const recreated = new Set()
  const { stored, removed } = progress
  let changes = 0

  for (let index = 0; index < desired.length; index++) {
    const node = desired[index]
    let create = toCreate.has(node.key) || recreated.has(node.parentKey)
    if (!create && !toUpdate.has(node.key)) continue
    if (now() > deadline) {
      const remaining = desired.slice(index).filter((item) => toCreate.has(item.key) || toUpdate.has(item.key) || recreated.has(item.parentKey)).length
      return { stored, removed, changes, finished: false, remaining }
    }
    const parentNoteId = noteOf.get(node.parentKey)
    let noteId = noteOf.get(node.key)

    if (!create) {
      let note = null
      try {
        note = await trilium.getNote(noteId)
      } catch (error) {
        if (error?.code !== 'not-found') throw error
      }
      if (!note) {
        // gone in Trilium although the item stays in the app: written again
        create = true
      } else {
        if (note.title !== node.title) await trilium.setTitle(noteId, node.title)
        // the text only when it says something else: formatting done in Trilium stays
        if (node.content !== null) {
          const current = contents.get(noteId) ?? (await trilium.getContent(noteId))
          if (htmlToText(current) !== htmlToText(node.content)) await trilium.setContent(noteId, node.content)
        }
        await syncLabels(trilium, note, node.labels)
        if ((note.parentNoteIds ?? []).includes(parentNoteId)) {
          await trilium.setPosition(branchId(parentNoteId, noteId), node.position)
        } else {
          // moved: the new place first, then the old one goes (a note whose
          // last place is deleted is deleted with it); places the owner
          // cloned it to outside the to-do tree stay
          await trilium.addBranch(noteId, parentNoteId, node.position)
          const managed = managedNotes()
          for (const oldParent of note.parentNoteIds ?? []) {
            if (oldParent !== parentNoteId && managed.has(oldParent)) await trilium.deleteBranch(branchId(oldParent, noteId))
          }
        }
      }
    }
    if (create) {
      const created = await trilium.createNote({ parentNoteId, title: node.title, content: node.content ?? '', notePosition: node.position })
      if (noteId) {
        removed.push(noteId)
        recreated.add(node.key)
      }
      noteId = created.note.noteId
      for (const [name, value] of Object.entries(node.labels)) await trilium.addLabel(noteId, name, value)
      noteOf.set(node.key, noteId)
    }
    stored.push({ kind: node.kind, app_id: node.appId, note_id: noteId, fingerprint: fingerprint(node), state: stateOfNode(node) })
    changes++
  }

  for (const noteId of plan.remove) {
    await trilium.deleteNote(noteId)
    removed.push(noteId)
    changes++
  }
  if (mode === 'resync') changes += await removeStrangers(trilium, rootNoteId, desired, noteOf)
  return { stored, removed, changes, finished: true, remaining: 0 }
}

// Resync everything: notes in the to-do tree that belong to no app item are
// deleted (Trilium keeps deleted notes so they can be restored). Notes below
// steps are not part of the tree and stay.
async function removeStrangers(trilium, rootNoteId, desired, noteOf) {
  const kindOfNote = new Map(desired.map((node) => [noteOf.get(node.key), node.kind]))
  kindOfNote.set(rootNoteId, 'root')
  let deleted = 0
  const queue = [rootNoteId]
  while (queue.length) {
    const parent = await trilium.getNote(queue.shift())
    for (const childId of parent.childNoteIds ?? []) {
      const kind = kindOfNote.get(childId)
      if (!kind) {
        // only its place in the to-do tree: a clone elsewhere stays (the
        // note itself goes when this was its only place)
        await trilium.deleteBranch(branchId(parent.noteId, childId))
        deleted++
      } else if (kind !== 'step') {
        queue.push(childId)
      }
    }
  }
  return deleted
}
