import { describe, expect, it } from 'vitest'
import {
  blockPosition,
  endAfter,
  formatTime,
  nextQuarter,
  nowPosition,
  plannerRange,
  sortBlocks,
  toMinutes,
  toTime,
} from './planner'

describe('time helpers', () => {
  it('round-trips minutes and clock strings, holding the end of the day at 24:00', () => {
    expect(toMinutes('09:30')).toBe(570)
    expect(toTime(570)).toBe('09:30')
    expect(toTime(24 * 60)).toBe('24:00')
    expect(toTime(30 * 60)).toBe('24:00')
  })

  it('formats 12-hour times without padding, and drops :00', () => {
    expect(formatTime('00:00')).toBe('12 AM')
    expect(formatTime('09:05')).toBe('9:05 AM')
    expect(formatTime('12:00')).toBe('12 PM')
    expect(formatTime('13:30')).toBe('1:30 PM')
    expect(formatTime('24:00')).toBe('12 AM')
  })

  it('ends a block by its duration, but never past midnight', () => {
    expect(endAfter('09:00', 90)).toBe('10:30')
    expect(endAfter('23:30', 120)).toBe('24:00')
  })

  it('rounds now up to the next quarter hour, and leaves an exact quarter alone', () => {
    expect(nextQuarter(new Date(2026, 11, 2, 9, 1))).toBe('09:15')
    expect(nextQuarter(new Date(2026, 11, 2, 9, 15))).toBe('09:15')
    expect(nextQuarter(new Date(2026, 11, 2, 9, 46))).toBe('10:00')
    expect(nextQuarter(new Date(2026, 11, 2, 23, 50))).toBe('24:00')
  })
})

describe('plannerRange', () => {
  it('is 6 AM to 10 PM with nothing planned', () => {
    expect(plannerRange([])).toEqual({ startHour: 6, endHour: 22 })
  })

  it('widens to hold an early or late block, to whole hours', () => {
    expect(plannerRange([{ start: '04:30', end: '05:00' }])).toEqual({ startHour: 4, endHour: 22 })
    expect(plannerRange([{ start: '21:00', end: '23:15' }])).toEqual({ startHour: 6, endHour: 24 })
    expect(plannerRange([{ start: '23:00', end: '24:00' }]).endHour).toBe(24)
  })

  it('does not shrink for blocks inside the default day', () => {
    expect(plannerRange([{ start: '09:00', end: '10:00' }])).toEqual({ startHour: 6, endHour: 22 })
  })
})

describe('positioning', () => {
  const range = { startHour: 6, endHour: 22 }

  it('places a block as a share of the timeline', () => {
    // 16 hours = 960 min. 08:00–09:30 starts 120 min in and lasts 90.
    const { top, height } = blockPosition({ start: '08:00', end: '09:30' }, range)
    expect(top).toBeCloseTo((120 / 960) * 100)
    expect(height).toBeCloseTo((90 / 960) * 100)
  })

  it('puts the first hour at the top and the last block edge at the bottom', () => {
    expect(blockPosition({ start: '06:00', end: '07:00' }, range).top).toBe(0)
    const last = blockPosition({ start: '21:00', end: '22:00' }, range)
    expect(last.top + last.height).toBeCloseTo(100)
  })

  it('places now, or nothing when it is off the timeline', () => {
    expect(nowPosition(new Date(2026, 11, 2, 14, 0), range)).toBeCloseTo((480 / 960) * 100)
    expect(nowPosition(new Date(2026, 11, 2, 5, 0), range)).toBeNull()
    expect(nowPosition(new Date(2026, 11, 2, 23, 0), range)).toBeNull()
  })
})

describe('sortBlocks', () => {
  it('orders by start without mutating the input', () => {
    const input = [{ start: '13:00' }, { start: '09:00' }]
    expect(sortBlocks(input).map((b) => b.start)).toEqual(['09:00', '13:00'])
    expect(input[0].start).toBe('13:00')
  })
})
