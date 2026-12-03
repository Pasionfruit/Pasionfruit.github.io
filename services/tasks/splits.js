/**
 * Splitting a purchase with someone, through the finance app's own splits.
 *
 * This is the one place this server writes to the finance app, and it writes only
 * three things: flag a transaction as needing a split, say who owes what on it, and
 * tick a share paid back. The finance app asks for an `X-Finance` header on every write
 * (so a stray web form cannot post to it) and this server sends it; the browser's own
 * request still has to pass the Origin allowlist first. Only a trimmed view comes back:
 * what it was for, the date, the amounts and the first names on the shares.
 */

const number = (value) => (Number.isFinite(value) ? value : null)
const text = (value) => (typeof value === 'string' ? value : '')

/** The splits list as items, shares and the totals, without notes, logos or transaction ids. */
export function summarizeSplits(reply) {
  const items = Array.isArray(reply?.items) ? reply.items : []
  const summary = reply?.summary ?? {}
  const people = Array.isArray(summary.people) ? summary.people : []
  return {
    items: items.map((item) => ({
      id: number(item.id),
      direction: item.direction === 'i_owe' ? 'i_owe' : 'owed_to_me',
      state: ['needs_split', 'open', 'done'].includes(item.state) ? item.state : 'needs_split',
      name: text(item.name),
      date: text(item.date),
      amount: number(item.amount),
      outstanding: number(item.outstanding) ?? 0,
      shares: (Array.isArray(item.shares) ? item.shares : []).map((share) => ({
        id: number(share.id),
        person: text(share.person),
        amount: number(share.amount),
        settled: Boolean(share.settled_at),
      })),
    })),
    suggestions: (Array.isArray(reply?.suggestions) ? reply.suggestions : []).map(text).filter(Boolean),
    toSplit: number(summary.to_split) ?? 0,
    owedToMe: number(summary.owed_to_me) ?? 0,
    iOwe: number(summary.i_owe) ?? 0,
    people: people.map((entry) => ({ name: text(entry.name), balance: number(entry.balance) ?? 0 })),
  }
}

/** What a browser may ask for, checked and rebuilt so nothing else reaches the finance app. */
export function cleanSplitInput(kind, body) {
  if (kind === 'flag') {
    const id = text(body?.transactionId).trim()
    if (!/^[\w.-]{1,120}$/.test(id)) throw new SplitInputError('Pick a transaction to split.')
    return { transaction_id: id }
  }
  if (kind === 'shares') {
    const shares = Array.isArray(body?.shares) ? body.shares : null
    if (!shares || shares.length > 12) throw new SplitInputError('Shares must be a short list of people.')
    return {
      shares: shares.map((share) => {
        const person = text(share?.person).replace(/\s+/g, ' ').trim().slice(0, 60)
        const amount = Number(share?.amount)
        if (!person || !Number.isFinite(amount) || amount <= 0) throw new SplitInputError('Each share needs a name and an amount.')
        return { person, amount: Math.round(amount * 100) / 100 }
      }),
    }
  }
  if (kind === 'done') return { done: Boolean(body?.done) }
  if (kind === 'settle') return { settled: Boolean(body?.settled) }
  throw new SplitInputError('Unknown split change.')
}

export class SplitInputError extends Error {}

async function call(baseUrl, path, method, body, fetchImpl, summarize) {
  if (!baseUrl) return { status: 503, payload: { error: 'Finance is not configured (FINANCE_API_URL).' } }
  let upstream
  try {
    upstream = await fetchImpl(`${baseUrl}${path}`, {
      method,
      headers: method === 'GET' ? {} : { 'Content-Type': 'application/json', 'X-Finance': '1' },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    return { status: 502, payload: { error: 'Could not reach the finance app.' } }
  }
  if (upstream.status === 400 || upstream.status === 404) {
    // The finance app words these for a person ("The shares add up to more than the total"): pass them on.
    const reply = await upstream.json().catch(() => null)
    return { status: upstream.status, payload: { error: text(reply?.detail || reply?.error) || 'That split was refused.' } }
  }
  if (!upstream.ok) return { status: 502, payload: { error: `The finance app answered ${upstream.status}.` } }
  try {
    return { status: 200, payload: summarize(await upstream.json()) }
  } catch {
    return { status: 502, payload: { error: 'The finance app sent something unreadable.' } }
  }
}

const ok = () => ({ ok: true })

export const fetchSplits = (baseUrl, fetchImpl = fetch) => call(baseUrl, '/api/splits', 'GET', null, fetchImpl, summarizeSplits)
export const flagSplit = (baseUrl, body, fetchImpl = fetch) =>
  call(baseUrl, '/api/splits', 'POST', cleanSplitInput('flag', body), fetchImpl, ok)
export const changeSplit = (baseUrl, id, kind, body, fetchImpl = fetch) =>
  call(baseUrl, `/api/splits/${Number(id)}`, 'PATCH', cleanSplitInput(kind, body), fetchImpl, ok)
export const settleShare = (baseUrl, id, shareId, body, fetchImpl = fetch) =>
  call(baseUrl, `/api/splits/${Number(id)}/shares/${Number(shareId)}`, 'PATCH', cleanSplitInput('settle', body), fetchImpl, ok)
export const deleteSplit = (baseUrl, id, fetchImpl = fetch) => call(baseUrl, `/api/splits/${Number(id)}`, 'DELETE', null, fetchImpl, ok)
