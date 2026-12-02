/**
 * The Tasks page's local server (services/tasks), which runs on the desktop and
 * keeps the task list in a file there. It has no login: the tailnet is the gate,
 * and the server refuses browser origins other than this site's.
 */

const BASE_URL =
  (import.meta.env.VITE_TASKS_API_URL as string | undefined)?.trim().replace(/\/+$/, '') || 'http://127.0.0.1:4177'

export const TASK_SECTIONS = ['food', 'training', 'chores', 'work'] as const
export type TaskSection = (typeof TASK_SECTIONS)[number]

export type LocalTask = {
  id: string
  title: string
  section: TaskSection
  /** YYYY-MM-DD, or '' for none. */
  due: string
  done: boolean
  doneAt: string
  createdAt: string
}

export type TaskDraft = { title: string; section: TaskSection; due?: string }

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

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers: init.body ? { 'Content-Type': 'application/json' } : {},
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
  return (await request<{ tasks: LocalTask[] }>('/tasks')).tasks
}

export async function createLocalTask(draft: TaskDraft): Promise<LocalTask> {
  const data = await request<{ task: LocalTask }>('/tasks', { method: 'POST', body: JSON.stringify(draft) })
  return data.task
}

export async function updateLocalTask(
  id: string,
  patch: Partial<Pick<LocalTask, 'title' | 'section' | 'due' | 'done'>>,
): Promise<LocalTask> {
  const data = await request<{ task: LocalTask }>(`/tasks/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  })
  return data.task
}

export async function deleteLocalTask(id: string): Promise<void> {
  await request<void>(`/tasks/${id}`, { method: 'DELETE' })
}

/** What the POV Cooking meal plan has for a day (default: today, as the server sees it). */
export async function getPlannedMeals(date?: string): Promise<PlannedMeal[]> {
  const query = date ? `?date=${date}` : ''
  return (await request<{ meals: PlannedMeal[] }>(`/food/today${query}`)).meals
}
