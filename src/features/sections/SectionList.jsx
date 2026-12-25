import { useOnline } from '../../shared/data/hooks.js'
import { useDragReorder } from '../../shared/hooks/useDragReorder.js'
import Grip from '../../shared/ui/Grip.jsx'
import Icon from '../../shared/ui/Icon.jsx'
import { moveSection, SECTIONS } from './sections.js'
import './sections.css'

// Sections as one line each, to drag into another order by their handle
// (v4.3) – on the pages themselves (Arrange) and in Settings. `ids` are the
// sections listed, `renderEnd(id)` draws what stands at the end of a line.
// Every move is saved at once; also works with the keyboard.
function SectionList({ ids, update, label, renderEnd = null }) {
  const online = useOnline()
  const { containerRef, drag, announcement, gripProps, rowStyle } = useDragReorder({
    count: ids.length,
    onMove: (from, to) => update((current) => ({ section_order: moveSection(current, ids, from, to) })),
    nameOf: (index) => SECTIONS[ids[index]]?.name ?? '',
  })

  return (
    <>
      <ul ref={containerRef} className={drag ? 'section-list is-moving' : 'section-list'} aria-label={label}>
        {ids.map((id, index) => (
          <li key={id} className={drag?.from === index ? 'section-line is-lifted' : 'section-line'} style={rowStyle(index)} data-reorder-row="">
            <Grip label={`Move ${SECTIONS[id].name}`} disabled={!online || ids.length < 2} {...gripProps(index)} />
            <Icon name={SECTIONS[id].icon} className="section-line-icon" />
            <span className="section-line-name" id={`section-${id}`}>
              {SECTIONS[id].name}
            </span>
            {renderEnd?.(id)}
          </li>
        ))}
      </ul>
      <p className="visually-hidden" aria-live="polite">
        {announcement}
      </p>
    </>
  )
}

export default SectionList
