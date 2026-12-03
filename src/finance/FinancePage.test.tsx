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
    id: `tx-${page}-${index + 1}`,
    splitState: '',
    date: '2026-12-01',
    name: `Shop ${page}-${index + 1}`,
    amount: -10 * (index + 1),
    category: 'Shopping',
    pending: index === 0,
  })),
})

/** Answers each path the Finance page reads; `overrides` replaces one. */
function serve(overrides: Record<string, unknown> = {}) {
  api.request.mockImplementation(async (path: string, init?: RequestInit) => {
    if (init?.method) return { ok: true } // a write
    const key = Object.keys(overrides).find((prefix) => path.startsWith(prefix))
    if (key) {
      const value = overrides[key]
      if (value instanceof Error) throw value
      return value
    }
    if (path === '/finance/summary') return summary
    const page = /page=(\d+)/.exec(path)
    if (path.startsWith('/finance/transactions')) return transactions(Number(page?.[1] ?? 1))
    if (path === '/finance/splits') {
      return {
        items: [
          {
            id: 3, direction: 'owed_to_me', state: 'open', name: 'Dinner out', date: '2026-12-01', amount: 80, outstanding: 40,
            shares: [{ id: 9, person: 'Ciara', amount: 40, settled: false }],
          },
        ],
        suggestions: ['Ciara'],
        toSplit: 0, owedToMe: 40, iOwe: 0,
        people: [{ name: 'Ciara', balance: 40 }],
      }
    }
    if (path === '/finance/goals') {
      return { goals: [{ title: 'Trip fund', target: 2000, saved: 500, date: '2027-06-01', left: 1500, status: 'on_track' }] }
    }
    if (path === '/food/groceries') {
      return { items: [{ id: 'g1', name: 'Milk', quantity: '1 gal', category: '', checked: false }, { id: 'g2', name: 'Eggs', quantity: '', category: '', checked: true }] }
    }
    throw new Error(`unexpected ${path}`)
  })
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('FinancePage', () => {
  it('shows the numbers at once, with net worth, cash, investments, debt and income in one container', async () => {
    serve()
    render(<FinancePage />)

    const money = await screen.findByRole('region', { name: 'Money' })
    expect(within(money).getByText('Net worth')).toBeTruthy()
    expect(within(money).getByText('$123,456')).toBeTruthy()
    expect(within(money).getByText(/−\$500 in 30 days/)).toBeTruthy()
    for (const label of ['Cash', 'Investments', 'Debt', 'Income this month']) {
      expect(within(money).getByText(label)).toBeTruthy()
    }
    expect(within(money).getByText('$5,000')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Show numbers|Hide numbers/ })).toBeNull()
  })

  it('has no Coming up card, but still names a bank to reconnect', async () => {
    serve()
    render(<FinancePage />)

    expect(await screen.findByText(/Needs reconnecting: Some Bank/)).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Coming up' })).toBeNull()
    expect(screen.queryByText(/Card One due/)).toBeNull()
  })

  it('says so when the tasks server is off', async () => {
    api.request.mockRejectedValue(new TasksServerOffline())
    render(<FinancePage />)

    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('The tasks server is not running'))
  })

  it('lists recent transactions seven to a page and pages through them', async () => {
    const user = userEvent.setup()
    serve()
    render(<FinancePage />)

    const card = await screen.findByRole('region', { name: 'Recent transactions' })
    expect(await within(card).findByText('Shop 1-1')).toBeTruthy()
    expect(within(card).getAllByRole('listitem')).toHaveLength(7)
    expect(within(card).getByText('Page 1 of 3')).toBeTruthy()
    expect(within(card).getByText('-$10.00')).toBeTruthy()

    await user.click(within(card).getByRole('button', { name: 'Older transactions' }))
    expect(await within(card).findByText('Shop 2-1')).toBeTruthy()
    expect(api.request).toHaveBeenCalledWith('/finance/transactions?page=2&perPage=7')
    await user.click(await within(card).findByRole('button', { name: 'Older transactions' }))
    expect(await within(card).findByText('Shop 3-1')).toBeTruthy()
    expect(within(card).getAllByRole('listitem')).toHaveLength(1)
    expect((within(card).getByRole('button', { name: 'Older transactions' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('folds the transactions, the splits and the goals away', async () => {
    const user = userEvent.setup()
    serve()
    render(<FinancePage />)

    for (const name of ['Recent transactions', 'Splits', 'Goals']) {
      const card = await screen.findByRole('region', { name })
      const toggle = within(card).getByRole('button', { name })
      expect(toggle.getAttribute('aria-expanded')).toBe('true')
      await user.click(toggle)
      expect(toggle.getAttribute('aria-expanded')).toBe('false')
      expect(within(card).queryByRole('list')).toBeNull()
    }
  })

  it('shows goals as progress with the dollars', async () => {
    serve()
    render(<FinancePage />)

    const card = await screen.findByRole('region', { name: 'Goals' })
    expect(await within(card).findByText('Trip fund')).toBeTruthy()
    expect(within(card).getByText('25%')).toBeTruthy()
    expect(card.textContent).toContain('$500 of $2,000')
  })

  it('flags a purchase to split, then reads the splits again', async () => {
    const user = userEvent.setup()
    serve()
    render(<FinancePage />)

    const card = await screen.findByRole('region', { name: 'Recent transactions' })
    await user.click(await within(card).findByRole('button', { name: 'Split Shop 1-1' }))

    expect(api.request).toHaveBeenCalledWith('/finance/splits', {
      method: 'POST',
      body: JSON.stringify({ transactionId: 'tx-1-1' }),
    })
    await waitFor(() => expect(api.request.mock.calls.filter(([path]) => path === '/finance/splits').length).toBeGreaterThan(2))
  })

  it('shows what is owed and ticks a share paid back', async () => {
    const user = userEvent.setup()
    serve()
    render(<FinancePage />)

    const card = await screen.findByRole('region', { name: 'Splits' })
    expect(await within(card).findByText(/Owed to you \$40\.00/)).toBeTruthy()
    expect(within(card).getByText('Dinner out')).toBeTruthy()
    await user.click(within(card).getByRole('checkbox', { name: /Ciara owes you/ }))
    expect(api.request).toHaveBeenCalledWith('/finance/splits/3/shares/9', {
      method: 'PATCH',
      body: JSON.stringify({ settled: true }),
    })
  })

  it('splits a new purchase with a person for half by default', async () => {
    const user = userEvent.setup()
    serve({
      '/finance/splits': {
        items: [{ id: 5, direction: 'owed_to_me', state: 'needs_split', name: 'Groceries run', date: '2026-12-01', amount: 90, outstanding: 0, shares: [] }],
        suggestions: ['Ciara'],
        toSplit: 1, owedToMe: 0, iOwe: 0, people: [],
      },
    })
    render(<FinancePage />)

    const card = await screen.findByRole('region', { name: 'Splits' })
    await user.click(await within(card).findByRole('button', { name: 'Save split' }))
    expect(api.request).toHaveBeenCalledWith('/finance/splits/5', {
      method: 'PATCH',
      body: JSON.stringify({ shares: [{ person: 'Ciara', amount: 45 }] }),
    })
  })

  it('lists the grocery list, what is left to buy first and the ticked ones folded under Got', async () => {
    serve()
    render(<FinancePage />)

    const card = await screen.findByRole('region', { name: 'Grocery list' })
    expect(await within(card).findByText('Milk')).toBeTruthy()
    expect(within(card).getByText('Got (1)')).toBeTruthy()
  })

  it('adds, ticks, renames and deletes grocery items', async () => {
    const user = userEvent.setup()
    serve()
    render(<FinancePage />)

    const card = await screen.findByRole('region', { name: 'Grocery list' })
    await within(card).findByText('Milk')

    await user.type(within(card).getByLabelText('Item to buy'), 'Bread')
    await user.type(within(card).getByLabelText('Quantity'), '2')
    await user.click(within(card).getByRole('button', { name: 'Add' }))
    expect(api.request).toHaveBeenCalledWith('/food/groceries', { method: 'POST', body: JSON.stringify({ name: 'Bread', quantity: '2' }) })

    await user.click(within(card).getByRole('checkbox', { name: 'Got Milk' }))
    expect(api.request).toHaveBeenCalledWith('/food/groceries/g1', { method: 'PATCH', body: JSON.stringify({ checked: true }) })

    await user.click(within(card).getByRole('button', { name: 'Edit Milk' }))
    const name = within(card).getByLabelText('Name of Milk')
    await user.clear(name)
    await user.type(name, 'Oat milk')
    await user.click(within(card).getByRole('button', { name: 'Save' }))
    expect(api.request).toHaveBeenCalledWith('/food/groceries/g1', { method: 'PATCH', body: JSON.stringify({ name: 'Oat milk', quantity: '1 gal' }) })

    await user.click(within(card).getByRole('button', { name: 'Delete Milk' }))
    expect(api.request).toHaveBeenCalledWith('/food/groceries/g1', { method: 'DELETE' })
  })

  it('says so when the grocery list cannot be read, and still shows the rest', async () => {
    serve({ '/food/groceries': new Error('Could not read the grocery list from POV Cooking.') })
    render(<FinancePage />)

    expect(await within(await screen.findByRole('region', { name: 'Grocery list' })).findByText(/Could not read the grocery list/)).toBeTruthy()
    expect(await screen.findByRole('region', { name: 'Goals' })).toBeTruthy()
  })
})
