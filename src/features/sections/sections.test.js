import { describe, expect, it } from 'vitest'
import { iconSections, moveSection, pageSections, SECTIONS, sectionDisplay, shownSections, splitTools } from './sections.js'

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

describe('own order of the sections (v4.3)', () => {
  it('starts with the usual order and follows the saved one', () => {
    expect(pageSections('today', {})).toEqual(['ibkr', 'garmin', 'habits', 'shopping', 'todos'])
    const settings = { section_order: ['todos', 'habits', 'ibkr', 'garmin', 'shopping', 'due', 'calendar'] }
    expect(pageSections('today', settings)).toEqual(['todos', 'habits', 'ibkr', 'garmin', 'shopping'])
    expect(shownSections(settings, 'today')).toEqual(['todos', 'habits', 'ibkr', 'shopping'])
    expect(shownSections(settings, 'dawn')).toEqual(['due', 'calendar'])
  })

  it('ignores unknown and double names, and puts missing ones at their usual place', () => {
    expect(pageSections('today', { section_order: ['weather', 'todos', 'todos', 'shopping'] })).toEqual(['ibkr', 'garmin', 'habits', 'todos', 'shopping'])
  })

  it('moves a section and keeps the other page', () => {
    const order = moveSection({ section_order: ['due', 'calendar'] }, ['ibkr', 'habits', 'shopping', 'todos'], 3, 0)
    expect(order).toEqual(['todos', 'ibkr', 'garmin', 'habits', 'shopping', 'due', 'calendar'])
    expect(moveSection({}, ['calendar', 'due'], 0, 1)).toEqual(['ibkr', 'garmin', 'habits', 'shopping', 'todos', 'due', 'calendar'])
  })

  it('what you see after the drop is what you dragged, with hidden sections between', () => {
    const settings = { garmin_display: 'off', shopping_display: 'icon' }
    const shown = shownSections(settings, 'today') // ibkr, habits, todos
    for (let from = 0; from < shown.length; from++) {
      for (let to = 0; to < shown.length; to++) {
        const expected = shown.filter((_, index) => index !== from)
        expected.splice(to, 0, shown[from])
        const next = { ...settings, section_order: moveSection(settings, shown, from, to) }
        expect(shownSections(next, 'today')).toEqual(expected)
        expect(pageSections('today', next)).toHaveLength(5)
      }
    }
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
