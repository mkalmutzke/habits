import { useOnline } from '../../shared/data/hooks.js'
import SectionList from '../sections/SectionList.jsx'
import { DISPLAY_CHOICES, pageSections, SECTIONS, sectionDisplay, serverShown } from '../sections/sections.js'
import SettingsSection from './SettingsSection.jsx'
import SwitchRow from './SwitchRow.jsx'

const PAGES = [
  { id: 'today', name: 'What’s up?' },
  { id: 'dawn', name: 'Dawn' },
]

// Settings → Modules (v3.8, owner): every user decides what the app shows.
// v4.3 (owner): every section can be off, an icon in the header that opens
// its window, or a card on its page – before, only Garmin had the choice –
// and can be dragged into another order.
function ModuleSettings({ settings, update }) {
  const online = useOnline()
  const server = serverShown(settings)
  const ids = Object.keys(SECTIONS)
  const shown = ids.filter((id) => sectionDisplay(settings, id) !== 'off').length

  return (
    <SettingsSection id="modules" title="Modules" summary={`${shown} of ${ids.length} shown`}>
      {PAGES.map((page) => (
        <div key={page.id} className="settings-card">
          <h3 className="settings-row-label">{page.name}</h3>
          <SectionList
            ids={pageSections(page.id, settings)}
            update={update}
            label={`Sections of ${page.name}`}
            renderEnd={(id) => <DisplayChoice id={id} settings={settings} update={update} disabled={!online} />}
          />
        </div>
      ))}
      <p className="settings-hint">
        Section is a card on the page. Icon is a button at the top that opens the same content in a window. Off hides it; its data and reminders keep running.
      </p>
      <div className="settings-card">
        <SwitchRow
          label="Server health"
          hint={server ? 'Icon in the header · servers under Settings → Servers' : 'Hidden'}
          on={server}
          onToggle={() => update({ server_display: server ? 'off' : 'icon' })}
          disabled={!online}
        />
      </div>
    </SettingsSection>
  )
}

function DisplayChoice({ id, settings, update, disabled }) {
  const { column } = SECTIONS[id]
  if (!column) return <span className="section-fixed">always a section</span>
  const display = sectionDisplay(settings, id)
  return (
    <div className="module-choice" role="group" aria-labelledby={`section-${id}`}>
      {DISPLAY_CHOICES.map((choice) => (
        <button key={choice.id} type="button" aria-pressed={display === choice.id} onClick={() => update({ [column]: choice.id })} disabled={disabled}>
          {choice.label}
        </button>
      ))}
    </div>
  )
}

export default ModuleSettings
