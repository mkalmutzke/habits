import { useEffect, useState } from 'react'
import { useOnline } from '../../shared/data/hooks.js'
import { useSectionOpen } from '../../shared/hooks/useSectionOpen.js'
import CollapsibleSection from '../../shared/ui/CollapsibleSection.jsx'
import Confetti from '../../shared/ui/Confetti.jsx'
import Icon from '../../shared/ui/Icon.jsx'
import { hapticCelebrate, hapticLight, hapticSuccess } from '../../shared/utils/haptics.js'
import EmptyState from './EmptyState.jsx'
import { groupHabits, isMarked, nextStatus } from './habitData.js'
import HabitGroups from './HabitGroups.jsx'
import HabitModal from './HabitModal.jsx'
import HabitPicture from './HabitPicture.jsx'
import HabitMonthWindow from './HabitMonthWindow.jsx'
import HabitWeekGrid from './HabitWeekGrid.jsx'
import { MILESTONES, getStreak } from './streak.js'
import { defaultChannels } from '../notifications/reminderTime.js'

const CONFETTI_MS = 1600

// The habit section (design v3 §2.2; v3.1–v3.4 also on Week, `page` tells
// them apart; since v3.5 only on What's up?): a foldable card (v3.3: tap the whole header) with
// "x of y today" and a small ＋; unfolded it shows the habit grid. Folded at
// every app start (owner, v3.1); open or folded is remembered per page for
// the visit. Without any habits it shows the welcome card instead.
// v3.6 (owner): with habit groups, the habits are shown in groups; an icon
// next to ＋ (only while the card is open) switches to one list of all
// habits. Every app start begins with the groups, like the IBKR eye.
function HabitSection({ page, habits: model, today, settings, pushOnThisDevice }) {
  const online = useOnline()
  const { habits, groups = [], remindersByHabit, addHabit, editHabit, deleteHabit, moveHabit, cycleDay, pictures, loading } = model
  // v3.8: breaks per habit and month (Settings; empty = no limit)
  const breakLimit = settings?.habit_break_limit ?? null
  // a new reminder starts at the default time with the channels that are on
  const reminderDefaults = {
    defaultTime: settings?.default_remind_time ?? '09:00',
    defaultChannels: defaultChannels(settings ?? { inapp_on: true }, pushOnThisDevice),
    pushOnThisDevice,
  }
  const section = useSectionOpen(`habits-${page}`)
  const [open, setOpen] = section
  const [showGroups, setShowGroups] = useSectionOpen('habits-in-groups', true)
  const defaultGroupName = settings?.default_habit_group ?? 'Other'
  const hasGroups = groups.length > 0
  const groupProps = { groups, defaultGroupName }
  // what the add dialog starts with, plus a counter that gives it a fresh `key` per opening
  const [adding, setAdding] = useState(null)
  const [editing, setEditing] = useState(null)
  const [confetti, setConfetti] = useState(null)
  // v3.8: the month overview window
  const [showMonths, setShowMonths] = useState(false)
  const doneToday = habits.filter((habit) => habit.completions.includes(today)).length
  // v3.8: a break counts as looked after in "x of y today"
  const markedToday = habits.filter((habit) => isMarked(habit, today)).length
  const breaksToday = markedToday - doneToday

  useEffect(() => {
    if (!confetti) return
    const timer = setTimeout(() => setConfetti(null), CONFETTI_MS)
    return () => clearTimeout(timer)
  }, [confetti])

  function openAdd(preset = {}) {
    setAdding((previous) => ({ ...preset, count: (previous?.count ?? 0) + 1 }))
  }

  function fireConfetti(options) {
    setConfetti((previous) => ({ ...options, id: (previous?.id ?? 0) + 1 }))
  }

  // Ticking keeps the v2 celebrations: haptics, big confetti for a milestone
  // (7, 30, 100 days), a small one for the first habit ticked today.
  // v3.8: a tap moves the day on (nothing → done → break → nothing); only
  // "done" celebrates, a break or clearing gets the light tick.
  function handleToggle(habit, day, origin) {
    if (nextStatus(habit, day, breakLimit) !== 'done') {
      hapticLight()
    } else {
      const newStreak = getStreak([...habit.completions, day], today, habit.breaks)
      if (MILESTONES.includes(newStreak) && !MILESTONES.includes(getStreak(habit.completions, today, habit.breaks))) {
        hapticCelebrate()
        fireConfetti({ ...origin, count: 70, spread: 260 })
      } else {
        hapticSuccess()
        if (day === today && doneToday === 0) fireConfetti(origin)
      }
    }
    cycleDay(habit.id, day, breakLimit)
  }

  return (
    <>
      <CollapsibleSection
        state={section}
        className="habit-section"
        title="Habits"
        summary={habits.length === 0 ? 'none yet' : `${markedToday} of ${habits.length} today${breaksToday > 0 ? ` · ${breaksToday} on a break` : ''}`}
        alwaysOpen={habits.length === 0}
        actions={
          <>
            {/* v3.8 (owner): this month and last month, from the calendar icon */}
            {habits.length > 0 && (
              <button type="button" className="section-icon-button" aria-label="Habit months" onClick={() => setShowMonths(true)}>
                <Icon name="calendar" />
              </button>
            )}
            {open && hasGroups && habits.length > 0 && (
              <button
                type="button"
                className="section-icon-button"
                aria-label="Show in groups"
                aria-pressed={showGroups}
                onClick={() => setShowGroups(!showGroups)}
              >
                <Icon name={showGroups ? 'groups' : 'list'} />
              </button>
            )}
            <button type="button" className="section-icon-button add" aria-label="Add a habit" onClick={() => openAdd()} disabled={!online}>
              <Icon name="plus" />
            </button>
          </>
        }
      >
        {loading && habits.length === 0 ? (
          <p className="loading-line" aria-busy="true">
            Loading your habits…
          </p>
        ) : habits.length === 0 ? (
          <EmptyState onAdd={openAdd} />
        ) : hasGroups && showGroups ? (
          <HabitGroups
            groups={groupHabits(habits, groups, defaultGroupName, today)}
            today={today}
            onToggle={handleToggle}
            onEdit={setEditing}
            onMove={moveHabit}
            breakLimit={breakLimit}
            disabled={!online}
          />
        ) : (
          <HabitWeekGrid habits={habits} today={today} onToggle={handleToggle} onEdit={setEditing} onMove={moveHabit} breakLimit={breakLimit} disabled={!online} />
        )}
      </CollapsibleSection>

      {confetti && (
        <Confetti key={`confetti-${confetti.id}`} x={confetti.x} y={confetti.y} count={confetti.count} spread={confetti.spread} />
      )}

      {showMonths && (
        <HabitMonthWindow habits={habits} groups={groups} defaultGroupName={defaultGroupName} today={today} onClose={() => setShowMonths(false)} />
      )}

      {adding && (
        <HabitModal
          key={`add-${adding.count}`}
          open
          onClose={() => setAdding(null)}
          onAdd={(values, reminder) => {
            addHabit(values, reminder)
            setOpen(true)
          }}
          initialName={adding.name}
          initialEmoji={adding.emoji}
          {...groupProps}
          {...reminderDefaults}
        />
      )}

      {editing && (
        <HabitModal
          key={`edit-${editing.id}`}
          open
          title="Edit habit"
          // v4.2: the picture follows the habit as it changes (not the copy taken when the window opened)
          picture={pictures && <HabitPicture habit={habits.find((habit) => habit.id === editing.id) ?? editing} pictures={pictures} online={online} />}
          initialName={editing.name}
          initialEmoji={editing.emoji}
          initialSubtitle={editing.subtitle}
          initialReminder={remindersByHabit.get(editing.id) ?? null}
          initialGroupId={editing.groupId}
          {...groupProps}
          {...reminderDefaults}
          onClose={() => setEditing(null)}
          onAdd={(values, reminder) => editHabit(editing.id, values, reminder)}
          onDelete={() => deleteHabit(editing.id)}
        />
      )}
    </>
  )
}

export default HabitSection
