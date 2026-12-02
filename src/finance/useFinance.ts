import { useCallback, useEffect, useState } from 'react'
import { request, TasksServerOffline } from '../data/localTasks/client'

export type FinanceSummary = {
  asOf: string
  netWorth: number | null
  /** The viewer's own share of the net worth, when the finance app splits it by person. */
  yourNetWorth?: number | null
  netWorthChange30d: number | null
  cash: number | null
  investments: number | null
  debt: number | null
  spentThisMonth: number | null
  usualByToday: number | null
  spentLastMonth: number | null
  incomeThisMonth: number | null
  dayOfMonth: number | null
  daysInMonth: number | null
  upcomingBills: { name: string; date: string; amount: number | null }[]
  cardsDue: {
    name: string
    dueDate: string
    daysUntilDue: number | null
    overdue: boolean
    statementBalance: number | null
  }[]
  needsAttention: string[]
}

type State = { key: number; summary: FinanceSummary | null; error: string; offline: boolean }

/** The summary from the tasks server's read-only /finance/summary. Loading is derived from the key. */
export function useFinance() {
  const [refreshKey, setRefreshKey] = useState(0)
  const [state, setState] = useState<State | null>(null)

  useEffect(() => {
    let cancelled = false
    request<FinanceSummary>('/finance/summary')
      .then((summary) => {
        if (!cancelled) setState({ key: refreshKey, summary, error: '', offline: false })
      })
      .catch((caught: unknown) => {
        if (cancelled) return
        const offline = caught instanceof TasksServerOffline
        setState({
          key: refreshKey,
          summary: null,
          offline,
          error: caught instanceof Error ? caught.message : 'Unable to load finance',
        })
      })
    return () => {
      cancelled = true
    }
  }, [refreshKey])

  const refresh = useCallback(() => setRefreshKey((key) => key + 1), [])
  const current = state?.key === refreshKey ? state : null
  return {
    summary: current?.summary ?? null,
    error: current?.error ?? '',
    offline: current?.offline ?? false,
    isLoading: current === null,
    refresh,
  }
}

export type FinanceDay = { date: string; spent: number; earned: number }

type MonthState = { month: string; days: FinanceDay[]; failed: boolean }

/**
 * What was spent and earned on each day of a month (`YYYY-MM`), for the Calendar. Only days
 * money moved are returned. Empty (not an error) if the finance app cannot be reached, because
 * the Calendar is useful without it.
 */
export function useFinanceMonth(month: string): FinanceDay[] {
  const [state, setState] = useState<MonthState | null>(null)

  useEffect(() => {
    let cancelled = false
    request<{ days?: FinanceDay[] }>(`/finance/calendar?month=${month}`)
      .then((data) => {
        if (!cancelled) setState({ month, days: data.days ?? [], failed: false })
      })
      .catch(() => {
        if (!cancelled) setState({ month, days: [], failed: true })
      })
    return () => {
      cancelled = true
    }
  }, [month])

  return state?.month === month ? state.days : []
}
