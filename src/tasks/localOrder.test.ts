import { describe, expect, it } from 'vitest'
import { applyOrder, moveId } from './localOrder'

describe('localOrder', () => {
  it('reorders the named items within their own slots', () => {
    const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
    expect(applyOrder(items, ['c', 'a']).map((item) => item.id)).toEqual(['c', 'b', 'a'])
  })

  it('ignores ids that are not in the list', () => {
    const items = [{ id: 'a' }, { id: 'b' }]
    expect(applyOrder(items, ['zzz', 'b', 'a']).map((item) => item.id)).toEqual(['b', 'a'])
  })

  it('moves one id to a place, clamped to the ends', () => {
    expect(moveId(['a', 'b', 'c'], 'a', 2)).toEqual(['b', 'c', 'a'])
    expect(moveId(['a', 'b', 'c'], 'c', 0)).toEqual(['c', 'a', 'b'])
    expect(moveId(['a', 'b', 'c'], 'b', 99)).toEqual(['a', 'c', 'b'])
    expect(moveId(['a'], 'x', 0)).toEqual(['a'])
  })
})
