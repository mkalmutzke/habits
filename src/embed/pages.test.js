import { describe, expect, it } from 'vitest'
import { PAGES, pageFromLocation, partFromLocation } from './pages.js'

describe('pageFromLocation', () => {
  it('reads a known page from ?page=', () => {
    expect(pageFromLocation('?page=todos')).toBe('todos')
    expect(pageFromLocation('?page=shopping')).toBe('shopping')
    expect(PAGES.todos.title).toBe('To-Do')
    expect(PAGES.shopping.title).toBe('Shopping')
    expect(pageFromLocation('?page=habits')).toBe('habits')
  })

  it('missing or unknown page → null', () => {
    expect(pageFromLocation('')).toBeNull()
    expect(pageFromLocation('?page=')).toBeNull()
    expect(pageFromLocation('?page=settings')).toBeNull()
    expect(pageFromLocation('?page=toString')).toBeNull()
    expect(pageFromLocation('?page=__proto__')).toBeNull()
  })
})

describe('partFromLocation (v4.2)', () => {
  it('reads a part the page has', () => {
    expect(partFromLocation('?page=briefs&part=world', 'briefs')).toBe('world')
    expect(PAGES.briefs.parts).toEqual(['world', 'jobs', 'ibkr'])
    expect(partFromLocation('?page=stats&part=servers', 'stats')).toBe('servers')
    expect(partFromLocation('?page=lists&part=reading', 'lists')).toBe('reading')
  })

  it('whole page without a part, or with one it doesn’t have', () => {
    expect(partFromLocation('?page=briefs', 'briefs')).toBeNull()
    expect(partFromLocation('?page=briefs&part=garmin', 'briefs')).toBeNull()
    expect(partFromLocation('?page=todos&part=world', 'todos')).toBeNull()
    expect(partFromLocation('?page=briefs&part=includes', 'briefs')).toBeNull()
  })
})
