// May this Brave sync with Habits right now? (v4.4)
//   direct    yes: Brave Sync is off here for both lists
//   bridge    yes: Brave Sync stays on, and this is the one bridge
//   conflict  no:  there is a second bridge – both would change the same items
//   via       no, and that is fine: Brave Sync is on, another Brave is the bridge
//   warning   no:  Brave Sync is (or may be) on and there is no bridge
// `bookmarks`: Brave Sync has Bookmarks on; `reading`: the user hasn't
// confirmed yet that Reading list is off (Brave can't tell).
export function syncMode({ bookmarks, reading, bridge, others = [] }) {
  if (bridge) return others.length > 0 ? 'conflict' : 'bridge'
  if (bookmarks && others.length > 0) return 'via'
  return bookmarks || reading ? 'warning' : 'direct'
}

export const maySync = (mode) => mode === 'direct' || mode === 'bridge'
