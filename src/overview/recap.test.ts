import { describe, expect, it } from 'vitest'
import type { LocalTask } from '../data/localTasks/client'
import type { GarminHealthRecord, GarminWellnessRecord, TrainingRecord } from '../data/sheets/types'
import { addDays, latestSleep, mondayOf, sessionsOf, taskCounts, weekTraining } from './recap'

// 2026-12-02 is a Wednesday.
const WED = '2026-12-02'

const wellness = (over: Partial<GarminWellnessRecord>): GarminWellnessRecord => ({
  date: WED,
  sleep_score: '',
  sleep_duration_h: '',
  deep_sleep_h: '',
  rem_sleep_h: '',
  light_sleep_h: '',
  awake_h: '',
  resting_hr: '',
  hrv: '',
  body_battery_high: '',
  stress_avg: '',
  respiration_avg: '',
  steps: '',
  intensity_minutes: '',
  calories: '',
  vo2_max: '',
  training_readiness: '',
  training_status: '',
  endurance_score: '',
  ...over,
})

const plan = (date: string, morning: string, evening = ''): TrainingRecord =>
  ({ training_id: date, date, morning_workout: morning, evening_workout: evening }) as TrainingRecord

const activity = (date: string, id: string): GarminHealthRecord => ({
  date,
  activity_type: 'running',
  title: 'Run',
  distance_mi: '',
  duration_min: '30',
  avg_hr: '',
  max_hr: '',
  calories: '',
  tss: '',
  activity_id: id,
})

const task = (id: string, over: Partial<LocalTask> = {}): LocalTask => ({
  id,
  title: id,
  section: 'work',
  due: '',
  done: false,
  doneAt: '',
  createdAt: '',
  ...over,
})

describe('dates', () => {
  it('finds Monday from any day of the week, Sunday included', () => {
    expect(mondayOf('2026-11-30')).toBe('2026-11-30')
    expect(mondayOf(WED)).toBe('2026-11-30')
    expect(mondayOf('2026-12-06')).toBe('2026-11-30')
    expect(mondayOf('2026-12-07')).toBe('2026-12-07')
  })

  it('adds days across a month end', () => {
    expect(addDays('2026-11-30', 6)).toBe('2026-12-06')
    expect(addDays('2026-12-01', -1)).toBe('2026-11-30')
  })
})

describe('latestSleep', () => {
  it('takes the newest row with a sleep reading and reads it as numbers', () => {
    const recap = latestSleep([
      wellness({ date: '2026-12-01', sleep_score: '70', sleep_duration_h: '6.5' }),
      wellness({ date: '2026-12-02', sleep_score: '82', sleep_duration_h: '7.4', resting_hr: '51', hrv: '60', body_battery_high: '88', steps: '9000' }),
      wellness({ date: '2026-12-03', steps: '100' }),
    ])
    expect(recap).toMatchObject({ date: '2026-12-02', score: 82, hours: 7.4, restingHr: 51, hrv: 60, bodyBattery: 88, steps: 9000 })
  })

  it('is null with no sleep data, and leaves missing readings null', () => {
    expect(latestSleep([])).toBeNull()
    expect(latestSleep([wellness({ steps: '5' })])).toBeNull()
    expect(latestSleep([wellness({ sleep_score: '80' })])?.hours).toBeNull()
  })
})

describe('sessionsOf', () => {
  it('lists planned slots only, marking those an activity filled', () => {
    const sessions = sessionsOf(WED, [plan(WED, 'Easy Run', 'Rest day')], [activity(WED, 'a')])
    expect(sessions).toEqual([{ label: 'Morning', workout: 'Easy Run', done: true, summary: 'Run' }])
  })

  it('leaves a planned slot undone with no activity, and is empty with no plan', () => {
    expect(sessionsOf(WED, [plan(WED, 'Legs', 'Stretch')], [])).toHaveLength(2)
    expect(sessionsOf(WED, [], [])).toEqual([])
  })
})

describe('weekTraining', () => {
  it('counts the whole Monday to Sunday week, future sessions as still to do', () => {
    const training = [plan('2026-11-30', 'Legs'), plan(WED, 'Run'), plan('2026-12-05', 'Long run'), plan('2026-12-07', 'Next week')]
    const week = weekTraining(WED, training, [activity('2026-11-30', 'a')])
    expect(week.planned).toBe(3)
    expect(week.done).toBe(1)
    expect(week.days.map((day) => day.date)[0]).toBe('2026-11-30')
    expect(week.days).toHaveLength(7)
  })
})

describe('taskCounts', () => {
  it('counts today, this week and overdue among open tasks only', () => {
    const counts = taskCounts(
      [
        task('undated'),
        task('overdue', { due: '2026-11-20' }),
        task('today', { due: WED }),
        task('friday', { due: '2026-12-04' }),
        task('next-week', { due: '2026-12-08' }),
        task('done', { due: WED, done: true }),
      ],
      WED,
    )
    expect(counts).toEqual({ today: 3, thisWeek: 3, overdue: 1 })
  })
})
