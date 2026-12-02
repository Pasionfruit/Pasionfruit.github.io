/**
 * Recurring chores: one JSON file on this machine, beside the tasks.
 *
 * A chore repeats every `intervalDays` days from `lastDone`; the site works out
 * what is due. Same file rules as store.js (atomic writes, a damaged file is a
 * loud failure, not an empty list). This replaces the chores that used to live
 * in the db Worker, so nothing here needs a login.
 */

import { readList, TaskInputError, writeList } from './store.js'

export const CHORE_CATEGORIES = ['kitchen', 'laundry', 'hygiene', 'cats', 'technical', 'other']

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const MAX_NAME = 200
const MAX_INTERVAL = 3650

export const readChores = readList

function cleanName(value) {
  const name = String(value ?? '').trim().slice(0, MAX_NAME)
  if (!name) throw new TaskInputError('A chore needs a name.')
  return name
}

function cleanCategory(value) {
  if (!CHORE_CATEGORIES.includes(value)) {
    throw new TaskInputError(`category must be one of: ${CHORE_CATEGORIES.join(', ')}.`)
  }
  return value
}

function cleanInterval(value) {
  const days = Number(value)
  if (!Number.isInteger(days) || days < 1 || days > MAX_INTERVAL) {
    throw new TaskInputError(`intervalDays must be a whole number from 1 to ${MAX_INTERVAL}.`)
  }
  return days
}

/** '' means never done. */
function cleanLastDone(value) {
  const day = String(value ?? '')
  if (day && !DATE_RE.test(day)) throw new TaskInputError('lastDone must be YYYY-MM-DD or empty.')
  return day
}

function cleanId(value) {
  const id = String(value ?? '').trim()
  if (!id || id.length > 100 || /[\s/\\]/.test(id)) throw new TaskInputError('A chore needs a plain id.')
  return id
}

/**
 * Creates the chore with this id, or replaces it whole if it exists. The whole chore
 * is always sent, so a save can never leave a half-updated one.
 */
export function saveChore(file, id, input, owner = 'abe') {
  const chore = {
    id: cleanId(id),
    name: cleanName(input.name),
    category: cleanCategory(input.category),
    intervalDays: cleanInterval(input.intervalDays),
    lastDone: cleanLastDone(input.lastDone),
    owner,
  }
  const chores = readChores(file)
  const index = chores.findIndex((existing) => existing.id === chore.id)
  // A chore stays on the list it was made on, whoever saves it.
  if (index !== -1 && chores[index].owner) chore.owner = chores[index].owner
  if (index === -1) chores.push(chore)
  else chores[index] = chore
  writeList(file, chores)
  return chore
}

/** Removes the chore; false if there was none. */
export function deleteChore(file, id) {
  const chores = readChores(file)
  const kept = chores.filter((chore) => chore.id !== id)
  if (kept.length === chores.length) return false
  writeList(file, kept)
  return true
}
