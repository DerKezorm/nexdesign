import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { DesignDocument } from '../model'
import { KeptChanges, rescueChoice, type Kept, type Shelf } from './rescue'
import { Saver } from './saver'

const make = (name: string) => ({ schema: 1, format: { key: 'custom', width: 100, height: 100, unit: 'px' }, pages: [{ id: 'p1', name, background: '#fff', elements: [] }] }) as unknown as DesignDocument

function mapShelf(): Shelf & { items: Map<string, Kept> } {
  const items = new Map<string, Kept>()
  return {
    items,
    get: async (key) => items.get(key) ?? null,
    put: async (key, kept) => void items.set(key, kept),
    delete: async (key) => void items.delete(key),
  }
}

type Answer = { status: number; body: unknown }

/** A server whose answers the test hands out one by one. */
function server() {
  const waiting: Array<(answer: Answer) => void> = []
  const bodies: Array<{ document: DesignDocument }> = []
  const fetcher = (_url: string, init: RequestInit = {}) => {
    bodies.push(JSON.parse(String(init.body)))
    return new Promise<Response>((resolve) => waiting.push((answer) => resolve(new Response(JSON.stringify(answer.body), { status: answer.status, headers: { 'Content-Type': 'application/json' } }))))
  }
  return { fetcher, bodies, answer: (answer: Answer) => waiting.shift()!(answer) }
}

describe('changes that wait for the server', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('are kept in the browser until the server has them', async () => {
    const shelf = mapShelf()
    const fake = server()
    vi.stubGlobal('fetch', fake.fetcher)
    const saver = new Saver('d1', 'wb-1', 3, undefined, new KeptChanges('a:d1', shelf))
    saver.change(make('one'))
    await vi.advanceTimersByTimeAsync(500)
    expect(shelf.items.get('a:d1')?.doc.pages[0].name).toBe('one')
    expect(shelf.items.get('a:d1')?.base).toBe(3)
    // On its way, another change comes.
    await vi.advanceTimersByTimeAsync(300)
    saver.change(make('two'))
    fake.answer({ status: 200, body: { revision: 4 } })
    await vi.advanceTimersByTimeAsync(500)
    // What is still waiting now rests on the new revision.
    expect(shelf.items.get('a:d1')?.base).toBe(4)
    expect(shelf.items.get('a:d1')?.doc.pages[0].name).toBe('two')
    fake.answer({ status: 200, body: { revision: 5 } })
    await vi.advanceTimersByTimeAsync(1)
    expect(saver.pending()).toBe(0)
    expect(shelf.items.has('a:d1')).toBe(false)
    saver.dispose()
  })

  it('go out as soon as the window is out of sight', async () => {
    const fake = server()
    vi.stubGlobal('fetch', fake.fetcher)
    const shelf = mapShelf()
    const saver = new Saver('d1', 'wb-1', 3, undefined, new KeptChanges('a:d1', shelf))
    saver.change(make('one'))
    saver.hidden()
    await vi.advanceTimersByTimeAsync(1)
    expect(fake.bodies).toHaveLength(1)
    expect(shelf.items.get('a:d1')?.doc.pages[0].name).toBe('one')
    saver.dispose()
  })

  it('go into the copy with what was changed while the refused save was on its way', async () => {
    const fake = server()
    vi.stubGlobal('fetch', fake.fetcher)
    const lost: string[] = []
    const saver = new Saver('d1', 'wb-1', 3, (doc) => lost.push(doc.pages[0].name))
    saver.change(make('one'))
    await vi.advanceTimersByTimeAsync(800)
    saver.change(make('two'))
    fake.answer({ status: 409, body: { detail: { code: 'design_changed', name: 'Anna' } } })
    await vi.advanceTimersByTimeAsync(1)
    expect(lost).toEqual(['two'])
    saver.dispose()
  })
})

describe('kept changes at the next opening', () => {
  const kept = (name: string, base: number): Kept => ({ doc: make(name), base, at: 0 })

  it('are offered into the design when nobody changed it, as a copy otherwise, not at all when the server has them', () => {
    expect(rescueChoice(null, { document: make('a'), revision: 3 }, true)).toBe('none')
    expect(rescueChoice(kept('a', 2), { document: make('a'), revision: 3 }, true)).toBe('none')
    expect(rescueChoice(kept('b', 3), { document: make('a'), revision: 3 }, true)).toBe('take')
    expect(rescueChoice(kept('b', 2), { document: make('a'), revision: 3 }, true)).toBe('copy')
    // Somebody else edits now: never into the design.
    expect(rescueChoice(kept('b', 3), { document: make('a'), revision: 3 }, false)).toBe('copy')
  })

  it('are the same document whatever the order of its fields', () => {
    const doc = make('a')
    const reordered = JSON.parse(JSON.stringify({ pages: doc.pages, format: doc.format, schema: 1 })) as DesignDocument
    expect(rescueChoice({ doc: reordered, base: 1, at: 0 }, { document: doc, revision: 3 }, true)).toBe('none')
  })
})
