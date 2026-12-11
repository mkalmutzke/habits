// v4.1 (owner, Step 44): what the changes made to the shopping note in Trilium
// do in the app. The note has no hidden ids, so its lines are compared with
// what the last sync wrote into it (the "base", stored per user):
//   - a line found again (same text, case and spaces aside) is the same item –
//     in its place or moved (the order always comes from the app)
//   - between two lines found again: as many changed lines as missing ones →
//     renamed in place; otherwise the missing ones were deleted and the
//     others are new
//   - ticked box → item ticked; deleted line → item ticked (owner: 1a);
//     new line → new item at the end; a new line already ticked is ignored
//   - the app leads: an item changed in the app since the last sync, or
//     ticked or deleted there, is not touched
//   - a note emptied completely while 5 or more items are open changes
//     nothing (safety): the next write puts the list back
// Plain code, no network.

import { noteKey } from './shoppingNote.js'

const MAX_TITLE = 200
const EMPTIED_MIN = 5
const clip = (title) => String(title).trim().slice(0, MAX_TITLE)

// → { ops, notice }: ops for apply_shopping_changes(), notice 'emptied' or null
export function mergeShopping({ items, base, lines, newId }) {
  const open = items.filter((row) => !row.ticked_at).sort((a, b) => a.position - b.position)
  const openById = new Map(open.map((row) => [row.id, row]))
  const entries = base?.entries ?? []
  if (base && lines.length === 0 && open.length >= EMPTIED_MIN && entries.length >= EMPTIED_MIN) return { ops: [], notice: 'emptied' }

  const used = new Set() // line indexes found again
  const ops = []
  const newLines = []

  if (!base) {
    // first sync with this note: lines are matched to open items by name; the rest are new
    const taken = new Set()
    lines.forEach((line, index) => {
      const match = open.find((row) => !taken.has(row.id) && noteKey(row.title) === noteKey(line.title))
      if (match) taken.add(match.id)
      else newLines.push(index)
    })
  } else {
    // 1. anchors: each base entry found again in the note, in order
    const anchorLine = entries.map(() => -1)
    let last = -1
    entries.forEach((entry, k) => {
      const key = noteKey(entry.title)
      const find = (from) => lines.findIndex((line, index) => index > from && !used.has(index) && noteKey(line.title) === key)
      let index = find(last)
      if (index < 0) index = find(-1) // moved up
      else last = index
      if (index >= 0) {
        used.add(index)
        anchorLine[k] = index
      }
    })

    // 2. gaps between anchors: missing entries and unmatched lines
    const gaps = []
    let gap = { after: -1, entries: [] }
    entries.forEach((entry, k) => {
      if (anchorLine[k] < 0) {
        gap.entries.push(k)
        return
      }
      gaps.push({ ...gap, before: anchorLine[k], lines: [] })
      gap = { after: anchorLine[k], entries: [] }
    })
    gaps.push({ ...gap, before: Infinity, lines: [] })
    lines.forEach((line, index) => {
      if (used.has(index)) return
      const home = gaps.find((candidate) => candidate.after < index && index < candidate.before)
      if (home) home.lines.push(index)
      else newLines.push(index)
    })

    // 3. what each base entry's line says
    const result = entries.map(() => ({ line: -1 }))
    entries.forEach((_, k) => (result[k].line = anchorLine[k]))
    for (const candidate of gaps) {
      if (candidate.entries.length === candidate.lines.length) {
        candidate.entries.forEach((k, n) => (result[k].line = candidate.lines[n]))
      } else {
        newLines.push(...candidate.lines)
      }
    }

    const changedInApp = (row) => Date.parse(row.updated_at ?? '') > Date.parse(base.synced_at ?? '')
    entries.forEach((entry, k) => {
      const row = openById.get(entry.id)
      if (!row || changedInApp(row)) return // the app leads
      const line = lines[result[k].line]
      if (!line) {
        ops.push({ op: 'tick', id: row.id })
        return
      }
      if (noteKey(line.title) !== noteKey(entry.title)) ops.push({ op: 'rename', id: row.id, title: clip(line.title) })
      if (line.checked) ops.push({ op: 'tick', id: row.id })
    })
  }

  // 4. new lines: new items at the end, in the note's order
  let position = Math.max(0, ...items.map((row) => row.position ?? 0))
  for (const index of newLines.sort((a, b) => a - b)) {
    const line = lines[index]
    if (line.checked) continue
    ops.push({ op: 'add', id: newId(), title: clip(line.title), position: ++position })
  }
  return { ops, notice: null }
}

// The open items, in the app's order, once the ops are done → [{ id, title }]
export function openAfter(items, ops) {
  const rows = new Map(items.map((row) => [row.id, { ...row }]))
  for (const op of ops) {
    if (op.op === 'tick' && rows.has(op.id)) rows.get(op.id).ticked_at = 'now'
    else if (op.op === 'rename' && rows.has(op.id)) rows.get(op.id).title = op.title
    else if (op.op === 'add') rows.set(op.id, { id: op.id, title: op.title, position: op.position, ticked_at: null })
  }
  return [...rows.values()]
    .filter((row) => !row.ticked_at)
    .sort((a, b) => a.position - b.position)
    .map(({ id, title }) => ({ id, title }))
}
