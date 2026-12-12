// v4.2: the lines under a habit's picture on the Habits page in Trilium –
// plain helpers, no React. `extra`: { streak, onBreak, reminder, groupName }.
export function habitFacts(habit, today, { streak, onBreak, reminder, groupName }) {
  const month = today.slice(0, 7)
  const done = habit.completions.filter((day) => day.startsWith(month)).length
  const breaks = (habit.breaks ?? []).filter((day) => day.startsWith(month)).length
  const days = (count) => `${count} ${count === 1 ? 'day' : 'days'}`
  return [
    { label: 'In a row', value: streak === 0 ? '–' : `${days(streak)}${onBreak ? ' · on a break' : ''}` },
    { label: 'This month', value: `${days(done)} done${breaks > 0 ? ` · ${breaks} ${breaks === 1 ? 'break' : 'breaks'}` : ''}` },
    { label: 'Reminder', value: reminder ? `Daily at ${reminder.remind_time.slice(0, 5)}` : 'None' },
    { label: 'Group', value: groupName },
  ]
}
