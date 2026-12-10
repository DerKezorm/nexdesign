import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError, upload, UPLOAD_ANSWER_MS, UPLOAD_STALL_MS } from '../../api/client'
import { SAVE_ANSWER_MS, SAVE_STALL_MS } from '../api'
import type { DesignDocument } from '../model'
import { Saver } from './saver'

const doc = { schema: 1, format: { key: 'custom', width: 100, height: 100, unit: 'px' }, pages: [{ id: 'p1', name: '', background: '#fff', elements: [] }] } as unknown as DesignDocument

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

describe('saving', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('XMLHttpRequest', StillXhr)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('goes on for as long as bytes move, however long that takes', async () => {
    const saver = new Saver('d1', 'wb-1', 1)
    saver.change(doc)
    await vi.advanceTimersByTimeAsync(1000)
    const xhr = StillXhr.last!
    // A design of some megabytes over a weak line: five minutes, bytes moving all the while.
    for (let step = 0; step < 20; step++) {
      await vi.advanceTimersByTimeAsync(15_000)
      xhr.upload.onprogress?.({ lengthComputable: true, loaded: step, total: 100 })
    }
    expect(xhr.aborted).toBe(false)
    expect(saver.state().sending).toBe(true)
    // All there: the answer may take its time, but not for ever.
    xhr.upload.onload?.()
    await vi.advanceTimersByTimeAsync(SAVE_ANSWER_MS - 1000)
    expect(xhr.aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(2000)
    expect(xhr.aborted).toBe(true)
    saver.dispose()
  })

  it('is given up when it stands still and tried again', async () => {
    const saver = new Saver('d1', 'wb-1', 1)
    saver.change(doc)
    await vi.advanceTimersByTimeAsync(1000)
    const first = StillXhr.last!
    await vi.advanceTimersByTimeAsync(SAVE_STALL_MS + 10)
    expect(first.aborted).toBe(true)
    expect(saver.state().sending).toBe(false)
    expect(saver.state().problem).toBe('offline')
    expect(saver.pending()).toBe(1)
    // The waiting change goes again by itself.
    await vi.advanceTimersByTimeAsync(7000)
    expect(StillXhr.last).not.toBe(first)
    saver.dispose()
  })
})
