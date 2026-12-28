import { describe, expect, it } from 'vitest'
import { maySync, syncMode } from './mode.js'

const off = { bookmarks: false, reading: false, bridge: false, others: [] }

describe('syncMode', () => {
  it.each([
    ['Brave Sync off for both', {}, 'direct', true],
    ['Brave Sync off, a bridge elsewhere', { others: ['Home PC'] }, 'direct', true],
    ['Bookmarks still on, no bridge', { bookmarks: true }, 'warning', false],
    ['Reading list not confirmed', { reading: true }, 'warning', false],
    ['Bookmarks on, another Brave is the bridge', { bookmarks: true, reading: true, others: ['Home PC'] }, 'via', false],
    ['the bridge, with Brave Sync on', { bookmarks: true, reading: true, bridge: true }, 'bridge', true],
    ['two bridges', { bookmarks: true, bridge: true, others: ['Laptop'] }, 'conflict', false],
    ['two bridges, Brave Sync off', { bridge: true, others: ['Laptop'] }, 'conflict', false],
  ])('%s → %s', (_, state, mode, may) => {
    expect(syncMode({ ...off, ...state })).toBe(mode)
    expect(maySync(mode)).toBe(may)
  })
})
