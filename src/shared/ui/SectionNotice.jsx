import { useContext } from 'react'
import { SectionNoticeContext } from './sectionNotice.js'
import './SectionNotice.css'

// The line on a card or window whose data doesn't come in (v4.3).
function SectionNotice() {
  const notice = useContext(SectionNoticeContext)
  if (!notice) return null
  return (
    <button type="button" className="notice-line" onClick={notice.onDetails}>
      <span className={`notice-dot tone-${notice.tone}`} aria-hidden="true" />
      <span className="notice-text">{notice.text}</span>
      <span className="notice-more">Details</span>
    </button>
  )
}

export default SectionNotice
