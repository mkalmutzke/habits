import { useSyncExternalStore } from 'react'

// A value outside React that components can follow (v4.3): used for the
// state of the connection, which is noticed outside any component.
export function createStore(initial) {
  let value = initial
  const listeners = new Set()
  const get = () => value
  const subscribe = (listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }
  return {
    get,
    set(next) {
      value = typeof next === 'function' ? next(value) : next
      for (const listener of [...listeners]) listener()
    },
    use: () => useSyncExternalStore(subscribe, get, get),
  }
}
