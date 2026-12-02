// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { getPerson, isPersonPicked, setPerson } from './person'

afterEach(() => {
  localStorage.clear()
})

function tokenFor(email: string) {
  const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '')
  return `${encode({ alg: 'none' })}.${encode({ email, exp: Math.floor(Date.now() / 1000) + 3600 })}.x`
}

describe('person', () => {
  it('follows the sign-in until one is picked', () => {
    expect(getPerson()).toBe('abe')
    localStorage.setItem('google-id-token', tokenFor('pixielee1000@gmail.com'))
    expect(getPerson()).toBe('ciara')
    expect(isPersonPicked()).toBe(false)

    setPerson('abe')
    expect(getPerson()).toBe('abe')
    expect(isPersonPicked()).toBe(true)

    setPerson(null)
    expect(getPerson()).toBe('ciara')
  })
})
