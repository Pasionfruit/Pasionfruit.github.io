import { useEffect, useState } from 'react'
import { request } from '../data/localTasks/client'

type State<T> = { path: string; data: T | null; error: string }

/**
 * A read from the tasks server, keyed by its path: when the path changes (another page,
 * another month) it shows loading, not the last answer, until the new one lands. Bump
 * `refreshKey` to read the same path again while keeping the last answer on screen.
 */
export function useGet<T>(path: string, refreshKey = 0) {
  const [state, setState] = useState<State<T> | null>(null)

  useEffect(() => {
    let cancelled = false
    request<T>(path)
      .then((data) => {
        if (!cancelled) setState({ path, data, error: '' })
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setState({ path, data: null, error: caught instanceof Error ? caught.message : 'Unable to load' })
        }
      })
    return () => {
      cancelled = true
    }
  }, [path, refreshKey])

  const current = state?.path === path ? state : null
  return { data: current?.data ?? null, error: current?.error ?? '', isLoading: current === null }
}
