import { briefTitle } from '../briefs/briefs.js'
import { formatShortDate, formatWeekday, toDateKey, toTimeKey } from '../../shared/utils/date.js'

// The error notifier (v4.3, owner): turns problems into plain words. No React.
// A problem comes from the database (sync_issues) or from the app itself
// (localIssues below), always in the same shape:
//   { id, service, target, label, code, message, tries, started_at, last_at, seen_at, resolved_at }

// Everything the app depends on, in the order of Settings → Status and errors.
export const SERVICES = {
  app: 'App server and database',
  live: 'Live updates',
  calendars: 'Calendars',
  garmin: 'Garmin',
  ibkr: 'IBKR',
  reminders: 'Reminders',
  servers: 'Servers',
  briefs: 'Daily briefs',
}

// The job behind it, for the small technical line.
const JOBS = { app: 'supabase', live: 'realtime', calendars: 'calendar-sync', garmin: 'garmin-sync', ibkr: 'ibkr-sync', reminders: 'send-reminders', servers: 'server-ingest', briefs: 'brief-ingest' }

// The card a problem shows on.
const SECTION_OF = { calendars: 'calendar', garmin: 'garmin', ibkr: 'ibkr' }

const ACCESS = ['401', '403', '1012', '1015']

// "07:07" today, "yesterday 07:07", "Tue 22 Dec 06:30"
export function whenText(iso, now = new Date()) {
  const at = new Date(iso)
  const day = toDateKey(at)
  if (day === toDateKey(now)) return toTimeKey(at)
  return `${formatWeekday(day)} ${formatShortDate(day)} ${toTimeKey(at)}`
}

// "4 min", "1 h 33 min", "3 days"
export function lastedText(from, to) {
  const minutes = Math.max(1, Math.round((new Date(to) - new Date(from)) / 60_000))
  if (minutes < 60) return `${minutes} min`
  if (minutes < 48 * 60) return minutes % 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes / 60} h`
  return `${Math.round(minutes / 1440)} days`
}

const RENEW = {
  garmin: ['Create a new personal API key in your Garmin account.', 'Enter it in the Supabase dashboard: Edge Functions → Secrets → GARMIN_API_KEY.', 'Come back and tap “Try again”.'],
  ibkr: ['In the IBKR Client Portal, open the Flex Web Service settings and create a new token.', 'Enter it in the Supabase dashboard: Edge Functions → Secrets → IBKR_FLEX_TOKEN.', 'The next morning run uses it (Tuesday to Saturday).'],
}

// What to say about a problem: { name, title, text, section, tone, fix, howTo, retry, notice }
//   fix: a link { label, href }; howTo: steps to unfold; retry: "Try again" makes sense
//   notice: the short line on its card
function words(issue, { settings = {}, calendars = [], servers = [] } = {}, now) {
  const { service, target, code, started_at: since } = issue
  switch (service) {
    case 'app':
      if (code === 'not running') {
        return { name: 'Background jobs', title: 'The background jobs have stopped', text: 'Calendars, Garmin, IBKR and reminders are no longer started by the database. Check the project in the Supabase dashboard.' }
      }
      if (target) return { name: target, title: `${target} couldn’t be loaded`, text: 'The server answers, but not for this part. You see the saved copy.', tone: 'warn', retry: true }
      return { name: 'App server', title: 'The app’s server doesn’t answer', text: 'You see the saved copy. Nothing is lost; changes are paused until it is back.', retry: true }
    case 'live':
      return { name: 'Live updates', title: 'Live updates are off', text: 'Changes from your other devices don’t appear by themselves. The app keeps trying; reloading it often helps.', tone: 'warn', retry: true }
    case 'garmin':
      return {
        name: 'Garmin',
        title: 'Garmin has stopped updating',
        text: ACCESS.includes(code) ? 'Garmin refuses the key. It has probably expired: create a new one and enter it in the Supabase dashboard.' : 'Garmin doesn’t answer as expected. The app tries again every 30 minutes.',
        howTo: ACCESS.includes(code) ? RENEW.garmin : null,
        retry: true,
        notice: `No new data since ${whenText(since, now)}.`,
      }
    case 'ibkr':
      return {
        name: 'IBKR',
        title: 'The IBKR report didn’t arrive',
        text: ACCESS.includes(code) ? 'IBKR refuses the token. It has probably expired: create a new one and enter it in the Supabase dashboard.' : 'IBKR didn’t deliver the report. It is tried again at the next morning run, Tuesday to Saturday.',
        howTo: ACCESS.includes(code) ? RENEW.ibkr : null,
        notice: `No new report since ${whenText(since, now)}.`,
      }
    case 'calendars': {
      if (!target) return { name: 'Calendars', title: 'The calendars have stopped updating', text: 'The job that reads them doesn’t answer. You see the events read before.', retry: true, notice: `Not read since ${whenText(since, now)}.` }
      const name = calendars.find((calendar) => calendar.id === target)?.name ?? issue.label
      return {
        name: `Calendar “${name}”`,
        title: `Calendar “${name}” can’t be read`,
        text: issue.message || 'The other calendars still work.',
        tone: 'warn',
        fix: { label: ['401', '403', '404', 'not readable'].includes(code) ? 'New address' : 'Calendars', href: '#/settings/calendars' },
        retry: true,
        notice: `“${name}” couldn’t be read.`,
      }
    }
    case 'reminders':
      if (target === 'email') return { name: 'Reminder emails', title: 'Reminder emails can’t be sent', text: 'The mail service refuses them. Push and in-app reminders still work.', tone: 'warn', fix: { label: 'Reminders', href: '#/settings/reminders' } }
      return { name: 'Reminders', title: 'Reminders aren’t being sent', text: 'The job that sends push and email doesn’t answer. It is tried again every minute; in-app reminders still work.', fix: { label: 'Reminders', href: '#/settings/reminders' } }
    case 'servers': {
      const name = servers.find((server) => server.id === target)?.name ?? issue.label
      return { name: `Server ${name}`, title: `Server ${name} doesn’t report`, text: 'No health report for 15 minutes. The server may be down, or its agent has stopped.', fix: { label: 'Servers', href: '#/settings/servers' } }
    }
    case 'briefs': {
      const name = briefTitle(settings, target)
      return { name, title: `${name} hasn’t arrived`, text: 'It is usually ready at 08:00. Check its scheduled task in your Claude account.', tone: 'warn', fix: { label: 'Daily briefs', href: '#/settings/briefs' } }
    }
    default:
      return { name: service, title: `${service} has a problem`, text: issue.message }
  }
}

// A problem ready to show; `context`: { settings, calendars, servers }.
export function describeIssue(issue, context, now = new Date()) {
  const text = words(issue, context, now)
  const parts = [JOBS[issue.service], issue.code, `since ${whenText(issue.started_at, now)}`, issue.tries > 1 && `${issue.tries} tries`]
  return { fix: null, howTo: null, retry: false, notice: null, tone: 'down', ...text, issue, section: SECTION_OF[issue.service] ?? null, meta: parts.filter(Boolean).join(' · ') }
}

// ---------------------------------------------------------------------------
// Problems the app notices itself (they can't come from the database).

// Which part of the app a table belongs to.
function partOf(table) {
  const PARTS = [[/^habit/, 'Habits'], [/^todo/, 'To-dos'], [/^shopping/, 'Shopping'], [/^portfolio/, 'IBKR'], [/^garmin/, 'Garmin'], [/^brief/, 'Daily briefs'], [/^server/, 'Servers'], [/^calendar/, 'Calendars'], [/^sync/, 'The error log']]
  return PARTS.find(([pattern]) => pattern.test(table))?.[1] ?? 'Settings'
}

const LIVE_GRACE_MS = 60_000
// the check runs every 5 minutes
const CHECKS_LATE_MS = 16 * 60_000

//   down, failed: from reachability.js · live: { status, since }
//   checks: the row of sync_runs for the 5-minute check · checksAt: when it was loaded (ms)
export function localIssues({ down, failed, live, online, checks, checksAt, now }) {
  const local = (service, target, code, since) => ({ id: `local:${service}:${target}:${since}`, service, target, label: '', code, message: '', tries: 1, started_at: since, last_at: since, seen_at: null, resolved_at: null, local: true })
  if (down) return [local('app', '', down.code, down.since)]
  const issues = []
  if (!online) return issues
  const parts = new Map()
  for (const [table, { since, code }] of Object.entries(failed)) if (!parts.has(partOf(table))) parts.set(partOf(table), { since, code })
  for (const [part, { since, code }] of parts) issues.push(local('app', part, code, since))
  if (live.status === 'off' && now - new Date(live.since) >= LIVE_GRACE_MS) issues.push(local('live', '', 'off', live.since))
  if (checks?.last_ok_at && checksAt - new Date(checks.last_ok_at) >= CHECKS_LATE_MS) issues.push(local('app', 'jobs', 'not running', checks.last_ok_at))
  return issues
}

export const problemCount = (count) => `${count} ${count === 1 ? 'problem' : 'problems'}`

// The rows of Settings → Status and errors: { id, name, text, code, tone }.
//   lastOk: { service: ISO time or null } – null = nothing known / not set up
export function statusRows(open, lastOk, now = new Date()) {
  return Object.entries(SERVICES).map(([id, name]) => {
    const own = open.filter(({ issue }) => issue.service === id)
    if (own.length > 0) {
      return { id, name, text: own.map((item) => item.title).join(' · '), code: own[0].issue.code, tone: own.some((item) => item.tone === 'down') ? 'down' : 'warn' }
    }
    if (id === 'app' || id === 'live') return { id, name, text: 'Connected', code: 'OK', tone: 'ok' }
    if (!lastOk[id]) return { id, name, text: 'Not set up, or not run yet', code: '–', tone: 'none' }
    return { id, name, text: `Last worked ${whenText(lastOk[id], now)}`, code: 'OK', tone: 'ok' }
  })
}
