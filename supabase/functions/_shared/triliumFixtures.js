// For tests only: the owner's sample to-dos, the tree they give in Trilium,
// a stand-in for the links the database keeps, and an outline reader that
// works with the in-memory Trilium and with a real one.

// as trilium_todo_tree() returns them
export function sampleData() {
  return {
    groups: [
      { id: 'g2', name: 'Home', position: 2 },
      { id: 'g1', name: 'Work', position: 1 },
    ],
    lists: [
      { id: 'l1', group_id: 'g1', name: 'Project X', color: 'teal', position: 1 },
      { id: 'l2', group_id: null, name: 'Shopping ideas', color: 'amber', position: 2 },
    ],
    tasks: [
      { id: 't2', list_id: 'l1', title: 'Send offer', notes: '', due_date: null, important: false, repeat_rule: null, completed_at: '2026-12-06T10:00:00Z', position: 1 },
      { id: 't1', list_id: 'l1', title: 'Call supplier', notes: 'Ask for <price> & date\nsecond line', due_date: '2026-12-10', important: true, repeat_rule: { freq: 'weekly', interval: 2, weekdays: [3, 0] }, completed_at: null, position: 2 },
      { id: 't3', list_id: null, title: 'Renew passport', notes: '', due_date: null, important: false, repeat_rule: null, completed_at: null, position: 1 },
    ],
    steps: [
      { id: 's2', task_id: 't1', title: 'ask price', done: true, position: 2 },
      { id: 's1', task_id: 't1', title: 'find number', done: false, position: 1 },
    ],
  }
}

export const FULL_TREE = [
  'Work',
  '  Project X  #color=teal',
  '    Call supplier  #important #due=2026-12-10 #repeat=weekly/2/mon,thu',
  '      find number',
  '      ask price  #done',
  '    ✓ Done  #habitsFixed=done',
  '      Send offer',
  'Home',
  'Ungrouped  #habitsFixed=ungrouped',
  '  No list  #habitsFixed=nolist',
  '    Renew passport',
  '    ✓ Done  #habitsFixed=done',
  '  Shopping ideas  #color=amber',
  '    ✓ Done  #habitsFixed=done',
]

// The links between runs, saved the way store_trilium_links() does.
export function linkStore() {
  let links = []
  return {
    get: () => links,
    noteOf: (appId) => links.find((link) => link.app_id === appId)?.note_id,
    save({ stored, removed }) {
      links = links.filter((link) => !removed.includes(link.note_id))
      for (const item of stored) {
        links = links.filter((link) => !(link.kind === item.kind && link.app_id === item.app_id) && link.note_id !== item.note_id)
        links.push(item)
      }
    },
  }
}

// The tree under a note as indented lines: "title  #label=value …"
// (habitsId and iconClass left out), in Trilium's order.
export async function outlineOf(trilium, noteId, depth = 0) {
  const lines = []
  const parent = await trilium.getNote(noteId)
  for (const childId of parent.childNoteIds ?? []) {
    const note = await trilium.getNote(childId)
    const labels = (note.attributes ?? [])
      .filter((a) => a.type === 'label' && a.noteId === childId && !['habitsId', 'iconClass'].includes(a.name))
      .map((a) => (a.value ? `#${a.name}=${a.value}` : `#${a.name}`))
    lines.push(`${'  '.repeat(depth)}${note.title}${labels.length ? `  ${labels.join(' ')}` : ''}`)
    lines.push(...(await outlineOf(trilium, childId, depth + 1)))
  }
  return lines
}

// The database side of a sync run (trilium_todo_tree, apply_trilium_changes,
// trilium_links_of, store_trilium_links) in memory. Rows start as changed
// long ago; edit() changes one the way the app does (updated_at = now).
export function memoryApp(data = sampleData(), { today = '2026-12-07' } = {}) {
  const old = '2026-11-01T00:00:00.000Z'
  const stamp = () => new Date().toISOString()
  const copy = (value) => JSON.parse(JSON.stringify(value))
  const db = {
    groups: data.groups.map((row) => ({ updated_at: old, ...row })),
    lists: data.lists.map((row) => ({ updated_at: old, ...row })),
    tasks: data.tasks.map((row) => ({ updated_at: old, deleted_at: null, ...row })),
    steps: data.steps.map((row) => ({ updated_at: old, ...row })),
  }
  let links = []
  const table = { group: 'groups', list: 'lists', task: 'tasks', step: 'steps' }
  const find = (kind, id) => db[table[kind]].find((row) => row.id === id)
  function upsert(kind, values) {
    const row = find(kind, values.id)
    if (row) Object.assign(row, values, { updated_at: stamp() })
    else db[table[kind]].push({ ...values, updated_at: stamp() })
  }
  const ops = {
    upsert_group: ({ id, name, position }) => upsert('group', { id, name, position }),
    upsert_list: ({ id, name, group_id, color, position }) => upsert('list', { id, name, group_id, color, position }),
    upsert_task: ({ id, list_id, title, notes, due_date, important, repeat_rule, completed, position }) => {
      const before = find('task', id)
      const completed_at = completed ? (before?.completed_at ?? stamp()) : null
      upsert('task', { id, list_id, title, notes, due_date, important, repeat_rule, completed_at, position, deleted_at: null })
    },
    upsert_step: ({ id, task_id, title, done, position }) => upsert('step', { id, task_id, title, done, position }),
    complete_repeating: ({ id, next_id, next_due }) => {
      const task = find('task', id)
      Object.assign(task, { completed_at: stamp(), updated_at: stamp() })
      db.tasks.push({ ...task, id: next_id, due_date: next_due, completed_at: null, deleted_at: null, updated_at: stamp() })
      for (const step of db.steps.filter((s) => s.task_id === id)) db.steps.push({ ...step, id: `${step.id}-next`, task_id: next_id, done: false, updated_at: stamp() })
    },
    delete_group: ({ id }) => {
      db.groups = db.groups.filter((row) => row.id !== id)
      for (const list of db.lists) if (list.group_id === id) list.group_id = null
    },
    delete_list: ({ id }) => {
      const gone = new Set(db.tasks.filter((task) => task.list_id === id).map((task) => task.id))
      db.lists = db.lists.filter((row) => row.id !== id)
      db.tasks = db.tasks.filter((task) => !gone.has(task.id))
      db.steps = db.steps.filter((step) => !gone.has(step.task_id))
    },
    delete_task: ({ id }) => {
      const task = find('task', id)
      if (task && !task.deleted_at) Object.assign(task, { deleted_at: stamp(), updated_at: stamp() })
    },
    delete_step: ({ id }) => {
      db.steps = db.steps.filter((row) => row.id !== id)
    },
  }
  return {
    db,
    applied: [],
    async load() {
      const tasks = db.tasks.filter((task) => !task.deleted_at)
      const ids = new Set(tasks.map((task) => task.id))
      return copy({ groups: db.groups, lists: db.lists, tasks, steps: db.steps.filter((step) => ids.has(step.task_id)), today })
    },
    links: async () => copy(links),
    async apply(list) {
      this.applied.push(...copy(list))
      for (const op of list) ops[op.op](op)
    },
    async saveLinks({ links: items, removed }) {
      links = links.filter((link) => !removed.includes(link.note_id))
      for (const item of items) {
        links = links.filter((link) => !(link.kind === item.kind && link.app_id === item.app_id) && link.note_id !== item.note_id)
        links.push({ ...copy(item), synced_at: stamp() })
      }
    },
    // for tests
    edit(kind, id, values) {
      Object.assign(find(kind, id), values, { updated_at: stamp() })
    },
    row: (kind, id) => find(kind, id),
    noteOf: (appId) => links.find((link) => link.app_id === appId && link.kind !== 'done')?.note_id,
    forgetLinks() {
      links = []
    },
  }
}

// v4.1: the shopping list side of a shopping sync run (shopping_items and
// apply_shopping_changes) in memory. Rows start as changed long ago; edit()
// changes one the way the app does (updated_at = now).
export function memoryShopping(
  rows = [
    { id: 'm', title: 'Milk', position: 1, ticked_at: null },
    { id: 't', title: 'Tomatoes', position: 2, ticked_at: null },
    { id: 's', title: 'Soap', position: 3, ticked_at: null },
    { id: 'c', title: 'Coffee', position: 4, ticked_at: '2026-11-02T00:00:00.000Z' },
  ],
) {
  const old = '2026-11-01T00:00:00.000Z'
  const stamp = () => new Date().toISOString()
  const items = rows.map((row) => ({ updated_at: old, ...row }))
  const applied = []
  const find = (id) => items.find((row) => row.id === id)
  return {
    items,
    applied,
    row: find,
    open: () => items.filter((row) => !row.ticked_at).sort((a, b) => a.position - b.position).map((row) => row.title),
    edit(id, patch) {
      Object.assign(find(id), patch, { updated_at: stamp() })
    },
    add(id, title) {
      items.push({ id, title, position: Math.max(0, ...items.map((row) => row.position)) + 1, ticked_at: null, updated_at: stamp() })
    },
    async load() {
      return items.map((row) => ({ ...row }))
    },
    async apply(ops) {
      applied.push(...ops)
      for (const op of ops) {
        const row = find(op.id)
        if (op.op === 'tick' && row && !row.ticked_at) Object.assign(row, { ticked_at: stamp(), updated_at: stamp() })
        if (op.op === 'rename' && row) Object.assign(row, { title: op.title, updated_at: stamp() })
        if (op.op === 'add' && !row) items.push({ id: op.id, title: op.title, position: op.position, ticked_at: null, updated_at: stamp() })
      }
    },
  }
}
