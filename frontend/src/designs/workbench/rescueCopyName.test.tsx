/**
 * When somebody else changed the design meanwhile, the waiting changes become a copy named after the design
 * ("Fest (Kopie)"), not after the person who changed it; the message names that person.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import * as toasts from '../toastStore'
import { json, openBench, type Bench } from './benchHarness'

vi.mock('../../components/SessionDialog', () => ({ SessionDialog: () => null }))

let bench: Bench | null = null
afterEach(() => {
  bench?.close()
  bench = null
  vi.restoreAllMocks()
})

describe('the copy of changes that could not be saved', () => {
  it('is named after the design', async () => {
    const toast = vi.spyOn(toasts, 'showToast')
    bench = await openBench({
      answer: (call) => (call.url.endsWith('/document') ? json({ detail: { code: 'design_changed', message: 'Changed.', name: 'Anna' } }, 409) : undefined),
    })
    await bench.click('page-add')
    await bench.wait(2500)
    const copy = bench.calls.find((call) => call.url.endsWith('/copy'))
    expect((copy?.body as { name: string }).name).toBe('Fest (Kopie)')
    expect(toast.mock.calls.map(([text]) => text).join(' ')).toContain('Anna')
  })
})
