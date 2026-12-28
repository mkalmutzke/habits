import { BridgeConflict, FirstSync, OpenSyncSettings, SignIn, SyncWarning, ViaBridge } from './parts.jsx'
import { useExtension } from './useExtension.js'

// Opens right after installing: sign in, turn off Brave Sync for both lists,
// look at the first sync.
function Setup() {
  const { state, reload } = useExtension()
  if (!state) return <main className="setup-page" aria-busy="true" />
  const { mode, browser } = state
  const step = !state.user ? 1 : mode === 'via' || (state.settings.syncOn && mode !== 'conflict' && mode !== 'warning') ? 4 : mode === 'direct' || mode === 'bridge' ? 3 : 2
  const steps = [
    ['Sign in', 'With the code from your email.'],
    ['Turn off Brave Sync for both lists, or use a bridge', 'Two syncs can double or lose items.'],
    ['Look at the first sync', 'See what is added before anything changes.'],
  ]

  return (
    <main className="setup-page">
      <div>
        <span className="wordmark">Habits</span>
        <h1>{step < 4 ? 'Finish the setup' : mode === 'bridge' ? 'This Brave is the bridge' : mode === 'via' ? 'Nothing more to do' : 'This Brave is in sync'}</h1>
        <p className="soft">The same bookmarks and reading list in every Brave, in the app and in Trilium.</p>
        <ol className="setup-steps">
          {steps.map(([title, text], index) => (
            <li key={title} aria-current={step === index + 1 ? 'step' : undefined} className={step > index + 1 ? 'done' : undefined}>
              <span className="setup-number" aria-hidden="true">
                {step > index + 1 ? '✓' : index + 1}
              </span>
              <span>
                <strong>{title}</strong>
                <span className="soft">{text}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
      <div className="stack">
        {step === 1 && <SignIn onDone={reload} />}
        {mode === 'conflict' && <BridgeConflict browser={browser} reload={reload} />}
        {mode === 'warning' && (
          <>
            <SyncWarning warning={state.warning} reload={reload} canBridge={Boolean(state.user)} />
            <section className="card">
              <strong>In Brave’s settings</strong>
              <p className="soft">
                Open Sync, choose what to sync, then switch off <strong>Bookmarks</strong> and <strong>Reading list</strong>. Passwords and everything else can stay on. If you don’t use Brave Sync, just tick the box.
              </p>
            </section>
            <OpenSyncSettings />
          </>
        )}
        {step === 3 && <FirstSync onDone={reload} />}
        {step === 4 && mode === 'via' && <ViaBridge browser={browser} />}
        {step === 4 && mode === 'bridge' && (
          <section className="card">
            <strong>Keep Brave Sync on, here and on the phone</strong>
            <p className="soft">What you save in Brave on the phone comes to Habits whenever Brave runs on this computer. Use the bridge on one computer only.</p>
          </section>
        )}
        {step === 4 && (
          <section className="card">
            <strong>Everything is ready</strong>
            <p className="soft">You can close this tab. The Habits button in the toolbar saves the page you are on. Tip: pin it with the puzzle icon.</p>
          </section>
        )}
      </div>
    </main>
  )
}

export default Setup
