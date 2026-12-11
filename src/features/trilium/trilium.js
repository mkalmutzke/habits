import { formatShortDate, toDateKey, toTimeKey } from '../../shared/utils/date.js'
import { noteIdFromInput, safeTriliumUrl } from '../../../supabase/functions/_shared/trilium.js'

// Trilium sync (v4.0): plain helpers, no React. The checks are the same ones
// the server does (supabase/functions/_shared/trilium.js).

// "https://host" to save, or null when the address can't be used.
export const triliumServer = (input) => safeTriliumUrl(input)

// Is this a Trilium note link or ID?
export const looksLikeNote = (input) => noteIdFromInput(input) !== null

// The status line under the switch.
export function statusLine(connection, now = new Date()) {
  if (!connection?.has_token) return 'Not connected yet'
  if (connection.last_error) return connection.last_error
  if (!connection.root_note_id) return 'Choose the root note for your to-dos'
  if (!connection.enabled) return 'Sync is off'
  if (connection.pending_deletes > 0) return `Waiting for you: the sync would delete ${connection.pending_deletes} ${connection.pending_deletes === 1 ? 'item' : 'items'}`
  if (connection.full_push_pending) {
    return connection.push_remaining > 0
      ? `Writing your to-dos into Trilium – ${connection.push_remaining} left, continues at the next sync`
      : 'Your to-dos are written into Trilium at the next sync'
  }
  if (!connection.last_sync_at) return 'Waiting for the first sync'
  const at = new Date(connection.last_sync_at)
  const when = toDateKey(at) === toDateKey(now) ? `today ${toTimeKey(at)}` : `${formatShortDate(toDateKey(at))} ${toTimeKey(at)}`
  const count = connection.last_change_count
  return `Last synced ${when} · ${count} ${count === 1 ? 'change' : 'changes'}`
}

// v4.1: the status line of Settings → Shopping list sync.
export function shoppingStatusLine(sync, connection, now = new Date()) {
  if (!connection?.has_token) return 'Connect Trilium first'
  if (!sync?.note_id) return 'Pick the note first.'
  if (sync.last_error) return sync.last_error
  if (!sync.enabled) return 'Sync is off'
  if (sync.notice) return sync.notice
  if (!sync.last_sync_at) return 'Waiting for the first sync'
  const at = new Date(sync.last_sync_at)
  const when = toDateKey(at) === toDateKey(now) ? `today ${toTimeKey(at)}` : `${formatShortDate(toDateKey(at))} ${toTimeKey(at)}`
  const count = sync.last_change_count
  return `Last synced ${when} – ${count} ${count === 1 ? 'change' : 'changes'}.`
}
