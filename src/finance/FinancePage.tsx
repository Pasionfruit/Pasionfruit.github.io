import { useState, type CSSProperties } from 'react'
import { Eye, EyeOff, RotateCcw } from 'lucide-react'
import { adminDashboardsById } from '../siteContent'
import { formatDayLabel } from '../data/todoist/dates'
import { GoalsCard, GroceryList, RecentTransactions } from './MoneyCards'
import { useFinance } from './useFinance'
import './finance.css'

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const HIDDEN = '$•••••'

/** A very high-level money glance from the finance app on the homelab. Numbers start hidden. */
export function FinancePage() {
  const { summary, error, offline, isLoading, refresh } = useFinance()
  const [revealed, setRevealed] = useState(false)

  const show = (value: number | null) => (value === null ? '—' : revealed ? money.format(value) : HIDDEN)
  const change = summary?.netWorthChange30d ?? null
  const yours = summary?.yourNetWorth ?? null
  const spent = summary?.spentThisMonth ?? null
  const usual = summary?.usualByToday ?? null

  return (
    <div
      className="admin-page admin-bare finance-page"
      style={{ '--page-accent': adminDashboardsById.finance.accent } as CSSProperties}
    >
      <div className="finance-toolbar">
        <h1 className="finance-title">Finance</h1>
        <div className="finance-actions">
          <button
            type="button"
            className="tasks-filter"
            aria-pressed={revealed}
            onClick={() => setRevealed((value) => !value)}
          >
            {revealed ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
            <span>{revealed ? 'Hide numbers' : 'Show numbers'}</span>
          </button>
          <button
            type="button"
            className="tasks-refresh"
            onClick={refresh}
            aria-label="Refresh finance"
            title="Refresh finance"
          >
            <RotateCcw size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      {error ? (
        <p className="sheets-error" role="alert">
          {offline ? `${error} Finance is read from the finance app on the homelab.` : error}
        </p>
      ) : null}
      {isLoading ? <p className="sheets-meta">Loading finance…</p> : null}

      {summary ? (
        <>
          <section className="finance-card" aria-label="Net worth">
            <p className="finance-label">{yours !== null ? 'Your net worth' : 'Net worth'}</p>
            <p className="finance-big">{show(yours ?? summary.netWorth)}</p>
            {yours !== null ? <p className="finance-sub">Household {show(summary.netWorth)}</p> : null}
            {change !== null && yours === null ? (
              <p className="finance-sub">
                {revealed ? `${change >= 0 ? '+' : '−'}${money.format(Math.abs(change))}` : HIDDEN} in 30 days
              </p>
            ) : null}
          </section>

          <div className="finance-grid">
            <section className="finance-card" aria-label="Cash">
              <p className="finance-label">Cash</p>
              <p className="finance-num">{show(summary.cash)}</p>
            </section>
            <section className="finance-card" aria-label="Investments">
              <p className="finance-label">Investments</p>
              <p className="finance-num">{show(summary.investments)}</p>
            </section>
            <section className="finance-card" aria-label="Debt">
              <p className="finance-label">Debt</p>
              <p className="finance-num">{show(summary.debt)}</p>
            </section>
            <section className="finance-card" aria-label="Income this month">
              <p className="finance-label">Income this month</p>
              <p className="finance-num">{show(summary.incomeThisMonth)}</p>
            </section>
          </div>

          <section className="finance-card" aria-label="Spending this month">
            <p className="finance-label">Spent this month</p>
            <p className="finance-num">{show(spent)}</p>
            {usual !== null ? (
              <p className="finance-sub">
                Usual by now: {show(usual)}
                {spent !== null ? (spent > usual ? ' · running over' : ' · on track') : ''}
              </p>
            ) : null}
          </section>

          <section className="finance-card" aria-label="Coming up">
            <p className="finance-label">Coming up</p>
            {summary.upcomingBills.length === 0 && summary.cardsDue.length === 0 ? (
              <p className="tasks-empty">Nothing due soon.</p>
            ) : null}
            <ul className="finance-list">
              {summary.cardsDue.map((card) => (
                <li key={`card:${card.name}:${card.dueDate}`}>
                  <span>
                    {card.name} due {formatDayLabel(card.dueDate)}
                    {card.overdue ? ' (overdue)' : ''}
                  </span>
                  <span>{show(card.statementBalance)}</span>
                </li>
              ))}
              {summary.upcomingBills.map((bill) => (
                <li key={`bill:${bill.name}:${bill.date}`}>
                  <span>
                    {bill.name} · {formatDayLabel(bill.date)}
                  </span>
                  <span>{show(bill.amount)}</span>
                </li>
              ))}
            </ul>
          </section>

          <RecentTransactions revealed={revealed} />
          <GoalsCard revealed={revealed} />
          <GroceryList />

          {summary.needsAttention.length > 0 ? (
            <p className="sheets-error" role="status">
              Needs reconnecting: {summary.needsAttention.join(', ')}
            </p>
          ) : null}
        </>
      ) : null}
    </div>
  )
}

export default FinancePage
