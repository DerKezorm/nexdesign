/**
 * Only a failure of the server blames the server: a lost connection says so, and an exception in the browser or a code
 * the page does not know gets a neutral sentence instead of "something went wrong on the server".
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../api/client'
import i18n from '../i18n'
import { errorText, failureCode, problemText } from './errors'

const SERVER = 'Something went wrong on the server. Try again; if it keeps failing, let the operator know.'
const NEUTRAL = 'That did not work. Try again; if it keeps failing, let the operator know.'
const NETWORK = 'The server cannot be reached. Check the connection and try again.'

beforeAll(async () => {
  await i18n.changeLanguage('en')
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('problemText', () => {
  it('blames the server only for its own failure', () => {
    expect(problemText(new ApiError(500, 'internal_error'))).toBe(SERVER)
    expect(problemText(new ApiError(502, 'internal_error'))).toBe(SERVER)
    expect(problemText(new ApiError(404, 'internal_error'))).toBe(NEUTRAL)
  })

  it('says the connection is gone when the request never got through', () => {
    expect(problemText(new TypeError('Failed to fetch'))).toBe(NETWORK)
    expect(problemText(new TypeError('NetworkError when attempting to fetch resource.'))).toBe(NETWORK)
    expect(problemText(new TypeError('Load failed'))).toBe(NETWORK)
    expect(problemText(new DOMException('The operation timed out.', 'TimeoutError'))).toBe(NETWORK)
  })

  it('takes an exception in the browser for what it is', () => {
    expect(problemText(new TypeError("Cannot read properties of undefined (reading 'x')"))).toBe(NEUTRAL)
    expect(problemText(new Error('broken'))).toBe(NEUTRAL)
    vi.stubGlobal('navigator', { onLine: false })
    expect(problemText(new Error('broken'))).toBe(NETWORK)
  })
})

describe('errorText', () => {
  it('gives a code it does not know the neutral sentence', () => {
    expect(errorText('a_code_from_a_newer_server')).toBe(NEUTRAL)
    expect(failureCode(new Error('broken'))).toBe('did_not_work')
  })
})
