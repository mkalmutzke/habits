// trilium-sync (v4.0, part 3): one item (group, list, task, step) in a form
// both sides can be compared in. The same shape comes from what the app
// wants written (a node of desiredTree) and from what is in Trilium (a note),
// and is stored after each sync as the "base": what both sides agreed on.
// A field that differs from the base was changed on that side.
//
//   group: title, parent                 list: title, parent, color
//   task:  title, parent, text, due, important, repeat
//   step:  title, parent, done
// parent is a node key ("list:<id>", "done:<list id>", "nolist", …): for a
// task it says both its list and whether it is ticked off. `pos` (the order
// written last time) is kept too, but compared separately.

import { repeatLabel } from './triliumTree.js'

export const FIELDS = {
  group: ['title', 'parent'],
  list: ['title', 'parent', 'color'],
  task: ['title', 'parent', 'text', 'due', 'important', 'repeat'],
  step: ['title', 'parent', 'done'],
}
export const ITEM_KINDS = Object.keys(FIELDS)

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" }

// Trilium text (HTML) as plain lines – the inverse of notesToHtml: one line
// per paragraph, list item or line break; formatting is dropped.
export function htmlToText(html) {
  if (!html) return ''
  // a "<" typed as text arrives as "&lt;" and is decoded only after the tags are gone
  const text = decodeEntities(stripTags(String(html).replace(/\r?\n/g, '')))
  return normalizeText(text.endsWith('\n') ? text.slice(0, -1) : text)
}

// "&amp;", "&#39;", "&#x263A;" … → the characters (v4.1: also for the shopping note).
export function decodeEntities(text) {
  return String(text).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (match, name) => {
    if (name[0] === '#') {
      const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10)
      return Number.isFinite(code) && code <= 0x10ffff ? String.fromCodePoint(code) : match
    }
    return ENTITIES[name.toLowerCase()] ?? match
  })
}

const LINE_END = /^(br\b|\/(p|li|h[1-6]|div|blockquote|pre|tr)\b)/i

// Drops every tag in one pass, character by character (no regex that a
// broken tag could slip through): a <br> or the end of a paragraph, list
// item, … becomes a line break; a "<" without its ">" drops the rest, and a
// stray ">" is dropped too.
function stripTags(html) {
  let text = ''
  let from = 0
  while (from < html.length) {
    const open = html.indexOf('<', from)
    const chunk = html.slice(from, open < 0 ? html.length : open)
    text += chunk.split('>').join('')
    if (open < 0) break
    const close = html.indexOf('>', open + 1)
    if (close < 0) break
    if (LINE_END.test(html.slice(open + 1, close).trim())) text += '\n'
    from = close + 1
  }
  return text
}

// The app's notes the way they survive a trip through Trilium.
export function normalizeText(text) {
  if (!text) return ''
  return String(text)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => (line.trim() ? line.replace(/ /g, ' ') : ''))
    .join('\n')
}

const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const FREQS = ['daily', 'weekly', 'monthly', 'yearly']

// "weekly/2/mon,thu" → { freq: 'weekly', interval: 2, weekdays: [0, 3] }; null when unusable.
export function parseRepeat(label) {
  if (typeof label !== 'string') return null
  const [freq, rawInterval = '1', rawDays = ''] = label.trim().toLowerCase().split('/')
  const interval = Number(rawInterval)
  if (!FREQS.includes(freq) || !Number.isInteger(interval) || interval < 1 || interval > 365) return null
  const rule = { freq, interval }
  if (freq === 'weekly' && rawDays) {
    const days = rawDays.split(',').map((day) => WEEKDAYS.indexOf(day.trim()))
    if (days.some((day) => day < 0)) return null
    rule.weekdays = [...new Set(days)].sort()
  }
  return rule
}

const COLORS = ['amber', 'teal', 'green', 'coral', 'violet', 'blue']
const DATE = /^\d{4}-\d{2}-\d{2}$/
const validDate = (value) => (typeof value === 'string' && DATE.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) ? value : null)

function fromLabels(kind, labels, text) {
  if (kind === 'list') return { color: COLORS.includes(labels.color) ? labels.color : null }
  if (kind === 'task') {
    const repeat = parseRepeat(labels.repeat)
    return { text: normalizeText(text), due: validDate(labels.due), important: 'important' in labels, repeat: repeatLabel(repeat) }
  }
  if (kind === 'step') return { done: 'done' in labels }
  return {}
}

// From a node of desiredTree (what the app wants in Trilium).
export function stateOfNode(node) {
  if (!FIELDS[node.kind]) return null
  return { title: node.title, parent: node.parentKey, pos: node.position, ...fromLabels(node.kind, node.labels, htmlToText(node.content ?? '')) }
}

// The labels the note has itself (not inherited), first value of each name.
export function ownLabels(note) {
  const labels = {}
  for (const attribute of note.attributes ?? []) {
    if (attribute.type !== 'label' || attribute.noteId !== note.noteId || attribute.name in labels) continue
    labels[attribute.name] = attribute.value ?? ''
  }
  return labels
}

// From a note in Trilium; `text` is its content as plain text (tasks only).
export function stateOfNote(kind, note, parentKey, text = '') {
  return { title: note.title, parent: parentKey, ...fromLabels(kind, ownLabels(note), text) }
}

// Fields (not the order) in which two states differ.
export function changedFields(kind, a, b) {
  return FIELDS[kind].filter((field) => (a?.[field] ?? null) !== (b?.[field] ?? null))
}

// Trilium's "2026-12-07 10:53:55.772Z" → milliseconds (0 when unknown).
export function triliumTime(value) {
  const ms = typeof value === 'string' ? Date.parse(value.replace(' ', 'T')) : NaN
  return Number.isFinite(ms) ? ms : 0
}
