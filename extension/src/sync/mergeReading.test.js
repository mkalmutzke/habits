import { describe, expect, it } from 'vitest'
import { mergeReading } from './mergeReading.js'

const NOW = '2026-12-28T09:00:00Z'
let id = 0
const merge = (input) => mergeReading({ base: [], brave: [], habits: [], newId: () => `new${++id}`, now: NOW, ...input })
const url = 'https://a.example/'
const page = (more) => ({ url, title: 'A', read: false, ...more })
const row = (more) => ({ id: 'r', url, title: 'A', read_at: null, deleted_at: null, ...more })
const base = [{ url, brave: { title: 'A', read: false }, habits: { title: 'A', read: false } }]
const NOTHING = { toHabits: { save: [], remove: [] }, toBrave: { create: [], change: [], remove: [] } }

describe('mergeReading', () => {
  it('first sync: both lists together, the same address once', () => {
    const result = merge({ brave: [page(), page({ url: 'https://b.example/' })], habits: [row(), row({ id: 'c', url: 'https://c.example/' })] })
    expect(result.items).toHaveLength(3)
    expect(result.toHabits.save.map((item) => item.url)).toEqual(['https://b.example/'])
    expect(result.toBrave).toEqual({ create: ['https://c.example/'], change: [], remove: [] })
  })
  it('nothing changed: nothing to do', () => {
    expect(merge({ base, brave: [page()], habits: [row()] })).toMatchObject(NOTHING)
  })
  it('read in Brave → read in Habits, and the other way round', () => {
    expect(merge({ base, brave: [page({ read: true })], habits: [row()] }).toHabits.save).toEqual([{ id: 'r', url, title: 'A', read_at: NOW }])
    expect(merge({ base, brave: [page()], habits: [row({ read_at: NOW })] }).toBrave.change).toEqual([url])
  })
  it('deleted on one side goes, unless it was changed on the other', () => {
    expect(merge({ base, habits: [row()] }).toHabits.remove).toEqual(['r'])
    expect(merge({ base, brave: [page()], habits: [row({ deleted_at: NOW })] }).toBrave.remove).toEqual([url])
    expect(merge({ base, habits: [row({ read_at: NOW })] }).toBrave.create).toEqual([url])
    expect(merge({ base, brave: [page({ read: true })], habits: [] }).toHabits.save).toHaveLength(1)
  })
  it('both changed: Habits counts', () => {
    const result = merge({ base, brave: [page({ title: 'Brave' })], habits: [row({ title: 'Habits' })] })
    expect(result.items[0].title).toBe('Habits')
    expect(result.toBrave.change).toEqual([url])
    expect(result.toHabits.save).toEqual([])
  })
  it('added again after it was deleted in Habits: the old row comes back', () => {
    expect(merge({ brave: [page()], habits: [row({ deleted_at: NOW })] }).toHabits.save[0].id).toBe('r')
  })
  it('deleted on both sides, or never known: nothing', () => {
    expect(merge({ base, habits: [row({ deleted_at: NOW })] })).toMatchObject({ ...NOTHING, items: [] })
  })
})
