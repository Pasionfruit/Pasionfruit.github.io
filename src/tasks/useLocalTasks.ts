import { useCallback, useEffect, useRef, useState } from 'react'
import {
  createLocalTask,
  deleteLocalTask,
  listLocalTasks,
  TasksServerOffline,
  updateLocalTask,
  type LocalTask,
  type TaskDraft,
} from '../data/localTasks/client'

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
      setTasks((prev) => prev.map((task) => (task.id === id ? { ...task, done } : task)))
      try {
        const saved = await updateLocalTask(id, { done })
        setTasks((prev) => prev.map((task) => (task.id === id ? saved : task)))
        setError('')
      } catch (caught) {
        setTasks(snapshot)
        setError(errorMessage(caught, 'Unable to update the task'))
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

  return { tasks, isLoading, offline, error, refresh, add, setDone, remove }
}

export type LocalTasksStore = ReturnType<typeof useLocalTasks>
