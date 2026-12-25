import { GarminBody } from '../../features/garmin/GarminWindow.jsx'
import '../../features/garmin/garmin.css'
import { headerSummary, summarize, viewDays } from '../../features/garmin/garmin.js'
import { useGarmin } from '../../features/garmin/useGarmin.js'
import { ServerList } from '../../features/servers/ServerWindow.jsx'
import '../../features/servers/servers.css'
import { useServers } from '../../features/servers/useServers.js'
import { sectionDisplay, serverShown } from '../../features/sections/sections.js'
import { useSettings } from '../../features/settings/useSettings.js'
import { useOnline } from '../../shared/data/hooks.js'
import { useNow } from '../../shared/hooks/useNow.js'
import { useSectionOpen } from '../../shared/hooks/useSectionOpen.js'
import { useToday } from '../../shared/hooks/useToday.js'
import Icon from '../../shared/ui/Icon.jsx'
import { useToast } from '../../shared/ui/toast.js'
import SwitchedOff from '../SwitchedOff.jsx'
import './statsPage.css'

const PARTS = {
  garmin: { title: 'Garmin', where: 'Settings → Sections and order → Garmin', on: (settings) => sectionDisplay(settings, 'garmin') !== 'off', Panel: GarminPanel },
  servers: { title: 'Servers', where: 'Settings → Sections and order → Server health', on: serverShown, Panel: ServersPanel },
}

// The Stats page in Trilium (v4.2, design "Stats"): Garmin and the servers
// side by side, as in the app's windows – 7 days / Month and Refresh for
// Garmin, every server's health. A subnote (`part`) shows one of them full
// width. A part switched off in the app's Settings → Sections and order says so.
function StatsPage({ user, part }) {
  const { settings } = useSettings(user.id)
  const names = part ? [part] : Object.keys(PARTS)
  const shown = names.filter((name) => PARTS[name].on(settings))

  if (shown.length === 0) {
    const only = part ? PARTS[part] : { title: 'Garmin and server health', where: 'Settings → Sections and order' }
    return <SwitchedOff title={only.title} where={only.where} />
  }
  return (
    <div className={shown.length > 1 ? 'stats-desk' : 'stats-desk single'}>
      {shown.map((name) => {
        const { Panel } = PARTS[name]
        return <Panel key={name} />
      })}
    </div>
  )
}

function GarminPanel() {
  const today = useToday()
  const online = useOnline()
  const toast = useToast()
  const garmin = useGarmin()
  const [showMonth, setShowMonth] = useSectionOpen('garmin-month')
  const { days, activities, loading, refresh, refreshing } = garmin
  const week = summarize(days, activities, viewDays('week', today))

  async function handleRefresh() {
    const result = await refresh()
    toast.show(result.message, result.ok ? {} : { tone: 'error' })
  }

  return (
    <section className="stats-panel" aria-labelledby="stats-garmin">
      <header className="stats-head">
        <div>
          <h2 id="stats-garmin">Garmin</h2>
          {days.length > 0 && <p className="stats-sub">7 days: {headerSummary(week)}</p>}
        </div>
        <button type="button" className="garmin-refresh" onClick={handleRefresh} disabled={!online || refreshing} aria-busy={refreshing}>
          <Icon name="refresh" className={refreshing ? 'spinning' : undefined} />
          Refresh
        </button>
      </header>
      {days.length > 0 ? (
        <GarminBody days={days} activities={activities} week={week} showMonth={showMonth} setShowMonth={setShowMonth} today={today} />
      ) : (
        <p className="empty-note">{loading ? 'Loading…' : 'No data from Garmin yet. It appears within half an hour once the personal Garmin key is entered in the Supabase dashboard.'}</p>
      )}
    </section>
  )
}

function ServersPanel() {
  const now = useNow()
  const { servers, reports, latest, loading } = useServers()
  return (
    <section className="stats-panel" aria-labelledby="stats-servers">
      <header className="stats-head">
        <div>
          <h2 id="stats-servers">Servers</h2>
          {servers.length > 0 && <p className="stats-sub">{`${servers.length} ${servers.length === 1 ? 'server' : 'servers'} · reports every 5 minutes`}</p>}
        </div>
      </header>
      <ServerList servers={servers} reports={reports} latest={latest} loading={loading} now={now} />
    </section>
  )
}

export default StatsPage
