import { describe, expect, it } from 'vitest'
import type { LocalTask } from '../../data/localTasks/client'
import { sortOpenTasks } from './sortOpenTasks'

const task = (id: string, due: string, createdAt: string): LocalTask => ({
  id,
  title: id,
  section: 'work',
  due,
  done: false,
  doneAt: '',
  createdAt,
})

describe('sortOpenTasks', () => {
  it('puts dated tasks soonest first and undated ones last', () => {
    const sorted = sortOpenTasks([
      task('undated', '', '2026-12-01'),
      task('later', '2026-12-09', '2026-12-01'),
      task('sooner', '2026-12-03', '2026-12-01'),
    ])
    expect(sorted.map((t) => t.id)).toEqual(['sooner', 'later', 'undated'])
  })

  it('keeps the oldest first among tasks due the same day, and does not mutate its input', () => {
    const input = [task('new', '2026-12-03', '2026-12-02'), task('old', '2026-12-03', '2026-12-01')]
    expect(sortOpenTasks(input).map((t) => t.id)).toEqual(['old', 'new'])
    expect(input[0].id).toBe('new')
  })
})
