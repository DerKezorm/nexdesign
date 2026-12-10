/**
 * A new page ends typing like any other page change: an empty new field does not stay behind on the page left.
 */
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { DesignDocument } from '../model'
import { openBench, type Bench } from './benchHarness'

vi.mock('../../components/SessionDialog', () => ({ SessionDialog: () => null }))

let bench: Bench | null = null
afterEach(() => {
  bench?.close()
  bench = null
})

describe('a new page while a new field is typed into', () => {
  it('takes the empty field away from the page left', async () => {
    bench = await openBench()
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true })))
    await bench.click('page-add')
    await bench.wait(1200)
    const last = bench.calls.filter((call) => call.url.endsWith('/document')).at(-1)
    const doc = (last?.body as { document: DesignDocument }).document
    expect(doc.pages).toHaveLength(2)
    expect(doc.pages[0].elements).toEqual([])
  })
})
