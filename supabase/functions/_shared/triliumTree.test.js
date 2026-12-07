import { describe, expect, it } from 'vitest'
import { sampleData } from './triliumFixtures.js'
import { desiredTree, fingerprint, notesToHtml, planPush, repeatLabel } from './triliumTree.js'

describe('desiredTree', () => {
  it('lays the to-dos out as groups → lists → tasks → steps, with the fixed notes', () => {
    const outline = desiredTree(sampleData()).map((node) => `${node.key} < ${node.parentKey} @${node.position} ${node.title}`)
    expect(outline).toEqual([
      'group:g1 < root @10 Work',
      'group:g2 < root @20 Home',
      'ungrouped < root @30 Ungrouped',
      'nolist < ungrouped @10 No list',
      'task:t3 < nolist @10 Renew passport',
      'done:nolist < nolist @1000020 ✓ Done',
      'list:l1 < group:g1 @10 Project X',
      'task:t1 < list:l1 @10 Call supplier',
      'step:s1 < task:t1 @10 find number',
      'step:s2 < task:t1 @20 ask price',
      'done:l1 < list:l1 @1000020 ✓ Done',
      'task:t2 < done:l1 @10 Send offer',
      'list:l2 < ungrouped @20 Shopping ideas',
      'done:l2 < list:l2 @1000010 ✓ Done',
    ])
  })

  it('writes the task’s details as labels and its notes as text', () => {
    const nodes = desiredTree(sampleData())
    const task = nodes.find((node) => node.key === 'task:t1')
    expect(task.labels).toEqual({ habitsId: 't1', iconClass: 'bx bx-square', important: '', due: '2026-12-10', repeat: 'weekly/2/mon,thu' })
    expect(task.content).toBe('<p>Ask for &lt;price&gt; &amp; date</p><p>second line</p>')
    expect(nodes.find((node) => node.key === 'task:t2').labels.iconClass).toBe('bx bx-check-square')
    expect(nodes.find((node) => node.key === 'step:s2').labels).toMatchObject({ done: '', iconClass: 'bx bx-check-square' })
    expect(nodes.find((node) => node.key === 'list:l1').labels).toMatchObject({ color: 'teal' })
  })

  it('puts a list whose group is unknown under Ungrouped', () => {
    const data = sampleData()
    data.lists[0].group_id = 'gone'
    expect(desiredTree(data).find((node) => node.key === 'list:l1').parentKey).toBe('ungrouped')
  })
})

describe('repeatLabel and notesToHtml', () => {
  it('writes repeat rules in short', () => {
    expect(repeatLabel(null)).toBeNull()
    expect(repeatLabel({ freq: 'daily', interval: 1 })).toBe('daily/1')
    expect(repeatLabel({ freq: 'weekly', interval: 1, weekdays: [0, 1, 2, 3, 4] })).toBe('weekly/1/mon,tue,wed,thu,fri')
    expect(repeatLabel({ freq: 'monthly' })).toBe('monthly/1')
  })
  it('keeps empty lines and escapes HTML', () => {
    expect(notesToHtml('')).toBe('')
    expect(notesToHtml('a\n\n"b"')).toBe('<p>a</p><p></p><p>&quot;b&quot;</p>')
  })
})

describe('planPush', () => {
  it('creates what has no note, updates what changed, removes what is gone', () => {
    const nodes = desiredTree(sampleData())
    const group = nodes.find((node) => node.key === 'group:g1')
    const links = [
      { kind: 'group', app_id: 'g1', note_id: 'nG1', fingerprint: fingerprint(group) },
      { kind: 'group', app_id: 'g2', note_id: 'nG2', fingerprint: 'old' },
      { kind: 'list', app_id: 'gone', note_id: 'nGone', fingerprint: 'x' },
    ]
    const plan = planPush(nodes, links)
    expect(plan.update).toEqual([{ node: nodes.find((node) => node.key === 'group:g2'), noteId: 'nG2' }])
    expect(plan.remove).toEqual(['nGone'])
    expect(plan.create.map((node) => node.key)).not.toContain('group:g1')
    expect(plan.create).toHaveLength(nodes.length - 2)
  })
})
