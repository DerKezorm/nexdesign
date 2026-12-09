// Photos, shadows and layout without the screen: the pixel work of "Foto bearbeiten", shadows read from documents, layers all the
// way, equal gaps, tidying up, an image as background, page numbers and notes.
import { describe, expect, it } from 'vitest'

import de from '../../i18n/de.json'
import en from '../../i18n/en.json'
import { blankPage, boundsOf, type DesignDocument, type Element } from '../model'
import { cleanShadow, lookOf, shadowMargin, shadowOf } from '../render/draw'
import { apply, blurred, effective, FILTERS, LOOK_FILTERS, PLAIN, process, type ImageLook } from '../render/filters'
import { normalize, plainText, splitField, textOf } from '../render/text'
import * as ops from './ops'

const box = (id: string, x: number, y: number, more: Partial<Element> = {}): Element => ({ id, type: 'shape', name: id, x, y, width: 10, height: 10, rotation: 0, opacity: 1, ...more })

/** A tiny picture of one colour. */
function pixels(width: number, height: number, rgb: [number, number, number]): { data: Uint8ClampedArray; width: number; height: number } {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < data.length; i += 4) data.set([...rgb, 255], i)
  return { data, width, height }
}

const look = (more: Partial<ImageLook>): ImageLook => ({ ...PLAIN, ...more, adjust: { ...PLAIN.adjust, ...(more.adjust ?? {}) } })

describe('Foto bearbeiten: the colour work', () => {
  it('leaves the pixels alone without a look', () => {
    const image = pixels(3, 3, [120, 80, 40])
    process(image, PLAIN)
    expect([...image.data.slice(0, 4)]).toEqual([120, 80, 40, 255])
  })

  it('warms with a higher temperature and cools with a lower one', () => {
    const warm = new Uint8ClampedArray([100, 100, 100, 255])
    apply(warm, look({ adjust: { ...PLAIN.adjust, temperature: 60 } }))
    expect(warm[0]).toBeGreaterThan(warm[2])
    const cool = new Uint8ClampedArray([100, 100, 100, 255])
    apply(cool, look({ adjust: { ...PLAIN.adjust, temperature: -60 } }))
    expect(cool[2]).toBeGreaterThan(cool[0])
  })

  it('tints towards magenta and green', () => {
    const magenta = new Uint8ClampedArray([100, 100, 100, 255])
    apply(magenta, look({ adjust: { ...PLAIN.adjust, tint: 80 } }))
    expect(magenta[1]).toBeLessThan(magenta[0])
    const green = new Uint8ClampedArray([100, 100, 100, 255])
    apply(green, look({ adjust: { ...PLAIN.adjust, tint: -80 } }))
    expect(green[1]).toBeGreaterThan(green[0])
  })

  it('lifts the shadows more than the light parts, and the highlights more than the dark ones', () => {
    const dark = new Uint8ClampedArray([30, 30, 30, 255, 230, 230, 230, 255])
    apply(dark, look({ adjust: { ...PLAIN.adjust, shadows: 80 } }))
    expect(dark[0] - 30).toBeGreaterThan(dark[4] - 230)
    const light = new Uint8ClampedArray([30, 30, 30, 255, 200, 200, 200, 255])
    apply(light, look({ adjust: { ...PLAIN.adjust, highlights: -80 } }))
    expect(200 - light[4]).toBeGreaterThan(30 - light[0])
  })

  it('gives dull colours more vibrance than strong ones', () => {
    const data = new Uint8ClampedArray([140, 120, 110, 255, 250, 20, 20, 255])
    apply(data, look({ adjust: { ...PLAIN.adjust, vibrance: 100 } }))
    const spread = (i: number) => Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2])
    // The dull one grows by more than half again; the strong one cannot grow much.
    expect(spread(0)).toBeGreaterThan(30 * 1.5)
    expect(spread(4)).toBeGreaterThanOrEqual(230)
  })

  it('works a filter at its strength: none at 0, the whole at 100', () => {
    const at = (strength: number) => {
      const data = new Uint8ClampedArray([120, 120, 120, 255])
      apply(data, look({ filter: 'night', strength }))
      return [...data]
    }
    expect(at(0)).toEqual([120, 120, 120, 255])
    const half = at(50)
    const whole = at(100)
    expect(Math.abs(whole[2] - 120)).toBeGreaterThan(Math.abs(half[2] - 120))
    expect(effective(look({ filter: 'night', strength: 50 })).brightness).toBe(-6)
  })

  it('keeps the old filters as they were for old documents', () => {
    const data = new Uint8ClampedArray([100, 100, 100, 255])
    apply(data, look({ filter: 'warm' }))
    expect([...data]).toEqual([116, 102, 88, 255])
    expect(lookOf({ ...box('i', 0, 0), type: 'image', filter: 'cool' }).filter).toBe('cool')
    expect(lookOf({ ...box('i', 0, 0), type: 'image', filter: 'nonsense' }).filter).toBe('original')
    expect(lookOf({ ...box('i', 0, 0), type: 'image' }).strength).toBe(100)
  })

  it('has twelve and more own looks, each with a name in both languages', () => {
    expect(LOOK_FILTERS.length).toBeGreaterThanOrEqual(12)
    expect(FILTERS).toEqual(expect.arrayContaining(['original', 'warm', 'cool', 'bw']))
    for (const name of LOOK_FILTERS) {
      expect((de.edit.filters as Record<string, string>)[name]).toBeTruthy()
      expect((en.edit.filters as Record<string, string>)[name]).toBeTruthy()
    }
  })

  it('maps dark and light onto the two colours of a duotone', () => {
    const image = { data: new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]), width: 2, height: 1 }
    process(image, look({ duotone: { dark: '#102030', light: '#f0e0d0' } }))
    expect([...image.data]).toEqual([0x10, 0x20, 0x30, 255, 0xf0, 0xe0, 0xd0, 255])
  })

  it('reads adjustments and duotones defensively', () => {
    const read = lookOf({ ...box('i', 0, 0), type: 'image', adjust: { temperature: 500, blur: -20, vignette: 'x' }, duotone: { dark: 'red', light: '#ABCDEF' } })
    expect(read.adjust.temperature).toBe(100)
    expect(read.adjust.blur).toBe(0)
    expect(read.adjust.vignette).toBe(0)
    expect(read.duotone).toEqual({ dark: '#14141a', light: '#abcdef' })
  })
})

describe('Foto bearbeiten: the structure', () => {
  it('blurs an edge and keeps a plain area plain', () => {
    const plain = pixels(8, 8, [90, 90, 90])
    expect([...blurred(plain.data, 8, 8, 4).slice(0, 4)]).toEqual([90, 90, 90, 255])
    const edge = pixels(8, 1, [0, 0, 0])
    for (let x = 4; x < 8; x++) edge.data.set([255, 255, 255, 255], x * 4)
    process(edge, look({ adjust: { ...PLAIN.adjust, blur: 100 } }))
    expect(edge.data[3 * 4]).toBeGreaterThan(0)
    expect(edge.data[4 * 4]).toBeLessThan(255)
  })

  it('sharpens an edge: more contrast right beside it', () => {
    const edge = pixels(16, 1, [80, 80, 80])
    for (let x = 8; x < 16; x++) edge.data.set([170, 170, 170, 255], x * 4)
    process(edge, look({ adjust: { ...PLAIN.adjust, sharpness: 100 } }))
    expect(edge.data[7 * 4]).toBeLessThan(80)
    expect(edge.data[8 * 4]).toBeGreaterThan(170)
  })

  it('darkens the corners with a vignette and leaves the middle', () => {
    const image = pixels(9, 9, [200, 200, 200])
    process(image, look({ adjust: { ...PLAIN.adjust, vignette: 100 } }))
    expect(image.data[0]).toBeLessThan(120)
    expect(image.data[(4 * 9 + 4) * 4]).toBe(200)
  })
})

describe('Schatten', () => {
  it('reads a shadow defensively: unknown is none, numbers in bounds, a glow has no distance', () => {
    expect(cleanShadow(null)).toBeNull()
    expect(cleanShadow({ kind: 'inner' })).toBeNull()
    expect(cleanShadow({ kind: 'drop', color: 'javascript:x', blur: 9999, distance: -5, angle: -90, opacity: 3 })).toEqual({ kind: 'drop', color: '#000000', blur: 500, distance: 0, angle: 270, opacity: 1 })
    expect(cleanShadow({ kind: 'glow', distance: 40 })?.distance).toBe(0)
  })

  it('belongs to every kind but texts, and makes room in pictures of elements', () => {
    const shadow = { kind: 'drop', color: '#000000', blur: 10, distance: 6, angle: 45, opacity: 0.4 }
    expect(shadowOf({ ...box('s', 0, 0), shadow })).not.toBeNull()
    expect(shadowOf({ ...box('t', 0, 0), type: 'text', shadow })).toBeNull()
    expect(shadowOf({ ...box('s', 0, 0), shadow: { ...shadow, opacity: 0 } })).toBeNull()
    expect(shadowMargin({ ...box('s', 0, 0), shadow })).toBe(23)
    expect(shadowMargin(box('s', 0, 0))).toBe(0)
  })
})

describe('Position', () => {
  const list = [box('a', 0, 0), box('b', 0, 0), box('c', 0, 0), box('d', 0, 0)]

  it('brings to the very front and sends to the very back, chosen ones in their order', () => {
    expect(ops.reorder(list, ['a', 'c'], 'front').map((e) => e.id)).toEqual(['b', 'd', 'a', 'c'])
    expect(ops.reorder(list, ['b', 'd'], 'back').map((e) => e.id)).toEqual(['b', 'd', 'a', 'c'])
  })

  it('spreads three and more with equal gaps; the first and the last stay', () => {
    const spread = [box('a', 0, 0), box('b', 18, 5, { width: 30 }), box('c', 100, 9, { width: 20 }), box('d', 60, 0)]
    const out = ops.distribute(spread, ['a', 'b', 'c', 'd'], 'x')
    const boxes = ['a', 'b', 'd', 'c'].map((id) => boundsOf(out.find((e) => e.id === id)!))
    const gaps = boxes.slice(1).map((b, i) => b.x - (boxes[i].x + boxes[i].width))
    for (const gap of gaps) expect(gap).toBeCloseTo(gaps[0], 6)
    expect(boxes[0].x).toBe(0)
    expect(boxes[3].x).toBe(100)
    // Only along the axis.
    expect(out.find((e) => e.id === 'b')!.y).toBe(5)
    expect(ops.distribute(spread, ['a', 'b'], 'x')).toBe(spread)
  })

  it('spreads up and down too; locked ones (a background) take no part', () => {
    const spread = [box('bg', 0, 0, { width: 500, height: 500, locked: true }), box('a', 0, 0), box('b', 0, 12), box('c', 0, 90)]
    expect(ops.distribute(spread, ['bg', 'a', 'b', 'c'], 'y').find((e) => e.id === 'b')!.y).toBe(45)
    expect(ops.tidy(spread, ['bg', 'a']).find((e) => e.id === 'a')).toBe(spread[1])
    const free = ops.distribute([box('a', 0, 0), box('b', 0, 12), box('c', 0, 90)], ['a', 'b', 'c'], 'y')
    expect(free.find((e) => e.id === 'b')!.y).toBe(45)
  })

  it('tidies a loose row into one row with one gap, in its order', () => {
    const loose = [box('a', 0, 0), box('b', 14, 3), box('c', 40, -2)]
    const out = ops.tidy(loose, ['a', 'b', 'c'])
    const boxes = out.map(boundsOf)
    expect(new Set(boxes.map((b) => b.y)).size).toBe(1)
    const gaps = boxes.slice(1).map((b, i) => b.x - (boxes[i].x + boxes[i].width))
    expect(gaps[0]).toBeCloseTo(gaps[1], 6)
    expect(gaps[0]).toBeGreaterThan(0)
  })

  it('tidies two rows into a grid of the same columns', () => {
    const loose = [box('a', 0, 0), box('b', 22, 2), box('c', 1, 30), box('d', 25, 27)]
    const out = ops.tidy(loose, ['a', 'b', 'c', 'd'])
    const at = (id: string) => out.find((e) => e.id === id)!
    expect(at('a').x).toBe(at('c').x)
    expect(at('b').x).toBe(at('d').x)
    expect(at('a').y).toBe(at('b').y)
    expect(at('c').y).toBe(at('d').y)
  })
})

describe('Als Hintergrund festlegen', () => {
  const page = { width: 1000, height: 500 }

  it('fills the page without distortion, behind everything, locked; one image stays one image', () => {
    const image: Element = { ...box('i', 300, 100), type: 'image', image: 'img1', width: 200, height: 200, pixels: [800, 800], rotation: 30, shadow: { kind: 'drop' } }
    const made = ops.asBackground([box('a', 0, 0), image], 'i', page)!
    expect(made.elements.map((e) => e.id)).toEqual(['i', 'a'])
    const back = made.elements[0]
    expect([back.x, back.y, back.width, back.height, back.rotation, back.locked]).toEqual([0, 0, 1000, 500, 0, true])
    expect(back.crop).toEqual({ x: 0, y: 0.25, w: 1, h: 0.5 })
    expect(back.shadow).toBeUndefined()
    expect(ops.isBackground(back, page)).toBe(true)
    expect(ops.isBackground({ ...back, locked: false }, page)).toBe(false)
  })

  it('takes the image out of a picture frame, which stays empty', () => {
    const frame: Element = { ...box('f', 10, 10), type: 'frame', shape: 'ellipse', image: 'img2', filter: 'golden', pixels: [400, 800], width: 100, height: 200 }
    const made = ops.asBackground([frame], 'f', page)!
    const [back, left] = made.elements
    expect(back.type).toBe('image')
    expect(back.image).toBe('img2')
    expect(back.filter).toBe('golden')
    expect(left.id).toBe('f')
    expect(left.image).toBeUndefined()
    expect(ops.asBackground([box('s', 0, 0)], 's', page)).toBeNull()
  })

  it('cuts around the middle of the crop it had', () => {
    expect(ops.coverCrop(2, 1, { x: 0.9, y: 0.5 })).toEqual({ x: 0.5, y: 0, w: 0.5, h: 1 })
  })
})

describe('Seitenzahl', () => {
  const doc = (count: number): DesignDocument => ({ schema: 1, format: { key: '', width: 800, height: 600, unit: 'px' }, pages: Array.from({ length: count }, () => blankPage()) })
  const size = { width: 800, height: 600 }

  it('shows the number of its page and the number of pages, also after pages moved', () => {
    const made = ops.addPageNumbers(doc(3), 'all', size, 'von')
    expect(made.ids).toHaveLength(3)
    const texts = (d: DesignDocument) => d.pages.map((p) => plainText(textOf(p.elements[0]).paragraphs))
    expect(texts(made.doc)).toEqual(['1 von 3', '2 von 3', '3 von 3'])
    const moved = ops.numberPages(ops.shiftPage(made.doc, 0, 1).doc)
    expect(texts(moved)).toEqual(['1 von 3', '2 von 3', '3 von 3'])
    const fewer = ops.numberPages(ops.deletePage(moved, 2).doc)
    expect(texts(fewer)).toEqual(['1 von 2', '2 von 2'])
    // Nothing to write: the same document.
    expect(ops.numberPages(fewer)).toBe(fewer)
  })

  it('stands at the same place on every page, once per page, or on one page only', () => {
    const all = ops.addPageNumbers(doc(2), 'all', size, null)
    expect(all.doc.pages[0].elements[0].y).toBe(all.doc.pages[1].elements[0].y)
    expect(ops.addPageNumbers(all.doc, 'all', size, null).ids).toEqual([])
    const one = ops.addPageNumbers(doc(3), 1, size, null)
    expect(one.doc.pages.map((p) => p.elements.length)).toEqual([0, 1, 0])
    expect(plainText(textOf(one.doc.pages[1].elements[0]).paragraphs)).toBe('2')
  })

  it('keeps the number when typing beside it, and becomes text when the number is typed away', () => {
    expect(splitField({ text: 'S. 4 ', field: 'page' })).toEqual([{ text: 'S. ' }, { text: '4', field: 'page' }, { text: ' ' }])
    expect(splitField({ text: 'vier', field: 'page' })).toEqual([{ text: 'vier' }])
    const kept = normalize([{ runs: [{ text: 'Seite ' }, { text: '2', field: 'page' }, { text: '!' }] }])
    expect(kept[0].runs).toEqual([{ text: 'Seite ' }, { text: '2', field: 'page' }, { text: '!' }])
    expect(textOf({ paragraphs: [{ runs: [{ text: '3', field: 'count' }, { text: 'x', field: 'evil' }] }] }).paragraphs[0].runs).toEqual([{ text: '3', field: 'count' }, { text: 'x' }])
  })
})

describe('Notizen', () => {
  it('stay with the page when it is copied', () => {
    const doc: DesignDocument = { schema: 1, format: { key: '', width: 800, height: 600, unit: 'px' }, pages: [{ ...blankPage(), notes: 'Begrüßung' }] }
    expect(ops.duplicatePage(doc, 0).doc.pages[1].notes).toBe('Begrüßung')
  })
})
