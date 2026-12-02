/**
 * One-time import of Todoist's recurring tasks as chores.
 *
 * Reads the JSON that `td task list --all --filter recurring --json --full` writes, and
 * turns each task whose repeat is a plain interval into a chore. Nothing is sent unless
 * `--write` is given: the default is a preview that lists what would be imported and what
 * would not.
 *
 *   td task list --all --filter recurring --json --full > recurring.json
 *   node import-todoist.js recurring.json                  preview
 *   node import-todoist.js recurring.json --write          create the chores
 *   --exclude 'payment|rent'   leave out tasks whose name matches this (case-insensitive)
 *   (--url http://127.0.0.1:8390 to point at the container; that is the default)
 *
 * A chore is "every N days from the day it was last done", so Todoist's rules are mapped
 * to the closest N: "every week" is 7, "every 2 weeks" 14, "every month" or "every 19th"
 * 30. A rule with a day of the week or month is flagged approximate, since it loses which
 * day. Yearly dates (birthdays, anniversaries: "every Oct 5", "every 9/27") are not chores
 * and are left out. The next due date is kept: lastDone is set so the chore falls due on
 * the day Todoist had it. Chores already imported (same id) are never overwritten, so a
 * re-run cannot reset a chore you have since ticked off.
 */

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const MONTHS = 'jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec'
const YEARLY = [
  new RegExp(`^every\\s+(${MONTHS})[a-z]*\\.?\\s+\\d{1,2}(st|nd|rd|th)?$`, 'i'), // every Oct 5
  new RegExp(`^every\\s+\\d{1,2}(st|nd|rd|th)?\\s+(${MONTHS})[a-z]*$`, 'i'), //     every 12th Jun
  /^every\s+\d{1,2}[/\s]\d{1,2}$/i, //                                              every 9/27, every 10 14
]
// Whole day names only: a loose prefix would take "month" for Monday.
const WEEKDAY = '(mon(day)?|tue(s(day)?)?|wed(nesday)?|thu(r(s(day)?)?)?|fri(day)?|sat(urday)?|sun(day)?)'

/**
 * The interval a Todoist repeat rule comes to.
 * Returns `{ days, approximate }`, `{ yearly: true }` for a once-a-year date, or null if unrecognised.
 */
export function intervalFromRule(rule) {
  const text = String(rule ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
  if (!text) return null
  if (YEARLY.some((pattern) => pattern.test(text))) return { yearly: true }

  if (/^(every day|daily)$/.test(text)) return { days: 1, approximate: false }
  let match = /^every (\d+) days?$/.exec(text)
  if (match) return { days: Number(match[1]), approximate: false }

  if (text === 'every week' || text === 'weekly') return { days: 7, approximate: false }
  if (text === 'every other week') return { days: 14, approximate: false }
  match = /^every (\d+) weeks?$/.exec(text)
  if (match) return { days: 7 * Number(match[1]), approximate: false }
  // A single weekday: weekly, but it forgets which day.
  if (new RegExp(`^every ${WEEKDAY}$`).test(text)) return { days: 7, approximate: true }
  // The first Friday and so on: monthly.
  if (new RegExp(`^every (\\d+(st|nd|rd|th)|first|second|third|fourth|last) ${WEEKDAY}$`).test(text)) {
    return { days: 30, approximate: true }
  }

  if (text === 'every month' || text === 'monthly') return { days: 30, approximate: false }
  match = /^every (\d+) months?$/.exec(text)
  if (match) return { days: 30 * Number(match[1]), approximate: false }
  // A day of the month ("every 19th", "every last day"): monthly.
  if (/^every (\d{1,2}(st|nd|rd|th)|last day)$/.test(text)) return { days: 30, approximate: true }

  if (text === 'every year' || text === 'yearly' || text === 'annually') return { yearly: true }
  return null
}

function addDays(key, days) {
  const [y, m, d] = key.split('-').map(Number)
  const date = new Date(y, m - 1, d + days)
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${mm}-${dd}`
}

/**
 * Splits Todoist's tasks into chores to create and tasks to leave, with the reason.
 * Finished and deleted tasks, and tasks that do not repeat, are ignored.
 */
export function planImport(tasks, exclude = null) {
  const chores = []
  const skipped = []
  for (const task of tasks) {
    if (task.checked || task.isDeleted || !task.due?.isRecurring) continue
    const name = String(task.content ?? '').trim()
    if (!name) continue
    if (exclude?.test(name)) {
      skipped.push({ name, rule: task.due.string, reason: 'excluded by name' })
      continue
    }
    const rule = task.due.string
    const interval = intervalFromRule(rule)
    if (!interval) {
      skipped.push({ name, rule, reason: 'rule not recognised' })
    } else if (interval.yearly) {
      skipped.push({ name, rule, reason: 'yearly date, not a chore' })
    } else {
      const next = String(task.due.date ?? '').slice(0, 10)
      chores.push({
        id: `todoist-${task.id}`,
        name,
        category: 'other',
        intervalDays: interval.days,
        // Falls due on the day Todoist had it; with no date it counts as never done (due today).
        lastDone: /^\d{4}-\d{2}-\d{2}$/.test(next) ? addDays(next, -interval.days) : '',
        rule,
        approximate: interval.approximate,
      })
    }
  }
  return { chores, skipped }
}

async function main(argv) {
  const flagValues = new Set(['--url', '--exclude'].filter((flag) => argv.includes(flag)).map((flag) => argv[argv.indexOf(flag) + 1]))
  const file = argv.find((arg) => !arg.startsWith('--') && !flagValues.has(arg))
  const write = argv.includes('--write')
  const urlFlag = argv.indexOf('--url')
  const base = (urlFlag >= 0 ? argv[urlFlag + 1] : 'http://127.0.0.1:8390').replace(/\/+$/, '')
  if (!file) {
    console.error('Usage: node import-todoist.js <recurring.json> [--write] [--url http://127.0.0.1:8390]')
    return 1
  }

  const data = JSON.parse(readFileSync(file, 'utf8'))
  const tasks = Array.isArray(data) ? data : (data.results ?? data.tasks ?? [])
  const excludeFlag = argv.indexOf('--exclude')
  const exclude = excludeFlag >= 0 ? new RegExp(argv[excludeFlag + 1], 'i') : null
  const { chores, skipped } = planImport(tasks, exclude)

  const byReason = new Map()
  for (const item of skipped) byReason.set(item.reason, (byReason.get(item.reason) ?? 0) + 1)
  console.log(`${chores.length} recurring task(s) would become chores:`)
  for (const chore of chores) {
    console.log(`  every ${String(chore.intervalDays).padStart(3)} days${chore.approximate ? ' ~' : '  '}  ${chore.name}   [${chore.rule}]`)
  }
  console.log(`Left out: ${[...byReason].map(([reason, count]) => `${count} ${reason}`).join(', ') || 'none'}.`)
  for (const item of skipped.filter((entry) => entry.reason === 'rule not recognised')) {
    console.log(`  not recognised: ${item.name}   [${item.rule}]`)
  }
  if (chores.some((chore) => chore.approximate)) console.log('~ means approximate: the day of the week or month is lost.')

  if (!write) {
    console.log('Preview only. Add --write to create them.')
    return 0
  }

  const existing = new Set(((await (await fetch(`${base}/chores`)).json()).chores ?? []).map((chore) => chore.id))
  let created = 0
  for (const chore of chores) {
    if (existing.has(chore.id)) continue
    const { id, rule: _rule, approximate: _approximate, ...body } = chore
    const response = await fetch(`${base}/chores/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!response.ok) {
      console.error(`Failed (${response.status}): ${chore.name}`)
      return 1
    }
    created += 1
  }
  console.log(`Created ${created} chore(s); ${chores.length - created} already existed.`)
  return 0
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2))
}
