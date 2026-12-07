// Repeating tasks: the due date of the next task. Shared by the app
// (src/features/todos/repeat.js) and the server (trilium-sync: a repeating
// task ticked off in Trilium gets its next task like in the app).
// A rule is stored in todo_tasks.repeat_rule:
//   { freq: 'daily' | 'weekly' | 'monthly' | 'yearly', interval: 1…365, weekdays?: [0…6] }
// weekdays (only for weekly): 0 = Monday … 6 = Sunday. Dates are "YYYY-MM-DD"
// keys, calculated without time zones.

const pad = (value) => String(value).padStart(2, '0')
const toKey = (date) => `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
const fromKey = (key) => {
  const [year, month, day] = key.split('-').map(Number)
  return { year, month, day }
}

function addDays(key, days) {
  const { year, month, day } = fromKey(key)
  return toKey(new Date(Date.UTC(year, month - 1, day + days)))
}

// 0 = Monday … 6 = Sunday
function weekdayIndex(key) {
  const { year, month, day } = fromKey(key)
  return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7
}

// Same day of the month, n months later; the 31st becomes the month's last day.
function addMonths(key, months) {
  const { year, month, day } = fromKey(key)
  const target = new Date(Date.UTC(year, month - 1 + months, 1))
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  return toKey(new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), Math.min(day, lastDay))))
}

// The chosen weekdays of a weekly rule, sorted, without repeats.
export function ruleDays(rule) {
  return rule.freq === 'weekly' && rule.weekdays?.length ? [...new Set(rule.weekdays)].sort() : []
}

// The due date of the next task after `from` ("YYYY-MM-DD").
export function nextDueDate(rule, from) {
  const interval = Math.max(1, rule.interval ?? 1)
  switch (rule.freq) {
    case 'daily':
      return addDays(from, interval)
    case 'weekly': {
      const days = ruleDays(rule)
      if (!days.length) return addDays(from, 7 * interval)
      const today = weekdayIndex(from)
      // a later chosen day in the same week …
      const later = days.find((day) => day > today)
      if (later !== undefined) return addDays(from, later - today)
      // … otherwise the first chosen day, `interval` weeks on
      const monday = addDays(from, -today)
      return addDays(monday, 7 * interval + days[0])
    }
    case 'monthly':
      return addMonths(from, interval)
    case 'yearly':
      return addMonths(from, 12 * interval)
    default:
      throw new Error(`Unknown repeat rule: ${rule.freq}`)
  }
}
