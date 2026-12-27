import { describe, expect, it } from 'vitest'
import { canOpen, childrenByPlace, countLinks, daysLeft, deletedLinks, inPlace, inside, letterOf, placeOptions, readingRows, searchLinks, sharedLink, shortAddress, webAddress } from './links.js'

let n = 0
const row = (id, place, more = {}) => ({ id, ...inPlace(place), kind: 'link', title: id, url: `https://${id}.example/`, position: ++n, created_at: '2026-12-28', deleted_at: null, ...more })
const folder = (id, place, more) => row(id, place, { kind: 'folder', url: null, ...more })
const TREE = [folder('travel', 'bar'), row('sbb', 'travel'), folder('trains', 'travel'), row('seat61', 'trains'), row('news', 'other')]

describe('webAddress', () => {
  it.each([
    ['example.com', 'https://example.com/'],
    [' https://Example.com/a?b=1#c ', 'https://example.com/a?b=1#c'],
    ['http://192.168.0.2:8080', 'http://192.168.0.2:8080/'],
    ['example.com:8080/x', 'https://example.com:8080/x'],
  ])('%s → %s', (typed, url) => expect(webAddress(typed)).toBe(url))
  it.each(['', 'hello', 'two words.com', 'javascript:alert(1)', 'data:text/html,x', 'brave://settings', 'file:///etc/passwd', 'https://'])('%s is refused', (typed) => {
    expect(webAddress(typed)).toBeNull()
  })
  it('only web addresses can be opened', () => {
    expect(canOpen('https://a.example/')).toBe(true)
    for (const url of ['javascript:alert(1)', ' javascript:alert(1)', 'brave://settings', 'a.example', null]) expect(canOpen(url)).toBe(false)
  })
})

describe('the tree', () => {
  it('counts links at any depth and finds everything inside', () => {
    const places = childrenByPlace(TREE)
    expect(countLinks(places, 'bar')).toBe(2)
    expect(inside(places, 'travel').map((item) => item.id)).toEqual(['sbb', 'trains', 'seat61'])
  })
  it('a row whose folder is gone is still shown', () => {
    expect(childrenByPlace([row('lost', 'nowhere')]).get('other').map((item) => item.id)).toEqual(['lost'])
  })
  it('offers folders with their depth, a moved folder not itself', () => {
    const places = childrenByPlace(TREE)
    expect(placeOptions(places).map((option) => [option.id, option.depth])).toEqual([['bar', 0], ['travel', 1], ['trains', 2], ['other', 0]])
    expect(placeOptions(places, 'travel').map((option) => option.id)).toEqual(['bar', 'other'])
  })
  it('a folder deleted with its contents is one entry; earlier deletions stay apart', () => {
    const rows = [folder('f', 'bar', { deleted_at: '2026-12-02' }), row('a', 'f', { deleted_at: '2026-12-02' }), row('b', 'f', { deleted_at: '2026-12-01' })]
    expect(deletedLinks(rows).map((item) => item.id)).toEqual(['f', 'b'])
  })
  it('is gone after 30 days', () => {
    const now = new Date('2026-12-28T12:00:00Z')
    expect(daysLeft({ deleted_at: '2026-12-28T11:59:00Z' }, now)).toBe(30)
    expect(daysLeft({ deleted_at: '2026-11-01T00:00:00Z' }, now)).toBe(0)
  })
})

describe('lists', () => {
  it('searches titles and addresses, every word', () => {
    expect(searchLinks(TREE, 'SBB example').map((item) => item.id)).toEqual(['sbb'])
  })
  it('unread and read, newest first', () => {
    const items = [{ id: 1, created_at: '1', read_at: null }, { id: 2, created_at: '2', read_at: null }, { id: 3, created_at: '3', read_at: 'x' }, { id: 4, created_at: '4', read_at: null, deleted_at: 'x' }]
    expect(readingRows(items, { read: false }).map((item) => item.id)).toEqual([2, 1])
    expect(readingRows(items, { read: true }).map((item) => item.id)).toEqual([3])
  })
  it('letters and short addresses', () => {
    expect(letterOf({ title: ' über', url: 'https://x/' })).toBe('Ü')
    expect(letterOf({ title: '', url: 'https://www.sbb.ch/' })).toBe('S')
    expect(shortAddress('https://www.sbb.ch/en')).toBe('sbb.ch')
    expect(shortAddress('javascript:void 0')).toBe('javascript:void 0')
  })
})

describe('sharedLink (Share → Habits)', () => {
  const share = (fields) => sharedLink(`?${new URLSearchParams(fields)}`)
  it('takes the address from its field or out of the text', () => {
    expect(share({ share_url: 'https://a.example/', share_title: 'A' })).toEqual({ url: 'https://a.example/', title: 'A' })
    expect(share({ share_text: 'A page https://a.example/x' })).toEqual({ url: 'https://a.example/x', title: 'A page' })
    expect(share({ share_text: 'https://a.example/x' })).toEqual({ url: 'https://a.example/x', title: 'a.example' })
  })
  it('nothing to save → null', () => {
    expect(share({ share_text: 'just words' })).toBeNull()
    expect(share({ share_url: 'javascript:alert(1)' })).toBeNull()
    expect(sharedLink('')).toBeNull()
  })
})
