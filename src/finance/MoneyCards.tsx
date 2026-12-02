import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { formatDayLabel } from '../data/todoist/dates'
import { useGet } from './useGet'

const PAGE_SIZE = 7

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const cents = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
export const HIDDEN = '$•••••'

type Transactions = {
  total: number
  page: number
  perPage: number
  rows: { date: string; name: string; amount: number | null; category: string; pending: boolean }[]
}

/** Recent transactions, newest first, seven to a page. Amounts follow the page's show/hide. */
export function RecentTransactions({ revealed }: { revealed: boolean }) {
  const [page, setPage] = useState(1)
  const { data, error, isLoading } = useGet<Transactions>(`/finance/transactions?page=${page}&perPage=${PAGE_SIZE}`)
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE))

  return (
    <section className="finance-card" aria-label="Recent transactions">
      <div className="finance-card-head">
        <p className="finance-label">Recent transactions</p>
        {data && data.total > 0 ? (
          <div className="finance-pager">
            <button
              type="button"
              className="tasks-refresh"
              aria-label="Newer transactions"
              disabled={page <= 1 || isLoading}
              onClick={() => setPage((value) => value - 1)}
            >
              <ChevronLeft size={15} aria-hidden="true" />
            </button>
            <span className="finance-sub">
              Page {page} of {pages}
            </span>
            <button
              type="button"
              className="tasks-refresh"
              aria-label="Older transactions"
              disabled={page >= pages || isLoading}
              onClick={() => setPage((value) => value + 1)}
            >
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>
      {error ? <p className="sheets-error">{error}</p> : null}
      {isLoading && !data ? <p className="sheets-meta">Loading transactions…</p> : null}
      {data && data.rows.length === 0 ? <p className="tasks-empty">No transactions yet.</p> : null}
      {data && data.rows.length > 0 ? (
        <ul className="finance-list">
          {data.rows.map((row, index) => (
            <li key={`${row.date}-${row.name}-${index}`}>
              <span>
                {row.name || 'Transaction'}
                <span className="finance-sub finance-block">
                  {formatDayLabel(row.date)}
                  {row.category ? ` · ${row.category}` : ''}
                  {row.pending ? ' · pending' : ''}
                </span>
              </span>
              <span>{row.amount === null ? '—' : revealed ? cents.format(row.amount) : HIDDEN}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}

type Goals = {
  goals: { title: string; target: number | null; saved: number; date: string; left: number | null; status: string }[]
}

/** Savings goals with a progress bar. The bar shows how far along, never how many dollars. */
export function GoalsCard({ revealed }: { revealed: boolean }) {
  const { data, error, isLoading } = useGet<Goals>('/finance/goals')

  return (
    <section className="finance-card" aria-label="Goals">
      <p className="finance-label">Goals</p>
      {error ? <p className="sheets-error">{error}</p> : null}
      {isLoading && !data ? <p className="sheets-meta">Loading goals…</p> : null}
      {data && data.goals.length === 0 ? <p className="tasks-empty">No goals set.</p> : null}
      {data && data.goals.length > 0 ? (
        <ul className="finance-goals">
          {data.goals.map((goal) => {
            const percent = goal.target ? Math.min(100, Math.round((goal.saved / goal.target) * 100)) : 0
            return (
              <li key={`${goal.title}-${goal.date}`}>
                <div className="finance-goal-head">
                  <span>{goal.title}</span>
                  <span>{percent}%</span>
                </div>
                <div className="overview-bar" role="progressbar" aria-label={`${goal.title} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
                  <span style={{ width: `${percent}%` }} />
                </div>
                <p className="finance-sub">
                  {revealed ? money.format(goal.saved) : HIDDEN} of {revealed && goal.target !== null ? money.format(goal.target) : HIDDEN}
                  {goal.date ? ` · by ${formatDayLabel(goal.date)}` : ''}
                </p>
              </li>
            )
          })}
        </ul>
      ) : null}
    </section>
  )
}

type Groceries = { items: { name: string; quantity: string; category: string; checked: boolean }[] }

/** The POV Cooking shopping list, read-only: what is still to buy, with what is ticked folded away. */
export function GroceryList() {
  const { data, error, isLoading } = useGet<Groceries>('/food/groceries')
  const toBuy = data?.items.filter((item) => !item.checked) ?? []
  const got = (data?.items.length ?? 0) - toBuy.length

  return (
    <section className="finance-card" aria-label="Grocery list">
      <p className="finance-label">Grocery list</p>
      {error ? <p className="sheets-error">{error}</p> : null}
      {isLoading && !data ? <p className="sheets-meta">Loading the grocery list…</p> : null}
      {data && toBuy.length === 0 ? <p className="tasks-empty">Nothing left to buy.</p> : null}
      {toBuy.length > 0 ? (
        <ul className="finance-list">
          {toBuy.map((item, index) => (
            <li key={`${item.name}-${index}`}>
              <span>{item.name}</span>
              {item.quantity ? <span className="finance-sub">{item.quantity}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {got > 0 ? <p className="finance-sub">{got} already ticked off in POV Cooking</p> : null}
    </section>
  )
}
