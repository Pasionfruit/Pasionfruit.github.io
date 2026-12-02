import { useState } from 'react'
import type { Chore } from '../../data/chores/client'
import { ChoresCard } from '../../admin/chores/ChoresCard'
import { choreStatus, needsAttention, sortChores, warningLabel } from '../../admin/chores/choreStatus'
import type { LocalTasksStore } from '../useLocalTasks'
import { LocalTaskList } from './LocalTaskList'

/**
 * The recurring chores that are due or overdue on the day (the same list the
 * home card keeps), plus one-off chore tasks of your own. Marking a recurring
 * chore done stamps today as its last-done date, which is what makes it drop
 * off, so tomorrow's list is for looking ahead and has nothing to tick.
 */
export function ChoresSection({
  store,
  date,
  today,
  chores,
  error,
  isLoading,
  onMarkDone,
  idToken,
  onChoresChanged,
}: {
  store: LocalTasksStore
  date: string
  today: string
  chores: Chore[]
  error: string
  isLoading: boolean
  onMarkDone: (chore: Chore) => void
  /** For the chore card's backlog, which is still kept in the db Worker. */
  idToken: string
  /** After a chore is added, edited or removed in the manager, so this list can re-read. */
  onChoresChanged: () => void
}) {
  const [managing, setManaging] = useState(false)
  const isToday = date === today
  const due = sortChores(
    chores.filter((chore) => needsAttention(chore, date)),
    date,
  )

  return (
    <>
      <h3 className="tasks-subhead">{isToday ? 'Due now' : 'Due by tomorrow'}</h3>
      {isLoading ? <p className="sheets-meta">Loading chores…</p> : null}
      {!isLoading && !error && due.length === 0 ? (
        <p className="tasks-empty">{isToday ? 'No chores need doing. Nice.' : 'Nothing falls due by tomorrow.'}</p>
      ) : null}
      {error ? <p className="sheets-error">{error}</p> : null}
      <ul className="task-list">
        {due.map((chore) => {
          const status = choreStatus(chore, date)
          return (
            <li key={chore.id} className="task-item" data-depth="0">
              <div className="task-row">
                {isToday ? (
                  <button
                    type="button"
                    className="task-check"
                    data-priority="4"
                    aria-label={`Mark ${chore.name} done`}
                    onClick={() => onMarkDone(chore)}
                  />
                ) : (
                  <span className="task-check" data-priority="4" aria-hidden="true" />
                )}
                <div className="task-body">
                  <p className="task-title">{chore.name}</p>
                  <p className="task-meta">
                    <span className={`task-chip task-date${status.state === 'overdue' ? ' is-overdue' : ''}`}>
                      {warningLabel(status)}
                    </span>
                  </p>
                </div>
              </div>
            </li>
          )
        })}
      </ul>

      <LocalTaskList key={date} section="chores" store={store} date={date} today={today} />

      <details className="tasks-manage" onToggle={(event) => setManaging((event.currentTarget as HTMLDetailsElement).open)}>
        <summary>Manage recurring chores</summary>
        {managing ? <ChoresCard title="Recurring chores" idToken={idToken} onChange={onChoresChanged} /> : null}
      </details>
    </>
  )
}
