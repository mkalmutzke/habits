import { ruleDays } from '../../../supabase/functions/_shared/repeatRule.js'

// Repeating tasks (like Microsoft To Do). A rule is stored in todo_tasks.repeat_rule:
//   { freq: 'daily' | 'weekly' | 'monthly' | 'yearly', interval: 1…365, weekdays?: [0…6] }
// weekdays (only for weekly): 0 = Monday … 6 = Sunday.

export const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

// The choices offered in the task details (Custom is built from the parts).
export const REPEAT_PRESETS = {
  daily: { freq: 'daily', interval: 1 },
  weekdays: { freq: 'weekly', interval: 1, weekdays: [0, 1, 2, 3, 4] },
  weekly: { freq: 'weekly', interval: 1 },
  monthly: { freq: 'monthly', interval: 1 },
  yearly: { freq: 'yearly', interval: 1 },
}

// Which preset a rule is, or 'custom' / 'never'.
export function presetOf(rule) {
  if (!rule) return 'never'
  const found = Object.entries(REPEAT_PRESETS).find(([, preset]) => sameRule(preset, rule))
  return found ? found[0] : 'custom'
}

function sameRule(a, b) {
  return (
    a.freq === b.freq &&
    (a.interval ?? 1) === (b.interval ?? 1) &&
    JSON.stringify(normalDays(a)) === JSON.stringify(normalDays(b))
  )
}

const normalDays = ruleDays

// The due date of the next task: shared with the server (supabase/functions/_shared).
export { nextDueDate } from '../../../supabase/functions/_shared/repeatRule.js'

const UNITS = { daily: 'days', weekly: 'weeks', monthly: 'months', yearly: 'years' }
const SIMPLE = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly', yearly: 'Yearly' }

// "Daily", "Weekdays", "Every 2 weeks on Mon, Thu", …
export function describeRule(rule) {
  if (!rule) return 'Never'
  if (presetOf(rule) === 'weekdays') return 'Weekdays'
  const interval = rule.interval ?? 1
  let text = interval === 1 ? SIMPLE[rule.freq] : `Every ${interval} ${UNITS[rule.freq]}`
  const days = normalDays(rule)
  if (days.length) text += ` on ${days.map((day) => WEEKDAY_SHORT[day]).join(', ')}`
  return text
}
