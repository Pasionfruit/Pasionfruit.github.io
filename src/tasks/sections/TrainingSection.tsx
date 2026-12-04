import { Check } from 'lucide-react'
import type { GarminHealthRecord } from '../../data/sheets/types'
import { WorkoutText } from '../../training/WorkoutText'
import { describeGarminActivity } from '../../training/workoutsOfDay'
import type { LocalTasksStore } from '../useLocalTasks'
import type { WorkoutSlot } from '../useDayData'
import { LocalTaskList } from './LocalTaskList'

/**
 * The day's plan from the Training tab, each slot checked off by whatever was
 * recorded (Garmin, and Hevy through Apple Health), above training tasks of
 * your own. Tomorrow is the plan alone: nothing has been recorded for it yet.
 * The plan lives in the sheet, so this still loads when the local server is off.
 */
export function TrainingSection({
  store,
  date,
  today,
  slots,
  unplanned,
  error,
  isLoading,
  onComplete,
}: {
  store: LocalTasksStore
  date: string
  today: string
  slots: WorkoutSlot[]
  unplanned: GarminHealthRecord[]
  error: string
  isLoading: boolean
  /** Ticks a slot by hand; left out where there is no sign-in to save it with. */
  onComplete?: (slot: WorkoutSlot, done: boolean) => void
}) {
  const isToday = date === today
  const hasAnything = slots.length > 0 || unplanned.length > 0

  return (
    <>
      <h3 className="tasks-subhead">{isToday ? 'Workout of the day' : "Tomorrow's workout"}</h3>
      {isLoading ? <p className="sheets-meta">Loading training…</p> : null}
      {!isLoading && !hasAnything && !error ? (
        <p className="tasks-empty">No workout scheduled for {isToday ? 'today' : 'tomorrow'}.</p>
      ) : null}
      {error ? <p className="sheets-error">{error}</p> : null}

      <ul className="task-list">
        {slots.map((slot) => {
          const isDone = Boolean(slot.activity) || slot.completed
          // Garmin's tick is the recording itself; only a hand tick can be taken back.
          const canTick = isToday && Boolean(onComplete) && !slot.activity
          return (
          <li key={slot.label} className="task-item" data-depth="0">
            <div className={`task-row${isDone ? ' is-done' : ''}`}>
              {canTick ? (
                <button
                  type="button"
                  className={`task-check${isDone ? ' is-done' : ''}`}
                  data-priority="4"
                  aria-pressed={isDone}
                  aria-label={`${isDone ? 'Mark not done' : 'Mark done'}: ${slot.label} workout`}
                  onClick={() => onComplete?.(slot, !slot.completed)}
                />
              ) : (
                <span className={`task-check${isDone ? ' is-done' : ''}`} data-priority="4" aria-hidden="true" />
              )}
              <div className="task-body">
                <p className="task-title">
                  <span className="tasks-subtle">{slot.label} · </span>
                  <WorkoutText value={slot.workout} />
                </p>
                {isToday ? (
                  <p className="task-meta">
                    {slot.activity ? (
                      <>
                        <Check size={12} aria-hidden="true" /> {describeGarminActivity(slot.activity)}
                      </>
                    ) : slot.completed ? (
                      <>
                        <Check size={12} aria-hidden="true" /> Done
                      </>
                    ) : (
                      'Not yet'
                    )}
                  </p>
                ) : null}
              </div>
            </div>
          </li>
          )
        })}
        {unplanned.map((activity, index) => (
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
      {!isLoading && isToday && hasAnything ? (
        <p className="sheets-meta">Checked off from Garmin (syncs at 9 AM and 9 PM) and Apple Health.</p>
      ) : null}

      <LocalTaskList
        key={date}
        section="training"
        store={store}
        date={date}
        today={today}
      />
    </>
  )
}
