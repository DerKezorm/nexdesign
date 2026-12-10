/**
 * What arrives after a wait (a cut-out, fonts loaded, an answer) while somebody types takes a step of its own: ending
 * to type in a new empty field then removes that field, never what arrived.
 */
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { DesignDocument } from '../model'
import { openBench, type Bench } from './benchHarness'

vi.mock('../../components/SessionDialog', () => ({ SessionDialog: () => null }))
const gate = vi.hoisted(() => ({ open: () => undefined as void, promise: Promise.resolve() }))
vi.mock('../render/assets', async (original) => ({ ...(await original<typeof import('../render/assets')>()), fontsLoaded: () => gate.promise }))

let bench: Bench | null = null
afterEach(() => {
  bench?.close()
  bench = null
})

const saved = (bench: Bench) => {
  const last = bench.calls.filter((call) => call.url.endsWith('/document')).at(-1)
  return (last?.body as { document: DesignDocument } | undefined)?.document
}

describe('something that arrives while a new field is typed into', () => {
  it('stays when the empty field goes', async () => {
    gate.promise = new Promise((done) => (gate.open = done))
    bench = await openBench()
    // "Kombination" asked for; its fonts take a while.
    await bench.click('tool-text')
    await bench.click('combo-summer')
    // Meanwhile a new text, typed into at once.
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true })))
    // The fonts are there: the combination lands.
    await act(async () => gate.open())
    await bench.wait()
    // Typing ends without a letter (a new page ends it).
    await bench.click('page-add')
    await bench.wait(1200)
    const elements = saved(bench)!.pages[0].elements
    // The combination's texts, and no empty field.
    expect(elements.length).toBeGreaterThan(1)
    expect(elements.map((element) => JSON.stringify(element).includes('SOMMERFEST'))).toContain(true)
    expect(elements.filter((element) => !/"text":"[^"]/.test(JSON.stringify(element)))).toEqual([])
  })
})
