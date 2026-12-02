import { useEffect, useState } from 'react'
import { getMealMonth, type PlannedMeal } from '../../data/localTasks/client'

type State = { month: string; days: Record<string, PlannedMeal[]> }

/**
 * The meals POV Cooking has planned on each day of a month (`YYYY-MM`). Empty (not an error)
 * if the tasks server or POV cannot be reached: the calendar is useful without meals.
 * What it holds is keyed by the month it was fetched for, so moving to another month shows
 * nothing, not the last month's meals, until the answer lands.
 */
export function useMealMonth(month: string): Record<string, PlannedMeal[]> {
  const [state, setState] = useState<State | null>(null)

  useEffect(() => {
    let cancelled = false
    getMealMonth(month)
      .then((days) => {
        if (!cancelled) setState({ month, days })
      })
      .catch(() => {
        if (!cancelled) setState({ month, days: {} })
      })
    return () => {
      cancelled = true
    }
  }, [month])

  return state?.month === month ? state.days : {}
}
