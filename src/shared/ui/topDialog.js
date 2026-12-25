import { useSyncExternalStore } from 'react'

// Which window (dialog) is on top right now. While a window is open the
// browser blocks everything outside it, so messages with a button ("Undo")
// and the confetti have to be drawn inside the top window (v4.3).
let open = []
const listeners = new Set()
const changed = () => listeners.forEach((listener) => listener())

// Called by Modal when it opens; the returned function takes it off again.
export function addDialog(element) {
  open = [...open, element]
  changed()
  return () => {
    open = open.filter((item) => item !== element)
    changed()
  }
}

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// The <dialog> on top, or null when no window is open.
export const useTopDialog = () => useSyncExternalStore(subscribe, () => open.at(-1) ?? null)
