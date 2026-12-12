import { isCompleted, sortCompleted } from '../../features/todos/smartLists.js'
import { addDays, formatShortDate, formatWeekday, toDateKey } from '../../shared/utils/date.js'

// History (v4.1, Trilium To-Do page): ticked-off tasks by the day they were
// done, in this device's time zone – newest day and newest task first.
// Deleted tasks are left out (they have their own "Deleted" fold).
export function historyByDay(tasks, today) {
  const days = new Map()
  for (const task of sortCompleted(tasks.filter(isCompleted))) {
    const day = toDateKey(new Date(task.completed_at))
    if (!days.has(day)) days.set(day, [])
    days.get(day).push(task)
  }
  return [...days.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, dayTasks]) => ({ day, label: dayLabel(day, today), tasks: dayTasks }))
}

function dayLabel(day, today) {
  if (day === today) return 'Today'
  if (day === addDays(today, -1)) return 'Yesterday'
  return `${formatWeekday(day)} ${formatShortDate(day)}`
}
