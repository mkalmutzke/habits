// The rules of the reading list sync (v4.4). An address is on the list once,
// so it says which page is which.
//   brave   [{ url, title, read }]
//   habits  [{ id, url, title, read_at, deleted_at }]   (deleted ones included)
//   base    [{ url, brave: { title, read }, habits: { title, read } }]
// → { items: [{ url, title, read }], toHabits: { save, remove }, toBrave: { create, change, remove } }
import { MAX_TITLE } from '../text.js'

const same = (a, b) => a.title === b.title && a.read === b.read

export function mergeReading({ base = [], brave, habits, newId, now }) {
  const entries = new Map(base.map((entry) => [entry.url, entry]))
  const rows = new Map(habits.map((row) => [row.url, row]))
  const pages = new Map(brave.map((page) => [page.url, page]))
  const items = []
  const toHabits = { save: [], remove: [] }
  const toBrave = { create: [], change: [], remove: [] }

  for (const url of new Set([...rows.keys(), ...pages.keys()])) {
    const entry = entries.get(url)
    const row = rows.get(url)
    const page = pages.get(url)
    const inHabits = row && !row.deleted_at ? { title: row.title, read: Boolean(row.read_at) } : null
    if (!inHabits && !page) continue
    const habitsChanged = Boolean(inHabits && (!entry || !same(inHabits, entry.habits)))
    const braveChanged = Boolean(page && (!entry || !same(page, entry.brave)))

    if (entry && !(inHabits && page) && !(inHabits ? habitsChanged : braveChanged)) {
      if (inHabits) toHabits.remove.push(row.id)
      else toBrave.remove.push(url)
      continue
    }
    const useHabits = inHabits && (habitsChanged || !braveChanged)
    const wanted = useHabits ? inHabits : { title: page.title.trim() ? page.title : url.slice(0, MAX_TITLE), read: page.read }
    items.push({ url, ...wanted })
    if (!inHabits || !same(inHabits, wanted)) {
      const readAt = wanted.read ? ((inHabits && row.read_at) ?? now) : null
      toHabits.save.push({ id: row?.id ?? newId(), url, title: wanted.title, read_at: readAt })
    }
    if (!page) toBrave.create.push(url)
    else if (useHabits && !same(page, wanted) && (habitsChanged || braveChanged)) toBrave.change.push(url)
  }
  return { items, toHabits, toBrave }
}
