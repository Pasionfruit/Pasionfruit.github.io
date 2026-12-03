// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { getTasksServerUrl, setTasksServerUrl } from './client'

afterEach(() => window.localStorage.clear())

describe('the tasks server address', () => {
  it('uses the one saved on this device, without a trailing slash', () => {
    setTasksServerUrl('  https://tasks.example.ts.net/ ')
    expect(getTasksServerUrl()).toBe('https://tasks.example.ts.net')
  })

  it('goes back to the built-in address when the saved one is cleared', () => {
    setTasksServerUrl('https://tasks.example.ts.net')
    setTasksServerUrl('')
    expect(getTasksServerUrl()).not.toContain('example')
  })
})
