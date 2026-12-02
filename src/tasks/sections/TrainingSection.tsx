import { useEffect, useMemo, useState } from 'react'
import { Check } from 'lucide-react'
import { getGarminHealth, getTrainingRecords } from '../../data/sheets/repositories'
import type { GarminHealthRecord, TrainingRecord } from '../../data/sheets/types'
import { WorkoutText } from '../../training/WorkoutText'
import { mergeTrainingLog } from '../../training/trainingPlan'
import { describeGarminActivity, pairPlanWithGarmin, toDateOnlyKey } from '../../training/workoutsOfDay'
import type { LocalTasksStore } from '../useLocalTasks'
import { LocalTaskList } from './LocalTaskList'

/**
 * Today's plan from the Training tab, each slot checked off by whatever Garmin
 * recorded (the same pairing the home card uses), above training tasks of your
 * own. The plan lives in the sheet, so it still loads when the local server is
 * off.
 */
export function TrainingSection({ store }: { store: LocalTasksStore }) {
  const [trainingRows, setTrainingRows] = useState<TrainingRecord[]>([])
  const [garminRows, setGarminRows] = useState<GarminHealthRecord[]>([])
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  const todayKey = toDateOnlyKey(new Date().toISOString())

  useEffect(() => {
    let cancelled = false
    Promise.allSettled([getTrainingRecords(), getGarminHealth()]).then(([training, garmin]) => {
      if (cancelled) return
      if (training.status === 'fulfilled') setTrainingRows(mergeTrainingLog(training.value))
      if (garmin.status === 'fulfilled') setGarminRows(garmin.value)
      setError(training.status === 'rejected' ? 'Could not load the training plan.' : '')
      setIsLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const workouts = useMemo(
    () =>
      pairPlanWithGarmin(
        trainingRows.find((row) => toDateOnlyKey(row.date) === todayKey),
        garminRows.filter((row) => String(row.date ?? '').slice(0, 10) === todayKey),
      ),
    [trainingRows, garminRows, todayKey],
  )

  const slots = workouts.planned
    .map((slot, index) => ({ ...slot, label: index === 0 ? 'Morning' : 'Evening' }))
    .filter((slot) => slot.isPlanned)
  const hasAnything = slots.length > 0 || workouts.unplanned.length > 0

  return (
    <>
      <h3 className="tasks-subhead">Workout of the day</h3>
      {isLoading ? <p className="sheets-meta">Loading training…</p> : null}
      {!isLoading && !hasAnything && !error ? <p className="tasks-empty">No workout scheduled for today.</p> : null}
      {error ? <p className="sheets-error">{error}</p> : null}

      <ul className="task-list">
        {slots.map((slot) => (
          <li key={slot.label} className="task-item" data-depth="0">
            <div className={`task-row${slot.activity ? ' is-done' : ''}`}>
              <span className={`task-check${slot.activity ? ' is-done' : ''}`} data-priority="4" aria-hidden="true" />
              <div className="task-body">
                <p className="task-title">
                  <span className="tasks-subtle">{slot.label} · </span>
                  <WorkoutText value={slot.workout} />
                </p>
                <p className="task-meta">
                  {slot.activity ? (
                    <>
                      <Check size={12} aria-hidden="true" /> {describeGarminActivity(slot.activity)}
                    </>
                  ) : (
                    'Not yet'
                  )}
                </p>
              </div>
            </div>
          </li>
        ))}
        {workouts.unplanned.map((activity, index) => (
          <li key={activity.activity_id || `unplanned-${index}`} className="task-item" data-depth="0">
            <div className="task-row is-done">
              <span className="task-check is-done" data-priority="4" aria-hidden="true" />
              <div className="task-body">
                <p className="task-title">Unplanned</p>
                <p className="task-meta">
                  <Check size={12} aria-hidden="true" /> {describeGarminActivity(activity)}
                </p>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {!isLoading && hasAnything ? (
        <p className="sheets-meta">Checked off from Garmin, which syncs at 9 AM and 9 PM.</p>
      ) : null}

      <h3 className="tasks-subhead">Training tasks</h3>
      <LocalTaskList section="training" store={store} placeholder="Add a training task, like book a session" />
    </>
  )
}
