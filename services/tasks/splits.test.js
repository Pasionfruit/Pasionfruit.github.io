import { describe, expect, it } from 'vitest'
import { changeSplit, cleanSplitInput, deleteSplit, flagSplit, settleShare, SplitInputError, summarizeSplits } from './splits.js'

describe('splits', () => {
  it('keeps the amounts and first names and drops notes, logos and transaction ids', () => {
    const out = summarizeSplits({
      items: [
        {
          id: 3, transaction_id: 'abc', direction: 'owed_to_me', state: 'open', name: 'Dinner', date: '2026-12-01',
          amount: 80, logo_url: 'x', note: 'secret', outstanding: 40,
          shares: [{ id: 9, person: 'Ciara', amount: 40, settled_at: null }],
        },
      ],
      suggestions: ['Ciara'],
      summary: { to_split: 1, owed_to_me: 40, i_owe: 0, people: [{ name: 'Ciara', balance: 40 }] },
    })
    expect(out.items[0]).toEqual({
      id: 3, direction: 'owed_to_me', state: 'open', name: 'Dinner', date: '2026-12-01', amount: 80, outstanding: 40,
      shares: [{ id: 9, person: 'Ciara', amount: 40, settled: false }],
    })
    expect(JSON.stringify(out)).not.toContain('secret')
    expect(JSON.stringify(out)).not.toContain('abc')
    expect(out.owedToMe).toBe(40)
  })

  it('rebuilds only what is allowed from a browser request', () => {
    expect(cleanSplitInput('flag', { transactionId: 'tx_1', evil: 1 })).toEqual({ transaction_id: 'tx_1' })
    expect(cleanSplitInput('shares', { shares: [{ person: ' Ciara  ', amount: '12.345', x: 1 }] })).toEqual({
      shares: [{ person: 'Ciara', amount: 12.35 }],
    })
    expect(() => cleanSplitInput('flag', { transactionId: '../x' })).toThrow(SplitInputError)
    expect(() => cleanSplitInput('shares', { shares: [{ person: '', amount: 5 }] })).toThrow(SplitInputError)
    expect(() => cleanSplitInput('shares', { shares: [{ person: 'A', amount: -1 }] })).toThrow(SplitInputError)
  })

  it('writes carry the X-Finance header and go to the splits routes only', async () => {
    const seen = []
    const fake = async (url, init) => {
      seen.push([url, init.method, init.headers['X-Finance']])
      return new Response(JSON.stringify({ id: 1 }), { status: 200 })
    }
    await flagSplit('http://f', { transactionId: 'tx_1' }, fake)
    await changeSplit('http://f', '4', 'shares', { shares: [{ person: 'C', amount: 5 }] }, fake)
    await settleShare('http://f', '4', '2', { settled: true }, fake)
    await deleteSplit('http://f', '4', fake)
    expect(seen).toEqual([
      ['http://f/api/splits', 'POST', '1'],
      ['http://f/api/splits/4', 'PATCH', '1'],
      ['http://f/api/splits/4/shares/2', 'PATCH', '1'],
      ['http://f/api/splits/4', 'DELETE', '1'],
    ])
  })

  it('passes a refusal from the finance app on as a sentence', async () => {
    const fake = async () => new Response(JSON.stringify({ detail: 'The shares add up to more than the total' }), { status: 400 })
    const out = await changeSplit('http://f', 1, 'shares', { shares: [{ person: 'C', amount: 5 }] }, fake)
    expect(out.status).toBe(400)
    expect(out.payload.error).toMatch(/more than the total/)
  })
})
