// Centralized Minecraft Server Manager API client.
//
// Configuration comes from env vars so no key ever lands in committed source:
//   VITE_API_URL — base URL of the server manager proxy
//                  (default: the Cloudflare Worker, which holds the API key)
//   VITE_API_KEY — X-API-Key value; empty in normal use since the Worker
//                  injects auth server-side (the header is omitted when blank).
//
// The UI only ever calls the exported functions, so swapping the backend is a
// config change, not a rewrite.

const API_BASE =
  (import.meta.env.VITE_API_URL as string | undefined)?.trim().replace(/\/$/, '') ||
  'https://cloudflare-worker.abepasion.workers.dev'
const API_KEY = (import.meta.env.VITE_API_KEY as string | undefined)?.trim() ?? ''

const GET_TIMEOUT_MS = 10_000
const ACTION_TIMEOUT_MS = 30_000

/** Why the home PC did not answer, as judged by the proxy. */
export type DownState = 'pc-off' | 'manager-down' | 'unreachable'

export type ServerState = 'starting' | 'online' | 'stopping' | 'offline' | DownState

export type Role = 'friend' | 'owner'

const PASSWORD_KEY = 'mc-password'

/** The server password last accepted on this device, or an empty string. */
export function storedPassword(): string {
  try {
    return window.localStorage.getItem(PASSWORD_KEY) ?? ''
  } catch {
    return ''
  }
}

export function storePassword(value: string): void {
  try {
    if (value) window.localStorage.setItem(PASSWORD_KEY, value)
    else window.localStorage.removeItem(PASSWORD_KEY)
  } catch {
    // Without storage it is simply asked for again next visit.
  }
}

export type ServerStatus = {
  online: boolean
  players?: number
  maxPlayers?: number
  version?: string
  state?: ServerState
}

export type ServerMetrics = {
  cpu?: number
  ramUsedGB?: number
  ramTotalGB?: number
  uptime?: string
}

export type ApiErrorKind = 'timeout' | 'unreachable' | 'http'

export class ApiError extends Error {
  kind: ApiErrorKind
  status?: number
  /** The short `error` value from the response, when it sent one. */
  code?: string

  constructor(kind: ApiErrorKind, message: string, status?: number, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
    this.status = status
    this.code = code
  }
}

async function request<T>(
  path: string,
  {
    method = 'GET',
    timeoutMs = GET_TIMEOUT_MS,
    password,
  }: { method?: 'GET' | 'POST'; timeoutMs?: number; password?: string } = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (API_KEY) {
    headers['X-API-Key'] = API_KEY
  }
  if (password) {
    // Header values must be Latin-1, so a password with other characters is encoded.
    headers['X-Password'] = encodeURIComponent(password)
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, { method, headers, signal: controller.signal })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError('timeout', `Request timed out: ${path}`)
    }
    throw new ApiError('unreachable', `Could not reach server manager: ${path}`)
  } finally {
    clearTimeout(timer)
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: unknown } | null
    const code = typeof body?.error === 'string' ? body.error : undefined
    throw new ApiError('http', `API error ${response.status}: ${path}`, response.status, code)
  }

  return response.json() as Promise<T>
}

export function getServerStatus(): Promise<ServerStatus> {
  return request<ServerStatus>('/status')
}

export async function getRole(password: string): Promise<Role> {
  return (await request<{ role: Role }>('/role', { password })).role
}

export function startServer(password: string): Promise<unknown> {
  return request('/start', { method: 'POST', timeoutMs: ACTION_TIMEOUT_MS, password })
}

export function stopServer(password: string): Promise<unknown> {
  return request('/stop', { method: 'POST', timeoutMs: ACTION_TIMEOUT_MS, password })
}

export function restartServer(password: string): Promise<unknown> {
  return request('/restart', { method: 'POST', timeoutMs: ACTION_TIMEOUT_MS, password })
}

export function getServerMetrics(): Promise<ServerMetrics> {
  return request<ServerMetrics>('/metrics')
}

export async function getServerLogs(password: string): Promise<string[]> {
  const data = await request<unknown>('/logs', { password })
  if (Array.isArray(data)) return data.map(String)
  if (data && typeof data === 'object') {
    const record = data as Record<string, unknown>
    if (Array.isArray(record.lines)) return record.lines.map(String)
    if (Array.isArray(record.logs)) return record.logs.map(String)
  }
  return []
}
