import { useOnline } from '../../shared/data/hooks.js'
import { useNow } from '../../shared/hooks/useNow.js'
import ConfirmDelete from '../../shared/ui/ConfirmDelete.jsx'
import { NameField } from '../settings/HabitGroupSettings.jsx'
import SwitchRow from '../settings/SwitchRow.jsx'
import BridgeWarning from './BridgeWarning.jsx'
import { browserState, seenText } from './browsers.js'

// Every Brave that is signed in with the extension: its name (free to choose),
// how it syncs, and whether it is the bridge.
function BrowserList({ model }) {
  const online = useOnline()
  const now = useNow()
  const { browsers, editBrowser, removeBrowser } = model

  return (
    <section className="settings-section" aria-labelledby="your-browsers">
      <h2 className="section-label" id="your-browsers">
        Your browsers
      </h2>
      <BridgeWarning browsers={browsers} />
      <div className="settings-card">
        {browsers.length === 0 && <p className="settings-hint browser-none">None yet. A Brave appears here once you sign in to the extension there.</p>}
        {browsers.map((browser) => {
          const state = browserState(browser, browsers)
          return (
            <div key={browser.id} className="browser-row" role="group" aria-label={browser.name}>
              <NameField name={browser.name} label={`Name of browser ${browser.name}`} onSave={(name) => editBrowser(browser.id, { name })} disabled={!online} />
              <p className={`settings-hint${state.problem ? ' browser-problem' : ''}`}>
                {state.text} · {seenText(browser.last_seen_at, now)}
              </p>
              <SwitchRow
                label="Bridge"
                hint="Passes everything between Brave Sync and Habits"
                on={browser.bridge}
                onToggle={() => editBrowser(browser.id, { bridge: !browser.bridge })}
                disabled={!online}
              />
              <ConfirmDelete
                label="Remove"
                confirmLabel="Remove"
                question="Remove it from this list? Bookmarks stay. If the extension is still signed in there, it comes back, but not as the bridge."
                onConfirm={() => removeBrowser(browser.id)}
                disabled={!online}
              />
            </div>
          )
        })}
      </div>
      <p className="settings-hint">An extension can’t read the computer’s name, so give each Brave a name you recognise.</p>
    </section>
  )
}

export default BrowserList
