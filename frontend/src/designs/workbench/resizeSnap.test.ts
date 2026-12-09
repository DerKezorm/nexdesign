import { describe, expect, it } from 'vitest'

import { snapResize } from '../model'

const PAGE = { width: 1080, height: 1080 }
const START = { x: 100, y: 100, width: 400, height: 200 }

describe('snapping while a handle changes size', () => {
  it('the right edge snaps to the page edge, the left stays', () => {
    const found = snapResize(START, { x: 100, y: 100, width: 976, height: 200 }, 'middle-right', [], PAGE, 6, null)
    expect(found.box).toEqual({ x: 100, y: 100, width: 980, height: 200 })
    expect(found.vertical).toEqual([1080])
  })

  it('the left edge snaps to another box, the right stays', () => {
    const other = { x: 30, y: 600, width: 200, height: 100 }
    const found = snapResize(START, { x: 33, y: 100, width: 467, height: 200 }, 'middle-left', [other], PAGE, 6, null)
    expect(found.box).toEqual({ x: 30, y: 100, width: 470, height: 200 })
    expect(found.vertical).toEqual([30])
  })

  it('the bottom snaps to the middle of the page', () => {
    const found = snapResize(START, { x: 100, y: 100, width: 400, height: 443 }, 'bottom-center', [], PAGE, 6, null)
    expect(found.box.height).toBe(440)
    expect(found.horizontal).toEqual([540])
  })

  it('a corner that keeps the proportions snaps one edge and carries the other', () => {
    // 2:1, dragged at the bottom right: the right edge is 3 px from the page edge.
    const found = snapResize(START, { x: 100, y: 100, width: 977, height: 488.5 }, 'bottom-right', [], PAGE, 6, null)
    expect(found.box).toEqual({ x: 100, y: 100, width: 980, height: 490 })
    // At the top left the bottom right corner stays where it is.
    const turned = snapResize(START, { x: 3, y: -98.5, width: 497, height: 248.5 }, 'top-left', [], PAGE, 6, null)
    expect(turned.box.x).toBe(0)
    expect(turned.box.x + turned.box.width).toBe(500)
    expect(turned.box.width / turned.box.height).toBeCloseTo(2)
  })

  it('a free corner snaps both edges on their own', () => {
    const found = snapResize(START, { x: 100, y: 100, width: 976, height: 857 }, 'bottom-right', [], { width: 1080, height: 1920 }, 6, null)
    expect(found.box).toEqual({ x: 100, y: 100, width: 980, height: 860 })
  })

  it('nothing near: the box stays as dragged, or goes to the grid when it shows', () => {
    const next = { x: 100, y: 100, width: 523, height: 200 }
    expect(snapResize(START, next, 'middle-right', [], PAGE, 6, null).box).toEqual(next)
    const gridded = snapResize(START, next, 'middle-right', [], PAGE, 6, 20)
    expect(gridded.box.width).toBe(520)
    expect(gridded.vertical).toEqual([])
  })

  it('guides of the page catch an edge too', () => {
    const found = snapResize(START, { x: 100, y: 100, width: 597, height: 200 }, 'middle-right', [], PAGE, 6, null, { x: [700], y: [] })
    expect(found.box.width).toBe(600)
  })
})
