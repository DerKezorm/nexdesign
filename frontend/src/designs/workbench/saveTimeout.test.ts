import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError, upload, UPLOAD_ANSWER_MS, UPLOAD_STALL_MS } from '../../api/client'
import { SAVE_TIMEOUT_MS } from '../api'
import type { DesignDocument } from '../model'
import { Saver } from './saver'

const doc = { schema: 1, format: { key: 'custom', width: 100, height: 100, unit: 'px' }, pages: [{ id: 'p1', name: '', background: '#fff', elements: [] }] } as unknown as DesignDocument

/** A server that never answers, until the request is given up. */
function hangingFetch(calls: string[]) {
  return (url: string, init: RequestInit = {}) => {
    calls.push(url)
    return new Promise<Response>((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
    })
  }
}

describe('saving that hangs', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('gives the save up after a while and tries again instead of saving for ever', async () => {
    const calls: string[] = []
    vi.stubGlobal('fetch', hangingFetch(calls))
    const saver = new Saver('d1', 'wb-1', 1)
    saver.change(doc)
    await vi.advanceTimersByTimeAsync(1000)
    expect(calls).toHaveLength(1)
    expect(saver.state().sending).toBe(true)
    await vi.advanceTimersByTimeAsync(SAVE_TIMEOUT_MS)
    expect(saver.state().sending).toBe(false)
    expect(saver.state().problem).toBe('offline')
    expect(saver.pending()).toBe(1)
    // The waiting change goes again by itself.
    await vi.advanceTimersByTimeAsync(7000)
    expect(calls).toHaveLength(2)
    saver.dispose()
  })
})

class StillXhr {
  static last: StillXhr | null = null
  upload: { onprogress: ((event: { lengthComputable: boolean; loaded: number; total: number }) => void) | null; onload: (() => void) | null } = { onprogress: null, onload: null }
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  onabort: (() => void) | null = null
  onloadend: (() => void) | null = null
  aborted = false
  status = 0
  responseText = ''
  constructor() {
    StillXhr.last = this
  }
  open() {}
  setRequestHeader() {}
  send() {}
  abort() {
    this.aborted = true
    this.onabort?.()
    this.onloadend?.()
  }
}

describe('uploads that stand still', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('XMLHttpRequest', StillXhr)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('goes on as long as bytes move, and is given up only when nothing moves', async () => {
    const done = upload('/api/images', {}, new Blob(['x']))
    const outcome = done.then(
      () => 'ok',
      (error: unknown) => error,
    )
    const xhr = StillXhr.last!
    // A long upload: progress every 30 s for ten minutes is fine.
    for (let step = 0; step < 20; step++) {
      await vi.advanceTimersByTimeAsync(30_000)
      xhr.upload.onprogress?.({ lengthComputable: true, loaded: step, total: 100 })
    }
    expect(xhr.aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(UPLOAD_STALL_MS + 10)
    expect(xhr.aborted).toBe(true)
    const error = await outcome
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(0)
  })

  it('waits longer for the answer once everything is sent', async () => {
    void upload('/api/images', {}, new Blob(['x'])).catch(() => undefined)
    const xhr = StillXhr.last!
    xhr.upload.onload?.()
    await vi.advanceTimersByTimeAsync(UPLOAD_STALL_MS * 2)
    expect(xhr.aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(UPLOAD_ANSWER_MS)
    expect(xhr.aborted).toBe(true)
  })
})
