/**
 * Leaving the workbench inside the app while a change waits for the server asks first: "Bleiben" stays, and once the
 * change is saved the way goes on by itself.
 */
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { json, openBench, type Bench } from './benchHarness'

vi.mock('../../components/SessionDialog', () => ({ SessionDialog: () => null }))

let bench: Bench | null = null
afterEach(() => {
  bench?.close()
  bench = null
  vi.restoreAllMocks()
})

describe('leaving the workbench while a change waits', () => {
  it('asks, stays on "Bleiben", and goes on by itself once the change is saved', async () => {
    let server: 'down' | 'up' = 'down'
    bench = await openBench({ answer: (call) => (call.url.endsWith('/document') && server === 'down' ? json({ detail: { code: 'internal' } }, 503) : undefined) })
    await bench.click('page-add')
    await bench.wait(1200)
    await act(async () => void bench!.router.navigate('/'))
    await bench.wait(50)
    expect(bench.find('leave-dialog')).not.toBeNull()
    await bench.click('leave-stay')
    expect(bench.find('leave-dialog')).toBeNull()
    expect(bench.find('elsewhere')).toBeNull()
    // Asked again: the question tries once more, and this time the server takes the change.
    server = 'up'
    await act(async () => void bench!.router.navigate('/'))
    await bench.wait(500)
    expect(bench.find('elsewhere')).not.toBeNull()
  })

  it('does not ask when nothing waits', async () => {
    bench = await openBench()
    await act(async () => void bench!.router.navigate('/'))
    await bench.wait(50)
    expect(bench.find('leave-dialog')).toBeNull()
    expect(bench.find('elsewhere')).not.toBeNull()
  })
})
