import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { forPerson } from './people.js'
import { createTask, deleteTask, purgeDone, readTasks, reorderTasks, TaskInputError, updateTask } from './store.js'

let dir
let file

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'tasks-store-'))
  file = join(dir, 'nested', 'tasks.json')
})

afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

describe('task store', () => {
  it('reads nothing from a file that does not exist yet', () => {
    expect(readTasks(file)).toEqual([])
  })

  it('creates a task, trimming the title and creating the folder', () => {
    const task = createTask(file, { title: '  Email the landlord ', section: 'work', due: '2026-12-03' })

    expect(task).toMatchObject({ title: 'Email the landlord', section: 'work', due: '2026-12-03', done: false })
    expect(readTasks(file)).toEqual([task])
  })

  it('accepts every type, including etc, and nothing else', () => {
    for (const section of ['food', 'training', 'chores', 'work', 'etc']) {
      expect(createTask(file, { title: section, section }).section).toBe(section)
    }
  })

  it('rejects a blank title, an unknown section and a malformed date', () => {
    expect(() => createTask(file, { title: '  ', section: 'work' })).toThrow(TaskInputError)
    expect(() => createTask(file, { title: 'x', section: 'play' })).toThrow(TaskInputError)
    expect(() => createTask(file, { title: 'x', section: 'work', due: '12/03' })).toThrow(TaskInputError)
    expect(readTasks(file)).toEqual([])
  })

  it('completes a task and stamps when, then reopens it and clears the stamp', () => {
    const { id } = createTask(file, { title: 'Run', section: 'training' })

    const done = updateTask(file, id, { done: true }, new Date('2026-12-02T10:00:00Z'))
    expect(done).toMatchObject({ done: true, doneAt: '2026-12-02T10:00:00.000Z' })

    expect(updateTask(file, id, { done: false })).toMatchObject({ done: false, doneAt: '' })
  })

  it('changes only the fields a patch names', () => {
    const { id } = createTask(file, { title: 'Mop', section: 'chores', due: '2026-12-05' })

    expect(updateTask(file, id, { title: 'Mop kitchen' })).toMatchObject({
      title: 'Mop kitchen',
      section: 'chores',
      due: '2026-12-05',
    })
  })

  it('returns null updating a missing task and false deleting one', () => {
    expect(updateTask(file, 'nope', { done: true })).toBeNull()
    expect(deleteTask(file, 'nope')).toBe(false)
  })

  it('deletes only the named task', () => {
    const keep = createTask(file, { title: 'Keep', section: 'work' })
    const drop = createTask(file, { title: 'Drop', section: 'work' })

    expect(deleteTask(file, drop.id)).toBe(true)
    expect(readTasks(file)).toEqual([keep])
  })

  it('refuses to read a damaged file instead of treating it as empty', () => {
    createTask(file, { title: 'Precious', section: 'work' })
    writeFileSync(file, '{ not json')

    expect(() => readTasks(file)).toThrow(/not valid JSON/)
    // A write must not paper over the damage either.
    expect(() => createTask(file, { title: 'New', section: 'work' })).toThrow(/not valid JSON/)
  })
})

describe('repeating and ordering', () => {
  it('keeps a repeating task open and moves it to its next date when ticked', () => {
    const task = createTask(file, { title: 'Water plants', section: 'chores', due: '2026-12-02', repeat: { unit: 'week', every: 1, weekdays: [3] } })
    const next = updateTask(file, task.id, { done: true, today: '2026-12-02' })
    expect(next).toMatchObject({ done: false, doneAt: '', due: '2026-12-09' })
  })

  it('starts a repeating task with no date on the first day the rule gives', () => {
    const task = createTask(file, { title: 'Trash', section: 'chores', repeat: { unit: 'week', every: 1, weekdays: [1] }, today: '2026-12-02' })
    expect(task.due).toBe('2026-12-07')
  })

  it('rejects a repeat it cannot read', () => {
    expect(() => createTask(file, { title: 'x', section: 'etc', repeat: { unit: 'fortnight', every: 1 } })).toThrow(TaskInputError)
    expect(() => createTask(file, { title: 'x', section: 'etc', repeat: { unit: 'day', every: 0 } })).toThrow(TaskInputError)
  })

  it('reorders the named tasks within the slots they hold', () => {
    const a = createTask(file, { title: 'a', section: 'etc' })
    const b = createTask(file, { title: 'b', section: 'work' })
    const c = createTask(file, { title: 'c', section: 'etc' })
    reorderTasks(file, [c.id, a.id])
    expect(readTasks(file).map((task) => task.title)).toEqual(['c', 'b', 'a'])
    expect(b.title).toBe('b')
  })
})

describe('people', () => {
  it('keeps a task on the list of whoever made it, and old tasks on his list', () => {
    const mine = createTask(file, { title: 'Hers', section: 'etc', owner: 'ciara' })
    const other = createTask(file, { title: 'His', section: 'etc' })
    expect(mine.owner).toBe('ciara')
    expect(other.owner).toBe('abe')
    expect(forPerson([{ id: 'old' }, mine, other], 'abe').map((task) => task.id)).toEqual(['old', other.id])
    expect(forPerson([{ id: 'old' }, mine, other], 'ciara')).toEqual([mine])
  })
})

describe('purgeDone', () => {
  it('keeps a task ticked today or yesterday and clears one ticked the day before', () => {
    const now = new Date(2026, 11, 5, 9, 0)
    const make = (title, doneAt) => ({ ...createTask(file, { title, section: 'work' }), done: true, doneAt: doneAt.toISOString() })
    const tasks = [
      make('today', new Date(2026, 11, 5, 8)),
      make('yesterday', new Date(2026, 11, 4, 23)),
      make('older', new Date(2026, 11, 3, 23, 59)),
    ]
    writeFileSync(file, JSON.stringify([...tasks, { id: 'open', title: 'open', section: 'work', done: false, doneAt: '' }]))

    expect(purgeDone(file, now)).toBe(1)
    expect(readTasks(file).map((task) => task.title)).toEqual(['today', 'yesterday', 'open'])
  })
})
