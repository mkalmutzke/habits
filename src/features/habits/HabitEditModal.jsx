import HabitModal from './HabitModal.jsx'
import HabitPicture from './HabitPicture.jsx'
import { reminderDefaults } from './reminderDefaults.js'

// The "Edit habit" window for one habit (v4.2: on its own, so the Habits
// page in Trilium opens the same window as the app). `model` is useHabits();
// `withPicture` puts the picture block at the top (the app – in Trilium the
// picture is in the details panel next to it).
function HabitEditModal({ habit, model, settings, pushOnThisDevice = false, online = true, withPicture = true, onClose }) {
  const { habits, groups = [], remindersByHabit, editHabit, deleteHabit, pictures } = model
  // the picture follows the habit as it changes (not the copy taken when the window opened)
  const current = habits.find((item) => item.id === habit.id) ?? habit
  return (
    <HabitModal
      open
      title="Edit habit"
      picture={withPicture && pictures ? <HabitPicture habit={current} pictures={pictures} online={online} /> : null}
      initialName={habit.name}
      initialEmoji={habit.emoji}
      initialSubtitle={habit.subtitle}
      initialReminder={remindersByHabit.get(habit.id) ?? null}
      initialGroupId={habit.groupId}
      groups={groups}
      defaultGroupName={settings?.default_habit_group ?? 'Other'}
      {...reminderDefaults(settings, pushOnThisDevice)}
      onClose={onClose}
      onAdd={(values, reminder) => editHabit(habit.id, values, reminder)}
      onDelete={() => deleteHabit(habit.id)}
    />
  )
}

export default HabitEditModal
