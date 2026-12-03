import { useState, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import type { Chore } from '../data/chores/client'
import type { PlannedMeal } from '../data/localTasks/client'
import { choreStatus, sortChores, warningLabel } from '../admin/chores/choreStatus'
import { describeGarminActivity } from '../training/workoutsOfDay'
import { WorkoutText } from '../training/WorkoutText'
import { DoneTaskRow, LocalTaskRow } from './LocalTaskRow'
import { applyOrder } from './localOrder'
import { SortableList } from './SortableList'
import { SECTION_LABELS } from './sectionMeta'
import { doneTasksForAll, openTasksForAll } from './taskDay'
import type { useChores, useMeals, useTraining } from './useDayData'
import type { LocalTasksStore } from './useLocalTasks'

type Food = ReturnType<typeof useMeals>
type Training = ReturnType<typeof useTraining>
type Chores = ReturnType<typeof useChores>

function mealTime(meal: PlannedMeal) {
  const minutes = (meal.prepTimeMinutes ?? 0) + (meal.cookTimeMinutes ?? 0)
  return minutes > 0 ? `${minutes} min` : ''
}

function Plain({
  title,
  category,
  detail,
  check,
  grip,
  done,
  section,
}: {
  title: React.ReactNode
  category: string
  detail?: React.ReactNode
  check?: React.ReactNode
  grip: React.ReactNode
  done?: boolean
  section?: string
}) {
  return (
    <div className={`task-row${done ? ' is-done' : ''}`} data-section={section}>
      {grip}
      {check}
      <div className="task-body">
        <p className="task-title">{title}</p>
        <p className="task-desc">{category}</p>
        {detail ? <p className="task-meta">{detail}</p> : null}
      </div>
    </div>
  )
}

type Entry = { id: string; name: string; render: (grip: ReactNode) => ReactNode }

const ORDER_KEY = 'tasks-all-order'

function savedOrder(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(ORDER_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

/** Remembers the order shown, keeping what was saved for other days after it. */
function saveOrder(ids: string[]) {
  try {
    const rest = savedOrder().filter((id) => !ids.includes(id))
    window.localStorage.setItem(ORDER_KEY, JSON.stringify([...ids, ...rest].slice(0, 400)))
  } catch {
    // Not saved this time.
  }
}

/**
 * Everything for the day in one list, with each item's type as a small description under
 * it. Meals, workouts and due chores come first, then your tasks, and every row can be
 * dragged by its grip into any order.
 */
export function AllTasksList({
  store,
  date,
  today,
  day,
  food,
  training,
  chores,
  dueChores,
  online,
  onMarkChoreDone,
}: {
  store: LocalTasksStore
  date: string
  today: string
  day: string
  food: Food
  training: Training
  chores: Chores
  dueChores: Chore[]
  online: boolean
  onMarkChoreDone: (chore: Chore) => void
}) {
  const isToday = date === today
  const [, setOrderVersion] = useState(0)
  const open = openTasksForAll(store.tasks, date, today)
  const done = doneTasksForAll(store.tasks, date, today)
  const foodError = online ? food.error : ''
  const orderedChores = sortChores(dueChores, date)

  const entries: Entry[] = [
    ...food.meals.map((meal: PlannedMeal, index) => ({
      id: `meal:${meal.id ?? `${meal.title}-${index}`}`,
      name: `Cook ${meal.title}`,
      render: (grip: ReactNode) => (
        <Plain grip={grip} section="food" title={`Cook ${meal.title}`} category={SECTION_LABELS.food} detail={mealTime(meal)} />
      ),
    })),
    ...training.slots.map((slot) => ({
      id: `workout:${slot.label}`,
      name: `${slot.label} workout`,
      render: (grip: ReactNode) => (
        <Plain
          grip={grip}
          section="training"
          done={Boolean(slot.activity)}
          title={
            <>
              <span className="tasks-subtle">{slot.label} · </span>
              <WorkoutText value={slot.workout} />
            </>
          }
          category={SECTION_LABELS.training}
          detail={
            slot.activity ? (
              <>
                <Check size={12} aria-hidden="true" /> {describeGarminActivity(slot.activity)}
              </>
            ) : isToday ? (
              'Not yet'
            ) : undefined
          }
        />
      ),
    })),
    ...training.unplanned.map((activity, index) => ({
      id: `unplanned:${activity.activity_id || index}`,
      name: 'Unplanned workout',
      render: (grip: ReactNode) => (
        <Plain
          grip={grip}
          section="training"
          done
          title="Unplanned workout"
          category={SECTION_LABELS.training}
          detail={
            <>
              <Check size={12} aria-hidden="true" /> {describeGarminActivity(activity)}
            </>
          }
        />
      ),
    })),
    ...orderedChores.map((chore) => {
      const status = choreStatus(chore, date)
      return {
        id: `chore:${chore.id}`,
        name: chore.name,
        render: (grip: ReactNode) => (
          <Plain
            grip={grip}
            title={chore.name}
            category={SECTION_LABELS.chores}
            check={
              isToday ? (
                <button
                  type="button"
                  className="task-check"
                  data-priority="4"
                  aria-label={`Mark ${chore.name} done`}
                  onClick={() => onMarkChoreDone(chore)}
                />
              ) : undefined
            }
            detail={
              <span className={`task-chip task-date${status.state === 'overdue' ? ' is-overdue' : ''}`}>
                {warningLabel(status)}
              </span>
            }
          />
        ),
      }
    }),
    ...open.map((task) => ({
      id: `task:${task.id}`,
      name: task.title,
      render: (grip: ReactNode) => <LocalTaskRow task={task} today={today} store={store} showCategory grip={grip} />,
    })),
  ]
  // Anything can be dragged anywhere; the order is remembered on this device (read again when it changes).
  const shown = applyOrder(entries, savedOrder())

  const nothing =
    !store.isLoading &&
    !food.isLoading &&
    !training.isLoading &&
    !chores.isLoading &&
    open.length === 0 &&
    done.length === 0 &&
    food.meals.length === 0 &&
    training.slots.length === 0 &&
    training.unplanned.length === 0 &&
    orderedChores.length === 0

  return (
    <section className="tasks-group" aria-label="All tasks">
      {food.isLoading || training.isLoading || chores.isLoading ? <p className="sheets-meta">Loading the day…</p> : null}
      {[foodError, training.error, chores.error].filter(Boolean).map((message) => (
        <p key={message} className="sheets-error">
          {message}
        </p>
      ))}
      {nothing ? <p className="tasks-empty">Nothing planned for {day}.</p> : null}

      <SortableList
        items={shown}
        label={(entry) => entry.name}
        onReorder={(ids) => {
          saveOrder(ids)
          setOrderVersion((value) => value + 1)
          const taskIds = ids.filter((id) => id.startsWith('task:')).map((id) => id.slice(5))
          if (taskIds.length > 1) void store.reorder(taskIds)
        }}
      >
        {(entry, grip) => entry.render(grip)}
      </SortableList>

      {done.length > 0 ? (
        <details className="task-done-fold">
          <summary>Done ({done.length})</summary>
          <ul className="task-list">
            {done.map((task) => (
              <li key={task.id} className="task-item" data-depth="0">
                <DoneTaskRow task={task} store={store} showCategory />
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  )
}
