import type { PlannedMeal } from '../../data/localTasks/client'
import type { LocalTasksStore } from '../useLocalTasks'
import { LocalTaskList } from './LocalTaskList'

function timeLabel(meal: PlannedMeal) {
  const minutes = (meal.prepTimeMinutes ?? 0) + (meal.cookTimeMinutes ?? 0)
  return minutes > 0 ? `${minutes} min` : ''
}

/**
 * What to cook, from the POV Cooking meal plan (read through the local server,
 * which holds the service token), above any food tasks of your own such as
 * shopping.
 */
export function FoodSection({
  store,
  date,
  today,
  meals,
  error,
  isLoading,
}: {
  store: LocalTasksStore
  date: string
  today: string
  meals: PlannedMeal[]
  error: string
  isLoading: boolean
}) {
  const dayWord = date === today ? 'today' : 'tomorrow'

  return (
    <>
      <h3 className="tasks-subhead">Cook {dayWord}</h3>
      {isLoading ? <p className="sheets-meta">Loading the meal plan…</p> : null}
      {!isLoading && !error && !store.offline && meals.length === 0 ? (
        <p className="tasks-empty">Nothing planned for {dayWord} in POV Cooking.</p>
      ) : null}
      {error ? <p className="sheets-error">{error}</p> : null}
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
      <LocalTaskList
        key={date}
        section="food"
        store={store}
        date={date}
        today={today}
        placeholder="Add a food task, like groceries"
      />
    </>
  )
}
