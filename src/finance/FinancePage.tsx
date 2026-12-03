import { useState, type CSSProperties } from 'react'
import { RotateCcw } from 'lucide-react'
import { adminDashboardsById } from '../siteContent'
import { GoalsCard, GroceryList, RecentTransactions, SplitsCard } from './MoneyCards'
import { useFinance } from './useFinance'
import './finance.css'

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })

/** A high-level money glance from the finance app on the homelab, with purchases that can be split. */
export function FinancePage() {
  const { summary, error, offline, isLoading, refresh } = useFinance()
  // Bumped when a split is made or changed, so the transactions and the splits list read again.
  const [splitVersion, setSplitVersion] = useState(0)
  const changed = () => setSplitVersion((value) => value + 1)

  const show = (value: number | null) => (value === null ? '—' : money.format(value))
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
          <section className="finance-card finance-overview" aria-label="Money">
            <p className="finance-label">{yours !== null ? 'Your net worth' : 'Net worth'}</p>
            <p className="finance-big">{show(yours ?? summary.netWorth)}</p>
            {yours !== null ? <p className="finance-sub">Household {show(summary.netWorth)}</p> : null}
            {change !== null && yours === null ? (
              <p className="finance-sub">
                {`${change >= 0 ? '+' : '−'}${money.format(Math.abs(change))}`} in 30 days
              </p>
            ) : null}
            <dl className="finance-stats">
              <div>
                <dt>Cash</dt>
                <dd>{show(summary.cash)}</dd>
              </div>
              <div>
                <dt>Investments</dt>
                <dd>{show(summary.investments)}</dd>
              </div>
              <div>
                <dt>Debt</dt>
                <dd>{show(summary.debt)}</dd>
              </div>
              <div>
                <dt>Income this month</dt>
                <dd>{show(summary.incomeThisMonth)}</dd>
              </div>
            </dl>
          </section>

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

          <RecentTransactions version={splitVersion} onSplitChanged={changed} />
          <SplitsCard version={splitVersion} onSplitChanged={changed} />
          <GoalsCard />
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
