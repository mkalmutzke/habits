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
