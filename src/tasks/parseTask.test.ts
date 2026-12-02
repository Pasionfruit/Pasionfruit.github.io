import { describe, expect, it } from 'vitest'
import { parseTask, repeatLabel } from './parseTask'

// 2026-12-02 is a Wednesday.
const today = '2026-12-02'

describe('parseTask', () => {
  it('leaves a plain title alone', () => {
    expect(parseTask('Email the landlord', today)).toEqual({ title: 'Email the landlord' })
  })

  it('reads repeats and takes them out of the title', () => {
    expect(parseTask('Take out trash every monday', today)).toEqual({
      title: 'Take out trash',
      repeat: { unit: 'week', every: 1, weekdays: [1] },
    })
    expect(parseTask('Water plants every other Tuesday', today).repeat).toEqual({ unit: 'week', every: 2, weekdays: [2] })
    expect(parseTask('Rotate tires every 3 days', today)).toMatchObject({ title: 'Rotate tires', repeat: { unit: 'day', every: 3 } })
    expect(parseTask('Renew domain every year', today)).toMatchObject({ title: 'Renew domain', repeat: { unit: 'year', every: 1 } })
    expect(parseTask('Stretch daily', today)).toMatchObject({ title: 'Stretch', repeat: { unit: 'day', every: 1 } })
    expect(parseTask('Standup every weekday', today).repeat?.weekdays).toEqual([1, 2, 3, 4, 5])
  })

  it('reads a typed date, drops it from the title and sets the day', () => {
    expect(parseTask('Pay rent on dec 5', today)).toEqual({ title: 'Pay rent', due: '2026-12-05' })
    expect(parseTask('Call mom tomorrow', today)).toEqual({ title: 'Call mom', due: '2026-12-03' })
    expect(parseTask('Dentist 12/25', today)).toEqual({ title: 'Dentist', due: '2026-12-25' })
    expect(parseTask('Taxes by 4/15/2027', today)).toEqual({ title: 'Taxes', due: '2027-04-15' })
    expect(parseTask('Book trip 2027-01-09', today)).toEqual({ title: 'Book trip', due: '2027-01-09' })
    expect(parseTask('Send report in 2 weeks', today)).toEqual({ title: 'Send report', due: '2026-12-16' })
    expect(parseTask('Gym on friday', today)).toEqual({ title: 'Gym', due: '2026-12-04' })
    expect(parseTask('Birthday jan 3rd', today)).toEqual({ title: 'Birthday', due: '2027-01-03' })
  })

  it('treats a weekday that is today as the next one', () => {
    expect(parseTask('Review wednesday', today).due).toBe('2026-12-09')
  })

  it('does not read a month word without a day, or an impossible date', () => {
    expect(parseTask('Plan for may', today)).toEqual({ title: 'Plan for may' })
    expect(parseTask('Thing 2/31', today)).toEqual({ title: 'Thing 2/31' })
  })

  it('keeps what was typed when nothing is left of the title', () => {
    expect(parseTask('tomorrow', today)).toEqual({ title: 'tomorrow' })
  })

  it('takes a repeat and a date together', () => {
    expect(parseTask('Pay rent every month on jan 1', today)).toEqual({
      title: 'Pay rent',
      due: '2027-01-01',
      repeat: { unit: 'month', every: 1 },
    })
  })
})

describe('repeatLabel', () => {
  it('says a rule in words', () => {
    expect(repeatLabel({ unit: 'week', every: 2, weekdays: [2] })).toBe('Every other Tuesday')
    expect(repeatLabel({ unit: 'week', every: 1, weekdays: [1] })).toBe('Every Monday')
    expect(repeatLabel({ unit: 'day', every: 3 })).toBe('Every 3 days')
    expect(repeatLabel({ unit: 'year', every: 1 })).toBe('Every year')
  })
})
