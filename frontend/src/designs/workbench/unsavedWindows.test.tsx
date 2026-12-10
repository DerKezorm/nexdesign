/**
 * Kept changes belong to the window that wrote them: a window that edits offers those of a window that is gone, a
 * window that only looks offers nothing, and an entry of a window still open is never offered or deleted.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { benchDoc, openBench, type Bench } from './benchHarness'
import type { Kept } from './rescue'

vi.mock('../../components/SessionDialog', () => ({ SessionDialog: () => null }))
const shelf = vi.hoisted(() => {
  const items = new Map<string, Kept>()
  return {
    items,
    get: async (key: string) => items.get(key) ?? null,
    put: async (key: string, kept: Kept) => void items.set(key, kept),
    delete: async (key: string) => void items.delete(key),
    list: async (prefix: string) => [...items].filter(([key]) => key.startsWith(prefix)).map(([key, kept]) => ({ key, kept })),
  }
})
vi.mock('./rescue', async (original) => ({ ...(await original<typeof import('./rescue')>()), browserShelf: shelf }))

let bench: Bench | null = null
afterEach(() => {
  bench?.close()
  bench = null
  shelf.items.clear()
  localStorage.clear()
})

const keep = (window: string, name: string) => shelf.items.set(`nobody:d1:${window}`, { doc: benchDoc(name), base: 3, at: Date.now() - 60_000 })

describe('kept changes of another window', () => {
  it('are offered by a window that edits when their window is gone, and "Verwerfen" deletes only them', async () => {
    keep('wb-gone', 'unsaved')
    keep('wb-open', 'still being typed')
    localStorage.setItem('nexdesign-window:wb-open', String(Date.now()))
    bench = await openBench()
    expect(bench.find('rescue-dialog')).not.toBeNull()
    await bench.click('rescue-drop')
    expect(bench.find('rescue-dialog')).toBeNull()
    expect([...shelf.items.keys()]).toEqual(['nobody:d1:wb-open'])
  })

  it('are not offered while their window is still open', async () => {
    keep('wb-open', 'still being typed')
    localStorage.setItem('nexdesign-window:wb-open', String(Date.now()))
    bench = await openBench()
    expect(bench.find('rescue-dialog')).toBeNull()
    expect(bench.find('rescue-band')).toBeNull()
  })

  it('are not offered by a window that only looks, and stay', async () => {
    keep('wb-gone', 'unsaved')
    bench = await openBench({ mode: 'view' })
    expect(bench.find('workbench')).not.toBeNull()
    expect(bench.find('rescue-dialog')).toBeNull()
    expect(bench.find('rescue-band')).toBeNull()
    expect([...shelf.items.keys()]).toEqual(['nobody:d1:wb-gone'])
  })
})
