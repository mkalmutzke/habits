import { useContext, useId } from 'react'
import Icon from './Icon.jsx'
import Modal from './Modal.jsx'
import SectionNotice from './SectionNotice.jsx'
import { SectionNoticeContext } from './sectionNotice.js'
import './CollapsibleSection.css'

// A foldable card (design v3.3 §3.1): the whole header bar – title, summary
// and chevron – is one button that folds and unfolds the card; extra
// buttons such as ＋ (`actions`) sit next to it. Used for Habits and ToDo's
// on What's up? and for Habits, Due & overdue and Shopping on Week.
// `state` is what `useSectionOpen` returns; `alwaysOpen` keeps the card open
// (e.g. the habit welcome card) and hides the chevron.
// v4.3 (owner): with `onClose` the same content opens as a window instead of a
// card (a section shown as a header icon): title, summary and buttons on top.
function CollapsibleSection({ state, title, summary, actions, alwaysOpen = false, className = '', onClose = null, children }) {
  const [open, setOpen] = state
  const id = useId()
  // v4.3: its data doesn't come in
  const notice = useContext(SectionNoticeContext)
  const isOpen = open || alwaysOpen

  if (onClose) {
    return (
      <Modal open wide className={`section-window ${className}`.trim()} onClose={onClose} title={title} subtitle={summary} headerActions={actions}>
        <div className="card-section-body section-window-body">
          <SectionNotice />
          {children}
        </div>
      </Modal>
    )
  }

  return (
    <section className={`card-section ${isOpen ? 'open' : ''} ${className}`.trim()} aria-labelledby={`${id}-title`}>
      <div className="card-section-header">
        <h2 className="card-section-heading">
          <button
            type="button"
            className="card-section-toggle"
            aria-expanded={isOpen}
            aria-controls={`${id}-body`}
            onClick={() => setOpen(!open)}
            disabled={alwaysOpen}
          >
            <span id={`${id}-title`} className="card-section-title">
              {title}
            </span>
            {notice && <span className={`notice-dot tone-${notice.tone}`} role="img" aria-label="has a problem" />}
            {summary && <span className="card-section-summary">{summary}</span>}
            {!alwaysOpen && (
              <Icon name="chevronDown" className="section-chevron" />
            )}
          </button>
        </h2>
        {actions}
      </div>

      {isOpen && (
        <div id={`${id}-body`} className="card-section-body">
          <SectionNotice />
          {children}
        </div>
      )}
    </section>
  )
}

export default CollapsibleSection
