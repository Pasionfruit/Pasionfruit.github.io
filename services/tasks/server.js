/**
 * The Tasks page's local server. Run it on the desktop: `npm run tasks:server`.
 *
 * It owns two things. The task list (a JSON file next to this script, see
 * store.js), and a proxy for "what am I cooking today", which it reads from the
 * POV Cooking API with a service token that therefore never reaches the site's
 * public bundle.
 *
 * There is no login. The server is reachable only on this machine and over the
 * tailnet (Tailscale sidecar), and that is the gate. What a tailnet device could
 * still do is a *website* in its browser sending writes here, since CORS limits
 * reading a response, not sending the request; so any request that carries an
 * Origin outside ALLOWED_ORIGINS is refused. Requests with no Origin (curl,
 * scripts) pass: they are not a browser acting for some other site.
 *
 * No dependencies: node:http and the Node 24 globals are enough.
 */

import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { dirname, join, resolve } from 'node:path'

import { deleteChore, readChores, saveChore } from './chores.js'
import { addGrocery, changeGrocery, fetchGroceries, fetchMealMonth, GroceryInputError, removeGrocery } from './food.js'
import {
  fetchFinanceCalendar,
  fetchFinanceGoals,
  fetchFinanceSummary,
  fetchFinanceTransactions,
} from './finance.js'
import { forPerson, personOf } from './people.js'
import { changeSplit, deleteSplit, fetchSplits, flagSplit, SplitInputError, settleShare } from './splits.js'
import { createBlock, deleteBlock, deleteBlocksForTask, readBlocks, updateBlock } from './blocks.js'
import { createTask, deleteTask, purgeDone, readTasks, reorderTasks, TaskInputError, updateTask } from './store.js'

const here = dirname(fileURLToPath(import.meta.url))

try {
  process.loadEnvFile(join(here, '.env'))
} catch {
  // No .env: every setting below has a default or is reported when it is needed.
}

const PORT = Number(process.env.PORT ?? 4177)
// Loopback only unless told otherwise: a phone reaches this through a tunnel or Tailscale, which set HOST.
const HOST = process.env.HOST ?? '127.0.0.1'
const DATA_FILE = resolve(process.env.TASKS_FILE ?? join(here, 'data', 'tasks.json'))
// The hourly plan sits beside the tasks, so it lands in the same volume.
const BLOCKS_FILE = resolve(process.env.BLOCKS_FILE ?? join(dirname(DATA_FILE), 'blocks.json'))
// Recurring chores, in the same volume.
const CHORES_FILE = resolve(process.env.CHORES_FILE ?? join(dirname(DATA_FILE), 'chores.json'))
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ?? 'https://me.abepasion.com,http://localhost:5173')
  .split(',')
  .map((value) => value.trim().replace(/\/+$/, ''))
  .filter(Boolean)
const POV_API_URL = (process.env.POV_API_URL ?? '').trim().replace(/\/+$/, '')
const POV_SERVICE_TOKEN = process.env.POV_SERVICE_TOKEN ?? ''
// The finance app on this PC. Read-only: only its overview, trimmed to a summary (see finance.js).
const FINANCE_API_URL = (process.env.FINANCE_API_URL ?? '').trim().replace(/\/+$/, '')

function corsHeaders(request) {
  const origin = request.headers.origin ?? ''
  const headers = {
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Person',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Max-Age': '86400',
    // Chrome asks before a public https page may reach a private address (this machine).
    'Access-Control-Allow-Private-Network': 'true',
    Vary: 'Origin',
  }
  if (ALLOWED_ORIGINS.includes(origin)) headers['Access-Control-Allow-Origin'] = origin
  return headers
}

function send(request, response, status, payload) {
  response.writeHead(status, { 'Content-Type': 'application/json', ...corsHeaders(request) })
  response.end(status === 204 ? undefined : JSON.stringify(payload))
}

async function readBody(request) {
  let size = 0
  const chunks = []
  for await (const chunk of request) {
    size += chunk.length
    if (size > 64 * 1024) throw new TaskInputError('Request body is too large.')
    chunks.push(chunk)
  }
  if (!chunks.length) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new TaskInputError('Request body is not valid JSON.')
  }
}

async function todaysMeals(date) {
  if (!POV_API_URL || !POV_SERVICE_TOKEN) {
    return { status: 503, payload: { error: 'POV Cooking is not configured (POV_API_URL, POV_SERVICE_TOKEN).' } }
  }
  const query = /^\d{4}-\d{2}-\d{2}$/.test(date) ? `?date=${date}` : ''
  let upstream
  try {
    upstream = await fetch(`${POV_API_URL}/service/meal-plan/day${query}`, {
      headers: { Authorization: `Bearer ${POV_SERVICE_TOKEN}` },
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    return { status: 502, payload: { error: 'Could not reach POV Cooking.' } }
  }
  if (!upstream.ok) return { status: 502, payload: { error: `POV Cooking answered ${upstream.status}.` } }
  return { status: 200, payload: await upstream.json() }
}

export async function handle(request, response) {
  if (request.method === 'OPTIONS') return send(request, response, 204)

  const url = new URL(request.url ?? '/', 'http://local')
  const path = url.pathname.replace(/\/+$/, '') || '/'

  // Says nothing but its name: lets the site tell "server is off" from an error, and the bare address answer.
  if (path === '/health' || path === '/') return send(request, response, 200, { ok: true, service: 'tasks' })

  const origin = request.headers.origin
  if (origin && !ALLOWED_ORIGINS.includes(origin.replace(/\/+$/, ''))) {
    return send(request, response, 403, { error: 'Origin not allowed.' })
  }

  try {
    if (path === '/tasks' && request.method === 'GET') {
      purgeDone(DATA_FILE)
      return send(request, response, 200, { tasks: forPerson(readTasks(DATA_FILE), personOf(request)) })
    }
    if (path === '/tasks' && request.method === 'POST') {
      return send(request, response, 201, { task: createTask(DATA_FILE, { ...(await readBody(request)), owner: personOf(request) }) })
    }

    if (path === '/tasks/order' && request.method === 'PUT') {
      const body = await readBody(request)
      return send(request, response, 200, { tasks: reorderTasks(DATA_FILE, body.ids) })
    }

    const match = /^\/tasks\/([\w-]+)$/.exec(path)
    if (match && request.method === 'PATCH') {
      const task = updateTask(DATA_FILE, match[1], await readBody(request))
      return task ? send(request, response, 200, { task }) : send(request, response, 404, { error: 'No such task.' })
    }
    if (match && request.method === 'DELETE') {
      if (!deleteTask(DATA_FILE, match[1])) return send(request, response, 404, { error: 'No such task.' })
      deleteBlocksForTask(BLOCKS_FILE, match[1])
      return send(request, response, 204)
    }

    // The hourly plan. ?date=YYYY-MM-DD limits the list to one day.
    if (path === '/blocks' && request.method === 'GET') {
      const date = url.searchParams.get('date')
      const blocks = forPerson(readBlocks(BLOCKS_FILE), personOf(request)).filter((block) => !date || block.date === date)
      return send(request, response, 200, { blocks })
    }
    if (path === '/blocks' && request.method === 'POST') {
      return send(request, response, 201, { block: createBlock(BLOCKS_FILE, { ...(await readBody(request)), owner: personOf(request) }) })
    }
    const blockMatch = /^\/blocks\/([\w-]+)$/.exec(path)
    if (blockMatch && request.method === 'PATCH') {
      const block = updateBlock(BLOCKS_FILE, blockMatch[1], await readBody(request))
      return block ? send(request, response, 200, { block }) : send(request, response, 404, { error: 'No such block.' })
    }
    if (blockMatch && request.method === 'DELETE') {
      return deleteBlock(BLOCKS_FILE, blockMatch[1])
        ? send(request, response, 204)
        : send(request, response, 404, { error: 'No such block.' })
    }

    // Recurring chores. PUT creates or replaces the whole chore under the id in the path.
    if (path === '/chores' && request.method === 'GET') {
      return send(request, response, 200, { chores: forPerson(readChores(CHORES_FILE), personOf(request)) })
    }
    const choreMatch = /^\/chores\/([\w-]+)$/.exec(path)
    if (choreMatch && request.method === 'PUT') {
      return send(request, response, 200, { chore: saveChore(CHORES_FILE, choreMatch[1], await readBody(request), personOf(request)) })
    }
    if (choreMatch && request.method === 'DELETE') {
      return deleteChore(CHORES_FILE, choreMatch[1])
        ? send(request, response, 204)
        : send(request, response, 404, { error: 'No such chore.' })
    }

    if (path === '/food/today' && request.method === 'GET') {
      const { status, payload } = await todaysMeals(url.searchParams.get('date') ?? '')
      return send(request, response, status, payload)
    }

    if (path === '/food/month' && request.method === 'GET') {
      const { status, payload } = await fetchMealMonth(POV_API_URL, POV_SERVICE_TOKEN, url.searchParams.get('month') ?? '')
      return send(request, response, status, payload)
    }

    if (path === '/food/groceries' && request.method === 'GET') {
      const { status, payload } = await fetchGroceries(POV_API_URL, POV_SERVICE_TOKEN)
      return send(request, response, status, payload)
    }

    if (path === '/food/groceries' && request.method === 'POST') {
      const { status, payload } = await addGrocery(POV_API_URL, POV_SERVICE_TOKEN, await readBody(request))
      return send(request, response, status, payload)
    }
    const groceryMatch = /^\/food\/groceries\/([\w-]+)$/.exec(path)
    if (groceryMatch && request.method === 'PATCH') {
      const { status, payload } = await changeGrocery(POV_API_URL, POV_SERVICE_TOKEN, groceryMatch[1], await readBody(request))
      return send(request, response, status, payload)
    }
    if (groceryMatch && request.method === 'DELETE') {
      const { status, payload } = await removeGrocery(POV_API_URL, POV_SERVICE_TOKEN, groceryMatch[1])
      return send(request, response, status, payload)
    }

    if (path === '/finance/transactions' && request.method === 'GET') {
      const { status, payload } = await fetchFinanceTransactions(
        FINANCE_API_URL,
        url.searchParams.get('page'),
        url.searchParams.get('perPage'),
      )
      return send(request, response, status, payload)
    }

    if (path === '/finance/splits' && request.method === 'GET') {
      const { status, payload } = await fetchSplits(FINANCE_API_URL)
      return send(request, response, status, payload)
    }
    if (path === '/finance/splits' && request.method === 'POST') {
      const { status, payload } = await flagSplit(FINANCE_API_URL, await readBody(request))
      return send(request, response, status, payload)
    }
    const splitMatch = /^\/finance\/splits\/(\d{1,9})$/.exec(path)
    if (splitMatch && request.method === 'PATCH') {
      const body = await readBody(request)
      const kind = Array.isArray(body?.shares) ? 'shares' : 'done'
      const { status, payload } = await changeSplit(FINANCE_API_URL, splitMatch[1], kind, body)
      return send(request, response, status, payload)
    }
    if (splitMatch && request.method === 'DELETE') {
      const { status, payload } = await deleteSplit(FINANCE_API_URL, splitMatch[1])
      return send(request, response, status, payload)
    }
    const shareMatch = /^\/finance\/splits\/(\d{1,9})\/shares\/(\d{1,9})$/.exec(path)
    if (shareMatch && request.method === 'PATCH') {
      const { status, payload } = await settleShare(FINANCE_API_URL, shareMatch[1], shareMatch[2], await readBody(request))
      return send(request, response, status, payload)
    }

    if (path === '/finance/goals' && request.method === 'GET') {
      const { status, payload } = await fetchFinanceGoals(FINANCE_API_URL)
      return send(request, response, status, payload)
    }

    if (path === '/finance/summary' && request.method === 'GET') {
      const { status, payload } = await fetchFinanceSummary(FINANCE_API_URL, fetch, personOf(request))
      return send(request, response, status, payload)
    }

    if (path === '/finance/calendar' && request.method === 'GET') {
      const { status, payload } = await fetchFinanceCalendar(FINANCE_API_URL, url.searchParams.get('month') ?? '')
      return send(request, response, status, payload)
    }

    return send(request, response, 404, { error: 'Not found.' })
  } catch (error) {
    if (error instanceof TaskInputError || error instanceof SplitInputError || error instanceof GroceryInputError) return send(request, response, 400, { error: error.message })
    console.error(error)
    return send(request, response, 500, { error: error instanceof Error ? error.message : 'Server error.' })
  }
}

// Start only when run directly, so the handler can be imported by a test without opening a port.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  createServer((request, response) => void handle(request, response)).listen(PORT, HOST, () => {
    console.log(`Tasks server on http://${HOST}:${PORT} — tasks in ${DATA_FILE}`)
    if (!POV_API_URL || !POV_SERVICE_TOKEN) console.log('POV Cooking is not configured: Food will show no meals.')
    if (!FINANCE_API_URL) console.log('The finance app is not configured: the Finance tab will be empty.')
  })
}
