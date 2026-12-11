import { useId, useState } from 'react'
import { looksLikeNote } from './trilium.js'

// v4.1 (Step 44): the Trilium note the shopping list is synced with. Changing
// a note that is already set warns first: the list is written into the new
// note, and lines already in it are taken in as new items.
function ShoppingNoteForm({ sync, onSetNote, disabled }) {
  const id = useId()
  const hasNote = Boolean(sync?.note_id)
  const [stage, setStage] = useState(hasNote ? 'shown' : 'editing')
  const [note, setNote] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  // the server's answer names the note before the synced row arrives
  const [savedTitle, setSavedTitle] = useState(null)
  const title = sync?.note_title ?? savedTitle

  async function handleSubmit(event) {
    event.preventDefault()
    if (!looksLikeNote(note)) {
      setError('That isn’t a Trilium note link or ID. In Trilium: right-click the note → Copy note link.')
      return
    }
    setBusy(true)
    setError(null)
    const result = await onSetNote(note.trim())
    setBusy(false)
    if (!result.ok) {
      setError(result.message)
      return
    }
    setNote('')
    setSavedTitle(result.title ?? null)
    setStage('shown')
  }

  if (stage === 'shown') {
    return (
      <div className="trilium-block">
        <div className="trilium-line">
          <span>
            <span className="settings-hint">Shopping note </span>
            <span className="settings-row-label">{title}</span>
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
          <b>Your shopping list will be written into the new note. Lines already in it become new items.</b> “{title}” stays in Trilium as it is and is no longer synced.
        </p>
        <div className="trilium-actions">
          <button type="button" className="button-ghost" onClick={() => setStage('shown')}>
            Cancel
          </button>
          <button type="button" className="button-danger" onClick={() => setStage('editing')}>
            Choose another note
          </button>
        </div>
      </div>
    )
  }

  return (
    <form className="trilium-block" onSubmit={handleSubmit}>
      <label className="settings-row-label" htmlFor={`${id}-note`}>
        Shopping note
      </label>
      <input id={`${id}-note`} className="input" autoComplete="off" spellCheck={false} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Note link or ID" maxLength={500} disabled={disabled} />
      <p className="settings-hint">In Trilium: right-click the note for your shopping list → Copy note link, and paste it here. Use a note of its own: the sync writes the list into it and replaces whatever else is in it.</p>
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
        {(hasNote || savedTitle) && (
          <button type="button" className="button-ghost" onClick={() => setStage('shown')}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}

export default ShoppingNoteForm
