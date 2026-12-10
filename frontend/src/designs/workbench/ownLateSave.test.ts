/**
 * The server takes a save only on its current revision. When this window's own save landed although the window saw
 * it fail (given up while it stood still, the network gone on the way back), the next try finds a newer revision of
 * its own: the window goes on from there without bothering anybody. Only a save of somebody else in between makes
 * the changes a copy.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { XhrOverFetch } from '../../api/xhrOverFetch'
import type { DesignDocument } from '../model'
import { Saver } from './saver'

const make = (name: string) => ({ schema: 1, format: { key: 'custom', width: 100, height: 100, unit: 'px' }, pages: [{ id: 'p1', name, background: '#fff', elements: [] }] }) as unknown as DesignDocument

/** A server that checks the revision as the real one does; ``lost`` saves land but their answer never comes. */
function server(revision: number) {
  const state = { revision, doc: make('start'), by: 'wb-1', lost: 0, saves: [] as Array<{ base: number; name: string }> }
  const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  const fetcher = async (_url: string, init: RequestInit = {}) => {
    const body = JSON.parse(String(init.body)) as { document: DesignDocument; session: string; base_revision: number }
    state.saves.push({ base: body.base_revision, name: body.document.pages[0].name })
    if (body.base_revision !== state.revision) {
      return answer(409, { detail: { code: 'design_changed', message: '', name: 'Ana', revision: state.revision, mine: state.by === body.session } })
    }
    state.revision += 1
    state.doc = body.document
    state.by = body.session
    if (state.lost > 0) {
      state.lost -= 1
      throw new TypeError('Failed to fetch')
    }
    return answer(200, { revision: state.revision, updated_at: '', pages: 1, source: '' })
  }
  return { state, fetcher }
}

describe('a save of this window that landed although it seemed to fail', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('is built on: the newest state goes on top, no copy', async () => {
    const fake = server(3)
    fake.state.lost = 1
    vi.stubGlobal('fetch', fake.fetcher)
    vi.stubGlobal('XMLHttpRequest', XhrOverFetch)
    const lost = vi.fn()
    const saver = new Saver('d1', 'wb-1', 3, lost)
    saver.change(make('one'))
    await vi.advanceTimersByTimeAsync(800)
    expect(saver.state().problem).toBe('offline')
    saver.change(make('two'))
    await vi.advanceTimersByTimeAsync(8000)
    expect(lost).not.toHaveBeenCalled()
    expect(saver.pending()).toBe(0)
    expect(fake.state.doc.pages[0].name).toBe('two')
    expect(fake.state.saves.map((save) => save.base)).toEqual([3, 3, 4])
    expect(saver.base()).toBe(5)
    saver.dispose()
  })

  it('becomes a copy when somebody else saved in between, as before', async () => {
    const fake = server(3)
    vi.stubGlobal('fetch', fake.fetcher)
    vi.stubGlobal('XMLHttpRequest', XhrOverFetch)
    const lost = vi.fn()
    const saver = new Saver('d1', 'wb-1', 3, lost)
    // Another window saves first.
    fake.state.revision = 4
    fake.state.by = 'wb-2'
    saver.change(make('one'))
    await vi.advanceTimersByTimeAsync(800)
    expect(lost).toHaveBeenCalledWith(expect.objectContaining({ pages: [expect.objectContaining({ name: 'one' })] }), 'Ana')
    expect(fake.state.saves).toHaveLength(1)
    saver.dispose()
  })

  it('goes on through any number of saves that landed unheard, one after the other', async () => {
    // A shaky line: the saves land, but five answers in a row are lost before one comes through.
    const fake = server(3)
    fake.state.lost = 5
    vi.stubGlobal('fetch', fake.fetcher)
    vi.stubGlobal('XMLHttpRequest', XhrOverFetch)
    const lost = vi.fn()
    const saver = new Saver('d1', 'wb-1', 3, lost)
    saver.change(make('one'))
    await vi.advanceTimersByTimeAsync(1000)
    saver.change(make('two'))
    await vi.advanceTimersByTimeAsync(200_000)
    expect(lost).not.toHaveBeenCalled()
    expect(saver.pending()).toBe(0)
    expect(fake.state.doc.pages[0].name).toBe('two')
    saver.dispose()
  })

  it('becomes a copy when the server names the same state of this window twice: nothing moves on', async () => {
    const lost = vi.fn()
    let asked = 0
    vi.stubGlobal('fetch', async () => {
      asked += 1
      return new Response(JSON.stringify({ detail: { code: 'design_changed', message: '', name: '', revision: 9, mine: true } }), { status: 409, headers: { 'Content-Type': 'application/json' } })
    })
    vi.stubGlobal('XMLHttpRequest', XhrOverFetch)
    const saver = new Saver('d1', 'wb-1', 3, lost)
    saver.change(make('one'))
    await vi.advanceTimersByTimeAsync(2000)
    expect(lost).toHaveBeenCalledTimes(1)
    expect(asked).toBe(2)
    saver.dispose()
  })
})

describe('a save on its way when the workbench goes', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  /** Saves whose answers the test hands out one by one. */
  function held() {
    const waiting: Array<(response: Response) => void> = []
    const bases: number[] = []
    vi.stubGlobal('fetch', (_url: string, init: RequestInit = {}) => {
      bases.push((JSON.parse(String(init.body)) as { base_revision: number }).base_revision)
      return new Promise<Response>((resolve) => waiting.push(resolve))
    })
    vi.stubGlobal('XMLHttpRequest', XhrOverFetch)
    const answer = (status: number, body: unknown) => waiting.shift()!(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))
    return { bases, answer }
  }

  it('sends one last save on the revision it names, and is done only after that answer', async () => {
    const fake = held()
    const saver = new Saver('d1', 'wb-1', 3)
    saver.change(make('one'))
    await vi.advanceTimersByTimeAsync(800)
    let done = false
    void saver.dispose().then(() => (done = true))
    fake.answer(409, { detail: { code: 'design_changed', message: '', name: '', revision: 4, mine: true } })
    await vi.advanceTimersByTimeAsync(10)
    expect(fake.bases).toEqual([3, 4])
    expect(done).toBe(false)
    fake.answer(200, { revision: 5, updated_at: '', pages: 1, source: '' })
    await vi.advanceTimersByTimeAsync(10)
    expect(done).toBe(true)
    await vi.advanceTimersByTimeAsync(120_000)
    expect(fake.bases).toEqual([3, 4])
  })

  it('plans nothing more when that save fails: one last try, no more', async () => {
    const fake = held()
    const saver = new Saver('d1', 'wb-1', 3)
    saver.change(make('one'))
    await vi.advanceTimersByTimeAsync(800)
    void saver.dispose()
    fake.answer(503, { detail: { code: 'internal' } })
    await vi.advanceTimersByTimeAsync(10)
    fake.answer(503, { detail: { code: 'internal' } })
    await vi.advanceTimersByTimeAsync(120_000)
    expect(fake.bases).toEqual([3, 3])
  })
})

describe('a workbench that was taken down and set up again with the same saver', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('saves again: what is changed afterwards goes out by itself', async () => {
    const fake = server(3)
    vi.stubGlobal('fetch', fake.fetcher)
    vi.stubGlobal('XMLHttpRequest', XhrOverFetch)
    const saver = new Saver('d1', 'wb-1', 3)
    await saver.dispose()
    saver.open()
    saver.change(make('one'))
    await vi.advanceTimersByTimeAsync(800)
    expect(fake.state.doc.pages[0].name).toBe('one')
    expect(saver.pending()).toBe(0)
  })

  it('sends what waited while it was down, and listens for the connection again', async () => {
    const fake = server(3)
    fake.state.lost = 1
    vi.stubGlobal('fetch', fake.fetcher)
    vi.stubGlobal('XMLHttpRequest', XhrOverFetch)
    const saver = new Saver('d1', 'wb-1', 3)
    saver.pause(true)
    saver.change(make('one'))
    await saver.dispose()
    saver.pause(false)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(fake.state.saves).toEqual([])
    saver.open()
    await vi.advanceTimersByTimeAsync(800)
    expect(saver.state().problem).toBe('offline')
    window.dispatchEvent(new Event('online'))
    await vi.advanceTimersByTimeAsync(50)
    expect(fake.state.doc.pages[0].name).toBe('one')
    expect(saver.pending()).toBe(0)
  })
})
