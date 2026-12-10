// A download says what did not come (images, fonts) instead of quietly leaving it out; the surface does not ask for a
// broken image again with every drawing.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Element, Page } from '../model'
import { fontWorks, IMAGE_IN_USE_MS, IMAGE_RETRY_MS, IMAGES_KEPT, imageLoaded, imageNow } from '../render/assets'
import { missingOf } from './render'

/** Images that load or fail as the test says: ``broken`` ids fail. */
const asked: string[] = []
let broken = new Set<string>()
class FakeImage {
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  decoding = ''
  crossOrigin = ''
  referrerPolicy = ''
  width = 10
  height = 10
  set src(url: string) {
    asked.push(url)
    const id = decodeURIComponent(url.split('/')[3] ?? '')
    queueMicrotask(() => (broken.has(id) ? this.onerror?.() : this.onload?.()))
  }
}

const element = (id: string, more: Partial<Element>): Element => ({ id, type: 'image', name: id, x: 0, y: 0, width: 50, height: 50, rotation: 0, opacity: 1, ...more })
const size = { width: 500, height: 500 }

beforeEach(() => {
  asked.length = 0
  broken = new Set()
  vi.stubGlobal('Image', FakeImage)
  vi.stubGlobal('fetch', async (url: string) => {
    const family = new URL(url, 'http://x').searchParams.get('family')
    if (family === 'Gone Sans') return new Response('{}', { status: 503 })
    return new Response(JSON.stringify({ faces: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('what a download misses', () => {
  it('names the page, the image and the font that did not come', async () => {
    broken = new Set(['lost-1'])
    const text: Element = {
      id: 't1',
      type: 'text',
      name: 'Titel',
      x: 0,
      y: 0,
      width: 100,
      height: 40,
      rotation: 0,
      opacity: 1,
      paragraphs: [{ runs: [{ text: 'Hallo' }] }],
      style: { font: 'Gone Sans', size: 20, color: '#000000' },
    }
    const pages: Page[] = [
      { id: 'p1', name: '', background: '#fff', elements: [element('ok', { image: 'fine-1', name: 'Wiese.jpg' })] },
      { id: 'p2', name: '', background: '#fff', elements: [element('bad', { image: 'lost-1', name: 'Strand.jpg' }), text] },
    ]
    const missing = await missingOf(pages, [1, 3], size)
    expect(missing).toEqual([
      { page: 3, kind: 'font', name: 'Gone Sans' },
      { page: 3, kind: 'image', name: 'Strand.jpg' },
    ])
  })

  it('finds nothing when everything comes', async () => {
    const pages: Page[] = [{ id: 'p1', name: '', background: '#fff', elements: [element('ok', { image: 'fine-2' })] }]
    expect(await missingOf(pages, [1], size)).toEqual([])
  })
})

describe('images that do not come', () => {
  it('are not asked for again with every drawing, only after a while or by the download', async () => {
    broken = new Set(['lost-2'])
    expect(imageNow('lost-2', 'display')).toBeNull()
    await Promise.resolve()
    await Promise.resolve()
    for (let draw = 0; draw < 20; draw++) imageNow('lost-2', 'display')
    expect(asked.filter((url) => url.includes('lost-2'))).toHaveLength(1)
    // The download asks once more.
    await imageLoaded('lost-2', 'display')
    expect(asked.filter((url) => url.includes('lost-2'))).toHaveLength(2)
    // The surface after a while too.
    vi.useFakeTimers({ now: Date.now() + IMAGE_RETRY_MS + 1, toFake: ['Date'] })
    imageNow('lost-2', 'display')
    expect(asked.filter((url) => url.includes('lost-2'))).toHaveLength(3)
  })

  it('stay in memory up to a limit; the oldest go once they are not drawn any more', async () => {
    let now = Date.now()
    vi.useFakeTimers({ now, toFake: ['Date'] })
    for (let n = 0; n < IMAGES_KEPT + 50; n++) await imageLoaded(`many-${n}`, 'thumb')
    now += IMAGE_IN_USE_MS + 1
    vi.setSystemTime(now)
    // Another image comes in: room is made.
    await imageLoaded('one-more', 'thumb')
    asked.length = 0
    // The newest are still there, the oldest come again.
    imageNow(`many-${IMAGES_KEPT + 49}`, 'thumb')
    expect(asked).toHaveLength(0)
    imageNow('many-0', 'thumb')
    expect(asked).toHaveLength(1)
  })

  it('stay while they are drawn, however many there are', async () => {
    vi.useFakeTimers({ now: Date.now(), toFake: ['Date'] })
    // One picture with more images than the memory holds.
    for (let n = 0; n < IMAGES_KEPT + 50; n++) await imageLoaded(`wall-${n}`, 'thumb')
    asked.length = 0
    for (let n = 0; n < IMAGES_KEPT + 50; n++) imageNow(`wall-${n}`, 'thumb')
    expect(asked).toHaveLength(0)
  })

  it('that failed are not asked for again when room is made', async () => {
    let now = Date.now()
    vi.useFakeTimers({ now, toFake: ['Date'] })
    broken = new Set(['lost-3'])
    await imageLoaded('lost-3', 'display')
    now += IMAGE_IN_USE_MS + 1
    vi.setSystemTime(now)
    for (let n = 0; n < IMAGES_KEPT + 50; n++) await imageLoaded(`room-${n}`, 'thumb')
    asked.length = 0
    imageNow('lost-3', 'display')
    expect(asked).toHaveLength(0)
  })
})

describe('a font whose ranges hold no letter of the text', () => {
  afterEach(() => {
    delete (document as { fonts?: unknown }).fonts
  })

  /** The browser's fonts: loading for a text finds nothing (no letter in any range); a face loads or fails as said. */
  function fonts(faces: { family: string; loads: boolean }[]) {
    const list = faces.map((one) => ({ family: one.family, load: () => (one.loads ? Promise.resolve() : Promise.reject(new Error('gone'))) }))
    Object.defineProperty(document, 'fonts', { configurable: true, value: Object.assign(list, { load: async () => [] }) })
  }

  it('counts as there when one of its faces comes, as for a text of emoji alone', async () => {
    fonts([{ family: 'Emoji Free', loads: true }])
    expect(await fontWorks({ family: 'Emoji Free', bold: false, italic: false, text: '🎉🎈' })).toBe(true)
  })

  it('counts as missing when none of its faces comes', async () => {
    fonts([{ family: 'Broken Sans', loads: false }])
    expect(await fontWorks({ family: 'Broken Sans', bold: false, italic: false, text: '🎉' })).toBe(false)
  })
})
