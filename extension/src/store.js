// What the extension remembers in this browser (v4.4).
//   settings  { syncOn, readingConfirmed }
//   base      { user, revision, bookmarks, reading } – both lists after the last sync
//   status    { at, error, stopped } – shown in the window
//   queue     pages saved while offline
//   browser   { id, name, bridge, others } – this Brave as Habits knows it (v4.4: the bridge)
//   folders   the folders for the select in the window
const EMPTY = {
  settings: { syncOn: false, readingConfirmed: false },
  base: null,
  status: { at: null, error: null, stopped: null },
  queue: [],
  browser: { id: null, name: '', bridge: false, others: [] },
  folders: [],
}

export async function load(name) {
  return (await chrome.storage.local.get(name))[name] ?? EMPTY[name]
}

export const save = (name, value) => chrome.storage.local.set({ [name]: value })
export const patch = async (name, values) => save(name, { ...(await load(name)), ...values })
export const forget = (names) => chrome.storage.local.remove(names)
