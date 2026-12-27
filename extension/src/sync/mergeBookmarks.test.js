import { describe, expect, it } from 'vitest'
import { mergeBookmarks, newPositions } from './mergeBookmarks.js'
import { needsConsent } from './safety.js'

// A small simulated Brave and Habits: `sync` works out the changes, carries
// them out on both, and remembers the state – as the extension does.
function world() {
  let counter = 0
  const next = (prefix) => `${prefix}${++counter}`
  const state = { habits: [], base: [] }
  const makeBrave = () => ({ nodes: [], base: [] })

  function sync(brave, { areas = ['bar', 'other', 'mobile'], onlyPlan = false } = {}) {
    const habits = [...state.habits].sort((a, b) => a.position - b.position)
    const plan = mergeBookmarks({ base: brave.base, brave: brave.nodes, habits, areas, newId: () => next('h') })
    if (onlyPlan) return plan
    const saved = new Map(plan.toHabits.save.map((row) => [row.id, { id: row.id, parent: row.parent_id ?? row.area, kind: row.kind, title: row.title, url: row.url, position: row.position }]))
    state.habits = [...state.habits.filter((row) => !saved.has(row.id) && !plan.toHabits.remove.includes(row.id)), ...saved.values()]
    const nodeOf = new Map(plan.items.map((item) => [item.id, item.node ?? next('n')]))
    const place = (parent) => nodeOf.get(parent) ?? parent
    const untouched = brave.nodes.filter((node) => plan.kept.some((entry) => entry.node === node.id))
    brave.nodes = [...plan.items.map((item) => ({ id: nodeOf.get(item.id), parent: place(item.parent), kind: item.kind, title: item.title, url: item.url })), ...untouched]
    brave.base = [...plan.items.map((item) => ({ id: item.id, node: nodeOf.get(item.id), parent: item.parent, kind: item.kind, brave: { title: item.title, url: item.url }, habits: { title: item.title, url: item.url } })), ...plan.kept]
    return plan
  }

  const add = (brave, title, parent = 'bar', kind = 'link', at = brave.nodes.length) => {
    const node = { id: next('n'), parent, kind, title, url: kind === 'link' ? `https://${title}.example/` : undefined }
    brave.nodes.splice(at, 0, node)
    return node.id
  }
  const addRow = (title, parent = 'bar', kind = 'link', position = state.habits.length + 1) => {
    const row = { id: next('h'), parent, kind, title, url: kind === 'link' ? `https://${title}.example/` : undefined, position }
    state.habits.push(row)
    return row.id
  }
  const row = (title) => state.habits.find((item) => item.title === title)
  const node = (brave, title) => brave.nodes.find((item) => item.title === title)
  const removeNode = (brave, title) => {
    const gone = new Set([node(brave, title).id])
    for (let size = 0; size !== gone.size; ) {
      size = gone.size
      for (const item of brave.nodes) if (gone.has(item.parent)) gone.add(item.id)
    }
    brave.nodes = brave.nodes.filter((item) => !gone.has(item.id))
  }
  const removeRow = (title) => {
    const gone = new Set([row(title).id])
    for (let size = 0; size !== gone.size; ) {
      size = gone.size
      for (const item of state.habits) if (gone.has(item.parent)) gone.add(item.id)
    }
    state.habits = state.habits.filter((item) => !gone.has(item.id))
  }
  return { state, makeBrave, sync, add, addRow, row, node, removeNode, removeRow }
}

// "bar/Travel/sbb" for every bookmark, in order
function paths(list) {
  const byId = new Map(list.map((item) => [item.id, item]))
  const places = new Map()
  for (const item of list) places.set(item.parent, [...(places.get(item.parent) ?? []), item])
  const walk = (place, prefix) => (places.get(place) ?? []).flatMap((item) => [`${prefix}/${item.title}`, ...walk(item.id, `${prefix}/${item.title}`)])
  const all = ['bar', 'other', 'mobile'].flatMap((area) => walk(area, area))
  expect(all.length, 'nothing hangs in the air').toBe(byId.size)
  return all
}
const inHabits = (w) => paths([...w.state.habits].sort((a, b) => a.position - b.position))
const isQuiet = (plan) => expect({ save: plan.toHabits.save, remove: plan.toHabits.remove, create: plan.toBrave.create, change: plan.toBrave.change, move: [...plan.toBrave.move], gone: plan.toBrave.remove, order: plan.toBrave.order }).toEqual({ save: [], remove: [], create: [], change: [], move: [], gone: [], order: [] })

describe('the first sync only merges', () => {
  it('both keep everything; the same address in the same folder is one', () => {
    const w = world()
    const brave = w.makeBrave()
    const travel = w.add(brave, 'Travel', 'bar', 'folder')
    w.add(brave, 'sbb', travel)
    w.add(brave, 'news')
    const row = w.addRow('Travel', 'bar', 'folder')
    w.addRow('sbb', row)
    w.addRow('parks', row)
    w.addRow('news', 'other')
    const plan = w.sync(brave)
    expect(plan.toHabits.remove).toEqual([])
    expect(plan.toBrave.remove).toEqual([])
    expect(paths(brave.nodes)).toEqual(['bar/Travel', 'bar/Travel/sbb', 'bar/Travel/parks', 'bar/news', 'other/news'])
    expect(inHabits(w)).toEqual(paths(brave.nodes))
    isQuiet(w.sync(brave, { onlyPlan: true }))
  })

  it('two copies in one folder stay two – in every browser', () => {
    const w = world()
    const [a, b] = [w.makeBrave(), w.makeBrave()]
    for (const brave of [a, b]) for (let i = 0; i < 2; i++) w.add(brave, 'twice')
    w.sync(a)
    w.sync(b)
    w.sync(a)
    expect(inHabits(w)).toEqual(['bar/twice', 'bar/twice'])
    expect(paths(a.nodes)).toEqual(['bar/twice', 'bar/twice'])
  })

  it('a sync cut off after Habits was changed is finished, not doubled', () => {
    const w = world()
    const brave = w.makeBrave()
    const travel = w.add(brave, 'Travel', 'bar', 'folder')
    w.add(brave, 'sbb', travel)
    const nodes = brave.nodes
    w.sync(brave)
    brave.nodes = nodes // nothing was remembered or changed in Brave
    brave.base = []
    isQuiet(w.sync(brave, { onlyPlan: true }))
  })
})

describe('changes in one place reach the other', () => {
  function two() {
    const w = world()
    const [a, b] = [w.makeBrave(), w.makeBrave()]
    const travel = w.add(a, 'Travel', 'bar', 'folder')
    for (const title of ['one', 'two', 'three']) w.add(a, title, travel)
    w.add(a, 'news', 'other')
    w.sync(a)
    w.sync(b)
    return { w, a, b }
  }
  const settle = (w, a, b) => {
    w.sync(a)
    w.sync(b)
    w.sync(a)
    expect(paths(b.nodes)).toEqual(paths(a.nodes))
    expect(inHabits(w)).toEqual(paths(a.nodes))
    isQuiet(w.sync(a, { onlyPlan: true }))
    isQuiet(w.sync(b, { onlyPlan: true }))
    return paths(a.nodes)
  }

  it('add, rename, move, delete – from one Brave to the other', () => {
    const { w, a, b } = two()
    w.add(a, 'new', w.node(a, 'Travel').id, 'link', a.nodes.indexOf(w.node(a, 'two')))
    w.node(a, 'news').title = 'News!'
    w.node(a, 'three').parent = 'other'
    w.removeNode(a, 'two')
    expect(settle(w, a, b)).toEqual(['bar/Travel', 'bar/Travel/one', 'bar/Travel/new', 'other/News!', 'other/three'])
  })

  it('a new order travels, from Brave and from Habits', () => {
    const { w, a, b } = two()
    const three = w.node(a, 'three')
    a.nodes = [three, ...a.nodes.filter((item) => item !== three)]
    expect(settle(w, a, b).slice(1, 4)).toEqual(['bar/Travel/three', 'bar/Travel/one', 'bar/Travel/two'])
    w.row('two').position = -5
    expect(settle(w, a, b).slice(1, 4)).toEqual(['bar/Travel/two', 'bar/Travel/three', 'bar/Travel/one'])
  })

  it('both changed the text: Habits counts', () => {
    const { w, a, b } = two()
    w.node(a, 'one').title = 'from Brave'
    w.row('one').title = 'from Habits'
    expect(settle(w, a, b)).toContain('bar/Travel/from Habits')
  })

  it('deleted here, changed there: it stays', () => {
    const { w, a, b } = two()
    w.removeNode(a, 'one')
    w.row('one').title = 'one, better'
    w.removeRow('two')
    w.node(a, 'two').title = 'two, better'
    expect(settle(w, a, b)).toEqual(['bar/Travel', 'bar/Travel/two, better', 'bar/Travel/one, better', 'bar/Travel/three', 'other/news'])
  })

  it('a deleted folder stays with just the bookmark that was added elsewhere', () => {
    const { w, a, b } = two()
    w.removeRow('Travel')
    w.add(b, 'late', w.node(b, 'Travel').id)
    w.sync(b)
    expect(settle(w, a, b)).toEqual(['bar/Travel', 'bar/Travel/late', 'other/news'])
  })

  it('added in both at the same time: one', () => {
    const { w, a, b } = two()
    w.add(a, 'same', w.node(a, 'Travel').id)
    w.add(b, 'same', w.node(b, 'Travel').id)
    expect(settle(w, a, b).filter((path) => path.endsWith('/same'))).toHaveLength(1)
  })

  it('two folders moved into each other: no circle, nothing lost', () => {
    const w = world()
    const [a, b] = [w.makeBrave(), w.makeBrave()]
    const left = w.add(a, 'Left', 'bar', 'folder')
    const right = w.add(a, 'Right', 'bar', 'folder')
    w.add(a, 'l', left)
    w.add(a, 'r', right)
    w.sync(a)
    w.sync(b)
    w.node(a, 'Left').parent = right
    w.row('Right').parent = w.row('Left').id
    expect(settle(w, a, b)).toEqual(['bar/Left', 'bar/Left/l', 'bar/Left/Right', 'bar/Left/Right/r'])
  })

  it('a browser that was off for months doesn’t bring deleted bookmarks back', () => {
    const { w, a, b } = two()
    w.removeNode(a, 'one')
    w.sync(a) // … and purged in Habits long ago
    const plan = w.sync(b)
    expect(plan.toBrave.remove).toHaveLength(1)
    expect(inHabits(w)).not.toContain('bar/Travel/one')
  })

  it('“Mobile bookmarks” that Brave doesn’t show are left alone', () => {
    const { w, a, b } = two()
    w.addRow('phone', 'mobile')
    w.sync(b)
    const shown = { areas: ['bar', 'other'] }
    isQuiet(w.sync(a, { ...shown, onlyPlan: true }))
    b.nodes = b.nodes.filter((item) => item.parent !== 'mobile')
    const plan = w.sync(b, { ...shown, onlyPlan: true })
    expect(plan.toHabits.remove).toEqual([])
    expect(plan.kept).toHaveLength(1)
  })

  it('Brave writes a title a little differently: no endless back and forth', () => {
    const { w, a } = two()
    w.row('one').title = 'one  spaced'
    w.sync(a)
    w.node(a, 'one  spaced').title = 'one spaced'
    a.base.find((entry) => entry.habits.title === 'one  spaced').brave.title = 'one spaced'
    isQuiet(w.sync(a, { onlyPlan: true }))
  })
})

// Many random changes in three Braves and Habits: afterwards all are the same,
// quiet, and nothing that nobody deleted is missing.
describe('any mix of changes', () => {
  it.each(Array.from({ length: 150 }, (_, seed) => seed + 1))('run %i', (seed) => {
    let value = seed * 7919
    const random = (max) => {
      value = (value * 1103515245 + 12345) % 2147483648
      return Math.floor((value / 2147483648) * max)
    }
    const w = world()
    const braves = [w.makeBrave(), w.makeBrave(), w.makeBrave()]
    const deleted = new Set()
    const added = new Set()
    let n = 0
    for (let round = 0; round < 12; round++) {
      for (let step = 0; step < 4; step++) {
        const brave = braves[random(3)]
        const target = random(4) === 0 ? null : brave
        const list = target ? target.nodes : w.state.habits
        const folders = [...list.filter((item) => item.kind === 'folder').map((item) => item.id), 'bar', 'other']
        const parent = folders[random(folders.length)]
        const what = random(6)
        const some = list[random(Math.max(1, list.length))]
        if (what <= 2 || !some) {
          const title = `t${++n}`
          const kind = random(3) === 0 ? 'folder' : 'link'
          added.add(title)
          if (target) w.add(target, title, parent, kind, random(list.length + 1))
          else w.addRow(title, parent, kind, random(20))
        } else if (what === 3) {
          const down = new Set([some.id])
          for (let size = 0; size !== down.size; ) {
            size = down.size
            for (const item of list) if (down.has(item.parent)) down.add(item.id)
          }
          if (!down.has(parent)) some.parent = parent
        } else if (what === 4) {
          const names = (items) => new Set(items.map((item) => item.title))
          const before = names(list)
          if (target) w.removeNode(target, some.title)
          else w.removeRow(some.title)
          const after = names(target ? target.nodes : w.state.habits)
          for (const title of before) if (!after.has(title)) deleted.add(title)
        } else if (target) {
          target.nodes = [...target.nodes.slice(1), target.nodes[0]]
        } else some.position = random(20)
      }
      w.sync(braves[random(3)])
    }
    for (let round = 0; round < 2; round++) for (const brave of braves) w.sync(brave)
    const result = inHabits(w)
    for (const brave of braves) {
      expect(paths(brave.nodes)).toEqual(result)
      isQuiet(w.sync(brave, { onlyPlan: true }))
    }
    const titles = w.state.habits.map((item) => item.title)
    expect(new Set(titles).size).toBe(titles.length)
    for (const title of added) if (!deleted.has(title)) expect(titles).toContain(title)
  })
})

describe('newPositions', () => {
  it('keeps rising positions and fits new ones between', () => {
    expect(newPositions([1, null, 2])).toEqual([1, 1.5, 2])
    expect(newPositions([null, null])).toEqual([1, 2])
    expect(newPositions([null, 5])).toEqual([4, 5])
    expect(newPositions([5, null, null])).toEqual([5, 6, 7])
  })
  it('numbers anew when the order changed or nothing fits between', () => {
    expect(newPositions([3, 1, 2])).toEqual([1, 2, 3])
    expect(newPositions([1, null, 1 + Number.EPSILON])).toEqual([1, 2, 3])
  })
})

describe('the brake', () => {
  const ids = (count) => Array.from({ length: count }, (_, index) => `id${index}`)
  it('asks above 20 deletions, and when everything would go', () => {
    expect(needsConsent({ deletions: ids(20), had: 100 })).toBe(false)
    expect(needsConsent({ deletions: ids(21), had: 100 })).toBe(true)
    expect(needsConsent({ deletions: ids(5), had: 5 })).toBe(true)
    expect(needsConsent({ deletions: ids(1), had: 1 })).toBe(false)
    expect(needsConsent({ deletions: [], had: 0 })).toBe(false)
  })
  it('a yes counts only for the deletions that were shown', () => {
    expect(needsConsent({ deletions: ids(30), had: 100, agreed: ids(30) })).toBe(false)
    expect(needsConsent({ deletions: ids(31), had: 100, agreed: ids(30) })).toBe(true)
  })
})
