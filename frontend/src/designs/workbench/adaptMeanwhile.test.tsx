/**
 * "Im Design ändern" while something lands (fonts of a text combination, a cut-out): what landed is not lost, the
 * design is adapted once more with it.
 */
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { DesignDocument } from '../model'
import { json, openBench, type Bench, type Call } from './benchHarness'

vi.mock('../../components/SessionDialog', () => ({ SessionDialog: () => null }))
const gate = vi.hoisted(() => ({ open: () => undefined as void, promise: Promise.resolve() }))
vi.mock('../render/assets', async (original) => ({ ...(await original<typeof import('../render/assets')>()), fontsLoaded: () => gate.promise }))

let bench: Bench | null = null
afterEach(() => {
  bench?.close()
  bench = null
})

describe('changing the format in the design', () => {
  it('adapts once more when something landed meanwhile', async () => {
    gate.promise = new Promise((done) => (gate.open = done))
    const adapting: Array<{ call: Call; answer: () => void }> = []
    bench = await openBench({
      answer: (call) => {
        if (!call.url.endsWith('/adapt')) return undefined
        const sent = (call.body as { document: DesignDocument }).document
        return new Promise((done) => adapting.push({ call, answer: () => done(json({ document: { ...sent, format: { key: 'custom', width: 500, height: 500, unit: 'px' } } })) }))
      },
    })
    // A text combination waits for its fonts.
    await bench.click('tool-text')
    await bench.click('combo-summer')
    // The format changes in the design.
    await bench.click('bar-reformat')
    await bench.click('popular-instagram-story')
    await bench.click('format-in-design')
    expect(adapting).toHaveLength(1)
    // The combination lands while the server adapts.
    await act(async () => gate.open())
    await bench.wait()
    await act(async () => adapting[0].answer())
    await bench.wait()
    // Asked once more, with the combination.
    expect(adapting).toHaveLength(2)
    expect(JSON.stringify(adapting[1].call.body)).toContain('SOMMERFEST')
    await act(async () => adapting[1].answer())
    await bench.wait(1200)
    const last = bench.calls.filter((call) => call.url.endsWith('/document')).at(-1)
    const doc = (last?.body as { document: DesignDocument }).document
    expect(doc.format.width).toBe(500)
    expect(JSON.stringify(doc)).toContain('SOMMERFEST')
  })
})
