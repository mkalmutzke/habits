import { useMemo } from 'react'
import { insert, newId, nextPosition, nowIso, update } from '../../shared/data/changes.js'
import { useSave, useTable } from '../../shared/data/hooks.js'
import { useToast } from '../../shared/ui/toast.js'
import { byPosition, planMove } from '../../shared/utils/position.js'
import { childrenByPlace, inPlace, inside, placeOf } from './links.js'

const newRow = (userId, values) => ({ id: newId(), user_id: userId, deleted_at: null, created_at: nowIso(), ...values })
const rpc = (fn, args, table, optimistic = []) => ({ action: 'rpc', fn, args, optimistic, refresh: [table] })

// Bookmarks and folders (table `bookmarks`, v4.4). Deleting and restoring go
// through database functions, so a folder and its contents stay together.
export function useBookmarks(userId) {
  const { rows, loading, error } = useTable('bookmarks')
  const save = useSave()
  const toast = useToast()
  const places = useMemo(() => childrenByPlace(rows), [rows])

  const end = (place) => nextPosition(places.get(place) ?? [])
  const addLink = ({ title, url, place }) => save(insert('bookmarks', newRow(userId, { ...inPlace(place), kind: 'link', title, url, position: end(place) })))
  const addFolder = ({ title, place }) => save(insert('bookmarks', newRow(userId, { ...inPlace(place), kind: 'folder', title, url: null, position: end(place) })))

  function change(row, { place, ...values }) {
    const moved = place !== undefined && place !== placeOf(row)
    return save(update('bookmarks', row.id, { ...values, ...(moved && { ...inPlace(place), position: end(place) }) }))
  }

  // one place up (-1) or down (+1) in its folder
  function step(row, by) {
    const siblings = [...(places.get(placeOf(row)) ?? [])].sort(byPosition)
    const from = siblings.findIndex((item) => item.id === row.id)
    const moves = planMove(siblings, from, from + by)
    if (moves.length > 0) save(moves.map(({ id, position }) => update('bookmarks', id, { position })))
  }

  const restore = (row) => save(rpc('restore_bookmark', { bookmark_id: row.id }, 'bookmarks'))

  function remove(row) {
    const gone = [row, ...(row.kind === 'folder' ? inside(places, row.id) : [])]
    const now = nowIso()
    const done = save(rpc('delete_bookmarks', { ids: [row.id] }, 'bookmarks', gone.map((item) => update('bookmarks', item.id, { deleted_at: now }))))
    if (done) toast.show(`“${row.title || 'Bookmark'}” deleted`, { action: { label: 'Undo', onClick: () => restore(row) } })
  }

  return { rows, places, loading, error, addLink, addFolder, change, step, remove, restore }
}

// The reading list (table `reading_items`, v4.4). An address exists once: one
// that was deleted before comes back instead of being added again.
export function useReading(userId) {
  const { rows, loading, error } = useTable('reading_items')
  const save = useSave()
  const toast = useToast()

  function add({ url, title }) {
    const known = rows.find((row) => row.url === url)
    if (known && !known.deleted_at) {
      if (!known.read_at) {
        toast.show('Already on your reading list')
        return true
      }
      return save(update('reading_items', known.id, { read_at: null }))
    }
    if (known) return save(update('reading_items', known.id, { title, read_at: null, deleted_at: null, created_at: nowIso() }))
    return save(insert('reading_items', newRow(userId, { url, title, read_at: null })))
  }

  const toggleRead = (row) => save(update('reading_items', row.id, { read_at: row.read_at ? null : nowIso() }))
  const rename = (row, title) => save(update('reading_items', row.id, { title }))
  const restore = (row) => save(update('reading_items', row.id, { deleted_at: null }))

  function remove(row) {
    if (save(update('reading_items', row.id, { deleted_at: nowIso() }))) {
      toast.show(`“${row.title}” deleted`, { action: { label: 'Undo', onClick: () => restore(row) } })
    }
  }

  return { rows, loading, error, add, toggleRead, rename, remove, restore }
}
