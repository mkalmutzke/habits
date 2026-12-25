import { shownSections } from './sections.js'
import SectionContent from './SectionContent.jsx'
import './sections.css'

// A page made of sections: "What's up?" (page 'today') and "Dawn". Which
// ones show as cards is each user's choice (Settings); the others are an icon
// in the header or off (v4.3 – before, each page had its own fixed list).
function SectionsPage({ page, data }) {
  const shown = shownSections(data.settings, page)
  return (
    <div className="sections-page">
      {shown.map((id) => (
        <SectionContent key={id} id={id} data={data} />
      ))}
      {shown.length === 0 && <p className="empty-note sections-empty">Every section of this page is off or an icon.</p>}
    </div>
  )
}

export default SectionsPage
