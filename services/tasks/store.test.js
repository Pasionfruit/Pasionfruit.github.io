import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { createTask, deleteTask, readTasks, TaskInputError, updateTask } from './store.js'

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
