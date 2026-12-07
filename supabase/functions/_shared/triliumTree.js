// trilium-sync (v4.0): the to-do tree as it should look in Trilium (design
// "Trilium sync"). Plain functions, no network, so they can be unit-tested.
//
//   root
//   ├── group (level 1) → its lists (level 2) → open tasks (level 3) → steps (level 4)
//   │                                         └── ✓ Done (always last) → done tasks → steps
//   └── Ungrouped (fixed) → No list (fixed, first) → tasks without a list, its ✓ Done
//                         → lists without a group
//
// Each node has a stable `key` ("group:<id>", "done:<list id>", "ungrouped", …),
// the key of its parent ('root' for the top level), its order, title, labels
// and – for tasks – the text. `fingerprint(node)` sums up what is written, so
// a run only touches notes whose fingerprint changed.

export const ROOT = 'root'
export const UNGROUPED = 'ungrouped'
export const NOLIST = 'nolist'
export const DONE_TITLE = '✓ Done'
export const UNGROUPED_TITLE = 'Ungrouped'
export const NOLIST_TITLE = 'No list'

// Labels the sync writes; others on the same notes are the owner's and stay.
export const MANAGED_LABELS = ['habitsId', 'habitsFixed', 'important', 'due', 'repeat', 'color', 'done', 'iconClass']

const ICON = { open: 'bx bx-square', done: 'bx bx-check-square', group: 'bx bx-folder', list: 'bx bx-list-ul', doneFolder: 'bx bx-check-double' }
const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const GAP = 10

// "weekly/1/mon,wed", "monthly/2" – the repeat rule as a short label value.
export function repeatLabel(rule) {
  if (!rule?.freq) return null
  const base = `${rule.freq}/${Math.max(1, rule.interval ?? 1)}`
  const days = rule.freq === 'weekly' && Array.isArray(rule.weekdays) ? [...new Set(rule.weekdays)].sort().map((day) => WEEKDAYS[day]).filter(Boolean) : []
  return days.length ? `${base}/${days.join(',')}` : base
}

// The task's plain-text notes as Trilium text: one paragraph per line.
export function notesToHtml(text) {
  if (!text) return ''
  const escape = (line) => line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  return text
    .split(/\r?\n/)
    .map((line) => (line.trim() ? `<p>${escape(line)}</p>` : '<p></p>'))
    .join('')
}

const byPosition = (a, b) => a.position - b.position || String(a.id).localeCompare(String(b.id))

// data: what trilium_todo_tree() returns ({ groups, lists, tasks, steps }).
export function desiredTree(data) {
  const nodes = []
  const add = (node) => nodes.push({ content: null, ...node })
  const groups = [...(data.groups ?? [])].sort(byPosition)
  const lists = [...(data.lists ?? [])].sort(byPosition)
  const tasks = data.tasks ?? []
  const stepsOf = new Map()
  for (const step of [...(data.steps ?? [])].sort(byPosition)) {
    if (!stepsOf.has(step.task_id)) stepsOf.set(step.task_id, [])
    stepsOf.get(step.task_id).push(step)
  }
  const groupIds = new Set(groups.map((group) => group.id))

  groups.forEach((group, index) => {
    add({ key: `group:${group.id}`, kind: 'group', appId: group.id, parentKey: ROOT, position: (index + 1) * GAP, title: group.name, labels: { habitsId: group.id, iconClass: ICON.group } })
  })
  add({ key: UNGROUPED, kind: 'ungrouped', appId: null, parentKey: ROOT, position: (groups.length + 1) * GAP, title: UNGROUPED_TITLE, labels: { habitsFixed: 'ungrouped', iconClass: ICON.group } })
  add({ key: NOLIST, kind: 'nolist', appId: null, parentKey: UNGROUPED, position: GAP, title: NOLIST_TITLE, labels: { habitsFixed: 'nolist', iconClass: ICON.list } })
  addTasks(add, NOLIST, null, tasks.filter((task) => !task.list_id), stepsOf)

  const indexIn = new Map()
  for (const list of lists) {
    const parentKey = list.group_id && groupIds.has(list.group_id) ? `group:${list.group_id}` : UNGROUPED
    // in Ungrouped, "No list" comes first
    const index = (indexIn.get(parentKey) ?? (parentKey === UNGROUPED ? 1 : 0)) + 1
    indexIn.set(parentKey, index)
    const key = `list:${list.id}`
    add({ key, kind: 'list', appId: list.id, parentKey, position: index * GAP, title: list.name, labels: { habitsId: list.id, color: list.color, iconClass: ICON.list } })
    addTasks(add, key, list.id, tasks.filter((task) => task.list_id === list.id), stepsOf)
  }
  return nodes
}

function addTasks(add, listKey, listId, tasks, stepsOf) {
  const open = tasks.filter((task) => !task.completed_at).sort(byPosition)
  const done = tasks.filter((task) => task.completed_at).sort((a, b) => b.completed_at.localeCompare(a.completed_at) || String(a.id).localeCompare(String(b.id)))
  open.forEach((task, index) => addTask(add, task, listKey, (index + 1) * GAP, stepsOf))
  const doneKey = `done:${listId ?? NOLIST}`
  add({ key: doneKey, kind: 'done', appId: listId, parentKey: listKey, position: (open.length + 1) * GAP + 1_000_000, title: DONE_TITLE, labels: { habitsFixed: 'done', iconClass: ICON.doneFolder } })
  done.forEach((task, index) => addTask(add, task, doneKey, (index + 1) * GAP, stepsOf))
}

function addTask(add, task, parentKey, position, stepsOf) {
  const key = `task:${task.id}`
  const labels = { habitsId: task.id, iconClass: task.completed_at ? ICON.done : ICON.open }
  if (task.important) labels.important = ''
  if (task.due_date) labels.due = task.due_date
  const repeat = repeatLabel(task.repeat_rule)
  if (repeat) labels.repeat = repeat
  add({ key, kind: 'task', appId: task.id, parentKey, position, title: task.title, labels, content: notesToHtml(task.notes) })
  ;(stepsOf.get(task.id) ?? []).forEach((step, index) => {
    const stepLabels = { habitsId: step.id, iconClass: step.done ? ICON.done : ICON.open }
    if (step.done) stepLabels.done = ''
    add({ key: `step:${step.id}`, kind: 'step', appId: step.id, parentKey: key, position: (index + 1) * GAP, title: step.title, labels: stepLabels })
  })
}

// The key of a stored link ({ kind, app_id }).
export function linkKey(link) {
  if (link.kind === 'ungrouped' || link.kind === 'nolist') return link.kind
  if (link.kind === 'done') return `done:${link.app_id ?? NOLIST}`
  return `${link.kind}:${link.app_id}`
}

// A short, stable sum of everything written for a node (FNV-1a, 32 bit).
export function fingerprint(node) {
  const labels = Object.keys(node.labels).sort().map((name) => `${name}=${node.labels[name]}`)
  const text = JSON.stringify([node.parentKey, node.position, node.title, labels, node.content])
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(16).padStart(8, '0')
}

// What a run has to do, parents before children:
//   create: nodes without a note; update: nodes whose fingerprint changed
//   (with their note); remove: notes whose app item is gone.
export function planPush(desired, links) {
  const linkByKey = new Map(links.map((link) => [linkKey(link), link]))
  const wanted = new Set(desired.map((node) => node.key))
  const create = []
  const update = []
  for (const node of desired) {
    const link = linkByKey.get(node.key)
    if (!link) create.push(node)
    else if (link.fingerprint !== fingerprint(node)) update.push({ node, noteId: link.note_id })
  }
  const remove = links.filter((link) => !wanted.has(linkKey(link))).map((link) => link.note_id)
  return { create, update, remove }
}
