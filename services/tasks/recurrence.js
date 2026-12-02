/**
 * Repeating tasks. A rule is `{ unit: 'day'|'week'|'month'|'year', every: N, weekdays?: number[] }`
 * (weekdays are 0 = Sunday .. 6 = Saturday, only for unit 'week'). Dates are YYYY-MM-DD strings
 * and all the math is done in UTC so a time zone never shifts a day.
 */

export const UNITS = ['day', 'week', 'month', 'year']

const toDate = (key) => new Date(`${key}T00:00:00Z`)
const toKey = (date) => date.toISOString().slice(0, 10)

function addDays(key, days) {
  const date = toDate(key)
  date.setUTCDate(date.getUTCDate() + days)
  return toKey(date)
}

/** Adds months, keeping the day of the month where it exists and clamping to the month's end where not. */
function addMonths(key, months) {
  const date = toDate(key)
  const day = date.getUTCDate()
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth() + months)
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()
  date.setUTCDate(Math.min(day, last))
  return toKey(date)
}

/** The first date the rule gives after `due`. */
export function nextDue(due, repeat) {
  const every = repeat.every
  if (repeat.unit === 'day') return addDays(due, every)
  if (repeat.unit === 'month') return addMonths(due, every)
  if (repeat.unit === 'year') return addMonths(due, every * 12)

  const days = [...(repeat.weekdays ?? [])].sort((a, b) => a - b)
  if (days.length === 0) return addDays(due, 7 * every)
  const dow = toDate(due).getUTCDay()
  const later = days.find((day) => day > dow)
  if (later !== undefined) return addDays(due, later - dow)
  return addDays(due, 7 * every - dow + days[0])
}

/** The first date the rule gives that is after `today`, stepping from `due` (a long-late task skips what it missed). */
export function nextDueAfter(due, repeat, today) {
  let next = nextDue(due, repeat)
  while (next <= today) next = nextDue(next, repeat)
  return next
}

/** The rule's first date on or after `from`: a weekday rule waits for a matching day, others start at `from`. */
export function firstDue(from, repeat) {
  if (repeat.unit !== 'week' || !repeat.weekdays?.length) return from
  const dow = toDate(from).getUTCDay()
  const ahead = Math.min(...repeat.weekdays.map((day) => (day - dow + 7) % 7))
  return addDays(from, ahead)
}
