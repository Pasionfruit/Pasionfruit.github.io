/**
 * POV Cooking's meal plan for a whole month, and its grocery list, read server to
 * server with the service token. The browser never sees the token.
 *
 * POV only answers one day at a time, so a month is up to 31 small requests, a few
 * at once, and the page asks for a month only when you move the calendar to it.
 */

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/
const AT_ONCE = 6
const MAX_ITEMS = 200

const text = (value) => (typeof value === 'string' ? value : '')

/** Every day of `YYYY-MM` as `YYYY-MM-DD`, or null if it is not a month. */
export function daysOfMonth(month) {
  const match = MONTH.exec(month ?? '')
  if (!match) return null
  const [year, mon] = [Number(match[1]), Number(match[2])]
  const count = new Date(year, mon, 0).getDate()
  return Array.from({ length: count }, (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`)
}

async function readPov(baseUrl, token, path, fetchImpl) {
  const upstream = await fetchImpl(`${baseUrl}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(8000),
  })
  if (!upstream.ok) throw new Error(`status ${upstream.status}`)
  return upstream.json()
}

/**
 * The meals planned on each day of the month, only for days that have any:
 * `{ month, days: { 'YYYY-MM-DD': [{ id, recipeId, title, ... }] } }`.
 */
export async function fetchMealMonth(baseUrl, token, month, fetchImpl = fetch) {
  if (!baseUrl || !token) {
    return { status: 503, payload: { error: 'POV Cooking is not configured (POV_API_URL, POV_SERVICE_TOKEN).' } }
  }
  const dates = daysOfMonth(month)
  if (!dates) return { status: 400, payload: { error: 'month must look like 2026-12.' } }

  const days = {}
  try {
    for (let start = 0; start < dates.length; start += AT_ONCE) {
      const chunk = dates.slice(start, start + AT_ONCE)
      const replies = await Promise.all(
        chunk.map((date) => readPov(baseUrl, token, `/service/meal-plan/day?date=${date}`, fetchImpl)),
      )
      replies.forEach((reply, index) => {
        const meals = Array.isArray(reply?.meals) ? reply.meals : []
        if (meals.length > 0) days[chunk[index]] = meals
      })
    }
  } catch {
    return { status: 502, payload: { error: 'Could not read the meal plan from POV Cooking.' } }
  }
  return { status: 200, payload: { month, days } }
}

/** The shopping list as id, name, quantity and ticked state: no owner, catalog ids or per-dish links. */
export function summarizeGroceries(reply) {
  const items = Array.isArray(reply?.items) ? reply.items : []
  return {
    items: items.slice(0, MAX_ITEMS).map((item) => ({
      id: text(item.id),
      name: text(item.name),
      quantity: text(item.quantity),
      category: text(item.category),
      checked: Boolean(item.checked),
    })),
  }
}

export async function fetchGroceries(baseUrl, token, fetchImpl = fetch) {
  if (!baseUrl || !token) {
    return { status: 503, payload: { error: 'POV Cooking is not configured (POV_API_URL, POV_SERVICE_TOKEN).' } }
  }
  try {
    return { status: 200, payload: summarizeGroceries(await readPov(baseUrl, token, '/service/grocery-list', fetchImpl)) }
  } catch {
    // Includes POV answering 404 before its service grocery route is deployed.
    return { status: 502, payload: { error: 'Could not read the grocery list from POV Cooking.' } }
  }
}

export class GroceryInputError extends Error {}

const ITEM_ID = /^[\w-]{1,64}$/

/** What a browser may set on an item: a name, a quantity and whether it is ticked. Nothing else goes to POV. */
export function cleanGroceryInput(body, { partial = false } = {}) {
  const out = {}
  if (!partial || body?.name !== undefined) {
    const name = text(body?.name).replace(/\s+/g, ' ').trim().slice(0, 120)
    if (!name) throw new GroceryInputError('Item needs a name.')
    out.name = name
  }
  if (body?.quantity !== undefined) out.quantity = text(body.quantity).replace(/\s+/g, ' ').trim().slice(0, 60)
  if (body?.checked !== undefined) out.checked = Boolean(body.checked)
  return out
}

async function writePov(baseUrl, token, path, method, body, fetchImpl) {
  if (!baseUrl || !token) {
    return { status: 503, payload: { error: 'POV Cooking is not configured (POV_API_URL, POV_SERVICE_TOKEN).' } }
  }
  try {
    const upstream = await fetchImpl(`${baseUrl}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(8000),
    })
    if (upstream.status === 404) return { status: 404, payload: { error: 'No such item.' } }
    if (!upstream.ok) return { status: 502, payload: { error: 'POV Cooking refused the change.' } }
    return { status: 200, payload: { ok: true } }
  } catch {
    return { status: 502, payload: { error: 'Could not reach POV Cooking.' } }
  }
}

export async function addGrocery(baseUrl, token, body, fetchImpl = fetch) {
  return writePov(baseUrl, token, '/service/grocery-list', 'POST', cleanGroceryInput(body), fetchImpl)
}

export async function changeGrocery(baseUrl, token, id, body, fetchImpl = fetch) {
  if (!ITEM_ID.test(id)) return { status: 404, payload: { error: 'No such item.' } }
  return writePov(baseUrl, token, `/service/grocery-list/${id}`, 'PUT', cleanGroceryInput(body, { partial: true }), fetchImpl)
}

export async function removeGrocery(baseUrl, token, id, fetchImpl = fetch) {
  if (!ITEM_ID.test(id)) return { status: 404, payload: { error: 'No such item.' } }
  return writePov(baseUrl, token, `/service/grocery-list/${id}`, 'DELETE', null, fetchImpl)
}
