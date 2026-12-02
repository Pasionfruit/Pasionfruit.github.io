import { useCallback, useEffect, useState } from 'react'
import { listChores, saveChore, type Chore } from '../../data/chores/client'
import { localDayKey, needsAttention, sortChores, choreStatus, warningLabel } from '../../admin/chores/choreStatus'
import type { LocalTasksStore } from '../useLocalTasks'
import { LocalTaskList } from './LocalTaskList'

/**
 * The recurring chores that are due or overdue (the same list the home card
 * keeps), plus one-off chore tasks of your own. Marking a recurring chore done
 * stamps today as its last-done date, which is what makes it drop off.
 */
export function ChoresSection({ idToken, store }: { idToken: string; store: LocalTasksStore }) {
  const [chores, setChores] = useState<Chore[]>([])
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    listChores(idToken)
      .then((rows) => {
        if (cancelled) return
        setChores(rows)
        setError('')
      })
      .catch((caught) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : 'Could not load chores.')
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [idToken])

  const markDone = useCallback(
    async (chore: Chore) => {
      const next = { ...chore, lastDone: localDayKey(new Date()) }
      const snapshot = chores
      setChores((prev) => prev.map((row) => (row.id === chore.id ? next : row)))
      try {
        await saveChore(idToken, next)
        setError('')
      } catch (caught) {
        setChores(snapshot)
        setError(caught instanceof Error ? caught.message : 'Could not save the chore.')
      }
    },
    [chores, idToken],
  )

  const today = localDayKey(new Date())
  const due = sortChores(
    chores.filter((chore) => needsAttention(chore, today)),
    today,
  )

  return (
    <>
      <h3 className="tasks-subhead">Due now</h3>
      {isLoading ? <p className="sheets-meta">Loading chores…</p> : null}
      {!isLoading && !error && due.length === 0 ? <p className="tasks-empty">No chores need doing. Nice.</p> : null}
      {error ? <p className="sheets-error">{error}</p> : null}
      <ul className="task-list">
        {due.map((chore) => (
          <li key={chore.id} className="task-item" data-depth="0">
            <div className="task-row">
              <button
                type="button"
                className="task-check"
                data-priority="4"
                aria-label={`Mark ${chore.name} done`}
                onClick={() => void markDone(chore)}
              />
              <div className="task-body">
                <p className="task-title">{chore.name}</p>
                <p className="task-meta">
                  <span className={`task-chip task-date${choreStatus(chore, today).state === 'overdue' ? ' is-overdue' : ''}`}>
                    {warningLabel(choreStatus(chore, today))}
                  </span>
                </p>
              </div>
            </div>
          </li>
        ))}
      </ul>

      <h3 className="tasks-subhead">Chore tasks</h3>
      <LocalTaskList section="chores" store={store} placeholder="Add a one-off chore" />
    </>
  )
}
