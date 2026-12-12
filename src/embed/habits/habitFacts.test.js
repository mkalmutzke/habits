import { describe, expect, it } from 'vitest'
import { habitFacts } from './habitFacts.js'

const habit = { completions: ['2026-11-30', '2026-12-01', '2026-12-02'], breaks: ['2026-12-03'] }

describe('habitFacts', () => {
  it('lists streak, this month, reminder and group', () => {
    const facts = habitFacts(habit, '2026-12-03', { streak: 2, onBreak: true, reminder: { remind_time: '07:15:00' }, groupName: 'Dog' })
    expect(facts).toEqual([
      { label: 'In a row', value: '2 days · on a break' },
      { label: 'This month', value: '2 days done · 1 break' },
      { label: 'Reminder', value: 'Daily at 07:15' },
      { label: 'Group', value: 'Dog' },
    ])
  })

  it('handles a new habit', () => {
    const facts = habitFacts({ completions: [] }, '2026-12-03', { streak: 0, onBreak: false, reminder: undefined, groupName: 'Other' })
    expect(facts.map((fact) => fact.value)).toEqual(['–', '0 days done', 'None', 'Other'])
  })

  it('says "1 day"', () => {
    expect(habitFacts({ completions: ['2026-12-03'] }, '2026-12-03', { streak: 1, onBreak: false, groupName: 'Other' })[0].value).toBe('1 day')
  })
})
