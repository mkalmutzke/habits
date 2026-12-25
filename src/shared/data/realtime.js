import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { createStore } from './store.js'
import { supabase } from './supabaseClient.js'
import { TABLES } from './tables.js'
import { refreshWhenIdle } from './refresh.js'

// Live updates between devices: the database sends every change of this user's
// rows to the private topic "user:<id>" (migration v2_foundation). Only the
// owner may listen there (row level security on realtime.messages).
// On a message the affected table is simply loaded again.
//
// useLiveStatus() → { status: 'connecting' | 'live' | 'off', since } (v4.3: the
// error notifier says so when it stays off)
const live = createStore({ status: 'connecting', since: null })
export const useLiveStatus = live.use

function setStatus(status) {
  if (live.get().status !== status) live.set({ status, since: new Date().toISOString() })
}

// A phone cuts the connection while the app is in the background; it comes back
// by itself, so the time counts from when the app is visible again.
function onVisible() {
  if (document.visibilityState === 'visible' && live.get().status === 'off') live.set({ status: 'off', since: new Date().toISOString() })
}

export function useRealtime(userId) {
  const queryClient = useQueryClient()

  useEffect(() => {
    let channel
    let cancelled = false

    async function connect() {
      await supabase.realtime.setAuth()
      if (cancelled) return
      channel = supabase.channel(`user:${userId}`, { config: { private: true } })
      for (const event of ['INSERT', 'UPDATE', 'DELETE']) {
        channel.on('broadcast', { event }, ({ payload }) => {
          const table = payload?.table
          if (table in TABLES) refreshWhenIdle(queryClient, [table])
        })
      }
      channel.subscribe((state) => {
        // leaving on purpose (signing out) is no problem
        if (cancelled) return
        if (state === 'SUBSCRIBED') {
          setStatus('live')
          // changes may have been missed while disconnected
          queryClient.invalidateQueries()
        } else if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT' || state === 'CLOSED') {
          setStatus('off')
        }
      })
    }

    connect()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      if (channel) supabase.removeChannel(channel)
    }
  }, [userId, queryClient])
}
