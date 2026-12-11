import { describe, expect, it } from 'vitest'
import { mergeShopping, openAfter } from './shoppingMerge.js'

// v4.1 (owner, Step 44): what Trilium's changes to the shopping note do in the app.
const SYNCED = '2026-12-11T10:00:00.000Z'
const BEFORE = '2026-12-11T09:00:00.000Z'
const AFTER = '2026-12-11T11:00:00.000Z'

const item = (id, title, position, extra = {}) => ({ id, title, position, ticked_at: null, updated_at: BEFORE, ...extra })
const lines = (...titles) => titles.map((title) => (typeof title === 'string' ? { title, checked: false } : title))
const baseOf = (...entries) => ({ synced_at: SYNCED, entries: entries.map(([id, title]) => ({ id, title })) })

function setup(items = [item('m', 'Milk', 1), item('t', 'Tomatoes', 2), item('s', 'Soap', 3)]) {
  let ids = 0
  const newId = () => `new-${++ids}`
  const base = baseOf(...items.filter((row) => !row.ticked_at).map((row) => [row.id, row.title]))
  return { items, base, newId }
}

describe('mergeShopping', () => {
  it('nothing changed → no ops', () => {
    const { items, base, newId } = setup()
    expect(mergeShopping({ items, base, lines: lines('Milk', 'Tomatoes', 'Soap'), newId })).toEqual({ ops: [], notice: null })
  })

  it('a ticked box ticks the item', () => {
    const { items, base, newId } = setup()
    expect(mergeShopping({ items, base, lines: lines('Milk', { title: 'Tomatoes', checked: true }, 'Soap'), newId }).ops).toEqual([{ op: 'tick', id: 't' }])
  })

  it('a deleted line ticks the item', () => {
    const { items, base, newId } = setup()
    expect(mergeShopping({ items, base, lines: lines('Milk', 'Tomatoes'), newId }).ops).toEqual([{ op: 'tick', id: 's' }])
  })

  it('a new line is a new item at the end; one already ticked is ignored', () => {
    const { items, base, newId } = setup()
    expect(mergeShopping({ items, base, lines: lines('Milk', 'Bread', 'Tomatoes', 'Soap', { title: 'Done already', checked: true }), newId }).ops).toEqual([
      { op: 'add', id: 'new-1', title: 'Bread', position: 4 },
    ])
  })

  it('a line changed in place is a rename', () => {
    const { items, base, newId } = setup()
    expect(mergeShopping({ items, base, lines: lines('Milk', 'Cherry tomatoes', 'Soap'), newId }).ops).toEqual([{ op: 'rename', id: 't', title: 'Cherry tomatoes' }])
    // renamed and ticked: both
    expect(mergeShopping({ items, base, lines: lines('Milk', { title: 'Cherry tomatoes', checked: true }, 'Soap'), newId }).ops).toEqual([
      { op: 'rename', id: 't', title: 'Cherry tomatoes' },
      { op: 'tick', id: 't' },
    ])
    // only case or spaces changed: no rename
    expect(mergeShopping({ items, base, lines: lines('milk', 'Tomatoes ', 'Soap'), newId }).ops).toEqual([])
  })

  it('two changed lines for one removed: removed and added, no guessing', () => {
    const { items, base, newId } = setup()
    expect(mergeShopping({ items, base, lines: lines('Milk', 'X', 'Y', 'Soap'), newId }).ops).toEqual([
      { op: 'tick', id: 't' },
      { op: 'add', id: 'new-1', title: 'X', position: 4 },
      { op: 'add', id: 'new-2', title: 'Y', position: 5 },
    ])
  })

  it('duplicates are matched in order', () => {
    const { items, base, newId } = setup([item('m1', 'Milk', 1), item('m2', 'Milk', 2)])
    expect(mergeShopping({ items, base, lines: lines('Milk'), newId }).ops).toEqual([{ op: 'tick', id: 'm2' }])
  })

  it('moved lines are not changes', () => {
    const { items, base, newId } = setup()
    expect(mergeShopping({ items, base, lines: lines('Soap', 'Milk', 'Tomatoes'), newId }).ops).toEqual([])
  })

  it('the app wins when the item changed there since the last sync', () => {
    const { base, newId } = setup()
    const items = [item('m', 'Milk', 1), item('t', 'Tomatoes', 2, { updated_at: AFTER }), item('s', 'Soap', 3)]
    expect(mergeShopping({ items, base, lines: lines('Milk', 'Cherry tomatoes', 'Soap'), newId }).ops).toEqual([])
    expect(mergeShopping({ items, base, lines: lines('Milk', 'Soap'), newId }).ops).toEqual([])
    expect(mergeShopping({ items, base, lines: lines('Milk', { title: 'Tomatoes', checked: true }, 'Soap'), newId }).ops).toEqual([])
  })

  it('an item ticked or deleted in the app is not touched again', () => {
    const { base, newId } = setup()
    const items = [item('m', 'Milk', 1), item('t', 'Tomatoes', 2, { ticked_at: AFTER, updated_at: AFTER })]
    // Tomatoes still in the note, Soap deleted in the app: the note line is not a new item
    expect(mergeShopping({ items, base, lines: lines('Milk', 'Tomatoes', 'Soap'), newId }).ops).toEqual([])
  })

  it('first sync: lines are matched to open items by name, the rest are new', () => {
    const { items, newId } = setup()
    expect(mergeShopping({ items, base: null, lines: lines('milk', 'Bread', { title: 'Soap', checked: true }), newId }).ops).toEqual([
      { op: 'add', id: 'new-1', title: 'Bread', position: 4 },
    ])
  })

  it('an emptied note changes nothing when 5 or more items are open', () => {
    const five = [1, 2, 3, 4, 5].map((n) => item(`i${n}`, `Item ${n}`, n))
    const { items, base, newId } = setup(five)
    expect(mergeShopping({ items, base, lines: [], newId })).toEqual({ ops: [], notice: 'emptied' })
    const four = setup(five.slice(0, 4))
    expect(mergeShopping({ items: four.items, base: four.base, lines: [], newId }).ops).toEqual(four.items.map((row) => ({ op: 'tick', id: row.id })))
  })

  it('titles are cleaned', () => {
    const { items, base, newId } = setup()
    const [add] = mergeShopping({ items, base, lines: lines('Milk', 'Tomatoes', 'Soap', 'x'.repeat(250)), newId }).ops
    expect(add.title).toHaveLength(200)
  })
})

describe('openAfter', () => {
  it('lists the open items in the app order after the changes', () => {
    const items = [item('m', 'Milk', 1), item('t', 'Tomatoes', 2), item('s', 'Soap', 3), item('x', 'Done', 0, { ticked_at: BEFORE })]
    const ops = [
      { op: 'tick', id: 't' },
      { op: 'rename', id: 'm', title: 'Oat milk' },
      { op: 'add', id: 'b', title: 'Bread', position: 4 },
    ]
    expect(openAfter(items, ops)).toEqual([
      { id: 'm', title: 'Oat milk' },
      { id: 's', title: 'Soap' },
      { id: 'b', title: 'Bread' },
    ])
  })
})
