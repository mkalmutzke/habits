import { version } from '../../../package.json'
import { useOnline } from '../../shared/data/hooks.js'
import { useNow } from '../../shared/hooks/useNow.js'
import SettingsSection from '../settings/SettingsSection.jsx'
import SwitchRow from '../settings/SwitchRow.jsx'
import { FOLDER_TITLE, joinTitles, lastUsedText, NOTE_TITLES, PACKAGE_NAME, PACKAGE_URL, SOURCE_URL, TRILIUM_HOST } from './triliumWidgets.js'
import './triliumWidgets.css'

// v4.1 (owner): Settings → Trilium widgets. Off by default; while off the
// Trilium pages show only "switched off" and load nothing (src/embed). On:
// the status and a short guide – download, import, connect, check.
function TriliumWidgetsSettings({ settings, update }) {
  const online = useOnline()
  const now = useNow()
  const on = Boolean(settings.trilium_widgets)
  const pages = joinTitles(NOTE_TITLES)

  return (
    <SettingsSection id="trilium-widgets" title="Trilium widgets" summary={on ? 'On' : 'Off'}>
      <div className="settings-card">
        <SwitchRow
          label="Use the Trilium widgets"
          hint={`Use ${pages} inside your Trilium notes.`}
          on={on}
          onToggle={() => update({ trilium_widgets: !on })}
          disabled={!online}
        />
        {on ? (
          <div className="widgets-guide">
            <p className={settings.trilium_last_seen_at ? 'widgets-status connected' : 'widgets-status'} role="status">
              {lastUsedText(settings.trilium_last_seen_at, now)}
            </p>
            <ol className="widgets-steps">
              <li>
                <strong>Download the widget package</strong>
                <a className="button-ghost widgets-download" href={PACKAGE_URL} download={PACKAGE_NAME}>
                  Download {PACKAGE_NAME}
                </a>
                <span className="settings-hint">
                  Version {version} – always matches this app. Source: <a href={SOURCE_URL}>habits repository</a>, folder trilium-widget/
                </span>
              </li>
              <li>
                <strong>Import it in Trilium</strong>
                <span className="settings-hint">
                  Right-click the note where it should go → Import into note → choose the file → Import. A folder “{FOLDER_TITLE}” appears with {pages}.
                </span>
              </li>
              <li>
                <strong>Connect to the app</strong>
                <span className="settings-hint">Open “{NOTE_TITLES[0]}”, enter your email and the code from the email. Once in the Trilium desktop app, once per browser.</span>
              </li>
              <li>
                <strong>Check</strong>
                <span className="settings-hint">The line above says “Connected”. Notes can be moved or renamed in Trilium freely.</span>
              </li>
            </ol>
            <p className="settings-hint">
              Allowed Trilium address: <strong>{TRILIUM_HOST}</strong>. Switching off stops the widgets at once; delete the “{FOLDER_TITLE}” folder in Trilium if
              you no longer need it.
            </p>
          </div>
        ) : (
          <p className="settings-hint widgets-off">While this is off, the Trilium pages of the app show only “switched off” and load nothing.</p>
        )}
      </div>
    </SettingsSection>
  )
}

export default TriliumWidgetsSettings
