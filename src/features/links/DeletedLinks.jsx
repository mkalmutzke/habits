import { useState } from 'react'
import { useOnline } from '../../shared/data/hooks.js'
import Icon from '../../shared/ui/Icon.jsx'
import { daysLeft, deletedLinks } from './links.js'

// "Recently deleted · n" under both lists: 30 days, with Restore.
function DeletedLinks({ rows, onRestore }) {
  const online = useOnline()
  const [open, setOpen] = useState(false)
  const deleted = deletedLinks(rows)
  if (deleted.length === 0) return null

  return (
    <div className="links-deleted">
      <button type="button" className="completed-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="chevronRight" className="chevron" />
        Recently deleted · {deleted.length}
      </button>
      {open && (
        <ul className="task-list deleted-list">
          {deleted.map((row) => {
            const left = daysLeft(row)
            return (
              <li key={row.id} className="deleted-row">
                <span className="deleted-main">
                  <span className="deleted-title">{row.title || row.url}</span>
                  <span className="task-meta">
                    {row.kind === 'folder' ? 'folder · ' : ''}gone for good {left === 0 ? 'today' : `in ${left} ${left === 1 ? 'day' : 'days'}`}
                  </span>
                </span>
                <button type="button" className="button-outline small" onClick={() => onRestore(row)} disabled={!online} aria-label={`Restore ${row.title || row.url}`}>
                  Restore
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export default DeletedLinks
