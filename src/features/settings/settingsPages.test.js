import { describe, expect, it } from 'vitest'
import { searchSettings, SETTINGS_GROUPS, SETTINGS_PAGES, settingsPage, settingsStates } from './settingsPages.js'
import { DEFAULT_SETTINGS } from './useSettings.js'

const now = new Date('2026-12-25T10:00:00Z')
const states = (more = {}) =>
  settingsStates({ settings: DEFAULT_SETTINGS, habitGroups: [], calendars: [], servers: [], latestReports: new Map(), pushOnThisDevice: false, email: 'me@example.com', version: '1.2.3', now, problems: 0, browsers: [], ...more })
const found = (query) => searchSettings(query).flatMap((group) => group.pages)

describe('Settings pages (v4.3)', () => {
  it('every page is in exactly one group', () => {
    expect(SETTINGS_GROUPS.flatMap((group) => group.pages).sort()).toEqual(Object.keys(SETTINGS_PAGES).sort())
  })

  it('opens known addresses only', () => {
    expect(settingsPage('calendars')).toBe('calendars')
    for (const id of [null, undefined, 'nothing', 'constructor']) expect(settingsPage(id)).toBeNull()
  })

  it('finds a page by its name or by what is on it', () => {
    expect(found('')).toHaveLength(Object.keys(SETTINGS_PAGES).length)
    expect(found('quiet')).toEqual(['reminders'])
    expect(found('  ICAL ')).toEqual(['calendars'])
    expect(found('sign out')).toEqual(['account'])
    expect(found("what's up")).toEqual(['sections'])
    expect(found('zzz')).toEqual([])
  })
})

describe('settingsStates', () => {
  it('describes a new account', () => {
    const text = Object.fromEntries(Object.entries(states()).map(([id, state]) => [id, state.text]))
    expect(text).toMatchObject({
      sections: '7 of 7 shown',
      habits: '1 group · no break limit',
      todos: 'Deleted tasks shown',
      calendars: 'None yet',
      servers: 'None yet',
      status: 'Everything is working',
      trilium: 'Off',
      account: 'me@example.com',
      info: 'Version 1.2.3',
    })
    expect(Object.keys(text).sort()).toEqual(Object.keys(SETTINGS_PAGES).sort())
  })

  it('counts what is shown, groups and breaks', () => {
    const settings = { ...DEFAULT_SETTINGS, ibkr_display: 'off', garmin_display: 'off', calendar_display: 'icon', habit_break_limit: 1 }
    expect(states({ settings }).sections.text).toBe('5 of 7 shown')
    expect(states({ settings, habitGroups: [{}, {}] }).habits.text).toBe('3 groups · 1 break per month')
  })

  it('names the ways reminders arrive, and the quiet hours', () => {
    const text = (more, pushOnThisDevice = false) => states({ settings: { ...DEFAULT_SETTINGS, inapp_on: false, email_on: false, quiet_start: null, quiet_end: null, ...more }, pushOnThisDevice }).reminders.text
    expect(text({})).toBe('Off')
    expect(text({ inapp_on: true })).toBe('In-app')
    expect(text({ inapp_on: true, email_on: true, quiet_start: '22:00:00', quiet_end: '07:00:00' }, true)).toBe('Push, in-app and email · quiet 22:00 to 07:00')
  })

  it('marks a calendar that can’t be read – not one that is switched off', () => {
    const work = { name: 'Work', enabled: true, last_error: 'Not found' }
    expect(states({ calendars: [work, { name: 'Home', enabled: true }] }).calendars).toEqual({ text: '2 calendars · “Work” can’t be read', problem: true })
    expect(states({ calendars: [{ ...work, enabled: false }] }).calendars).toEqual({ text: '1 calendar', problem: false })
  })

  it('counts what is broken', () => {
    expect(states({ problems: 1 }).status).toEqual({ text: '1 problem now', problem: true })
  })

  it('marks a server without a report', () => {
    const server = { id: 's1', cpu_warn: 90, memory_warn: 90, disk_warn: 80 }
    expect(states({ servers: [server] }).servers).toEqual({ text: '1 server · waiting for a report', problem: false })
    const old = new Map([['s1', { reported_at: '2026-12-25T09:00:00Z' }]])
    expect(states({ servers: [server], latestReports: old }).servers).toEqual({ text: '1 server · no report', problem: true })
  })
})
