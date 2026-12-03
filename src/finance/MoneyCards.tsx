import { useState, type FormEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { formatDayLabel } from '../data/todoist/dates'
import { request } from '../data/localTasks/client'
import { Fold } from '../ui/Fold'
import { useGet } from './useGet'

const PAGE_SIZE = 7

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const cents = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

type SplitState = '' | 'needs_split' | 'open' | 'done'

type Transactions = {
  total: number
  page: number
  perPage: number
  rows: {
    id: string
    splitState: SplitState
    date: string
    name: string
    amount: number | null
    category: string
    pending: boolean
  }[]
}

const SPLIT_LABELS: Record<Exclude<SplitState, ''>, string> = {
  needs_split: 'to split',
  open: 'split',
  done: 'settled',
}

function messageOf(caught: unknown) {
  return caught instanceof Error ? caught.message : 'That did not work.'
}

/**
 * Recent transactions, newest first, seven to a page. A purchase can be flagged for
 * splitting; it then shows up under Splits to say who owes what.
 */
export function RecentTransactions({ version, onSplitChanged }: { version: number; onSplitChanged: () => void }) {
  const [page, setPage] = useState(1)
  const [error, setError] = useState('')
  const { data, error: loadError, isLoading } = useGet<Transactions>(
    `/finance/transactions?page=${page}&perPage=${PAGE_SIZE}`,
    version,
  )
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE))

  async function flag(id: string) {
    setError('')
    try {
      await request('/finance/splits', { method: 'POST', body: JSON.stringify({ transactionId: id }) })
      onSplitChanged()
    } catch (caught) {
      setError(messageOf(caught))
    }
  }

  const pager =
    data && data.total > 0 ? (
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
    ) : null

  return (
    <Fold title="Recent transactions" className="finance-card" actions={pager}>
      {error || loadError ? <p className="sheets-error">{error || loadError}</p> : null}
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
                  {row.splitState ? ` · ${SPLIT_LABELS[row.splitState]}` : ''}
                </span>
              </span>
              <span className="finance-amount">
                {row.amount === null ? '—' : cents.format(row.amount)}
                {row.id && !row.splitState && row.amount !== null && row.amount < 0 ? (
                  <button type="button" className="task-btn" aria-label={`Split ${row.name || 'transaction'}`} onClick={() => void flag(row.id)}>
                    Split
                  </button>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </Fold>
  )
}

type Share = { id: number; person: string; amount: number | null; settled: boolean }
type SplitItem = {
  id: number
  direction: 'owed_to_me' | 'i_owe'
  state: 'needs_split' | 'open' | 'done'
  name: string
  date: string
  amount: number | null
  outstanding: number
  shares: Share[]
}
type Splits = {
  items: SplitItem[]
  suggestions: string[]
  toSplit: number
  owedToMe: number
  iOwe: number
  people: { name: string; balance: number }[]
}

const half = (amount: number | null) => Math.round(((amount ?? 0) / 2) * 100) / 100

/** Who owes whom, and for what: each split with its shares, ticked off as they are paid back. */
export function SplitsCard({ version, onSplitChanged }: { version: number; onSplitChanged: () => void }) {
  const { data, error: loadError, isLoading } = useGet<Splits>('/finance/splits', version)
  const [error, setError] = useState('')

  async function run(action: () => Promise<unknown>) {
    setError('')
    try {
      await action()
      onSplitChanged()
    } catch (caught) {
      setError(messageOf(caught))
    }
  }

  const open = data?.items.filter((item) => item.state !== 'done') ?? []
  const settled = (data?.items.length ?? 0) - open.length

  return (
    <Fold title="Splits" className="finance-card">
      {error || loadError ? <p className="sheets-error">{error || loadError}</p> : null}
      {isLoading && !data ? <p className="sheets-meta">Loading splits…</p> : null}
      {data ? (
        <p className="finance-sub">
          Owed to you {cents.format(data.owedToMe)} · You owe {cents.format(data.iOwe)}
          {data.people.map((person) => (
            <span key={person.name}>
              {' · '}
              {person.name} {person.balance >= 0 ? 'owes you' : 'is owed'} {cents.format(Math.abs(person.balance))}
            </span>
          ))}
        </p>
      ) : null}
      {data && open.length === 0 ? <p className="tasks-empty">Nothing to split. Use Split on a transaction above.</p> : null}
      {open.length > 0 ? (
        <ul className="finance-splits">
          {open.map((item) => (
            <li key={item.id} className="finance-split">
              <div className="finance-card-head">
                <span>
                  {item.name || 'Split'}
                  <span className="finance-sub finance-block">
                    {formatDayLabel(item.date)} · {item.amount === null ? '—' : cents.format(item.amount)}
                    {item.direction === 'i_owe' ? ' · someone else paid' : ''}
                  </span>
                </span>
                <button
                  type="button"
                  className="task-btn"
                  aria-label={`Remove split ${item.name}`}
                  onClick={() => void run(() => request(`/finance/splits/${item.id}`, { method: 'DELETE' }))}
                >
                  Remove
                </button>
              </div>

              {item.state === 'needs_split' ? (
                <SplitForm
                  item={item}
                  suggestions={data?.suggestions ?? []}
                  onSave={(person, amount) =>
                    run(() =>
                      request(`/finance/splits/${item.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ shares: [{ person, amount }] }),
                      }),
                    )
                  }
                />
              ) : (
                <ul className="finance-list">
                  {item.shares.map((share) => (
                    <li key={share.id}>
                      <label className="finance-paid">
                        <input
                          type="checkbox"
                          checked={share.settled}
                          onChange={(event) =>
                            void run(() =>
                              request(`/finance/splits/${item.id}/shares/${share.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ settled: event.target.checked }),
                              }),
                            )
                          }
                        />
                        <span>
                          {item.direction === 'i_owe' ? `You owe ${share.person}` : `${share.person} owes you`}
                          {share.settled ? ' (paid)' : ''}
                        </span>
                      </label>
                      <span>{share.amount === null ? '—' : cents.format(share.amount)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {settled > 0 ? <p className="finance-sub">{settled} settled</p> : null}
    </Fold>
  )
}

/** Who owes you for a purchase, and how much of it: half unless you say otherwise. */
function SplitForm({
  item,
  suggestions,
  onSave,
}: {
  item: SplitItem
  suggestions: string[]
  onSave: (person: string, amount: number) => Promise<void>
}) {
  const [person, setPerson] = useState(suggestions[0] ?? '')
  const [amount, setAmount] = useState(String(half(item.amount)))

  function submit(event: FormEvent) {
    event.preventDefault()
    const value = Number(amount)
    if (!person.trim() || !Number.isFinite(value) || value <= 0) return
    void onSave(person.trim(), value)
  }

  return (
    <form className="finance-split-form" onSubmit={submit}>
      <input
        className="task-input"
        list={`split-people-${item.id}`}
        aria-label={`Who owes you for ${item.name}`}
        placeholder="Who owes you"
        value={person}
        onChange={(event) => setPerson(event.target.value)}
      />
      <datalist id={`split-people-${item.id}`}>
        {suggestions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <input
        className="task-input"
        type="number"
        min="0.01"
        step="0.01"
        aria-label={`Their share of ${item.name}`}
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
      />
      <button type="submit" className="task-btn">
        Save split
      </button>
    </form>
  )
}

type Goals = {
  goals: { title: string; target: number | null; saved: number; date: string; left: number | null; status: string }[]
}

/** Savings goals with a progress bar. */
export function GoalsCard() {
  const { data, error, isLoading } = useGet<Goals>('/finance/goals')

  return (
    <Fold title="Goals" className="finance-card">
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
                  {money.format(goal.saved)} of {goal.target !== null ? money.format(goal.target) : '—'}
                  {goal.date ? ` · by ${formatDayLabel(goal.date)}` : ''}
                </p>
              </li>
            )
          })}
        </ul>
      ) : null}
    </Fold>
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
