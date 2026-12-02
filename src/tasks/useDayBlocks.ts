import { useCallback, useEffect, useState } from 'react'
import {
  createBlock,
  deleteBlock,
  listBlocks,
  updateBlock,
  type BlockDraft,
  type DayBlock,
} from '../data/localTasks/client'
import { sortBlocks } from './planner'

function message(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback
}

/**
 * The hourly plan for one day. Holds what it fetched with the day it was for,
 * so changing day shows loading rather than the previous day's blocks. A
 * refused write (an overlap, say) comes back as `error` and changes nothing.
 */
export function useDayBlocks(date: string, enabled: boolean, refreshKey: number) {
  const [state, setState] = useState<{ key: string; blocks: DayBlock[] } | null>(null)
  const [error, setError] = useState('')
  const key = `${date}:${refreshKey}`

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    listBlocks(date)
      .then((blocks) => {
        if (cancelled) return
        setState({ key, blocks })
        setError('')
      })
      .catch((caught) => {
        if (cancelled) return
        setState({ key, blocks: [] })
        setError(message(caught, 'Could not load the plan.'))
      })
    return () => {
      cancelled = true
    }
  }, [date, enabled, key])

  const current = state?.key === key ? state : null
  const blocks = sortBlocks(current?.blocks ?? [])

  const patch = useCallback((id: string, change: (block: DayBlock) => DayBlock) => {
    setState((prev) => (prev ? { ...prev, blocks: prev.blocks.map((b) => (b.id === id ? change(b) : b)) } : prev))
  }, [])

  const add = useCallback(
    async (draft: BlockDraft) => {
      try {
        const created = await createBlock(draft)
        setState((prev) => (prev && prev.key === key ? { ...prev, blocks: [...prev.blocks, created] } : prev))
        setError('')
        return true
      } catch (caught) {
        setError(message(caught, 'Could not add the block.'))
        return false
      }
    },
    [key],
  )

  const setDone = useCallback(
    async (id: string, done: boolean) => {
      patch(id, (block) => ({ ...block, done }))
      try {
        await updateBlock(id, { done })
        setError('')
      } catch (caught) {
        patch(id, (block) => ({ ...block, done: !done }))
        setError(message(caught, 'Could not update the block.'))
      }
    },
    [patch],
  )

  const remove = useCallback(
    async (id: string) => {
      const snapshot = current?.blocks ?? []
      setState((prev) => (prev ? { ...prev, blocks: prev.blocks.filter((b) => b.id !== id) } : prev))
      try {
        await deleteBlock(id)
        setError('')
      } catch (caught) {
        setState((prev) => (prev ? { ...prev, blocks: snapshot } : prev))
        setError(message(caught, 'Could not delete the block.'))
      }
    },
    [current],
  )

  return { blocks, error, isLoading: enabled && !current, add, setDone, remove }
}

export type DayBlocks = ReturnType<typeof useDayBlocks>
