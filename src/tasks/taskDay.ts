import type { LocalTask, TaskSection } from '../data/localTasks/client'
import { localDayKey } from '../admin/chores/choreStatus'

/** The filter the Tasks page offers: every kind of task, or one. */
export type TypeFilter = 'all' | TaskSection

/** Whether a section shows under the chosen filter. */
export function matchesFilter(filter: TypeFilter, section: TaskSection | '') {
  return filter === 'all' || filter === section
}

/**
 * The open tasks of a section that belong to a day. Today also carries what
 * slipped (due earlier) and what has no date, because "nothing due" is not the
 * same as "nothing to do"; any other day shows only what is due that day.
 */
export function openTasksFor(tasks: LocalTask[], section: TaskSection, date: string, today: string) {
  return tasks.filter((task) => {
    if (task.section !== section || task.done) return false
    return date === today ? !task.due || task.due <= today : task.due === date
  })
}

/** The open tasks of every section for the day, in the order the list holds them. */
export function openTasksForAll(tasks: LocalTask[], date: string, today: string) {
  return tasks.filter((task) => !task.done && (date === today ? !task.due || task.due <= today : task.due === date))
}

/** Finished tasks of every section worth showing on the day. */
export function doneTasksForAll(tasks: LocalTask[], date: string, today: string) {
  return tasks.filter((task) => {
    if (!task.done) return false
    if (date !== today) return task.due === date
    return Boolean(task.doneAt) && localDayKey(new Date(task.doneAt)) === today
  })
}

/**
 * Finished tasks worth showing on the day: today, what was ticked off today;
 * any other day, what was due then.
 */
export function doneTasksFor(tasks: LocalTask[], section: TaskSection, date: string, today: string) {
  return tasks.filter((task) => {
    if (task.section !== section || !task.done) return false
    if (date !== today) return task.due === date
    return Boolean(task.doneAt) && localDayKey(new Date(task.doneAt)) === today
  })
}

/** Undated tasks last; otherwise soonest first, and oldest first among equals. */
export function sortOpenTasks(tasks: LocalTask[]) {
  return [...tasks].sort((a, b) => {
    if (a.due !== b.due) return !a.due ? 1 : !b.due ? -1 : a.due < b.due ? -1 : 1
    return a.createdAt < b.createdAt ? -1 : 1
  })
}
