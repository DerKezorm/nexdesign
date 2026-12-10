/**
 * Kept changes belong to the window that wrote them: a window that edits offers those of a window that is gone, a
 * window that only looks offers nothing, and an entry of a window still open is never offered or deleted.
 */
import { act } from 'react'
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

describe('kept changes offered', () => {
  it('stay apart while the person works on, until "Als Kopie sichern" decides', async () => {
    keep('wb-gone', 'unsaved')
    bench = await openBench()
    // The question closed: a band stays.
    await act(async () => bench!.find('rescue-dialog')!.querySelector<HTMLButtonElement>('[data-close]')!.click())
    expect(bench.find('rescue-band')).not.toBeNull()
    // Working on, saved.
    await bench.click('page-add')
    await bench.wait(1200)
    expect(bench.calls.some((call) => call.url.endsWith('/document') && call.method === 'PUT')).toBe(true)
    expect(shelf.items.get('nobody:d1:wb-gone')?.doc.pages[0].name).toBe('unsaved')
    // Now the person decides.
    await bench.click('rescue-band-take')
    await bench.wait(10)
    const copy = bench.calls.find((call) => call.url.endsWith('/copy'))
    expect((copy?.body as { document: { pages: { name: string }[] } }).document.pages[0].name).toBe('unsaved')
    expect(shelf.items.has('nobody:d1:wb-gone')).toBe(false)
  })

  it('is taken into this window\'s own entry before the old one goes', async () => {
    keep('wb-gone', 'unsaved')
    bench = await openBench()
    await bench.click('rescue-take')
    await bench.wait(10)
    const own = [...shelf.items].filter(([key]) => key !== 'nobody:d1:wb-gone')
    expect(own.map(([, kept]) => kept.doc.pages[0].name)).toEqual(['unsaved'])
    expect(shelf.items.has('nobody:d1:wb-gone')).toBe(false)
  })
})
