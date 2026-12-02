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

export function createTask(file, input, now = new Date()) {
  const task = {
    id: randomUUID(),
    title: cleanTitle(input.title),
    section: cleanSection(input.section),
    due: cleanDue(input.due),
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
  if ('done' in patch) {
    next.done = Boolean(patch.done)
    next.doneAt = next.done ? now.toISOString() : ''
  }

  tasks[index] = next
  writeList(file, tasks)
  return next
}

export function deleteTask(file, id) {
  const tasks = readList(file)
  const kept = tasks.filter((task) => task.id !== id)
  if (kept.length === tasks.length) return false
  writeList(file, kept)
  return true
}
