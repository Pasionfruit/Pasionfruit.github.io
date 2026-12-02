import type { TaskSection } from '../../data/localTasks/client'
import { DoneTaskRow, LocalTaskRow } from '../LocalTaskRow'
import { SortableList } from '../SortableList'
import { doneTasksFor, openTasksFor } from '../taskDay'
import type { LocalTasksStore } from '../useLocalTasks'

/**
 * One section's own tasks from the local server, for the day on screen, in the order
 * the user has put them (drag a row's grip to move it). Finished tasks fold away under
 * a count so the list shows what is left. The parent keys this by day.
 */
export function LocalTaskList({
  section,
  store,
  date,
  today,
}: {
  section: TaskSection
  store: LocalTasksStore
  date: string
  today: string
}) {
  const isToday = date === today
  const open = openTasksFor(store.tasks, section, date, today)
  const done = doneTasksFor(store.tasks, section, date, today)

  return (
    <>
      {!store.offline && !store.isLoading && open.length === 0 ? (
        <p className="tasks-empty">{isToday ? 'Nothing here yet.' : 'Nothing due this day.'}</p>
      ) : null}

      <SortableList items={open} label={(task) => task.title} onReorder={(ids) => void store.reorder(ids)}>
        {(task, grip) => <LocalTaskRow task={task} today={today} store={store} showCategory={false} grip={grip} />}
      </SortableList>

      {done.length > 0 ? (
        <details className="task-done-fold">
          <summary>Done ({done.length})</summary>
          <ul className="task-list">
            {done.map((task) => (
              <li key={task.id} className="task-item" data-depth="0">
                <DoneTaskRow task={task} store={store} showCategory={false} />
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </>
  )
}
