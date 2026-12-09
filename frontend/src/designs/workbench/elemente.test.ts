import { describe, expect, it } from 'vitest'

import { cleanLetters, FRAMES, frameSpec, LETTER_FONTS, lettersOf, lettersPatch, LETTERS_MAX } from '../render/frames'
import { bendOf, endShape, LINE_ENDS, lineEnd, lineGeometry, lineHeight, roundOf } from '../render/lines'
import { LIBRARY_COUNT } from '../shapes/registry'
import { CHART_PRESETS } from '../render/chart'
import { BUILTIN_COUNT, BUILTIN_ORDER, LINE_PRESETS, tileMatches } from './elements'
import { ICON_COUNT } from './iconData'
import { GRIDS, gridBoxes, gridGap, newGrid } from './grids'
import { newFrameOf, newLineOf } from './make'

/** The points of an SVG path of absolute commands (M, L, H, V, C, Q, A, Z), or null when it does not parse. */
function points(d: string): [number, number][] | null {
  const tokens = d.match(/[MLHVCQAZ]|-?\d*\.?\d+(?:e-?\d+)?/g)
  if (!tokens || tokens.join('') !== d.replace(/[\s,]/g, '')) return null
  const sizes: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, Q: 4, A: 7, Z: 0 }
  const out: [number, number][] = []
  let x = 0
  let y = 0
  let command = ''
  let i = 0
  while (i < tokens.length) {
    if (/[A-Z]/.test(tokens[i])) {
      command = tokens[i++]
      if (command === 'Z') continue
    }
    const size = sizes[command]
    if (!size) return null
    const args = tokens.slice(i, i + size).map(Number)
    if (args.length < size || args.some((value) => !Number.isFinite(value))) return null
    i += size
    if (command === 'H') x = args[0]
    else if (command === 'V') y = args[0]
    else {
      x = args[size - 2]
      y = args[size - 1]
    }
    out.push([x, y])
  }
  return out.length ? out : null
}

describe('line ends', () => {
  it('older documents keep their ends; unknown ones are none', () => {
    expect(lineEnd('arrow')).toBe('arrow')
    expect(lineEnd('ring')).toBe('ring')
    expect(lineEnd('spiral')).toBe('none')
    expect(lineEnd(undefined)).toBe('none')
  })

  it('every end is a valid path near its tip and grows with the width', () => {
    for (const kind of LINE_ENDS) {
      const thin = endShape(kind, 2)
      const thick = endShape(kind, 10)
      expect(thin.back).toBeGreaterThanOrEqual(0)
      expect(thick.reach).toBeGreaterThan(thin.reach)
      for (const part of thick.parts) {
        const found = points(part.d)
        expect(found, `${kind}: ${part.d}`).not.toBeNull()
        // Everything lies behind the tip (x ≤ 0) and within the reach to either side.
        for (const [x, y] of found ?? []) {
          expect(x).toBeLessThanOrEqual(0.01)
          expect(Math.abs(y)).toBeLessThanOrEqual(thick.reach + 0.01)
        }
      }
    }
    expect(endShape('none', 3).parts).toEqual([])
  })

  it('round caps follow the stored choice, older lines without ends stay round', () => {
    expect(roundOf({ start: 'none', end: 'none' })).toBe(true)
    expect(roundOf({ start: 'none', end: 'arrow' })).toBe(false)
    expect(roundOf({ start: 'none', end: 'none', round: false })).toBe(false)
  })
})

describe('lines with a bend', () => {
  it('a straight line runs between its tips, shortened by its ends', () => {
    const shape = lineGeometry({ width: 200, height: 24 }, 3, 'arrow', 'circle', 0)
    expect(shape.control).toBeNull()
    expect(shape.tips[0].at).toEqual({ x: 0, y: 12 })
    expect(shape.tips[1].at).toEqual({ x: 200, y: 12 })
    expect(shape.from.x).toBeCloseTo(endShape('arrow', 3).back)
    expect(shape.to.x).toBeCloseTo(200 - endShape('circle', 3).back)
    expect(shape.tips[1].angle).toBeCloseTo(0)
    expect(Math.abs(shape.tips[0].angle)).toBeCloseTo(Math.PI)
  })

  it('the box made for a bend holds the curve and its ends', () => {
    for (const bend of [-0.5, -0.2, 0.1, 0.35]) {
      const length = 300
      const height = lineHeight(3, 'arrow', 'ring', bend, length)
      const shape = lineGeometry({ width: length, height }, 3, 'arrow', 'ring', bend)
      // The top (or bottom) of the curve: the middle of a quadratic curve.
      const peak = (shape.tips[0].at.y + 2 * (shape.control?.y ?? 0) + shape.tips[1].at.y) / 4
      expect(peak).toBeCloseTo(height / 2 - bend * length, 5)
      const pad = Math.max(endShape('arrow', 3).reach, endShape('ring', 3).reach)
      expect(peak - pad).toBeGreaterThanOrEqual(0)
      expect(peak + pad).toBeLessThanOrEqual(height)
    }
  })

  it('a line made wider by hand bends no further than its box', () => {
    const shape = lineGeometry({ width: 1000, height: 40 }, 3, 'none', 'none', 0.5)
    const peak = (20 + 2 * (shape.control?.y ?? 0) + 20) / 4
    expect(peak).toBeGreaterThanOrEqual(0)
    expect(bendOf({ bend: 3 })).toBe(0.5)
    expect(bendOf({})).toBe(0)
  })

  it('a preset line gets a box for its ends and bend', () => {
    const page = { width: 1000, height: 1000 }
    for (const preset of LINE_PRESETS) {
      const line = newLineOf(preset, preset.id, page)
      // An elbow line's box holds its corner instead (tested with the elbow in rest.test.ts).
      if (!preset.elbow) expect(line.height).toBe(lineHeight(3, preset.start, preset.end, preset.bend ?? 0, line.width))
      expect(line.x + line.width / 2).toBeCloseTo(500)
      expect(line.round).toBe(preset.round ?? false)
    }
  })
})

describe('frames', () => {
  it('have unique ids, valid paths inside their box and at most one image slot', () => {
    expect(new Set(FRAMES.map((one) => one.id)).size).toBe(FRAMES.length)
    for (const spec of FRAMES) {
      expect(spec.ratio, spec.id).toBeGreaterThan(0)
      if (spec.fields.shape !== 'path') continue
      const view = spec.fields.view as [number, number]
      expect(spec.ratio).toBeCloseTo(view[0] / view[1])
      const all = [String(spec.fields.path), ...((spec.fields.paths as { d: string }[] | undefined) ?? []).map((one) => one.d)]
      for (const d of all) {
        const found = points(d)
        expect(found, `${spec.id}: ${d.slice(0, 40)}`).not.toBeNull()
        for (const [x, y] of found ?? []) {
          expect(x).toBeGreaterThanOrEqual(-2)
          expect(y).toBeGreaterThanOrEqual(-2)
          expect(x).toBeLessThanOrEqual(view[0] + 2)
          expect(y).toBeLessThanOrEqual(view[1] + 2)
        }
      }
      const paths = (spec.fields.paths as { d: string; slot?: boolean }[] | undefined) ?? []
      if (paths.length) {
        const slots = paths.filter((one) => one.slot)
        expect(slots).toHaveLength(1)
        expect(slots[0].d).toBe(spec.fields.path)
      }
    }
  })

  it('a frame keeps its proportions and is a frame of its own (no shared fields)', () => {
    const page = { width: 1080, height: 1080 }
    const phone = frameSpec('phone')
    expect(phone).toBeDefined()
    const one = newFrameOf(phone!, 'Bildrahmen', page)
    const two = newFrameOf(phone!, 'Bildrahmen', page)
    expect(one.type).toBe('frame')
    expect(one.width / one.height).toBeCloseTo(phone!.ratio)
    expect(one.keepRatio).toBe(true)
    expect(one.paths).not.toBe(two.paths)
  })
})

describe('frames of letters', () => {
  it('keep at most twelve characters on one line', () => {
    expect(cleanLetters('  Hallo\n Welt  ')).toBe('Hallo Welt')
    expect(Array.from(cleanLetters('ABCDEFGHIJKLMNOP'))).toHaveLength(LETTERS_MAX)
    expect(cleanLetters('😀😀😀😀😀😀😀😀😀😀😀😀😀😀')).toBe('😀'.repeat(LETTERS_MAX))
  })

  it('fall back to ABC in the first font', () => {
    expect(lettersOf({})).toEqual({ letters: 'ABC', font: LETTER_FONTS[0] })
    expect(lettersOf({ letters: '  ', font: '' })).toEqual({ letters: 'ABC', font: LETTER_FONTS[0] })
    expect(lettersOf({ letters: 'LOVE', font: 'Titan One' })).toEqual({ letters: 'LOVE', font: 'Titan One' })
  })

  it('take new proportions around their middle', () => {
    const patch = lettersPatch({ x: 100, width: 200, height: 100 }, 'HI', 'Anton', 0.8)
    expect(patch).toMatchObject({ letters: 'HI', font: 'Anton', width: 80 })
    expect((patch.x as number) + (patch.width as number) / 2).toBeCloseTo(200)
  })

  it('the frame of letters is in the catalogue with its fields', () => {
    expect(frameSpec('letters')?.fields).toMatchObject({ shape: 'letters', letters: 'ABC', font: 'Anton' })
  })
})

describe('grids', () => {
  it('every layout covers the page once, without overlaps', () => {
    for (const layout of GRIDS) {
      const area = layout.cells.reduce((sum, [, , w, h]) => sum + w * h, 0)
      expect(area, layout.id).toBeCloseTo(1)
      for (const [x, y, w, h] of layout.cells) {
        expect(x).toBeGreaterThanOrEqual(0)
        expect(y).toBeGreaterThanOrEqual(0)
        expect(x + w).toBeLessThanOrEqual(1 + 1e-9)
        expect(y + h).toBeLessThanOrEqual(1 + 1e-9)
      }
      layout.cells.forEach((a, i) =>
        layout.cells.slice(i + 1).forEach((b) => {
          const overlapX = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])
          const overlapY = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1])
          expect(overlapX > 1e-9 && overlapY > 1e-9, layout.id).toBe(false)
        }),
      )
      expect(layout.cells.length).toBeGreaterThanOrEqual(1)
      expect(layout.cells.length).toBeLessThanOrEqual(9)
    }
  })

  it('placed frames stay on the page with the gap between them', () => {
    const page = { width: 1080, height: 1350 }
    const gap = gridGap(page)
    expect(gap).toBe(11)
    for (const layout of GRIDS) {
      const frames = newGrid(layout, 'Bildrahmen', page)
      expect(frames).toHaveLength(layout.cells.length)
      for (const frame of frames) {
        expect(frame).toMatchObject({ type: 'frame', shape: 'rect', rotation: 0 })
        expect(frame.x).toBeGreaterThanOrEqual(0)
        expect(frame.y).toBeGreaterThanOrEqual(0)
        expect(frame.x + frame.width).toBeLessThanOrEqual(page.width + 1e-6)
        expect(frame.y + frame.height).toBeLessThanOrEqual(page.height + 1e-6)
      }
    }
    const [left, right] = gridBoxes(GRIDS.find((one) => one.id === 'twoCols')!.cells, page, gap)
    expect(right.x - (left.x + left.width)).toBeCloseTo(gap)
    expect(left.x).toBe(0)
    expect(right.x + right.width).toBeCloseTo(page.width)
  })
})

describe('the side part "Elemente"', () => {
  it('counts every tile of every section', () => {
    expect(BUILTIN_COUNT).toBe(GRIDS.length + LIBRARY_COUNT + 1 + ICON_COUNT + CHART_PRESETS.length)
    expect(Object.keys(BUILTIN_ORDER)).toEqual(['icons', 'grids', 'charts', 'library', 'qr'])
  })

  it('a search finds a tile by its name or a word, in German or English', () => {
    expect(tileMatches('', 'Herz', [])).toBe(true)
    expect(tileMatches('herz', 'Herz', ['heart'])).toBe(true)
    expect(tileMatches('heart', 'Herz', ['herz', 'heart'])).toBe(true)
    expect(tileMatches('stern', 'Herz', ['heart'])).toBe(false)
    expect(FRAMES.filter((one) => one.words.includes('mockup')).map((one) => one.id)).toEqual(['phone', 'tablet', 'laptop', 'monitor'])
  })
})
