import type { TaskRepeat } from '../data/localTasks/client'

export type ParsedTask = { title: string; due?: string; repeat?: TaskRepeat }

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const DAY_NAMES = DAYS.join('|')
const MONTH_NAMES = [...MONTHS, ...MONTHS.map((month) => month.slice(0, 3))].join('|')
const UNIT_NAMES = 'day|week|month|year'
const LEAD = '(?:(?:on|by|due on|due)\\s+)?'

const pad = (value: number) => String(value).padStart(2, '0')
const key = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
const fromKey = (value: string) => new Date(`${value}T12:00:00`)

function addDays(value: string, days: number) {
  const date = fromKey(value)
  date.setDate(date.getDate() + days)
  return key(date)
}

/** A real calendar date, or '' (so 2/31 is not read as a date). */
function validDate(year: number, month: number, day: number) {
  const date = new Date(year, month - 1, day, 12)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? key(date) : ''
}

/** A month and day with no year means the next time it comes round. */
function nextOccurrence(month: number, day: number, today: string) {
  const year = Number(today.slice(0, 4))
  const this_year = validDate(year, month, day)
  return this_year && this_year >= today ? this_year : validDate(year + 1, month, day)
}

type Match = { due?: string; repeat?: TaskRepeat }

/** Finds a repeat phrase; returns the rule and the text with the phrase removed. */
function takeRepeat(text: string): { repeat?: TaskRepeat; rest: string } {
  const rules: [RegExp, (m: RegExpExecArray) => TaskRepeat][] = [
    [new RegExp(`\\bevery\\s+other\\s+(${DAY_NAMES})s?\\b`, 'i'), (m) => ({ unit: 'week', every: 2, weekdays: [DAYS.indexOf(m[1].toLowerCase())] })],
    [new RegExp(`\\bevery\\s+(${DAY_NAMES})s?\\b`, 'i'), (m) => ({ unit: 'week', every: 1, weekdays: [DAYS.indexOf(m[1].toLowerCase())] })],
    [/\bevery\s+weekday\b/i, () => ({ unit: 'week', every: 1, weekdays: [1, 2, 3, 4, 5] })],
    [new RegExp(`\\bevery\\s+other\\s+(${UNIT_NAMES})\\b`, 'i'), (m) => ({ unit: m[1].toLowerCase() as TaskRepeat['unit'], every: 2 })],
    [new RegExp(`\\bevery\\s+(\\d{1,3})\\s+(${UNIT_NAMES})s?\\b`, 'i'), (m) => ({ unit: m[2].toLowerCase() as TaskRepeat['unit'], every: Number(m[1]) })],
    [new RegExp(`\\bevery\\s+(${UNIT_NAMES})\\b`, 'i'), (m) => ({ unit: m[1].toLowerCase() as TaskRepeat['unit'], every: 1 })],
    [/\bdaily\b/i, () => ({ unit: 'day', every: 1 })],
    [/\bweekly\b/i, () => ({ unit: 'week', every: 1 })],
    [/\bmonthly\b/i, () => ({ unit: 'month', every: 1 })],
    [/\b(?:yearly|annually)\b/i, () => ({ unit: 'year', every: 1 })],
  ]
  for (const [pattern, build] of rules) {
    const found = pattern.exec(text)
    if (!found) continue
    const repeat = build(found)
    if (repeat.every < 1) continue
    return { repeat, rest: text.slice(0, found.index) + ' ' + text.slice(found.index + found[0].length) }
  }
  return { rest: text }
}

/** Finds a date phrase; returns the day and the text with the phrase removed. */
function takeDate(text: string, today: string): { due?: string; rest: string } {
  const rules: [RegExp, (m: RegExpExecArray) => string][] = [
    [new RegExp(`\\b${LEAD}(\\d{4})-(\\d{2})-(\\d{2})\\b`, 'i'), (m) => validDate(Number(m[1]), Number(m[2]), Number(m[3]))],
    [new RegExp(`\\b${LEAD}in\\s+(\\d{1,3})\\s+(day|week|month)s?\\b`, 'i'), (m) => {
      const n = Number(m[1])
      if (m[2].toLowerCase() === 'day') return addDays(today, n)
      if (m[2].toLowerCase() === 'week') return addDays(today, n * 7)
      const date = fromKey(today)
      date.setMonth(date.getMonth() + n)
      return key(date)
    }],
    [new RegExp(`\\b${LEAD}(\\d{1,2})/(\\d{1,2})(?:/(\\d{2}|\\d{4}))?\\b`, 'i'), (m) => {
      if (!m[3]) return nextOccurrence(Number(m[1]), Number(m[2]), today)
      const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])
      return validDate(year, Number(m[1]), Number(m[2]))
    }],
    [new RegExp(`\\b${LEAD}(${MONTH_NAMES})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`, 'i'), (m) => {
      const name = m[1].toLowerCase()
      const month = MONTHS.findIndex((full) => full === name || full.startsWith(name)) + 1
      return m[3] ? validDate(Number(m[3]), month, Number(m[2])) : nextOccurrence(month, Number(m[2]), today)
    }],
    [new RegExp(`\\b${LEAD}(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_NAMES})\\b(?:,?\\s+(\\d{4}))?`, 'i'), (m) => {
      const name = m[2].toLowerCase()
      const month = MONTHS.findIndex((full) => full === name || full.startsWith(name)) + 1
      return m[3] ? validDate(Number(m[3]), month, Number(m[1])) : nextOccurrence(month, Number(m[1]), today)
    }],
    [new RegExp(`\\b${LEAD}(?:next\\s+)?(${DAY_NAMES})\\b`, 'i'), (m) => {
      const target = DAYS.indexOf(m[1].toLowerCase())
      const ahead = ((target - fromKey(today).getDay() + 6) % 7) + 1
      return addDays(today, ahead)
    }],
    [new RegExp(`\\b${LEAD}(today|tonight)\\b`, 'i'), () => today],
    [new RegExp(`\\b${LEAD}(tomorrow|tmrw)\\b`, 'i'), () => addDays(today, 1)],
  ]
  for (const [pattern, build] of rules) {
    const found = pattern.exec(text)
    if (!found) continue
    const due = build(found)
    if (!due) continue
    return { due, rest: text.slice(0, found.index) + ' ' + text.slice(found.index + found[0].length) }
  }
  return { rest: text }
}

function tidy(text: string) {
  return text
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/^[\s,.;:-]+|[\s,.;:-]+$/g, '')
    .replace(/\s+(?:on|by|due|at|every)$/i, '')
    .trim()
}

/**
 * Reads what was typed for a task: "water plants every other tuesday", "pay rent on dec 5",
 * "call mom tomorrow". The repeat and the date are taken out of the title and returned as a
 * rule and a day. Nothing recognised leaves the title as typed.
 */
export function parseTask(input: string, today: string): ParsedTask {
  const typed = input.trim()
  const { repeat, rest: afterRepeat } = takeRepeat(typed)
  const { due, rest } = takeDate(afterRepeat, today)
  const title = tidy(rest)
  const out: Match & { title: string } = { title: title || typed }
  if (!title) return { title: typed }
  if (due) out.due = due
  if (repeat) out.repeat = repeat
  return out
}

const WEEKDAY_LABELS = DAYS.map((day) => day[0].toUpperCase() + day.slice(1))

/** A repeat rule in words: "Every other Tuesday", "Every 3 days", "Every year". */
export function repeatLabel(repeat: TaskRepeat) {
  const { unit, every, weekdays } = repeat
  if (unit === 'week' && weekdays?.length) {
    if (weekdays.length === 5 && [1, 2, 3, 4, 5].every((day) => weekdays.includes(day))) return 'Every weekday'
    const names = weekdays.map((day) => WEEKDAY_LABELS[day]).join(', ')
    return every === 1 ? `Every ${names}` : every === 2 ? `Every other ${names}` : `Every ${every} weeks on ${names}`
  }
  if (every === 1) return `Every ${unit}`
  if (every === 2) return `Every other ${unit}`
  return `Every ${every} ${unit}s`
}
