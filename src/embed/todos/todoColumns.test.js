import { describe, expect, it } from 'vitest'
import { todoColumns } from './todoColumns.js'

describe('todoColumns', () => {
  it('a list, History, a task (middle stays), nothing', () => {
    expect(todoColumns('#/list/abc').middle).toEqual({ kind: 'list', id: 'abc' })
    expect(todoColumns('#/history').middle).toEqual({ kind: 'history' })
    expect(todoColumns('#/task/t1?source=all')).toEqual({ middle: null, taskId: 't1', source: 'all' })
    expect(todoColumns('')).toEqual({ middle: null, taskId: null, source: null })
  })
})
