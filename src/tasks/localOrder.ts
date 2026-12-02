/**
 * Puts the listed items in the given order, within the slots they already hold in the
 * list: items not named do not move. The server applies the same rule when it saves.
 */
export function applyOrder<T extends { id: string }>(items: T[], ids: string[]): T[] {
  const byId = new Map(items.map((item) => [item.id, item]))
  const named = [...new Set(ids)].filter((id) => byId.has(id))
  const slots = items.flatMap((item, index) => (named.includes(item.id) ? [index] : []))
  const next = [...items]
  named.forEach((id, position) => {
    next[slots[position]] = byId.get(id) as T
  })
  return next
}

/** The ids with `id` moved to `toIndex` (clamped), or the same list if it is not there. */
export function moveId(ids: string[], id: string, toIndex: number): string[] {
  const from = ids.indexOf(id)
  if (from === -1) return ids
  const next = ids.filter((value) => value !== id)
  next.splice(Math.max(0, Math.min(next.length, toIndex)), 0, id)
  return next
}
