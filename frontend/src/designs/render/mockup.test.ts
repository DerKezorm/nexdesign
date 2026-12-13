import { describe, expect, it } from 'vitest'

import type { Element } from '../model'
import { coverCropFor, gridMap, insideQuad, mockupImages, mockupOf, outline, projective, surfaceAt, surfaceFrame, triangleMap, withContent } from './mockup'

const phone = (): Element =>
  ({
    id: 'm1',
    type: 'mockup',
    x: 100,
    y: 50,
    width: 400,
    height: 300,
    photo: 'a'.repeat(32),
    pixels: [2400, 1800],
    front: 'b'.repeat(32),
    surfaces: [{ quad: [[0.25, 0.1], [0.75, 0.1], [0.8, 0.9], [0.2, 0.9]], aspect: 0.5, warp: null, shade: 'c'.repeat(32), light: null, content: null }],
    lighting: true,
  }) as unknown as Element

describe('mockups', () => {
  it('maps the corners of the unit square onto the corners of the quad', () => {
    const quad = [{ x: 10, y: 20 }, { x: 110, y: 25 }, { x: 120, y: 140 }, { x: 5, y: 130 }] as const
    const map = projective([...quad] as never)
    const corners = [map(0, 0), map(1, 0), map(1, 1), map(0, 1)]
    corners.forEach((corner, index) => {
      expect(corner.x).toBeCloseTo(quad[index].x, 6)
      expect(corner.y).toBeCloseTo(quad[index].y, 6)
    })
  })

  it('carries three points of a triangle onto three others', () => {
    const s = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }] as [never, never, never]
    const d = [{ x: 5, y: 5 }, { x: 25, y: 8 }, { x: 3, y: 30 }]
    const m = triangleMap(s, d as [never, never, never])!
    const apply = (p: { x: number; y: number }) => [m[0] * p.x + m[2] * p.y + m[4], m[1] * p.x + m[3] * p.y + m[5]]
    ;(s as { x: number; y: number }[]).forEach((point, i) => {
      const [x, y] = apply(point)
      expect(x).toBeCloseTo(d[i].x, 6)
      expect(y).toBeCloseTo(d[i].y, 6)
    })
    expect(triangleMap(s, [d[0], d[0], d[0]] as [never, never, never])).not.toBeNull()
    expect(triangleMap([d[0], d[0], d[0]] as [never, never, never], s)).toBeNull()
  })

  it('crops an image to cover a surface of another shape', () => {
    // A wide photo on a tall surface keeps its full height and the middle of its width.
    const crop = coverCropFor([2000, 1000], 0.5)
    expect(crop.h).toBeCloseTo(1, 6)
    expect(crop.w).toBeCloseTo(0.25, 6)
    expect(crop.x).toBeCloseTo(0.375, 6)
  })

  it('finds the surface under a point and nothing beside it', () => {
    const element = phone()
    // Points on the element itself, from its top left corner.
    expect(surfaceAt(element, 200, 150)).toBe(0)
    expect(surfaceAt(element, 10, 10)).toBe(-1)
    const quad = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }]
    expect(insideQuad(quad as never, { x: 5, y: 5 })).toBe(true)
    expect(insideQuad(quad as never, { x: 15, y: 5 })).toBe(false)
  })

  it('puts content on a surface and names every image the export waits for', () => {
    const element = withContent(phone(), 0, { kind: 'image', image: 'd'.repeat(32), pixels: [800, 600] })
    expect(mockupOf(element)?.surfaces[0].content).toMatchObject({ kind: 'image', image: 'd'.repeat(32) })
    expect(mockupImages(element).sort()).toEqual(['a', 'b', 'c', 'd'].map((c) => c.repeat(32)))
    expect(withContent(element, 3, null)).toBe(element)
  })

  it('cleans what does not belong in a mockup', () => {
    const broken = { ...phone(), pixels: 'x', surfaces: [{ quad: [[0, 0]] }, 7], lighting: undefined } as unknown as Element
    const mockup = mockupOf(broken)
    expect(mockup?.surfaces).toEqual([])
    expect(mockup?.pixels).toEqual([1, 1])
    expect(mockup?.lighting).toBe(true)
  })

  it('carries a surface along a grid, bulging past its corners like the front of a mug', () => {
    // Three columns of a band: the middle column lies lower, as the front of a cylinder seen from above.
    const points = [[0.2, 0.2], [0.5, 0.3], [0.8, 0.2], [0.2, 0.8], [0.5, 0.9], [0.8, 0.8]]
    const mug = { ...phone(), surfaces: [{ quad: [[0.2, 0.2], [0.8, 0.2], [0.8, 0.8], [0.2, 0.8]], aspect: 1, warp: { kind: 'grid', cols: 2, rows: 1, points }, shade: null, light: null, content: null }] } as unknown as Element
    const surface = mockupOf(mug)!.surfaces[0]
    expect(surface.grid?.points).toHaveLength(6)
    expect(outline(surface)).toHaveLength(6)
    const map = gridMap(surface.grid!, (p) => p)
    expect(map(0, 0)).toEqual({ x: 0.2, y: 0.2 })
    expect(map(0.5, 1).y).toBeCloseTo(0.9)
    expect(map(0.25, 0.5).y).toBeCloseTo(0.55)
    // Below the corners' line, inside the bulge, still the surface; above the dip of the top edge in the middle not.
    expect(surfaceAt(mug, 0.5 * 400, 0.85 * 300)).toBe(0)
    expect(surfaceAt(mug, 0.5 * 400, 0.25 * 300)).toBe(-1)
  })

  it('ignores a grid that does not add up', () => {
    const broken = { ...phone(), surfaces: [{ quad: [[0, 0], [1, 0], [1, 1], [0, 1]], aspect: 1, warp: { kind: 'grid', cols: 2, rows: 1, points: [[0, 0]] }, shade: null, light: null, content: null }] } as unknown as Element
    expect(mockupOf(broken)!.surfaces[0].grid).toBeNull()
  })

  it('lays the image of a surface out as a flat frame over it, in the surface proportions, for cutting', () => {
    const image = { kind: 'image' as const, image: 'd'.repeat(32), pixels: [1000, 1000] as [number, number] }
    expect(surfaceFrame(phone(), 0)).toBeNull()
    expect(surfaceFrame(withContent(phone(), 0, { kind: 'page', page: 'p1' }), 0)).toBeNull()
    const frame = surfaceFrame(withContent(phone(), 0, image), 0)!
    expect(frame.type).toBe('frame')
    expect(frame.width / frame.height).toBeCloseTo(0.5, 6)
    // The quad covers 0.55 × 0.8 of the 400 × 300 box: the frame is as large, centred on it.
    expect(frame.width * frame.height).toBeCloseTo(0.55 * 0.8 * 400 * 300, 3)
    expect(frame.x + frame.width / 2).toBeCloseTo(100 + 200, 3)
    expect(frame.y + frame.height / 2).toBeGreaterThan(50 + 150)
    expect(frame.crop).toEqual(coverCropFor([1000, 1000], 0.5))
    // A cut kept on the content comes back; a turned mockup turns its frame around its own middle.
    const cut = { x: 0.1, y: 0, w: 0.5, h: 1 }
    expect(surfaceFrame(withContent(phone(), 0, { ...image, crop: cut }), 0)!.crop).toEqual(cut)
    const turned = surfaceFrame(withContent({ ...phone(), rotation: 180 }, 0, image), 0)!
    expect(turned.rotation).toBe(180)
    expect(turned.x + turned.width / 2).toBeCloseTo(300, 3)
    expect(turned.y + turned.height / 2).toBeLessThan(200)
  })

  it('keeps the origin of a stock photo on a surface, and nothing that is not one', () => {
    const origin = { service: 'openverse', author: 'Ola', license: 'CC BY 4.0' }
    const kept = mockupOf(withContent(phone(), 0, { kind: 'image', image: 'd'.repeat(32), origin, showCredit: false }))!.surfaces[0].content
    expect(kept).toMatchObject({ origin, showCredit: false })
    const junk = mockupOf(withContent(phone(), 0, { kind: 'image', image: 'd'.repeat(32), origin: { nope: 1 }, showCredit: false }))!.surfaces[0].content
    expect(junk).toEqual({ kind: 'image', image: 'd'.repeat(32) })
  })
})
