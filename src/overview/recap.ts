import type { LocalTask } from '../data/localTasks/client'
import type { GarminHealthRecord, GarminWellnessRecord, TrainingRecord } from '../data/sheets/types'
import { pairPlanWithGarmin, toDateOnlyKey } from '../training/workoutsOfDay'

/*
 * Pure arithmetic behind the Overview: it only counts and picks, so the page
 * can stay a glance and these can be tested without a browser.
 */

const number = (value: string | undefined) => {
  if (!value) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

export type SleepRecap = {
  /** The day the watch attributes the night to. */
  date: string
  score: number | null
  hours: number | null
  restingHr: number | null
  hrv: number | null
  bodyBattery: number | null
  steps: number | null
  intensityMinutes: number | null
}

/** The newest wellness row that has any sleep reading, as numbers. Null when there is none. */
export function latestSleep(rows: GarminWellnessRecord[]): SleepRecap | null {
  const withSleep = rows
    .filter((row) => row.date && (number(row.sleep_score) !== null || number(row.sleep_duration_h) !== null))
    .sort((a, b) => (a.date < b.date ? 1 : -1))
  const row = withSleep[0]
  if (!row) return null
  return {
    date: row.date.slice(0, 10),
    score: number(row.sleep_score),
    hours: number(row.sleep_duration_h),
    restingHr: number(row.resting_hr),
    hrv: number(row.hrv),
    bodyBattery: number(row.body_battery_high),
    steps: number(row.steps),
    intensityMinutes: number(row.intensity_minutes),
  }
}

export type DaySession = { label: string; workout: string; done: boolean; summary: string }

/** The planned sessions of one day (rest days and empty slots are not sessions), each marked done when an activity filled it. */
export function sessionsOf(
  date: string,
  training: TrainingRecord[],
  garmin: GarminHealthRecord[],
): DaySession[] {
  const paired = pairPlanWithGarmin(
    training.find((row) => toDateOnlyKey(row.date) === date),
    garmin.filter((row) => String(row.date ?? '').slice(0, 10) === date),
  )
  return paired.planned
    .map((slot, index) => ({ slot, label: index === 0 ? 'Morning' : 'Evening' }))
    .filter(({ slot }) => slot.isPlanned)
    .map(({ slot, label }) => ({
      label,
      workout: slot.workout,
      done: Boolean(slot.activity),
      summary: slot.activity?.title ?? '',
    }))
}

/** Date keys are local days; this stays in local time so a DST change cannot shift one. */
export function addDays(key: string, days: number) {
  const [y, m, d] = key.split('-').map(Number)
  const date = new Date(y, m - 1, d + days)
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${mm}-${dd}`
}

/** Monday of the week a day is in. */
export function mondayOf(key: string) {
  const [y, m, d] = key.split('-').map(Number)
  const weekday = new Date(y, m - 1, d).getDay()
  return addDays(key, -((weekday + 6) % 7))
}

export type WeekTraining = { planned: number; done: number; days: { date: string; planned: number; done: number }[] }

/** Monday to Sunday of today's week: sessions planned, and how many have an activity. */
export function weekTraining(
  today: string,
  training: TrainingRecord[],
  garmin: GarminHealthRecord[],
): WeekTraining {
  const monday = mondayOf(today)
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(monday, index)
    const sessions = sessionsOf(date, training, garmin)
    return { date, planned: sessions.length, done: sessions.filter((session) => session.done).length }
  })
  return {
    planned: days.reduce((sum, day) => sum + day.planned, 0),
    done: days.reduce((sum, day) => sum + day.done, 0),
    days,
  }
}

export type TaskCounts = { today: number; thisWeek: number; overdue: number }

/**
 * Open tasks: those that belong to today (due today, overdue or undated, as on the Tasks tab),
 * those due by Sunday, and how many are already overdue.
 */
export function taskCounts(tasks: LocalTask[], today: string): TaskCounts {
  const weekEnd = addDays(mondayOf(today), 6)
  const open = tasks.filter((task) => !task.done)
  return {
    today: open.filter((task) => !task.due || task.due <= today).length,
    thisWeek: open.filter((task) => task.due && task.due <= weekEnd).length,
    overdue: open.filter((task) => task.due && task.due < today).length,
  }
}
