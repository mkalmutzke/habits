import { bridgesOf, hasBridgeConflict, namesOf } from './browsers.js'
import './browserExtension.css'

// Shown as long as more than one browser is set up as the bridge (owner, v4.4).
// `link`: outside Settings, with the way to fix it.
function BridgeWarning({ browsers, link = false }) {
  if (!hasBridgeConflict(browsers)) return null
  return (
    <div className="bridge-warning" role="alert">
      <strong>Two bridges</strong>
      <p>
        {namesOf(bridgesOf(browsers))} are set up as the bridge at the same time. That can double or lose bookmarks, so their sync is paused. Keep only one.
      </p>
      {link && <a href="#/settings/browser">Choose the bridge</a>}
    </div>
  )
}

export default BridgeWarning
