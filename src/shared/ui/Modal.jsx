import { useEffect, useId, useRef } from 'react'
import { addDialog } from './topDialog.js'
import './Modal.css'

// A modal built on the browser's native <dialog>: it dims the page, keeps
// keyboard focus inside and closes on Esc without extra code (no UI libraries).
// Clicking the dimmed area outside the box also closes it.
// Pass `onSubmit` to make the body a <form> (Enter submits), `wide` for more room.
// v3.6: `headerActions` sit next to ✕ (e.g. Refresh in the Garmin window),
// `subtitle` is a small line under the title.
function Modal({ open, onClose, title, subtitle, headerActions, initialFocusRef, onSubmit, wide = false, className = '', children }) {
  const dialogRef = useRef(null)
  const titleId = useId()
  const Body = onSubmit ? 'form' : 'div'

  useEffect(() => {
    const dialog = dialogRef.current
    if (open && !dialog.open) {
      dialog.showModal()
      initialFocusRef?.current?.focus()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open, initialFocusRef])

  // v4.3: messages show inside the window on top (TopLayer)
  useEffect(() => (open ? addDialog(dialogRef.current) : undefined), [open])

  function handleDialogClick(event) {
    if (event.target === dialogRef.current) onClose()
  }

  return (
    <dialog
      ref={dialogRef}
      className={`${wide ? 'modal modal-wide' : 'modal'} ${className}`.trim()}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={handleDialogClick}
    >
      <Body className="modal-body" onSubmit={onSubmit}>
        <header className="modal-header">
          <div className="modal-title">
            <h2 id={titleId}>{title}</h2>
            {subtitle && <p className="modal-subtitle">{subtitle}</p>}
          </div>
          {headerActions}
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            ✕
          </button>
        </header>
        {children}
      </Body>
    </dialog>
  )
}

export default Modal
