import { useEffect, useState } from 'react'
import { childrenByPlace, inPlace, shortAddress, webAddress } from '../../../src/features/links/links.js'
import PlaceSelect from '../../../src/features/links/PlaceSelect.jsx'
import SaveTo from '../../../src/features/links/SaveTo.jsx'
import Icon from '../../../src/shared/ui/Icon.jsx'
import { BackupButton, BridgeConflict, ErrorLine, ItemList, OpenSyncSettings, SignIn, SyncWarning, ViaBridge } from './parts.jsx'
import Settings from './Settings.jsx'
import { ask, useExtension, useTask } from './useExtension.js'

const TEXT = { 'signed-out': 'Signed out', offline: 'Offline', failed: 'Problem' }

function statusText({ user, mode, settings, status, waiting }) {
  if (!user) return ''
  if (status.stopped) return 'Stopped'
  if (mode === 'conflict' || (settings.syncOn && mode === 'warning')) return 'Paused'
  if (status.error) return TEXT[status.error]
  if (waiting) return `${waiting} waiting`
  if (mode === 'via') return 'Via the bridge'
  if (!settings.syncOn) return 'Sync off'
  return status.at ? 'In sync' : 'Syncing…'
}

// The window behind the toolbar button.
function Popup() {
  const { state, reload } = useExtension()
  const [view, setView] = useState('home')
  if (!state) return <main className="window" aria-busy="true" />
  const warned = state.mode === 'warning' || state.mode === 'conflict'

  let content
  if (!state.user && !state.offline) content = <SignIn onDone={reload} />
  else if (view === 'settings') content = <Settings state={state} reload={reload} onHome={() => setView('home')} />
  else if (state.status.stopped) content = <Stopped stopped={state.status.stopped} reload={reload} />
  else if (warned && view !== 'save') {
    content = (
      <>
        {state.mode === 'conflict' ? (
          <BridgeConflict browser={state.browser} reload={reload} />
        ) : (
          <>
            <SyncWarning warning={state.warning} reload={reload} canBridge={Boolean(state.user)} />
            <OpenSyncSettings />
          </>
        )}
        <p className="soft">Still works: saving pages, import, and export to a file.</p>
        <button type="button" className="button-outline" onClick={() => setView('save')}>
          Save this page
        </button>
      </>
    )
  } else {
    content = (
      <>
        <SavePage folders={state.folders} />
        {state.mode === 'via' && <ViaBridge browser={state.browser} />}
      </>
    )
  }

  return (
    <main className="window">
      <header className="window-head">
        <span className="wordmark">Habits</span>
        <span className="window-status" role="status">
          {statusText(state)}
        </span>
        {state.user && (
          <button type="button" className="icon-button" aria-label={view === 'settings' ? 'Back' : 'Settings'} onClick={() => setView(view === 'settings' ? 'home' : 'settings')}>
            {view === 'settings' ? '✕' : <Icon path="M4 8h9M19 8h1M4 16h1M11 16h9M16 5.5v5M8 13.5v5" size={18} outline />}
          </button>
        )}
      </header>
      <div className="window-body">{content}</div>
    </main>
  )
}

function SavePage({ folders }) {
  const [page, setPage] = useState(null)
  const [target, setTarget] = useState('bookmarks')
  const [place, setPlace] = useState('bar')
  const [saved, setSaved] = useState(null)
  const { busy, error, run } = useTask()
  useEffect(() => {
    chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => setPage({ url: tab?.url ?? '', title: tab?.title ?? '' }))
  }, [])
  if (!page) return null
  if (!webAddress(page.url)) return <p className="soft">This page can’t be saved – only web pages can. Open one and click here again.</p>

  if (saved) {
    return (
      <div className="stack">
        <p role="status">
          <strong>{saved.queued ? 'Saved here – it is sent as soon as there is a connection.' : saved.added ? `Saved to ${target === 'reading' ? 'your reading list' : 'your bookmarks'}` : 'Already on your reading list'}</strong>
        </p>
        <ErrorLine>{error}</ErrorLine>
        {saved.added && (
          <button type="button" className="button-outline" disabled={busy} onClick={() => run(async () => { await ask('undoSave', saved); setSaved(null) })}>
            Undo
          </button>
        )}
      </div>
    )
  }

  const places = childrenByPlace(folders.map((row) => ({ ...row, ...inPlace(row.parent), created_at: '' })))
  function handleSubmit(event) {
    event.preventDefault()
    run(async () => setSaved(await ask('savePage', { url: page.url, title: page.title, target, place })))
  }
  return (
    <form className="stack" onSubmit={handleSubmit}>
      <div className="page-line">
        <span className="page-letter" aria-hidden="true">
          {([...(page.title.trim() || shortAddress(page.url))][0] ?? '?').toUpperCase()}
        </span>
        <span>
          <span className="item-title">{page.title || shortAddress(page.url)}</span>
          <span className="item-address">{shortAddress(page.url)}</span>
        </span>
      </div>
      <SaveTo value={target} onChange={setTarget} />
      {target === 'bookmarks' && <PlaceSelect places={places} value={place} onChange={setPlace} />}
      <ErrorLine>{error}</ErrorLine>
      <button type="submit" className="button-primary" disabled={busy}>
        {busy ? 'Saving…' : 'Save'}
      </button>
    </form>
  )
}

// The brake: too many deletions at once.
function Stopped({ stopped, reload }) {
  const { busy, error, run } = useTask()
  const { side, what, items } = stopped
  const noun = what === 'reading' ? 'reading list items' : 'bookmarks'
  const decide = (remove) => run(async () => { await ask('decide', { remove }); reload() })
  return (
    <section className="stack" aria-label="Sync has stopped">
      <h2>
        <Icon name="warning" size={22} outline className="amber" /> {items.length} {noun} would be deleted
      </h2>
      <p className="soft">{side === 'habits' ? 'They are missing in this Brave but still in Habits.' : 'They were deleted in Habits but are still in this Brave.'} Sync has stopped until you decide.</p>
      <ItemList items={items} />
      <BackupButton from={side}>Save a backup file first</BackupButton>
      <ErrorLine>{error}</ErrorLine>
      <button type="button" className="button-primary" disabled={busy} onClick={() => decide(false)}>
        {side === 'habits' ? 'Keep them and restore them here' : 'Keep them, in Habits too'}
      </button>
      <button type="button" className="button-danger" disabled={busy} onClick={() => decide(true)}>
        Delete all {items.length} {side === 'habits' ? 'in Habits' : 'in this Brave'}
      </button>
      <p className="soft small">{side === 'habits' ? 'In Habits, deleted items can be restored for 30 days.' : 'Brave can’t bring them back; the backup file can.'}</p>
    </section>
  )
}

export default Popup
