// trilium-sync (v4.0, part 3): one sync run, both ways (design "Trilium
// sync"). First Trilium's changes come into the app (read → merge → apply),
// then the app's tree is written into Trilium (pushTree). "Resync everything"
// only writes: the Trilium tree is made to match the app.
//
// `app` is the database side, passed in so the run can be tested without one:
//   load()            → what trilium_todo_tree() returns
//   links()           → the stored links
//   apply(ops)        apply_trilium_changes()
//   saveLinks({ links, removed })   store_trilium_links()
//
// Safety brake (design): a run that would delete more than `maxDeletes`
// items (in the app and in Trilium together) changes nothing and throws
// TriliumBrake – unless the owner confirmed it (allowDeletes).

import { mergeTrees } from './triliumMerge.js'
import { pushTree } from './triliumPush.js'
import { readTree } from './triliumRead.js'
import { FIELDS } from './triliumState.js'
import { desiredTree } from './triliumTree.js'

export const MAX_DELETES = 20

export class TriliumBrake extends Error {
  constructor(count) {
    super(`brake: ${count} deletions`)
    this.name = 'TriliumBrake'
    this.code = 'brake'
    this.count = count
  }
}

// → { changes, fromTrilium, finished, remaining }
export async function syncRun({ trilium, rootNoteId, app, mode = 'root', deadline = Infinity, now = Date.now, newId = () => crypto.randomUUID(), maxDeletes = MAX_DELETES, allowDeletes = false }) {
  await trilium.getNote(rootNoteId) // not-found → "Root note not found": nothing changes
  let contents = new Map()
  let fromTrilium = 0

  if (mode !== 'resync') {
    const data = await app.load()
    const links = await app.links()
    const appKeys = new Set(desiredTree(data).filter((node) => FIELDS[node.kind]).map((node) => node.key))
    const read = await readTree({ trilium, rootNoteId, links, appKeys, newId })
    const merge = mergeTrees({ data, links, read, newId })
    if (merge.deletes > maxDeletes && !allowDeletes) throw new TriliumBrake(merge.deletes)
    if (merge.ops.length) await app.apply(merge.ops)
    // stored before writing, so items made from new Trilium notes are never made twice
    const kept = new Set(merge.links.map((link) => link.note_id))
    const removed = merge.forget.map((item) => item.note_id).filter((noteId) => !kept.has(noteId))
    if (merge.links.length || removed.length) await app.saveLinks({ links: merge.links, removed })
    contents = read.contents
    fromTrilium = merge.changes
  }

  const data = await app.load()
  const links = await app.links()
  const blobOf = new Map(links.map((link) => [link.note_id, link.blob_id ?? null]))
  const withBlobs = ({ stored, removed }) => ({ links: stored.map((link) => ({ ...link, blob_id: blobOf.get(link.note_id) ?? null })), removed })
  try {
    const result = await pushTree({ trilium, rootNoteId, desired: desiredTree(data), links, mode, deadline, now, contents })
    await app.saveLinks(withBlobs(result))
    return { changes: fromTrilium + result.changes, fromTrilium, finished: result.finished, remaining: result.remaining }
  } catch (error) {
    // what was written before the error is kept, so the next run doesn't write it twice
    if (error?.partial) {
      await app.saveLinks(withBlobs(error.partial)).catch(() => {})
      delete error.partial
    }
    throw error
  }
}
