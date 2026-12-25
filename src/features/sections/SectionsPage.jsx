import Icon from '../../shared/ui/Icon.jsx'
import { shownSections } from './sections.js'
import SectionContent from './SectionContent.jsx'
import SectionList from './SectionList.jsx'
import './sections.css'

// A page made of sections: "What's up?" (page 'today') and "Dawn". Which
// ones show as cards, and in which order, is each user's choice; the others
// are an icon in the header or off (v4.3 – before, each page had its own
// fixed list). `arranging`: the cards are folded to one line each, to drag.
function SectionsPage({ page, data, update, arranging, onArrange }) {
  const shown = shownSections(data.settings, page)

  if (arranging) {
    return (
      <div className="sections-arrange">
        <p className="settings-hint">Drag a section by its handle. The new order is saved at once, for all your devices.</p>
        <SectionList ids={shown} update={update} label="Sections of this page" />
        <a className="button-outline sections-more" href="#/settings/sections">
          Show or hide sections
        </a>
      </div>
    )
  }

  return (
    <div className="sections-page">
      {shown.map((id) => (
        <SectionContent key={id} id={id} data={data} />
      ))}
      {shown.length === 0 && <p className="empty-note sections-empty">Every section of this page is off or an icon.</p>}
      <button type="button" className="text-button sections-arrange-button" onClick={onArrange}>
        <Icon name="arrange" />
        Arrange sections
      </button>
    </div>
  )
}

export default SectionsPage
