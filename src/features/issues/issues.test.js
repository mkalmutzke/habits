import { describe, expect, it } from 'vitest'
import { describeIssue, lastedText, localIssues, SERVICES, statusRows, whenText } from './issues.js'

// local times, so the tests hold in every time zone
const at = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute)
const now = at(25, 10)
const issue = (more) => ({ id: 'i1', service: 'garmin', target: '', label: '', code: '401', message: '', tries: 6, started_at: at(25, 7, 7).toISOString(), last_at: at(25, 9, 37).toISOString(), seen_at: null, resolved_at: null, ...more })

describe('times (v4.3)', () => {
  it('names the day only when it isn’t today', () => {
    expect(whenText(at(25, 7, 7).toISOString(), now)).toBe('07:07')
    expect(whenText(at(22, 6, 30).toISOString(), now)).toBe('Tue 22 Dec 06:30')
  })

  it('says how long it lasted', () => {
    expect(lastedText(at(25, 8), at(25, 8))).toBe('1 min')
    expect(lastedText(at(25, 8, 19), at(25, 9, 52))).toBe('1 h 33 min')
    expect(lastedText(at(25, 8), at(25, 10))).toBe('2 h')
    expect(lastedText(at(20, 8), at(23, 8))).toBe('3 days')
  })
})

describe('describeIssue', () => {
  it('explains an expired Garmin key and how to renew it', () => {
    const item = describeIssue(issue(), {}, now)
    expect(item).toMatchObject({ title: 'Garmin has stopped updating', section: 'garmin', tone: 'down', retry: true, meta: 'garmin-sync · 401 · since 07:07 · 6 tries', notice: 'No new data since 07:07.' })
    expect(item.howTo).toHaveLength(3)
    // any other failure isn't about the key
    expect(describeIssue(issue({ code: '503', tries: 1 }), {}, now)).toMatchObject({ howTo: null, meta: 'garmin-sync · 503 · since 07:07' })
  })

  it('names a calendar as it is called now', () => {
    const broken = issue({ service: 'calendars', target: 'c1', label: 'Work', code: '404', message: 'No calendar at this address (HTTP 404).' })
    expect(describeIssue(broken, { calendars: [{ id: 'c1', name: 'Office' }] }, now)).toMatchObject({ title: 'Calendar “Office” can’t be read', section: 'calendar', tone: 'warn', fix: { label: 'New address', href: '#/settings/calendars' } })
    expect(describeIssue(broken, {}, now).title).toBe('Calendar “Work” can’t be read')
  })

  it('has words for everything that can break', () => {
    for (const service of Object.keys(SERVICES)) {
      const target = service === 'briefs' ? 'world' : ''
      const item = describeIssue(issue({ service, target }), {}, now)
      expect(item.title).toBeTruthy()
      expect(item.text).toBeTruthy()
    }
    expect(describeIssue(issue({ service: 'briefs', target: 'world' }), {}, now).title).toBe('World news hasn’t arrived')
    expect(describeIssue(issue({ service: 'reminders', target: 'email' }), {}, now).title).toBe('Reminder emails can’t be sent')
  })
})

describe('localIssues: what the app notices itself', () => {
  const fine = { down: null, failed: {}, live: { status: 'live', since: at(25, 9).toISOString() }, online: true, checks: { last_ok_at: at(25, 9, 55).toISOString() }, checksAt: now.getTime(), now }
  const found = (more) => localIssues({ ...fine, ...more }).map((item) => `${item.service} ${item.target} ${item.code}`)

  it('finds nothing while all is well, or without a connection', () => {
    expect(found({})).toEqual([])
    expect(found({ checks: undefined })).toEqual([])
    expect(found({ online: false, live: { status: 'off', since: at(25, 8).toISOString() } })).toEqual([])
  })

  it('the server doesn’t answer: that is the only problem named', () => {
    expect(found({ down: { since: at(25, 9, 41).toISOString(), code: '503' }, failed: { habits: { since: at(25, 9).toISOString(), code: 'x' } } })).toEqual(['app  503'])
  })

  it('one part of the app can’t be loaded: once per part, not per table', () => {
    const since = at(25, 9).toISOString()
    expect(found({ failed: { habits: { since, code: '42501' }, habit_groups: { since, code: '42501' }, servers: { since, code: 'x' } } })).toEqual(['app Habits 42501', 'app Servers x'])
  })

  it('live updates count as off after a minute', () => {
    expect(found({ live: { status: 'off', since: new Date(now - 30_000).toISOString() } })).toEqual([])
    expect(found({ live: { status: 'off', since: new Date(now - 60_000).toISOString() } })).toEqual(['live  off'])
  })

  it('the 5-minute check hasn’t run – compared with when that was loaded, not with now', () => {
    expect(found({ checks: { last_ok_at: at(25, 9, 40).toISOString() } })).toEqual(['app jobs not running'])
    expect(found({ checks: { last_ok_at: at(24, 9).toISOString() }, checksAt: at(24, 9, 2).getTime() })).toEqual([])
  })
})

describe('statusRows', () => {
  it('lists every connection, the broken ones with their code', () => {
    const rows = statusRows([describeIssue(issue(), {}, now)], { ibkr: at(25, 6, 30).toISOString() }, now)
    expect(rows.map((row) => row.name)).toEqual(Object.values(SERVICES))
    const byId = Object.fromEntries(rows.map((row) => [row.id, row]))
    expect(byId.garmin).toMatchObject({ text: 'Garmin has stopped updating', code: '401', tone: 'down' })
    expect(byId.ibkr).toMatchObject({ text: 'Last worked 06:30', code: 'OK', tone: 'ok' })
    expect(byId.servers).toMatchObject({ tone: 'none' })
    expect(byId.app).toMatchObject({ text: 'Connected' })
  })
})
