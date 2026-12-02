import type { DayBlock } from '../data/localTasks/client'

/** The hours the planner always shows; blocks outside them stretch the range. */
export const DEFAULT_START_HOUR = 6
export const DEFAULT_END_HOUR = 22

export const STEP_MINUTES = 15
export const DURATIONS = [15, 30, 45, 60, 90, 120, 180, 240]

export function toMinutes(time: string) {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

/** 570 → '09:30'; 1440 → '24:00'. */
export function toTime(minutes: number) {
  const clamped = Math.min(24 * 60, Math.max(0, minutes))
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`
}

/** '13:30' → '1:30 PM'; '24:00' → '12 AM'. */
export function formatTime(time: string) {
  const minutes = toMinutes(time) % (24 * 60)
  const hours24 = Math.floor(minutes / 60)
  const rest = minutes % 60
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12
  return `${hours12}${rest ? `:${String(rest).padStart(2, '0')}` : ''} ${hours24 < 12 ? 'AM' : 'PM'}`
}

/** The end of a block that starts at `start` and lasts `duration` minutes, held to the end of the day. */
export function endAfter(start: string, duration: number) {
  return toTime(toMinutes(start) + duration)
}

/** The first 15-minute mark at or after `now`, as 'HH:MM'. */
export function nextQuarter(now: Date) {
  const minutes = now.getHours() * 60 + now.getMinutes()
  return toTime(Math.ceil(minutes / STEP_MINUTES) * STEP_MINUTES)
}

/** Whole hours the timeline spans: the default day, widened to hold every block. */
export function plannerRange(blocks: Pick<DayBlock, 'start' | 'end'>[]) {
  let startHour = DEFAULT_START_HOUR
  let endHour = DEFAULT_END_HOUR
  for (const block of blocks) {
    startHour = Math.min(startHour, Math.floor(toMinutes(block.start) / 60))
    endHour = Math.max(endHour, Math.ceil(toMinutes(block.end) / 60))
  }
  return { startHour, endHour: Math.min(24, endHour) }
}

/** Where a block sits in the timeline, as percentages of its height. */
export function blockPosition(block: Pick<DayBlock, 'start' | 'end'>, range: { startHour: number; endHour: number }) {
  const total = (range.endHour - range.startHour) * 60
  const top = ((toMinutes(block.start) - range.startHour * 60) / total) * 100
  const height = ((toMinutes(block.end) - toMinutes(block.start)) / total) * 100
  return { top, height }
}

/** Where 'now' sits, or null when it falls outside the timeline. */
export function nowPosition(now: Date, range: { startHour: number; endHour: number }) {
  const minutes = now.getHours() * 60 + now.getMinutes()
  const total = (range.endHour - range.startHour) * 60
  const offset = minutes - range.startHour * 60
  return offset < 0 || offset > total ? null : (offset / total) * 100
}

export function sortBlocks<T extends Pick<DayBlock, 'start'>>(blocks: T[]) {
  return [...blocks].sort((a, b) => toMinutes(a.start) - toMinutes(b.start))
}
