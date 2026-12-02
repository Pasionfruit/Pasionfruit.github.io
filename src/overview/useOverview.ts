import { useCallback, useEffect, useState } from 'react'
import { listChores, type Chore } from '../data/chores/client'
import { getPlannedMeals, listLocalTasks, type LocalTask, type PlannedMeal } from '../data/localTasks/client'
import { getGarminHealth, getGarminWellness, getTrainingRecords } from '../data/sheets/repositories'
import type { GarminHealthRecord, GarminWellnessRecord, TrainingRecord } from '../data/sheets/types'
import { mergeTrainingLog } from '../training/trainingPlan'

export type OverviewData = {
  wellness: GarminWellnessRecord[]
  training: TrainingRecord[]
  garmin: GarminHealthRecord[]
  /** Null when the tasks server could not be reached: the page says so rather than showing zeros. */
  tasks: LocalTask[] | null
  meals: PlannedMeal[] | null
  chores: Chore[] | null
}

type State = { key: number; data: OverviewData }

const settled = <T,>(result: PromiseSettledResult<T>): T | null => (result.status === 'fulfilled' ? result.value : null)

/**
 * Everything the Overview recaps, read once and in parallel. Each source can fail on its own:
 * a missing one comes back null (or empty) and its card says so, the rest still show.
 * Loading is derived from the refresh key, so a refresh shows loading rather than stale numbers.
 */
export function useOverview(idToken: string, today: string) {
  const [refreshKey, setRefreshKey] = useState(0)
  const [state, setState] = useState<State | null>(null)

  useEffect(() => {
    let cancelled = false
    Promise.allSettled([
      getGarminWellness(),
      getTrainingRecords(),
      getGarminHealth(),
      listLocalTasks(),
      getPlannedMeals(today),
      listChores(idToken),
    ]).then(([wellness, training, garmin, tasks, meals, chores]) => {
      if (cancelled) return
      setState({
        key: refreshKey,
        data: {
          wellness: settled(wellness) ?? [],
          training: mergeTrainingLog(settled(training) ?? []),
          garmin: settled(garmin) ?? [],
          tasks: settled(tasks),
          meals: settled(meals),
          chores: settled(chores),
        },
      })
    })
    return () => {
      cancelled = true
    }
  }, [idToken, today, refreshKey])

  const refresh = useCallback(() => setRefreshKey((key) => key + 1), [])
  return { data: state?.key === refreshKey ? state.data : null, refresh }
}
