/** Pure parts of the workbench: editing grids, the photo eraser, hidden pages, the elbow line, spacing. */
import { describe, expect, it } from 'vitest'

import { elbowOf, endShape, lineGeometry } from '../render/lines'
import { LINE_PRESETS } from './elements'
import { bleedOf, equalSpacing, gapsAround, gapsBetween, safeMargin } from './marks'
import { newLineOf } from './make'
import { asksForShortcuts, keyLabel, SHORTCUTS } from './shortcuts'
import de from '../../i18n/de.json'
import en from '../../i18n/en.json'
import { shownPages, startAmong, withoutHidden } from '../hidden'
import type { DesignDocument, Element } from '../model'
import { brushOnImage, eraseOf, fromImagePoint, pageToLocal, strokeOnImage, toImagePoint } from '../render/erase'
import { GRIDS, gridBox, gridMarkOf, gridOfSelection, newGrid, refitCrop, relayoutGrid } from './grids'

const page = { width: 1000, height: 600 }
const layout = (id: string) => GRIDS.find((one) => one.id === id)!
const unionOf = (list: Element[]) => {
  const x0 = Math.min(...list.map((one) => one.x))
  const y0 = Math.min(...list.map((one) => one.y))
  return { x: x0, y: y0, width: Math.max(...list.map((one) => one.x + one.width)) - x0, height: Math.max(...list.map((one) => one.y + one.height)) - y0 }
}

describe('editing a grid', () => {
  it('marks every frame of a placed grid with one id, its layout and its own cell', () => {
    const frames = newGrid(layout('twoByTwo'), 'Rahmen', page, 10)
    const marks = frames.map(gridMarkOf)
    expect(new Set(marks.map((mark) => mark!.id)).size).toBe(1)
    expect(marks.map((mark) => mark!.cell)).toEqual([0, 1, 2, 3])
    expect(marks[0]).toMatchObject({ layout: 'twoByTwo', gap: 10, radius: 0 })
  })

  it('knows a whole grid, a part of it and anything else', () => {
    const frames = newGrid(layout('threeCols'), 'Rahmen', page, 10)
    const loose = { ...frames[0], id: 'loose', grid: undefined }
    const all = [...frames, loose]
    expect(gridOfSelection(all, frames.map((one) => one.id))).toMatchObject({ whole: true, gap: 10 })
    expect(gridOfSelection(all, [frames[1].id])).toMatchObject({ whole: false, members: frames.map((one) => one.id) })
    expect(gridOfSelection(all, [frames[0].id, 'loose'])).toBeNull()
    expect(gridOfSelection(all, ['loose'])).toBeNull()
  })

  it('lays the grid out again in the same box with the new gap', () => {
    const frames = newGrid(layout('bigLeft'), 'Rahmen', page, 10)
    const moved = frames.map((one) => ({ ...one, x: one.x + 40, y: one.y + 25 }))
    const box = unionOf(moved)
    const id = gridMarkOf(moved[0])!.id
    const next = relayoutGrid(moved, id, { gap: 30 })
    expect(unionOf(next)).toEqual(box)
    // The big frame on the left and the two on the right stand 30 apart, as do the two on the right.
    expect(next[1].x - (next[0].x + next[0].width)).toBeCloseTo(30)
    expect(next[2].y - (next[1].y + next[1].height)).toBeCloseTo(30)
    expect(next.every((one) => gridMarkOf(one)!.gap === 30)).toBe(true)
  })

  it('rounds all frames and takes the corners away again', () => {
    const frames = newGrid(layout('twoCols'), 'Rahmen', page, 10)
    const id = gridMarkOf(frames[0])!.id
    const round = relayoutGrid(frames, id, { radius: 24 })
    expect(round.map((one) => one.radius)).toEqual([24, 24])
    expect(unionOf(round)).toEqual(unionOf(frames))
    const square = relayoutGrid(round, id, { radius: 0 })
    expect(square.every((one) => one.radius === undefined)).toBe(true)
  })

  it('keeps the full box of a grid that lost a frame', () => {
    const frames = newGrid(layout('threeCols'), 'Rahmen', page, 12)
    const left = frames.slice(0, 2)
    expect(gridBox(left)!.width).toBeCloseTo(page.width)
    expect(gridBox(left)!.x).toBeCloseTo(0)
    const next = relayoutGrid(left, gridMarkOf(left[0])!.id, { gap: 0 })
    expect(next[0].width).toBeCloseTo(page.width / 3)
    expect(next[1].x).toBeCloseTo(page.width / 3)
  })

  it('leaves other elements and grids alone', () => {
    const one = newGrid(layout('twoCols'), 'Rahmen', page, 10)
    const two = newGrid(layout('twoRows'), 'Rahmen', page, 10)
    const next = relayoutGrid([...one, ...two], gridMarkOf(one[0])!.id, { gap: 50 })
    expect(next.slice(2)).toEqual(two)
  })

  it('fits the picture of a frame again around the middle of its crop', () => {
    const crop = refitCrop({ x: 0.2, y: 0, w: 0.5, h: 1 }, { width: 400, height: 300 }, [1600, 600])
    // 1600 × 600 shown at 4:3: a part of 0.5 of the width is 800 px, 600 high → the full height.
    expect(crop.w).toBeCloseTo(0.5)
    expect(crop.h).toBeCloseTo(1)
    expect(crop.x + crop.w / 2).toBeCloseTo(0.45)
    const narrow = refitCrop({ x: 0, y: 0, w: 1, h: 1 }, { width: 100, height: 300 }, [600, 600])
    expect(narrow.w).toBeCloseTo(1 / 3)
    expect(narrow.x).toBeCloseTo(1 / 3)
  })
})

describe('the photo eraser', () => {
  const image: Element = { id: 'i', type: 'image', name: '', x: 100, y: 50, width: 400, height: 300, rotation: 0, opacity: 1, image: 'img', crop: { x: 0.25, y: 0, w: 0.5, h: 1 } }

  it('takes a point of the box onto the whole picture through the crop', () => {
    expect(toImagePoint(image, { x: 0, y: 0 })).toEqual({ u: 0.25, v: 0 })
    expect(toImagePoint(image, { x: 400, y: 150 })).toEqual({ u: 0.75, v: 0.5 })
  })

  it('mirrors with the image', () => {
    const flipped = { ...image, flipX: true }
    expect(toImagePoint(flipped, { x: 0, y: 0 })).toEqual({ u: 0.75, v: 0 })
    const back = fromImagePoint(flipped, toImagePoint(flipped, { x: 120, y: 40 }))
    expect(back.x).toBeCloseTo(120)
    expect(back.y).toBeCloseTo(40)
  })

  it('keeps a wiped spot on the same part of the picture when the crop and size change', () => {
    const stroke = strokeOnImage(image, 'erase', 20, [{ x: 300, y: 200 }])!
    const spot = { u: stroke.points[0], v: stroke.points[1] }
    // Cropped wider and made larger: the spot is still on the same place of the picture.
    const wider = { ...image, width: 800, height: 300, crop: { x: 0, y: 0, w: 1, h: 0.5 } }
    const local = fromImagePoint(wider, spot)
    expect(toImagePoint(wider, local).u).toBeCloseTo(spot.u)
    expect(local.x).toBeCloseTo(spot.u * 800)
    // The brush is a part of the picture's width: 20 of 400 box pixels showing half the picture.
    expect(stroke.size).toBeCloseTo(0.025)
    expect(brushOnImage(wider, 20)).toBeCloseTo(0.025)
  })

  it('finds the point inside a turned image', () => {
    const turned = { ...image, rotation: 90 }
    // The centre stays the centre; a point right of it on the page is above it in the image's own box.
    expect(pageToLocal(turned, { x: 300, y: 200 })).toEqual({ x: 200, y: 150 })
    const local = pageToLocal(turned, { x: 350, y: 200 })
    expect(local.x).toBeCloseTo(200)
    expect(local.y).toBeCloseTo(100)
  })

  it('reads only strokes that make sense', () => {
    const element = { ...image, erase: [{ mode: 'restore', size: 0.1, points: [0.1, 0.2, 0.3, 0.4] }, { mode: 'erase', size: 0, points: [0, 0] }, { size: 0.1, points: [0.5] }, 'nonsense'] }
    expect(eraseOf(element)).toEqual([{ mode: 'restore', size: 0.1, points: [0.1, 0.2, 0.3, 0.4] }])
    expect(eraseOf(image)).toEqual([])
  })
})

describe('hidden pages', () => {
  const doc: DesignDocument = {
    schema: 1,
    format: { key: 'x', width: 100, height: 100, unit: 'px' },
    pages: ['a', 'b', 'c', 'd'].map((id) => ({ id, name: '', background: '#ffffff', elements: [], ...(id === 'b' || id === 'd' ? { hidden: true } : {}) })),
  }

  it('leaves them out when presenting and knows where the others stand', () => {
    const shown = shownPages(doc)
    expect(shown.doc.pages.map((page) => page.id)).toEqual(['a', 'c'])
    expect(shown.indices).toEqual([0, 2])
    expect(shownPages(doc)).toBe(shown)
  })

  it('starts on the page shown, or the next one that is not hidden', () => {
    const { indices } = shownPages(doc)
    expect(startAmong(indices, 0)).toBe(0)
    expect(startAmong(indices, 1)).toBe(1)
    expect(startAmong(indices, 2)).toBe(1)
    expect(startAmong(indices, 3)).toBe(1)
  })

  it('keeps every page of a design whose pages are all hidden', () => {
    const all = { ...doc, pages: doc.pages.map((page) => ({ ...page, hidden: true })) }
    expect(shownPages(all).doc).toBe(all)
    expect(shownPages(all).indices).toEqual([0, 1, 2, 3])
  })

  it('leaves them out of downloads unless they are wanted', () => {
    expect(withoutHidden(doc.pages, [0, 1, 2, 3], false)).toEqual([0, 2])
    expect(withoutHidden(doc.pages, [0, 1, 2, 3], true)).toEqual([0, 1, 2, 3])
    expect(withoutHidden([{ hidden: true }, { hidden: true }], [0, 1], false)).toEqual([0, 1])
  })
})

describe('the elbow line', () => {
  it('runs along the top, turns at a right angle and ends at the bottom', () => {
    const box = { width: 200, height: 100 }
    const shape = lineGeometry(box, 4, 'none', 'arrow', 0, false, true)
    expect(shape.corner).not.toBeNull()
    const corner = shape.corner!
    // Two straight legs: the first level, the second upright.
    expect(shape.from.y).toBe(corner.y)
    expect(shape.to.x).toBe(corner.x)
    expect(corner.x).toBeGreaterThan(shape.from.x)
    expect(shape.to.y).toBeGreaterThan(corner.y)
    // The arrow sits on the bottom edge pointing down, inside the box; the line stops short of its tip.
    const tip = shape.tips[1]
    expect(tip.at).toEqual({ x: corner.x, y: box.height })
    expect(tip.angle).toBeCloseTo(Math.PI / 2)
    expect(corner.x + endShape('arrow', 4).reach).toBeLessThanOrEqual(box.width)
    expect(box.height - shape.to.y).toBeCloseTo(endShape('arrow', 4).back)
    expect(shape.tips[0]).toMatchObject({ at: { x: 0, y: corner.y }, angle: Math.PI })
  })

  it('keeps short ends from passing the corner', () => {
    const shape = lineGeometry({ width: 20, height: 12 }, 6, 'arrow', 'arrow', 0, false, true)
    expect(shape.from.x).toBeLessThanOrEqual(shape.corner!.x)
    expect(shape.to.y).toBeGreaterThanOrEqual(shape.corner!.y)
  })

  it('leaves straight and bent lines as they were', () => {
    expect(lineGeometry({ width: 200, height: 40 }, 3, 'none', 'none', 0.1).corner).toBeNull()
  })

  it('comes as a preset of "Linien und Pfeile" with a box that holds the bend', () => {
    const preset = LINE_PRESETS.find((one) => one.id === 'elbow')!
    const line = newLineOf(preset, 'Knickpfeil', { width: 1000, height: 1000 })
    expect(elbowOf(line)).toBe(true)
    expect(line.bend).toBeUndefined()
    expect(line.height).toBeCloseTo(line.width * 0.5, 0)
  })
})

describe('margins, bleed and distances', () => {
  it('has a safe margin of 5 % on screen formats and 3 mm on print formats', () => {
    expect(safeMargin({ unit: 'px' }, { width: 1080, height: 1920 })).toBe(54)
    expect(safeMargin({ unit: 'mm' }, { width: 794, height: 1123 })).toBeCloseTo((3 * 96) / 25.4)
  })

  it('shows a bleed only where a print PDF adds one', () => {
    expect(bleedOf({ unit: 'px' })).toBeNull()
    expect(bleedOf({ unit: 'mm' })).toBeCloseTo((3 * 96) / 25.4)
    expect(bleedOf({ unit: 'in' })).toBeCloseTo((3 * 96) / 25.4)
  })

  const page = { width: 1000, height: 800 }
  const box = { x: 400, y: 300, width: 100, height: 100 }

  it('measures to the nearest neighbour level with the box, else to the page edge', () => {
    const left = { x: 100, y: 320, width: 50, height: 50 }
    const nearer = { x: 250, y: 280, width: 100, height: 60 }
    const above = { x: 420, y: 100, width: 40, height: 40 }
    const lying = { x: 0, y: 0, width: 1000, height: 800 }
    const gaps = gapsAround(box, [left, nearer, above, lying], page)
    expect(gaps).toHaveLength(4)
    // To the nearer one on the left, at the height where both overlap.
    expect(gaps.find((gap) => gap.axis === 'x' && gap.x2 === 400)).toMatchObject({ x1: 350, y1: 320, length: 50 })
    expect(gaps.find((gap) => gap.axis === 'x' && gap.x1 === 500)).toMatchObject({ x2: 1000, length: 500 })
    expect(gaps.find((gap) => gap.axis === 'y' && gap.y2 === 300)).toMatchObject({ y1: 140, length: 160 })
    expect(gaps.find((gap) => gap.axis === 'y' && gap.y1 === 400)).toMatchObject({ y2: 800, length: 400 })
  })

  it('measures between two boxes along the axes where they are apart', () => {
    expect(gapsBetween(box, { x: 600, y: 350, width: 100, height: 100 })).toEqual([{ axis: 'x', x1: 500, y1: 375, x2: 600, y2: 375, length: 100 }])
    expect(gapsBetween(box, { x: 600, y: 600, width: 100, height: 100 }).map((gap) => gap.length)).toEqual([100, 200])
    expect(gapsBetween(box, { x: 420, y: 320, width: 10, height: 10 })).toEqual([])
  })

  it('snaps into the middle between two neighbours and to the spacing of a row', () => {
    const a = { x: 100, y: 300, width: 100, height: 100 }
    const c = { x: 600, y: 300, width: 100, height: 100 }
    // The middle between 200 and 600 for a box 100 wide starts at 350.
    expect(equalSpacing({ ...box, x: 353 }, [a, c], 'x', 6)).toBe(-3)
    expect(equalSpacing({ ...box, x: 330 }, [a, c], 'x', 6)).toBeNull()
    // A row a, c with 400 between: the next one 400 after c starts at 1100.
    expect(equalSpacing({ ...box, x: 1104 }, [a, c], 'x', 6)).toBe(-4)
    // Not level with the others: nothing.
    expect(equalSpacing({ ...box, x: 353, y: 600 }, [a, c], 'x', 6)).toBeNull()
  })
})

describe('keyboard shortcuts', () => {
  const press = (key: string, shiftKey = false, ctrlKey = false) => ({ key, shiftKey, ctrlKey, metaKey: false, altKey: false })

  it('open with "?" and with Shift+7 of German keyboards, not with a plain slash or Ctrl', () => {
    expect(asksForShortcuts(press('?', true))).toBe(true)
    expect(asksForShortcuts(press('/', true))).toBe(true)
    expect(asksForShortcuts(press('/'))).toBe(false)
    expect(asksForShortcuts(press('?', true, true))).toBe(false)
  })

  it('name every shortcut and key in both languages', () => {
    const texts = [de.rest.keys, en.rest.keys]
    for (const group of SHORTCUTS) {
      for (const one of texts) expect(one.groups[group.id]).toBeTruthy()
      for (const item of group.items) {
        for (const one of texts) expect((one.items as Record<string, string>)[item.id]).toBeTruthy()
        for (const key of item.ways.flat()) {
          if (key.length > 1) for (const one of texts) expect((one.names as Record<string, string>)[key]).toBeTruthy()
        }
      }
    }
  })

  it('show the Mac symbols on a Mac', () => {
    const word = (name: string) => `[${name}]`
    expect(keyLabel('mod', true, word)).toBe('⌘')
    expect(keyLabel('mod', false, word)).toBe('[mod]')
    expect(keyLabel('Z', true, word)).toBe('Z')
  })
})
