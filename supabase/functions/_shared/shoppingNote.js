// v4.1 (owner, Step 44): the shopping list as one Trilium note – Trilium's own
// checkbox list ("todo-list"), one item still to buy per line. Reading takes
// every text line as an item (a paragraph, a heading, a list item, a line
// break), ticked or not; writing makes the checkbox list Trilium shows.
// Tags are dropped by a character scanner, never by a search-and-replace
// pattern (CodeQL, Steps 40–41).

import { decodeEntities } from './triliumState.js'

// tags that end a line
const LINE_END = /^\/?(li|p|h[1-6]|div|blockquote|pre|tr|br)\b/i
// a checkbox that is ticked
const CHECKED_BOX = /^input\b(?=.*\btype\s*=\s*["']?checkbox)(?=.*\bchecked\b)/is

// The note's lines → [{ title, checked }], empty lines left out.
export function parseShoppingNote(html) {
  const source = String(html ?? '').replace(/\r?\n/g, ' ')
  const lines = []
  let text = ''
  let checked = false
  const endLine = () => {
    const title = decodeEntities(text).replace(/\s+/g, ' ').trim()
    if (title) lines.push({ title, checked })
    text = ''
    checked = false
  }
  let from = 0
  while (from < source.length) {
    const open = source.indexOf('<', from)
    text += source.slice(from, open < 0 ? source.length : open).split('>').join('')
    if (open < 0) break
    const close = source.indexOf('>', open + 1)
    if (close < 0) break // a "<" without its ">": the rest is dropped
    const tag = source.slice(open + 1, close).trim()
    if (LINE_END.test(tag)) endLine()
    else if (CHECKED_BOX.test(tag)) checked = true
    from = close + 1
  }
  endLine()
  return lines
}

const escapeHtml = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

// The items still to buy as Trilium's checkbox list, all unticked.
export function shoppingNoteHtml(titles) {
  if (!titles.length) return '<p></p>'
  const items = titles.map(
    (title) => `<li><label class="todo-list__label"><input type="checkbox" disabled="disabled"><span class="todo-list__label__description">${escapeHtml(title)}</span></label></li>`,
  )
  return `<ul class="todo-list">${items.join('')}</ul>`
}

// Two titles name the same item when they differ only in case or spaces.
export const noteKey = (title) => String(title ?? '').replace(/\s+/g, ' ').trim().toLowerCase()
