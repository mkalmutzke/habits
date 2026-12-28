import { useCallback, useEffect, useState } from 'react'

// Asks the background script to do something (background.js, ACTIONS).
export async function ask(action, values = {}) {
  const answer = await chrome.runtime.sendMessage({ action, ...values })
  if (answer?.error) throw new Error(answer.error)
  return answer?.result
}

// The state of the extension, always current: { state, reload }.
export function useExtension() {
  const [state, setState] = useState(null)
  const reload = useCallback(() => ask('state').then(setState, () => {}), [])
  useEffect(() => {
    reload()
    ask('opened').catch(() => {})
    chrome.storage.onChanged.addListener(reload)
    // Brave Sync can be switched off in another tab at any time
    const timer = setInterval(reload, 3000)
    return () => {
      chrome.storage.onChanged.removeListener(reload)
      clearInterval(timer)
    }
  }, [reload])
  return { state, reload }
}

// run(task): { busy, error } while something is being done.
export function useTask() {
  const [task, setTask] = useState({ busy: false, error: null })
  const run = useCallback(async (work) => {
    setTask({ busy: true, error: null })
    try {
      const result = await work()
      setTask({ busy: false, error: null })
      return result
    } catch (error) {
      setTask({ busy: false, error: error.message })
      return undefined
    }
  }, [])
  return { ...task, run }
}

// "1 bookmark", "3 bookmarks"
export const count = (number, one) => `${number} ${one}${number === 1 ? '' : 's'}`

// A file in the Downloads folder.
export function download(text, name) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/html' }))
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}
export const fileName = (what) => `${what}-${new Date().toLocaleDateString('sv-SE')}.html`
