import { useMenu } from '../../shared/hooks/useMenu.js'
import Icon from '../../shared/ui/Icon.jsx'
import { LISTS_VIEWS } from './listsViews.js'
import './links.css'

// The dropdown next to the title "Lists" (v4.4, owner): changes the whole page.
function ListsSwitcher({ value, onChange }) {
  const { open, setOpen, close, rootRef, buttonRef, onKeyDown } = useMenu('.lists-switcher-menu button')
  const current = LISTS_VIEWS.find((view) => view.id === value)

  return (
    <div ref={rootRef} className="lists-switcher" onKeyDown={onKeyDown}>
      <button ref={buttonRef} type="button" className="lists-switcher-button" aria-expanded={open} aria-controls="lists-menu" aria-label={`Show: ${current.name}`} onClick={() => setOpen(!open)}>
        {current.name}
        <Icon name="chevronDown" />
      </button>
      {open && (
        <ul id="lists-menu" className="lists-switcher-menu" aria-label="Show">
          {LISTS_VIEWS.map((view) => (
            <li key={view.id}>
              <button
                type="button"
                aria-current={view.id === value}
                onClick={() => {
                  onChange(view.id)
                  close()
                }}
              >
                <Icon name={view.icon} />
                {view.name}
                {view.id === value && <Icon name="check" className="chosen" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default ListsSwitcher
