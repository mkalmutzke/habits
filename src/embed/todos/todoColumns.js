import { parseRoute } from '../../shared/hooks/useRoute.js'

// What the address (#/…) asks for: the middle column (a list or History)
// and the task on the right. #/task/<id> leaves the middle as it was.
export function todoColumns(hash) {
  if (/^#\/history\b/.test(hash)) return { middle: { kind: 'history' }, taskId: null, source: null }
  const route = parseRoute(hash)
  if (route.view === 'list') return { middle: { kind: 'list', id: route.id }, taskId: null, source: null }
  if (route.view === 'task') return { middle: null, taskId: route.id, source: route.query.source }
  return { middle: null, taskId: null, source: null }
}
