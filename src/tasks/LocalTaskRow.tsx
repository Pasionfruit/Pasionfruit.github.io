import { useState, type ReactNode } from 'react'
import { Repeat, TriangleAlert } from 'lucide-react'
import { formatDayLabel } from '../data/todoist/dates'
import type { LocalTask } from '../data/localTasks/client'
import { EditLocalTaskForm } from './EditLocalTaskForm'
import { repeatLabel } from './parseTask'
import { SECTION_LABELS } from './sectionMeta'
import type { LocalTasksStore } from './useLocalTasks'

/** The warning on a late task: a way to move it to today or to any later day. */
function Reschedule({ task, today, store }: { task: LocalTask; today: string; store: LocalTasksStore }) {
  const [picking, setPicking] = useState(false)
  return (
    <span className="task-reschedule">
      <button
        type="button"
        className="task-late-btn"
        aria-label={`Reschedule ${task.title} to today`}
        onClick={() => void store.reschedule(task.id, today)}
      >
        Today
      </button>
      {picking ? (
        <input
          type="date"
          className="task-late-date"
          aria-label={`New date for ${task.title}`}
          min={today}
          autoFocus
          onChange={(event) => {
            if (event.target.value >= today) void store.reschedule(task.id, event.target.value)
            setPicking(false)
          }}
          onBlur={() => setPicking(false)}
        />
      ) : (
        <button
          type="button"
          className="task-late-btn"
          aria-label={`Pick a new date for ${task.title}`}
          onClick={() => setPicking(true)}
        >
          Pick date
        </button>
      )}
    </span>
  )
}

/**
 * One task of the local list. A task due before today is late: it gets the warning icon,
 * its date moves to the right of the row, and it offers to be rescheduled. Any other
 * date, and the repeat rule, sit under the title. Under All, the type is the description.
 */
export function LocalTaskRow({
  task,
  today,
  store,
  showCategory,
  grip,
}: {
  task: LocalTask
  today: string
  store: LocalTasksStore
  showCategory: boolean
  grip?: ReactNode
}) {
  const late = !task.done && Boolean(task.due) && task.due < today
  const [isEditing, setIsEditing] = useState(false)

  if (isEditing) return <EditLocalTaskForm task={task} store={store} onClose={() => setIsEditing(false)} />

  return (
    <div className="task-row" data-section={showCategory ? task.section : undefined}>
      {grip}
      <button
        type="button"
        className="task-check"
        data-priority="4"
        aria-label={`Complete ${task.title}`}
        onClick={() => void store.setDone(task.id, true)}
      />
      <div className="task-body">
        <p className="task-title">
          {late ? <TriangleAlert size={14} className="task-late-icon" aria-label="Late" role="img" /> : null}
          <button type="button" className="task-title-btn" aria-label={`Edit ${task.title}`} onClick={() => setIsEditing(true)}>
            {task.title}
          </button>
        </p>
        {showCategory ? <p className="task-desc">{SECTION_LABELS[task.section]}</p> : null}
        {(task.due && !late) || task.repeat ? (
          <p className="task-meta">
            {task.due && !late ? <span className="task-chip task-date">{formatDayLabel(task.due)}</span> : null}
            {task.repeat ? (
              <span className="task-chip task-recurring">
                <Repeat size={11} aria-hidden="true" /> {repeatLabel(task.repeat)}
              </span>
            ) : null}
          </p>
        ) : null}
      </div>
      {late ? (
        <span className="task-late-group">
          <span className="task-chip task-date is-overdue task-late-date-chip">{formatDayLabel(task.due)}</span>
          <Reschedule task={task} today={today} store={store} />
        </span>
      ) : null}
    </div>
  )
}

/** A finished task, with a way to reopen it. */
export function DoneTaskRow({ task, store, showCategory }: { task: LocalTask; store: LocalTasksStore; showCategory: boolean }) {
  return (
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
        {showCategory ? <p className="task-desc">{SECTION_LABELS[task.section]}</p> : null}
      </div>
    </div>
  )
}
