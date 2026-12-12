import { cleanTitle } from '../../features/shopping/shopping.js'

// Pasting a list (v4.1, Shopping page in Trilium): one item per line, blank
// lines left out, at most 50 at once – a whole note pasted by mistake stays
// a small mistake.
export const MAX_PASTED = 50

export function pastedItems(text) {
  return text
    .split(/\r?\n/)
    .map(cleanTitle)
    .filter(Boolean)
    .slice(0, MAX_PASTED)
}
