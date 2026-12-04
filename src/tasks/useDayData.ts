import { useCallback, useEffect, useMemo, useState } from 'react'
import { listChores, saveChore, type Chore } from '../data/chores/client'
import { getPlannedMeals, type PlannedMeal } from '../data/localTasks/client'
import { getGarminHealth, getTrainingRecords } from '../data/sheets/repositories'
import type { GarminHealthRecord, TrainingRecord } from '../data/sheets/types'
import { localDayKey } from '../admin/chores/choreStatus'
import { mergeTrainingLog } from '../training/trainingPlan'
import { pairPlanWithGarmin, toDateOnlyKey, type PlannedWorkout } from '../training/workoutsOfDay'
import { workoutLines } from '../training/workoutPlan'

/*
 * What the Tasks page reads for a day, apart from its own tasks. Each hook keys
 * what it holds by the day it was fetched for, so switching days shows loading
 * (not the other day's data) until the new answer lands; `refreshKey` re-reads.
 */

function message(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback
}

/** The meals POV Cooking has planned for `date`. Off (nothing, not loading) while the tasks server is unreachable. */
export function useMeals(date: string, enabled: boolean, refreshKey: number) {
  const [state, setState] = useState<{ key: string; meals: PlannedMeal[]; error: string } | null>(null)
  const key = `${date}:${refreshKey}`

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    getPlannedMeals(date)
      .then((meals) => {
        if (!cancelled) setState({ key, meals, error: '' })
      })
      .catch((error) => {
        if (!cancelled) setState({ key, meals: [], error: message(error, 'Could not load the meal plan.') })
      })
    return () => {
      cancelled = true
    }
  }, [date, enabled, key])

  const current = state?.key === key ? state : null
  return {
    meals: current?.meals ?? [],
    error: current?.error ?? '',
    isLoading: enabled && !current,
  }
}

/** `field` is the training-log column the slot lives in; `completed` is a tick made by hand (Garmin shows as `activity`). */
export type WorkoutSlot = PlannedWorkout & { label: string; field: 'morning' | 'evening'; completed: boolean }

/** The first line of a stored workout as plain text: "Legs", "Run · 5 mi". */
export function workoutTitle(value: string) {
  const first = workoutLines(value)[0]
  return first ? first.segments.map((segment) => segment.text).join('').trim() : ''
}

/**
 * The training plan for `date`, with Garmin and Apple Health (Hevy) workouts
 * filling its slots for any day that has recorded ones. The plan lives in the
 * sheet, so this works with the tasks server off.
 */
export function useTraining(date: string, refreshKey: number) {
  const [trainingRows, setTrainingRows] = useState<TrainingRecord[]>([])
  const [garminRows, setGarminRows] = useState<GarminHealthRecord[]>([])
  const [loadedFor, setLoadedFor] = useState<number | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    Promise.allSettled([getTrainingRecords(), getGarminHealth()]).then(([training, garmin]) => {
      if (cancelled) return
      if (training.status === 'fulfilled') setTrainingRows(mergeTrainingLog(training.value))
      if (garmin.status === 'fulfilled') setGarminRows(garmin.value)
      setError(training.status === 'rejected' ? 'Could not load the training plan.' : '')
      setLoadedFor(refreshKey)
    })
    return () => {
      cancelled = true
    }
  }, [refreshKey])

  const { slots, unplanned } = useMemo(() => {
    const row = trainingRows.find((entry) => toDateOnlyKey(entry.date) === date)
    const paired = pairPlanWithGarmin(
      row,
      garminRows.filter((entry) => String(entry.date ?? '').slice(0, 10) === date),
    )
    return {
      slots: paired.planned
        .map((slot, index): WorkoutSlot => ({
          ...slot,
          label: index === 0 ? 'Morning' : 'Evening',
          field: index === 0 ? 'morning' : 'evening',
          completed: Boolean(index === 0 ? row?.completed_morning : row?.completed_evening),
        }))
        .filter((slot) => slot.isPlanned),
      unplanned: paired.unplanned,
    }
  }, [trainingRows, garminRows, date])

  return { slots, unplanned, error, isLoading: loadedFor !== refreshKey }
}

/** The recurring chores, from the db Worker; marking one done stamps today as its last-done date. */
export function useChores(refreshKey: number) {
  const [chores, setChores] = useState<Chore[]>([])
  const [loadedFor, setLoadedFor] = useState<number | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    listChores()
      .then((rows) => {
        if (cancelled) return
        setChores(rows)
        setError('')
      })
      .catch((caught) => {
        if (!cancelled) setError(message(caught, 'Could not load chores.'))
      })
      .finally(() => {
        if (!cancelled) setLoadedFor(refreshKey)
      })
    return () => {
      cancelled = true
    }
  }, [refreshKey])

  const markDone = useCallback(
    async (chore: Chore) => {
      const next = { ...chore, lastDone: localDayKey(new Date()) }
      const snapshot = chores
      setChores((prev) => prev.map((row) => (row.id === chore.id ? next : row)))
      try {
        await saveChore(next)
        setError('')
      } catch (caught) {
        setChores(snapshot)
        setError(message(caught, 'Could not save the chore.'))
      }
    },
    [chores],
  )

  return { chores, error, isLoading: loadedFor !== refreshKey, markDone }
}
