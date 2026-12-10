/**
 * The last save while the window goes outlives the page only when the browser lets it: its whole body, counted in
 * bytes, under 64 KB. Letters outside ASCII count with all their bytes.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { designsApi, KEEPALIVE_MAX_BYTES } from '../api'
import type { DesignDocument } from '../model'

const withText = (text: string) => ({ schema: 1, format: { key: 'custom', width: 100, height: 100, unit: 'px' }, pages: [{ id: 'p1', name: text, background: '#fff', elements: [] }] }) as unknown as DesignDocument

class SentXhr {
  static sent = 0
  upload = { onprogress: null, onload: null }
  open() {}
  setRequestHeader() {}
  send() {
    SentXhr.sent += 1
  }
  abort() {}
}

afterEach(() => vi.unstubAllGlobals())

describe('the last save while the window goes', () => {
  function track() {
    const kept: boolean[] = []
    SentXhr.sent = 0
    vi.stubGlobal('XMLHttpRequest', SentXhr)
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit = {}) => {
      kept.push(init.keepalive === true)
      return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } })
    })
    return kept
  }

  it('outlives the page when it is small', async () => {
    const kept = track()
    await designsApi.save('d1', withText('Sommerfest'), 'wb-1', 3, undefined, true)
    expect(kept).toEqual([true])
  })

  it('does not ask for it when its bytes are too many, though its letters are few enough', async () => {
    const kept = track()
    // 25,000 letters of three bytes each: few enough as letters, too many as bytes.
    const text = '€'.repeat(25_000)
    expect(JSON.stringify(withText(text)).length).toBeLessThan(KEEPALIVE_MAX_BYTES)
    void designsApi.save('d1', withText(text), 'wb-1', 3, undefined, true).catch(() => undefined)
    await Promise.resolve()
    expect(kept).toEqual([])
    expect(SentXhr.sent).toBe(1)
  })
})
