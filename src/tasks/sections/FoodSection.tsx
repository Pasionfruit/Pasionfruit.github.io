import { useEffect, useState } from 'react'
import { getPlannedMeals, type PlannedMeal } from '../../data/localTasks/client'
import type { LocalTasksStore } from '../useLocalTasks'
import { LocalTaskList } from './LocalTaskList'

function timeLabel(meal: PlannedMeal) {
  const minutes = (meal.prepTimeMinutes ?? 0) + (meal.cookTimeMinutes ?? 0)
  return minutes > 0 ? `${minutes} min` : ''
}

/**
 * What to cook today, from the POV Cooking meal plan (read through the local
 * server, which holds the service token), above any food tasks of your own
 * such as shopping.
 */
export function FoodSection({ store }: { store: LocalTasksStore }) {
  const [meals, setMeals] = useState<PlannedMeal[]>([])
  const [mealsError, setMealsError] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    // The server being off is already reported once for the whole page.
    if (store.offline) return
    let cancelled = false
    getPlannedMeals()
      .then((rows) => {
        if (cancelled) return
        setMeals(rows)
        setMealsError('')
      })
      .catch((error) => {
        if (!cancelled) setMealsError(error instanceof Error ? error.message : 'Could not load the meal plan.')
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [store.offline])

  return (
    <>
      <h3 className="tasks-subhead">Cook today</h3>
      {isLoading && !store.offline ? <p className="sheets-meta">Loading the meal plan…</p> : null}
      {!isLoading && !mealsError && meals.length === 0 ? (
        <p className="tasks-empty">Nothing planned for today in POV Cooking.</p>
      ) : null}
      {mealsError ? <p className="sheets-error">{mealsError}</p> : null}
      <ul className="task-list">
        {meals.map((meal, index) => (
          <li key={meal.id ?? `${meal.title}-${index}`} className="task-item" data-depth="0">
            <div className="task-row">
              <div className="task-body">
                <p className="task-title">{meal.title}</p>
                {timeLabel(meal) ? <p className="task-meta">{timeLabel(meal)}</p> : null}
              </div>
            </div>
          </li>
        ))}
      </ul>

      <h3 className="tasks-subhead">Food tasks</h3>
      <LocalTaskList section="food" store={store} placeholder="Add a food task, like groceries" />
    </>
  )
}
