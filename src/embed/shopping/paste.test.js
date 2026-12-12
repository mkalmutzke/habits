import { describe, expect, it } from 'vitest'
import { MAX_PASTED, pastedItems } from './paste.js'

describe('pastedItems', () => {
  it('one item per line, trimmed, blank lines dropped', () => {
    expect(pastedItems('Milk\n\n Eggs \r\nBread')).toEqual(['Milk', 'Eggs', 'Bread'])
  })

  it('at most 50 at once', () => {
    const text = Array.from({ length: 60 }, (_, i) => `Item ${i + 1}`).join('\n')
    expect(MAX_PASTED).toBe(50)
    expect(pastedItems(text)).toHaveLength(50)
    expect(pastedItems(text).at(-1)).toBe('Item 50')
  })

  it('only blank lines → nothing', () => {
    expect(pastedItems('\n  \r\n\t\n')).toEqual([])
  })
})
