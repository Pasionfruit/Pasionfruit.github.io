import { useCallback, useEffect, useRef, useState } from 'react'
import {
  createLocalTask,
  deleteLocalTask,
  listLocalTasks,
  reorderLocalTasks,
  TasksServerOffline,
  updateLocalTask,
  type LocalTask,
  type TaskDraft,
  type TaskSection,
} from '../data/localTasks/client'
import { localDayKey } from '../admin/chores/choreStatus'
import { applyOrder } from './localOrder'

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback
}

/**
 * The local task list. Completing and deleting apply optimistically and roll
 * back if the server refuses; adding waits for the server, which assigns the id.
 * `offline` is kept apart from `loadError` so the page can say "start the
 * server" rather than showing a bare failure.
 */
export function useLocalTasks() {
  const [tasks, setTasks] = useState<LocalTask[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [offline, setOffline] = useState(false)
  const [error, setError] = useState('')
  const isMountedRef = useRef(true)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  const load = useCallback(async () => {
    try {
      const rows = await listLocalTasks()
      if (!isMountedRef.current) return
      setTasks(rows)
      setOffline(false)
      setError('')
    } catch (caught) {
      if (!isMountedRef.current) return
      setOffline(caught instanceof TasksServerOffline)
      setError(errorMessage(caught, 'Unable to load tasks'))
    } finally {
      if (isMountedRef.current) setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    // Fetch-on-mount: state only updates after the awaited fetch resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const refresh = useCallback(() => {
    setIsLoading(true)
    return load()
  }, [load])

  const add = useCallback(
    async (draft: TaskDraft) => {
      try {
        const created = await createLocalTask(draft)
        setTasks((prev) => [...prev, created])
        setError('')
        return true
      } catch (caught) {
        setError(errorMessage(caught, 'Unable to add the task'))
        return false
      }
    },
    [],
  )

  const setDone = useCallback(
    async (id: string, done: boolean) => {
      const snapshot = tasks
      // A repeating task is not finished by ticking it: the server moves it to its next day, so wait for that.
      const repeats = Boolean(tasks.find((task) => task.id === id)?.repeat)
      if (!repeats) setTasks((prev) => prev.map((task) => (task.id === id ? { ...task, done } : task)))
      try {
        const saved = await updateLocalTask(id, { done, today: localDayKey(new Date()) })
        setTasks((prev) => prev.map((task) => (task.id === id ? saved : task)))
        setError('')
      } catch (caught) {
        setTasks(snapshot)
        setError(errorMessage(caught, 'Unable to update the task'))
      }
    },
    [tasks],
  )

  const reschedule = useCallback(
    async (id: string, due: string) => {
      const snapshot = tasks
      setTasks((prev) => prev.map((task) => (task.id === id ? { ...task, due } : task)))
      try {
        const saved = await updateLocalTask(id, { due })
        setTasks((prev) => prev.map((task) => (task.id === id ? saved : task)))
        setError('')
      } catch (caught) {
        setTasks(snapshot)
        setError(errorMessage(caught, 'Unable to reschedule the task'))
      }
    },
    [tasks],
  )

  /** Saves a changed title, type or date. */
  const update = useCallback(
    async (id: string, patch: { title?: string; section?: TaskSection; due?: string }) => {
      const snapshot = tasks
      setTasks((prev) => prev.map((task) => (task.id === id ? { ...task, ...patch } : task)))
      try {
        const saved = await updateLocalTask(id, patch)
        setTasks((prev) => prev.map((task) => (task.id === id ? saved : task)))
        setError('')
        return true
      } catch (caught) {
        setTasks(snapshot)
        setError(errorMessage(caught, 'Unable to save the task'))
        return false
      }
    },
    [tasks],
  )

  /** Puts the listed tasks in this order, within the places they hold in the list. */
  const reorder = useCallback(
    async (ids: string[]) => {
      const snapshot = tasks
      setTasks(applyOrder(tasks, ids))
      try {
        await reorderLocalTasks(ids)
        setError('')
      } catch (caught) {
        setTasks(snapshot)
        setError(errorMessage(caught, 'Unable to save the order'))
      }
    },
    [tasks],
  )

  const remove = useCallback(
    async (id: string) => {
      const snapshot = tasks
      setTasks((prev) => prev.filter((task) => task.id !== id))
      try {
        await deleteLocalTask(id)
        setError('')
      } catch (caught) {
        setTasks(snapshot)
        setError(errorMessage(caught, 'Unable to delete the task'))
      }
    },
    [tasks],
  )

  return { tasks, isLoading, offline, error, refresh, add, setDone, reschedule, update, reorder, remove }
}

export type LocalTasksStore = ReturnType<typeof useLocalTasks>
