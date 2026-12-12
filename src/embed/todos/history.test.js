import { describe, expect, it } from 'vitest'
import { historyByDay } from './history.js'

const task = (id, completed_at, extra = {}) => ({ id, title: id, completed_at, deleted_at: null, ...extra })

describe('historyByDay', () => {
  const today = '2026-12-12'

  it('done tasks by the local day they were ticked off, newest first', () => {
    const days = historyByDay(
      [
        task('open', null),
        task('a', '2026-12-12T08:00:00Z'),
        task('b', '2026-12-12T15:30:00Z'),
        task('c', '2026-12-11T10:00:00Z'),
        task('d', '2026-12-07T10:00:00Z'),
        task('gone', '2026-12-12T09:00:00Z', { deleted_at: '2026-12-12T10:00:00Z' }),
      ],
      today,
    )
    expect(days.map((day) => [day.day, day.label, day.tasks.map((t) => t.id)])).toEqual([
      ['2026-12-12', 'Today', ['b', 'a']],
      ['2026-12-11', 'Yesterday', ['c']],
      ['2026-12-07', 'Mon 7 Dec', ['d']],
    ])
  })

  it('late in the evening counts for that local day (Zurich), not the UTC one', () => {
    // 23:30 Zurich on 11 Dec = 22:30 UTC
    expect(historyByDay([task('late', '2026-12-11T22:30:00Z')], today)[0].day).toBe('2026-12-11')
    // 00:30 Zurich on 12 Dec = 23:30 UTC on 11 Dec
    expect(historyByDay([task('early', '2026-12-11T23:30:00Z')], today)[0].label).toBe('Today')
  })

  it('nothing done → no days', () => {
    expect(historyByDay([task('open', null)], today)).toEqual([])
  })
})
