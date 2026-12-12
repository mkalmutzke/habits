import Placeholder from './Placeholder.jsx'

// Which component shows which page (see pages.js). Filled in page by page;
// a page without its own component yet shows a short placeholder.
const COMPONENTS = {}

export function pageComponent(page) {
  return COMPONENTS[page] ?? Placeholder
}
