import { useState } from 'react'
import { useOnline } from '../../shared/data/hooks.js'
import Icon from '../../shared/ui/Icon.jsx'
import BridgeWarning from '../browserExtension/BridgeWarning.jsx'
import { useBrowsers } from '../browserExtension/useBrowsers.js'
import DeletedLinks from './DeletedLinks.jsx'
import { ReadingModal } from './LinkModal.jsx'
import { readingRows, searchLinks } from './links.js'
import LinkText from './LinkText.jsx'
import SearchField from './SearchField.jsx'
import { useBookmarks, useReading } from './useLinks.js'
import './links.css'

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })

// Lists → Reading list (v4.4): Unread and Read, newest first. The circle
// marks a page as read (or unread again).
function ReadingView({ userId }) {
  const online = useOnline()
  const { browsers } = useBrowsers()
  const reading = useReading(userId)
  const bookmarks = useBookmarks(userId)
  const { rows, loading, error } = reading
  const [showRead, setShowRead] = useState(false)
  const [query, setQuery] = useState('')
  const [modal, setModal] = useState(null)
  const lists = { unread: readingRows(rows, { read: false }), read: readingRows(rows, { read: true }) }
  const shown = searchLinks(showRead ? lists.read : lists.unread, query)

  return (
    <div className="lists-page links-page">
      <BridgeWarning browsers={browsers} link />
      <div className="reading-tabs" role="group" aria-label="Show">
        <button type="button" aria-pressed={!showRead} onClick={() => setShowRead(false)}>
          Unread {lists.unread.length}
        </button>
        <button type="button" aria-pressed={showRead} onClick={() => setShowRead(true)}>
          Read {lists.read.length}
        </button>
      </div>
      <SearchField value={query} onChange={setQuery} label="Search reading list" />

      {shown.length > 0 ? (
        <ul className="links-card links-list" aria-label={showRead ? 'Read' : 'Unread'}>
          {shown.map((row) => (
            <li key={row.id} className="link-row">
              <button type="button" className="read-circle" aria-pressed={showRead} aria-label={`${row.title}: read`} onClick={() => reading.toggleRead(row)} disabled={!online}>
                <span>{showRead && <Icon name="check" />}</span>
              </button>
              <LinkText row={row} after={` · ${DAY.format(new Date(row.created_at))}`} />
              <button type="button" className="section-icon-button" aria-label={`Edit ${row.title}`} onClick={() => setModal(row)} disabled={!online}>
                <Icon name="more" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty-note">
          {loading ? 'Loading…' : error && rows.length === 0 ? 'The reading list can’t be loaded right now.' : query.trim() ? 'Nothing found' : showRead ? 'Nothing read yet.' : 'Nothing to read.'}
        </p>
      )}

      <button type="button" className="button-outline links-add" onClick={() => setModal('new')} disabled={!online}>
        Add a link
      </button>
      <DeletedLinks rows={rows} onRestore={reading.restore} />
      {modal && <ReadingModal reading={reading} bookmarks={bookmarks} row={modal === 'new' ? undefined : modal} onClose={() => setModal(null)} />}
    </div>
  )
}

export default ReadingView
