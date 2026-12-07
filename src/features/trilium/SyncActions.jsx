import { useState } from 'react'
import { useToast } from '../../shared/ui/toast.js'

// v4.0 (owner): Sync now, and Resync everything – which asks first, because
// it makes the Trilium tree match the app (design "Trilium sync"). When a run
// would delete more than 20 items, it waits for a confirm here (safety brake).
function SyncActions({ connection, syncNow, resyncAll, confirmDeletes, disabled }) {
  const toast = useToast()
  const [busy, setBusy] = useState(null)
  const [asking, setAsking] = useState(false)
  const title = connection.root_note_title

  async function run(kind) {
    setAsking(false)
    setBusy(kind)
    const result = kind === 'resync' ? await resyncAll() : kind === 'confirm' ? await confirmDeletes() : await syncNow()
    setBusy(null)
    if (!result.ok) toast.show(result.message, { tone: 'error' })
    else if (result.held) toast.show(`Not synced – it would delete ${result.held} items. See Trilium sync in Settings.`, { tone: 'error' })
    else if (!result.finished) toast.show('Part of your to-dos written – the rest follows at the next sync.')
    else toast.show(result.changes ? `Synced – ${result.changes} ${result.changes === 1 ? 'change' : 'changes'}.` : 'Everything is up to date.')
  }

  if (asking) {
    return (
      <div className="trilium-block">
        <p className="trilium-warning" role="alert">
          <b>The Trilium tree under “{title}” will be made to match the app exactly.</b> Changes made in Trilium since the last sync are lost, and notes that are not in the app are deleted. Trilium keeps deleted notes, so they can be restored there (Recent changes).
        </p>
        <div className="trilium-actions">
          <button type="button" className="button-ghost" onClick={() => setAsking(false)}>
            Cancel
          </button>
          <button type="button" className="button-danger" onClick={() => run('resync')} disabled={disabled}>
            Resync everything
          </button>
        </div>
      </div>
    )
  }

  const held = connection.pending_deletes
  return (
    <div className="trilium-block">
      {held > 0 && (
        <div className="trilium-block">
          <p className="trilium-warning" role="alert">
            <b>The sync is waiting for you: it would delete {held} {held === 1 ? 'item' : 'items'}</b> – in the app, in Trilium or both. If that’s what you did, delete them. If not, undo it in Trilium (Recent changes) or here, then sync again.
          </p>
          <div className="trilium-actions">
            <button type="button" className="button-danger" onClick={() => run('confirm')} disabled={disabled || busy !== null} aria-busy={busy === 'confirm' || undefined}>
              {busy === 'confirm' && <span className="spinner" aria-hidden="true" />}
              Delete them and sync
            </button>
          </div>
        </div>
      )}
      <div className="trilium-actions">
        <button type="button" className="button-primary" onClick={() => run('sync')} disabled={disabled || busy !== null} aria-busy={busy === 'sync' || undefined}>
          {busy === 'sync' && <span className="spinner" aria-hidden="true" />}
          Sync now
        </button>
        <button type="button" className="button-ghost" onClick={() => setAsking(true)} disabled={disabled || busy !== null} aria-busy={busy === 'resync' || undefined}>
          {busy === 'resync' && <span className="spinner" aria-hidden="true" />}
          Resync everything…
        </button>
      </div>
    </div>
  )
}

export default SyncActions
