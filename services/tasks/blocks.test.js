import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { createBlock, deleteBlock, deleteBlocksForTask, readBlocks, updateBlock } from './blocks.js'
import { TaskInputError } from './store.js'

let dir
let file

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'tasks-blocks-'))
  file = join(dir, 'blocks.json')
})

afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

const block = (over = {}) => ({
  date: '2026-12-03',
  start: '09:00',
  end: '10:30',
  title: 'Deep work',
  section: 'work',
  ...over,
})

describe('blocks', () => {
  it('creates a block, trimming the title, starting it not done', () => {
    const created = createBlock(file, block({ title: '  Deep work ' }))
    expect(created).toMatchObject({ title: 'Deep work', start: '09:00', end: '10:30', done: false, taskId: '' })
    expect(readBlocks(file)).toEqual([created])
  })

  it('allows a block that runs to the end of the day', () => {
    expect(createBlock(file, block({ start: '23:00', end: '24:00' })).end).toBe('24:00')
  })

  it.each([
    ['a time off the 15-minute grid', { start: '09:10' }],
    ['a malformed time', { end: '9am' }],
    ['minutes of 60 or more', { end: '10:75' }],
    ['a block that ends before it starts', { start: '11:00', end: '10:00' }],
    ['a zero-length block', { start: '10:00', end: '10:00' }],
    ['a start at the end of the day', { start: '24:00', end: '24:00' }],
    ['a time past 24:00', { end: '25:00' }],
    ['a blank title', { title: '  ' }],
    ['an unknown section', { section: 'play' }],
    ['a malformed date', { date: '12/03' }],
  ])('rejects %s', (_name, over) => {
    expect(() => createBlock(file, block(over))).toThrow(TaskInputError)
    expect(readBlocks(file)).toEqual([])
  })

  it('accepts an untyped block (empty section)', () => {
    expect(createBlock(file, block({ section: '' })).section).toBe('')
  })

  it('refuses an overlap on the same day and names what it clashes with', () => {
    createBlock(file, block())
    expect(() => createBlock(file, block({ start: '10:00', end: '11:00', title: 'Run' }))).toThrow(
      /overlaps "Deep work" \(09:00–10:30\)/,
    )
  })

  it('lets blocks touch end to start, and share times on different days', () => {
    createBlock(file, block())
    expect(() => createBlock(file, block({ start: '10:30', end: '11:00', title: 'Run' }))).not.toThrow()
    expect(() => createBlock(file, block({ date: '2026-12-04' }))).not.toThrow()
  })

  it('moves a block, ignoring its own old slot but not other blocks', () => {
    const a = createBlock(file, block())
    createBlock(file, block({ start: '12:00', end: '13:00', title: 'Lunch' }))

    expect(updateBlock(file, a.id, { start: '09:30', end: '11:00' })).toMatchObject({ start: '09:30', end: '11:00' })
    expect(() => updateBlock(file, a.id, { start: '12:30', end: '13:30' })).toThrow(/overlaps "Lunch"/)
    expect(readBlocks(file).find((b) => b.id === a.id)).toMatchObject({ start: '09:30', end: '11:00' })
  })

  it('checks a block off and back, changing only that field', () => {
    const a = createBlock(file, block())
    expect(updateBlock(file, a.id, { done: true })).toMatchObject({ done: true, title: 'Deep work', start: '09:00' })
    expect(updateBlock(file, a.id, { done: false }).done).toBe(false)
  })

  it('returns null updating a missing block and false deleting one', () => {
    expect(updateBlock(file, 'nope', { done: true })).toBeNull()
    expect(deleteBlock(file, 'nope')).toBe(false)
  })

  it('deletes only the named block', () => {
    const keep = createBlock(file, block())
    const drop = createBlock(file, block({ start: '12:00', end: '13:00', title: 'Lunch' }))
    expect(deleteBlock(file, drop.id)).toBe(true)
    expect(readBlocks(file)).toEqual([keep])
  })

  it('removes the blocks of a deleted task and no others', () => {
    createBlock(file, { ...block(), taskId: 't1' })
    createBlock(file, { ...block({ start: '12:00', end: '13:00', title: 'Lunch' }), taskId: '' })
    expect(deleteBlocksForTask(file, 't1')).toBe(1)
    expect(readBlocks(file).map((b) => b.title)).toEqual(['Lunch'])
    expect(deleteBlocksForTask(file, 'gone')).toBe(0)
  })
})
