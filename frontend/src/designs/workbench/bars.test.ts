// Context bar, floating bar and the element menu: the parts that work without a screen.
import { describe, expect, it } from 'vitest'

import type { Element } from '../model'
import { listKind, listMarks, nextList, normalize, sameList, SIZE_MAX, SIZE_MIN, textOf } from '../render/text'
import { floatPlace, stepSize } from './Bars'
import * as ops from './ops'
import { selectionScale } from './selectionPicture'

const text = (id: string, more: Partial<Element> = {}): Element => ({ id, type: 'text', name: id, x: 0, y: 0, width: 100, height: 20, rotation: 0, opacity: 1, ...more })
const box = (id: string, more: Partial<Element> = {}): Element => ({ id, type: 'shape', name: id, x: 0, y: 0, width: 10, height: 10, rotation: 0, opacity: 1, ...more })

describe('stepSize', () => {
  it('takes small steps for small text and larger ones for large text', () => {
    expect(stepSize(12, 1)).toBe(13)
    expect(stepSize(12, -1)).toBe(11)
    expect(stepSize(30, 1)).toBe(32)
    expect(stepSize(100, -1)).toBe(96)
    expect(stepSize(300, 1)).toBe(310)
  })

  it('stays within the sizes a text may have', () => {
    expect(stepSize(SIZE_MIN, -1)).toBe(SIZE_MIN)
    expect(stepSize(SIZE_MAX, 1)).toBe(SIZE_MAX)
  })
})

describe('floatPlace', () => {
  const room = { width: 800, height: 600 }

  it('sits centred above the chosen element', () => {
    const place = floatPlace({ left: 300, top: 200, right: 500, bottom: 300 }, room, 200)
    expect(place.below).toBe(false)
    expect(place.left).toBe(300)
    expect(place.top).toBeLessThan(200)
  })

  it('goes beside the page, at the height of the element, when there is no room above', () => {
    // A photo across the top of a page in the middle of the surface: below it would lie on the headline.
    const page = { left: 250, top: 10, right: 550, bottom: 590 }
    const place = floatPlace({ left: 250, top: 10, right: 550, bottom: 200 }, room, 200, page)
    expect(place).toEqual({ left: 550 + 16, top: 10, below: false, side: 'right' })
  })

  it('takes the left margin when the right one is too narrow', () => {
    const page = { left: 300, top: 10, right: 700, bottom: 590 }
    const place = floatPlace({ left: 300, top: 10, right: 700, bottom: 200 }, room, 200, page)
    expect(place).toEqual({ left: 300 - 16 - 200, top: 10, below: false, side: 'left' })
  })

  it('leaves the rulers free along the top and the left', () => {
    // The left margin is wide enough only when the ruler is not counted.
    const page = { left: 240, top: 10, right: 700, bottom: 590 }
    const box = { left: 240, top: 10, right: 700, bottom: 200 }
    expect(floatPlace(box, room, 200, page).side).toBe('left')
    const ruled = floatPlace(box, room, 200, page, 20)
    expect(ruled.side).toBeUndefined()
    expect(ruled.left).toBeGreaterThanOrEqual(28)
    // Above an element near the top: not on the top ruler.
    const near = floatPlace({ left: 300, top: 80, right: 500, bottom: 200 }, room, 200, undefined, 20)
    expect(near.top).toBeGreaterThanOrEqual(28)
  })

  it('never stands on the chosen element beside it: a small element keeps out of the whole page', () => {
    const page = { left: 250, top: 10, right: 550, bottom: 590 }
    const place = floatPlace({ left: 300, top: 20, right: 340, bottom: 60 }, room, 200, page)
    expect(place.left).toBeGreaterThanOrEqual(550)
  })

  it('goes below when there is no room above nor at the sides, past the rotation handle', () => {
    const place = floatPlace({ left: 100, top: 10, right: 700, bottom: 100 }, room, 200, { left: 50, top: 0, right: 750, bottom: 600 })
    expect(place.below).toBe(true)
    expect(place.top).toBeGreaterThan(100 + 12)
  })

  it('stays inside the surface at the sides', () => {
    expect(floatPlace({ left: -50, top: 200, right: 20, bottom: 300 }, room, 200).left).toBe(8)
    expect(floatPlace({ left: 780, top: 200, right: 900, bottom: 300 }, room, 200).left).toBe(800 - 200 - 8)
  })

  it('goes inside at the top when the element fills the whole surface', () => {
    const place = floatPlace({ left: 0, top: 0, right: 800, bottom: 600 }, room, 200)
    expect(place).toEqual({ left: 300, top: 8, below: false })
  })
})

describe('texts in groups', () => {
  const group: Element = { ...box('g', { type: 'group' }), children: [text('a'), box('r'), text('b', { locked: true }), { ...box('h', { type: 'group' }), children: [text('c')] }] }

  it('finds every text, also deep inside groups', () => {
    expect(ops.textsIn([group, text('d'), box('s')]).map((element) => element.id)).toEqual(['a', 'b', 'c', 'd'])
  })

  it('changes the texts of a chosen group, leaves locked ones and other kinds alone', () => {
    const changed = ops.patchTexts([group, text('d')], ['g'], (element) => ({ ...element, name: 'x' }))
    const names = ops.textsIn(changed).map((element) => `${element.id}:${element.name}`)
    expect(names).toEqual(['a:x', 'b:b', 'c:x', 'd:d'])
    expect(changed[0].children?.[1].name).toBe('r')
  })

  it('leaves a locked group as it is', () => {
    const locked = { ...group, locked: true }
    expect(ops.patchTexts([locked], ['g'], (element) => ({ ...element, name: 'x' }))[0]).toBe(locked)
  })
})

describe('selectionScale', () => {
  it('doubles small selections', () => {
    expect(selectionScale(500, 400)).toBe(2)
  })

  it('stays below what a browser can draw', () => {
    const scale = selectionScale(20_000, 20_000)
    expect(20_000 * scale * 20_000 * scale).toBeLessThanOrEqual(40_000_000 + 1)
  })
})

describe('numbered lists', () => {
  const p = (list?: 'bullet' | 'number') => ({ runs: [{ text: 'x' }], ...(list ? { list: true } : {}), ...(list === 'number' ? { numbered: true } : {}) })

  it('counts the numbered paragraphs in a row and starts again after others', () => {
    expect(listMarks([p('number'), p('number'), p(), p('number'), p('bullet'), p('number')])).toEqual(['1.', '2.', null, '1.', '•', '1.'])
  })

  it('goes round like the list button: none, points, numbers, none; mixed becomes points', () => {
    expect(nextList([null, null])).toBe('bullet')
    expect(nextList(['bullet', 'bullet'])).toBe('number')
    expect(nextList(['number'])).toBe(null)
    expect(nextList(['number', 'bullet'])).toBe('bullet')
  })

  it('keeps the numbers when a text is read and tidied', () => {
    const fields = textOf({ ...text('t'), paragraphs: [p('number'), p('bullet')] } as Element)
    expect(fields.paragraphs.map(listKind)).toEqual(['number', 'bullet'])
    expect(normalize(fields.paragraphs).map(listKind)).toEqual(['number', 'bullet'])
    expect(sameList(['number', 'number'])).toBe('number')
    expect(sameList(['number', 'bullet'])).toBe(null)
  })
})

describe('overlapping layers', () => {
  it('keeps the chosen ones and what touches them', () => {
    const all = [box('far', { x: 100, y: 100 }), box('a', { x: 0, y: 0 }), box('touch', { x: 5, y: 5 }), box('edge', { x: 10, y: 0 })]
    expect([...ops.overlapping(all, ['a'])].sort()).toEqual(['a', 'touch'])
  })
})
