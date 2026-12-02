/**
 * Whose list something is on. The site sends who is viewing in an `X-Person` header
 * ("abe" or "ciara"); tasks, chores and the hourly plan each belong to one of them, and
 * what was saved before people existed belongs to Abe. This is a view, not a lock: the
 * tailnet is still the only gate.
 */

export const PEOPLE = ['abe', 'ciara']

/** The person a request is for; anything unrecognised is Abe. */
export function personOf(request) {
  const value = String(request.headers['x-person'] ?? '').toLowerCase()
  return PEOPLE.includes(value) ? value : 'abe'
}

/** The owner an item has, where older items have none. */
export const ownerOf = (item) => (PEOPLE.includes(item?.owner) ? item.owner : 'abe')

/** The items on this person's list. */
export const forPerson = (items, person) => items.filter((item) => ownerOf(item) === person)
