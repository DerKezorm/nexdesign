/**
 * "Diese Fassung zurückholen" goes only from a saved state: while changes still wait (no connection), nothing is
 * brought back and the person hears why; brought back, the saver stands on that state and sends nothing of before.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import i18n from '../../i18n'
import type { DesignDocument } from '../model'
import * as toasts from '../toastStore'
import { benchDoc, json, openBench, type Bench, type Call } from './benchHarness'
import { XhrOverFetch } from '../../api/xhrOverFetch'
import { KeptChanges, type Kept } from './rescue'
import { Saver } from './saver'

vi.mock('../../components/SessionDialog', () => ({ SessionDialog: () => null }))

let bench: Bench | null = null
afterEach(() => {
  bench?.close()
  bench = null
  vi.restoreAllMocks()
})

const older = (): DesignDocument => {
  const doc = benchDoc()
  return { ...doc, pages: [{ ...doc.pages[0], name: 'Alt' }] }
}

/** Versions as the server gives them, and saves that fail while ``down``. */
function server() {
  const state = { down: false }
  const answer = (call: Call): Response | undefined => {
    if (call.url.endsWith('/document') && state.down) return json({ detail: { code: 'internal' } }, 503)
    if (call.url.includes('/versions?') || call.url.endsWith('/versions')) {
      return json({ items: [{ id: 'v1', created_at: '2026-12-01T10:00:00Z', author: 'Ana', preview: null }], total: 1, now: { author: '' } })
    }
    if (call.url.endsWith('/versions/v1')) return json({ id: 'v1', created_at: '2026-12-01T10:00:00Z', author: 'Ana', preview: null, document: older() })
    if (call.url.endsWith('/versions/v1/restore')) {
      return json({ id: 'd1', name: 'Fest', revision: 6, document: older(), format_key: 'custom', format_group: 'custom', width: 1080, height: 1080, unit: 'px', pages: 1 })
    }
    return undefined
  }
  return { state, answer }
}

async function bringBack(bench: Bench) {
  await bench.click('versions')
  await bench.wait(50)
  await bench.click('version-item')
  await bench.wait(50)
  await bench.click('version-restore')
  await bench.wait(50)
}

const saves = (bench: Bench) => bench.calls.filter((call) => call.url.endsWith('/document')).map((call) => call.body as { document: DesignDocument; base_revision: number })

describe('bringing a version back', () => {
  it('does not happen while changes wait, and says why', async () => {
    const net = server()
    bench = await openBench({ answer: net.answer })
    net.state.down = true
    const said: string[] = []
    const hear = () => toasts.current && said.push(toasts.current.text)
    toasts.listeners.add(hear)
    await bench.click('page-add')
    await bench.wait(1200)
    await bringBack(bench)
    expect(bench.calls.some((call) => call.url.endsWith('/restore'))).toBe(false)
    toasts.listeners.delete(hear)
    expect(said).toContain(i18n.t('workbench.offline'))
    // The connection is back: what waited goes out on the state it was made on, nothing was brought back over it.
    net.state.down = false
    await bench.wait(4000)
    const last = saves(bench).at(-1)!
    expect(last.base_revision).toBe(3)
    expect(last.document.pages).toHaveLength(2)
  }, 15_000)

  it('stands on the state brought back: nothing of before goes out on top of it', async () => {
    const net = server()
    bench = await openBench({ answer: net.answer })
    await bench.click('page-add')
    await bench.wait(1200)
    const before = saves(bench).length
    await bringBack(bench)
    expect(bench.calls.some((call) => call.url.endsWith('/restore'))).toBe(true)
    await bench.wait(4000)
    expect(saves(bench)).toHaveLength(before)
    // The next change goes on the state brought back.
    await bench.click('page-add')
    await bench.wait(1200)
    const last = saves(bench).at(-1)!
    expect(last.base_revision).toBe(6)
    expect(last.document.pages[0].name).toBe('Alt')
  }, 15_000)
})

describe('the saver after a version was brought back', () => {
  it('lets go of what waited and of what this window kept, and sends none of it', async () => {
    vi.useFakeTimers()
    const items = new Map<string, Kept>()
    const shelf = {
      get: async (key: string) => items.get(key) ?? null,
      put: async (key: string, kept: Kept) => void items.set(key, kept),
      delete: async (key: string) => void items.delete(key),
      list: async () => [],
    }
    const sent: string[] = []
    vi.stubGlobal('XMLHttpRequest', XhrOverFetch)
    vi.stubGlobal('fetch', async (url: string) => {
      // Only saves count (the window of the test before gives up its lock meanwhile).
      if (url.endsWith('/document')) sent.push(url)
      return json({ revision: 7, updated_at: '', pages: 1, source: '' })
    })
    const saver = new Saver('d1', 'wb-1', 5, undefined, new KeptChanges('a:d1:wb-1', shelf))
    saver.pause(true)
    saver.change(older())
    await vi.advanceTimersByTimeAsync(1000)
    expect(items.size).toBe(1)
    saver.restored(6)
    saver.pause(false)
    await vi.advanceTimersByTimeAsync(5000)
    expect(saver.pending()).toBe(0)
    expect(saver.base()).toBe(6)
    expect(sent).toEqual([])
    expect(items.size).toBe(0)
    saver.dispose()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
})
