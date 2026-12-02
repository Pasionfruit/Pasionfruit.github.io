import type { LocalTasksStore } from '../useLocalTasks'
import { LocalTaskList } from './LocalTaskList'

/** Work has no outside source: it is only the tasks kept on this machine. */
export function WorkSection({ store }: { store: LocalTasksStore }) {
  return <LocalTaskList section="work" store={store} placeholder="Add a work task" />
}
