import { describe, expect, it, vi } from 'vitest'

import { addGrocery, changeGrocery, daysOfMonth, fetchGroceries, fetchMealMonth, GroceryInputError, removeGrocery, summarizeGroceries } from './food.js'

describe('daysOfMonth', () => {
  it('lists every day, with leap years right', () => {
    expect(daysOfMonth('2026-12')).toHaveLength(31)
    expect(daysOfMonth('2026-02')).toHaveLength(28)
    expect(daysOfMonth('2028-02')).toHaveLength(29)
    expect(daysOfMonth('2026-12')[0]).toBe('2026-12-01')
  })

  it.each(['', '2026-13', '2026-1', 'x', '2026-12-01'])('rejects %j', (bad) => {
    expect(daysOfMonth(bad)).toBeNull()
  })
})

describe('fetchMealMonth', () => {
  const dayReply = (byDate) =>
    vi.fn(async (url) => {
      const date = new URL(url).searchParams.get('date')
      return { ok: true, status: 200, json: async () => ({ date, meals: byDate[date] ?? [] }) }
    })

  it('collects only the days that have meals, asking POV one day at a time with the token', async () => {
    const fetchImpl = dayReply({ '2026-12-02': [{ id: 'm1', title: 'Tacos' }], '2026-12-25': [{ id: 'm2', title: 'Ham' }] })
    const { status, payload } = await fetchMealMonth('http://pov', 'tok', '2026-12', fetchImpl)
    expect(status).toBe(200)
    expect(payload).toEqual({
      month: '2026-12',
      days: { '2026-12-02': [{ id: 'm1', title: 'Tacos' }], '2026-12-25': [{ id: 'm2', title: 'Ham' }] },
    })
    expect(fetchImpl).toHaveBeenCalledTimes(31)
    expect(fetchImpl.mock.calls[0][0]).toBe('http://pov/service/meal-plan/day?date=2026-12-01')
    expect(fetchImpl.mock.calls[0][1].headers.Authorization).toBe('Bearer tok')
  })

  it('is a 503 unconfigured and a 400 for a bad month, calling nothing', async () => {
    const fetchImpl = vi.fn()
    expect((await fetchMealMonth('', 'tok', '2026-12', fetchImpl)).status).toBe(503)
    expect((await fetchMealMonth('http://pov', '', '2026-12', fetchImpl)).status).toBe(503)
    expect((await fetchMealMonth('http://pov', 'tok', 'nope', fetchImpl)).status).toBe(400)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('is a 502 if any day cannot be read, without POV text or the token', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: false, status: 500, json: async () => ({ error: 'secret trace' }) }))
    const { status, payload } = await fetchMealMonth('http://pov', 'tok', '2026-12', fetchImpl)
    expect(status).toBe(502)
    expect(JSON.stringify(payload)).not.toMatch(/secret|tok/)
  })
})

describe('groceries', () => {
  const reply = {
    items: [
      {
        id: 'i1', name: 'Milk', quantity: '1 gal', category: 'Dairy', checked: false,
        catalogItemId: 'c', userId: 'u', dishes: [{ id: 'd', title: 'Mac' }],
      },
      { name: 'Eggs', checked: true },
    ],
  }

  it('keeps id, name, quantity, category and ticked only', () => {
    const summary = summarizeGroceries(reply)
    expect(summary.items).toEqual([
      { id: 'i1', name: 'Milk', quantity: '1 gal', category: 'Dairy', checked: false },
      { id: '', name: 'Eggs', quantity: '', category: '', checked: true },
    ])
    expect(JSON.stringify(summary)).not.toMatch(/catalogItemId|userId|dishes|Mac/)
  })

  it('survives an empty reply', () => {
    expect(summarizeGroceries(undefined)).toEqual({ items: [] })
  })

  it('reads the service route and degrades to a 502 if POV does not have it yet', async () => {
    const ok = vi.fn(async () => ({ ok: true, status: 200, json: async () => reply }))
    expect((await fetchGroceries('http://pov', 'tok', ok)).status).toBe(200)
    expect(ok.mock.calls[0][0]).toBe('http://pov/service/grocery-list')
    const missing = vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) }))
    expect((await fetchGroceries('http://pov', 'tok', missing)).status).toBe(502)
    expect((await fetchGroceries('', 'tok', ok)).status).toBe(503)
  })
})

describe('grocery writes', () => {
  it('sends only a name, quantity and ticked state, with the service token', async () => {
    const seen = []
    const fake = async (url, init) => {
      seen.push([url, init.method, init.headers.Authorization, init.body])
      return new Response('{}', { status: 200 })
    }
    await addGrocery('http://pov', 'tok', { name: '  Milk ', quantity: '1 gal', owner: 'x', catalogItemId: 'y' }, fake)
    await changeGrocery('http://pov', 'tok', 'abc-1', { checked: true, name: undefined, evil: 1 }, fake)
    await removeGrocery('http://pov', 'tok', 'abc-1', fake)
    expect(seen).toEqual([
      ['http://pov/service/grocery-list', 'POST', 'Bearer tok', JSON.stringify({ name: 'Milk', quantity: '1 gal' })],
      ['http://pov/service/grocery-list/abc-1', 'PUT', 'Bearer tok', JSON.stringify({ checked: true })],
      ['http://pov/service/grocery-list/abc-1', 'DELETE', 'Bearer tok', undefined],
    ])
  })

  it('refuses an empty name and a bad id before calling POV', async () => {
    const fake = async () => {
      throw new Error('should not be called')
    }
    await expect(addGrocery('http://pov', 'tok', { name: '  ' }, fake)).rejects.toThrow(GroceryInputError)
    expect((await removeGrocery('http://pov', 'tok', '../x', fake)).status).toBe(404)
  })
})
