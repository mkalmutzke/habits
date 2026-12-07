import { useId, useState } from 'react'
import { looksLikeNote } from './trilium.js'

// v4.0: the Trilium note the to-do tree is synced under. Changing a root that
// is already set warns first (design: the whole tree is written from the app
// into the new note; the old tree stays as it is and is no longer synced).
function RootForm({ connection, onSetRoot, disabled }) {
  const id = useId()
  const hasRoot = Boolean(connection.root_note_id)
  const [stage, setStage] = useState(hasRoot ? 'shown' : 'editing')
  const [note, setNote] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    if (!looksLikeNote(note)) {
      setError('That isn’t a Trilium note link or ID. In Trilium: right-click the note → Copy note link.')
      return
    }
    setBusy(true)
    setError(null)
    const result = await onSetRoot(note.trim())
    setBusy(false)
    if (!result.ok) {
      setError(result.message)
      return
    }
    setNote('')
    setStage('shown')
  }

  if (stage === 'shown') {
    return (
      <div className="trilium-block">
        <div className="trilium-line">
          <span>
            <span className="settings-hint">Root note </span>
            <span className="settings-row-label">🗂 {connection.root_note_title}</span>
          </span>
          <button type="button" className="button-ghost" onClick={() => setStage('warning')} disabled={disabled}>
            Change…
          </button>
        </div>
      </div>
    )
  }

  if (stage === 'warning') {
    return (
      <div className="trilium-block">
        <p className="trilium-warning" role="alert">
          <b>Your whole to-do tree will be written from the app into the new note.</b> The tree under “{connection.root_note_title}” stays in Trilium as it is and is no longer synced. Notes already under the new note are taken into the app as new items.
        </p>
        <div className="trilium-actions">
          <button type="button" className="button-ghost" onClick={() => setStage('shown')}>
            Cancel
          </button>
          <button type="button" className="button-danger" onClick={() => setStage('editing')}>
            Choose a new root note
          </button>
        </div>
      </div>
    )
  }

  return (
    <form className="trilium-block" onSubmit={handleSubmit}>
      <label className="settings-row-label" htmlFor={`${id}-note`}>
        Root note
      </label>
      <input id={`${id}-note`} className="input" autoComplete="off" spellCheck={false} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Note link or ID" maxLength={500} disabled={disabled} />
      <p className="settings-hint">In Trilium: right-click the note for your to-dos → Copy note link, and paste it here. An empty note is best: your groups, lists and tasks are written into it.</p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="trilium-actions">
        <button type="submit" className="button-primary" disabled={disabled || busy || !note.trim()} aria-busy={busy || undefined}>
          {busy && <span className="spinner" aria-hidden="true" />}
          Check and save
        </button>
        {hasRoot && (
          <button type="button" className="button-ghost" onClick={() => setStage('shown')}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}

export default RootForm
