/**
 * The hourly plan: time blocks on a day, kept in their own JSON file next to the
 * tasks. A block is a span of one day with a title; it may point at a task
 * (`taskId`) so the plan and the list stay one thing, or stand alone.
 *
 * Times are 'HH:MM' strings in the planner's local time, in 15-minute steps, so
 * they compare correctly as text. A day's blocks may not overlap: the planner
 * draws one column, and two things at once is a planning mistake to flag now,
 * not to find later.
 */

import { randomUUID } from 'node:crypto'
import { readList, SECTIONS, TaskInputError, writeList } from './store.js'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^(\d{2}):(\d{2})$/
const STEP = 15
const MAX_TITLE = 300

export function readBlocks(file) {
  return readList(file)
}

function cleanTitle(value) {
  const title = String(value ?? '').trim().slice(0, MAX_TITLE)
  if (!title) throw new TaskInputError('A block needs a title.')
  return title
}

function cleanDate(value) {
  const date = String(value ?? '')
  if (!DATE_RE.test(date)) throw new TaskInputError('date must be YYYY-MM-DD.')
  return date
}

/** Minutes since midnight for 'HH:MM' on the 15-minute grid; 24:00 is the end of the day. */
export function minutesOf(value, label) {
  const match = TIME_RE.exec(String(value ?? ''))
  const minutes = match ? Number(match[1]) * 60 + Number(match[2]) : NaN
  if (!match || Number(match[2]) >= 60 || minutes > 24 * 60 || minutes % STEP !== 0) {
    throw new TaskInputError(`${label} must be a time like 09:30, in ${STEP}-minute steps.`)
  }
  return minutes
}

function cleanSection(value) {
  const section = String(value ?? '')
  if (section && !SECTIONS.includes(section)) {
    throw new TaskInputError(`section must be empty or one of: ${SECTIONS.join(', ')}.`)
  }
  return section
}

function validateSpan(block, others) {
  const start = minutesOf(block.start, 'start')
  const end = minutesOf(block.end, 'end')
  if (start >= 24 * 60) throw new TaskInputError('start must be before the end of the day.')
  if (end <= start) throw new TaskInputError('A block must end after it starts.')

  const clash = others.find(
    (other) => other.date === block.date && start < minutesOf(other.end, 'end') && end > minutesOf(other.start, 'start'),
  )
  if (clash) throw new TaskInputError(`That overlaps "${clash.title}" (${clash.start}–${clash.end}).`)
}

export function createBlock(file, input) {
  const blocks = readBlocks(file)
  const block = {
    id: randomUUID(),
    date: cleanDate(input.date),
    start: String(input.start ?? ''),
    end: String(input.end ?? ''),
    title: cleanTitle(input.title),
    section: cleanSection(input.section),
    taskId: String(input.taskId ?? '').slice(0, 64),
    owner: input.owner === 'ciara' ? 'ciara' : 'abe',
    done: false,
  }
  validateSpan(block, blocks)
  writeList(file, [...blocks, block])
  return block
}

/** Changes only the fields the patch names; returns the block, or null if there is none. */
export function updateBlock(file, id, patch) {
  const blocks = readBlocks(file)
  const index = blocks.findIndex((block) => block.id === id)
  if (index === -1) return null

  const next = { ...blocks[index] }
  if ('title' in patch) next.title = cleanTitle(patch.title)
  if ('date' in patch) next.date = cleanDate(patch.date)
  if ('start' in patch) next.start = String(patch.start ?? '')
  if ('end' in patch) next.end = String(patch.end ?? '')
  if ('section' in patch) next.section = cleanSection(patch.section)
  if ('done' in patch) next.done = Boolean(patch.done)

  validateSpan(
    next,
    blocks.filter((block) => block.id !== id),
  )
  blocks[index] = next
  writeList(file, blocks)
  return next
}

export function deleteBlock(file, id) {
  const blocks = readBlocks(file)
  const kept = blocks.filter((block) => block.id !== id)
  if (kept.length === blocks.length) return false
  writeList(file, kept)
  return true
}

/** A deleted task takes its scheduled blocks with it, so the plan never points at nothing. */
export function deleteBlocksForTask(file, taskId) {
  const blocks = readBlocks(file)
  const kept = blocks.filter((block) => block.taskId !== taskId)
  if (kept.length !== blocks.length) writeList(file, kept)
  return blocks.length - kept.length
}
