import { version } from '../../../package.json'
import '../triliumWidgets/triliumWidgets.css'
import BridgeGuide from './BridgeGuide.jsx'
import BrowserList from './BrowserList.jsx'
import './browserExtension.css'

const FILE = 'habits-brave-extension.zip'

// Where the unpacked folder should live (owner, Step 82). Not "Documents" on
// Windows: OneDrive often moves it to the cloud and may take files off the disk.
const PLACES = [
  { system: 'Windows', path: 'C:\\Users\\<your name>\\Habits', text: 'Create the folder “Habits”, then right-click the zip → Extract All → choose it. Not in Documents or on the Desktop: OneDrive may move those files to the cloud.' },
  { system: 'Linux', path: '~/Habits', text: 'Create the folder “Habits” in your home folder and extract the zip there. Not in a hidden folder (with a dot): Brave may not be allowed to read it.' },
  { system: 'Android', text: 'Not possible: Brave for Android has no extensions. Use this app instead – Lists shows both lists, and Share → Habits saves a page. For the normal ★, see the bridge below.' },
]

// v4.4 (owner): Settings → Browser extension. The browsers that
// use it, the download with a short guide, and the bridge for the phone. The
// sync itself happens in the extension (folder extension/).
function BrowserExtensionSettings({ model }) {
  return (
    <>
      <BrowserList model={model} />
      <section className="settings-section" aria-labelledby="install-extension">
        <h2 className="section-label" id="install-extension">
          Install it
        </h2>
        <div className="settings-card">
          <div className="widgets-guide">
            <ol className="widgets-steps">
              <li>
                <strong>Download the extension</strong>
                <a className="button-ghost widgets-download" href={`/extension/${FILE}`} download={FILE}>
                  Download {FILE}
                </a>
                <span className="settings-hint">Version {version} – always matches this app. On a computer with Brave.</span>
              </li>
              <li>
                <strong>Unpack it into a folder that stays</strong>
                <span className="settings-hint">Brave reads the extension from there every time it starts, so don’t move, rename or delete the folder. Recommended place:</span>
                <dl className="extension-places">
                  {PLACES.map(({ system, text, path }) => (
                    <div key={system}>
                      <dt>{system}</dt>
                      <dd>
                        {path && <code>{path}</code>}
                        <span className="settings-hint">{text}</span>
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
              <li>
                <strong>Add it to Brave</strong>
                <span className="settings-hint">Open brave://extensions, switch on “Developer mode” (top right), click “Load unpacked” and choose the folder “habits-brave-extension” – the one with the file manifest.json in it.</span>
              </li>
              <li>
                <strong>Finish the setup</strong>
                <span className="settings-hint">A page opens: sign in, switch off “Bookmarks” and “Reading list” in Brave Sync, look at the first sync. Repeat this in each Brave. (To keep Brave Sync on, use the bridge below instead.)</span>
              </li>
            </ol>
            <p className="settings-hint">
              <strong>Updating:</strong> download again, replace the files in the same folder, then click the round arrow on the Habits card in brave://extensions. Don’t remove the
              extension – it would forget its sign-in.
            </p>
          </div>
        </div>
      </section>
      <BridgeGuide />
    </>
  )
}

export default BrowserExtensionSettings
