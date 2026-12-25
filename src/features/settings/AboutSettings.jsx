import { version } from '../../../package.json'
import Icon from '../../shared/ui/Icon.jsx'
import '../about/about.css'

// Settings → About: the version and the way to "How it's built".
function AboutSettings() {
  return (
    <>
      <p className="settings-hint">Version {version}</p>
      <a className="settings-link" href="#/settings/about">
        <span className="settings-link-text">
          <span>How it’s built</span>
          <span className="settings-hint">Architecture, database, reminders, security, tests</span>
        </span>
        <Icon name="chevronRight" size={16} outline />
      </a>
    </>
  )
}

export default AboutSettings
