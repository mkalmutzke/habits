// The part that runs in the background (v4.4). Brave puts it to sleep after
// about 30 seconds; a change of the bookmarks, a click or the timer wakes it.
import { hasReadingList, readBookmarks, readReading } from './brave.js'
import { bookmarksFile } from './bookmarksFile.js'
import { exportToBrave, importFromBrave, keepInstead, preview, saveItem, sync, undoSave } from './engine.js'
import { currentRevision, currentUser, loadLists, OfflineError, sendCode, signOut, SignedOutError, verifyCode } from './habits.js'
import * as store from './store.js'

const QUIET_MS = 1500 // after the last change in Brave
const FULL_CHECK_MS = 60 * 60_000 // a complete comparison at least every hour

// One thing after the other: two syncs at once would work with old lists.
let line = Promise.resolve()
function inLine(task) {
  const run = line.then(() => task())
  line = run.catch(() => {})
  return run
}

async function warning() {
  const { readingConfirmed } = await store.load('settings')
  const { browserSync } = await readBookmarks()
  return { bookmarks: browserSync, reading: hasReadingList() && !readingConfirmed }
}

async function showBadge() {
  const { bookmarks, reading } = await warning()
  const { stopped, error } = await store.load('status')
  await chrome.action.setBadgeBackgroundColor({ color: '#d8392b' })
  await chrome.action.setBadgeTextColor({ color: '#ffffff' })
  await chrome.action.setBadgeText({ text: bookmarks || reading || stopped || error === 'signed-out' ? '!' : '' })
}

// Runs a task and notes how it went, for the window.
async function noted(task) {
  try {
    const result = await task()
    await store.patch('status', { error: null })
    return result
  } catch (error) {
    const kind = error instanceof SignedOutError ? 'signed-out' : error instanceof OfflineError ? 'offline' : 'failed'
    await store.patch('status', { error: kind })
    throw error
  }
}

async function runSync(options = {}) {
  const { bookmarks, reading } = await warning()
  const { syncOn } = await store.load('settings')
  if (!syncOn || bookmarks || reading) return showBadge()
  // cleared before, not after: a change made during the sync must not be missed
  await store.save('dirty', false)
  let result
  try {
    result = await noted(() => sync(options))
  } catch (error) {
    await store.save('dirty', true)
    throw error
  }
  if (result.failed) await store.save('dirty', true)
  if (result.stopped) await store.patch('status', { stopped: result.stopped, agreed: options.agreed ?? [] })
  else if (!result.paused) await store.patch('status', { stopped: null, agreed: [], at: Date.now() })
  await showBadge()
  return undefined
}

async function sendQueue() {
  for (;;) {
    const [item] = await store.load('queue')
    if (!item) return
    try {
      await noted(() => saveItem(item))
    } catch (error) {
      // no connection: later. Refused for good: it must not hold up the rest.
      if (error instanceof OfflineError || error instanceof SignedOutError) throw error
    }
    await store.save('queue', (await store.load('queue')).filter((one) => one.id !== item.id))
  }
}

// The timer, once a minute: only a tiny question unless something changed.
async function tick() {
  const { syncOn } = await store.load('settings')
  if (!(await currentUser())) {
    if (syncOn) await store.patch('status', { error: 'signed-out' })
    return showBadge()
  }
  await showBadge()
  await sendQueue()
  if (!syncOn) return
  const [base, status, dirty] = [await store.load('base'), await store.load('status'), await store.load('dirty')]
  const old = !status.at || Date.now() - status.at > FULL_CHECK_MS
  if (dirty || old || !base || (await noted(currentRevision)) !== base.revision) await runSync()
  return undefined
}
const quietly = (task) => inLine(task).catch(() => {})

let timer
function onBraveChanged() {
  store.save('dirty', true)
  clearTimeout(timer)
  timer = setTimeout(() => quietly(runSync), QUIET_MS)
}
for (const event of ['onCreated', 'onRemoved', 'onChanged', 'onMoved', 'onChildrenReordered']) chrome.bookmarks[event].addListener(onBraveChanged)
for (const event of ['onEntryAdded', 'onEntryRemoved', 'onEntryUpdated']) chrome.readingList?.[event].addListener(onBraveChanged)

chrome.alarms.onAlarm.addListener(() => quietly(tick))
chrome.runtime.onStartup.addListener(() => quietly(tick))
chrome.runtime.onInstalled.addListener(({ reason }) => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'bookmarks', title: 'Save link to Bookmarks', contexts: ['link'] })
    chrome.contextMenus.create({ id: 'reading', title: 'Save link to Reading list', contexts: ['link'] })
  })
  if (reason === 'install') chrome.tabs.create({ url: chrome.runtime.getURL('setup.html') })
  quietly(tick)
})
chrome.alarms.get('tick').then((alarm) => alarm ?? chrome.alarms.create('tick', { periodInMinutes: 1 }))

async function savePage({ url, title, target, place = 'bar' }) {
  if (!/^https?:\/\//.test(url)) throw new Error('Only web pages can be saved.')
  const item = { id: crypto.randomUUID(), url: new URL(url).href, title, target, place }
  try {
    const result = await noted(() => saveItem(item))
    quietly(runSync)
    return result
  } catch (error) {
    if (!(error instanceof OfflineError)) throw error
    await store.save('queue', [...(await store.load('queue')), item])
    return { id: item.id, target, added: true, queued: true }
  }
}

chrome.contextMenus.onClicked.addListener(({ linkUrl, menuItemId }) => {
  inLine(() => savePage({ url: linkUrl, title: '', target: menuItemId })).then(
    () => flash('✓', '#2f8f57'),
    () => flash('!', '#d8392b'),
  )
})
async function flash(text, color) {
  await chrome.action.setBadgeBackgroundColor({ color })
  await chrome.action.setBadgeText({ text })
  setTimeout(() => quietly(showBadge), 2000)
}

async function state() {
  const status = await store.load('status')
  let user = null
  let offline = false
  try {
    user = await currentUser()
  } catch {
    offline = true
  }
  const queue = await store.load('queue')
  return { user, offline, warning: await warning(), settings: await store.load('settings'), status, folders: await store.load('folders'), waiting: queue.length }
}

// What the windows can ask for.
const ACTIONS = {
  state: () => state(),
  sendCode: ({ email }) => sendCode(email),
  verifyCode: async ({ email, code }) => {
    await verifyCode(email, code)
    await store.patch('status', { error: null })
    await inLine(async () => {
      const lists = await loadLists()
      await store.save('folders', lists.bookmarks.filter((row) => row.kind === 'folder'))
    }).catch(() => {})
    quietly(runSync)
  },
  signOut: () =>
    inLine(async () => {
      await signOut()
      await store.forget(['base', 'folders', 'status'])
      await store.patch('settings', { syncOn: false })
      await showBadge()
    }),
  confirmReading: async ({ on }) => {
    await store.patch('settings', { readingConfirmed: on })
    await showBadge()
    quietly(runSync)
  },
  savePage: (page) => inLine(() => savePage(page)),
  undoSave: ({ id, target, queued }) =>
    inLine(async () => {
      if (queued) await store.save('queue', (await store.load('queue')).filter((item) => item.id !== id))
      else await undoSave({ id, target })
      quietly(runSync)
    }),
  preview: () => inLine(preview),
  startSync: () =>
    inLine(async () => {
      await store.forget(['base'])
      await store.patch('settings', { syncOn: true })
      await runSync()
    }),
  // Switched off, the remembered state is dropped: switched on again, the
  // first sync only merges.
  stopSync: () =>
    inLine(async () => {
      await store.patch('settings', { syncOn: false })
      await store.forget(['base'])
      await store.patch('status', { stopped: null, at: null })
      await showBadge()
    }),
  syncNow: () => inLine(runSync),
  decide: ({ remove }) =>
    inLine(async () => {
      const { stopped, agreed = [] } = await store.load('status')
      if (!stopped) return
      if (!remove) await keepInstead(stopped)
      await store.patch('status', { stopped: null })
      // (both sides can need a yes, one after the other)
      await runSync({ agreed: remove ? [...agreed, ...stopped.ids] : agreed })
    }),
  importFromBrave: () => inLine(() => noted(importFromBrave)),
  exportToBrave: ({ remove }) => inLine(() => noted(() => exportToBrave({ remove }))),
  // the file with Habits' lists, or (`from: 'brave'`) with this browser's own
  file: ({ from }) =>
    inLine(async () => {
      if (from === 'brave') return bookmarksFile({ bookmarks: (await readBookmarks()).nodes, reading: hasReadingList() ? await readReading() : [] })
      const lists = await noted(loadLists)
      return bookmarksFile({ bookmarks: lists.bookmarks, reading: lists.reading.filter((row) => !row.deleted_at) })
    }),
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || !Object.hasOwn(ACTIONS, message?.action)) return false
  Promise.resolve(ACTIONS[message.action](message)).then(
    (result) => respond({ result }),
    (error) => respond({ error: error instanceof OfflineError ? 'No connection to Habits. Please try again.' : error.message }),
  )
  return true // the answer comes later
})
