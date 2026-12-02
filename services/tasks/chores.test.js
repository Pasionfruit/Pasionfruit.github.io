import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { deleteChore, readChores, saveChore } from './chores.js'
import { TaskInputError } from './store.js'

let dir
let file

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'chores-'))
  file = join(dir, 'chores.json')
})

afterEach(() => rmSync(dir, { recursive: true, force: true }))

const input = (over = {}) => ({ name: 'Vacuum', category: 'kitchen', intervalDays: 7, lastDone: '', ...over })

describe('saveChore', () => {
  it('creates a chore under the id it is given, and starts from an empty file', () => {
    expect(readChores(file)).toEqual([])
    const chore = saveChore(file, 'c1', input())
    expect(chore).toEqual({ id: 'c1', name: 'Vacuum', category: 'kitchen', intervalDays: 7, lastDone: '', owner: 'abe' })
    expect(readChores(file)).toEqual([chore])
  })

  it('replaces the chore with the same id whole, leaving the others', () => {
    saveChore(file, 'c1', input())
    saveChore(file, 'c2', input({ name: 'Litter' }))
    saveChore(file, 'c1', input({ lastDone: '2026-12-01', intervalDays: 3 }))
    const chores = readChores(file)
    expect(chores).toHaveLength(2)
    expect(chores.find((chore) => chore.id === 'c1')).toMatchObject({ lastDone: '2026-12-01', intervalDays: 3 })
  })

  it('trims the name and takes a numeric string interval', () => {
    expect(saveChore(file, 'c1', input({ name: '  Mop  ', intervalDays: '14' }))).toMatchObject({ name: 'Mop', intervalDays: 14 })
  })

  it.each([
    ['no name', { name: '   ' }],
    ['an unknown category', { category: 'garden' }],
    ['a zero interval', { intervalDays: 0 }],
    ['a fractional interval', { intervalDays: 2.5 }],
    ['an interval past ten years', { intervalDays: 4000 }],
    ['a malformed last-done date', { lastDone: '12/01/2026' }],
  ])('refuses %s and writes nothing', (_label, over) => {
    expect(() => saveChore(file, 'c1', input(over))).toThrow(TaskInputError)
    expect(readChores(file)).toEqual([])
  })

  it.each(['', '  ', 'a/b', 'a b', 'x'.repeat(101)])('refuses the id %j', (id) => {
    expect(() => saveChore(file, id, input())).toThrow(TaskInputError)
  })

  it('refuses to overwrite a damaged file', () => {
    writeFileSync(file, '{not json')
    expect(() => saveChore(file, 'c1', input())).toThrow(/not valid JSON/)
    expect(readFileSync(file, 'utf8')).toBe('{not json')
  })
})

describe('deleteChore', () => {
  it('removes one chore and reports whether there was one', () => {
    saveChore(file, 'c1', input())
    saveChore(file, 'c2', input({ name: 'Litter' }))
    expect(deleteChore(file, 'c1')).toBe(true)
    expect(readChores(file).map((chore) => chore.id)).toEqual(['c2'])
    expect(deleteChore(file, 'missing')).toBe(false)
  })
})
