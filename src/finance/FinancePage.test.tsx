// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ request: vi.fn() }))

vi.mock('../data/localTasks/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../data/localTasks/client')>()),
  request: api.request,
}))

import { TasksServerOffline } from '../data/localTasks/client'
import { FinancePage } from './FinancePage'

const summary = {
  asOf: '2026-12-02',
  netWorth: 123456,
  netWorthChange30d: -500,
  cash: 1000,
  investments: 2000,
  debt: 300,
  spentThisMonth: 400,
  usualByToday: 350,
  spentLastMonth: 900,
  incomeThisMonth: 5000,
  dayOfMonth: 2,
  daysInMonth: 31,
  upcomingBills: [{ name: 'Spotify', date: '2026-12-05', amount: 14 }],
  cardsDue: [{ name: 'Card One', dueDate: '2026-12-10', daysUntilDue: 8, overdue: false, statementBalance: 250 }],
  needsAttention: ['Some Bank'],
}

const transactions = (page: number) => ({
  total: 15,
  page,
  perPage: 7,
  rows: Array.from({ length: page === 3 ? 1 : 7 }, (_, index) => ({
    date: '2026-12-01',
    name: `Shop ${page}-${index + 1}`,
    amount: -10 * (index + 1),
    category: 'Shopping',
    pending: index === 0,
  })),
})

/** Answers each path the Finance page reads; `overrides` replaces one. */
function serve(overrides: Record<string, unknown> = {}) {
  api.request.mockImplementation(async (path: string) => {
    const key = Object.keys(overrides).find((prefix) => path.startsWith(prefix))
    if (key) {
      const value = overrides[key]
      if (value instanceof Error) throw value
      return value
    }
    if (path === '/finance/summary') return summary
    const page = /page=(\d+)/.exec(path)
    if (path.startsWith('/finance/transactions')) return transactions(Number(page?.[1] ?? 1))
    if (path === '/finance/goals') {
      return { goals: [{ title: 'Trip fund', target: 2000, saved: 500, date: '2027-06-01', left: 1500, status: 'on_track' }] }
    }
    if (path === '/food/groceries') {
      return { items: [{ name: 'Milk', quantity: '1 gal', category: '', checked: false }, { name: 'Eggs', quantity: '', category: '', checked: true }] }
    }
    throw new Error(`unexpected ${path}`)
  })
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('FinancePage', () => {
  it('hides the numbers until asked, then shows and hides them again', async () => {
    const user = userEvent.setup()
    serve()
    render(<FinancePage />)

    await screen.findByText('Net worth')
    expect(screen.queryByText('$123,456')).toBeNull()
    expect(document.body.textContent).not.toContain('123,456')

    await user.click(screen.getByRole('button', { name: /Show numbers/ }))
    expect(screen.getByText('$123,456')).toBeTruthy()
    expect(screen.getByText(/−\$500 in 30 days/)).toBeTruthy()

    await user.click(screen.getByRole('button', { name: /Hide numbers/ }))
    expect(screen.queryByText('$123,456')).toBeNull()
  })

  it('lists what is due and names a bank to reconnect', async () => {
    serve()
    render(<FinancePage />)

    expect(await screen.findByText(/Card One due/)).toBeTruthy()
    expect(screen.getByText(/Spotify/)).toBeTruthy()
    expect(screen.getByText(/Needs reconnecting: Some Bank/)).toBeTruthy()
  })

  it('says so when the tasks server is off', async () => {
    api.request.mockRejectedValue(new TasksServerOffline())
    render(<FinancePage />)

    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('The tasks server is not running'))
  })

  it('lists recent transactions seven to a page and pages through them, amounts hidden until shown', async () => {
    const user = userEvent.setup()
    serve()
    render(<FinancePage />)

    const card = await screen.findByRole('region', { name: 'Recent transactions' })
    expect(await within(card).findByText('Shop 1-1')).toBeTruthy()
    expect(within(card).getAllByRole('listitem')).toHaveLength(7)
    expect(within(card).getByText('Page 1 of 3')).toBeTruthy()
    expect(within(card).queryByText('-$10.00')).toBeNull()

    await user.click(within(card).getByRole('button', { name: 'Older transactions' }))
    expect(await within(card).findByText('Shop 2-1')).toBeTruthy()
    expect(api.request).toHaveBeenCalledWith('/finance/transactions?page=2&perPage=7')
    await user.click(await within(card).findByRole('button', { name: 'Older transactions' }))
    expect(await within(card).findByText('Shop 3-1')).toBeTruthy()
    expect(within(card).getAllByRole('listitem')).toHaveLength(1)
    expect((within(card).getByRole('button', { name: 'Older transactions' }) as HTMLButtonElement).disabled).toBe(true)

    await user.click(screen.getByRole('button', { name: /Show numbers/ }))
    expect(within(card).getByText('-$10.00')).toBeTruthy()
  })

  it('shows goals as progress, with the dollars hidden until shown', async () => {
    const user = userEvent.setup()
    serve()
    render(<FinancePage />)

    const card = await screen.findByRole('region', { name: 'Goals' })
    expect(await within(card).findByText('Trip fund')).toBeTruthy()
    expect(within(card).getByText('25%')).toBeTruthy()
    expect(card.textContent).not.toContain('$500')

    await user.click(screen.getByRole('button', { name: /Show numbers/ }))
    expect(card.textContent).toContain('$500 of $2,000')
  })

  it('lists the grocery list, what is left to buy first and the ticked ones counted', async () => {
    serve()
    render(<FinancePage />)

    const card = await screen.findByRole('region', { name: 'Grocery list' })
    expect(await within(card).findByText('Milk')).toBeTruthy()
    expect(within(card).queryByText('Eggs')).toBeNull()
    expect(within(card).getByText(/1 already ticked off/)).toBeTruthy()
  })

  it('says so when the grocery list cannot be read, and still shows the rest', async () => {
    serve({ '/food/groceries': new Error('Could not read the grocery list from POV Cooking.') })
    render(<FinancePage />)

    expect(await within(await screen.findByRole('region', { name: 'Grocery list' })).findByText(/Could not read the grocery list/)).toBeTruthy()
    expect(await screen.findByRole('region', { name: 'Goals' })).toBeTruthy()
  })
})
