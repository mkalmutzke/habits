import { onlineManager, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { createStore } from './store.js'
import { supabase } from './supabaseClient.js'
import { TABLES } from './tables.js'

// Is the app's server (Supabase) there? (v4.3, error notifier.) The device
// can be online while the server is not. Nothing is asked while all is well:
// only when loading a table fails, the server is asked directly. Without an
// answer the app behaves as if offline – the saved copy stays visible, changes
// are paused – and asks again every 30 seconds.
//   down:   { since, code } or null
//   failed: { table: { since, code } } – tables that can't be loaded although
//           the server answers
const AGAIN_MS = 30_000
const TIMEOUT_MS = 10_000
const store = createStore({ down: null, failed: {} })

export const useReachability = store.use

// What the answer to the question means: null = the server is there.
export function downCode({ status, timedOut }) {
  if (timedOut) return 'timeout'
  if (!status) return 'no answer'
  return status >= 500 ? String(status) : null
}

async function ask() {
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  try {
    const { status } = await supabase.from('sync_runs').select('service').limit(1).retry(false).abortSignal(signal)
    return downCode({ status, timedOut: signal.aborted })
  } catch {
    return downCode({ status: 0, timedOut: signal.aborted })
  }
}

let asking = null
// Asks the server now. → true when it answers.
export function checkServer(queryClient) {
  asking ??= ask()
    .then((code) => {
      const { down } = store.get()
      if (code && navigator.onLine) {
        store.set((state) => ({ ...state, down: { since: down?.since ?? new Date().toISOString(), code } }))
        onlineManager.setOnline(false)
      } else if (!code && down) {
        store.set({ down: null, failed: {} })
        onlineManager.setOnline(navigator.onLine)
        queryClient.invalidateQueries()
      }
      return !code
    })
    .finally(() => {
      asking = null
    })
  return asking
}

const without = (failed, table) => Object.fromEntries(Object.entries(failed).filter(([name]) => name !== table))

// Used once, by the app itself.
export function useWatchServer() {
  const queryClient = useQueryClient()

  useEffect(() => {
    const unsubscribe = queryClient.getQueryCache().subscribe(async ({ type, query, action }) => {
      const table = query.queryKey[0]
      if (type !== 'updated' || !(table in TABLES)) return
      if (action.type === 'success' && store.get().failed[table]) store.set((state) => ({ ...state, failed: without(state.failed, table) }))
      if (action.type !== 'error' || !navigator.onLine) return
      const code = String(action.error?.code || 'error').slice(0, 40)
      if ((await checkServer(queryClient)) && query.state.status === 'error') {
        store.set((state) => ({ ...state, failed: { ...state.failed, [table]: state.failed[table] ?? { since: new Date().toISOString(), code } } }))
      }
    })
    const timer = setInterval(() => {
      const { down, failed } = store.get()
      if (!navigator.onLine) return
      if (down) checkServer(queryClient)
      else for (const table of Object.keys(failed)) queryClient.invalidateQueries({ queryKey: [table] })
    }, AGAIN_MS)
    return () => {
      unsubscribe()
      clearInterval(timer)
      store.set({ down: null, failed: {} })
      onlineManager.setOnline(navigator.onLine)
    }
  }, [queryClient])
}

// When the saved copy on this device was loaded (ISO time), or null.
export function savedCopyTime(queryClient) {
  const times = queryClient
    .getQueryCache()
    .findAll({ predicate: (query) => query.queryKey[0] in TABLES })
    .map((query) => query.state.dataUpdatedAt)
  const newest = Math.max(0, ...times)
  return newest ? new Date(newest).toISOString() : null
}
