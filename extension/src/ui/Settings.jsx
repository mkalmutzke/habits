import { useState } from 'react'
import { BackupButton, BridgeConflict, ErrorLine, FirstSync, ItemList, OpenSyncSettings, SyncWarning, ThisBrave, ViaBridge } from './parts.jsx'
import { ask, count, useTask } from './useExtension.js'

const APP_URL = import.meta.env.VITE_APP_URL

// Behind the settings button: the sync switch, Import and Export, the account.
function Settings({ state, reload, onHome }) {
  const [comparing, setComparing] = useState(false)
  const [message, setMessage] = useState(null)
  const [extras, setExtras] = useState(null)
  const { busy, error, run } = useTask()
  const { syncOn } = state.settings
  const { mode, browser } = state
  const blocked = mode !== 'direct' && mode !== 'bridge'

  const exportWaits = mode === 'conflict' || (state.warning.bookmarks && !browser.bridge)

  if (comparing && !syncOn) return <FirstSync onDone={() => { reload(); onHome() }} onCancel={() => setComparing(false)} />

  const doImport = () =>
    run(async () => {
      const added = await ask('importFromBrave')
      setMessage(`Added to Habits: ${count(added.bookmarks, 'bookmark')} and ${count(added.reading, 'reading list item')}.`)
    })
  const doExport = () =>
    run(async () => {
      const result = await ask('exportToBrave')
      setMessage(`Added to this Brave: ${count(result.added, 'item')}.`)
      setExtras(result.extras.length ? result.extras : null)
    })

  if (extras) {
    return (
      <section className="stack" aria-label="Only in this Brave">
        <h2>{count(extras.length, 'item')} only in this Brave</h2>
        <p className="soft">{message} {extras.length === 1 ? 'It is' : 'These are'} not in Habits. Keep everything here, or remove it so that both are the same?</p>
        <ItemList items={extras} />
        <BackupButton>Save a backup file first</BackupButton>
        <ErrorLine>{error}</ErrorLine>
        <button type="button" className="button-primary" onClick={() => setExtras(null)}>
          Keep
        </button>
        <button type="button" className="button-danger" disabled={busy} onClick={() => run(async () => { await ask('exportToBrave', { remove: extras.map((item) => item.id) }); setExtras(null) })}>
          Remove {extras.length} from this Brave
        </button>
      </section>
    )
  }

  return (
    <div className="stack">
      <div className="switch-line">
        <div>
          <strong id="keep-in-sync">Keep this Brave in sync</strong>
          <p className="soft">{syncOn ? 'Bookmarks and reading list, both ways.' : 'Off: only the buttons below work.'}</p>
        </div>
        <button type="button" className="switch" aria-labelledby="keep-in-sync" aria-pressed={syncOn} disabled={busy || (blocked && !syncOn)} onClick={() => (syncOn ? run(() => ask('stopSync')) : setComparing(true))} />
      </div>
      {mode === 'warning' && (
        <>
          <SyncWarning warning={state.warning} reload={reload} canBridge={Boolean(state.user)} />
          <OpenSyncSettings />
        </>
      )}
      {mode === 'conflict' && <BridgeConflict browser={browser} reload={reload} />}
      {mode === 'via' && <ViaBridge browser={browser} />}
      {syncOn && !blocked && (
        <button type="button" className="button-outline" disabled={busy} onClick={() => run(() => ask('syncNow'))}>
          {busy ? 'Syncing…' : 'Sync now'}
        </button>
      )}
      {!syncOn && (
        <>
          <Section title="Import from this Brave" text="Adds what Habits doesn’t have yet. Repeat it in each Brave.">
            <button type="button" className="button-outline" disabled={busy} onClick={doImport}>
              Import bookmarks and reading list
            </button>
          </Section>
          <Section title="Export to this Brave" text={exportWaits ? 'Waits: Brave Sync is on here, and this Brave isn’t the bridge.' : 'Adds and updates. Asks before it removes anything.'}>
            <button type="button" className="button-outline" disabled={busy || exportWaits} onClick={doExport}>
              Update this Brave
            </button>
          </Section>
        </>
      )}
      <Section title="Export to a file" text="A bookmarks HTML file that other browsers can import.">
        <BackupButton from="habits" className="button-outline">
          Save bookmarks file
        </BackupButton>
      </Section>
      {browser.id && <ThisBrave key={browser.name} browser={browser} reload={reload} />}
      {message && <p role="status">{message}</p>}
      <ErrorLine>{error}</ErrorLine>
      <footer className="account-line">
        <span className="soft small">{state.user?.email}</span>
        {APP_URL && (
          <a href={`${APP_URL}/#/lists`} target="_blank" rel="noreferrer">
            Open Habits
          </a>
        )}
        <button type="button" className="text-link" disabled={busy} onClick={() => run(() => ask('signOut'))}>
          Sign out
        </button>
      </footer>
    </div>
  )
}

function Section({ title, text, children }) {
  return (
    <section className="option" aria-label={title}>
      <strong>{title}</strong>
      <p className="soft">{text}</p>
      {children}
    </section>
  )
}

export default Settings
