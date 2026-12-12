import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { supabase } from '../shared/data/supabaseClient.js'

// Asks the database whether the Trilium widgets are switched on
// (Settings → Trilium widgets) – and, only then, notes "last used".
async function checkSwitch() {
  const { data, error } = await supabase.rpc('trilium_widgets_check')
  if (error) throw error
  return data === true
}

// Shows the page only while the switch is on. Checked when the page opens,
// when it comes back into view, every minute, and whenever the settings
// change on another device (the live update reloads user_settings – this
// check sits under that key, so it runs again too).
// Switched off → the page goes away and what it loaded is dropped.
// The switch is the owner's on/off, not the security wall: that stays the
// sign-in with owner-only rows and the framing rule (vercel.json).
function EmbedGate({ check = checkSwitch, children }) {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: ['user_settings', 'trilium_widgets_check'],
    queryFn: check,
    staleTime: 0,
    refetchOnWindowFocus: 'always',
    refetchInterval: 60_000,
    // never saved in the device copy: a stale "on" must not open the page
    meta: { persist: false },
  })
  const on = query.data === true

  useEffect(() => {
    if (query.data !== false) return
    queryClient.removeQueries({ predicate: (cached) => cached.queryKey[0] !== 'user_settings' })
  }, [query.data, queryClient])

  if (on) return children
  if (query.data === false) {
    return (
      <section className="embed-message" aria-labelledby="embed-off-title">
        <h1 id="embed-off-title">Trilium widgets are switched off</h1>
        <p>Turn them on in the Habits app: Settings → Trilium widgets. Nothing from your account is loaded here until then.</p>
      </section>
    )
  }
  if (query.isError) {
    return (
      <section className="embed-message" aria-labelledby="embed-error-title">
        <h1 id="embed-error-title">Can’t reach Habits right now</h1>
        <p>Check the connection, then try again.</p>
        <button type="button" className="button-primary" onClick={() => query.refetch()}>
          Try again
        </button>
      </section>
    )
  }
  return <div className="boot" aria-busy="true" aria-label="Loading" />
}

export default EmbedGate
