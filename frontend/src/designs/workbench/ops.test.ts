// The steps of the workbench without the screen.
import { describe, expect, it } from 'vitest'

import { blankPage, boundsOf, MAX_PAGES, normalizeRotation, parseNumber, type DesignDocument, type Element } from '../model'
import * as ops from './ops'

const box = (id: string, x: number, y: number, more: Partial<Element> = {}): Element => ({ id, type: 'shape', name: id, x, y, width: 10, height: 10, rotation: 0, opacity: 1, ...more })

describe('numbers as people type them', () => {
  it.each([
    ['12,5', 12.5],
    ['12.5', 12.5],
    ['90°', 90],
    ['-90', -90],
    ['150 %', 150],
    ['0', 0],
    ['abc', null],
    ['', null],
  ])('%s', (typed, value) => expect(parseNumber(typed)).toBe(value))

  it('turns −90 into 270', () => expect(normalizeRotation(-90)).toBe(270))
})

describe('layers', () => {
  const list = [box('a', 0, 0), box('b', 0, 0), box('c', 0, 0)]

  it('moves one step to the front and back, the order among chosen ones stays', () => {
    expect(ops.reorder(list, ['a'], 'forward').map((e) => e.id)).toEqual(['b', 'a', 'c'])
    expect(ops.reorder(list, ['c'], 'backward').map((e) => e.id)).toEqual(['a', 'c', 'b'])
    expect(ops.reorder(list, ['a', 'b'], 'forward').map((e) => e.id)).toEqual(['c', 'a', 'b'])
  })

  it('names the layer from the front', () => expect(ops.layerOf(list, 'c')).toEqual({ n: 1, m: 3 }))

  it('leaves locked elements where they are and keeps them from going', () => {
    const locked = [box('a', 0, 0, { locked: true }), box('b', 0, 0)]
    expect(ops.moveBy(locked, ['a', 'b'], 5, 5).map((e) => e.x)).toEqual([0, 5])
    expect(ops.remove(locked, ['a', 'b']).map((e) => e.id)).toEqual(['a'])
  })
})

describe('groups', () => {
  it('groups at the place of the front one and frees the children where they were', () => {
    const list = [box('a', 10, 10), box('x', 0, 0), box('b', 40, 30)]
    const grouped = ops.group(list, ['a', 'b'])
    expect(grouped.elements.map((e) => e.type)).toEqual(['shape', 'group'])
    const made = grouped.elements[1]
    expect([made.x, made.y, made.width, made.height]).toEqual([10, 10, 40, 30])
    const freed = ops.ungroup(grouped.elements, made.id)
    expect(freed.elements.map((e) => [e.id, e.x, e.y])).toEqual([
      ['x', 0, 0],
      ['a', 10, 10],
      ['b', 40, 30],
    ])
  })

  it('keeps the children on the page when the group was turned', () => {
    const grouped = ops.group([box('a', 0, 0), box('b', 30, 0)], ['a', 'b'])
    const turned = grouped.elements.map((e) => ({ ...e, rotation: 180 }))
    const freed = ops.ungroup(turned, grouped.id!).elements
    // Turned half round the centre (20, 5): a goes right, b left, both turned with it.
    expect(freed.map((e) => [Math.round(e.x) + 0, Math.round(e.y) + 0, e.rotation])).toEqual([
      [30, 0, 180],
      [0, 0, 180],
    ])
  })
})

describe('align', () => {
  const page = { width: 100, height: 200 }

  it('puts one element against the page', () => {
    expect(ops.align([box('a', 30, 30)], ['a'], 'right', page)[0].x).toBe(90)
    expect(ops.align([box('a', 30, 30)], ['a'], 'middle', page)[0].y).toBe(95)
  })

  it('lines several up against each other', () => {
    const moved = ops.align([box('a', 30, 30), box('b', 60, 80)], ['a', 'b'], 'left', page)
    expect(moved.map((e) => e.x)).toEqual([30, 30])
  })

  it('uses the turned box', () => {
    const turned = box('a', 30, 30, { width: 40, height: 10, rotation: 90 })
    const moved = ops.align([turned], ['a'], 'top', page)[0]
    expect(boundsOf(moved).y).toBeCloseTo(0)
  })
})

describe('copies', () => {
  it('duplicates a little apart, unlocked, in front', () => {
    const result = ops.duplicate([box('a', 10, 10, { locked: true }), box('b', 0, 0)], ['a'], 5)
    const copy = result.elements[2]
    expect([copy.x, copy.y, copy.locked, copy.id === 'a']).toEqual([15, 15, false, false])
    expect(result.ids).toEqual([copy.id])
  })
})

describe('pages', () => {
  const doc = (count: number): DesignDocument => ({
    schema: 1,
    format: { key: 'flyer-a5', width: 148, height: 210, unit: 'mm' },
    pages: Array.from({ length: count }, () => blankPage()),
  })

  it('adds behind the chosen page and copies right behind it', () => {
    const start = doc(2)
    const added = ops.addPage(start, 0)
    expect(added.index).toBe(1)
    expect(added.doc.pages[2].id).toBe(start.pages[1].id)
    const copied = ops.duplicatePage(start, 0)
    expect(copied.doc.pages.length).toBe(3)
    expect(copied.doc.pages[1].id).not.toBe(start.pages[0].id)
  })

  it('keeps the last page and stops at 100', () => {
    expect(ops.deletePage(doc(1), 0).doc.pages.length).toBe(1)
    expect(ops.addPage(doc(MAX_PAGES), 0).doc.pages.length).toBe(MAX_PAGES)
    expect(ops.duplicatePage(doc(MAX_PAGES), 0).doc.pages.length).toBe(MAX_PAGES)
  })

  it('names a page by number and name', () => {
    const page = { ...blankPage(), name: 'Vorderseite' }
    expect(ops.pageLabel(page, 0)).toBe('1 · Vorderseite')
    expect(ops.pageLabel({ ...page, name: '' }, 1)).toBe('2')
  })
})
