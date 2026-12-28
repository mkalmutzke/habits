// The browsers with the Habits extension (v4.4) and the bridge: the one Brave
// that syncs with Habits while Brave Sync stays on. Plain helpers, no React.

export const bridgesOf = (browsers) => browsers.filter((browser) => browser.bridge)

// Two bridges would change the same bookmarks twice: the extension pauses in
// all of them, and the app warns until only one is left.
export const hasBridgeConflict = (browsers) => bridgesOf(browsers).length > 1

// “Home PC”, “Laptop” and “Office”
export function namesOf(browsers) {
  const names = browsers.map((browser) => `“${browser.name}”`)
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}

// What the line under a browser's name says: { text, problem }.
export function browserState(browser, browsers) {
  const bridges = bridgesOf(browsers)
  const ok = (text) => ({ text, problem: false })
  const problem = (text) => ({ text, problem: true })
  if (browser.bridge) {
    if (bridges.length > 1) return problem('Paused: two bridges')
    if (!browser.sync_on) return problem('Bridge – start the sync in the extension')
    if (!browser.brave_sync) return problem('Bridge – but Bookmarks looks switched off in Brave Sync there')
    return ok('Bridge between Brave Sync and Habits')
  }
  if (browser.brave_sync) return bridges.length > 0 ? ok(`Synced through ${namesOf(bridges)}`) : problem('Paused: Bookmarks is still on in Brave Sync')
  return ok(browser.sync_on ? 'Syncs with Habits' : 'Sync is off')
}

// A browser checks in every minute, but that is noted only every ten minutes.
export function seenText(lastSeen, now) {
  const minutes = Math.floor((now - new Date(lastSeen)) / 60_000)
  if (minutes < 15) return 'active now'
  if (minutes < 60) return `last seen ${minutes} min ago`
  if (minutes < 24 * 60) return `last seen ${Math.floor(minutes / 60)} h ago`
  const days = Math.floor(minutes / (24 * 60))
  return `last seen ${days === 1 ? 'yesterday' : `${days} days ago`}`
}

// The small line of the row in Settings.
export function extensionState(browsers) {
  if (browsers.length === 0) return { text: 'Bookmarks and reading list', problem: false }
  if (hasBridgeConflict(browsers)) return { text: 'Two bridges – sync paused', problem: true }
  const [bridge] = bridgesOf(browsers)
  return { text: `${browsers.length} ${browsers.length === 1 ? 'browser' : 'browsers'}${bridge ? ` · bridge: ${bridge.name}` : ''}`, problem: false }
}
