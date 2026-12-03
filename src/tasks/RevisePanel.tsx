import { useState, type ReactNode } from 'react'
import { Repeat } from 'lucide-react'
import { ChoresCard } from '../admin/chores/ChoresCard'
import type { LocalTask, TaskSection } from '../data/localTasks/client'
import { formatDayLabel } from '../data/todoist/dates'
import { AddLocalTaskForm } from './AddLocalTaskForm'
import { EditLocalTaskForm } from './EditLocalTaskForm'
import { repeatLabel } from './parseTask'
import type { LocalTasksStore } from './useLocalTasks'

type Area = 'chores' | 'events' | 'training' | 'work'

const AREAS: { id: Area; label: string }[] = [
  { id: 'chores', label: 'Chores' },
  { id: 'events', label: 'Birthdays and events' },
  { id: 'training', label: 'Training' },
  { id: 'work', label: 'Work' },
]

/** Month and day of a due date, so a year of birthdays reads in calendar order. */
const monthDay = (due: string) => due.slice(5)

/** A task to look over: its name opens the editor; there is no tick, so nothing is finished by accident. */
function ReviseRow({ task, store }: { task: LocalTask; store: LocalTasksStore }) {
  const [isEditing, setIsEditing] = useState(false)
  if (isEditing) return <EditLocalTaskForm task={task} store={store} onClose={() => setIsEditing(false)} />
  return (
    <li className="revise-row">
      <button type="button" className="task-title-btn" aria-label={`Edit ${task.title}`} onClick={() => setIsEditing(true)}>
        {task.title}
      </button>
      <span className="revise-meta">
        {task.due ? <span className="task-chip task-date">{formatDayLabel(task.due)}</span> : null}
        {task.repeat ? (
          <span className="task-chip task-recurring">
            <Repeat size={11} aria-hidden="true" /> {repeatLabel(task.repeat)}
          </span>
        ) : null}
      </span>
    </li>
  )
}

function ReviseTasks({
  tasks,
  store,
  section,
  empty,
}: {
  tasks: LocalTask[]
  store: LocalTasksStore
  section: TaskSection
  empty: string
}) {
  return (
    <>
      {tasks.length === 0 ? <p className="tasks-empty">{empty}</p> : null}
      <ul className="revise-list">
        {tasks.map((task) => (
          <ReviseRow key={task.id} task={task} store={store} />
        ))}
      </ul>
      <AddLocalTaskForm store={store} defaultSection={section} defaultDue="" />
    </>
  )
}

/**
 * Revise: one place to look over and change the things that repeat or wait. Chores opens the
 * recurring chore list, Birthdays and events the yearly and monthly dates, Training the pasted
 * week plan, and Work every open work task whatever its day.
 */
export function RevisePanel({
  store,
  onChoresChanged,
  training,
}: {
  store: LocalTasksStore
  onChoresChanged: () => void
  /** The training editor, which needs the sign-in; left out where there is none. */
  training?: ReactNode
}) {
  const [area, setArea] = useState<Area>('chores')
  const open = store.tasks.filter((task) => !task.done)
  const events = open
    .filter((task) => task.repeat?.unit === 'year' || task.repeat?.unit === 'month')
    .sort((a, b) => (a.repeat?.unit === b.repeat?.unit ? monthDay(a.due).localeCompare(monthDay(b.due)) : a.repeat?.unit === 'year' ? -1 : 1))
  const work = open.filter((task) => task.section === 'work')

  return (
    <section className="revise-panel" aria-label="Revise">
      <div className="tasks-filters" role="group" aria-label="What to revise">
        {AREAS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            className={`tasks-filter${area === entry.id ? ' is-active' : ''}`}
            aria-pressed={area === entry.id}
            onClick={() => setArea(entry.id)}
          >
            {entry.label}
          </button>
        ))}
      </div>

      {area === 'chores' ? <ChoresCard title="Recurring chores" onChange={onChoresChanged} /> : null}
      {area === 'events' ? (
        <ReviseTasks tasks={events} store={store} section="etc" empty="No birthdays or yearly events yet." />
      ) : null}
      {area === 'training' ? (
        training ?? <p className="tasks-empty">Sign in as admin to change the training plan.</p>
      ) : null}
      {area === 'work' ? <ReviseTasks tasks={work} store={store} section="work" empty="No open work tasks." /> : null}
    </section>
  )
}
