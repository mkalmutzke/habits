// The sync itself (v4.4): read both sides, work out the changes (sync/…),
// brake if too much would be deleted, change Habits, then Brave, then remember.
// Cut off anywhere in between, the next sync finishes it: what is already done
// is recognised and not done twice.
import { applyBookmarks, applyReading, hasReadingList, readBookmarks, readReading, removeNodes } from './brave.js'
import { applyChanges, ChangedError, currentUser, loadLists, SignedOutError } from './habits.js'
import * as store from './store.js'
import { mergeBookmarks } from './sync/mergeBookmarks.js'
import { mergeReading } from './sync/mergeReading.js'
import { needsConsent } from './sync/safety.js'
import { cleanTitle } from './text.js'

const TRIES = 5
const newId = () => crypto.randomUUID()
const emptyBase = (user) => ({ user, revision: 0, bookmarks: [], reading: [] })

async function requireUser() {
  const user = await currentUser()
  if (!user) throw new SignedOutError('Signed out')
  return user
}

const rememberFolders = (lists) => store.save('folders', lists.bookmarks.filter((row) => row.kind === 'folder'))

// Someone else may change Habits between reading and writing; then the server
// refuses and everything is worked out again from the new state.
async function withFreshLists(work) {
  for (let attempt = 1; ; attempt++) {
    const lists = await loadLists()
    await rememberFolders(lists)
    try {
      return await work(lists)
    } catch (error) {
      if (!(error instanceof ChangedError) || attempt === TRIES) throw error
    }
  }
}

async function makePlan(lists, base) {
  const { bridge } = await store.load('browser')
  const brave = { ...(await readBookmarks({ bridge })), bridge }
  const pages = hasReadingList() ? await readReading() : []
  const bookmarks = mergeBookmarks({ base: base.bookmarks, brave: brave.nodes, areas: brave.areas, habits: lists.bookmarks, newId })
  const reading = hasReadingList()
    ? mergeReading({ base: base.reading, brave: pages, habits: lists.reading, newId, now: new Date().toISOString() })
    : { items: [], toHabits: { save: [], remove: [] }, toBrave: { create: [], change: [], remove: [] } }
  return { brave, pages, bookmarks, reading }
}

const changesFor = ({ bookmarks, reading }) => ({
  bookmarks: bookmarks.toHabits.save,
  delete_bookmarks: bookmarks.toHabits.remove,
  reading: reading.toHabits.save,
  delete_reading: reading.toHabits.remove,
})
const isEmpty = (changes) => Object.values(changes).every((list) => list.length === 0)

// Which deletions need a yes? → null or what the window shows.
function brake({ plan, base, lists, agreed }) {
  const { brave, pages, bookmarks, reading } = plan
  const rows = new Map(lists.bookmarks.map((row) => [row.id, row]))
  const nodes = new Map(brave.nodes.map((node) => [node.id, node]))
  const readingRows = new Map(lists.reading.map((row) => [row.id, row]))
  const sides = [
    { side: 'habits', what: 'bookmarks', ids: bookmarks.toHabits.remove, had: base.bookmarks.length, find: (id) => rows.get(id) },
    { side: 'brave', what: 'bookmarks', ids: bookmarks.toBrave.remove, had: base.bookmarks.length, find: (id) => nodes.get(id) },
    { side: 'habits', what: 'reading', ids: reading.toHabits.remove, had: base.reading.length, find: (id) => readingRows.get(id) },
    { side: 'brave', what: 'reading', ids: reading.toBrave.remove, had: base.reading.length, find: (url) => pages.find((page) => page.url === url) },
  ]
  const stop = sides.find(({ ids, had }) => needsConsent({ deletions: ids, had, agreed }))
  if (!stop) return null
  const { side, what, ids, find } = stop
  return { side, what, ids, items: ids.map((id) => ({ title: find(id)?.title ?? '', url: find(id)?.url ?? null })) }
}

// One complete sync. `agreed`: deletions the user said yes to.
export async function sync({ agreed = [] } = {}) {
  const user = await requireUser()
  return withFreshLists(async (lists) => {
    let base = (await store.load('base')) ?? emptyBase(user.id)
    // another account, or Habits went back to an older state (a restored
    // backup): what is missing there wasn't deleted by anybody → only merge
    if (base.user !== user.id || lists.revision < base.revision) base = emptyBase(user.id)
    const plan = await makePlan(lists, base)
    if (plan.brave.browserSync && !plan.brave.bridge) return { paused: true }
    const stopped = brake({ plan, base, lists, agreed })
    if (stopped) return { stopped }

    const changes = changesFor(plan)
    const revision = isEmpty(changes) ? lists.revision : await applyChanges(lists.revision, changes)
    const bookmarks = await applyBookmarks({ plan: plan.bookmarks, brave: plan.brave, base: base.bookmarks })
    const reading = hasReadingList() ? await applyReading({ plan: plan.reading, pages: plan.pages, base: base.reading }) : { base: base.reading, failed: 0 }
    await store.save('base', { user: user.id, revision, bookmarks: bookmarks.base, reading: reading.base })
    return { failed: bookmarks.failed + reading.failed }
  })
}

// "Keep them": what one side lost is forgotten as "both had it", so the next
// sync brings it back there.
export async function keepInstead({ what, side, ids }) {
  const base = await store.load('base')
  if (!base) return
  const gone = new Set(ids)
  const key = what === 'reading' ? 'url' : side === 'habits' ? 'id' : 'node'
  if (what === 'reading' && side === 'habits') {
    const { reading } = await loadLists()
    const urls = new Set(reading.filter((row) => gone.has(row.id)).map((row) => row.url))
    await store.save('base', { ...base, reading: base.reading.filter((entry) => !urls.has(entry.url)) })
  } else await store.save('base', { ...base, [what]: base[what].filter((entry) => !gone.has(entry[key])) })
}

// What a first sync would do, in numbers.
export async function preview() {
  await requireUser()
  const lists = await loadLists()
  const { brave, pages, bookmarks, reading } = await makePlan(lists, emptyBase())
  const links = (ids) => ids.filter((id) => bookmarks.items.find((item) => item.id === id).kind === 'link').length
  const rows = new Set(lists.bookmarks.map((row) => row.id))
  const toHabits = links(bookmarks.toHabits.save.map((row) => row.id).filter((id) => !rows.has(id)))
  const toBrave = links(bookmarks.toBrave.create)
  return {
    toHabits,
    toBrave,
    same: brave.nodes.filter((node) => node.kind === 'link').length - toHabits,
    reading: reading.items.length,
    readingToHabits: reading.toHabits.save.length,
    pages: pages.length,
  }
}

// Import: adds to Habits what it doesn't have; nothing in Brave changes.
export async function importFromBrave() {
  const user = await requireUser()
  return withFreshLists(async (lists) => {
    const plan = await makePlan(lists, emptyBase(user.id))
    const changes = { bookmarks: plan.bookmarks.toHabits.save, reading: plan.reading.toHabits.save }
    if (!isEmpty(changes)) await applyChanges(lists.revision, changes)
    const known = new Set(lists.bookmarks.map((row) => row.id))
    return { bookmarks: changes.bookmarks.filter((row) => row.kind === 'link' && !known.has(row.id)).length, reading: changes.reading.length }
  })
}

// Export: makes Brave like Habits. `extras` exist only in Brave: they are
// only removed after a yes (`remove`: their ids).
export async function exportToBrave({ remove = null } = {}) {
  await requireUser()
  const lists = await loadLists()
  await rememberFolders(lists)
  const plan = await makePlan(lists, emptyBase())
  if (plan.brave.browserSync && !plan.brave.bridge) throw new Error('First turn off Bookmarks in Brave Sync.')
  const known = new Set(lists.bookmarks.map((row) => row.id))
  const extraNodes = plan.bookmarks.items.filter((item) => item.node && !known.has(item.id))
  const living = new Set(lists.reading.filter((row) => !row.deleted_at).map((row) => row.url))
  const extraPages = plan.pages.filter((page) => !living.has(page.url))
  if (remove) {
    const agreed = new Set(remove)
    const nodes = new Map(plan.brave.nodes.map((node) => [node.id, node]))
    await removeNodes(extraNodes.filter((item) => agreed.has(item.node)).map((item) => item.node), nodes)
    for (const page of extraPages) if (agreed.has(page.url)) await chrome.readingList.removeEntry({ url: page.rawUrl }).catch(() => {})
    return { extras: [] }
  }
  await applyBookmarks({ plan: plan.bookmarks, brave: plan.brave, base: [] })
  if (hasReadingList()) await applyReading({ plan: plan.reading, pages: plan.pages, base: [] })
  return {
    added: plan.bookmarks.toBrave.create.length + plan.reading.toBrave.create.length,
    extras: [...extraNodes.map((item) => ({ id: item.node, title: item.title, url: item.url })), ...extraPages.map((page) => ({ id: page.url, title: page.title, url: page.url }))],
  }
}

// Saves one page (the window, the right-click menu, or later from the queue).
// `item.id` is made when the page is saved, so trying again never doubles it.
// → { id, target, added } – added: false if it already was on the list
export async function saveItem(item) {
  await requireUser()
  return withFreshLists(async (lists) => {
    const title = cleanTitle(item.title).trim() || new URL(item.url).hostname
    if (item.target === 'reading') {
      const known = lists.reading.find((row) => row.url === item.url)
      if (known && !known.deleted_at && !known.read_at) return { id: known.id, target: 'reading', added: known.id === item.id }
      const row = { id: known?.id ?? item.id, url: item.url, title: known && !known.deleted_at ? known.title : title, read_at: null }
      await applyChanges(lists.revision, { reading: [row] })
      return { id: row.id, target: 'reading', added: !known || Boolean(known.deleted_at) }
    }
    if (lists.bookmarks.some((row) => row.id === item.id)) return { id: item.id, target: 'bookmarks', added: true }
    const isArea = ['bar', 'other', 'mobile'].includes(item.place)
    const folder = !isArea && lists.bookmarks.find((row) => row.id === item.place && row.kind === 'folder')
    const place = isArea ? item.place : folder ? folder.id : 'bar'
    const position = 1 + Math.max(0, ...lists.bookmarks.filter((row) => row.parent === place).map((row) => row.position))
    const row = { id: item.id, parent_id: folder ? place : null, area: folder ? null : place, kind: 'link', title, url: item.url, position }
    await applyChanges(lists.revision, { bookmarks: [row] })
    return { id: item.id, target: 'bookmarks', added: true }
  })
}

export async function undoSave({ id, target }) {
  await requireUser()
  return withFreshLists((lists) => applyChanges(lists.revision, target === 'reading' ? { delete_reading: [id] } : { delete_bookmarks: [id] }))
}
