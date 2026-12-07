import { useQueryClient } from '@tanstack/react-query'
import { update } from '../../shared/data/changes.js'
import { useSave, useTable } from '../../shared/data/hooks.js'
import { supabase } from '../../shared/data/supabaseClient.js'

// Sync now continues a long first write at most this many times
const MAX_PARTS = 5

// The connection to the owner's Trilium (v4.0, design "Trilium sync"). The
// token is saved through a database function and can't be read back; the
// root note is checked in Trilium by the Edge Function trilium-sync, which
// stores it. The app only switches the sync on or off directly.
export function useTrilium() {
  const rows = useTable('trilium_connection')
  const save = useSave()
  const queryClient = useQueryClient()
  const connection = rows.rows[0] ?? null
  const reload = () => queryClient.invalidateQueries({ queryKey: ['trilium_connection'] })

  // throws when the database refuses it (address not https, empty token)
  async function connect({ server, token }) {
    const { error } = await supabase.rpc('connect_trilium', { server, token })
    if (error) throw error
    await reload()
  }

  // Calls trilium-sync. → { ok: true, ...data } or { ok: false, message }
  async function call(body) {
    const { data, error } = await supabase.functions.invoke('trilium-sync', { body })
    await reload()
    if (error) {
      const detail = await error.context?.json?.().catch(() => null)
      return { ok: false, message: detail?.error ?? 'Couldn’t reach the sync – please try again later.' }
    }
    return { ok: true, ...data }
  }

  const setRoot = (note) => call({ action: 'set-root', note })
  const test = () => call({ action: 'test' })

  // Writes the to-dos into Trilium now. A long first write runs in parts
  // (each at most ~100 s); this keeps going until it is finished.
  // → { ok, changes, finished }, { ok, held: <deletions waiting> } or { ok: false, message }
  async function syncNow() {
    let changes = 0
    for (let part = 0; part < MAX_PARTS; part++) {
      const result = await call({ action: 'sync' })
      if (!result.ok || result.held) return result // held: the safety brake waits for a confirm
      changes += result.changes ?? 0
      if (result.finished) return { ok: true, changes, finished: true }
    }
    return { ok: true, changes, finished: false }
  }

  // Settings → Resync everything (after the warning): the Trilium tree is
  // made to match the app, then written.
  async function resyncAll() {
    const { error } = await supabase.rpc('request_trilium_resync')
    if (error) return { ok: false, message: 'Couldn’t start the resync – please try again.' }
    return syncNow()
  }

  // Safety brake: the owner confirms the waiting deletions, then it syncs.
  async function confirmDeletes() {
    const { error } = await supabase.rpc('confirm_trilium_deletes')
    if (error) return { ok: false, message: 'Couldn’t confirm – please try again.' }
    return syncNow()
  }

  function setEnabled(enabled) {
    if (connection) save(update('trilium_connection', { user_id: connection.user_id }, { enabled }))
  }

  return { connection, loading: rows.loading, connect, setRoot, test, setEnabled, syncNow, resyncAll, confirmDeletes }
}
