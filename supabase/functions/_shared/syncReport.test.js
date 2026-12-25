import { describe, expect, it } from 'vitest'
import { errorCode, errorLine } from './syncReport.js'

describe('errorCode (v4.3)', () => {
  it.each([
    ['Garmin token: HTTP 401', '401'],
    ['Flex: HTTP 503', '503'],
    ['Flex SendRequest: Fail 1012 – Token has expired.', '1012'],
    ['Flex GetStatement: report not ready after 10 tries', 'not ready'],
    ['Flex: no answer', 'no answer'],
    ['Signal timed out.', 'timeout'],
    ['error sending request for url (https://example.com/)', 'no answer'],
    ['Unexpected token < in JSON', 'error'],
  ])('%s → %s', (message, code) => {
    expect(errorCode(new Error(message))).toBe(code)
  })
})

describe('errorLine', () => {
  it('never contains an address: it can hold an access token', () => {
    const line = errorLine(new Error('error sending request for url (https://example.com/SendRequest?t=abc&q=1): connection reset'))
    expect(line).toBe('error sending request for url ((address)): connection reset')
  })

  it('stays short', () => {
    expect(errorLine('x'.repeat(500))).toHaveLength(200)
  })
})
