import { useRef, useState } from 'react'
import { useOnline } from '../../shared/data/hooks.js'
import ConfirmDelete from '../../shared/ui/ConfirmDelete.jsx'
import Modal from '../../shared/ui/Modal.jsx'
import { cleanText } from '../../shared/utils/text.js'
import { countLinks, MAX_TITLE, placeOf, shortAddress, webAddress } from './links.js'
import PlaceSelect from './PlaceSelect.jsx'

// Add or edit a bookmark or a folder (`row` given = edit): name, address,
// folder, one up or down, delete.
export function BookmarkModal({ bookmarks, row, kind = row?.kind, onClose }) {
  const inputRef = useRef(null)
  const online = useOnline()
  const { places } = bookmarks
  const isFolder = kind === 'folder'
  const [title, setTitle] = useState(row?.title ?? '')
  const [address, setAddress] = useState(row?.url ?? '')
  const [place, setPlace] = useState(row ? placeOf(row) : 'bar')
  // an entry that isn't a web address (a script, a brave:// page) stays as it is
  const url = row && address === row.url ? row.url : webAddress(address)
  const siblings = row ? (places.get(placeOf(row)) ?? []) : []
  const index = siblings.findIndex((item) => item.id === row?.id)
  const ready = online && (isFolder ? Boolean(title.trim()) : Boolean(url))
  const noun = isFolder ? 'folder' : 'bookmark'

  function handleSubmit(event) {
    event.preventDefault()
    if (!ready) return
    const name = cleanText(title, MAX_TITLE)
    const values = isFolder ? { title: name, place } : { title: name || shortAddress(url), url, place }
    if (row) bookmarks.change(row, values)
    else if (isFolder) bookmarks.addFolder(values)
    else bookmarks.addLink(values)
    onClose()
  }

  return (
    <Modal open onClose={onClose} title={row ? `Edit ${noun}` : isFolder ? 'New folder' : 'Add bookmark'} initialFocusRef={inputRef} onSubmit={handleSubmit}>
      {!isFolder && (
        <label className="field-stack">
          <span className="field-label">Address</span>
          <input ref={row ? undefined : inputRef} className="input" inputMode="url" autoCapitalize="none" spellCheck={false} value={address} onChange={(event) => setAddress(event.target.value)} placeholder="example.com" />
          {address.trim() && !url && <span className="field-hint">This isn’t a web address.</span>}
        </label>
      )}
      <label className="field-stack">
        <span className="field-label">Name</span>
        <input ref={isFolder || row ? inputRef : undefined} className="input" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={MAX_TITLE} placeholder={isFolder ? 'e.g. Travel' : 'Empty: the site’s name'} />
      </label>
      <PlaceSelect places={places} value={place} onChange={setPlace} without={isFolder ? row?.id : null} />

      {row && (
        <>
          <div className="move-row">
            <button type="button" className="button-outline" onClick={() => bookmarks.step(row, -1)} disabled={!online || index <= 0}>
              Move up
            </button>
            <button type="button" className="button-outline" onClick={() => bookmarks.step(row, 1)} disabled={!online || index === -1 || index === siblings.length - 1}>
              Move down
            </button>
          </div>
          <ConfirmDelete
            label={`Delete ${noun}`}
            question={<>Delete “{row.title}”{isFolder && ` and its ${countLinks(places, row.id)} bookmarks`}?</>}
            onConfirm={() => {
              bookmarks.remove(row)
              onClose()
            }}
            disabled={!online}
          />
        </>
      )}
      <Actions onClose={onClose} ready={ready} label={row ? 'Save' : isFolder ? 'Create folder' : 'Add'} />
    </Modal>
  )
}

// Add a page to the reading list, or edit one: rename, copy to bookmarks, delete.
export function ReadingModal({ reading, bookmarks, row, onClose }) {
  const inputRef = useRef(null)
  const online = useOnline()
  const [title, setTitle] = useState(row?.title ?? '')
  const [address, setAddress] = useState(row?.url ?? '')
  const url = row ? row.url : webAddress(address)
  const ready = online && Boolean(url) && (!row || Boolean(title.trim()))

  function handleSubmit(event) {
    event.preventDefault()
    if (!ready) return
    const name = cleanText(title, MAX_TITLE) || shortAddress(url)
    if (row) reading.rename(row, name)
    else reading.add({ url, title: name })
    onClose()
  }

  return (
    <Modal open onClose={onClose} title={row ? 'Edit page' : 'Add a link'} subtitle={row && shortAddress(row.url)} initialFocusRef={inputRef} onSubmit={handleSubmit}>
      {!row && (
        <label className="field-stack">
          <span className="field-label">Address</span>
          <input ref={inputRef} className="input" inputMode="url" autoCapitalize="none" spellCheck={false} value={address} onChange={(event) => setAddress(event.target.value)} placeholder="example.com" />
          {address.trim() && !url && <span className="field-hint">This isn’t a web address.</span>}
        </label>
      )}
      <label className="field-stack">
        <span className="field-label">Name</span>
        <input ref={row ? inputRef : undefined} className="input" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={MAX_TITLE} placeholder="Empty: the site’s name" />
      </label>
      {row && (
        <>
          <button
            type="button"
            className="button-outline"
            disabled={!online}
            onClick={() => {
              bookmarks.addLink({ title: row.title, url: row.url, place: 'other' })
              onClose()
            }}
          >
            Copy to Other bookmarks
          </button>
          <button
            type="button"
            className="button-danger"
            disabled={!online}
            onClick={() => {
              reading.remove(row)
              onClose()
            }}
          >
            Delete
          </button>
        </>
      )}
      <Actions onClose={onClose} ready={ready} label={row ? 'Save' : 'Add'} />
    </Modal>
  )
}

export function Actions({ onClose, ready, label }) {
  return (
    <footer className="modal-actions">
      <button type="button" className="button-ghost" onClick={onClose}>
        Cancel
      </button>
      <button type="submit" className="button-primary" disabled={!ready}>
        {label}
      </button>
    </footer>
  )
}
