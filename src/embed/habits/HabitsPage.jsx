import { useState } from 'react'
import HabitEditModal from '../../features/habits/HabitEditModal.jsx'
import HabitSection from '../../features/habits/HabitSection.jsx'
import '../../features/habits/habits.css'
import { useHabits } from '../../features/habits/useHabits.js'
import '../../features/settings/settings.css'
import { useSettings } from '../../features/settings/useSettings.js'
import { useOnline } from '../../shared/data/hooks.js'
import { useToday } from '../../shared/hooks/useToday.js'
import HabitDetails from './HabitDetails.jsx'
import './habitsPage.css'

// The Habits page in Trilium (v4.2, design "Habits"): the app's habit card –
// week grid, groups, streaks, Habit months, New habit – on the left, always
// open; a habit's name selects it, and its details with the picture show on
// the right. Same parts and the same database as the app.
function HabitsPage({ user }) {
  const today = useToday()
  const online = useOnline()
  const model = useHabits(user.id)
  const { settings } = useSettings(user.id)
  const [selectedId, setSelectedId] = useState(null)
  const [editing, setEditing] = useState(null)
  const selected = model.habits.find((habit) => habit.id === selectedId) ?? model.habits[0] ?? null

  return (
    <div className="habits-desk">
      <div className="habits-col">
        <HabitSection page="trilium" habits={model} today={today} settings={settings} pushOnThisDevice={false} onSelect={(habit) => setSelectedId(habit.id)} alwaysOpen />
      </div>
      <section className="habits-col habits-detail" aria-label="Habit details">
        {selected ? (
          <HabitDetails
            key={selected.id}
            habit={selected}
            model={model}
            today={today}
            defaultGroupName={settings?.default_habit_group ?? 'Other'}
            online={online}
            onEdit={() => setEditing(selected)}
          />
        ) : (
          <p className="empty-note">{model.loading ? 'Loading your habits…' : 'Add a habit to see its details here.'}</p>
        )}
      </section>
      {editing && (
        <HabitEditModal key={editing.id} habit={editing} model={model} settings={settings} online={online} withPicture={false} onClose={() => setEditing(null)} />
      )}
    </div>
  )
}

export default HabitsPage
