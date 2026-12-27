// The bookmarks file every browser can import (the old Netscape format, v4.4).
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const escape = (text) => text.replace(/[&<>"']/g, (char) => ESCAPES[char])
const NAMES = { bar: 'Bookmarks bar', other: 'Other bookmarks', mobile: 'Mobile bookmarks' }

// bookmarks: [{ id, parent, kind, title, url }] in order; reading: [{ url, title }]
export function bookmarksFile({ bookmarks, reading = [] }) {
  const places = new Map()
  for (const item of bookmarks) places.set(item.parent, [...(places.get(item.parent) ?? []), item])
  const folder = (title, content, indent, attributes = '') => `${indent}<DT><H3${attributes}>${escape(title)}</H3>\n${indent}<DL><p>\n${content}${indent}</DL><p>\n`
  const link = ({ title, url }, indent) => `${indent}<DT><A HREF="${escape(url)}">${escape(title || url)}</A>\n`
  const contents = (place, indent) =>
    (places.get(place) ?? []).map((item) => (item.kind === 'folder' ? folder(item.title, contents(item.id, `${indent}    `), indent) : link(item, indent))).join('')

  const areas = Object.keys(NAMES)
    .filter((area) => places.has(area))
    .map((area) => folder(NAMES[area], contents(area, '        '), '    ', area === 'bar' ? ' PERSONAL_TOOLBAR_FOLDER="true"' : ''))
  const list = reading.length ? folder('Reading list', reading.map((page) => link(page, '        ')).join(''), '    ') : ''
  return `<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>Bookmarks</TITLE>\n<H1>Bookmarks</H1>\n<DL><p>\n${areas.join('')}${list}</DL><p>\n`
}
