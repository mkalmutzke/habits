import { useState } from 'react'
import { useOnline } from '../../shared/data/hooks.js'
import { useToast } from '../../shared/ui/toast.js'
import SettingsSection from '../settings/SettingsSection.jsx'
import SwitchRow from '../settings/SwitchRow.jsx'
import ShoppingNoteForm from './ShoppingNoteForm.jsx'
import { shoppingStatusLine } from './trilium.js'
import './trilium.css'

// v4.1 (owner, Step 44): Settings → Shopping list sync – the shopping list as
// one Trilium note with checkboxes, both ways. Uses the Trilium connection of
// "Trilium sync" (the to-do sync doesn't have to be on).
function ShoppingSyncSettings({ connection, shopping }) {
  const online = useOnline()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const { sync, setNote, setEnabled, syncNow } = shopping
  const connected = Boolean(connection?.has_token)
  const summary = !connected ? 'Not connected' : sync?.enabled ? 'On' : 'Off'
  const error = Boolean(sync?.last_error)

  async function handleSetNote(note) {
    const result = await setNote(note)
    if (result.ok) toast.show(`Shopping note: ${result.title}`)
    return result
  }

  async function handleSync() {
    setBusy(true)
    const result = await syncNow()
    setBusy(false)
    if (!result.ok) toast.show(result.message, { tone: 'error' })
    else toast.show(result.changes ? `Synced – ${result.changes} ${result.changes === 1 ? 'change' : 'changes'}.` : 'Everything is up to date.')
  }

  return (
    <SettingsSection id="trilium-shopping" title="Shopping list sync" summary={summary}>
      {!connected ? (
        <div className="settings-card padded">
          <p className="settings-hint">Connect Trilium first: enter your server and ETAPI token under Trilium sync, just above. The shopping list uses the same connection – the to-do sync doesn’t have to be switched on.</p>
        </div>
      ) : (
        <div className="settings-card">
          <div className="trilium-block">
            <p className="settings-hint">Uses your Trilium connection ({connection.server_url.replace(/^https:\/\//, '')}) from Trilium sync.</p>
          </div>
          <ShoppingNoteForm key={sync?.note_id ?? 'none'} sync={sync} onSetNote={handleSetNote} disabled={!online} />
          <div className="trilium-block">
            <SwitchRow
              label="Sync shopping list"
              hint="Items still to buy, both ways: every 15 minutes, and within a minute after a change here. When an item changed on both sides, the app wins."
              on={Boolean(sync?.enabled)}
              onToggle={() => setEnabled(!sync.enabled)}
              disabled={!online || !sync?.note_id}
            />
            <p className={error ? 'settings-hint trilium-error' : 'settings-hint'} role="status">
              {shoppingStatusLine(sync, connection)}
            </p>
          </div>
          {sync?.enabled && sync.note_id && (
            <div className="trilium-block">
              <div className="trilium-actions">
                <button type="button" className="button-primary" onClick={handleSync} disabled={!online || busy} aria-busy={busy || undefined}>
                  {busy && <span className="spinner" aria-hidden="true" />}
                  Sync now
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      <div className="settings-hint trilium-help">
        <p>How it looks in Trilium: one note with a checkbox for every item you still need, in the app’s order.</p>
        <ul>
          <li>Tick a box in Trilium → the item is ticked here.</li>
          <li>Add a line in Trilium → a new item here.</li>
          <li>Change a line’s text → the item is renamed here.</li>
          <li>Delete a line → the item is ticked here (untick it to bring it back).</li>
          <li>Ticked or deleted items leave the note at the next sync.</li>
        </ul>
      </div>
    </SettingsSection>
  )
}

export default ShoppingSyncSettings
