import { beforeEach, describe, expect, it } from 'vitest'

import type { Element } from '../../model'
import { canRound } from '../../render/corners'
import { isRoom, shapeTextRoom } from '../../render/shapeText'
import { INK, SHAPE_FILL } from '../make'
import { frameAtPoint, patchDeep } from '../ops'
import { fitRow, galleryItem, gallerySections, itemMatches, madeElement, rememberRecent, recentKeys, RECENT_MAX, rowOf, type GalleryItem } from '../gallery'
import './index'
import { FORM_GROUPS, FORMS, formSpec } from './formData'
import { FRAME_GROUPS, GALLERY_FRAMES, galleryFrame } from './frameData'
import { formElement, frameSetElement, galleryFrameElement } from './makeItems'

const PAGE = { width: 1080, height: 1080 }

/** The numbers of an SVG path, or null when something else than commands and numbers is in it. */
function numbers(d: string): number[] | null {
  const tokens = d.match(/[MLHVCQAZ]|-?\d*\.?\d+(?:e-?\d+)?/g)
  if (!tokens || tokens.join('') !== d.replace(/[\s,]/g, '')) return null
  return tokens.filter((token) => !/[A-Z]/.test(token)).map(Number)
}

function shape(over: Partial<Element>): Element {
  return { id: 'x', type: 'shape', name: '', x: 0, y: 0, width: 100, height: 100, rotation: 0, opacity: 1, ...over }
}

describe('the shapes of "Formen"', () => {
  it('come in masses, every group filled, every id once', () => {
    expect(FORMS.length).toBeGreaterThanOrEqual(200)
    expect(new Set(FORMS.map((one) => one.id)).size).toBe(FORMS.length)
    for (const group of FORM_GROUPS) expect(FORMS.filter((one) => one.group === group.id).length, group.id).toBeGreaterThanOrEqual(5)
    expect(FORMS.every((one) => FORM_GROUPS.some((group) => group.id === one.group))).toBe(true)
  })

  it('have a name in both languages and are either a line, a basic shape or an outline', () => {
    for (const one of FORMS) {
      expect(one.name.de && one.name.en, one.id).toBeTruthy()
      expect([one.outline, one.basic, one.line].filter(Boolean).length, one.id).toBe(1)
    }
  })

  it('draw clean outlines in a box whose longer side is 100, with room for a text inside', () => {
    const roomless: string[] = []
    for (const one of FORMS) {
      if (!one.outline) continue
      const { d, view, room } = one.outline
      const values = numbers(d)
      expect(values, one.id).not.toBeNull()
      expect(values!.every(Number.isFinite), one.id).toBe(true)
      expect(Math.max(view[0], view[1]), one.id).toBeCloseTo(100, 5)
      expect(Math.min(view[0], view[1]), one.id).toBeGreaterThan(0)
      if (!one.ink && !isRoom(room)) roomless.push(one.id)
    }
    expect(roomless).toEqual([])
  })

  it('keep straight shapes roundable, so "Ecken" works on polygons and stars', () => {
    const straight = FORMS.filter((one) => one.outline && (one.group === 'polygons' || /^star-\d+$/.test(one.id)))
    expect(straight.length).toBeGreaterThan(10)
    for (const one of straight) expect(canRound(formElement(one, PAGE)), one.id).toBe(true)
  })

  it('put a path shape with its own room on the page, in ink for the thin bands', () => {
    const solid = FORMS.find((one) => one.outline && !one.ink && one.radius)!
    const element = formElement(solid, PAGE)
    expect(element).toMatchObject({ type: 'shape', shape: 'path', path: solid.outline!.d, fill: SHAPE_FILL })
    expect(element.room).toEqual(solid.outline!.room)
    expect(element.room).not.toBe(solid.outline!.room)
    expect(element.radius).toBeGreaterThan(0)
    expect(element.width / element.height).toBeCloseTo(solid.outline!.view[0] / solid.outline!.view[1], 5)
    const band = FORMS.find((one) => one.ink)!
    expect(formElement(band, PAGE).fill).toBe(INK)
  })

  it('give the text the room of the shape, not the whole box', () => {
    const cloud = formElement(FORMS.find((one) => one.group === 'clouds')!, PAGE)
    const room = shapeTextRoom(cloud)
    const [x, y, w, h] = cloud.room as number[]
    // Inside the room of the cloud, with a small margin all round.
    expect(room.x).toBeGreaterThan(x * cloud.width)
    expect(room.y).toBeGreaterThan(y * cloud.height)
    expect(room.x + room.width).toBeLessThan((x + w) * cloud.width)
    expect(room.y + room.height).toBeLessThan((y + h) * cloud.height)
    expect(room.width).toBeGreaterThan(w * cloud.width * 0.8)
    expect(room.width).toBeLessThan(cloud.width * 0.9)
  })

  it('accept only rooms inside the box', () => {
    expect(isRoom([0.1, 0.2, 0.8, 0.6])).toBe(true)
    expect(isRoom([0, 0, 1, 1])).toBe(true)
    expect(isRoom([0.5, 0, 0.6, 1])).toBe(false)
    expect(isRoom([-0.1, 0, 0.5, 0.5])).toBe(false)
    expect(isRoom([0, 0, 0, 1])).toBe(false)
    expect(isRoom([0, 0, 1])).toBe(false)
    expect(isRoom([0, 0, Number.NaN, 1])).toBe(false)
  })
})

describe('the frames of "Rahmen"', () => {
  it('come in masses, every group filled, every id once', () => {
    expect(GALLERY_FRAMES.length).toBeGreaterThanOrEqual(150)
    expect(new Set(GALLERY_FRAMES.map((one) => one.id)).size).toBe(GALLERY_FRAMES.length)
    for (const group of FRAME_GROUPS) expect(GALLERY_FRAMES.filter((one) => one.group === group.id).length, group.id).toBeGreaterThanOrEqual(5)
    expect(GALLERY_FRAMES.every((one) => !!one.spec !== !!one.set)).toBe(true)
  })

  it('offer every shape of "Formen" with a surface as a frame', () => {
    const shapes = GALLERY_FRAMES.filter((one) => one.group === 'shapes')
    expect(shapes.length).toBeGreaterThanOrEqual(150)
    for (const one of shapes) {
      if (!one.id.startsWith('form-')) continue
      const form = formSpec(one.id.slice(5))!
      expect(form, one.id).toBeTruthy()
      expect(one.spec!.fields.path, one.id).toBe(form.outline!.d)
    }
  })

  it('have multi-image frames with several cells inside their picture', () => {
    const sets = GALLERY_FRAMES.filter((one) => one.set)
    expect(sets.length).toBeGreaterThanOrEqual(10)
    for (const one of sets) {
      const { view, cells } = one.set!
      expect(cells.length, one.id).toBeGreaterThanOrEqual(2)
      for (const cell of cells) {
        expect(cell.x >= -0.01 && cell.y >= -0.01 && cell.x + cell.w <= view[0] + 0.01 && cell.y + cell.h <= view[1] + 0.01, one.id).toBe(true)
      }
    }
  })

  it('put a multi-image frame on the page as a group with one frame per cell', () => {
    const strip = galleryFrame('film-3')!
    const group = frameSetElement(strip.set!, PAGE)
    expect(group.type).toBe('group')
    const frames = group.children!.filter((child) => child.type === 'frame')
    expect(frames).toHaveLength(strip.set!.cells.length)
    const k = group.width / strip.set!.view[0]
    expect(frames[1].x).toBeCloseTo(strip.set!.cells[1].x * k, 5)
    expect(frames[1].width).toBeCloseTo(strip.set!.cells[1].w * k, 5)
    expect(group.children![0]).toMatchObject({ type: 'shape', shape: 'path', keepRatio: true })
    expect(new Set(group.children!.map((child) => child.id)).size).toBe(group.children!.length)
  })

  it('leave letters to the workbench, which measures their font first', () => {
    const letter = GALLERY_FRAMES.find((one) => one.group === 'letters')!
    expect(galleryFrameElement(letter, PAGE)).toBeNull()
    expect(galleryItem(`frame/${letter.id}`)!.choice).toEqual({ kind: 'frame', frame: letter.id })
  })
})

describe('the gallery', () => {
  it('lists "Formen" and "Rahmen" first, with every featured tile there', () => {
    const sections = gallerySections()
    const forms = sections.find((one) => one.section.id === 'forms')!
    const frames = sections.find((one) => one.section.id === 'frames')!
    expect(forms.order).toBe(10)
    expect(frames.order).toBe(20)
    for (const { section } of [forms, frames]) {
      for (const id of section.featured ?? []) expect(galleryItem(id), id).toBeTruthy()
      const count = section.groups().reduce((sum, group) => sum + (group.items?.length ?? 0), 0)
      expect(count).toBe(section.id === 'forms' ? FORMS.length : GALLERY_FRAMES.length)
    }
  })

  it('finds tiles in German and in English', () => {
    const heart = galleryItem('form/heart')!
    expect(itemMatches(heart, 'herz')).toBe(true)
    expect(itemMatches(heart, 'heart')).toBe(true)
    expect(itemMatches(heart, 'wolke')).toBe(false)
    expect(itemMatches(heart, '')).toBe(true)
  })

  it('puts one element in the middle of the page, or several as a group around a point', () => {
    const one: GalleryItem = { id: 'a', name: { de: 'A', en: 'A' }, words: [], picture: () => null, make: () => shape({ width: 200, height: 100 }) }
    expect(madeElement(one, PAGE, 'Form')).toMatchObject({ name: 'Form', x: 440, y: 490, width: 200, height: 100 })
    const two: GalleryItem = { ...one, make: () => [shape({ x: 10, y: 20, width: 50, height: 50 }), shape({ id: 'y', x: 100, y: 0, width: 30, height: 40 })] }
    const group = madeElement(two, PAGE, 'Paar', { x: 300, y: 200 }) as Element
    expect(group).toMatchObject({ type: 'group', name: 'Paar', width: 120, height: 70, x: 240, y: 165 })
    expect(group.children!.map((child) => [child.x, child.y])).toEqual([
      [0, 20],
      [90, 0],
    ])
    expect(madeElement({ ...one, make: undefined }, PAGE, 'x')).toBeNull()
  })

  it('waits for a tile that loads its drawing first, and places it the same way', async () => {
    const later: GalleryItem = { id: 'b', name: { de: 'B', en: 'B' }, words: [], picture: () => null, make: async () => [shape({ width: 40, height: 20 }), shape({ id: 'y', x: 60, width: 40, height: 20 })] }
    const made = madeElement(later, PAGE, 'Spät', { x: 100, y: 100 })
    expect(made).toBeInstanceOf(Promise)
    expect(await made).toMatchObject({ type: 'group', name: 'Spät', width: 100, height: 20, x: 50, y: 90 })
    await expect(madeElement({ ...later, make: () => Promise.reject(new Error('offline')) }, PAGE, 'x')).rejects.toThrow('offline')
  })

  it('fills a row with as many tiles as fit, a wide one taking two places', () => {
    const tiles: { key: string; wide?: boolean }[] = [{ key: 'a' }, { key: 'b', wide: true }, { key: 'c', wide: true }, { key: 'd' }]
    expect(fitRow(tiles, 4).map((tile) => tile.key)).toEqual(['a', 'b'])
    expect(fitRow(tiles.slice(1), 4).map((tile) => tile.key)).toEqual(['b', 'c'])
    expect(fitRow(tiles.slice(0, 1).concat(tiles.slice(3)), 4)).toHaveLength(2)
  })

  it('shows the featured tiles first in a row', () => {
    const tiles = ['a', 'b', 'c', 'd', 'e', 'f'].map((key) => ({ key }))
    expect(rowOf([{ tiles: tiles.slice(0, 3) }, { tiles: tiles.slice(3) }, { tiles: null }], ['e', 'b'], 4).map((tile) => tile.key)).toEqual(['e', 'b', 'a', 'c'])
  })
})

describe('"Zuletzt verwendet"', () => {
  beforeEach(() => localStorage.clear())

  it('keeps the newest first, each once, at most twelve', () => {
    rememberRecent('a')
    rememberRecent('b')
    expect(rememberRecent('a')).toEqual(['a', 'b'])
    for (let index = 0; index < 20; index++) rememberRecent(`t${index}`)
    const keys = recentKeys()
    expect(keys).toHaveLength(RECENT_MAX)
    expect(keys[0]).toBe('t19')
    expect(keys).not.toContain('a')
  })

  it('ignores what is not a list of keys', () => {
    localStorage.setItem('nexdesign.elements.recent', '{"a":1}')
    expect(Array.isArray(recentKeys())).toBe(true)
    localStorage.setItem('nexdesign.elements.recent', '["a",2,"b"]')
    expect(recentKeys()).toEqual(['a', 'b'])
  })
})

describe('dropping an image on a frame inside a group', () => {
  const cell = (id: string, x: number): Element => ({ id, type: 'frame', name: '', shape: 'rect', x, y: 10, width: 40, height: 80, rotation: 0, opacity: 1 })
  const strip = (rotation = 0): Element => ({ id: 'g', type: 'group', name: '', x: 100, y: 100, width: 100, height: 100, rotation, opacity: 1, children: [shape({ id: 'bg', width: 100, height: 100 }), cell('c1', 5), cell('c2', 55)] })

  it('finds the cell under the point and the group that holds it', () => {
    const found = frameAtPoint([strip()], { x: 180, y: 150 })!
    expect(found.frame.id).toBe('c2')
    expect(found.top.id).toBe('g')
    expect(frameAtPoint([strip()], { x: 150, y: 105 })).toBeNull()
    expect(frameAtPoint([strip()], { x: 50, y: 50 })).toBeNull()
  })

  it('follows the turn of the group', () => {
    // Turned by 180°, the right cell lies on the left.
    expect(frameAtPoint([strip(180)], { x: 120, y: 150 })!.frame.id).toBe('c2')
    expect(frameAtPoint([strip(180)], { x: 180, y: 150 })!.frame.id).toBe('c1')
  })

  it('passes over hidden and locked elements', () => {
    expect(frameAtPoint([{ ...strip(), hidden: true }], { x: 180, y: 150 })).toBeNull()
    expect(frameAtPoint([strip(), { ...cell('top', 150), locked: true }], { x: 180, y: 150 })!.frame.id).toBe('c2')
  })

  it('changes only that cell and leaves the rest as it was', () => {
    const other = shape({ id: 'o' })
    const before = [other, strip()]
    const after = patchDeep(before, 'c2', (element) => ({ ...element, name: 'Bild' }))
    expect(after[0]).toBe(other)
    expect(after[1].children![2].name).toBe('Bild')
    expect(after[1].children![1]).toBe(before[1].children![1])
    expect(patchDeep(before, 'none', (element) => element)[1]).toBe(before[1])
  })
})
