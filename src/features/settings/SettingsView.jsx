import { version } from '../../../package.json'
import { useNow } from '../../shared/hooks/useNow.js'
import { useWideScreen } from '../../shared/hooks/useWideScreen.js'
import BackLink from '../../shared/ui/BackLink.jsx'
import AccountSettings from '../account/AccountSettings.jsx'
import BriefSettings from '../briefs/BriefSettings.jsx'
import BrowserExtensionSettings from '../browserExtension/BrowserExtensionSettings.jsx'
import CalendarSettings from '../calendar/CalendarSettings.jsx'
import { problemCount } from '../issues/issues.js'
import StatusSettings from '../issues/StatusSettings.jsx'
import NotificationSettings from '../notifications/NotificationSettings.jsx'
import ServerSettings from '../servers/ServerSettings.jsx'
import TriliumWidgetsSettings from '../triliumWidgets/TriliumWidgetsSettings.jsx'
import AboutSettings from './AboutSettings.jsx'
import HabitBreakSettings from './HabitBreakSettings.jsx'
import HabitGroupSettings from './HabitGroupSettings.jsx'
import SectionSettings from './SectionSettings.jsx'
import SettingsMenu from './SettingsMenu.jsx'
import { SETTINGS_PAGES, settingsPage, settingsStates } from './settingsPages.js'
import TodoSettings from './TodoSettings.jsx'
import './settings.css'

// What each page shows (texts and order: settingsPages.js).
const CONTENT = {
  sections: ({ settings, update }) => <SectionSettings settings={settings} update={update} />,
  habits: ({ habits, settings, update }) => (
    <>
      <HabitGroupSettings habits={habits} settings={settings} update={update} />
      <HabitBreakSettings settings={settings} update={update} />
    </>
  ),
  todos: ({ settings, update }) => <TodoSettings settings={settings} update={update} />,
  briefs: ({ settings, update }) => <BriefSettings settings={settings} update={update} />,
  reminders: ({ user, settings, update, pushOnThisDevice }) => (
    <NotificationSettings user={user} settings={settings} update={update} pushOnThisDevice={pushOnThisDevice} />
  ),
  status: ({ issues, lastOk }) => <StatusSettings issues={issues} lastOk={lastOk} />,
  calendars: ({ calendars }) => <CalendarSettings calendars={calendars} />,
  servers: ({ servers }) => <ServerSettings servers={servers} />,
  trilium: ({ settings, update }) => <TriliumWidgetsSettings settings={settings} update={update} />,
  browser: ({ browsers }) => <BrowserExtensionSettings model={browsers} />,
  account: ({ user }) => <AccountSettings user={user} />,
  info: () => <AboutSettings />,
}

// Settings (v4.3, owner: "more usable"): a start page with one row per topic,
// and a page per topic. On a computer both are next to each other. `page` is
// the topic from the address (#/settings/<page>); `data` is what the pages
// need: user, settings, update, habits, servers, calendars, browsers, pushOnThisDevice, issues, lastOk.
function SettingsView({ page, data, onShowIssues }) {
  const wide = useWideScreen()
  const now = useNow()
  const current = settingsPage(page) ?? (wide ? 'sections' : null)
  const states = settingsStates({
    settings: data.settings,
    habitGroups: data.habits.groups,
    calendars: data.calendars.sources,
    servers: data.servers.servers,
    latestReports: data.servers.latest,
    pushOnThisDevice: data.pushOnThisDevice,
    email: data.user.email,
    version,
    now,
    problems: data.issues.open.length,
    browsers: data.browsers.browsers,
  })
  // "2 problems: Garmin, Calendar “Work”"
  const { open } = data.issues
  const problem = open.length > 0 ? { text: `${problemCount(open.length)}: ${open.map((item) => item.name).join(', ')}`, onOpen: onShowIssues } : null

  if (wide) {
    return (
      <div className="settings is-wide">
        <BackLink href="#/today">What’s up?</BackLink>
        <h1 className="page-title">Settings</h1>
        <div className="settings-panes">
          <SettingsMenu states={states} current={current} problem={problem} />
          <Page key={current} id={current} data={data} Title="h2" />
        </div>
      </div>
    )
  }
  if (current) {
    return (
      <div className="settings">
        <BackLink href="#/settings">Settings</BackLink>
        <Page key={current} id={current} data={data} Title="h1" />
      </div>
    )
  }
  return (
    <div className="settings">
      <BackLink href="#/today">What’s up?</BackLink>
      <h1 className="page-title">Settings</h1>
      <SettingsMenu states={states} problem={problem} />
    </div>
  )
}

function Page({ id, data, Title }) {
  const { name, intro } = SETTINGS_PAGES[id]
  const Content = CONTENT[id]
  return (
    <section className="settings-page" aria-labelledby="settings-page-title">
      <header>
        <Title id="settings-page-title" className="page-title">
          {name}
        </Title>
        <p className="settings-intro">{intro}</p>
      </header>
      <Content {...data} />
    </section>
  )
}

export default SettingsView
