import type { LocalTasksStore } from '../useLocalTasks'
import { LocalTaskList } from './LocalTaskList'

/** Work has no outside source: it is only the tasks kept on this machine. */
export function WorkSection({ store, date, today }: { store: LocalTasksStore; date: string; today: string }) {
  return <LocalTaskList key={date} section="work" store={store} date={date} today={today} placeholder="Add a work task" />
}
