import { describe, expect, it } from 'vitest'
import { PAGES, pageFromLocation } from './pages.js'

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
