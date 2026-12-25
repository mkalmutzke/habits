import { useId, useState } from 'react'
import { useToast } from '../../shared/ui/toast.js'

// One problem in the window (v4.3): what is wrong in plain words, the
// technical line, and what can be done. `onRetry` returns { ok, message }.
function IssueCard({ item, onRetry, onSeen, onLeave }) {
  const toast = useToast()
  const titleId = useId()
  const [showHow, setShowHow] = useState(false)
  const [busy, setBusy] = useState(false)
  const { title, text, meta, tone, fix, howTo, retry, seen } = item

  async function handleRetry() {
    setBusy(true)
    const result = await onRetry(item)
    toast.show(result.message, result.ok ? {} : { tone: 'error' })
    setBusy(false)
  }

  return (
    <li className="issue-card" aria-labelledby={titleId}>
      <span className={`notice-dot tone-${tone}`} aria-hidden="true" />
      <div className="issue-body">
        <h3 id={titleId}>{title}</h3>
        <p className="issue-text">{text}</p>
        <p className="issue-meta">{meta}</p>
        {howTo && showHow && (
          <ol className="issue-how">
            {howTo.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        )}
        <div className="issue-actions">
          {howTo && (
            <button type="button" className="button-primary" aria-expanded={showHow} onClick={() => setShowHow(!showHow)}>
              How to renew
            </button>
          )}
          {fix && (
            <a className="button-primary" href={fix.href} onClick={onLeave}>
              {fix.label}
            </a>
          )}
          {retry && (
            <button type="button" className={fix || howTo ? 'button-ghost' : 'button-primary'} onClick={handleRetry} disabled={busy} aria-busy={busy}>
              Try again
            </button>
          )}
          {!seen && (
            <button type="button" className="button-ghost" onClick={() => onSeen(item)}>
              Got it
            </button>
          )}
        </div>
      </div>
    </li>
  )
}

export default IssueCard
