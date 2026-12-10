/**
 * Leaving the workbench without a network ("Trotzdem gehen") keeps the changes in this browser. The window that opens
 * the design next must offer them: the lock of the window that is gone does not stay in the way, and a window that
 * starts by only looking offers them once it edits ("Hier bearbeiten").
 */
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { json, openBench, type Bench, type Call } from './benchHarness'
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
afterEach(async () => {
  bench?.close()
  bench = null
  // What the closed window keeps on its way out lands first.
  await new Promise((done) => setTimeout(done, 50))
  shelf.items.clear()
  localStorage.clear()
  vi.restoreAllMocks()
})

/** A server with one lock, as the real one keeps it, and a network that can go. */
function server() {
  const state = { online: true, lock: null as string | null }
  const sessionOf = (call: Call) => (call.body as { session: string }).session
  const lockAnswer = (mine: boolean) => json({ mode: mine ? 'edit' : 'view', holder: mine ? null : { name: 'Ich', account_id: 1, same: true }, trashed_by: null, revision: 3 })
  const answer = (call: Call): Response | Promise<Response> | undefined => {
    if (!state.online && call.method !== 'GET') return Promise.reject(new TypeError('Failed to fetch'))
    if (call.url.endsWith('/open') || call.url.endsWith('/beat')) {
      if (state.lock === null || state.lock === sessionOf(call)) state.lock = sessionOf(call)
      return lockAnswer(state.lock === sessionOf(call))
    }
    if (call.url.endsWith('/take')) {
      state.lock = sessionOf(call)
      return lockAnswer(true)
    }
    if (call.url.endsWith('/release')) {
      if (state.lock === sessionOf(call)) state.lock = null
      return new Response(null, { status: 204 })
    }
    return undefined
  }
  return { state, answer }
}

async function leaveWithoutNetwork(bench: Bench, net: ReturnType<typeof server>['state']) {
  net.online = false
  await bench.click('page-add')
  await bench.wait(1200)
  await act(async () => void bench.router.navigate('/'))
  await bench.wait(50)
  await bench.click('leave-anyway')
  await bench.wait(50)
  expect(bench.find('elsewhere')).not.toBeNull()
  expect(shelf.items.size).toBe(1)
}

const releases = (bench: Bench) => bench.calls.filter((call) => call.url.endsWith('/release'))

describe('changes left behind without a network', () => {
  it('are offered when the design is opened again, the lock of the window that went is given up', async () => {
    const net = server()
    bench = await openBench({ answer: net.answer })
    const first = net.state.lock
    await leaveWithoutNetwork(bench, net.state)
    // The window tried to give the lock up, the network did not let it.
    expect(releases(bench).map((call) => (call.body as { session: string }).session)).toEqual([first])
    expect(net.state.lock).toBe(first)
    net.state.online = true
    await act(async () => void bench!.router.navigate('/design/d1'))
    await bench.wait(200)
    expect(net.state.lock).not.toBe(first)
    expect(bench.find('lock-band')).toBeNull()
    expect(bench.find('rescue-dialog')).not.toBeNull()
  })

  it('are offered once a window that only looks edits ("Hier bearbeiten")', async () => {
    const net = server()
    bench = await openBench({ answer: net.answer })
    await leaveWithoutNetwork(bench, net.state)
    net.state.online = true
    // Another window of the account edits meanwhile.
    net.state.lock = 'wb-elsewhere'
    await act(async () => void bench!.router.navigate('/design/d1'))
    await bench.wait(200)
    expect(bench.find('lock-band')).not.toBeNull()
    expect(bench.find('rescue-dialog')).toBeNull()
    await bench.click('edit-here')
    await bench.wait(200)
    expect(bench.find('rescue-dialog')).not.toBeNull()
  })

  it('give the lock up once when leaving with "Meine Designs"', async () => {
    const net = server()
    bench = await openBench({ answer: net.answer })
    await bench.click('page-add')
    await bench.click('back-to-designs')
    await bench.wait(1500)
    expect(bench.find('elsewhere')).not.toBeNull()
    expect(releases(bench)).toHaveLength(1)
    expect(net.state.lock).toBeNull()
  })

  it('give the lock up only after the last save has its answer, or that save would take it back', async () => {
    const net = server()
    let answered = (_response: Response) => undefined as void
    bench = await openBench({
      answer: (call) =>
        call.url.endsWith('/document') ? new Promise<Response>((done) => (answered = done)) : net.answer(call),
    })
    await bench.click('page-add')
    await bench.wait(1200)
    await act(async () => void bench!.router.navigate('/'))
    await bench.wait(50)
    await bench.click('leave-anyway')
    await bench.wait(50)
    expect(bench.find('elsewhere')).not.toBeNull()
    expect(releases(bench)).toHaveLength(0)
    answered(json({ revision: 4, updated_at: '', pages: 2, source: '' }))
    await bench.wait(50)
    expect(releases(bench)).toHaveLength(1)
  })
})
