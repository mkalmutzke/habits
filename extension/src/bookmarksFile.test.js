import { describe, expect, it } from 'vitest'
import { bookmarksFile } from './bookmarksFile.js'

describe('bookmarksFile', () => {
  it('writes folders, links and the reading list; special characters can’t break out', () => {
    const text = bookmarksFile({
      bookmarks: [
        { id: 'f', parent: 'bar', kind: 'folder', title: 'A & B', url: null },
        { id: 'l', parent: 'f', kind: 'link', title: '<script>"x"', url: 'https://a.example/?a=1&b="2"' },
      ],
      reading: [{ url: 'https://r.example/', title: '' }],
    })
    expect(text.startsWith('<!DOCTYPE NETSCAPE-Bookmark-file-1>')).toBe(true)
    expect(text).toContain('PERSONAL_TOOLBAR_FOLDER="true">Bookmarks bar</H3>')
    expect(text).toContain('<H3>A &amp; B</H3>')
    expect(text).toContain('<A HREF="https://a.example/?a=1&amp;b=&quot;2&quot;">&lt;script&gt;&quot;x&quot;</A>')
    expect(text).toContain('<A HREF="https://r.example/">https://r.example/</A>')
    expect(text.match(/<DL><p>/g)).toHaveLength(text.match(/<\/DL><p>/g).length)
    expect(text).not.toContain('Other bookmarks')
  })
})
