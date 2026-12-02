import { describe, expect, it } from 'vitest'
import type { LocalTask } from '../data/localTasks/client'
import { doneTasksFor, matchesFilter, openTasksFor, sortOpenTasks } from './taskDay'

const TODAY = '2026-12-02'
const TOMORROW = '2026-12-03'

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

const ids = (tasks: LocalTask[]) => tasks.map((t) => t.id)

describe('matchesFilter', () => {
  it('shows everything under all, and only the one section otherwise', () => {
    expect(matchesFilter('all', 'food')).toBe(true)
    expect(matchesFilter('all', '')).toBe(true)
    expect(matchesFilter('work', 'work')).toBe(true)
    expect(matchesFilter('work', 'food')).toBe(false)
    expect(matchesFilter('work', '')).toBe(false)
  })
})

describe('openTasksFor', () => {
  const all = [
    task('undated'),
    task('overdue', { due: '2026-11-30' }),
    task('today', { due: TODAY }),
    task('tomorrow', { due: TOMORROW }),
    task('later', { due: '2026-12-09' }),
    task('finished', { done: true }),
    task('other', { section: 'food' }),
  ]

  it('gives today what is undated, overdue and due today', () => {
    expect(ids(openTasksFor(all, 'work', TODAY, TODAY))).toEqual(['undated', 'overdue', 'today'])
  })

  it('gives tomorrow only what is due tomorrow', () => {
    expect(ids(openTasksFor(all, 'work', TOMORROW, TODAY))).toEqual(['tomorrow'])
  })

  it('keeps sections apart', () => {
    expect(ids(openTasksFor(all, 'food', TODAY, TODAY))).toEqual(['other'])
  })
})

describe('doneTasksFor', () => {
  it('shows what was ticked off today, in local time, and not older completions', () => {
    const noon = new Date(2026, 11, 2, 12, 0).toISOString()
    const lastWeek = new Date(2026, 10, 25, 12, 0).toISOString()
    const done = [
      task('now', { done: true, doneAt: noon }),
      task('old', { done: true, doneAt: lastWeek }),
      task('open'),
    ]
    expect(ids(doneTasksFor(done, 'work', TODAY, TODAY))).toEqual(['now'])
  })

  it("shows another day's finished tasks by their due date", () => {
    const done = [task('a', { done: true, due: TOMORROW }), task('b', { done: true, due: TODAY })]
    expect(ids(doneTasksFor(done, 'work', TOMORROW, TODAY))).toEqual(['a'])
  })
})

describe('sortOpenTasks', () => {
  it('puts dated tasks soonest first and undated ones last', () => {
    const sorted = sortOpenTasks([task('undated'), task('later', { due: '2026-12-09' }), task('sooner', { due: TOMORROW })])
    expect(ids(sorted)).toEqual(['sooner', 'later', 'undated'])
  })

  it('keeps the oldest first among tasks due the same day, and does not mutate its input', () => {
    const input = [
      task('new', { due: TOMORROW, createdAt: '2026-12-02' }),
      task('old', { due: TOMORROW, createdAt: '2026-12-01' }),
    ]
    expect(ids(sortOpenTasks(input))).toEqual(['old', 'new'])
    expect(input[0].id).toBe('new')
  })
})
