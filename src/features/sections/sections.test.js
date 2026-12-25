import { describe, expect, it } from 'vitest'
import { iconSections, pageSections, SECTIONS, sectionDisplay, shownSections, splitTools } from './sections.js'

describe('sections (v3.8 modules; v4.3: off / icon / section for all)', () => {
  it('start as before v4.3: cards everywhere, Garmin as an icon', () => {
    for (const settings of [{}, undefined]) {
      expect(shownSections(settings, 'today')).toEqual(['ibkr', 'habits', 'shopping', 'todos'])
      expect(shownSections(settings, 'dawn')).toEqual(['calendar', 'due'])
      expect(iconSections(settings)).toEqual(['garmin'])
    }
  })

  it('follow the settings', () => {
    const settings = { ibkr_display: 'icon', garmin_display: 'section', habits_display: 'off', todos_display: 'icon', calendar_display: 'icon' }
    expect(shownSections(settings, 'today')).toEqual(['garmin', 'shopping'])
    expect(shownSections(settings, 'dawn')).toEqual(['due'])
    expect(iconSections(settings)).toEqual(['ibkr', 'todos', 'calendar'])
  })

  it('treat an unknown value as the start value', () => {
    expect(sectionDisplay({ garmin_display: 'something else' }, 'garmin')).toBe('icon')
    expect(sectionDisplay({ habits_display: null }, 'habits')).toBe('section')
  })

  it('Due & overdue always shows', () => {
    expect(sectionDisplay({ due_display: 'off' }, 'due')).toBe('section')
  })

  it('every section belongs to one page', () => {
    expect([...pageSections('today'), ...pageSections('dawn')].sort()).toEqual(Object.keys(SECTIONS).sort())
  })
})

describe('splitTools (header icons)', () => {
  it('shows all of them while they fit', () => {
    expect(splitTools([1, 2, 3, 4, 5])).toEqual({ shown: [1, 2, 3, 4, 5], more: [] })
  })

  it('gives the last place to More when there are too many', () => {
    expect(splitTools([1, 2, 3, 4, 5, 6])).toEqual({ shown: [1, 2, 3, 4], more: [5, 6] })
    expect(splitTools([1, 2, 3, 4, 5], 4)).toEqual({ shown: [1, 2, 3], more: [4, 5] })
  })
})
