import { useQueryClient } from '@tanstack/react-query'
import { update } from '../../shared/data/changes.js'
import { useSave, useTable } from '../../shared/data/hooks.js'
import { supabase } from '../../shared/data/supabaseClient.js'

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

  function setEnabled(enabled) {
    if (connection) save(update('trilium_connection', { user_id: connection.user_id }, { enabled }))
  }

  return { connection, loading: rows.loading, connect, setRoot, test, setEnabled }
}
