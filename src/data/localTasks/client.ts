/**
 * The Tasks page's local server (services/tasks), which runs on the desktop and
 * keeps the task list in a file there. It has no login: the tailnet is the gate,
 * and the server refuses browser origins other than this site's.
 */

const URL_KEY = 'tasks-server-url'
const trimUrl = (value: string | null | undefined) => (value ?? '').trim().replace(/\/+$/, '')

/**
 * Where the tasks server is: an address saved on this device (Profile), else the one the
 * site was built with, else the server on this same PC. A phone saves its tailnet address once.
 */
export function getTasksServerUrl(): string {
  let saved = ''
  try {
    saved = trimUrl(window.localStorage.getItem(URL_KEY))
  } catch {
    // Storage is unavailable: use the built-in address.
  }
  return saved || trimUrl(import.meta.env.VITE_TASKS_API_URL as string | undefined) || 'http://127.0.0.1:4177'
}

/** Saves the tasks server address on this device; an empty one goes back to the built-in address. */
export function setTasksServerUrl(url: string) {
  try {
    if (trimUrl(url)) window.localStorage.setItem(URL_KEY, trimUrl(url))
    else window.localStorage.removeItem(URL_KEY)
  } catch {
    // Not saved this time.
  }
}

import { getPerson } from '../../person'

export const TASK_SECTIONS = ['food', 'training', 'chores', 'work', 'etc'] as const
export type TaskSection = (typeof TASK_SECTIONS)[number]

/** A repeat rule; weekdays are 0 (Sunday) to 6 and only go with a weekly rule. */
export type TaskRepeat = { unit: 'day' | 'week' | 'month' | 'year'; every: number; weekdays?: number[] }

export type LocalTask = {
  id: string
  title: string
  section: TaskSection
  /** YYYY-MM-DD, or '' for none. */
  due: string
  /** Present on a repeating task: ticking it moves `due` on instead of finishing it. */
  repeat?: TaskRepeat
  done: boolean
  doneAt: string
  createdAt: string
}

export type TaskDraft = { title: string; section: TaskSection; due?: string; repeat?: TaskRepeat; today?: string }

export type PlannedMeal = {
  id: string | null
  recipeId: string | null
  title: string
  prepTimeMinutes?: number | null
  cookTimeMinutes?: number | null
}

/** The server could not be reached at all — it is off, or this device cannot see this machine. */
export class TasksServerOffline extends Error {
  constructor() {
    super('The tasks server is not running. Start it on the desktop with: npm run tasks:server')
  }
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${getTasksServerUrl()}${path}`, {
      ...init,
      headers: {
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        // Whose lists these are: the person picked in Profile, else whoever is signed in.
        'X-Person': getPerson(),
      },
    })
  } catch {
    throw new TasksServerOffline()
  }

  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { error?: string } | null
    throw new Error(data?.error || `Tasks server request failed: ${response.status}`)
  }
  return (response.status === 204 ? undefined : await response.json()) as T
}

export async function listLocalTasks(): Promise<LocalTask[]> {
  return (await request<{ tasks?: LocalTask[] }>('/tasks')).tasks ?? []
}

export async function createLocalTask(draft: TaskDraft): Promise<LocalTask> {
  const data = await request<{ task: LocalTask }>('/tasks', { method: 'POST', body: JSON.stringify(draft) })
  return data.task
}

export async function updateLocalTask(
  id: string,
  patch: Partial<Pick<LocalTask, 'title' | 'section' | 'due' | 'done'>> & { today?: string },
): Promise<LocalTask> {
  const data = await request<{ task: LocalTask }>(`/tasks/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  })
  return data.task
}

/** Saves the order of the listed tasks (the tasks keep the slots they hold between them). */
export async function reorderLocalTasks(ids: string[]): Promise<LocalTask[]> {
  const data = await request<{ tasks: LocalTask[] }>('/tasks/order', { method: 'PUT', body: JSON.stringify({ ids }) })
  return data.tasks
}

export async function deleteLocalTask(id: string): Promise<void> {
  await request<void>(`/tasks/${id}`, { method: 'DELETE' })
}

/** A span of one day in the hourly plan. Times are local 'HH:MM' on a 15-minute grid; end may be '24:00'. */
export type DayBlock = {
  id: string
  date: string
  start: string
  end: string
  title: string
  /** The kind of thing it is, or '' for none. */
  section: TaskSection | ''
  /** The task this block schedules, or ''; its done state is then the task's. */
  taskId: string
  done: boolean
}

export type BlockDraft = Pick<DayBlock, 'date' | 'start' | 'end' | 'title' | 'section'> & { taskId?: string }

export async function listBlocks(date: string): Promise<DayBlock[]> {
  return (await request<{ blocks?: DayBlock[] }>(`/blocks?date=${encodeURIComponent(date)}`)).blocks ?? []
}

export async function createBlock(draft: BlockDraft): Promise<DayBlock> {
  const data = await request<{ block: DayBlock }>('/blocks', { method: 'POST', body: JSON.stringify(draft) })
  return data.block
}

export async function updateBlock(
  id: string,
  patch: Partial<Pick<DayBlock, 'title' | 'start' | 'end' | 'section' | 'done'>>,
): Promise<DayBlock> {
  const data = await request<{ block: DayBlock }>(`/blocks/${id}`, { method: 'PATCH', body: JSON.stringify(patch) })
  return data.block
}

export async function deleteBlock(id: string): Promise<void> {
  await request<void>(`/blocks/${id}`, { method: 'DELETE' })
}

/** What the POV Cooking meal plan has for a day (default: today, as the server sees it). */
export async function getPlannedMeals(date?: string): Promise<PlannedMeal[]> {
  const query = date ? `?date=${date}` : ''
  return (await request<{ meals?: PlannedMeal[] }>(`/food/today${query}`)).meals ?? []
}

/** The POV Cooking meal plan for a month (`YYYY-MM`), keyed by day, only for days that have meals. */
export async function getMealMonth(month: string): Promise<Record<string, PlannedMeal[]>> {
  return (await request<{ days?: Record<string, PlannedMeal[]> }>(`/food/month?month=${month}`)).days ?? {}
}
