import widgets from '../../../trilium-widget/widgets.json'

// v4.1: Settings → Trilium widgets. The package and the allowed Trilium
// address come from the same file the package is built from.
export const PACKAGE_URL = '/trilium/habits-trilium-widgets.zip'
export const PACKAGE_NAME = 'habits-trilium-widgets.zip'
export const TRILIUM_HOST = new URL(widgets.triliumOrigin).host
export const FOLDER_TITLE = widgets.folder.title
export const NOTE_TITLES = widgets.notes.map((note) => note.title)
export const SOURCE_URL = 'https://github.com/mkalmutzke/habits/tree/main/trilium-widget'

// The status line: when a Trilium page last opened while switched on.
export function lastUsedText(lastSeen, now) {
  if (!lastSeen) return 'Not used from Trilium yet'
  const minutes = Math.floor((now - new Date(lastSeen)) / 60_000)
  let ago
  if (minutes < 1) ago = 'just now'
  else if (minutes < 60) ago = `${minutes} min ago`
  else if (minutes < 24 * 60) ago = `${Math.floor(minutes / 60)} h ago`
  else {
    const days = Math.floor(minutes / (24 * 60))
    ago = days === 1 ? 'yesterday' : `${days} days ago`
  }
  return `Connected · last used from Trilium ${ago}`
}

// "To-Do and Shopping", "A, B and C"
export function joinTitles(titles) {
  return titles.length < 2 ? titles.join('') : `${titles.slice(0, -1).join(', ')} and ${titles.at(-1)}`
}
