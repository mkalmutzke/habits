import { useQueryClient } from '@tanstack/react-query'
import { update } from '../../shared/data/changes.js'
import { useSave, useTable } from '../../shared/data/hooks.js'
import { supabase } from '../../shared/data/supabaseClient.js'

// The shopping list sync with a Trilium note (v4.1, Step 44). The note is
// checked in Trilium and stored by the Edge Function trilium-sync; the app
// only switches the sync on or off directly.
export function useShoppingSync() {
  const rows = useTable('trilium_shopping_sync')
  const save = useSave()
  const queryClient = useQueryClient()
  const sync = rows.rows[0] ?? null
  const reload = () => queryClient.invalidateQueries({ queryKey: ['trilium_shopping_sync'] })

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

  // → { ok, title } or { ok: false, message }
  const setNote = (note) => call({ action: 'shopping-note', note })
  // → { ok, changes, notice } or { ok: false, message }
  const syncNow = () => call({ action: 'shopping-sync' })

  function setEnabled(enabled) {
    if (sync) save(update('trilium_shopping_sync', { user_id: sync.user_id }, { enabled }))
  }

  return { sync, loading: rows.loading, setNote, setEnabled, syncNow }
}
