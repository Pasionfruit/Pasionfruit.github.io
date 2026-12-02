import { useState } from 'react'
import { formatDayLabel } from '../../data/todoist/dates'
import type { TaskSection } from '../../data/localTasks/client'
import { doneTasksFor, openTasksFor, sortOpenTasks } from '../taskDay'
import type { LocalTasksStore } from '../useLocalTasks'

/**
 * One section's own tasks from the local server, for the day on screen, with a
 * one-line add form. Finished tasks fold away under a count so the list shows
 * what is left. A new task on another day starts due that day. The parent keys
 * this by day, so the form starts fresh when the day changes.
 */
export function LocalTaskList({
  section,
  store,
  date,
  today,
  placeholder = 'Add a task',
}: {
  section: TaskSection
  store: LocalTasksStore
  date: string
  today: string
  placeholder?: string
}) {
  const isToday = date === today
  const [title, setTitle] = useState('')
  const [due, setDue] = useState(isToday ? '' : date)
  const [isAdding, setIsAdding] = useState(false)

  const open = sortOpenTasks(openTasksFor(store.tasks, section, date, today))
  const done = doneTasksFor(store.tasks, section, date, today)

  async function handleAdd() {
    const trimmed = title.trim()
    if (!trimmed || isAdding) return
    setIsAdding(true)
    const added = await store.add({ title: trimmed, section, due })
    setIsAdding(false)
    if (added) setTitle('')
  }

  return (
    <>
      {!store.offline && !store.isLoading && open.length === 0 ? (
        <p className="tasks-empty">{isToday ? 'Nothing here yet.' : 'Nothing due this day.'}</p>
      ) : null}

      <ul className="task-list">
        {open.map((task) => (
          <li key={task.id} className="task-item" data-depth="0">
            <div className="task-row">
              <button
                type="button"
                className="task-check"
                data-priority="4"
                aria-label={`Complete ${task.title}`}
                onClick={() => void store.setDone(task.id, true)}
              />
              <div className="task-body">
                <p className="task-title">{task.title}</p>
                {task.due ? (
                  <p className="task-meta">
                    <span className={`task-chip task-date${task.due < today ? ' is-overdue' : ''}`}>
                      {formatDayLabel(task.due)}
                    </span>
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                className="task-btn"
                aria-label={`Delete ${task.title}`}
                onClick={() => void store.remove(task.id)}
              >
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>

      {done.length > 0 ? (
        <details className="task-done-fold">
          <summary>Done ({done.length})</summary>
          <ul className="task-list">
            {done.map((task) => (
              <li key={task.id} className="task-item" data-depth="0">
                <div className="task-row is-done">
                  <button
                    type="button"
                    className="task-check is-done"
                    data-priority="4"
                    aria-label={`Reopen ${task.title}`}
                    onClick={() => void store.setDone(task.id, false)}
                  />
                  <div className="task-body">
                    <p className="task-title">{task.title}</p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <form
        className="task-add-form is-inline-add"
        onSubmit={(event) => {
          event.preventDefault()
          void handleAdd()
        }}
      >
        <input
          className="task-input"
          value={title}
          placeholder={placeholder}
          aria-label={`New ${section} task`}
          disabled={store.offline}
          onChange={(event) => setTitle(event.target.value)}
        />
        <input
          className="task-input"
          type="date"
          value={due}
          aria-label={`Due date for new ${section} task`}
          disabled={store.offline}
          onChange={(event) => setDue(event.target.value)}
        />
        <button type="submit" className="task-btn is-primary" disabled={store.offline || isAdding || !title.trim()}>
          Add
        </button>
      </form>
    </>
  )
}
