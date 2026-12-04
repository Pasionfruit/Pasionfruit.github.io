/**
 * The Tasks page's own task list: one JSON file on this machine.
 *
 * Plain functions over a file path, no HTTP, so the rules (what a task is, what
 * a write may change) are testable without a server. Writes go to a temp file
 * and are renamed over the real one, so a crash mid-write cannot leave half a
 * file; a single process owns the file, which is why synchronous fs is fine.
 */

import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

import { PEOPLE } from './people.js'
import { firstDue, nextDueAfter, UNITS } from './recurrence.js'

export const SECTIONS = ['food', 'training', 'chores', 'work', 'etc']

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const MAX_TITLE = 300

export class TaskInputError extends Error {}

/** The same read, under the name the task code and its tests use. */
export const readTasks = readList

export function readList(file) {
  if (!existsSync(file)) return []
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    return Array.isArray(parsed) ? parsed : []
  } catch {
    // An unreadable file is a loud failure, not an empty list: returning [] here
    // would let the next write replace the damaged file and lose what is in it.
    throw new Error(`Task file ${file} is not valid JSON. Fix or move it; nothing was changed.`)
  }
}

export function writeList(file, tasks) {
  mkdirSync(dirname(file), { recursive: true })
  const temp = `${file}.tmp`
  writeFileSync(temp, JSON.stringify(tasks, null, 2))
  renameSync(temp, file)
}

function cleanTitle(value) {
  const title = String(value ?? '').trim().slice(0, MAX_TITLE)
  if (!title) throw new TaskInputError('A task needs a title.')
  return title
}

function cleanSection(value) {
  if (!SECTIONS.includes(value)) throw new TaskInputError(`section must be one of: ${SECTIONS.join(', ')}.`)
  return value
}

/** '' means no due date. */
function cleanDue(value) {
  const due = String(value ?? '')
  if (due && !DATE_RE.test(due)) throw new TaskInputError('due must be YYYY-MM-DD or empty.')
  return due
}

/** A repeat rule, or null for none. */
function cleanRepeat(value) {
  if (value === null || value === undefined || value === '') return null
  const every = Number(value.every)
  if (!UNITS.includes(value.unit) || !Number.isInteger(every) || every < 1 || every > 365) {
    throw new TaskInputError('repeat needs a unit (day, week, month, year) and an every of 1 to 365.')
  }
  const rule = { unit: value.unit, every }
  if (value.weekdays !== undefined) {
    const days = value.weekdays
    if (value.unit !== 'week' || !Array.isArray(days) || days.some((day) => !Number.isInteger(day) || day < 0 || day > 6)) {
      throw new TaskInputError('weekdays are 0 (Sunday) to 6 and only go with a weekly repeat.')
    }
    rule.weekdays = [...new Set(days)].sort((a, b) => a - b)
  }
  return rule
}

export function createTask(file, input, now = new Date()) {
  const repeat = input.repeat ? cleanRepeat(input.repeat) : null
  let due = cleanDue(input.due)
  if (repeat && !due) {
    const today = DATE_RE.test(input.today ?? '') ? input.today : now.toISOString().slice(0, 10)
    due = firstDue(today, repeat)
  }
  const task = {
    id: randomUUID(),
    title: cleanTitle(input.title),
    section: cleanSection(input.section),
    due,
    owner: PEOPLE.includes(input.owner) ? input.owner : 'abe',
    ...(repeat ? { repeat } : {}),
    done: false,
    doneAt: '',
    createdAt: now.toISOString(),
  }
  writeList(file, [...readList(file), task])
  return task
}

/** Changes only the fields the patch names; returns the task, or null if there is none. */
export function updateTask(file, id, patch, now = new Date()) {
  const tasks = readList(file)
  const index = tasks.findIndex((task) => task.id === id)
  if (index === -1) return null

  const next = { ...tasks[index] }
  if ('title' in patch) next.title = cleanTitle(patch.title)
  if ('section' in patch) next.section = cleanSection(patch.section)
  if ('due' in patch) next.due = cleanDue(patch.due)
  if ('repeat' in patch) {
    next.repeat = cleanRepeat(patch.repeat)
    if (!next.repeat) delete next.repeat
  }
  if ('done' in patch) {
    if (patch.done && next.repeat) {
      // A repeating task is never finished: ticking it moves it to its next date and keeps it open.
      const today = DATE_RE.test(patch.today ?? '') ? patch.today : now.toISOString().slice(0, 10)
      const from = next.due || today
      next.due = nextDueAfter(from, next.repeat, from > today ? from : today)
      next.done = false
      next.doneAt = ''
    } else {
      next.done = Boolean(patch.done)
      next.doneAt = next.done ? now.toISOString() : ''
    }
  }

  tasks[index] = next
  writeList(file, tasks)
  return next
}

/**
 * Drops finished tasks once the day after they were ticked has gone by: done on the 3rd, gone from
 * the start of the 5th. (The page already hides a done task the next day; this clears the file.)
 * Days are the server's local days, so the container's TZ decides when midnight is.
 */
export function purgeDone(file, now = new Date()) {
  const tasks = readList(file)
  const cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime()
  const kept = tasks.filter((task) => !(task.done && task.doneAt && new Date(task.doneAt).getTime() < cutoff))
  if (kept.length !== tasks.length) writeList(file, kept)
  return tasks.length - kept.length
}

export function deleteTask(file, id) {
  const tasks = readList(file)
  const kept = tasks.filter((task) => task.id !== id)
  if (kept.length === tasks.length) return false
  writeList(file, kept)
  return true
}

/**
 * Puts the listed tasks in the given order. The tasks keep the slots in the file they
 * already hold between them, so tasks not named (another day's, a section's) do not move.
 */
export function reorderTasks(file, ids) {
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) throw new TaskInputError('ids must be a list of task ids.')
  const tasks = readList(file)
  const byId = new Map(tasks.map((task) => [task.id, task]))
  const named = [...new Set(ids)].filter((id) => byId.has(id))
  const slots = tasks.map((task, index) => (named.includes(task.id) ? index : -1)).filter((index) => index !== -1)
  const next = [...tasks]
  named.forEach((id, position) => {
    next[slots[position]] = byId.get(id)
  })
  writeList(file, next)
  return next
}
