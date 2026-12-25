import { useSyncExternalStore } from 'react'

// Is there room for two panes next to each other (v4.3, Settings on a
// computer)? Follows the window while it is resized.
const query = () => window.matchMedia?.('(min-width: 900px)')

function subscribe(onChange) {
  const media = query()
  media?.addEventListener('change', onChange)
  return () => media?.removeEventListener('change', onChange)
}

export const useWideScreen = () => useSyncExternalStore(subscribe, () => query()?.matches ?? false, () => false)
