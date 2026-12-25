import { useOnline } from '../../shared/data/hooks.js'
import SectionList from '../sections/SectionList.jsx'
import { DISPLAY_CHOICES, pageSections, SECTIONS, sectionDisplay, serverShown } from '../sections/sections.js'
import SwitchRow from './SwitchRow.jsx'

const PAGES = [
  { id: 'today', name: 'What’s up?' },
  { id: 'dawn', name: 'Dawn' },
]

// Settings → Sections and order (v3.8, owner; called Modules until v4.3):
// every user decides what the app shows.
// v4.3 (owner): every section can be off, an icon in the header that opens
// its window, or a card on its page – before, only Garmin had the choice –
// and can be dragged into another order.
function SectionSettings({ settings, update }) {
  const online = useOnline()
  const server = serverShown(settings)

  return (
    <>
      {PAGES.map((page) => (
        <section key={page.id} className="settings-section" aria-label={page.name}>
          <h2 className="section-label">{page.name}</h2>
          <div className="settings-card">
            <SectionList
              ids={pageSections(page.id, settings)}
              update={update}
              label={`Sections of ${page.name}`}
              renderEnd={(id) => <DisplayChoice id={id} settings={settings} update={update} disabled={!online} />}
            />
          </div>
        </section>
      ))}
      <section className="settings-section" aria-label="Header only">
        <h2 className="section-label">Header only</h2>
        <div className="settings-card">
          <SwitchRow
            label="Server health"
            hint={server ? 'An icon at the top; its dot shows how your servers are doing' : 'Hidden'}
            on={server}
            onToggle={() => update({ server_display: server ? 'off' : 'icon' })}
            disabled={!online}
          />
        </div>
      </section>
      <p className="settings-hint">
        Section is a card on the page. Icon is a button at the top that opens the same content in a window. Off hides it; its data and reminders keep running.
      </p>
    </>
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

export default SectionSettings
