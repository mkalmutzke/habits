import { useState, useSyncExternalStore } from 'react'
import ReminderRow from '../../features/notifications/ReminderRow.jsx'
import { useReminders } from '../../features/notifications/useReminders.js'
import '../../features/notifications/notifications.css'
import { useSettings } from '../../features/settings/useSettings.js'
import ListsView from '../../features/todos/ListsView.jsx'
import ListView from '../../features/todos/ListView.jsx'
import TaskDetail from '../../features/todos/TaskDetail.jsx'
import '../../features/settings/settings.css'
import '../../features/todos/todos.css'
import { useTodos } from '../../features/todos/useTodos.js'
import { parseRoute } from '../../shared/hooks/useRoute.js'
import { useToday } from '../../shared/hooks/useToday.js'
import HistoryView from './HistoryView.jsx'
import './todosPage.css'

function subscribe(onChange) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

// What the address (#/…) asks for: the middle column (a list or History)
// and the task on the right. #/task/<id> leaves the middle as it was.
export function todoColumns(hash) {
  if (/^#\/history\b/.test(hash)) return { middle: { kind: 'history' }, taskId: null, source: null }
  const route = parseRoute(hash)
  if (route.view === 'list') return { middle: { kind: 'list', id: route.id }, taskId: null, source: null }
  if (route.view === 'task') return { middle: null, taskId: route.id, source: route.query.source }
  return { middle: null, taskId: null, source: null }
}

// The To-Do page in Trilium (v4.1, design "To-Do desktop"): the app's lists on
// the left, the open list or History in the middle, the task's details on the
// right – the same parts and the same database as the app. Reminders are set
// here too; push for a device is switched on in the app.
function TodosPage({ user }) {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => '')
  const { middle: asked, taskId, source } = todoColumns(hash)
  const [middle, setMiddle] = useState({ kind: 'list', id: 'all' })
  if (asked && (asked.kind !== middle.kind || asked.id !== middle.id)) setMiddle(asked)

  const today = useToday()
  const todos = useTodos(user.id, today)
  const reminders = useReminders(user.id)
  const { settings } = useSettings(user.id)

  return (
    <div className="todos-desk">
      <nav className="todos-col todos-lists" aria-label="Lists">
        <a className={middle.kind === 'history' ? 'button-outline history-link active' : 'button-outline history-link'} href="#/history">
          History
        </a>
        <ListsView todos={todos} today={today} />
      </nav>
      <section className="todos-col todos-middle" aria-label={middle.kind === 'history' ? 'History' : 'Tasks'}>
        {middle.kind === 'history' ? (
          <HistoryView todos={todos} today={today} reminderText={reminders.reminderText} />
        ) : (
          <ListView listId={middle.id} todos={todos} today={today} reminderText={reminders.reminderText} showDeleted={settings.show_deleted_tasks} />
        )}
      </section>
      <section className="todos-col todos-detail" aria-label="Task details">
        {taskId ? (
          <TaskDetail
            taskId={taskId}
            source={source ?? (middle.kind === 'list' ? middle.id : 'all')}
            todos={todos}
            today={today}
            reminder={
              <ReminderRow
                task={todos.tasks.find((task) => task.id === taskId) ?? { id: taskId, completed_at: null }}
                reminder={reminders.byTask.get(taskId)}
                settings={settings}
                pushOnThisDevice={false}
                onSet={reminders.setReminder}
                onRemove={reminders.removeReminder}
              />
            }
          />
        ) : (
          <p className="empty-note todos-pick">Pick a task to see its details.</p>
        )}
      </section>
    </div>
  )
}

export default TodosPage
