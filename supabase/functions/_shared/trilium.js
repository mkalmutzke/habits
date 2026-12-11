// trilium-sync (v4.0): talking to the owner's Trilium through its web API
// (ETAPI). Plain code with the network call passed in, so it can be
// unit-tested. The server address comes from the user, so it is checked like
// a calendar address (https, a real host name, no IPs or internal names) and
// only paths under /etapi are called. The token goes in the Authorization
// header and is never put in an error message or a log.

import { safeCalendarUrl } from './calendarSync.js'

const TIMEOUT_MS = 10_000
const NOTE_ID = /^[A-Za-z0-9_]{4,32}$/

export class TriliumError extends Error {
  // code: 'unreachable' | 'token' | 'not-found' | 'server' | 'address'
  constructor(code, detail = '') {
    super(detail ? `${code}: ${detail}` : code)
    this.name = 'TriliumError'
    this.code = code
  }
}

// The note ID in a pasted Trilium link ("…#root/abc/def?ntxId=…": the last
// one) or a bare ID; null when there is none.
export function noteIdFromInput(text) {
  if (typeof text !== 'string') return null
  const raw = text.trim()
  const hash = raw.indexOf('#')
  const candidate = hash >= 0 ? raw.slice(hash + 1).split('?')[0].split('/').filter(Boolean).pop() : raw
  return candidate && NOTE_ID.test(candidate) ? candidate : null
}

// "https://host" (no path), or null when the address can't be used.
export function safeTriliumUrl(text) {
  if (typeof text !== 'string' || !text.trim()) return null
  const raw = text.trim()
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`
  if (!/^https:\/\//i.test(withScheme)) return null
  const safe = safeCalendarUrl(withScheme)
  return safe ? new URL(safe).origin : null
}

// A small ETAPI client. Each method throws TriliumError on failure.
export function triliumClient({ server, token, fetch: fetchFn = fetch }) {
  const origin = safeTriliumUrl(server)
  if (!origin) throw new TriliumError('address')

  async function call(path, init = {}) {
    let response
    try {
      response = await fetchFn(`${origin}/etapi/${path}`, {
        ...init,
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { Authorization: token, Accept: 'application/json', ...(init.headers ?? {}) },
      })
    } catch (error) {
      throw new TriliumError('unreachable', error instanceof Error ? error.name : '')
    }
    if (response.ok) return response
    await response.body?.cancel()
    if (response.status === 401 || response.status === 403) throw new TriliumError('token')
    if (response.status === 404) throw new TriliumError('not-found')
    throw new TriliumError('server', `HTTP ${response.status}`)
  }

  const send = (method, path, body) => call(path, { method, body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } })
  const id = (value) => {
    if (!NOTE_ID.test(value)) throw new TriliumError('not-found')
    return value
  }
  // a branch ID is "<parent note>_<note>"; attribute IDs look like note IDs
  const branch = (value) => {
    if (!/^[A-Za-z0-9_]{4,80}$/.test(value)) throw new TriliumError('not-found')
    return value
  }
  // deleting something that is gone already is fine
  const gone = async (promise) => {
    try {
      await promise
    } catch (error) {
      if (!(error instanceof TriliumError && error.code === 'not-found')) throw error
    }
  }

  return {
    appInfo: async () => (await call('app-info')).json(),
    getNote: async (noteId) => (await call(`notes/${id(noteId)}`)).json(),
    // every note below a note (and the note itself) in one call; archived
    // notes count too. Children come in their order (childNoteIds).
    searchSubtree: async (noteId) => {
      const query = new URLSearchParams({ search: 'note.noteId != ""', ancestorNoteId: id(noteId), includeArchivedNotes: 'true', limit: '100000' })
      const body = await (await call(`notes?${query}`)).json()
      return Array.isArray(body?.results) ? body.results : []
    },
    getContent: async (noteId) => (await call(`notes/${id(noteId)}/content`, { headers: { Accept: 'text/html' } })).text(),
    // → { note, branch }
    createNote: async ({ parentNoteId, title, content = '', notePosition, type = 'text' }) =>
      (await send('POST', 'create-note', { parentNoteId: id(parentNoteId), title, type, content, notePosition })).json(),
    setTitle: async (noteId, title) => {
      await send('PATCH', `notes/${id(noteId)}`, { title })
    },
    setContent: async (noteId, html) => {
      await call(`notes/${id(noteId)}/content`, { method: 'PUT', body: html, headers: { 'Content-Type': 'text/plain' } })
    },
    deleteNote: (noteId) => gone(call(`notes/${id(noteId)}`, { method: 'DELETE' })),
    addLabel: async (noteId, name, value) => {
      await send('POST', 'attributes', { noteId: id(noteId), type: 'label', name, value })
    },
    setAttributeValue: async (attributeId, value) => {
      await send('PATCH', `attributes/${id(attributeId)}`, { value })
    },
    deleteAttribute: (attributeId) => gone(call(`attributes/${id(attributeId)}`, { method: 'DELETE' })),
    // places the note (also) under a parent; with an existing branch only its order changes
    addBranch: async (noteId, parentNoteId, notePosition) => {
      await send('POST', 'branches', { noteId: id(noteId), parentNoteId: id(parentNoteId), notePosition })
    },
    setPosition: async (branchId, notePosition) => {
      await send('PATCH', `branches/${branch(branchId)}`, { notePosition })
    },
    deleteBranch: (branchId) => gone(call(`branches/${branch(branchId)}`, { method: 'DELETE' })),
  }
}

// What the user reads under Settings → Trilium sync (at most 200 characters).
export function triliumErrorText(error) {
  switch (error instanceof TriliumError ? error.code : '') {
    case 'token':
      return 'Token rejected – make a new one in Trilium (Options → ETAPI) and save it here.'
    case 'not-found':
      return 'Root note not found in Trilium – check the link, or choose another note.'
    case 'unreachable':
      return 'Trilium not reachable – is the server running and the address right? Tried again at the next sync.'
    case 'address':
      return 'This server address can’t be used – it must be https:// and a name on the internet.'
    case 'server':
      return `Trilium answered with an error (${error.message.replace(/^server: /, '')}). Tried again at the next sync.`
    default:
      return 'Something went wrong talking to Trilium. Tried again at the next sync.'
  }
}
