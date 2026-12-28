import { describe, expect, it } from 'vitest'
import { browserState, extensionState, hasBridgeConflict, namesOf, seenText } from './browsers.js'

const browser = (name, more = {}) => ({ id: name, name, bridge: false, brave_sync: false, sync_on: true, ...more })
const home = browser('Home PC', { bridge: true, brave_sync: true })
const laptop = browser('Laptop', { bridge: true, brave_sync: true })

describe('browsers with the extension', () => {
  it('warns only when there is more than one bridge', () => {
    expect(hasBridgeConflict([])).toBe(false)
    expect(hasBridgeConflict([home, browser('Office')])).toBe(false)
    expect(hasBridgeConflict([home, laptop])).toBe(true)
    expect(namesOf([home, laptop, browser('Office')])).toBe('“Home PC”, “Laptop” and “Office”')
  })

  it.each([
    [browser('A'), [], 'Syncs with Habits', false],
    [browser('A', { sync_on: false }), [], 'Sync is off', false],
    [browser('A', { brave_sync: true }), [], 'Paused: Bookmarks is still on in Brave Sync', true],
    [browser('A', { brave_sync: true }), [home], 'Synced through “Home PC”', false],
    [home, [], 'Bridge between Brave Sync and Habits', false],
    [home, [laptop], 'Paused: two bridges', true],
    [{ ...home, sync_on: false }, [], 'Bridge – start the sync in the extension', true],
    [{ ...home, brave_sync: false }, [], 'Bridge – but Bookmarks looks switched off in Brave Sync there', true],
  ])('state %#', (one, others, text, problem) => {
    expect(browserState(one, [one, ...others])).toEqual({ text, problem })
  })

  it('says when a browser was there last', () => {
    const now = new Date('2026-12-28T12:00:00Z')
    expect(['11:50', '11:20', '09:00'].map((time) => seenText(`2026-12-28T${time}:00Z`, now))).toEqual(['active now', 'last seen 40 min ago', 'last seen 3 h ago'])
    expect(seenText('2026-12-27T10:00:00Z', now)).toBe('last seen yesterday')
    expect(seenText('2026-12-20T10:00:00Z', now)).toBe('last seen 8 days ago')
  })

  it('sums up for the Settings menu', () => {
    expect(extensionState([]).text).toBe('Bookmarks and reading list')
    expect(extensionState([home, browser('Office')])).toEqual({ text: '2 browsers · bridge: Home PC', problem: false })
    expect(extensionState([home, laptop])).toEqual({ text: 'Two bridges – sync paused', problem: true })
  })
})
