import type { LocalTask } from '../../data/localTasks/client'

/** Undated tasks last; otherwise soonest first, and oldest first among equals. */
export function sortOpenTasks(tasks: LocalTask[]) {
  return [...tasks].sort((a, b) => {
    if (a.due !== b.due) return !a.due ? 1 : !b.due ? -1 : a.due < b.due ? -1 : 1
    return a.createdAt < b.createdAt ? -1 : 1
  })
}
