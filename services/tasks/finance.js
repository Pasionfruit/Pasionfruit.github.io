/**
 * A very high-level money summary, from the finance app on this PC.
 *
 * The finance app (docker/finance in the homelab repo) holds real bank and
 * brokerage data and has no login: the tailnet is its lock. This server reads
 * its `/api/overview` server to server and hands the browser only the handful
 * of fields the Finance tab shows. The browser never talks to the finance app,
 * so that app needs no CORS and no change, and what leaves here is decided in
 * this one function: no account names or numbers, no transactions, no history,
 * no per-person split.
 */

const MAX_BILLS = 5
const MAX_CARDS = 4

const number = (value) => (Number.isFinite(value) ? value : null)
const text = (value) => (typeof value === 'string' ? value : '')

/** Trims the finance app's overview reply to the Finance tab's summary. */
export function summarizeOverview(overview, person = 'abe') {
  // The finance app splits only net worth by person. The share is matched by first name and sent as a number alone.
  const people = Array.isArray(overview?.by_person) ? overview.by_person : []
  const mine = people.find((entry) => text(entry?.person).trim().toLowerCase().startsWith(person))

  const bills = Array.isArray(overview?.upcoming_bills) ? overview.upcoming_bills : []
  const cards = Array.isArray(overview?.cards_due) ? overview.cards_due : []
  const attention = Array.isArray(overview?.needs_attention) ? overview.needs_attention : []

  return {
    asOf: text(overview?.as_of),
    netWorth: number(overview?.net_worth),
    yourNetWorth: number(mine?.net_worth),
    netWorthChange30d: number(overview?.net_worth_change_30d),
    cash: number(overview?.cash),
    investments: number(overview?.investments),
    debt: number(overview?.debt),
    spentThisMonth: number(overview?.spent_mtd),
    usualByToday: number(overview?.usual_by_today),
    spentLastMonth: number(overview?.spent_last_month),
    incomeThisMonth: number(overview?.income_mtd),
    dayOfMonth: number(overview?.day_of_month),
    daysInMonth: number(overview?.days_in_month),
    upcomingBills: bills.slice(0, MAX_BILLS).map((bill) => ({
      name: text(bill.merchant),
      date: text(bill.next_date),
      amount: number(bill.typical_amount ?? bill.last_amount),
    })),
    cardsDue: cards.slice(0, MAX_CARDS).map((card) => ({
      name: text(card.name),
      dueDate: text(card.due_date),
      daysUntilDue: number(card.days_until_due),
      overdue: Boolean(card.overdue),
      statementBalance: number(card.statement_balance),
    })),
    // Only the bank's name and that it needs attention: never the reason text, which can carry detail.
    needsAttention: attention.map((item) => text(item.institution_name)).filter(Boolean),
  }
}

/**
 * Reads the finance app and summarizes it. `baseUrl` is empty when it is not
 * configured. Returns `{ status, payload }` like the other proxies here.
 */
export async function fetchFinanceSummary(baseUrl, fetchImpl = fetch, person = 'abe') {
  if (!baseUrl) return { status: 503, payload: { error: 'Finance is not configured (FINANCE_API_URL).' } }

  let upstream
  try {
    // A GET only: the finance app's writes need its own header, which this server never sends.
    upstream = await fetchImpl(`${baseUrl}/api/overview`, { signal: AbortSignal.timeout(8000) })
  } catch {
    return { status: 502, payload: { error: 'Could not reach the finance app.' } }
  }
  if (!upstream.ok) return { status: 502, payload: { error: `The finance app answered ${upstream.status}.` } }

  try {
    return { status: 200, payload: summarizeOverview(await upstream.json(), person) }
  } catch {
    return { status: 502, payload: { error: 'The finance app sent something unreadable.' } }
  }
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/

/**
 * One month of the finance app's day-by-day calendar, trimmed to the days that had
 * money move: the date and what was spent and earned. The finance app's own day notes,
 * transaction counts and month stats stay behind.
 */
export function summarizeCalendar(calendar) {
  const days = Array.isArray(calendar?.days) ? calendar.days : []
  return {
    month: text(calendar?.month),
    days: days
      .map((day) => ({ date: text(day.date), spent: number(day.spent) ?? 0, earned: number(day.earned) ?? 0 }))
      .filter((day) => day.date && (day.spent !== 0 || day.earned !== 0)),
  }
}

/** Reads one month (`YYYY-MM`) from the finance app and trims it. Same `{ status, payload }` shape as the summary. */
export async function fetchFinanceCalendar(baseUrl, month, fetchImpl = fetch) {
  if (!baseUrl) return { status: 503, payload: { error: 'Finance is not configured (FINANCE_API_URL).' } }
  if (!MONTH.test(month ?? '')) return { status: 400, payload: { error: 'month must look like 2026-12.' } }

  let upstream
  try {
    upstream = await fetchImpl(`${baseUrl}/api/calendar?month=${month}`, { signal: AbortSignal.timeout(8000) })
  } catch {
    return { status: 502, payload: { error: 'Could not reach the finance app.' } }
  }
  if (!upstream.ok) return { status: 502, payload: { error: `The finance app answered ${upstream.status}.` } }

  try {
    return { status: 200, payload: summarizeCalendar(await upstream.json()) }
  } catch {
    return { status: 502, payload: { error: 'The finance app sent something unreadable.' } }
  }
}

const MAX_PER_PAGE = 20

const intInRange = (value, fallback, min, max) => {
  const parsed = Number.parseInt(value, 10)
  return Number.isInteger(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback
}

/**
 * A bank's description with the account digits and reference numbers taken out: banks put
 * the last digits of an account or a transaction number in the text ("TRANSFER FROM CHK ...2050
 * TRANSACTION#: 3174"), and those must not leave this machine.
 */
export function scrubName(value) {
  return text(value)
    .replace(/\.{2,}\s*\d+/g, '')
    .replace(/\b(transaction|trans|ref|reference|confirmation|conf|id)\s*(#|no\.?)?\s*:?\s*[\w-]*\d[\w-]*/gi, '')
    .replace(/#\s*\w*\d\w*/g, '')
    .replace(/-?\b\d{4,}\b/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/[\s:,-]+$/, '')
    .trim()
}

/** One page of recent transactions as date, name, amount and category: no account, institution, card digits or notes. */
export function summarizeTransactions(reply) {
  const rows = Array.isArray(reply?.rows) ? reply.rows : []
  return {
    total: number(reply?.total) ?? 0,
    page: number(reply?.page) ?? 1,
    perPage: number(reply?.per_page) ?? rows.length,
    rows: rows.map((row) => ({
      // The finance app's own id, only so a purchase can be flagged for splitting.
      id: text(row.id),
      splitState: ['needs_split', 'open', 'done'].includes(row.split_state) ? row.split_state : '',
      date: text(row.date),
      name: scrubName(row.merchant_name) || scrubName(row.name),
      amount: number(row.amount),
      category: text(row.category_label),
      pending: Boolean(row.pending),
    })),
  }
}

/** The savings goals as title, target, saved, target date and status, without the deposit history or its notes. */
export function summarizeGoals(reply) {
  const goals = Array.isArray(reply?.goals) ? reply.goals : []
  return {
    goals: goals.map((goal) => ({
      title: text(goal.title),
      target: number(goal.amount),
      saved: number(goal.saved) ?? 0,
      date: text(goal.date),
      left: number(goal.left),
      status: text(goal.status),
    })),
  }
}

async function readFinance(baseUrl, path, summarize, fetchImpl) {
  if (!baseUrl) return { status: 503, payload: { error: 'Finance is not configured (FINANCE_API_URL).' } }
  let upstream
  try {
    upstream = await fetchImpl(`${baseUrl}${path}`, { signal: AbortSignal.timeout(8000) })
  } catch {
    return { status: 502, payload: { error: 'Could not reach the finance app.' } }
  }
  if (!upstream.ok) return { status: 502, payload: { error: `The finance app answered ${upstream.status}.` } }
  try {
    return { status: 200, payload: summarize(await upstream.json()) }
  } catch {
    return { status: 502, payload: { error: 'The finance app sent something unreadable.' } }
  }
}

/** Recent transactions, newest first, a page at a time (at most 20 a page). */
export function fetchFinanceTransactions(baseUrl, page, perPage, fetchImpl = fetch) {
  const p = intInRange(page, 1, 1, 10000)
  const size = intInRange(perPage, 7, 1, MAX_PER_PAGE)
  return readFinance(baseUrl, `/api/transactions?page=${p}&per_page=${size}`, summarizeTransactions, fetchImpl)
}

export function fetchFinanceGoals(baseUrl, fetchImpl = fetch) {
  return readFinance(baseUrl, '/api/goals', summarizeGoals, fetchImpl)
}
