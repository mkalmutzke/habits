// Bookmarks and the reading list (v4.4): plain helpers, no React.
import { byPosition } from '../../shared/utils/position.js'

export const DELETED_DAYS = 30
export const MAX_TITLE = 2000

// The three places at the top of the browser's bookmarks.
export const AREAS = [
  { id: 'bar', name: 'Bookmarks bar' },
  { id: 'other', name: 'Other bookmarks' },
  { id: 'mobile', name: 'Mobile bookmarks' },
]
const isArea = (place) => AREAS.some((area) => area.id === place)

// A web address as the browser writes it ("example.com" → "https://example.com/"),
// or null if it isn't one. Only http and https: anything else (small scripts,
// brave:// pages) is kept and synced, but never opened or added from here.
export function webAddress(text) {
  const typed = text.trim()
  if (!typed || /\s/.test(typed)) return null
  const hasScheme = /^[a-z][a-z\d+.-]*:/i.test(typed) && !/^[^/:]+:\d+(\/|$)/.test(typed)
  if (!hasScheme && !/^(localhost|[^/]+\.[^/]+)/i.test(typed)) return null
  try {
    const url = new URL(hasScheme ? typed : `https://${typed}`)
    return /^https?:$/.test(url.protocol) && url.hostname ? url.href : null
  } catch {
    return null
  }
}

export const canOpen = (url) => Boolean(url && /^https?:\/\//i.test(url) && webAddress(url))

// The small line under a title: "sbb.ch", or the start of anything else.
export function shortAddress(url) {
  if (!canOpen(url)) return url.slice(0, 60)
  return new URL(url).hostname.replace(/^www\./, '')
}

// The letter shown in place of a site logo (a logo would tell an outside
// server which pages are saved here).
export const letterOf = (link) => ([...(link.title.trim() || shortAddress(link.url ?? '') || '?')][0] ?? '?').toUpperCase()

// Where a row sits: the id of its folder, or its area.
export const placeOf = (row) => row.parent_id ?? row.area

// The columns for a place.
export const inPlace = (place) => (isArea(place) ? { parent_id: null, area: place } : { parent_id: place, area: null })

// The living bookmarks as { place: [rows in order] }. A row whose folder is
// gone (should not happen) shows under "Other bookmarks" and isn't lost.
export function childrenByPlace(rows) {
  const living = rows.filter((row) => !row.deleted_at)
  const folders = new Set(living.filter((row) => row.kind === 'folder').map((row) => row.id))
  const places = new Map(AREAS.map((area) => [area.id, []]))
  for (const row of [...living].sort(byPosition)) {
    const place = row.parent_id && !folders.has(row.parent_id) ? 'other' : placeOf(row)
    if (!places.has(place)) places.set(place, [])
    places.get(place).push(row)
  }
  return places
}

// Everything inside a place, at any depth (not the place itself).
export function inside(places, place) {
  const found = []
  const seen = new Set()
  const queue = [place]
  while (queue.length) {
    const next = queue.shift()
    if (seen.has(next)) continue
    seen.add(next)
    for (const row of places.get(next) ?? []) {
      found.push(row)
      if (row.kind === 'folder') queue.push(row.id)
    }
  }
  return found
}

export const countLinks = (places, place) => inside(places, place).filter((row) => row.kind === 'link').length

// The places a bookmark can go to, for a select: [{ id, name, depth }].
// `without`: a folder that is being moved can't go into itself.
export function placeOptions(places, without = null) {
  const options = []
  const add = (place, name, depth) => {
    options.push({ id: place, name, depth })
    for (const row of places.get(place) ?? []) {
      if (row.kind === 'folder' && row.id !== without) add(row.id, row.title || 'Folder without a name', depth + 1)
    }
  }
  for (const area of shownAreas(places)) add(area.id, area.name, 0)
  return options
}

// Brave shows "Mobile bookmarks" only when there are some; so does the app.
export const shownAreas = (places) => AREAS.filter((area) => area.id !== 'mobile' || places.get('mobile').length > 0)

// Every typed word must be in the title or the address.
export function searchLinks(rows, query) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return rows.filter((row) => {
    const text = `${row.title} ${row.url ?? ''}`.toLowerCase()
    return words.every((word) => text.includes(word))
  })
}

// What was deleted, newest first – a folder stands for everything deleted
// together with it.
export function deletedLinks(rows) {
  const byId = new Map(rows.map((row) => [row.id, row]))
  return rows
    .filter((row) => row.deleted_at && byId.get(row.parent_id)?.deleted_at !== row.deleted_at)
    .sort((a, b) => b.deleted_at.localeCompare(a.deleted_at))
}

export function daysLeft(row, now = new Date()) {
  const gone = new Date(row.deleted_at).getTime() + DELETED_DAYS * 86_400_000
  return Math.max(0, Math.ceil((gone - now) / 86_400_000))
}

// The reading list, newest first.
export function readingRows(rows, { read }) {
  return rows.filter((row) => !row.deleted_at && Boolean(row.read_at) === read).sort((a, b) => b.created_at.localeCompare(a.created_at))
}

// v4.4: Share → Habits on the phone opens the app at /?share_url=…&share_text=…
// (the manifest's share_target). Android puts the address into the text.
export function sharedLink(search) {
  const params = new URLSearchParams(search)
  const get = (name) => params.get(name)?.trim() ?? ''
  const text = get('share_text')
  const inText = text.match(/https?:\/\/\S+/i)?.[0]
  const url = webAddress(get('share_url')) ?? (inText ? webAddress(inText) : null)
  if (!url) return null
  const title = get('share_title') || text.replace(inText ?? '', '').trim()
  return { url, title: title.slice(0, MAX_TITLE) || shortAddress(url) }
}
