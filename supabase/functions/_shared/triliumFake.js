// For tests only: an in-memory Trilium with the methods of triliumClient()
// (trilium.js). It follows what the real ETAPI does (checked against
// Trilium 0.108): branch IDs are "<parent>_<note>", children come in
// notePosition order, a note whose last place is deleted is deleted with
// everything below it, unknown IDs answer "not found".

import { TriliumError } from './trilium.js'

export function fakeTrilium() {
  const notes = new Map()
  const branches = new Map()
  const calls = []
  let counter = 0
  const newId = (prefix) => `${prefix}${String(++counter).padStart(8, '0')}`
  const must = (noteId) => {
    const note = notes.get(noteId)
    if (!note) throw new TriliumError('not-found')
    return note
  }
  const placesOf = (noteId) => [...branches.values()].filter((b) => b.noteId === noteId)
  const childrenOf = (noteId) => [...branches.values()].filter((b) => b.parentNoteId === noteId).sort((a, b) => a.notePosition - b.notePosition)

  function removeNote(noteId) {
    for (const child of childrenOf(noteId)) removeBranch(child.branchId)
    notes.delete(noteId)
  }
  function removeBranch(id) {
    const branch = branches.get(id)
    if (!branch) return
    branches.delete(id)
    if (!placesOf(branch.noteId).length) removeNote(branch.noteId)
  }
  function addPlace(noteId, parentNoteId, notePosition) {
    const branchId = `${parentNoteId}_${noteId}`
    const existing = branches.get(branchId)
    const position = notePosition ?? (Math.max(0, ...childrenOf(parentNoteId).map((b) => b.notePosition)) + 10)
    branches.set(branchId, { branchId, noteId, parentNoteId, notePosition: existing && notePosition === undefined ? existing.notePosition : position })
    return branches.get(branchId)
  }

  notes.set('root', { noteId: 'root', title: 'root', content: '', attributes: [] })

  const api = {
    calls,
    async appInfo() {
      calls.push('appInfo')
      return { appVersion: 'fake' }
    },
    async getNote(noteId) {
      calls.push('getNote')
      const note = must(noteId)
      return {
        noteId,
        title: note.title,
        attributes: note.attributes.map((a) => ({ ...a })),
        parentNoteIds: placesOf(noteId).map((b) => b.parentNoteId),
        parentBranchIds: placesOf(noteId).map((b) => b.branchId),
        childNoteIds: childrenOf(noteId).map((b) => b.noteId),
      }
    },
    async createNote({ parentNoteId, title, content = '', notePosition }) {
      calls.push('createNote')
      must(parentNoteId)
      const noteId = newId('n')
      notes.set(noteId, { noteId, title, content, attributes: [] })
      const branch = addPlace(noteId, parentNoteId, notePosition)
      return { note: { noteId, title }, branch: { ...branch } }
    },
    async setTitle(noteId, title) {
      calls.push('setTitle')
      must(noteId).title = title
    },
    async setContent(noteId, html) {
      calls.push('setContent')
      must(noteId).content = html
    },
    async deleteNote(noteId) {
      calls.push('deleteNote')
      if (!notes.has(noteId)) return
      for (const branch of placesOf(noteId)) branches.delete(branch.branchId)
      removeNote(noteId)
    },
    async addLabel(noteId, name, value) {
      calls.push('addLabel')
      must(noteId).attributes.push({ attributeId: newId('a'), noteId, type: 'label', name, value })
    },
    async setAttributeValue(attributeId, value) {
      calls.push('setAttributeValue')
      for (const note of notes.values()) for (const a of note.attributes) if (a.attributeId === attributeId) a.value = value
    },
    async deleteAttribute(attributeId) {
      calls.push('deleteAttribute')
      for (const note of notes.values()) note.attributes = note.attributes.filter((a) => a.attributeId !== attributeId)
    },
    async addBranch(noteId, parentNoteId, notePosition) {
      calls.push('addBranch')
      must(noteId)
      must(parentNoteId)
      addPlace(noteId, parentNoteId, notePosition)
    },
    async setPosition(branchId, notePosition) {
      calls.push('setPosition')
      const branch = branches.get(branchId)
      if (!branch) throw new TriliumError('not-found')
      branch.notePosition = notePosition
    },
    async deleteBranch(branchId) {
      calls.push('deleteBranch')
      removeBranch(branchId)
    },

    // for tests: a note as stored (with its text)
    note: (noteId) => notes.get(noteId),
  }
  return api
}
