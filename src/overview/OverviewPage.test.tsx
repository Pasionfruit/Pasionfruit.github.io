// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sheets = vi.hoisted(() => ({
  getGarminWellness: vi.fn(),
  getTrainingRecords: vi.fn(),
  getGarminHealth: vi.fn(),
}))
const local = vi.hoisted(() => ({ listLocalTasks: vi.fn(), getPlannedMeals: vi.fn() }))
const chores = vi.hoisted(() => ({ listChores: vi.fn() }))

vi.mock('../data/sheets/repositories', () => sheets)
vi.mock('../data/chores/client', () => chores)
vi.mock('../data/localTasks/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../data/localTasks/client')>()),
  ...local,
}))
vi.mock('../admin/news/NewsDashboard', () => ({ NewsDashboard: () => null }))
vi.mock('../admin/ciara/CiaraDashboard', () => ({ CiaraDashboard: () => null }))

import { TasksServerOffline } from '../data/localTasks/client'
import { todayKey } from '../data/todoist/dates'
import { OverviewPage } from './OverviewPage'

const TODAY = todayKey()
const region = (name: string) => screen.findByRole('region', { name })

beforeEach(() => {
  sheets.getGarminWellness.mockResolvedValue([
    {
      date: TODAY,
      sleep_score: '84',
      sleep_duration_h: '7.5',
      resting_hr: '50',
      hrv: '62',
      body_battery_high: '90',
      steps: '4000',
      intensity_minutes: '20',
    },
  ])
  sheets.getTrainingRecords.mockResolvedValue([])
  sheets.getGarminHealth.mockResolvedValue([])
  local.listLocalTasks.mockResolvedValue([
    { id: 'a', title: 'a', section: 'work', due: '', done: false, doneAt: '', createdAt: '' },
    { id: 'b', title: 'b', section: 'etc', due: '2020-01-01', done: false, doneAt: '', createdAt: '' },
  ])
  local.getPlannedMeals.mockResolvedValue([{ id: 'm', recipeId: 'm', title: 'Crockpot Lasagna' }])
  chores.listChores.mockResolvedValue([])
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('OverviewPage', () => {
  it("recaps last night's sleep and today's meals and tasks", async () => {
    render(<OverviewPage idToken="t" />)

    const sleep = await region('Sleep')
    expect(within(sleep).getByText('84')).toBeTruthy()
    expect(within(sleep).getByText(/7\.5 h asleep/)).toBeTruthy()

    const today = await region('Today')
    expect(within(today).getByText(/Cook Crockpot Lasagna/)).toBeTruthy()
    expect(within(today).getByText('2 open tasks')).toBeTruthy()

    expect(within(await region('This week')).getByText(/1 overdue/)).toBeTruthy()
  })

  it('says so when the tasks server is off, and still shows sleep', async () => {
    local.listLocalTasks.mockRejectedValue(new TasksServerOffline())
    local.getPlannedMeals.mockRejectedValue(new TasksServerOffline())
    render(<OverviewPage idToken="t" />)

    expect(within(await region('Sleep')).getByText('84')).toBeTruthy()
    expect(within(await region('Today')).getByText('Meals: the tasks server is off')).toBeTruthy()
  })

  it('says there is no sleep data rather than showing zeros', async () => {
    sheets.getGarminWellness.mockResolvedValue([])
    render(<OverviewPage idToken="t" />)

    expect(within(await region('Sleep')).getByText(/No sleep data/)).toBeTruthy()
  })
})
