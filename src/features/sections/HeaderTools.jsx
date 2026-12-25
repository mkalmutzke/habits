import { useState } from 'react'
import Icon from '../../shared/ui/Icon.jsx'
import Modal from '../../shared/ui/Modal.jsx'
import ToolButton from '../../shared/ui/ToolButton.jsx'
import { splitTools } from './sections.js'
import './sections.css'

// The icon buttons in the header (v3.6), now as a list: { id, icon, label,
// dot, tone, status }. v4.3: when they don't all fit, the last place is
// "More" – a window that lists the rest.
function HeaderTools({ tools, room, onOpen }) {
  const [showMore, setShowMore] = useState(false)
  const { shown, more } = splitTools(tools, room)

  return (
    <>
      {shown.map(({ id, ...tool }) => (
        <ToolButton key={id} {...tool} onClick={() => onOpen(id)} />
      ))}
      {more.length > 0 && <ToolButton icon="more" label="More" dot={more.some((tool) => tool.dot)} tone={more.find((tool) => tool.tone)?.tone} onClick={() => setShowMore(true)} />}
      {showMore && (
        <Modal open className="more-window" title="More" onClose={() => setShowMore(false)}>
          <ul className="more-list">
            {more.map((tool) => (
              <li key={tool.id}>
                <button
                  type="button"
                  onClick={() => {
                    setShowMore(false)
                    onOpen(tool.id)
                  }}
                >
                  <Icon name={tool.icon} />
                  {tool.label}
                  {(tool.status || tool.dot) && <span className="more-status">{tool.status ?? 'new today'}</span>}
                </button>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </>
  )
}

export default HeaderTools
