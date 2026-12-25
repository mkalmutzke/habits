import { describe, expect, it } from 'vitest'
import { downCode } from './reachability.js'

describe('downCode (v4.3): does the server count as gone?', () => {
  it('no answer, a time-out or a server error: yes', () => {
    expect(downCode({ status: 0 })).toBe('no answer')
    expect(downCode({ status: 0, timedOut: true })).toBe('timeout')
    expect(downCode({ status: 503 })).toBe('503')
  })

  it('any other answer: no – the server is there', () => {
    for (const status of [200, 206, 401, 404]) expect(downCode({ status })).toBeNull()
  })
})
