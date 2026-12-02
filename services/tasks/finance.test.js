import { describe, expect, it, vi } from 'vitest'

import { fetchFinanceCalendar, fetchFinanceSummary, summarizeCalendar, summarizeOverview } from './finance.js'

/** The finance app's overview, with the fields this server must NOT pass on filled in. */
const overview = () => ({
  as_of: '2026-12-02',
  net_worth: 1000,
  net_worth_change_30d: 50,
  cash: 300,
  investments: 800,
  debt: 100,
  spent_mtd: 120.5,
  spent_last_month: 900,
  usual_by_today: 200,
  income_mtd: 2500,
  day_of_month: 2,
  days_in_month: 31,
  series: [{ date: '2026-01-01', value: 1 }],
  by_person: [{ person: 'Someone', net_worth: 5 }],
  top_categories: [{ category: 'RENT', total: 5 }],
  looks: [{ title: 'secret insight' }],
  items: [{ id: 'i1', institution_name: 'Some Bank', status: 'ok', status_detail: 'token abc' }],
  upcoming_bills: [
    { merchant: 'Spotify', next_date: '2026-12-05', typical_amount: 14.31, last_amount: 13, account: 'Checking ••1234', history: [1, 2] },
  ],
  cards_due: [
    { name: 'Card One', mask: '1234', due_date: '2026-12-10', days_until_due: 8, overdue: false, statement_balance: 250, balance: 999, limit: 5000 },
  ],
  needs_attention: [{ institution_name: 'Some Bank', status: 'reconnect', status_detail: 'login required: details' }],
})

describe('summarizeOverview', () => {
  it('keeps the high-level numbers under the names the tab uses', () => {
    expect(summarizeOverview(overview())).toMatchObject({
      asOf: '2026-12-02',
      netWorth: 1000,
      netWorthChange30d: 50,
      cash: 300,
      investments: 800,
      debt: 100,
      spentThisMonth: 120.5,
      usualByToday: 200,
      spentLastMonth: 900,
      incomeThisMonth: 2500,
      dayOfMonth: 2,
      daysInMonth: 31,
    })
  })

  it('passes on only a bill name, date and amount, and a card name, due date and statement', () => {
    const summary = summarizeOverview(overview())
    expect(summary.upcomingBills).toEqual([{ name: 'Spotify', date: '2026-12-05', amount: 14.31 }])
    expect(summary.cardsDue).toEqual([
      { name: 'Card One', dueDate: '2026-12-10', daysUntilDue: 8, overdue: false, statementBalance: 250 },
    ])
  })

  it('leaves out everything detailed: history, people, categories, accounts, insights, reasons', () => {
    const json = JSON.stringify(summarizeOverview(overview()))
    for (const secret of ['Someone', 'RENT', 'secret insight', '1234', 'token abc', 'login required', 'series', 'history', '999', '5000']) {
      expect(json).not.toContain(secret)
    }
  })

  it('names a bank that needs attention without saying why', () => {
    expect(summarizeOverview(overview()).needsAttention).toEqual(['Some Bank'])
  })

  it('caps the lists so the tab stays a glance', () => {
    const many = overview()
    many.upcoming_bills = Array.from({ length: 12 }, (_, i) => ({ merchant: `B${i}`, next_date: '2026-12-05', typical_amount: 1 }))
    many.cards_due = Array.from({ length: 9 }, (_, i) => ({ name: `C${i}`, due_date: '2026-12-10', days_until_due: i }))
    const summary = summarizeOverview(many)
    expect(summary.upcomingBills).toHaveLength(5)
    expect(summary.cardsDue).toHaveLength(4)
  })

  it('turns anything missing or not a number into null, and survives an empty reply', () => {
    expect(summarizeOverview({ net_worth: 'lots', cash: NaN }).netWorth).toBeNull()
    expect(summarizeOverview({ net_worth: 'lots', cash: NaN }).cash).toBeNull()
    expect(summarizeOverview(undefined)).toMatchObject({ netWorth: null, upcomingBills: [], cardsDue: [], needsAttention: [] })
  })
})

describe('fetchFinanceSummary', () => {
  const reply = (body, ok = true, status = 200) => vi.fn(async () => ({ ok, status, json: async () => body }))

  it('is a 503 when the finance app is not configured, without calling anything', async () => {
    const fetchImpl = vi.fn()
    expect(await fetchFinanceSummary('', fetchImpl)).toMatchObject({ status: 503 })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('reads only /api/overview, with a plain GET', async () => {
    const fetchImpl = reply(overview())
    const { status, payload } = await fetchFinanceSummary('http://finance:8000', fetchImpl)
    expect(status).toBe(200)
    expect(payload.netWorth).toBe(1000)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    const [url, options] = fetchImpl.mock.calls[0]
    expect(url).toBe('http://finance:8000/api/overview')
    expect(options.method).toBeUndefined()
    expect(options.headers).toBeUndefined()
  })

  it('is a 502 when the finance app is unreachable, answers an error, or sends junk', async () => {
    expect((await fetchFinanceSummary('http://x', vi.fn(async () => Promise.reject(new Error('down'))))).status).toBe(502)
    expect((await fetchFinanceSummary('http://x', reply({}, false, 500))).status).toBe(502)
    const junk = vi.fn(async () => ({ ok: true, status: 200, json: async () => Promise.reject(new Error('bad json')) }))
    expect((await fetchFinanceSummary('http://x', junk)).status).toBe(502)
  })

  it('never puts the upstream error text, which could carry detail, in its own reply', async () => {
    const { payload } = await fetchFinanceSummary('http://x', reply({ detail: 'secret stack trace' }, false, 500))
    expect(JSON.stringify(payload)).not.toContain('secret')
  })
})

describe('summarizeCalendar', () => {
  const calendar = () => ({
    month: '2026-12',
    spent: 999,
    biggest_spend: { date: '2026-12-01' },
    days: [
      { date: '2026-12-01', spent: 40.5, earned: 0, net: -40.5, count: 3, future: false, note: 'private note' },
      { date: '2026-12-02', spent: 0, earned: 0, net: 0, count: 0, future: false, note: null },
      { date: '2026-12-03', spent: 0, earned: 2500, net: 2500, count: 1, future: false, note: null },
    ],
  })

  it('keeps only the days money moved, as date, spent and earned', () => {
    expect(summarizeCalendar(calendar())).toEqual({
      month: '2026-12',
      days: [
        { date: '2026-12-01', spent: 40.5, earned: 0 },
        { date: '2026-12-03', spent: 0, earned: 2500 },
      ],
    })
  })

  it('leaves out notes, counts and month statistics', () => {
    const json = JSON.stringify(summarizeCalendar(calendar()))
    for (const secret of ['private note', 'count', 'biggest', '999', 'net']) expect(json).not.toContain(secret)
  })

  it('survives an empty reply', () => {
    expect(summarizeCalendar(undefined)).toEqual({ month: '', days: [] })
  })
})

describe('fetchFinanceCalendar', () => {
  const reply = (body, ok = true, status = 200) => vi.fn(async () => ({ ok, status, json: async () => body }))

  it('is a 503 unconfigured and a 400 for a month that is not YYYY-MM, calling nothing', async () => {
    const fetchImpl = vi.fn()
    expect(await fetchFinanceCalendar('', '2026-12', fetchImpl)).toMatchObject({ status: 503 })
    for (const bad of ['', '2026-13', '2026-1', '../x', '2026-12&x=1']) {
      expect(await fetchFinanceCalendar('http://x', bad, fetchImpl)).toMatchObject({ status: 400 })
    }
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('reads only that month with a plain GET', async () => {
    const fetchImpl = reply({ month: '2026-12', days: [] })
    const { status } = await fetchFinanceCalendar('http://finance:8000', '2026-12', fetchImpl)
    expect(status).toBe(200)
    const [url, options] = fetchImpl.mock.calls[0]
    expect(url).toBe('http://finance:8000/api/calendar?month=2026-12')
    expect(options.method).toBeUndefined()
  })

  it('is a 502 when unreachable or the finance app errors', async () => {
    expect((await fetchFinanceCalendar('http://x', '2026-12', vi.fn(async () => Promise.reject(new Error('down'))))).status).toBe(502)
    expect((await fetchFinanceCalendar('http://x', '2026-12', reply({}, false, 500))).status).toBe(502)
  })
})
