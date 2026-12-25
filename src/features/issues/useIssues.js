import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { fetchTable } from '../../shared/data/tables.js'
import { update } from '../../shared/data/changes.js'
import { useSave, useTable } from '../../shared/data/hooks.js'
import { useReachability } from '../../shared/data/reachability.js'
import { useLiveStatus } from '../../shared/data/realtime.js'
import { useNow } from '../../shared/hooks/useNow.js'
import { useToast } from '../../shared/ui/toast.js'
import { describeIssue, localIssues } from './issues.js'

const NO_ROWS = []

// The open and the fixed problems, in plain words (v4.3). `context` is what
// the texts need: { settings, calendars, servers }; `online`: has the device
// a connection. `onShow` opens the window from the pop-up of a new problem.
export function useIssues({ context, online, onShow }) {
  const now = useNow()
  const stored = useTable('sync_issues')
  // sync_runs sends no live messages, so it is loaded every 5 minutes
  const runs = useQuery({ queryKey: ['sync_runs'], queryFn: () => fetchTable('sync_runs'), refetchInterval: 5 * 60_000 })
  const { down, failed } = useReachability()
  const live = useLiveStatus()
  const save = useSave()
  const [seenHere, setSeenHere] = useState(() => new Set())
  const runRows = runs.data ?? NO_ROWS

  const open = useMemo(() => {
    const local = localIssues({ down, failed, live, online, checks: runRows.find((row) => row.service === 'checks'), checksAt: runs.dataUpdatedAt, now })
    return [...local, ...stored.rows.filter((row) => !row.resolved_at)].map((issue) => ({ ...describeIssue(issue, context, now), seen: Boolean(issue.seen_at) || seenHere.has(issue.id) }))
  }, [down, failed, live, online, runRows, runs.dataUpdatedAt, stored.rows, context, now, seenHere])
  const fixed = useMemo(
    () =>
      stored.rows
        .filter((row) => row.resolved_at)
        .sort((a, b) => b.resolved_at.localeCompare(a.resolved_at))
        .map((issue) => describeIssue(issue, context, now)),
    [stored.rows, context, now],
  )

  usePopUps(open, stored.loading, onShow)

  // "Got it": the number goes, the triangle stays until it works again
  function markSeen({ issue }) {
    if (issue.local) setSeenHere((current) => new Set(current).add(issue.id))
    else save(update('sync_issues', issue.id, { seen_at: new Date().toISOString() }))
  }

  return { open, fixed, unseen: open.filter((item) => !item.seen).length, runs: runRows, markSeen, down }
}

// One message per new problem while the app is open. What was already broken
// when the app started only shows as the triangle.
function usePopUps(open, loading, onShow) {
  const toast = useToast()
  const known = useRef(null)
  useEffect(() => {
    if (loading) return
    const isNew = known.current ? open.filter(({ issue, seen }) => !seen && !known.current.has(issue.id)) : []
    known.current = new Set([...(known.current ?? []), ...open.map(({ issue }) => issue.id)])
    // the server box on the page already says it
    const worthIt = isNew.filter(({ issue }) => !(issue.service === 'app' && issue.target === ''))
    if (worthIt.length === 0) return
    toast.show(worthIt.length === 1 ? worthIt[0].title : `${worthIt.length} new problems`, { tone: 'error', action: { label: 'Show', onClick: onShow } })
  }, [open, loading, onShow, toast])
}
