/**
 * Kept changes do not pile up: entries nobody took for 30 days go, a design that is not there any more takes its
 * entries with it, and signing out on purpose takes those of the account. A session that ran out keeps them.
 */
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AuthProvider, useAuth } from '../../state/auth'
import { onSignOut } from '../../state/account'
import { benchDoc, json, openBench, type Bench } from './benchHarness'
import { dropAll, keptKey, sweep, type Beats, type Kept } from './rescue'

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

const DAY = 24 * 60 * 60 * 1000
const NOW = 100 * DAY
const put = (key: string, at: number) => shelf.items.set(key, { doc: benchDoc(key), base: 3, at })
const beats = (open: string[]): Beats => ({ beat: () => undefined, end: () => undefined, alive: (window) => open.includes(window) })

let bench: Bench | null = null
afterEach(() => {
  bench?.close()
  bench = null
  shelf.items.clear()
  vi.unstubAllGlobals()
})

describe('kept changes', () => {
  it('go after 30 days unless their window is still open; those of other accounts stay', async () => {
    put(keptKey(1, 'd1', 'wb-old'), NOW - 31 * DAY)
    put(keptKey(1, 'd2', 'wb-young'), NOW - 29 * DAY)
    put(keptKey(1, 'd3', 'wb-open'), NOW - 40 * DAY)
    put(keptKey(2, 'd1', 'wb-other'), NOW - 40 * DAY)
    await sweep(shelf, 1, beats(['wb-open']), NOW)
    expect([...shelf.items.keys()].sort()).toEqual(['1:d2:wb-young', '1:d3:wb-open', '2:d1:wb-other'])
  })

  it('of one design or one account go together', async () => {
    put(keptKey(1, 'd1', 'wb-a'), NOW)
    put(keptKey(1, 'd1', 'wb-b'), NOW)
    put(keptKey(1, 'd10', 'wb-c'), NOW)
    put(keptKey(2, 'd1', 'wb-d'), NOW)
    await dropAll(shelf, 1, 'd1')
    expect([...shelf.items.keys()].sort()).toEqual(['1:d10:wb-c', '2:d1:wb-d'])
    await dropAll(shelf, 1)
    expect([...shelf.items.keys()]).toEqual(['2:d1:wb-d'])
  })

  it('go when the design is not there any more', async () => {
    put('nobody:d1:wb-gone', Date.now())
    put('nobody:d10:wb-gone', Date.now())
    bench = await openBench({ answer: (call) => (call.url === '/api/designs/d1' ? json({ detail: { code: 'not_found' } }, 404) : undefined) })
    expect(bench.find('design-missing')).not.toBeNull()
    expect([...shelf.items.keys()]).toEqual(['nobody:d10:wb-gone'])
  })
})

describe('signing out', () => {
  it('tells which account signed out on purpose', async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      if (url === '/api/setup') return json({ needs_setup: false, signed_in: true })
      if (url === '/api/auth/me') return json({ id: 7, name: 'ana', display_name: 'Ana', language: 'de' })
      return json({})
    })
    const dropped: number[] = []
    const off = onSignOut((account) => dropped.push(account))
    let signOut: () => Promise<void> = async () => undefined
    function Probe() {
      signOut = useAuth().signOut
      return null
    }
    const root = createRoot(document.createElement('div'))
    await act(async () => root.render(<AuthProvider><Probe /></AuthProvider>))
    await act(async () => await new Promise((done) => setTimeout(done, 10)))
    expect(dropped).toEqual([])
    await act(async () => signOut())
    expect(dropped).toEqual([7])
    off()
    act(() => root.unmount())
  })
})
