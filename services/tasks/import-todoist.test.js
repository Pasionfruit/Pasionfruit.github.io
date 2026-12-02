import { describe, expect, it } from 'vitest'

import { intervalFromRule, planImport } from './import-todoist.js'

describe('intervalFromRule', () => {
  it.each([
    ['every day', 1, false],
    ['every 8 days', 8, false],
    ['every week', 7, false],
    ['Every 2 weeks', 14, false],
    ['every other week', 14, false],
    ['every friday', 7, true],
    ['every 1st friday', 30, true],
    ['every 1st Thursday', 30, true],
    ['every month', 30, false],
    ['every 6 months', 180, false],
    ['every 19th', 30, true],
    ['every last day', 30, true],
  ])('reads %j as %i days (approximate: %s)', (rule, days, approximate) => {
    expect(intervalFromRule(rule)).toEqual({ days, approximate })
  })

  it.each([
    'every Oct 5',
    'Every May 28',
    'every June 21',
    'every aug 20',
    'every 12th Jun',
    'every 9/27',
    'Every 2/10',
    'every 10 14',
    'every year',
  ])('treats the yearly date %j as not a chore', (rule) => {
    expect(intervalFromRule(rule)).toEqual({ yearly: true })
  })

  it('returns null for what it does not recognise, and for nothing', () => {
    expect(intervalFromRule('after 3 days')).toBeNull()
    expect(intervalFromRule('')).toBeNull()
    expect(intervalFromRule(undefined)).toBeNull()
  })
})

const task = (over) => ({
  id: 't1',
  content: 'Vacuum',
  checked: false,
  isDeleted: false,
  due: { date: '2026-12-10', isRecurring: true, string: 'every week' },
  ...over,
})

describe('planImport', () => {
  it('makes a chore that falls due on the day Todoist had it', () => {
    const { chores } = planImport([task({})])
    expect(chores).toEqual([
      expect.objectContaining({ id: 'todoist-t1', name: 'Vacuum', category: 'other', intervalDays: 7, lastDone: '2026-12-03' }),
    ])
  })

  it('counts back across a month end', () => {
    const { chores } = planImport([task({ due: { date: '2026-12-02', isRecurring: true, string: 'every 8 days' } })])
    expect(chores[0].lastDone).toBe('2026-11-24')
  })

  it('leaves out yearly dates and unknown rules, saying why, and ignores what does not repeat or is finished', () => {
    const { chores, skipped } = planImport([
      task({ id: 'a', content: 'Mum birthday', due: { date: '2027-05-28', isRecurring: true, string: 'Every May 28' } }),
      task({ id: 'b', content: 'Odd', due: { date: '2026-12-10', isRecurring: true, string: 'after 3 days' } }),
      task({ id: 'c', content: 'One-off', due: { date: '2026-12-10', isRecurring: false, string: 'Dec 10' } }),
      task({ id: 'd', content: 'Finished', checked: true }),
      task({ id: 'e', content: 'Deleted', isDeleted: true }),
      task({ id: 'f', content: 'No due', due: null }),
    ])
    expect(chores).toEqual([])
    expect(skipped.map((item) => [item.name, item.reason])).toEqual([
      ['Mum birthday', 'yearly date, not a chore'],
      ['Odd', 'rule not recognised'],
    ])
  })

  it('treats a repeat with no date as never done, so it is due today', () => {
    const { chores } = planImport([task({ due: { isRecurring: true, string: 'every week' } })])
    expect(chores[0].lastDone).toBe('')
  })

  it('leaves out tasks whose name matches the exclude pattern, saying so', () => {
    const { chores, skipped } = planImport(
      [task({ id: 'a', content: 'Amex Payment' }), task({ id: 'b', content: 'Vacuum' })],
      /payment/i,
    )
    expect(chores.map((chore) => chore.name)).toEqual(['Vacuum'])
    expect(skipped).toEqual([expect.objectContaining({ name: 'Amex Payment', reason: 'excluded by name' })])
  })
})
