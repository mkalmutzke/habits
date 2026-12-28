import { useState } from 'react'
import { useOnline } from '../../shared/data/hooks.js'
import Icon from '../../shared/ui/Icon.jsx'
import BridgeWarning from '../browserExtension/BridgeWarning.jsx'
import { useBrowsers } from '../browserExtension/useBrowsers.js'
import DeletedLinks from './DeletedLinks.jsx'
import { BookmarkModal } from './LinkModal.jsx'
import { countLinks, letterOf, searchLinks, shownAreas } from './links.js'
import LinkText from './LinkText.jsx'
import SearchField from './SearchField.jsx'
import { useBookmarks } from './useLinks.js'
import './links.css'

const MAX_FOUND = 100

// Lists → Bookmarks (v4.4): the same folders as in the browser. "…" edits,
// moves or deletes; a folder's row opens and closes it.
function BookmarksView({ userId }) {
  const online = useOnline()
  const { browsers } = useBrowsers()
  const bookmarks = useBookmarks(userId)
  const { rows, places, loading, error } = bookmarks
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(() => new Set(['bar']))
  // the row's id, so the window follows the row when it is moved
  const [modal, setModal] = useState(null)
  const editing = modal?.id && rows.find((row) => row.id === modal.id && !row.deleted_at)
  const found = query.trim() ? searchLinks(rows.filter((row) => row.kind === 'link' && !row.deleted_at), query) : null

  function toggle(id) {
    const next = new Set(open)
    if (!next.delete(id)) next.add(id)
    setOpen(next)
  }
  const list = { places, open, toggle, online, onEdit: (row) => setModal({ id: row.id }) }

  return (
    <div className="lists-page links-page">
      <BridgeWarning browsers={browsers} link />
      <div className="lists-actions">
        <button type="button" className="button-outline" onClick={() => setModal({ kind: 'link' })} disabled={!online}>
          Add bookmark
        </button>
        <button type="button" className="button-outline" onClick={() => setModal({ kind: 'folder' })} disabled={!online}>
          New folder
        </button>
      </div>
      <SearchField value={query} onChange={setQuery} label="Search bookmarks" />

      {found ? (
        <section aria-label="Search results" className="links-card">
          <p className="list-meta" role="status">
            {found.length === 0 ? 'Nothing found' : found.length > MAX_FOUND ? `${found.length} found, the first ${MAX_FOUND} shown` : `${found.length} found`}
          </p>
          <ul className="links-list">
            {found.slice(0, MAX_FOUND).map((row) => (
              <LinkRow key={row.id} row={row} online={online} onEdit={list.onEdit} />
            ))}
          </ul>
        </section>
      ) : loading || (error && rows.length === 0) ? (
        <p className="empty-note">{loading ? 'Loading…' : 'The bookmarks can’t be loaded right now.'}</p>
      ) : (
        shownAreas(places).map((area) => (
          <section key={area.id} className="links-card" aria-label={area.name}>
            <FolderButton id={area.id} name={area.name} count={countLinks(places, area.id)} isOpen={open.has(area.id)} onToggle={toggle} />
            {open.has(area.id) && <Children place={area.id} {...list} />}
          </section>
        ))
      )}

      <DeletedLinks rows={rows} onRestore={bookmarks.restore} />
      {(editing || modal?.kind) && <BookmarkModal key={modal.id ?? modal.kind} bookmarks={bookmarks} row={editing || undefined} kind={modal.kind ?? editing.kind} onClose={() => setModal(null)} />}
    </div>
  )
}

function FolderButton({ id, name, count, isOpen, onToggle }) {
  return (
    <button type="button" className="folder-button" aria-expanded={isOpen} onClick={() => onToggle(id)}>
      <Icon name="folder" className="folder-icon" />
      <span className="folder-name">{name || 'Folder without a name'}</span>
      <span className="list-count">
        {count}
        <span className="visually-hidden"> bookmarks</span>
      </span>
      <Icon name="chevronDown" className="folder-chevron" />
    </button>
  )
}

function Children({ place, ...list }) {
  const { places, open, toggle, online, onEdit } = list
  const rows = places.get(place) ?? []
  if (rows.length === 0) return <p className="folder-empty">Empty</p>
  return (
    <ul className="links-list nested">
      {rows.map((row) =>
        row.kind === 'folder' ? (
          <li key={row.id}>
            <div className="folder-row">
              <FolderButton id={row.id} name={row.title} count={countLinks(places, row.id)} isOpen={open.has(row.id)} onToggle={toggle} />
              <EditButton row={row} online={online} onEdit={onEdit} />
            </div>
            {open.has(row.id) && <Children place={row.id} {...list} />}
          </li>
        ) : (
          <LinkRow key={row.id} row={row} online={online} onEdit={onEdit} />
        ),
      )}
    </ul>
  )
}

function LinkRow({ row, online, onEdit }) {
  return (
    <li className="link-row">
      <span className="link-letter" aria-hidden="true">
        {letterOf(row)}
      </span>
      <LinkText row={row} />
      <EditButton row={row} online={online} onEdit={onEdit} />
    </li>
  )
}

function EditButton({ row, online, onEdit }) {
  return (
    <button type="button" className="section-icon-button" aria-label={`Edit ${row.title || row.url || 'folder'}`} onClick={() => onEdit(row)} disabled={!online}>
      <Icon name="more" />
    </button>
  )
}

export default BookmarksView
