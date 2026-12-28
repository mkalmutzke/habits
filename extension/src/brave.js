// Everything that reads or changes Brave's own bookmarks and reading list
// (v4.4). All Chromium browsers have the same functions under `chrome.…`.
import { cleanTitle, MAX_READING_URL, MAX_URL, sameAddress } from './text.js'

const AREA_OF_TYPE = { 'bookmarks-bar': 'bar', other: 'other', mobile: 'mobile' }
const AREA_OF_ID = { 1: 'bar', 2: 'other', 3: 'mobile' } // browsers before 134

const textOf = (node) => ({ title: cleanTitle(node.title), url: node.url ?? null })

// → { nodes, areas, roots: { bar: id… }, browserSync }
// The top folders are found by their type, never by their name (it depends on
// the language). `browserSync`: Brave Sync has "Bookmarks" switched on. If a
// browser keeps synced and local folders apart, the bridge uses the synced ones.
export async function readBookmarks({ bridge = false } = {}) {
  const [tree] = await chrome.bookmarks.getTree()
  const roots = {}
  let browserSync = false
  for (const root of tree.children ?? []) {
    const area = root.folderType ? AREA_OF_TYPE[root.folderType] : AREA_OF_ID[root.id]
    if (!area) continue // e.g. folders managed by a company
    if (root.syncing) browserSync = true
    if (!roots[area] || Boolean(root.syncing) === bridge) roots[area] = root
  }
  if (!roots.bar || !roots.other) throw new Error('The browser’s bookmarks can’t be read')
  const nodes = []
  function walk(children, parent) {
    for (const node of children ?? []) {
      if (node.type === 'separator' || (node.url?.length ?? 0) > MAX_URL) continue // too long to store: stays only here
      nodes.push({ id: node.id, parent, kind: node.url === undefined ? 'folder' : 'link', ...textOf(node) })
      if (node.url === undefined) walk(node.children, node.id)
    }
  }
  for (const [area, root] of Object.entries(roots)) walk(root.children, area)
  return { nodes, areas: Object.keys(roots), roots: Object.fromEntries(Object.entries(roots).map(([area, root]) => [area, root.id])), browserSync }
}

// Carries out `plan` (mergeBookmarks) in Brave. One step that fails (the item
// was just deleted by hand, for example) doesn't stop the others; it is left
// as it was in the remembered state, so the next sync looks at it again.
// → { base, failed }
export async function applyBookmarks({ plan, brave, base }) {
  const before = new Map(brave.nodes.map((node) => [node.id, node]))
  const oldEntry = new Map(base.map((entry) => [entry.id, entry]))
  const nodeOf = new Map(plan.items.map((item) => [item.id, item.node]))
  const change = new Set(plan.toBrave.change)
  const next = []
  let failed = 0
  const nodeOfPlace = (place) => brave.roots[place] ?? nodeOf.get(place)

  for (const item of plan.items) {
    const parentId = nodeOfPlace(item.parent)
    try {
      if (!parentId) throw new Error('no folder')
      let text = item.node && textOf(before.get(item.node))
      const wanted = { title: item.title, ...(item.kind === 'link' && { url: item.url }) }
      if (!item.node) {
        const node = await chrome.bookmarks.create({ parentId, ...wanted })
        nodeOf.set(item.id, node.id)
        text = textOf(node)
      } else {
        if (change.has(item.id)) text = textOf(await chrome.bookmarks.update(item.node, wanted))
        if (plan.toBrave.move.has(item.id)) await chrome.bookmarks.move(item.node, { parentId })
      }
      next.push({ id: item.id, node: nodeOf.get(item.id), parent: item.parent, kind: item.kind, brave: text, habits: { title: item.title, url: item.url } })
    } catch {
      failed += 1
      if (oldEntry.has(item.id)) next.push(oldEntry.get(item.id))
    }
  }

  failed += await removeNodes(plan.toBrave.remove, before, (node) => {
    const entry = base.find((one) => one.node === node)
    if (entry) next.push(entry)
  })

  const members = new Map()
  for (const item of plan.items) members.set(item.parent, [...(members.get(item.parent) ?? []), nodeOf.get(item.id)])
  for (const place of plan.toBrave.order) failed += await putInOrder(nodeOfPlace(place), members.get(place).filter(Boolean))

  return { base: [...next, ...plan.kept], failed }
}

// Contents first: a folder can only be removed when it is empty – so something
// added to it a moment ago can't disappear with it.
export async function removeNodes(ids, nodes, onFailed = () => {}) {
  const depth = (id) => (nodes.has(id) ? 1 + depth(nodes.get(id).parent) : 0)
  let failed = 0
  for (const id of [...ids].sort((a, b) => depth(b) - depth(a))) {
    try {
      await chrome.bookmarks.remove(id)
    } catch {
      const [still] = await chrome.bookmarks.get(id).catch(() => [])
      if (still) {
        failed += 1
        onFailed(id)
      }
    }
  }
  return failed
}

async function putInOrder(parentId, wanted) {
  try {
    const now = (await chrome.bookmarks.getChildren(parentId)).map((node) => node.id)
    const present = wanted.filter((id) => now.includes(id))
    if (now.filter((id) => present.includes(id)).every((id, index) => id === present[index])) return 0
    for (const [index, id] of present.entries()) {
      if (now[index] === id) continue
      await chrome.bookmarks.move(id, { parentId, index })
      now.splice(now.indexOf(id), 1)
      now.splice(index, 0, id)
    }
    return 0
  } catch {
    return 1
  }
}

// ---- reading list ---------------------------------------------------------
export const hasReadingList = () => Boolean(chrome.readingList)

export async function readReading() {
  const entries = await chrome.readingList.query({})
  return entries
    .filter((entry) => /^https?:\/\//.test(entry.url) && entry.url.length <= MAX_READING_URL)
    .map((entry) => ({ url: sameAddress(entry.url), rawUrl: entry.url, title: cleanTitle(entry.title), read: entry.hasBeenRead }))
}

export async function applyReading({ plan, pages, base }) {
  const raw = new Map(pages.map((page) => [page.url, page.rawUrl]))
  const items = new Map(plan.items.map((item) => [item.url, item]))
  const bad = new Set()
  async function each(urls, action) {
    for (const url of urls) {
      try {
        await action(url, items.get(url))
      } catch {
        bad.add(url)
      }
    }
  }
  await each(plan.toBrave.create, (url, item) => chrome.readingList.addEntry({ url, title: item.title, hasBeenRead: item.read }))
  await each(plan.toBrave.change, (url, item) => chrome.readingList.updateEntry({ url: raw.get(url), title: item.title, hasBeenRead: item.read }))
  await each(plan.toBrave.remove, (url) => chrome.readingList.removeEntry({ url: raw.get(url) }))

  // remembered is only what Brave really has now
  const now = new Map((await readReading()).map((page) => [page.url, page]))
  const old = new Map(base.map((entry) => [entry.url, entry]))
  const next = []
  for (const url of new Set([...items.keys(), ...plan.toBrave.remove])) {
    if (bad.has(url)) {
      if (old.has(url)) next.push(old.get(url))
    } else if (items.has(url) && now.has(url)) {
      const { title, read } = items.get(url)
      const planned = plan.toBrave.create.includes(url) || plan.toBrave.change.includes(url)
      const page = planned ? now.get(url) : pages.find((one) => one.url === url)
      next.push({ url, brave: { title: page.title, read: page.read }, habits: { title, read } })
    }
  }
  return { base: next, failed: bad.size }
}
