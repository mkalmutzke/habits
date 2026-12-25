import Modal from '../../shared/ui/Modal.jsx'
import IssueCard from './IssueCard.jsx'
import { lastedText, problemCount, whenText } from './issues.js'
import '../../shared/ui/SectionNotice.css'
import './issues.css'

const FIXED_SHOWN = 3

// Behind the warning triangle (v4.3, owner): what is broken now, what fixed
// itself lately, and the way to the whole list in Settings.
function IssuesWindow({ issues, onRetry, onClose }) {
  const { open, fixed, markSeen } = issues
  return (
    <Modal open wide className="issues-window" title={open.length > 0 ? problemCount(open.length) : 'No problems'} onClose={onClose}>
      {open.length > 0 ? (
        <ul className="issue-list">
          {open.map((item) => (
            <IssueCard key={item.issue.id} item={item} onRetry={onRetry} onSeen={markSeen} onLeave={onClose} />
          ))}
        </ul>
      ) : (
        <p className="empty-note">Everything is working.</p>
      )}
      {fixed.length > 0 && (
        <section className="settings-section" aria-label="Fixed itself">
          <h3 className="section-label">Fixed itself</h3>
          <ul className="status-rows">
            {fixed.slice(0, FIXED_SHOWN).map(({ issue, name }) => (
              <StatusRow key={issue.id} tone="ok" name={name} text={`${whenText(issue.resolved_at)} · failed for ${lastedText(issue.started_at, issue.resolved_at)}`} code={issue.code} />
            ))}
          </ul>
        </section>
      )}
      <a className="button-ghost issues-all" href="#/settings/status" onClick={onClose}>
        See all connections and the log
      </a>
    </Modal>
  )
}

export function StatusRow({ tone, name, text, code }) {
  return (
    <li className="status-row">
      <span className={`notice-dot tone-${tone}`} aria-hidden="true" />
      <span className="settings-row-text">
        <span className="settings-row-label">{name}</span>
        <span className="settings-hint">{text}</span>
      </span>
      <span className={tone === 'ok' || tone === 'none' ? 'status-code' : 'status-code is-problem'}>{code}</span>
    </li>
  )
}

export default IssuesWindow
