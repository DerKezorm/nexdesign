/**
 * Changes kept in the browser whose base is older than the server only because this window's own save landed after
 * all are not offered as a copy: the same content goes quietly, changes made on top of the landed state are taken
 * into the design. A state of anybody else still makes a copy.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { XhrOverFetch } from '../../api/xhrOverFetch'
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
    list: async (prefix) => [...items].filter(([key]) => key.startsWith(prefix)).map(([key, kept]) => ({ key, kept })),
  }
}

describe('kept changes after a save of this window landed unheard', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  /** The window saves "one" on revision 3; it lands as 4 but the answer is lost. Then "two", and the window goes. */
  async function leftBehind(): Promise<Kept> {
    const shelf = mapShelf()
    // The first save lands on the server, but no answer comes back; neither does one for the last.
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch')
    })
    vi.stubGlobal('XMLHttpRequest', XhrOverFetch)
    const saver = new Saver('d1', 'wb-1', 3, undefined, new KeptChanges('a:d1:wb-1', shelf))
    saver.change(make('one'))
    await vi.advanceTimersByTimeAsync(800)
    saver.change(make('two'))
    await vi.advanceTimersByTimeAsync(100)
    await saver.dispose()
    await vi.advanceTimersByTimeAsync(10)
    const kept = shelf.items.get('a:d1:wb-1')!
    expect(kept.doc.pages[0].name).toBe('two')
    expect(kept.base).toBe(3)
    return kept
  }

  it('are taken into the design when the server holds a state this window sent', async () => {
    const kept = await leftBehind()
    expect(rescueChoice(kept, { document: make('one'), revision: 4 })).toBe('take')
  })

  it('go quietly when the server holds the same content', async () => {
    const kept = await leftBehind()
    expect(rescueChoice(kept, { document: make('two'), revision: 4 })).toBe('none')
  })

  it('stay a copy when the server holds a state of somebody else', async () => {
    const kept = await leftBehind()
    expect(rescueChoice(kept, { document: make('von Ana'), revision: 4 })).toBe('copy')
  })

  it('forget what was sent once a save is heard: a later state of somebody else makes a copy', async () => {
    const shelf = mapShelf()
    let answered = false
    vi.stubGlobal('fetch', async () => {
      if (!answered) {
        answered = true
        // The answer comes while "two" is already waiting.
        await new Promise((done) => setTimeout(done, 300))
        return new Response(JSON.stringify({ revision: 4, updated_at: '', pages: 1, source: '' }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      }
      throw new TypeError('Failed to fetch')
    })
    vi.stubGlobal('XMLHttpRequest', XhrOverFetch)
    const saver = new Saver('d1', 'wb-1', 3, undefined, new KeptChanges('a:d1:wb-1', shelf))
    saver.change(make('one'))
    await vi.advanceTimersByTimeAsync(800)
    saver.change(make('two'))
    await vi.advanceTimersByTimeAsync(400)
    expect(saver.base()).toBe(4)
    await saver.dispose()
    await vi.advanceTimersByTimeAsync(10)
    const kept = shelf.items.get('a:d1:wb-1')!
    expect(kept.base).toBe(4)
    // Somebody else saved "one" again on top: nothing this window sent on revision 4.
    expect(rescueChoice(kept, { document: make('one'), revision: 5 })).toBe('copy')
  })
})
