/**
 * "Text hinzufügen" twice: the first field, still empty, goes; it does not come back with the second one.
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

describe('adding a text while an empty one is typed into', () => {
  it('leaves only the new field', async () => {
    bench = await openBench()
    const press = () => act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true })))
    await press()
    await press()
    await bench.wait(1200)
    const last = bench.calls.filter((call) => call.url.endsWith('/document')).at(-1)
    expect((last?.body as { document: DesignDocument }).document.pages[0].elements).toHaveLength(1)
  })
})
