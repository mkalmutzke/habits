import { useQueryClient } from '@tanstack/react-query'
import { checkServer } from '../../shared/data/reachability.js'

// "Try again" for each kind of problem (v4.3) → { ok, message } for a toast.
export function useIssueActions({ calendars, garmin }) {
  const queryClient = useQueryClient()
  return async function retry({ issue }) {
    if (issue.service === 'live') {
      // a new start connects again
      window.location.reload()
      return { ok: true, message: 'Connecting again…' }
    }
    if (issue.service === 'app') {
      const there = await checkServer(queryClient)
      if (there) await queryClient.invalidateQueries()
      return there ? { ok: true, message: 'The server answers – loading again.' } : { ok: false, message: 'Still no answer from the server.' }
    }
    const result = issue.service === 'garmin' ? await garmin.refresh() : await calendars.refresh()
    await queryClient.invalidateQueries({ queryKey: ['sync_issues'] })
    return result
  }
}

// When each connection last worked, for Settings → Status and errors.
export function lastWorked({ runs, servers, briefs, calendars }) {
  const run = (service) => runs.find((row) => row.service === service)?.last_ok_at ?? null
  const newest = (times) => times.filter(Boolean).sort().at(-1) ?? null
  return {
    calendars: calendars.length > 0 ? run('calendars') : null,
    garmin: run('garmin'),
    ibkr: run('ibkr'),
    reminders: run('reminders'),
    servers: newest(servers.map((server) => server.last_report_at)),
    briefs: newest(briefs.map((brief) => brief.updated_at)),
  }
}
