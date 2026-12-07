import { useState } from 'react'
import { useOnline } from '../../shared/data/hooks.js'
import { useToast } from '../../shared/ui/toast.js'
import SettingsSection from '../settings/SettingsSection.jsx'
import SwitchRow from '../settings/SwitchRow.jsx'
import RootForm from './RootForm.jsx'
import ServerForm from './ServerForm.jsx'
import SyncActions from './SyncActions.jsx'
import { statusLine } from './trilium.js'
import './trilium.css'

// v4.0 (owner, design "Trilium sync"): Settings → Trilium sync – the server
// and ETAPI token, the root note for the to-do tree, the on/off switch and
// the status, Sync now and Resync everything (part 2).
function TriliumSettings({ trilium }) {
  const online = useOnline()
  const toast = useToast()
  const { connection, connect, setRoot, test, setEnabled, syncNow, resyncAll, confirmDeletes } = trilium
  const [testing, setTesting] = useState(false)

  async function handleConnect(values) {
    await connect(values)
    setTesting(true)
    const result = await test()
    setTesting(false)
    toast.show(result.ok ? 'Connected to Trilium.' : result.message, result.ok ? undefined : { tone: 'error' })
  }

  async function handleSetRoot(note) {
    const result = await setRoot(note)
    if (result.ok) toast.show(`Root note: ${result.title}`)
    return result
  }

  const summary = !connection?.has_token ? 'Not connected' : connection.enabled ? 'On' : 'Off'
  const error = Boolean(connection?.last_error)

  return (
    <SettingsSection id="trilium" title="Trilium sync" summary={summary}>
      <div className="settings-card">
        <ServerForm key={connection?.server_url ?? 'new'} connection={connection} onSave={handleConnect} disabled={!online} />
        {connection?.has_token && <RootForm key={connection.root_note_id ?? 'none'} connection={connection} onSetRoot={handleSetRoot} disabled={!online} />}
        <div className="trilium-block">
          <SwitchRow
            label="Sync with Trilium"
            hint="Your groups, lists, tasks and steps, both ways: every 5 minutes, and within a minute after a change here. The latest change wins."
            on={Boolean(connection?.enabled)}
            onToggle={() => setEnabled(!connection.enabled)}
            disabled={!online || !connection?.root_note_id}
          />
          <p className={error ? 'settings-hint trilium-error' : 'settings-hint'} role="status" aria-busy={testing || undefined}>
            {testing ? 'Checking the connection…' : statusLine(connection)}
          </p>
        </div>
        {connection?.enabled && connection.root_note_id && <SyncActions connection={connection} syncNow={syncNow} resyncAll={resyncAll} confirmDeletes={confirmDeletes} disabled={!online} />}
      </div>
      <div className="settings-hint trilium-help">
        <p>How it looks in Trilium: under the root note, each group is a note, its lists are notes inside it, then tasks, then steps. Lists without a group go under “Ungrouped”, tasks without a list under “No list”. Move a task into its list’s “✓ Done” note to tick it off. A note you add in Trilium becomes a group, list, task or step by its level; deleting it there deletes it here – unless it was changed here since.</p>
      </div>
    </SettingsSection>
  )
}

export default TriliumSettings
