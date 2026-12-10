/**
 * When the workbench can draw no more, nothing goes to the server any more (the state may be what broke it): what
 * waited stays in this browser and is offered at the next opening. The crash page keeps the state shown last as a
 * copy on request.
 */
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { DesignDocument } from '../model'
import { json, openBench, type Bench } from './benchHarness'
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
// The page strip breaks as soon as the design has two pages.
vi.mock('./Pages', async (original) => {
  const real = await original<typeof import('./Pages')>()
  return {
    ...real,
    PageStrip: (props: Parameters<typeof real.PageStrip>[0]) => {
      if (props.pages.length > 1) throw new Error('drawing failed')
      return real.PageStrip(props)
    },
  }
})

let bench: Bench | null = null
afterEach(() => {
  bench?.close()
  bench = null
  shelf.items.clear()
  vi.restoreAllMocks()
})

describe('a workbench that can draw no more', () => {
  it('sends nothing more, keeps what waited and offers a copy of the state shown last', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    bench = await openBench()
    // A change that waits for the server, and the surface breaks with it.
    await bench.click('page-add')
    expect(bench.find('workbench-crash')).not.toBeNull()
    await bench.wait(2000)
    expect(bench.calls.filter((call) => call.url.endsWith('/document'))).toEqual([])
    const kept = [...shelf.items.values()]
    expect(kept.map((one) => one.doc.pages.length)).toEqual([2])
    // The copy holds the state shown last.
    await bench.click('crash-copy')
    const copy = bench.calls.find((call) => call.url.endsWith('/copy'))
    expect((copy?.body as { document: DesignDocument }).document.pages).toHaveLength(1)
    expect(bench.find('workbench-crash-text')!.textContent).toContain('Fest (Kopie)')
  })

  it('names the copy after the name the head shows, renamed or not', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    bench = await openBench({ answer: (call) => (call.method === 'PATCH' ? json({ id: 'd1', name: (call.body as { name: string }).name }) : undefined) })
    await bench.click('design-name')
    const field = bench.find('design-name-field') as HTMLInputElement
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, 'Sommerfest')
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
    await bench.wait()
    await bench.click('page-add')
    await bench.click('crash-copy')
    expect(bench.find('workbench-crash-text')!.textContent).toContain('Sommerfest (Kopie)')
  })
})
