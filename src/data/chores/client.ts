/**
 * Recurring chores, kept on the homelab by the tasks server (services/tasks), which has
 * no login: the tailnet is the gate. They used to live in the db Worker.
 */

import { request } from '../localTasks/client'

export const CHORE_CATEGORIES = ['kitchen', 'laundry', 'hygiene', 'cats', 'technical', 'other'] as const
export type ChoreCategory = (typeof CHORE_CATEGORIES)[number]

export const CHORE_CATEGORY_LABELS: Record<ChoreCategory, string> = {
  kitchen: 'Kitchen',
  laundry: 'Laundry',
  hygiene: 'Hygiene',
  cats: 'Cats',
  technical: 'Technical',
  other: 'Other',
}

export type Chore = {
  id: string
  name: string
  category: ChoreCategory
  intervalDays: number
  /** Local YYYY-MM-DD, or '' if it has never been done. */
  lastDone: string
}

export function isChoreCategory(value: string): value is ChoreCategory {
  return (CHORE_CATEGORIES as readonly string[]).includes(value)
}

export async function listChores(): Promise<Chore[]> {
  const data = await request<{ chores?: Chore[] }>('/chores')
  return (data.chores ?? []).filter((chore) => isChoreCategory(chore.category))
}

/** Creates the chore, or replaces it whole if its id exists. */
export async function saveChore(chore: Chore): Promise<void> {
  await request(`/chores/${encodeURIComponent(chore.id)}`, {
    method: 'PUT',
    body: JSON.stringify({
      name: chore.name,
      category: chore.category,
      intervalDays: chore.intervalDays,
      lastDone: chore.lastDone,
    }),
  })
}

export async function deleteChore(id: string): Promise<void> {
  await request(`/chores/${encodeURIComponent(id)}`, { method: 'DELETE' })
}
