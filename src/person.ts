import { useSyncExternalStore } from 'react'
import { getTokenEmail, readStoredToken } from './data/auth/session'

/** Whose tasks, chores, plan and money the private pages show. */
export type Person = 'abe' | 'ciara'

export const PEOPLE: { id: Person; label: string }[] = [
  { id: 'abe', label: 'Abe' },
  { id: 'ciara', label: 'Ciara' },
]

const KEY = 'viewing-as'
const CHANGED = 'viewing-as-changed'
const CIARA_EMAIL = 'pixielee1000@gmail.com'

function isPerson(value: unknown): value is Person {
  return value === 'abe' || value === 'ciara'
}

/** Who is signed in: Ciara's own account is Ciara, anything else is Abe. */
export function personFromSignIn(): Person {
  return getTokenEmail(readStoredToken()) === CIARA_EMAIL ? 'ciara' : 'abe'
}

/** The person on screen: the one picked in Profile, else whoever is signed in. */
export function getPerson(): Person {
  try {
    const stored = window.localStorage.getItem(KEY)
    if (isPerson(stored)) return stored
  } catch {
    // Storage is unavailable: follow the sign-in.
  }
  return personFromSignIn()
}

/** Picks who to view as; null goes back to following the sign-in. */
export function setPerson(person: Person | null) {
  try {
    if (person) window.localStorage.setItem(KEY, person)
    else window.localStorage.removeItem(KEY)
  } catch {
    // Not saved this time.
  }
  window.dispatchEvent(new Event(CHANGED))
}

/** Whether the person on screen was picked by hand rather than following the sign-in. */
export function isPersonPicked() {
  try {
    return isPerson(window.localStorage.getItem(KEY))
  } catch {
    return false
  }
}

function subscribe(callback: () => void) {
  window.addEventListener(CHANGED, callback)
  window.addEventListener('storage', callback)
  return () => {
    window.removeEventListener(CHANGED, callback)
    window.removeEventListener('storage', callback)
  }
}

/** The person on screen, kept up to date when Profile changes it. */
export function usePerson(): Person {
  return useSyncExternalStore(subscribe, getPerson, () => 'abe')
}
