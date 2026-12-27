import { useState } from 'react'
import { BackupButton, ErrorLine, FirstSync, ItemList, OpenSyncSettings, SyncWarning } from './parts.jsx'
import { ask, count, useTask } from './useExtension.js'

const APP_URL = import.meta.env.VITE_APP_URL

// Behind the settings button: the sync switch, Import and Export, the account.
function Settings({ state, reload, onHome }) {
  const [comparing, setComparing] = useState(false)
  const [message, setMessage] = useState(null)
  const [extras, setExtras] = useState(null)
  const { busy, error, run } = useTask()
  const { syncOn } = state.settings
  const warned = state.warning.bookmarks || state.warning.reading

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
        <button type="button" className="switch" aria-labelledby="keep-in-sync" aria-pressed={syncOn} disabled={busy || (warned && !syncOn)} onClick={() => (syncOn ? run(() => ask('stopSync')) : setComparing(true))} />
      </div>
      {warned && (
        <>
          <SyncWarning warning={state.warning} reload={reload} />
          <OpenSyncSettings />
        </>
      )}
      {syncOn && !warned && (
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
          <Section title="Export to this Brave" text={state.warning.bookmarks ? 'Waits until Bookmarks is off in Brave Sync.' : 'Adds and updates. Asks before it removes anything.'}>
            <button type="button" className="button-outline" disabled={busy || state.warning.bookmarks} onClick={doExport}>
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
