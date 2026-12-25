import { useOnline } from '../../shared/data/hooks.js'
import SwitchRow from './SwitchRow.jsx'

// Settings → To-dos.
function TodoSettings({ settings, update }) {
  const online = useOnline()
  return (
    <div className="settings-card">
      <SwitchRow
        label="Show deleted tasks"
        hint="Greyed out under “Deleted”, with Restore. Removed for good after 10 days."
        on={settings.show_deleted_tasks}
        onToggle={() => update({ show_deleted_tasks: !settings.show_deleted_tasks })}
        disabled={!online}
      />
    </div>
  )
}

export default TodoSettings
