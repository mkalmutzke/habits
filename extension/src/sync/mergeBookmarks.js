// The rules of the two-way bookmark sync (v4.4) – plain functions without any
// browser code, so every safety rule has a test (mergeBookmarks.test.js).
//
// Three pictures of the same bookmarks are compared:
//   brave   what this browser has now:  [{ id, parent, kind, title, url }] in order
//   habits  what Habits has now:        [{ id, parent, kind, title, url, position }] in order
//   base    what both had after the last sync:
//           [{ id, node, parent, kind, brave: { title, url }, habits: { title, url } }] in order
// `parent` is the id of a folder on that side, or an area ('bar', 'other',
// 'mobile'); in `base` it is a Habits id or an area.
//
// With `base` a deletion can be told from an addition: something both sides
// had, and one no longer has, was deleted there. Without `base` (first sync)
// nothing is ever deleted.

import { sameAddress } from '../text.js'

const AREAS = ['bar', 'other', 'mobile']
const isArea = (place) => AREAS.includes(place)
const byId = (list, key = 'id') => new Map(list.map((item) => [item[key], item]))
const same = (a, b) => a.title === b.title && a.url === b.url

function group(list, parentOf) {
  const places = new Map()
  for (const item of list) {
    const parent = parentOf(item)
    if (!places.has(parent)) places.set(parent, [])
    places.get(parent).push(item)
  }
  return places
}

// Everything under `place` in `list`.
function below(list, place) {
  const places = group(list, (item) => item.parent)
  const found = new Set()
  const queue = [place]
  while (queue.length) {
    for (const item of places.get(queue.shift()) ?? []) {
      if (found.has(item.id)) continue
      found.add(item.id)
      queue.push(item.id)
    }
  }
  return found
}

// → { items, toHabits, toBrave, kept }
//   items     the bookmarks as both sides should have them, folders before
//             their contents: [{ id, node, parent, kind, title, url }]
//             (node: null = Brave doesn't have it yet)
//   toHabits  { save: [row…], remove: [id…] }
//   toBrave   { create: [id…], change: [id…], move: Set<id>, remove: [node…], order: [place…] }
//   kept      base entries that weren't compared this time (see below)
// `areas`: the areas this browser shows. Brave hides "Mobile bookmarks" while
// it is empty; what Habits keeps there is then left alone – not seen as deleted.
export function mergeBookmarks({ base = [], brave, habits, areas = AREAS, newId }) {
  const hidden = new Set()
  for (const area of AREAS.filter((name) => !areas.includes(name))) for (const id of below(habits, area)) hidden.add(id)
  const kept = base.filter((entry) => hidden.has(entry.id))
  const keptNodes = new Set(kept.map((entry) => entry.node))
  const known = base.filter((entry) => !hidden.has(entry.id))
  const rows = habits.filter((row) => !hidden.has(row.id))
  const nodes = brave.filter((node) => !keptNodes.has(node.id))
  const rowById = byId(rows)
  const nodeById = byId(nodes)

  // 1. Which bookmark in Brave is which in Habits?
  const pairs = [] // { id, entry, row, node }
  const pairOfNode = new Map()
  const usedRows = new Set()
  function pair(id, entry, row, node) {
    const item = { id, entry, row, node }
    pairs.push(item)
    if (node) pairOfNode.set(node.id, item)
    if (row) usedRows.add(row.id)
    return item
  }
  for (const entry of known) {
    const row = rowById.get(entry.id)
    const node = nodeById.get(entry.node)
    if (row || node) pair(entry.id, entry, row, node)
  }
  // Not seen before: the same address (or folder name) in the same folder is
  // the same bookmark. This also repairs a sync that was cut off half-way.
  const newRows = group(rows.filter((row) => !usedRows.has(row.id)), (row) => row.parent)
  const newNodes = group(nodes.filter((node) => !pairOfNode.has(node.id)), (node) => node.parent)
  const keyOf = (item) => (item.kind === 'folder' ? `folder ${item.title}` : `link ${sameAddress(item.url)}`)
  const queue = [...areas.map((area) => [area, area]), ...pairs.filter((item) => item.row?.kind === 'folder' && item.node).map((item) => [item.row.id, item.node.id])]
  while (queue.length) {
    const [rowPlace, nodePlace] = queue.shift()
    const waiting = group(newRows.get(rowPlace) ?? [], keyOf)
    for (const node of newNodes.get(nodePlace) ?? []) {
      const row = waiting.get(keyOf(node))?.shift()
      if (!row) continue
      pair(row.id, undefined, row, node)
      if (row.kind === 'folder') queue.push([row.id, node.id])
    }
  }
  for (const row of rows) if (!usedRows.has(row.id)) pair(row.id, undefined, row, undefined)
  for (const node of nodes) if (!pairOfNode.has(node.id)) pair(newId(), undefined, undefined, node)

  // 2. What does each one look like, and where is it?
  const placeOfNode = (node) => (isArea(node.parent) ? node.parent : (pairOfNode.get(node.parent)?.id ?? 'other'))
  const items = new Map()
  for (const item of pairs) {
    const { entry, row, node } = item
    const inHabits = row && { title: row.title, url: row.url }
    const inBrave = node && { title: node.title, url: node.url }
    const habitsEdited = !entry || (row && !same(inHabits, entry.habits))
    const braveEdited = entry && node && !same(inBrave, entry.brave)
    const habitsMoved = !entry || (row && row.parent !== entry.parent)
    const braveMoved = entry && node && placeOfNode(node) !== entry.parent
    // deleted on one side: it goes – unless it was changed on the other
    item.alive = !entry || (row && node ? true : row ? habitsEdited || habitsMoved : braveEdited || braveMoved)
    const useHabits = row && (habitsEdited || !braveEdited)
    const placeFromHabits = row && (habitsMoved || !braveMoved)
    items.set(item.id, {
      ...item,
      kind: (row ?? node).kind,
      ...(useHabits ? inHabits : inBrave),
      fromHabits: Boolean(useHabits),
      parent: placeFromHabits ? row.parent : placeOfNode(node),
      movedByBrave: !placeFromHabits && Boolean(row),
    })
  }

  // two moves that together put a folder into itself: Habits' place counts
  for (const item of items.values()) {
    const seen = new Set([item.id])
    for (let up = items.get(item.parent); up; up = items.get(up.parent)) {
      if (!seen.has(up.id)) {
        seen.add(up.id)
        continue
      }
      const circle = [...seen].map((id) => items.get(id))
      const back = circle.filter((one) => one.movedByBrave)
      for (const one of back.length ? back : [item]) {
        one.parent = back.length ? one.row.parent : 'other'
        one.movedByBrave = false
      }
      break
    }
  }

  // a folder with something living in it stays, too
  for (const item of items.values()) {
    if (!item.alive) continue
    for (let up = items.get(item.parent); up && !up.alive; up = items.get(up.parent)) up.alive = true
  }
  const living = [...items.values()].filter((item) => item.alive)
  // (a folder both sides have lost: its contents go to the top)
  for (const item of living) if (!isArea(item.parent) && !items.has(item.parent)) item.parent = 'other'

  // 3. The order in every folder
  const target = group(living, (item) => item.parent)
  const habitsOrder = new Map([...group(rows, (row) => row.parent)].map(([place, list]) => [place, list.map((row) => row.id)]))
  const braveOrder = new Map([...group(nodes, placeOfNode)].map(([place, list]) => [place, list.map((node) => pairOfNode.get(node.id).id)]))
  const baseOrder = new Map([...group(known, (entry) => entry.parent)].map(([place, list]) => [place, list.map((entry) => entry.id)]))
  const ordered = []
  const orderOf = new Map()
  const places = [...areas]
  while (places.length) {
    const place = places.shift()
    const members = new Set((target.get(place) ?? []).map((item) => item.id))
    if (members.size === 0) continue
    const order = mergeOrder(members, baseOrder.get(place) ?? [], habitsOrder.get(place) ?? [], braveOrder.get(place) ?? [])
    orderOf.set(place, order)
    for (const id of order) {
      ordered.push(items.get(id))
      if (items.get(id).kind === 'folder') places.push(id)
    }
  }

  // 4. What has to change on each side
  const toHabits = { save: [], remove: pairs.filter((item) => !items.get(item.id).alive && item.row).map((item) => item.id) }
  const toBrave = { create: [], change: [], move: new Set(), remove: pairs.filter((item) => !items.get(item.id).alive && item.node).map((item) => item.node.id), order: [] }
  for (const [place, order] of orderOf) {
    const positions = newPositions(order.map((id) => (items.get(id).row?.parent === place ? items.get(id).row.position : null)))
    order.forEach((id, index) => {
      const { row, kind, title, url } = items.get(id)
      // Habits gets Brave's text only where Brave's is the one that counts
      const text = items.get(id).fromHabits ? { title: row.title, url: row.url } : { title, url }
      if (row && same(row, text) && row.parent === place && row.position === positions[index]) return
      toHabits.save.push({ id, parent_id: isArea(place) ? null : place, area: isArea(place) ? place : null, kind, ...text, position: positions[index] })
    })
    const now = (braveOrder.get(place) ?? []).filter((id) => items.get(id).alive && items.get(id).parent === place)
    if (order.length !== now.length || order.some((id, index) => id !== now[index])) toBrave.order.push(place)
  }
  for (const item of ordered) {
    if (!item.node) toBrave.create.push(item.id)
    else {
      if (item.fromHabits && needsText(item)) toBrave.change.push(item.id)
      if (placeOfNode(item.node) !== item.parent) toBrave.move.add(item.id)
    }
  }
  return {
    items: ordered.map(({ id, node, parent, kind, title, url }) => ({ id, node: node?.id ?? null, parent, kind, title, url })),
    toHabits,
    toBrave,
    kept,
  }
}

// Does Brave need Habits' text? Not if both are as they were after the last
// sync (Brave may write a title a little differently – that is no change).
function needsText({ entry, row, node, title, url }) {
  if (same(node, { title, url })) return false
  return !(entry && same(row, entry.habits) && same(node, entry.brave))
}

// The order of one folder: Habits' order, unless only Brave's was changed.
// What one side doesn't have goes behind the neighbour it has on the other.
function mergeOrder(members, base, habits, brave) {
  const pick = (list) => list.filter((id) => members.has(id))
  const [inHabits, inBrave] = [pick(habits), pick(brave)]
  const changed = (list) => {
    const common = new Set(base.filter((id) => list.includes(id)))
    const [before, after] = [base.filter((id) => common.has(id)), list.filter((id) => common.has(id))]
    return before.some((id, index) => id !== after[index])
  }
  const [first, second] = changed(inBrave) && !changed(inHabits) ? [inBrave, inHabits] : [inHabits, inBrave]
  const order = [...first]
  const placed = new Set(order)
  second.forEach((id, index) => {
    if (placed.has(id)) return
    placed.add(id)
    // (at the very first sync there is no neighbour to go by: to the end)
    const start = base.length === 0 ? order.length : 0
    order.splice(index === 0 ? start : order.indexOf(second[index - 1]) + 1, 0, id)
  })
  return [...order, ...[...members].filter((id) => !placed.has(id))]
}

// Positions for an order in which some items (null) have none yet. Existing
// ones are kept if they already rise; otherwise the folder is numbered anew.
export function newPositions(positions) {
  const fixed = positions.filter((position) => position !== null)
  const rising = fixed.every((position, index) => index === 0 || position > fixed[index - 1])
  if (rising) {
    const result = [...positions]
    let start = 0
    while (start < result.length) {
      if (result[start] !== null) {
        start += 1
        continue
      }
      let end = start
      while (end < result.length && result[end] === null) end += 1
      const count = end - start
      const before = result[start - 1] ?? (end < result.length ? result[end] - count - 1 : 0)
      const step = end < result.length ? (result[end] - before) / (count + 1) : 1
      for (let index = 0; index < count; index++) result[start + index] = before + step * (index + 1)
      start = end
    }
    if (result.every((position, index) => index === 0 || position > result[index - 1])) return result
  }
  return positions.map((_, index) => index + 1)
}
