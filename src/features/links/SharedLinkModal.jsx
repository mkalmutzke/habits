import { useState } from 'react'
import { useOnline } from '../../shared/data/hooks.js'
import Modal from '../../shared/ui/Modal.jsx'
import { cleanText } from '../../shared/utils/text.js'
import { Actions } from './LinkModal.jsx'
import { MAX_TITLE, shortAddress } from './links.js'
import PlaceSelect from './PlaceSelect.jsx'
import SaveTo from './SaveTo.jsx'
import { useBookmarks, useReading } from './useLinks.js'
import './links.css'

// Share → Habits on the phone (v4.4): the same small window as in the browser
// extension – where to, then Save.
function SharedLinkModal({ userId, link, onClose }) {
  const online = useOnline()
  const bookmarks = useBookmarks(userId)
  const reading = useReading(userId)
  const [target, setTarget] = useState('bookmarks')
  const [place, setPlace] = useState('bar')
  const [title, setTitle] = useState(link.title)
  // the lists must be there first: an address may already be on them
  const ready = online && !bookmarks.loading && !reading.loading

  function handleSubmit(event) {
    event.preventDefault()
    if (!ready) return
    const values = { url: link.url, title: cleanText(title, MAX_TITLE) || shortAddress(link.url) }
    const saved = target === 'reading' ? reading.add(values) : bookmarks.addLink({ ...values, place })
    if (saved) onClose()
  }

  return (
    <Modal open onClose={onClose} title="Save this page" subtitle={shortAddress(link.url)} onSubmit={handleSubmit}>
      <label className="field-stack">
        <span className="field-label">Name</span>
        <input className="input" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={MAX_TITLE} />
      </label>
      <SaveTo value={target} onChange={setTarget} />
      {target === 'bookmarks' && <PlaceSelect places={bookmarks.places} value={place} onChange={setPlace} />}
      <Actions onClose={onClose} ready={ready} label="Save" />
    </Modal>
  )
}

export default SharedLinkModal
