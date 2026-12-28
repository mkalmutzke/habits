import { BRIEFS, isOn } from '../briefs/briefs.js'
import { extensionState } from '../browserExtension/browsers.js'
import { problemCount } from '../issues/issues.js'
import { SECTIONS, sectionDisplay } from '../sections/sections.js'
import { serverStatus, worstTone } from '../servers/serverStatus.js'

// The start page of Settings (v4.3, owner): every topic is a row in one of
// four groups, with its state on a small line, and opens its own page
// (#/settings/<id>). Plain data and helpers, no React.
// `words`: what else the search finds the topic by.
export const SETTINGS_GROUPS = [
  { name: 'Your pages', pages: ['sections', 'habits', 'todos', 'briefs'] },
  { name: 'Notifications', pages: ['reminders', 'status'] },
  { name: 'Connections', pages: ['calendars', 'servers', 'trilium', 'browser'] },
  { name: 'App', pages: ['account', 'info'] },
]

export const SETTINGS_PAGES = {
  sections: { name: 'Sections and order', icon: 'grid', intro: 'What each page shows, and in which order.', words: 'modules cards icons hide show move drag arrange server health ibkr garmin shopping dawn what’s up' },
  habits: { name: 'Habits', icon: 'habit', intro: 'Groups and breaks, together on one page.', words: 'groups breaks limit streak' },
  todos: { name: 'To-dos', icon: 'todos', intro: 'How your tasks are shown.', words: 'tasks lists deleted' },
  briefs: { name: 'Daily briefs', icon: 'newspaper', intro: 'Written every morning, ready at 08:00.', words: 'news jobs ibkr world countries topics' },
  reminders: { name: 'Reminders', icon: 'bell', intro: 'How and when the app reminds you.', words: 'push email quiet hours notifications pop-ups test' },
  status: { name: 'Status and errors', icon: 'pulse', intro: 'Every connection of the app, and what went wrong lately.', words: 'errors log problems sync connections garmin ibkr' },
  calendars: { name: 'Calendars', icon: 'calendar', intro: 'Read every 15 minutes. Events are changed in the calendar app itself.', words: 'ical google icloud outlook address colour events' },
  servers: { name: 'Servers', icon: 'server', intro: 'Each server reports every 5 minutes.', words: 'agent health limits cpu disk memory token' },
  trilium: { name: 'Trilium widgets', icon: 'note', intro: 'Use the app’s pages inside your Trilium notes.', words: 'notes embed package download' },
  browser: { name: 'Browser extension', icon: 'puzzle', intro: 'The same bookmarks and reading list in every Brave.', words: 'brave chrome bookmarks reading list sync import export download bridge phone android computer' },
  account: { name: 'Account and data', icon: 'user', intro: 'Your sign-in and your data.', words: 'email sign out delete' },
  info: { name: 'About', icon: 'info', intro: 'Version and how the app is built.', words: 'version architecture database security' },
}

// Old or unknown addresses open the start page.
export const settingsPage = (id) => (Object.hasOwn(SETTINGS_PAGES, id ?? '') ? id : null)

// The groups with the pages whose name or words contain every typed word.
export function searchSettings(query) {
  const typed = query.trim().toLowerCase().replaceAll("'", '’').split(/\s+/).filter(Boolean)
  const fits = (id) => {
    const text = `${SETTINGS_PAGES[id].name} ${SETTINGS_PAGES[id].words}`.toLowerCase()
    return typed.every((word) => text.includes(word))
  }
  return SETTINGS_GROUPS.map((group) => ({ ...group, pages: group.pages.filter(fits) })).filter((group) => group.pages.length > 0)
}

const count = (number, one, many = `${one}s`) => `${number} ${number === 1 ? one : many}`
const SERVER_STATE = { ok: 'healthy', warn: 'needs a look', down: 'no report', none: 'waiting for a report' }

function remindersState(settings, pushOnThisDevice) {
  const on = [pushOnThisDevice && 'push', settings.inapp_on && 'in-app', settings.email_on && 'email'].filter(Boolean)
  const text = on.length === 0 ? 'off' : on.length === 1 ? on[0] : `${on.slice(0, -1).join(', ')} and ${on.at(-1)}`
  const quiet = settings.quiet_start && settings.quiet_end ? ` · quiet ${settings.quiet_start.slice(0, 5)} to ${settings.quiet_end.slice(0, 5)}` : ''
  return text[0].toUpperCase() + text.slice(1) + quiet
}

// The small line of every row: { text, problem }. `problem` colours it.
export function settingsStates({ settings, habitGroups, calendars, servers, latestReports, pushOnThisDevice, email, version, now, problems, browsers }) {
  const shown = Object.keys(SECTIONS).filter((id) => sectionDisplay(settings, id) !== 'off').length
  const kinds = Object.keys(BRIEFS)
  const limit = settings.habit_break_limit
  const failing = calendars.filter((calendar) => calendar.enabled && calendar.last_error)
  const tone = worstTone(servers.map((server) => serverStatus(server, latestReports.get(server.id), now).tone))
  const plain = (text) => ({ text, problem: false })
  return {
    sections: plain(`${shown} of ${Object.keys(SECTIONS).length} shown`),
    habits: plain(`${count(habitGroups.length + 1, 'group')} · ${limit == null ? 'no break limit' : `${count(limit, 'break')} per month`}`),
    todos: plain(settings.show_deleted_tasks ? 'Deleted tasks shown' : 'Deleted tasks hidden'),
    briefs: plain(`${kinds.filter((kind) => isOn(settings, kind)).length} of ${kinds.length} on`),
    reminders: plain(remindersState(settings, pushOnThisDevice)),
    status: problems > 0 ? { text: `${problemCount(problems)} now`, problem: true } : plain('Everything is working'),
    calendars: {
      text: calendars.length === 0 ? 'None yet' : `${count(calendars.length, 'calendar')}${failing.length ? ` · “${failing[0].name}” can’t be read` : ''}`,
      problem: failing.length > 0,
    },
    servers: { text: servers.length === 0 ? 'None yet' : `${count(servers.length, 'server')} · ${SERVER_STATE[tone]}`, problem: tone === 'warn' || tone === 'down' },
    trilium: plain(settings.trilium_widgets ? 'On' : 'Off'),
    browser: extensionState(browsers),
    account: plain(email),
    info: plain(`Version ${version}`),
  }
}
