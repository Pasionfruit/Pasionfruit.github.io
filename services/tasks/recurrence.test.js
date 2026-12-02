import { describe, expect, it } from 'vitest'
import { firstDue, nextDue, nextDueAfter } from './recurrence.js'

describe('recurrence', () => {
  it('steps days, weeks, months and years', () => {
    expect(nextDue('2026-12-02', { unit: 'day', every: 3 })).toBe('2026-12-05')
    expect(nextDue('2026-12-02', { unit: 'week', every: 2 })).toBe('2026-12-16')
    expect(nextDue('2026-12-02', { unit: 'year', every: 1 })).toBe('2027-12-02')
  })

  it('clamps a month step to the end of a short month', () => {
    expect(nextDue('2026-01-31', { unit: 'month', every: 1 })).toBe('2026-02-28')
    expect(nextDue('2028-02-29', { unit: 'year', every: 1 })).toBe('2029-02-28')
  })

  it('moves a weekday rule to the next matching day, then across the interval', () => {
    // 2026-12-07 is a Monday.
    expect(nextDue('2026-12-07', { unit: 'week', every: 1, weekdays: [1] })).toBe('2026-12-14')
    expect(nextDue('2026-12-07', { unit: 'week', every: 2, weekdays: [1] })).toBe('2026-12-21')
    const weekdays = { unit: 'week', every: 1, weekdays: [1, 2, 3, 4, 5] }
    expect(nextDue('2026-12-07', weekdays)).toBe('2026-12-08')
    expect(nextDue('2026-12-11', weekdays)).toBe('2026-12-14')
  })

  it('skips what a late task missed', () => {
    expect(nextDueAfter('2026-11-01', { unit: 'week', every: 1 }, '2026-12-02')).toBe('2026-12-06')
  })

  it('finds the first date of a weekday rule', () => {
    expect(firstDue('2026-12-02', { unit: 'week', every: 1, weekdays: [1] })).toBe('2026-12-07')
    expect(firstDue('2026-12-07', { unit: 'week', every: 1, weekdays: [1] })).toBe('2026-12-07')
    expect(firstDue('2026-12-02', { unit: 'day', every: 3 })).toBe('2026-12-02')
  })
})
