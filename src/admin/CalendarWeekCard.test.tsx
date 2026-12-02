// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const calendarMocks = vi.hoisted(() => ({
  getCalendarEvents: vi.fn(),
}))

vi.mock('../data/sheets/repositories', () => calendarMocks)

const local = vi.hoisted(() => ({
  listLocalTasks: vi.fn(),
  createLocalTask: vi.fn(),
  updateLocalTask: vi.fn(),
  deleteLocalTask: vi.fn(),
  request: vi.fn(),
}))

const choresApi = vi.hoisted(() => ({ listChores: vi.fn(), saveChore: vi.fn() }))

vi.mock('../data/chores/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../data/chores/client')>()),
  ...choresApi,
}))

vi.mock('../data/localTasks/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../data/localTasks/client')>()),
  ...local,
}))

import { CalendarWeekCard } from './CalendarWeekCard'
import type { WeatherHook } from '../weather/useWeather'
import { addDaysToKey, todayKey } from '../data/todoist/dates'
import type { LocalTask } from '../data/localTasks/client'

// No location yet: the radar and hourly pages show their waiting messages.
const noWeather: WeatherHook = {
  status: 'error',
  coords: null,
  place: '',
  data: null,
  aqi: null,
  error: '',
  refresh: () => {},
  retry: () => {},
}

beforeEach(() => {
  vi.clearAllMocks()
  window.localStorage.clear()
  vi.stubEnv('VITE_SHEETS_API_BASE_URL', 'https://script.google.com/macros/s/test/exec')
  calendarMocks.getCalendarEvents.mockResolvedValue({ events: [], errors: [], appleConfigured: true })
  local.listLocalTasks.mockResolvedValue([])
  choresApi.listChores.mockResolvedValue([])
  choresApi.saveChore.mockResolvedValue(undefined)
  local.createLocalTask.mockImplementation(async (draft) => task({ id: 'new-1', ...draft }))
  local.updateLocalTask.mockImplementation(async (id, patch) => task({ id, ...patch }))
  // The finance app is off unless a test says otherwise.
  local.request.mockRejectedValue(new Error('offline'))
})

function task(overrides: Partial<LocalTask>): LocalTask {
  return {
    id: 'task-1',
    title: 'A task',
    section: 'work',
    due: '',
    done: false,
    doneAt: '',
    createdAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  }
}

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('CalendarWeekCard', () => {
  it('is not collapsible and keeps the event count in the header', async () => {
    render(<CalendarWeekCard title="Calendar and Weather" idToken="token" weather={noWeather} />)

    expect(await screen.findByText('0 events')).toBeTruthy()
    expect(screen.getByLabelText('Calendar view')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Collapse|Expand/ })).toBeNull()
  })

  it('shows the selected day below the calendar instead of in a popup', async () => {
    const user = userEvent.setup()
    render(<CalendarWeekCard title="Calendar and Weather" idToken="token" weather={noWeather} />)

    await screen.findByLabelText('Calendar view')

    // Today is already open on arrival.
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByText('Nothing scheduled.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByText('Nothing scheduled.')).toBeNull()
  })

  it('opens on today, showing the day\'s activity without a tap', async () => {
    const today = todayKey()
    calendarMocks.getCalendarEvents.mockResolvedValue({
      events: [
        {
          id: 'e1',
          source: 'google',
          title: 'Dentist',
          start: `${today}T09:00:00`,
          end: `${today}T10:00:00`,
          allDay: false,
          location: '',
          calendarName: 'Personal',
        },
      ],
      errors: [],
      appleConfigured: true,
    })
    render(<CalendarWeekCard title="Calendar and Weather" idToken="token" weather={noWeather} />)

    expect(await screen.findByText('Dentist')).toBeTruthy()
    const todayCell = (await screen.findByLabelText('Calendar view')).querySelector('.is-today')
    expect(todayCell?.getAttribute('aria-pressed')).toBe('true')
  })

  it('shows the selected day tasks from the homelab, and lets you add and complete them', async () => {
    const user = userEvent.setup()
    const today = todayKey()
    local.listLocalTasks.mockResolvedValue([
      task({ id: 'today-1', title: 'Standup notes', due: today }),
      task({ id: 'later-1', title: 'Quarterly review', due: addDaysToKey(today, 1) }),
      task({ id: 'undated', title: 'No date' }),
    ])
    render(<CalendarWeekCard title="Calendar and Weather" idToken="token" weather={noWeather} />)

    expect(await screen.findByText('Standup notes')).toBeTruthy()
    expect(screen.queryByText('Quarterly review')).toBeNull()
    expect(screen.queryByText('No date')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Add task' }))
    await user.type(screen.getByLabelText('Task title'), 'Fresh task')
    // The new task defaults to the selected day.
    expect((screen.getByLabelText('Due date') as HTMLInputElement).value).toBe(today)
    await user.click(screen.getByRole('button', { name: 'Add' }))
    await waitFor(() =>
      expect(local.createLocalTask).toHaveBeenCalledWith({ title: 'Fresh task', section: 'work', due: today }),
    )

    await user.click(screen.getByRole('button', { name: 'Complete Standup notes' }))
    await waitFor(() => expect(local.updateLocalTask).toHaveBeenCalledWith('today-1', { done: true }))
  })

  it('puts a recurring chore on the day it falls due, and ticks it off on today', async () => {
    const user = userEvent.setup()
    choresApi.listChores.mockResolvedValue([{ id: 'c1', name: 'Vacuum', category: 'other', intervalDays: 7, lastDone: '' }])
    render(<CalendarWeekCard title="Calendar and Weather" idToken="token" weather={noWeather} />)

    expect(await screen.findByText('Vacuum')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Mark Vacuum done' }))
    await waitFor(() => expect(choresApi.saveChore).toHaveBeenCalledWith(expect.objectContaining({ id: 'c1', lastDone: todayKey() })))
  })

  it('rolls an overdue task onto today', async () => {
    local.listLocalTasks.mockResolvedValue([task({ id: 'old', title: 'Slipped', due: '2020-01-01' })])
    render(<CalendarWeekCard title="Calendar and Weather" idToken="token" weather={noWeather} />)

    expect(await screen.findByText('Slipped')).toBeTruthy()
  })

  it('shows what moved on the day under Money, hidden until asked', async () => {
    const user = userEvent.setup()
    const today = todayKey()
    local.request.mockImplementation(async (path: string) => {
      if (path.startsWith('/finance/calendar')) return { month: '', days: [{ date: today, spent: 1234, earned: 0 }] }
      if (path === '/finance/summary') {
        return { upcomingBills: [{ name: 'Spotify', date: today, amount: 14 }], cardsDue: [], needsAttention: [] }
      }
      throw new Error('unexpected ' + path)
    })
    render(<CalendarWeekCard title="Calendar and Weather" idToken="token" weather={noWeather} />)

    expect(await screen.findByText('Spotify due')).toBeTruthy()
    expect(screen.getByText('$•••••')).toBeTruthy()
    expect(document.body.textContent).not.toContain('1,234')

    await user.click(screen.getByRole('button', { name: 'Show numbers' }))
    expect(screen.getByText('$1,234')).toBeTruthy()
  })

  it('shows the radar and hourly forecast as pages of the month view', async () => {
    const user = userEvent.setup()
    render(<CalendarWeekCard title="Calendar and Weather" idToken="token" weather={noWeather} />)

    expect(await screen.findByLabelText('Calendar view')).toBeTruthy()

    await user.click(screen.getByRole('tab', { name: 'Radar' }))
    expect(screen.queryByLabelText('Calendar view')).toBeNull()
    expect(screen.getByText('Location unavailable — radar needs your position.')).toBeTruthy()

    await user.click(screen.getByRole('tab', { name: 'Hourly' }))
    expect(screen.getByText('The hourly forecast loads with the weather.')).toBeTruthy()

    await user.click(screen.getByRole('tab', { name: 'Calendar' }))
    expect(screen.getByLabelText('Calendar view')).toBeTruthy()
  })

  it('shows the next 24 hours as a row of cards with temperature and rain chance', async () => {
    const user = userEvent.setup()
    const hours = [
      { time: '2026-10-21T15:00', temperature: 71.6, precipitation: 0, precipitationProbability: 10, weatherCode: 0, isDay: true },
      { time: '2026-10-21T16:00', temperature: 70.2, precipitation: 0.12, precipitationProbability: 60, weatherCode: 61, isDay: true },
      { time: '2026-10-22T00:00', temperature: 58.4, precipitation: 0, precipitationProbability: 0, weatherCode: 1, isDay: false },
    ]
    const withForecast: WeatherHook = {
      ...noWeather,
      status: 'ready',
      data: { current: {} as never, hourly: hours, timezone: 'auto' } as unknown as WeatherHook['data'],
    }
    render(<CalendarWeekCard title="Calendar and Weather" idToken="token" weather={withForecast} />)

    await user.click(screen.getByRole('tab', { name: 'Hourly' }))

    const cards = screen.getAllByRole('listitem')
    expect(cards).toHaveLength(3)
    expect(cards[0].getAttribute('aria-label')).toContain('72° Fahrenheit, 10% chance of rain')
    expect(cards[1].getAttribute('aria-label')).toContain('70° Fahrenheit, 60% chance of rain')
    expect(cards[1].textContent).toContain('70°F')
    expect(cards[1].textContent).toContain('60%')
  })

  it('offers a 10 Days page with a city search and a use-my-location button', async () => {
    const user = userEvent.setup()
    const onLocate = vi.fn()
    render(<CalendarWeekCard title="Calendar and Weather" idToken="token" weather={{ ...noWeather, retry: onLocate }} />)

    await user.click(screen.getByRole('tab', { name: '10 Days' }))

    expect(screen.getByRole('textbox', { name: 'City' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Search' }).hasAttribute('disabled')).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Use my location' }))
    expect(onLocate).toHaveBeenCalled()
  })

  it('shows a multi-day all-day event on every day it covers and not the day before', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 5, 12))
    try {
      calendarMocks.getCalendarEvents.mockResolvedValue({
        events: [
          {
            id: 'trip', source: 'google', title: 'Trip', start: '2026-11-08', end: '2026-11-11',
            allDay: true, location: '', calendarName: '',
          },
        ],
        errors: [],
        appleConfigured: true,
      })
      render(<CalendarWeekCard title="Calendar and Weather" idToken="token" weather={noWeather} />)

      expect(await screen.findByLabelText('2026-11-08 has 1 event')).toBeTruthy()
      expect(screen.getByLabelText('2026-11-09 has 1 event')).toBeTruthy()
      expect(screen.getByLabelText('2026-11-10 has 1 event')).toBeTruthy()
      expect(screen.getByLabelText('2026-11-07 has no events')).toBeTruthy()
      expect(screen.getByLabelText('2026-11-11 has no events')).toBeTruthy()
    } finally {
      vi.useRealTimers()
    }
  })
})
