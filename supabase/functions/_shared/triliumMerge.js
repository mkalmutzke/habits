// trilium-sync (v4.0, part 3): brings the changes made in Trilium into the
// app (design "Trilium sync"). For every item it compares three states:
// the app's, Trilium's and the base (what both agreed on at the last sync).
//
//   - a field changed on one side only: that side's value is taken
//   - changed on both sides: the later change wins (the app's updated_at
//     against the note's time in Trilium)
//   - a note deleted in Trilium: the item is deleted in the app – unless it
//     was edited in the app since (an edit beats a delete); the reverse too
//   - a new note in Trilium: a new item in the app, its kind and place from
//     its level and parent
//   - the order: when the notes of one parent were reordered in Trilium (or a
//     note was added or moved there), Trilium's order is taken
// An item that has to stay keeps its parent too. Plain code, no network.

import { nextDueDate } from './repeatRule.js'
import { FIELDS, changedFields, parseRepeat, stateOfNode } from './triliumState.js'
import { NOLIST, desiredTree, linkKey, repeatLabel } from './triliumTree.js'

const kindOf = (key) => key.split(':')[0]
const idOf = (key) => key.slice(key.indexOf(':') + 1)
const clip = (text, max, fallback = 'Untitled') => {
  const value = String(text ?? '').trim().slice(0, max).trim()
  return value || fallback
}

// The item a parent key stands for, which has to exist ("done:<list>" → the list).
function requiredItem(parentKey) {
  if (!parentKey || parentKey === 'root' || parentKey === 'ungrouped' || parentKey === NOLIST) return null
  if (parentKey.startsWith('done:')) return parentKey === `done:${NOLIST}` ? null : `list:${idOf(parentKey)}`
  return parentKey
}
const listOf = (parentKey) => (parentKey.startsWith('list:') || (parentKey.startsWith('done:') && parentKey !== `done:${NOLIST}`) ? idOf(parentKey) : null)

function mergeFields(kind, app, tri, base, appWins) {
  const merged = { ...app }
  for (const field of FIELDS[kind]) {
    const a = app[field] ?? null
    const t = tri[field] ?? null
    if (a === t) continue
    const b = base ? (base[field] ?? null) : undefined
    if (base && a === b) merged[field] = t
    else if (base && t === b) merged[field] = a
    else merged[field] = appWins ? a : t
  }
  return merged
}

// → { ops, links, forget, changes, deletes }
//   ops:    changes for apply_trilium_changes(), parents first
//   links:  links to store ({ kind, app_id, note_id, fingerprint, state, blob_id }); fingerprint ''
//           makes the following write correct the note in Trilium
//   forget: links that go ({ key, note_id }) – their notes are no longer in the tree
export function mergeTrees({ data, links, read, newId }) {
  const nodes = desiredTree(data).filter((node) => FIELDS[node.kind])
  const appByKey = new Map(nodes.map((node) => [node.key, stateOfNode(node)]))
  const rowByKey = new Map()
  for (const [kind, rows] of [['group', data.groups], ['list', data.lists], ['task', data.tasks], ['step', data.steps]]) {
    for (const row of rows ?? []) rowByKey.set(`${kind}:${row.id}`, row)
  }
  const linkByKey = new Map(links.map((link) => [linkKey(link), link]))
  const triByKey = new Map(read.items.filter((item) => FIELDS[item.kind]).map((item) => [item.key, item]))
  const keys = new Set([...appByKey.keys(), ...triByKey.keys(), ...[...linkByKey.keys()].filter((key) => FIELDS[kindOf(key)])])

  // 1. what happens to each item, and its state afterwards
  const plan = new Map()
  for (const key of keys) {
    const kind = kindOf(key)
    const app = appByKey.get(key) ?? null
    const triItem = triByKey.get(key)
    const tri = triItem?.state ?? null
    const link = linkByKey.get(key)
    const base = link?.state ?? null
    const synced = Date.parse(link?.synced_at ?? '') || 0
    const appTime = Date.parse(rowByKey.get(key)?.updated_at ?? '') || 0
    const edited = (state, time) => (base ? changedFields(kind, state, base).length > 0 : time > synced)
    let action
    let state = null
    if (app && tri) {
      action = 'both'
      state = mergeFields(kind, app, tri, base, appTime >= (triItem.time ?? 0))
    } else if (app) {
      // without a link it is new in the app and gets written
      action = !link ? 'app' : edited(app, appTime) ? 'keep' : 'delete'
      state = app
    } else if (tri) {
      action = triItem.how === 'new' || !link ? 'create' : edited(tri, triItem.time) ? 'restore' : 'drop'
      state = tri
    } else {
      action = 'forget'
    }
    plan.set(key, { key, kind, action, state, app, tri, triItem, link, base })
  }

  // 2. an item that stays keeps its parents
  const exists = (entry) => ['both', 'app', 'keep', 'create', 'restore'].includes(entry.action)
  for (let changed = true; changed; ) {
    changed = false
    for (const entry of plan.values()) {
      if (!exists(entry)) continue
      const parent = plan.get(requiredItem(entry.state.parent))
      if (parent?.action === 'delete') parent.action = 'keep'
      else if (parent?.action === 'drop') parent.action = 'restore'
      else continue
      changed = true
    }
  }

  // 3. order: where Trilium's order changed, it is taken
  const position = new Map()
  const reordered = new Set()
  const byParent = new Map()
  for (const item of read.items) {
    if (!FIELDS[item.kind] || plan.get(item.key)?.action === 'drop') continue
    if (!byParent.has(item.parentKey)) byParent.set(item.parentKey, [])
    byParent.get(item.parentKey).push(item)
  }
  for (const [parentKey, children] of byParent) {
    if (parentKey.startsWith('done:')) continue // done tasks are ordered by when they were ticked off
    let lastPos = -Infinity
    const changed = children.some((item) => {
      const entry = plan.get(item.key)
      const base = entry.base
      if (item.how !== 'linked' || !base || base.parent !== parentKey || entry.action === 'restore') return true
      const out = base.pos < lastPos
      lastPos = base.pos
      return out
    })
    if (!changed) continue
    reordered.add(parentKey)
    children.forEach((item, index) => {
      if (plan.get(item.key).state.parent === parentKey) position.set(item.key, index + 1)
    })
  }

  // 4. the changes for the app
  const ops = []
  const upserts = []
  const deletes = []
  for (const entry of plan.values()) {
    const row = rowByKey.get(entry.key)
    if (entry.action === 'delete') {
      deletes.push({ op: `delete_${entry.kind}`, id: idOf(entry.key) })
      continue
    }
    if (!['both', 'create', 'restore'].includes(entry.action)) continue
    const wanted = toRow(entry.kind, idOf(entry.key), entry.state, row, position.get(entry.key), entry.app)
    const missing = !row || entry.action === 'restore'
    if (!missing && sameRow(entry.kind, wanted, row)) continue
    upserts.push(wanted)
    // ticked off in Trilium: a repeating task gets its next task, like in the app
    if (entry.kind === 'task' && wanted.completed && !missing && !row.completed_at && wanted.repeat_rule) {
      wanted.completed = false
      upserts.push({ op: 'complete_repeating', id: wanted.id, next_id: newId(), next_due: nextDueDate(wanted.repeat_rule, wanted.due_date ?? data.today) })
    }
  }
  const rank = { group: 0, list: 1, task: 2, step: 3, complete: 4 }
  const rankOf = (op) => rank[op.op === 'complete_repeating' ? 'complete' : op.op.replace(/^(upsert|delete)_/, '')]
  ops.push(...stable(upserts, (a, b) => rankOf(a) - rankOf(b)), ...stable(deletes, (a, b) => rankOf(b) - rankOf(a)))

  // 5. the links
  const out = []
  const forget = []
  for (const entry of plan.values()) {
    const { link, triItem } = entry
    if (entry.action === 'forget' || ((entry.action === 'delete' || entry.action === 'keep') && link && !triItem)) {
      // not in the tree any more: a kept item gets a new note, the old one stays where the owner put it
      if (link) forget.push({ key: entry.key, note_id: link.note_id })
      continue
    }
    if (!triItem || entry.action === 'drop') continue
    const state = { ...entry.state, pos: entry.base?.pos ?? null }
    const blob = read.blobs.get(triItem.noteId) ?? null
    const force = triItem.how !== 'linked' || !entry.base || changedFields(entry.kind, triItem.state, entry.state).length > 0 || changedFields(entry.kind, triItem.state, entry.base).length > 0 || reordered.has(triItem.parentKey)
    if (force) out.push({ kind: entry.kind, app_id: idOf(entry.key), note_id: triItem.noteId, fingerprint: '', state, blob_id: blob })
    else if (link && (link.blob_id ?? null) !== blob) out.push({ ...pick(link), blob_id: blob })
  }
  // fixed notes ("Ungrouped", "No list", "✓ Done") found by their label
  for (const item of read.items) {
    if (FIELDS[item.kind]) continue
    const link = linkByKey.get(item.key)
    if (link?.note_id === item.noteId) continue
    if (item.kind === 'done' && item.appId && !['both', 'app', 'keep', 'create', 'restore'].includes(plan.get(`list:${item.appId}`)?.action)) continue
    out.push({ kind: item.kind, app_id: item.appId, note_id: item.noteId, fingerprint: '', state: null, blob_id: null })
  }
  // for the safety brake: items deleted in the app, and notes the following
  // write deletes in Trilium (done tasks leaving after 7 days don't count)
  const deleteCount = deletesOps(ops) + [...plan.values()].filter((entry) => entry.action === 'drop' && !String(entry.base?.parent ?? '').startsWith('done:')).length
  return { ops, links: out, forget, changes: ops.length, deletes: deleteCount }
}

const deletesOps = (ops) => ops.filter((op) => op.op.startsWith('delete_')).length
const pick = (link) => ({ kind: link.kind, app_id: link.app_id, note_id: link.note_id, fingerprint: link.fingerprint, state: link.state ?? null, blob_id: link.blob_id ?? null })
const stable = (list, compare) => list.map((item, index) => [item, index]).sort((a, b) => compare(a[0], b[0]) || a[1] - b[1]).map(([item]) => item)

function toRow(kind, id, state, row, position, app) {
  const pos = position ?? row?.position ?? 0
  const parent = state.parent
  // the app's own title stays as typed when it didn't change
  const title = (max) => (row && app && app.title === state.title ? (row.name ?? row.title) : clip(state.title, max))
  switch (kind) {
    case 'group':
      return { op: 'upsert_group', id, name: title(60), position: pos }
    case 'list':
      return { op: 'upsert_list', id, name: title(60), group_id: parent.startsWith('group:') ? idOf(parent) : null, color: state.color ?? row?.color ?? 'amber', position: pos }
    case 'task': {
      // the app's rule stays when the label still says the same
      const repeat = row && repeatLabel(row.repeat_rule) === state.repeat ? row.repeat_rule : parseRepeat(state.repeat)
      return {
        op: 'upsert_task', id, list_id: listOf(parent), title: title(255),
        // the app's own text stays as typed when it didn't change
        notes: row && app && app.text === state.text ? row.notes : String(state.text ?? '').slice(0, 10000),
        due_date: state.due ?? null, important: Boolean(state.important), repeat_rule: repeat ?? null, completed: parent.startsWith('done:'), position: pos,
      }
    }
    default:
      return { op: 'upsert_step', id, task_id: idOf(parent), title: title(255), done: Boolean(state.done), position: pos }
  }
}

function sameRow(kind, wanted, row) {
  const same = (field) => (wanted[field] ?? null) === (row[field] ?? null)
  switch (kind) {
    case 'group':
      return same('name') && same('position')
    case 'list':
      return same('name') && same('group_id') && same('color') && same('position')
    case 'task':
      return ['list_id', 'title', 'notes', 'due_date', 'important', 'position'].every(same) && wanted.completed === Boolean(row.completed_at) && JSON.stringify(wanted.repeat_rule ?? null) === JSON.stringify(row.repeat_rule ?? null)
    default:
      return same('task_id') && same('title') && same('done') && same('position')
  }
}
