import BackLink from '../../shared/ui/BackLink.jsx'
import TaskList from '../../features/todos/TaskList.jsx'
import { historyByDay } from './history.js'

// History (v4.1): every ticked-off task by the day it was done. Ticking
// one again puts it back on its list.
function HistoryView({ todos, today, reminderText }) {
  const days = historyByDay(todos.tasks, today)
  return (
    <div className="list-page history-page">
      <BackLink href="#/lists">Lists</BackLink>
      <header className="list-header">
        <h1 className="page-title">History</h1>
      </header>
      {days.length === 0 && <p className="empty-note">{todos.loading ? 'Loading…' : 'Nothing done yet.'}</p>}
      {days.map((day) => (
        <section key={day.day} aria-labelledby={`history-${day.day}`} className="history-day">
          <h2 id={`history-${day.day}`} className="history-day-title">
            {day.label} <span className="history-count">· {day.tasks.length}</span>
          </h2>
          <TaskList tasks={day.tasks} todos={todos} today={today} listId={null} reminderText={reminderText} />
        </section>
      ))}
    </div>
  )
}

export default HistoryView
