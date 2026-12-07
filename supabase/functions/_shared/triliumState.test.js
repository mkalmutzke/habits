import { describe, expect, it } from 'vitest'
import { htmlToText, normalizeText, parseRepeat, stateOfNode } from './triliumState.js'
import { desiredTree, notesToHtml, repeatLabel } from './triliumTree.js'
import { sampleData } from './triliumFixtures.js'

// v4.0, part 3: comparing the app's items with Trilium's notes.
describe('triliumState', () => {
  it('reads Trilium text as plain lines, the inverse of notesToHtml', () => {
    for (const text of ['', 'one line', 'Ask for <price> & date\nsecond line', 'a\n\nb', 'end with a break\n']) {
      expect(htmlToText(notesToHtml(text))).toBe(text)
    }
    expect(htmlToText('<p>New <strong>bold</strong>&nbsp;text</p><ul><li>one</li><li>two</li></ul>')).toBe('New bold text\none\ntwo')
    expect(htmlToText('<p>line<br>break &#39;x&#39; &#x263A;</p>')).toBe("line\nbreak 'x' ☺")
    expect(normalizeText('a\r\n  \r\nb')).toBe('a\n\nb')
    // no tag pieces survive, however broken the HTML is
    for (const html of ['<<script>script>alert(1)</script>', '<scr<b>ipt>x', '<p>open <script', 'a > b']) expect(htmlToText(html)).not.toMatch(/[<>]/)
  })

  it('reads repeat labels back into rules', () => {
    expect(parseRepeat('weekly/2/thu,mon')).toEqual({ freq: 'weekly', interval: 2, weekdays: [0, 3] })
    expect(parseRepeat('Monthly')).toEqual({ freq: 'monthly', interval: 1 })
    for (const bad of ['', 'hourly', 'weekly/0', 'weekly/1/xyz', 'daily/400', null]) expect(parseRepeat(bad)).toBeNull()
    expect(repeatLabel(parseRepeat('weekly/1/sun,mon'))).toBe('weekly/1/mon,sun')
  })

  it('gives each node the state the merge compares', () => {
    const t1 = desiredTree(sampleData()).find((node) => node.key === 'task:t1')
    expect(stateOfNode(t1)).toEqual({ title: 'Call supplier', parent: 'list:l1', pos: 10, text: 'Ask for <price> & date\nsecond line', due: '2026-12-10', important: true, repeat: 'weekly/2/mon,thu' })
    expect(stateOfNode(desiredTree(sampleData()).find((node) => node.key === 'ungrouped'))).toBeNull()
  })
})
