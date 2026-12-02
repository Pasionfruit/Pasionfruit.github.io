// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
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

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('FinancePage', () => {
  it('hides the numbers until asked, then shows and hides them again', async () => {
    const user = userEvent.setup()
    api.request.mockResolvedValue(summary)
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
    api.request.mockResolvedValue(summary)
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
})
