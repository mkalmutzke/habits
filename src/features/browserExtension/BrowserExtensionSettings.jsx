import { version } from '../../../package.json'
import '../triliumWidgets/triliumWidgets.css'

const FILE = 'habits-brave-extension.zip'

// v4.4 (owner): Settings → Browser extension. The download and a short guide;
// everything else happens in the extension itself (folder extension/).
function BrowserExtensionSettings() {
  return (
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
            <span className="settings-hint">For example Documents → Habits. Brave loads the extension from there every time it starts.</span>
          </li>
          <li>
            <strong>Add it to Brave</strong>
            <span className="settings-hint">Open brave://extensions, switch on “Developer mode” (top right), click “Load unpacked” and choose the unpacked folder.</span>
          </li>
          <li>
            <strong>Finish the setup</strong>
            <span className="settings-hint">A page opens: sign in, switch off “Bookmarks” and “Reading list” in Brave Sync, look at the first sync. Repeat this in each Brave.</span>
          </li>
        </ol>
        <p className="settings-hint">
          <strong>Updating:</strong> download again, replace the files in the same folder, then click the round arrow on the Habits card in brave://extensions. Don’t remove the
          extension – it would forget its sign-in.
        </p>
      </div>
    </div>
  )
}

export default BrowserExtensionSettings
