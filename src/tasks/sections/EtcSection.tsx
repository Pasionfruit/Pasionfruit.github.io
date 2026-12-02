import type { LocalTasksStore } from '../useLocalTasks'
import { LocalTaskList } from './LocalTaskList'

/** ETC is whatever fits nowhere else: only the tasks kept on this machine. */
export function EtcSection({ store, date, today }: { store: LocalTasksStore; date: string; today: string }) {
  return <LocalTaskList key={date} section="etc" store={store} date={date} today={today} />
}
