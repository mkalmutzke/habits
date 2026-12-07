import { useId, useState } from 'react'
import { triliumServer } from './trilium.js'

// v4.0: Trilium's address and its ETAPI token. Once saved, the token is never
// shown again (it works like a password): the form then says "saved" and
// opens again with Change.
function ServerForm({ connection, onSave, disabled }) {
  const id = useId()
  const [open, setOpen] = useState(!connection?.has_token)
  const [server, setServer] = useState(connection?.server_url ?? '')
  const [token, setToken] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    const url = triliumServer(server)
    if (!url) {
      setError('This address can’t be used. It must start with https:// and be a name on the internet, e.g. https://notes.example.com.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await onSave({ server: url, token: token.trim() })
      setToken('')
      setOpen(false)
    } catch {
      setError('Couldn’t save – please try again.')
    } finally {
      setBusy(false)
    }
  }

  // the saved connection may arrive a moment after Save – until then the form stays
  if (!open && connection?.has_token) {
    return (
      <div className="trilium-block">
        <div className="trilium-line">
          <span>
            <span className="settings-row-label">{connection.server_url}</span>
            <span className="settings-hint"> · token saved ✓</span>
          </span>
          <button type="button" className="button-ghost" onClick={() => setOpen(true)} disabled={disabled}>
            Change
          </button>
        </div>
      </div>
    )
  }

  return (
    <form className="trilium-block" onSubmit={handleSubmit}>
      <label className="settings-row-label" htmlFor={`${id}-server`}>
        Trilium server
      </label>
      <input id={`${id}-server`} className="input" type="text" inputMode="url" autoComplete="off" spellCheck={false} value={server} onChange={(event) => setServer(event.target.value)} placeholder="https://notes.example.com" maxLength={200} disabled={disabled} />
      <label className="settings-row-label" htmlFor={`${id}-token`}>
        ETAPI token
      </label>
      <input id={`${id}-token`} className="input" type="password" autoComplete="off" spellCheck={false} value={token} onChange={(event) => setToken(event.target.value)} maxLength={500} disabled={disabled} />
      <p className="settings-hint">In Trilium: Options → ETAPI → Create new ETAPI token. Your password and one-time code stay on – the sync only uses the token.</p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="trilium-actions">
        <button type="submit" className="button-primary" disabled={disabled || busy || !server.trim() || !token.trim()} aria-busy={busy || undefined}>
          Save
        </button>
        {connection?.has_token && (
          <button type="button" className="button-ghost" onClick={() => setOpen(false)}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}

export default ServerForm
