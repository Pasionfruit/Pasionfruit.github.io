// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { DayBlock, LocalTask, PlannedMeal } from '../data/localTasks/client'

const api = vi.hoisted(() => ({
  listLocalTasks: vi.fn(),
  createLocalTask: vi.fn(),
  updateLocalTask: vi.fn(),
  deleteLocalTask: vi.fn(),
  getPlannedMeals: vi.fn(),
  listBlocks: vi.fn(),
  createBlock: vi.fn(),
  updateBlock: vi.fn(),
  deleteBlock: vi.fn(),
  reorderLocalTasks: vi.fn(),
}))
const sheets = vi.hoisted(() => ({ getTrainingRecords: vi.fn(), getGarminHealth: vi.fn() }))
const choresApi = vi.hoisted(() => ({ listChores: vi.fn(), saveChore: vi.fn(), deleteChore: vi.fn() }))

vi.mock('../data/localTasks/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../data/localTasks/client')>()),
  ...api,
}))
vi.mock('../data/sheets/repositories', () => sheets)
vi.mock('../data/chores/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../data/chores/client')>()),
  ...choresApi,
}))

import { TasksServerOffline } from '../data/localTasks/client'
import { todayKey, tomorrowKey } from '../data/todoist/dates'
import { localDayKey } from '../admin/chores/choreStatus'
import { TasksPage } from './TasksPage'

const TODAY = todayKey()
const TOMORROW = tomorrowKey()

const task = (id: string, over: Partial<LocalTask> = {}): LocalTask => ({
  id,
  title: id,
  section: 'work',
  due: '',
  done: false,
  doneAt: '',
  createdAt: '2026-12-01T00:00:00.000Z',
  ...over,
})

const block = (over: Partial<DayBlock> = {}): DayBlock => ({
  id: 'b1',
  date: TODAY,
  start: '09:00',
  end: '10:00',
  title: 'Deep work',
  section: 'work',
  taskId: '',
  done: false,
  ...over,
})

const meals: Record<string, PlannedMeal[]> = {
  [TODAY]: [{ id: 'm1', recipeId: 'm1', title: 'Crockpot Lasagna', prepTimeMinutes: 30, cookTimeMinutes: 180 }],
  [TOMORROW]: [{ id: 'm2', recipeId: 'm2', title: 'Tomorrow Tacos', prepTimeMinutes: 20, cookTimeMinutes: 10 }],
}

/** A plan row for a local day: the sheet keys it by an ISO timestamp at local midnight. */
function planFor(dayKey: string, morning: string, evening: string) {
  const [y, m, d] = dayKey.split('-').map(Number)
  return {
    training_id: `plan-${dayKey}`,
    date: new Date(y, m - 1, d).toISOString(),
    morning_workout: morning,
    evening_workout: evening,
    completed_morning: false,
    completed_evening: false,
  }
}

const activity = (id: string, title: string, minutes: string, date = TODAY) => ({
  date,
  activity_type: 'other',
  title,
  distance_mi: '',
  duration_min: minutes,
  avg_hr: '',
  max_hr: '',
  calories: '',
  tss: '',
  activity_id: id,
})

function renderPage() {
  return render(<TasksPage />)
}

const region = (name: string) => screen.getByRole('region', { name })

/** The hourly plan starts folded; this opens it and hands back its region. */
async function openPlan() {
  const plan = await screen.findByRole('region', { name: 'Hourly plan' })
  const toggle = within(plan).getByRole('button', { name: /Hourly plan/ })
  if (toggle.getAttribute('aria-expanded') === 'false') await userEvent.click(toggle)
  return plan
}

beforeEach(() => {
  api.listLocalTasks.mockResolvedValue([])
  api.createLocalTask.mockImplementation(async (draft) => task('new', { ...draft, createdAt: new Date().toISOString() }))
  api.updateLocalTask.mockImplementation(async (id, patch) => task(id, patch))
  api.deleteLocalTask.mockResolvedValue(undefined)
  api.getPlannedMeals.mockImplementation(async (date: string) => meals[date] ?? [])
  api.listBlocks.mockResolvedValue([])
  api.createBlock.mockImplementation(async (draft) => block({ id: 'created', taskId: '', ...draft }))
  api.updateBlock.mockImplementation(async (id, patch) => block({ id, ...patch }))
  api.deleteBlock.mockResolvedValue(undefined)
  sheets.getTrainingRecords.mockResolvedValue([])
  sheets.getGarminHealth.mockResolvedValue([])
  choresApi.listChores.mockResolvedValue([])
  choresApi.saveChore.mockResolvedValue(undefined)
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('type filters', () => {
  it('offers the filters in order as icons only, and lists everything in one list with its type underneath', async () => {
    api.listLocalTasks.mockResolvedValue([task('w', { title: 'A work thing' }), task('e', { title: 'Odd job', section: 'etc' })])
    renderPage()

    const all = await screen.findByRole('region', { name: 'All tasks' })
    expect(await within(all).findByText('A work thing')).toBeTruthy()
    expect(within(all).getByText('Odd job')).toBeTruthy()
    // Each item's type is a description under it; today's meal and workout are in the same list.
    expect(within(all).getByText('ETC')).toBeTruthy()
    expect(within(all).getAllByText('Work').length).toBeGreaterThan(0)
    expect(await within(all).findByText('Cook Crockpot Lasagna')).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Chores' })).toBeNull()
    const pills = within(screen.getByRole('group', { name: 'Filter by type' })).getAllByRole('button')
    expect(pills.map((pill) => pill.getAttribute('aria-label'))).toEqual(['All', 'Training', 'Chores', 'Work', 'Food', 'ETC'])
    expect(pills.every((pill) => pill.querySelector('svg') && !pill.textContent)).toBe(true)
    expect(pills[0].getAttribute('aria-pressed')).toBe('true')
  })

  it('narrows to one type and comes back with All', async () => {
    const user = userEvent.setup()
    api.listLocalTasks.mockResolvedValue([task('w', { title: 'A work thing' }), task('c', { title: 'Sweep', section: 'chores' })])
    renderPage()
    await within(await screen.findByRole('region', { name: 'All tasks' })).findByText('Sweep')

    await user.click(screen.getByRole('group', { name: 'Filter by type' }).querySelector('[title="Work"]') as HTMLElement)

    expect(screen.getByRole('region', { name: 'Work' })).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'All tasks' })).toBeNull()
    expect(screen.queryByText('Sweep')).toBeNull()

    // A chosen type shows even when it is empty.
    await user.click(screen.getByRole('group', { name: 'Filter by type' }).querySelector('[title="ETC"]') as HTMLElement)
    expect(screen.getByRole('region', { name: 'ETC' })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'All' }))
    expect(within(screen.getByRole('region', { name: 'All tasks' })).getByText('Sweep')).toBeTruthy()
  })

  it('filters the hourly plan too, hiding blocks of other types', async () => {
    const user = userEvent.setup()
    api.listBlocks.mockResolvedValue([
      block({ id: 'w', title: 'Deep work', section: 'work' }),
      block({ id: 'f', title: 'Cook dinner', section: 'food', start: '18:00', end: '19:00' }),
    ])
    renderPage()
    const plan = await openPlan()
    expect(await within(plan).findByText('Cook dinner')).toBeTruthy()
    expect(within(plan).getByText('Deep work')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Food' }))

    expect(within(plan).getByText('Cook dinner')).toBeTruthy()
    expect(within(plan).queryByText('Deep work')).toBeNull()
  })
})

describe('today and tomorrow', () => {
  it("shows today's meal, then tomorrow's after switching", async () => {
    const user = userEvent.setup()
    renderPage()
    expect(await within(await screen.findByRole('region', { name: 'All tasks' })).findByText('Cook Crockpot Lasagna')).toBeTruthy()
    expect(within(region('All tasks')).getByText('210 min')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Tomorrow' }))

    expect(await within(region('All tasks')).findByText('Cook Tomorrow Tacos')).toBeTruthy()
    expect(within(region('All tasks')).queryByText('Cook Crockpot Lasagna')).toBeNull()
    expect(api.getPlannedMeals).toHaveBeenCalledWith(TOMORROW)
    expect(screen.getByRole('button', { name: 'Tomorrow' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('gives today the undated and overdue tasks, and tomorrow only what is due tomorrow', async () => {
    const user = userEvent.setup()
    api.listLocalTasks.mockResolvedValue([
      task('undated', { title: 'Undated report' }),
      task('overdue', { title: 'Overdue invoice', due: '2020-01-01' }),
      task('tomorrow', { title: 'Tomorrow deck', due: TOMORROW }),
    ])
    renderPage()
    const work = await screen.findByRole('region', { name: 'All tasks' })
    expect(await within(work).findByText('Undated report')).toBeTruthy()
    expect(within(work).getByText('Overdue invoice')).toBeTruthy()
    expect(within(work).queryByText('Tomorrow deck')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Tomorrow' }))

    expect(within(region('All tasks')).getByText('Tomorrow deck')).toBeTruthy()
    expect(within(region('All tasks')).queryByText('Undated report')).toBeNull()
    expect(within(region('All tasks')).queryByText('Overdue invoice')).toBeNull()
  })

  it('starts a task added on tomorrow due tomorrow, and a task added today undated', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Add task' }))

    await user.type(screen.getByLabelText('Task title'), 'Prep slides')
    await user.click(within(screen.getByRole('form', { name: 'Add task' })).getByRole('button', { name: 'Add' }))
    expect(api.createLocalTask).toHaveBeenLastCalledWith({ title: 'Prep slides', section: 'work', due: '' })

    await user.click(screen.getByRole('button', { name: 'Tomorrow' }))
    await user.click(screen.getByRole('button', { name: 'Add task' }))
    await user.type(screen.getByLabelText('Task title'), 'Send recap')
    await user.click(within(screen.getByRole('form', { name: 'Add task' })).getByRole('button', { name: 'Add' }))
    expect(api.createLocalTask).toHaveBeenLastCalledWith({ title: 'Send recap', section: 'work', due: TOMORROW })
  })

  it('has one Add task button that picks the type, starting from the active filter, ETC included', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('group', { name: 'Filter by type' }).then((group) => group.querySelector('[title="Chores"]') as HTMLElement))
    expect(screen.getAllByRole('button', { name: 'Add task' })).toHaveLength(1)
    expect(screen.queryByLabelText('New chores task')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Add task' }))
    const types = within(screen.getByRole('group', { name: 'Task type' }))
    expect(types.getByRole('button', { name: 'Chores' }).getAttribute('aria-pressed')).toBe('true')

    await user.click(types.getByRole('button', { name: 'ETC' }))
    await user.type(screen.getByLabelText('Task title'), 'Renew passport')
    await user.click(within(screen.getByRole('form', { name: 'Add task' })).getByRole('button', { name: 'Add' }))
    expect(api.createLocalTask).toHaveBeenLastCalledWith({ title: 'Renew passport', section: 'etc', due: '' })
  })
})

describe('training', () => {
  it('checks the plan off from what was recorded, Hevy included, and leaves the evening open', async () => {
    sheets.getTrainingRecords.mockResolvedValue([planFor(TODAY, 'Easy Run 20 min', 'Stretch 10 min')])
    // Hevy arrives through Apple Health as a merged row; Yesterday's must not count today.
    sheets.getGarminHealth.mockResolvedValue([
      activity('apple_2026-12-02T07:30', 'Strength (Hevy)', '45'),
      activity('1', 'Yesterday Ride', '60', '2000-01-01'),
    ])
    renderPage()

    const training = await screen.findByRole('region', { name: 'All tasks' })
    expect(await within(training).findByText('Strength (Hevy) · 45 min')).toBeTruthy()
    expect(within(training).getByText('Not yet')).toBeTruthy()
    expect(within(training).queryByText(/Yesterday Ride/)).toBeNull()
  })

  it('skips a rest day slot and lists the extra activity as unplanned', async () => {
    sheets.getTrainingRecords.mockResolvedValue([planFor(TODAY, 'Rest day', 'Swim 2k')])
    sheets.getGarminHealth.mockResolvedValue([activity('311', 'Pool Swim', '35'), activity('310', 'Strength', '45')])
    renderPage()

    const training = await screen.findByRole('region', { name: 'All tasks' })
    expect(await within(training).findByText('Strength · 45 min')).toBeTruthy()
    expect(within(training).getByText('Unplanned workout')).toBeTruthy()
    expect(within(training).getByText('Pool Swim · 35 min')).toBeTruthy()
    expect(within(training).queryByText(/Morning/)).toBeNull()
  })

  it("shows tomorrow's workouts as a plan alone, with nothing to check off", async () => {
    const user = userEvent.setup()
    sheets.getTrainingRecords.mockResolvedValue([planFor(TOMORROW, 'Long Run 10 mi', 'Rest day')])
    renderPage()
    await screen.findByRole('region', { name: 'All tasks' })

    await user.click(screen.getByRole('button', { name: 'Tomorrow' }))

    const training = region('All tasks')
    expect(await within(training).findByText(/Long Run 10 mi/)).toBeTruthy()
    expect(within(training).queryByText('Not yet')).toBeNull()
    expect(within(training).queryByText(/Checked off from Garmin/)).toBeNull()
  })
})

describe('chores', () => {
  const vacuum = { id: 'c1', name: 'Vacuum', category: 'kitchen', intervalDays: 7, lastDone: '' }

  it('marks a due chore done today, which takes it off the list', async () => {
    const user = userEvent.setup()
    choresApi.listChores.mockResolvedValue([vacuum])
    renderPage()
    expect(await within(await screen.findByRole('region', { name: 'All tasks' })).findByText('Vacuum')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Mark Vacuum done' }))

    expect(choresApi.saveChore).toHaveBeenCalledWith({ ...vacuum, lastDone: localDayKey(new Date()) })
    await waitFor(() => expect(screen.queryByText('Vacuum')).toBeNull())
  })

  it('looks ahead to tomorrow without a way to tick anything off', async () => {
    const user = userEvent.setup()
    choresApi.listChores.mockResolvedValue([vacuum])
    renderPage()
    await within(await screen.findByRole('region', { name: 'All tasks' })).findByText('Vacuum')

    await user.click(screen.getByRole('button', { name: 'Tomorrow' }))

    expect(within(region('All tasks')).getByText('Vacuum')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Mark Vacuum done' })).toBeNull()
  })
})

describe('hourly plan', () => {
  async function openForm() {
    const user = userEvent.setup()
    renderPage()
    const plan = await openPlan()
    await user.click(within(plan).getByRole('button', { name: 'Add block' }))
    return { user, plan }
  }

  it('adds a block at a chosen time and length, and draws it with its times', async () => {
    const { user, plan } = await openForm()

    await user.type(within(plan).getByLabelText('Block title'), 'Deep work')
    await user.selectOptions(within(plan).getByLabelText('Block start'), '09:00')
    await user.selectOptions(within(plan).getByLabelText('Block length'), '90')
    await user.click(within(plan).getByRole('button', { name: 'Add to plan' }))

    expect(api.createBlock).toHaveBeenCalledWith(
      expect.objectContaining({ date: TODAY, start: '09:00', end: '10:30', title: 'Deep work', section: '' }),
    )
    expect(await within(plan).findByText('Deep work')).toBeTruthy()
    expect(within(plan).getByText('9 AM – 10:30 AM')).toBeTruthy()
  })

  it('opens the form at the hour that was clicked', async () => {
    const user = userEvent.setup()
    renderPage()
    const plan = await openPlan()

    await user.click(within(plan).getByRole('button', { name: 'Plan something at 2 PM' }))

    expect((within(plan).getByLabelText('Block start') as HTMLSelectElement).value).toBe('14:00')
  })

  it('shows the reason when the server refuses an overlap, and keeps the form open', async () => {
    api.createBlock.mockRejectedValue(new Error('That overlaps "Lunch" (12:00–13:00).'))
    const { user, plan } = await openForm()

    await user.type(within(plan).getByLabelText('Block title'), 'Call')
    await user.click(within(plan).getByRole('button', { name: 'Add to plan' }))

    expect((await within(plan).findByRole('alert')).textContent).toContain('overlaps "Lunch"')
    expect(within(plan).getByLabelText('Block title')).toBeTruthy()
  })

  it('schedules a task from the picker, and ticking the block completes the task', async () => {
    api.listLocalTasks.mockResolvedValue([task('t1', { title: 'Write report' })])
    api.createBlock.mockImplementation(async (draft) => block({ id: 'created', ...draft }))
    const { user, plan } = await openForm()
    await within(region('All tasks')).findByText('Write report')

    await user.selectOptions(within(plan).getByLabelText('What to schedule'), 'task:t1')
    await user.selectOptions(within(plan).getByLabelText('Block start'), '11:00')
    await user.click(within(plan).getByRole('button', { name: 'Add to plan' }))

    expect(api.createBlock).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Write report', section: 'work', taskId: 't1', start: '11:00', end: '12:00' }),
    )

    await user.click(await within(plan).findByRole('button', { name: 'Complete Write report' }))

    expect(api.updateLocalTask).toHaveBeenCalledWith('t1', expect.objectContaining({ done: true }))
    // The block shares the task's state: it is the same item, now done.
    await waitFor(() => expect(within(plan).getByRole('button', { name: 'Reopen Write report' })).toBeTruthy())
  })

  it('offers meals, workouts and chores from the day, and not what is already scheduled', async () => {
    sheets.getTrainingRecords.mockResolvedValue([planFor(TODAY, 'Easy Run 20 min', 'Rest day')])
    choresApi.listChores.mockResolvedValue([{ id: 'c1', name: 'Vacuum', category: 'kitchen', intervalDays: 7, lastDone: '' }])
    api.listBlocks.mockResolvedValue([block({ title: 'Cook Crockpot Lasagna', section: 'food', taskId: '' })])
    const { plan } = await openForm()
    await within(region('All tasks')).findByText('Vacuum')
    await within(region('All tasks')).findByText(/Easy Run/)

    const picker = within(plan).getByLabelText('What to schedule')
    const options = within(picker).getAllByRole('option').map((option) => option.textContent)
    expect(options).toContain('Vacuum')
    expect(options).toContain('Morning Easy Run 20 min')
    // The lasagna is already a block, so it is not offered again.
    expect(options).not.toContain('Cook Crockpot Lasagna')
  })

  it('removes a block', async () => {
    const user = userEvent.setup()
    api.listBlocks.mockResolvedValue([block()])
    renderPage()
    const plan = await openPlan()
    await within(plan).findByText('Deep work')

    await user.click(within(plan).getByRole('button', { name: 'Remove Deep work from the plan' }))

    expect(api.deleteBlock).toHaveBeenCalledWith('b1')
    await waitFor(() => expect(within(plan).queryByText('Deep work')).toBeNull())
  })

  it('loads the plan for tomorrow when the day is switched', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('region', { name: 'Hourly plan' })

    await user.click(screen.getByRole('button', { name: 'Tomorrow' }))

    await waitFor(() => expect(api.listBlocks).toHaveBeenCalledWith(TOMORROW))
  })
})

describe('when the tasks server is off', () => {
  it('says so, still loads training and chores, and disables the plan', async () => {
    api.listLocalTasks.mockRejectedValue(new TasksServerOffline())
    api.getPlannedMeals.mockRejectedValue(new TasksServerOffline())
    api.listBlocks.mockRejectedValue(new TasksServerOffline())
    sheets.getTrainingRecords.mockResolvedValue([planFor(TODAY, 'Easy Run 20 min', 'Rest day')])
    choresApi.listChores.mockResolvedValue([{ id: 'c1', name: 'Vacuum', category: 'kitchen', intervalDays: 7, lastDone: '' }])
    renderPage()

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('The tasks server is not running')
    expect(await within(region('All tasks')).findByText(/Easy Run/)).toBeTruthy()
    expect(await within(region('All tasks')).findByText('Vacuum')).toBeTruthy()
    expect(within(region('Hourly plan')).getByText(/tasks server is off/)).toBeTruthy()
    expect((within(await openPlan()).getByRole('button', { name: 'Add block' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Add task' }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('managing chores', () => {
  it('opens the chore manager under Chores, and re-reads the chores after one is added', async () => {
    const user = userEvent.setup()
    choresApi.listChores.mockResolvedValue([{ id: 'c1', name: 'Vacuum', category: 'kitchen', intervalDays: 7, lastDone: '' }])
    renderPage()
    await within(await screen.findByRole('region', { name: 'All tasks' })).findByText('Vacuum')
    await user.click(screen.getByRole('group', { name: 'Filter by type' }).querySelector('[title="Chores"]') as HTMLElement)
    expect(screen.queryByRole('button', { name: 'Add a chore' })).toBeNull()

    await user.click(screen.getByText('Manage recurring chores'))
    expect(await screen.findByRole('heading', { name: 'Recurring chores' })).toBeTruthy()
    const before = choresApi.listChores.mock.calls.length
    await user.click(screen.getByRole('button', { name: 'Add a chore' }))
    await user.type(screen.getByLabelText('Chore name'), 'Water plants')
    await user.click(screen.getByRole('button', { name: 'Add chore' }))

    await waitFor(() => expect(choresApi.saveChore).toHaveBeenCalledWith(expect.objectContaining({ name: 'Water plants' })))
    await waitFor(() => expect(choresApi.listChores.mock.calls.length).toBeGreaterThan(before))
  })
})

describe('adding with words', () => {
  it('reads a repeat and a date out of the title and keeps them out of it', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Add task' }))
    await user.type(screen.getByLabelText('Task title'), 'Water plants every other tuesday')
    await user.click(within(screen.getByRole('form', { name: 'Add task' })).getByRole('button', { name: 'Add' }))
    expect(api.createLocalTask).toHaveBeenLastCalledWith(
      expect.objectContaining({ title: 'Water plants', repeat: { unit: 'week', every: 2, weekdays: [2] } }),
    )

    await user.click(await screen.findByRole('button', { name: 'Add task' }))
    await user.type(screen.getByLabelText('Task title'), 'Pay rent on dec 5')
    await user.click(within(screen.getByRole('form', { name: 'Add task' })).getByRole('button', { name: 'Add' }))
    const call = api.createLocalTask.mock.calls.at(-1)?.[0]
    expect(call.title).toBe('Pay rent')
    expect(call.due).toMatch(/-12-05$/)
  })
})

describe('late tasks and ordering', () => {
  it('warns on a late task, shows its date at the right, and reschedules it to today', async () => {
    const user = userEvent.setup()
    api.listLocalTasks.mockResolvedValue([task('late', { title: 'Overdue invoice', due: '2020-01-01' })])
    renderPage()
    const all = await screen.findByRole('region', { name: 'All tasks' })
    expect(await within(all).findByRole('img', { name: 'Late' })).toBeTruthy()

    await user.click(within(all).getByRole('button', { name: 'Reschedule Overdue invoice to today' }))

    expect(api.updateLocalTask).toHaveBeenCalledWith('late', { due: TODAY })
  })

  it('moves a task with the arrow keys and saves the order', async () => {
    const user = userEvent.setup()
    api.reorderLocalTasks.mockResolvedValue([])
    api.listLocalTasks.mockResolvedValue([task('a', { title: 'First' }), task('b', { title: 'Second' })])
    renderPage()
    await screen.findByText('Second')

    screen.getByRole('button', { name: 'Reorder Second' }).focus()
    await user.keyboard('{ArrowUp}')

    expect(api.reorderLocalTasks).toHaveBeenCalledWith(['b', 'a'])
  })
})

describe('rearranging All', () => {
  it('puts a grip on a meal too, and remembers where it was dragged', async () => {
    const user = userEvent.setup()
    window.localStorage.removeItem('tasks-all-order')
    api.listLocalTasks.mockResolvedValue([task('a', { title: 'First' })])
    renderPage()
    const all = await screen.findByRole('region', { name: 'All tasks' })
    await within(all).findByText('First')

    const grip = await within(all).findByRole('button', { name: 'Reorder Cook Crockpot Lasagna' })
    grip.focus()
    await user.keyboard('{ArrowDown}')

    // The meal stood first; one step down, it now follows the first workout.
    const saved: string[] = JSON.parse(window.localStorage.getItem('tasks-all-order') ?? '[]')
    expect(saved[0]).toMatch(/^workout:/)
    expect(saved[1]).toMatch(/^meal:/)
    const titles = [...all.querySelectorAll('.task-title')].map((node) => node.textContent ?? '')
    expect(titles.findIndex((title) => title.startsWith('Cook'))).toBe(1)
    window.localStorage.removeItem('tasks-all-order')
  })
})

describe('collapsing the hourly plan', () => {
  it('starts folded to what the current hour holds, or says nothing is scheduled, and opens on a click', async () => {
    const user = userEvent.setup()
    const now = new Date()
    const pad = (n: number) => String(n).padStart(2, '0')
    const startHour = now.getHours()
    api.listBlocks.mockResolvedValue(
      startHour >= 23 ? [] : [block({ title: 'Right now', start: `${pad(startHour)}:00`, end: `${pad(startHour + 1)}:00` })],
    )
    renderPage()
    const plan = await screen.findByRole('region', { name: 'Hourly plan' })

    expect(within(plan).getByRole('button', { name: /Hourly plan/ }).getAttribute('aria-expanded')).toBe('false')
    expect(within(plan).queryByRole('button', { name: /Plan something at/ })).toBeNull()
    await waitFor(() =>
      expect(within(plan).getByRole('status').textContent).toMatch(startHour >= 23 ? /Nothing scheduled/ : /Now:\s*Right now/),
    )

    await user.click(within(plan).getByRole('button', { name: /Hourly plan/ }))
    expect(within(plan).getAllByRole('button', { name: /Plan something at/ }).length).toBeGreaterThan(0)
  })
})

describe('editing a task and revising', () => {
  it('opens a task by its name to change it, and deletes it from there', async () => {
    const user = userEvent.setup()
    api.listLocalTasks.mockResolvedValue([task('a', { title: 'Water plants', section: 'etc' })])
    renderPage()
    const all = await screen.findByRole('region', { name: 'All tasks' })

    expect(within(all).queryByRole('button', { name: 'Delete Water plants' })).toBeNull()
    await user.click(await within(all).findByRole('button', { name: 'Edit Water plants' }))
    const form = screen.getByRole('form', { name: 'Edit Water plants' })
    const title = within(form).getByLabelText('Task title')
    await user.clear(title)
    await user.type(title, 'Water the ferns')
    await user.click(within(form).getByRole('button', { name: 'Work' }))
    await user.click(within(form).getByRole('button', { name: 'Save' }))

    expect(api.updateLocalTask).toHaveBeenCalledWith('a', { title: 'Water the ferns', section: 'work', due: '' })

    await user.click(await within(all).findByRole('button', { name: 'Edit Water the ferns' }))
    await user.click(screen.getByRole('button', { name: 'Delete Water the ferns' }))
    expect(api.deleteLocalTask).toHaveBeenCalledWith('a')
  })

  it('opens Revise with chores, birthdays and events, training and work', async () => {
    const user = userEvent.setup()
    api.listLocalTasks.mockResolvedValue([
      task('b', { title: "Ciara's birthday", section: 'etc', due: '2027-03-04', repeat: { unit: 'year', every: 1 } }),
      task('w', { title: 'Send the report', section: 'work' }),
    ])
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Revise' }))
    const panel = screen.getByRole('region', { name: 'Revise' })

    await user.click(within(panel).getByRole('button', { name: 'Birthdays and events' }))
    expect(within(panel).getByText("Ciara's birthday")).toBeTruthy()
    expect(within(panel).queryByText('Send the report')).toBeNull()

    await user.click(within(panel).getByRole('button', { name: 'Work' }))
    expect(within(panel).getByText('Send the report')).toBeTruthy()

    await user.click(within(panel).getByRole('button', { name: 'Training' }))
    expect(within(panel).getByText(/Sign in as admin/)).toBeTruthy()
    expect(within(panel).getByRole('button', { name: 'Chores' })).toBeTruthy()
  })
  it('pages birthdays by month', async () => {
    const user = userEvent.setup()
    api.listLocalTasks.mockResolvedValue([
      task('m', { title: 'Mum birthday', section: 'etc', due: '2027-03-04', repeat: { unit: 'year', every: 1 } }),
      task('j', { title: 'Jo birthday', section: 'etc', due: '2027-04-09', repeat: { unit: 'year', every: 1 } }),
    ])
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Revise' }))
    const panel = screen.getByRole('region', { name: 'Revise' })
    await user.click(within(panel).getByRole('button', { name: 'Birthdays and events' }))

    const label = () => within(panel).getByRole('group', { name: 'Month' }).querySelector('strong')!.textContent
    expect(label()).toBe('March')
    expect(within(panel).queryByText('Jo birthday')).toBeNull()
    await user.click(within(panel).getByRole('button', { name: 'Next month' }))
    expect(label()).toBe('April')
    expect(within(panel).getByText('Jo birthday')).toBeTruthy()
    expect(within(panel).queryByText('Mum birthday')).toBeNull()
  })
})
