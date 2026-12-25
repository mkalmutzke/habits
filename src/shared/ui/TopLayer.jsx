import { createPortal } from 'react-dom'
import { useTopDialog } from './topDialog.js'

// Draws its children on top of everything: inside the open window if there
// is one, else on the page itself (v4.3).
function TopLayer({ children }) {
  const dialog = useTopDialog()
  return dialog ? createPortal(children, dialog) : children
}

export default TopLayer
