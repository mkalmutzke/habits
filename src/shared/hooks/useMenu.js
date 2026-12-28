import { useEffect, useRef, useState } from 'react'

// A small menu behind a button: a tap outside or Esc closes it, the arrow keys
// move through it, and the current choice gets the focus when it opens.
// Returns { open, setOpen, close, rootRef, buttonRef, onKeyDown }.
export function useMenu(itemSelector) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const buttonRef = useRef(null)

  useEffect(() => {
    if (!open) return
    rootRef.current?.querySelector('[aria-current="true"]')?.focus()
    function outside(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  function close() {
    setOpen(false)
    buttonRef.current?.focus()
  }

  function onKeyDown(event) {
    if (!open) return
    if (event.key === 'Escape') {
      event.stopPropagation()
      close()
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const items = [...rootRef.current.querySelectorAll(itemSelector)]
      const index = items.indexOf(document.activeElement)
      items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
    }
  }

  return { open, setOpen, close, rootRef, buttonRef, onKeyDown }
}
