import { useState } from 'react'
import Icon from '../../../src/shared/ui/Icon.jsx'
import { ask, download, fileName, useTask } from './useExtension.js'

const SYNC_SETTINGS = 'brave://settings/braveSync/setup'

export function ErrorLine({ children }) {
  return children ? (
    <p className="form-error" role="alert">
      {children}
    </p>
  ) : null
}

// The email, then the code from the email – as in the app.
export function SignIn({ onDone }) {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [sentTo, setSentTo] = useState(null)
  const { busy, error, run } = useTask()

  function handleSubmit(event) {
    event.preventDefault()
    run(async () => {
      if (sentTo) {
        await ask('verifyCode', { email: sentTo, code })
        onDone()
        return
      }
      const address = email.trim().toLowerCase()
      await ask('sendCode', { email: address })
      setSentTo(address)
    })
  }

  return (
    <form className="stack" onSubmit={handleSubmit}>
      {sentTo ? (
        <>
          <p className="soft" role="status">
            If <strong>{sentTo}</strong> may use Habits, a code is on its way.
          </p>
          <label className="field-stack">
            <span className="field-label">Code from the email</span>
            <input key="code" className="input" autoFocus value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 10))} inputMode="numeric" autoComplete="one-time-code" />
          </label>
        </>
      ) : (
        <label className="field-stack">
          <span className="field-label">Email address</span>
          <input key="email" className="input" type="email" autoFocus value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required />
        </label>
      )}
      <ErrorLine>{error}</ErrorLine>
      <button type="submit" className="button-primary" disabled={busy || (sentTo ? code.length < 6 : !email.trim())}>
        {sentTo ? 'Sign in' : 'Send code'}
      </button>
      {sentTo && (
        <button type="button" className="button-ghost" onClick={() => setSentTo(null)}>
          Use another email or get a new code
        </button>
      )}
    </form>
  )
}

// Two syncs would change the same bookmarks: Habits waits until Brave Sync
// is off for both lists.
export function SyncWarning({ warning, reload }) {
  return (
    <section className="sync-warning" aria-label="Turn off Brave Sync">
      <h2>
        <Icon name="warning" size={20} outline /> Turn off Brave Sync
      </h2>
      <p>Two syncs would change the same items. Habits sync is paused until both are off.</p>
      <div className="warning-line">
        <span className={warning.bookmarks ? 'mark is-on' : 'mark is-off'} aria-hidden="true">
          {warning.bookmarks ? '!' : '✓'}
        </span>
        <div>
          <strong>{warning.bookmarks ? 'Bookmarks is still on' : 'Bookmarks is off'}</strong>
          {warning.bookmarks && <p>This line clears by itself.</p>}
        </div>
      </div>
      <label className="warning-line">
        <input type="checkbox" checked={!warning.reading} onChange={(event) => ask('confirmReading', { on: event.target.checked }).then(reload)} />
        <div>
          <strong>I turned off Reading list</strong>
          <p>Brave can’t tell us, so please confirm.</p>
        </div>
      </label>
    </section>
  )
}

export function OpenSyncSettings() {
  const [failed, setFailed] = useState(false)
  return (
    <>
      <button type="button" className="button-primary" onClick={() => chrome.tabs.create({ url: SYNC_SETTINGS }).catch(() => setFailed(true))}>
        Open Brave Sync settings
      </button>
      {failed && <p className="soft">Please open it by hand: Brave’s menu → Settings → Sync.</p>}
    </>
  )
}

export function BackupButton({ from = 'brave', children, className = 'button-ghost' }) {
  const { busy, error, run } = useTask()
  return (
    <>
      <button type="button" className={className} disabled={busy} onClick={() => run(async () => download(await ask('file', { from }), fileName(from === 'brave' ? 'brave-backup' : 'habits-bookmarks')))}>
        {children}
      </button>
      <ErrorLine>{error}</ErrorLine>
    </>
  )
}

// What the first sync will do, before it does it.
export function FirstSync({ onDone, onCancel }) {
  const [numbers, setNumbers] = useState(null)
  const { busy, error, run } = useTask()
  if (!numbers) {
    return (
      <div className="stack">
        <p>First you see what would happen. Nothing changes yet.</p>
        <ErrorLine>{error}</ErrorLine>
        <button type="button" className="button-primary" disabled={busy} onClick={() => run(async () => setNumbers(await ask('preview')))}>
          {busy ? 'Comparing…' : 'Compare this Brave with Habits'}
        </button>
        {onCancel && (
          <button type="button" className="button-ghost" onClick={onCancel}>
            Not now
          </button>
        )}
      </div>
    )
  }
  const lines = [
    [numbers.toHabits, 'from-brave', 'bookmarks from this Brave go to Habits'],
    [numbers.toBrave, 'from-habits', 'bookmarks from Habits come to this Brave'],
    [numbers.same, 'soft', 'are the same and stay as they are'],
    [numbers.reading, '', 'reading list items are combined'],
  ]
  return (
    <section className="stack" aria-label="First sync">
      <h2>Ready for the first sync</h2>
      <p className="soft">It only adds. Nothing is deleted, here or in Habits.</p>
      <ul className="numbers">
        {lines.map(([number, tone, text]) => (
          <li key={text}>
            <strong className={tone}>{number}</strong> {text}
          </li>
        ))}
      </ul>
      <BackupButton>Save a backup file first</BackupButton>
      <ErrorLine>{error}</ErrorLine>
      <button type="button" className="button-primary" disabled={busy} onClick={() => run(async () => { await ask('startSync'); onDone() })}>
        {busy ? 'Syncing…' : 'Start sync'}
      </button>
    </section>
  )
}

export function ItemList({ items }) {
  const [all, setAll] = useState(false)
  const shown = all ? items : items.slice(0, 3)
  return (
    <>
      <ul className="item-list">
        {shown.map((item, index) => (
          <li key={index}>
            <span className="item-title">{item.title || item.url || 'Without a name'}</span>
            <span className="item-address">{item.url ?? 'folder'}</span>
          </li>
        ))}
      </ul>
      {!all && items.length > 3 && (
        <button type="button" className="text-link" onClick={() => setAll(true)}>
          Show all {items.length}
        </button>
      )}
    </>
  )
}
