import { useEffect, useRef } from 'react'
import HabitPicture from '../../features/habits/HabitPicture.jsx'
import { pictureFrom } from '../../features/habits/picture.js'
import { getStreak, isOnBreak } from '../../features/habits/streak.js'
import { useToast } from '../../shared/ui/toast.js'
import { habitFacts } from './habitFacts.js'

// v4.2: the details of the selected habit on the Habits page in Trilium –
// its picture (Change picture…, drop or paste one), streak, this month and
// reminder; "Edit habit…" opens the app's habit window.
function HabitDetails({ habit, model, today, defaultGroupName, online, onEdit }) {
  const toast = useToast()
  const facts = habitFacts(habit, today, {
    streak: getStreak(habit.completions, today, habit.breaks),
    onBreak: isOnBreak(habit.completions, today, habit.breaks),
    reminder: model.remindersByHabit.get(habit.id),
    groupName: model.groups.find((group) => group.id === habit.groupId)?.name ?? defaultGroupName,
  })

  // a picture pasted anywhere on the page (not into a text field) goes to this habit
  const latest = useRef({ habit, model, online })
  useEffect(() => {
    latest.current = { habit, model, online }
  })
  useEffect(() => {
    async function onPaste(event) {
      const field = event.target?.closest?.('input, textarea, [contenteditable="true"]')
      const file = pictureFrom(event.clipboardData)
      const { habit: current, model: currentModel, online: isOnline } = latest.current
      if (field || !file || !isOnline || currentModel.pictures.busy) return
      event.preventDefault()
      try {
        await currentModel.pictures.setPicture(current, file)
        toast.show('Picture saved.')
      } catch (error) {
        toast.show(error?.message ?? 'Something went wrong – please try again.', { tone: 'error' })
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [toast])

  return (
    <article className="habit-details" aria-label={`${habit.name} – details`}>
      <header className="habit-details-head">
        <h2>
          <span aria-hidden="true">{habit.emoji} </span>
          {habit.name}
        </h2>
        {habit.subtitle && <p className="habit-details-subtitle">{habit.subtitle}</p>}
      </header>
      <HabitPicture habit={habit} pictures={model.pictures} online={online} allowDrop />
      <dl className="habit-facts">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt>{fact.label}</dt>
            <dd>{fact.value}</dd>
          </div>
        ))}
      </dl>
      <button type="button" className="button-outline" onClick={onEdit} disabled={!online}>
        Edit habit…
      </button>
    </article>
  )
}

export default HabitDetails
