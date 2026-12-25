import { useState } from 'react'
import Icon from '../../shared/ui/Icon.jsx'
import '../../shared/ui/SectionNotice.css'
import { searchSettings, SETTINGS_PAGES } from './settingsPages.js'

// The start page of Settings (v4.3, owner): a search field and one row per
// topic with its state. `current`: the page open next to it (computer).
// `problem`: { text, onOpen } while something is broken.
function SettingsMenu({ states, current, problem = null }) {
  const [query, setQuery] = useState('')
  const groups = searchSettings(query)

  return (
    <nav className="settings-menu" aria-label="Settings">
      <label className="settings-search">
        <Icon name="search" size={18} outline />
        <input type="search" className="input" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a setting" aria-label="Find a setting" />
      </label>
      {problem && (
        <button type="button" className="notice-line settings-problem" onClick={problem.onOpen}>
          <span className="notice-dot tone-down" aria-hidden="true" />
          <span className="notice-text">{problem.text}</span>
          <Icon name="chevronRight" size={16} outline />
        </button>
      )}
      {groups.map((group) => (
        <section key={group.name} className="settings-section" aria-label={group.name}>
          <h2 className="section-label">{group.name}</h2>
          <ul className="settings-card settings-rows">
            {group.pages.map((id) => (
              <li key={id}>
                <a className="settings-nav-row" href={`#/settings/${id}`} aria-current={id === current ? 'page' : undefined}>
                  <Icon name={SETTINGS_PAGES[id].icon} size={22} outline />
                  <span className="settings-row-text">
                    <span className="settings-row-label">{SETTINGS_PAGES[id].name}</span>
                    <span className={states[id].problem ? 'settings-state is-problem' : 'settings-state'}>{states[id].text}</span>
                  </span>
                  <Icon name="chevronRight" size={16} outline />
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="settings-hint" role="status">
        {groups.length === 0 && 'No setting with that name.'}
      </p>
    </nav>
  )
}

export default SettingsMenu
