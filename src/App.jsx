import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import AppHeader from './AppHeader.jsx'
import SignInScreen from './features/account/SignInScreen.jsx'
import { useSession } from './features/account/useSession.js'
import { useHabits } from './features/habits/useHabits.js'
import { useShopping } from './features/shopping/useShopping.js'
import ReminderRow from './features/notifications/ReminderRow.jsx'
import { useInAppReminders, usePushOnThisDevice, useReminders } from './features/notifications/useReminders.js'
import BriefWindow from './features/briefs/BriefWindow.jsx'
import { BRIEFS, briefTitle, iconShown, isNew } from './features/briefs/briefs.js'
import { useBriefs } from './features/briefs/useBriefs.js'
import { useGarmin } from './features/garmin/useGarmin.js'
import { usePortfolio } from './features/portfolio/usePortfolio.js'
import ServerWindow from './features/servers/ServerWindow.jsx'
import { serverStatus, worstTone } from './features/servers/serverStatus.js'
import { useServers } from './features/servers/useServers.js'
import { useCalendars } from './features/calendar/useCalendars.js'
import IssuesWindow from './features/issues/IssuesWindow.jsx'
import ServerDownBox from './features/issues/ServerDownBox.jsx'
import { problemCount } from './features/issues/issues.js'
import { useIssues } from './features/issues/useIssues.js'
import { lastWorked, useIssueActions } from './features/issues/useIssueActions.js'
import HeaderTools from './features/sections/HeaderTools.jsx'
import SectionContent from './features/sections/SectionContent.jsx'
import SectionsPage from './features/sections/SectionsPage.jsx'
import { HEADER_ROOM, iconSections, SECTIONS, sectionDisplay, serverShown } from './features/sections/sections.js'
import { useBrowsers } from './features/browserExtension/useBrowsers.js'
import SettingsView from './features/settings/SettingsView.jsx'
import BookmarksView from './features/links/BookmarksView.jsx'
import { sharedLink } from './features/links/links.js'
import LinksLine from './features/links/LinksLine.jsx'
import ListsSwitcher from './features/links/ListsSwitcher.jsx'
import { listsView } from './features/links/listsViews.js'
import ReadingView from './features/links/ReadingView.jsx'
import SharedLinkModal from './features/links/SharedLinkModal.jsx'
import ListsView from './features/todos/ListsView.jsx'
import ListView from './features/todos/ListView.jsx'
import TaskDetail from './features/todos/TaskDetail.jsx'
import './features/todos/todos.css'
import { isOpen } from './features/todos/smartLists.js'
import { useTodos } from './features/todos/useTodos.js'
import { useSettings, useTimeZoneSetting } from './features/settings/useSettings.js'
import DataProvider from './shared/data/DataProvider.jsx'
import { useOnline, useTable } from './shared/data/hooks.js'
import { useWatchServer } from './shared/data/reachability.js'
import { isConfigured } from './shared/data/supabaseClient.js'
import { useRoute } from './shared/hooks/useRoute.js'
import { useNow } from './shared/hooks/useNow.js'
import { useToday } from './shared/hooks/useToday.js'
import ToolButton from './shared/ui/ToolButton.jsx'
import { loadListsView, saveListsView } from './storage/preferences.js'
import './app.css'

// "How it's built" is only downloaded when it's opened (design v3 §2.6).
const AboutPage = lazy(() => import('./features/about/AboutPage.jsx'))

// v4.4: a page shared to the app (Share → Habits) arrives in the address. It is
// read once and taken out of the address, so a reload doesn't ask again.
const shared = sharedLink(window.location.search)
if (window.location.search.includes('share_')) window.history.replaceState(null, '', `/${window.location.hash || '#/lists'}`)

// The app shell. Sign-in comes first (the data lives in the cloud);
// every signed-in user gets their own data layer and device copy (key = user id).
function App() {
  const { session, loading } = useSession()

  if (!isConfigured) return <SetupMissing />
  if (loading) return <div className="boot" aria-busy="true" aria-label="Loading" />
  if (!session) return <SignInScreen />

  return (
    <DataProvider key={session.user.id} userId={session.user.id}>
      <SignedInApp user={session.user} />
    </DataProvider>
  )
}

function SignedInApp({ user }) {
  const route = useRoute()
  const today = useToday()
  const online = useOnline()
  const habits = useHabits(user.id)
  const todos = useTodos(user.id, today)
  const shopping = useShopping(user.id)
  const portfolio = usePortfolio()
  const garmin = useGarmin()
  const briefs = useBriefs()
  const servers = useServers()
  const calendars = useCalendars()
  const browsers = useBrowsers()
  const now = useNow()
  const reminders = useReminders(user.id)
  const { settings, update: updateSettings } = useSettings(user.id)
  const pushOnThisDevice = usePushOnThisDevice(useTable('push_subscriptions').rows)
  // The window opened from a header icon, or null: 'server', 'brief:jobs' …
  // or 'section:habits' … (v4.3)
  const [panel, setPanel] = useState(null)
  // coming back from Settings, no window is open; coming back from a task
  // opened in the ToDo's window, it still is
  if (route.view === 'settings' && panel) setPanel(null)
  // v4.4: ToDo's, Bookmarks or Reading list (each device remembers its choice)
  const [lists, setLists] = useState(() => listsView(loadListsView()))
  const [toSave, setToSave] = useState(shared)
  // v4.3: the page whose sections are being arranged; leaving it ends that
  const [arranging, setArranging] = useState(null)
  if (arranging && route.view !== arranging) setArranging(null)
  useTimeZoneSetting(user.id)
  useInAppReminders({
    reminders: reminders.reminders,
    tasks: todos.tasks,
    habitReminders: habits.reminders,
    habits: habits.habits,
    inappOn: settings.inapp_on,
  })

  // v4.3: the error notifier – a triangle in the header while something is
  // broken, a message when it breaks, the window behind both
  useWatchServer()
  const [showIssues, setShowIssues] = useState(false)
  const openIssues = useCallback(() => setShowIssues(true), [])
  const issueContext = useMemo(() => ({ settings, calendars: calendars.sources, servers: servers.servers }), [settings, calendars.sources, servers.servers])
  const issues = useIssues({ context: issueContext, online, onShow: openIssues })
  const retryIssue = useIssueActions({ calendars, garmin })
  const notices = Object.fromEntries(issues.open.filter((item) => item.section).map((item) => [item.section, { text: item.notice, tone: item.tone, onDetails: openIssues }]))

  // Each page starts at the top.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [route.view, route.id])

  const isTab = ['today', 'dawn', 'lists'].includes(route.view)
  const tabView = isTab ? route.view : 'today'
  // Header icons before the gear, on the three main pages only (owner,
  // v3.6): server health (its dot shows the worst server), the sections shown
  // as icons (v4.3), the briefs. The amber dot: today's brief not opened yet.
  // The IBKR brief sits on the IBKR card – without that card, in the header.
  const serverTone = worstTone(servers.servers.map((server) => serverStatus(server, servers.latest.get(server.id), now).tone))
  const SERVER_SPOKEN = { ok: 'all healthy', warn: 'needs a look', down: 'no report', none: null }
  const briefTool = (kind) => ({ id: `brief:${kind}`, icon: BRIEFS[kind].icon, label: briefTitle(settings, kind), dot: isNew(briefs.byKind[kind], today) })
  const briefOnCard = sectionDisplay(settings, 'ibkr') === 'section'
  const tools = [
    ...(serverShown(settings) ? [{ id: 'server', icon: 'server', label: 'Servers', tone: serverTone === 'none' ? null : serverTone, status: SERVER_SPOKEN[serverTone] }] : []),
    ...iconSections(settings).map((id) => ({ id: `section:${id}`, icon: SECTIONS[id].icon, label: SECTIONS[id].name, ...(notices[id] && { tone: notices[id].tone, status: 'has a problem' }) })),
    ...['ibkr', 'jobs', 'world'].filter((kind) => iconShown(settings, kind) && !(kind === 'ibkr' && briefOnCard)).map(briefTool),
  ]
  const [panelType, panelId] = (panel ?? '').split(':')
  const closePanel = () => setPanel(null)

  function briefButton() {
    if (!iconShown(settings, 'ibkr')) return null
    const { id, ...tool } = briefTool('ibkr')
    return <ToolButton {...tool} onClick={() => setPanel(id)} className="section-icon-button" />
  }

  // everything a section needs, whichever page or window shows it
  const data = {
    portfolio,
    garmin,
    habits,
    todos,
    shopping,
    calendars,
    settings,
    today,
    pushOnThisDevice,
    reminderText: reminders.reminderText,
    briefButton: briefButton(),
    notices,
  }

  const serverDown = issues.down && <ServerDownBox onDetails={openIssues} />

  return (
    <main className="app">
      {!isTab && serverDown}
      {!online && !issues.down && (
        <p className="offline-banner" role="status">
          Offline – you can look at everything, changes need a connection.
        </p>
      )}
      {isTab ? (
        <>
          <AppHeader
            today={today}
            view={tabView}
            openTasks={todos.tasks.filter(isOpen).length}
            tools={
              <>
                {issues.open.length > 0 && (
                  <ToolButton className="icon-button is-problem" icon="warning" label="Problems" status={problemCount(issues.open.length)} count={issues.unseen} onClick={openIssues} />
                )}
                <HeaderTools tools={tools} room={issues.open.length > 0 ? HEADER_ROOM - 1 : HEADER_ROOM} onOpen={setPanel} />
              </>
            }
            line={tabView === 'lists' && lists !== 'todos' ? <LinksLine view={lists} /> : null}
            switcher={
              tabView === 'lists' && (
                <ListsSwitcher
                  value={lists}
                  onChange={(view) => {
                    setLists(view)
                    saveListsView(view)
                  }}
                />
              )
            }
            onDone={arranging ? () => setArranging(null) : null}
          />
          {serverDown}
          {/* key: a new page fades in (it never moves – design v3 §2.1) */}
          <div key={tabView} id="view-panel" role="tabpanel" aria-labelledby={`tab-${tabView}`} className="view-panel">
            {tabView !== 'lists' && (
              <SectionsPage page={tabView} data={data} update={updateSettings} arranging={arranging === tabView} onArrange={() => setArranging(tabView)} />
            )}
            {tabView === 'lists' && lists === 'todos' && <ListsView todos={todos} today={today} />}
            {tabView === 'lists' && lists === 'bookmarks' && <BookmarksView userId={user.id} />}
            {tabView === 'lists' && lists === 'reading' && <ReadingView userId={user.id} />}
          </div>
          {panelType === 'section' && <SectionContent id={panelId} data={data} onClose={closePanel} />}
          {panelType === 'server' && <ServerWindow servers={servers} onClose={closePanel} />}
          {panelType === 'brief' && (
            <BriefWindow kind={panelId} title={briefTitle(settings, panelId)} brief={briefs.byKind[panelId]} today={today} onSeen={briefs.markSeen} onClose={closePanel} />
          )}
        </>
      ) : (
        <>
          {route.view === 'list' && (
            <ListView listId={route.id} todos={todos} today={today} reminderText={reminders.reminderText} showDeleted={settings.show_deleted_tasks} />
          )}
          {route.view === 'task' && (
            <TaskDetail
              taskId={route.id}
              source={route.query.source}
              todos={todos}
              today={today}
              reminder={
                <ReminderRow
                  task={todos.tasks.find((task) => task.id === route.id) ?? { id: route.id, completed_at: null }}
                  reminder={reminders.byTask.get(route.id)}
                  settings={settings}
                  pushOnThisDevice={pushOnThisDevice}
                  onSet={reminders.setReminder}
                  onRemove={reminders.removeReminder}
                />
              }
            />
          )}
          {route.view === 'settings' && route.id === 'about' && (
            <Suspense fallback={<p className="loading-line">Loading…</p>}>
              <AboutPage />
            </Suspense>
          )}
          {route.view === 'settings' && route.id !== 'about' && (
            <SettingsView
              page={route.id}
              data={{
                user,
                settings,
                update: updateSettings,
                habits,
                servers,
                calendars,
                browsers,
                pushOnThisDevice,
                issues,
                lastOk: lastWorked({ runs: issues.runs, servers: servers.servers, briefs: Object.values(briefs.byKind), calendars: calendars.sources }),
              }}
              onShowIssues={openIssues}
            />
          )}
        </>
      )}
      {toSave && <SharedLinkModal userId={user.id} link={toSave} onClose={() => setToSave(null)} />}
      {showIssues && <IssuesWindow issues={issues} onRetry={retryIssue} onClose={() => setShowIssues(false)} />}
    </main>
  )
}

// Shown when the app was built without the Supabase settings (.env.local).
function SetupMissing() {
  return (
    <main className="app sign-in-page">
      <span className="wordmark">Habits</span>
      <p className="sign-in-text">
        This copy of the app has no database connection configured. Add
        VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (see README → Setup).
      </p>
    </main>
  )
}

export default App
