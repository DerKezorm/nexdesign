// Shape tools (Formen): rounded corners of every shape, swapping a shape's outline, swapping a line's ends and text
// in shapes — the parts that work without a screen.
import { describe, expect, it } from 'vitest'

import type { Element } from '../model'
import { canRound, cornersOf, cornersPatch, polygonPoints, roundedOutline, roundedPolygon, SHARP, straightOutlines } from '../render/corners'
import { swappedEnds } from '../render/lines'
import {
  fromShapeField,
  grownForText,
  hasShapeText,
  holdsText,
  shapeTextColor,
  shapeTextField,
  shapeTextFields,
  shapeTextRoom,
  shapeTextSize,
  takesText,
  withShapeText,
  withoutShapeText,
} from '../render/shapeText'
import { plainText, textHeight, textOf } from '../render/text'
import { canSwap, swapShape } from './formen'
import * as ops from './ops'

const shape = (more: Partial<Element> = {}): Element => ({ id: 's1', type: 'shape', name: 'Rechteck', shape: 'rect', x: 100, y: 50, width: 200, height: 100, rotation: 0, opacity: 1, fill: '#84cc16', radius: 0, ...more })
const words = (text: string) => ({ paragraphs: [{ runs: [{ text }] }] })
const arcs = (d: string | null) => (d ?? '').match(/A/g)?.length ?? 0

describe('rounded corners', () => {
  it('rounds every corner of a square, turning clockwise on the screen', () => {
    const d = roundedPolygon([[0, 0], [100, 0], [100, 100], [0, 100]], 10)
    expect(d.startsWith('M0 10A10 10 0 0 1 10 0')).toBe(true)
    expect(arcs(d)).toBe(4)
    expect(d.endsWith('Z')).toBe(true)
  })

  it('gives a corner no more than half of its shorter edge', () => {
    const d = roundedPolygon([[0, 0], [200, 0], [200, 50], [0, 50]], 1000)
    expect(d).toContain('A25 25')
    expect(d).not.toContain('A1000')
  })

  it('leaves straight runs and a radius of 0 as they are', () => {
    expect(arcs(roundedPolygon([[0, 0], [50, 0], [100, 0], [100, 100], [0, 100]], 10))).toBe(4)
    expect(arcs(roundedPolygon([[0, 0], [100, 0], [0, 100]], 0))).toBe(0)
  })

  it('rounds all basic shapes with straight edges, but not the ellipse', () => {
    expect(arcs(roundedOutline('triangle', 100, 100, 8))).toBe(3)
    expect(arcs(roundedOutline('star', 100, 100, 4))).toBe(10)
    expect(arcs(roundedOutline('arrow', 160, 100, 6))).toBe(7)
    expect(arcs(roundedOutline('speech', 160, 100, 6))).toBe(7)
    expect(arcs(roundedOutline('hexagon', 120, 100, 6))).toBe(6)
    expect(roundedOutline('ellipse', 100, 100, 8)).toBeNull()
    expect(roundedOutline('triangle', 100, 100, 0)).toBeNull()
    expect(polygonPoints('ellipse', 10, 10)).toBeNull()
  })

  it('rounds the corners of a path from Canva made of straight lines, in the size of the shape', () => {
    const d = roundedOutline('path', 200, 100, 5, { d: 'M0 0H10V10H0Z', view: [10, 10] })
    expect(arcs(d)).toBe(4)
    expect(d).toContain('195 0')
    expect(roundedOutline('path', 200, 100, 5, { d: 'M0 0C5 5 10 0 10 10Z', view: [10, 10] })).toBeNull()
  })

  it('reads straight paths, also relative ones and several outlines', () => {
    expect(straightOutlines('m0 0l10 0l0 10z')).toEqual([[[0, 0], [10, 0], [10, 10]]])
    expect(straightOutlines('M0 0H4V4H0ZM10 10h4v4h-4z')).toHaveLength(2)
    expect(straightOutlines('M0 0Q5 5 10 0Z')).toBeNull()
  })

  it('offers corners to shapes and frames with straight edges only', () => {
    expect(canRound(shape({ shape: 'triangle' }))).toBe(true)
    expect(canRound(shape({ shape: 'ellipse' }))).toBe(false)
    expect(canRound(shape({ lib: 'flow/process', shape: undefined }))).toBe(false)
    expect(canRound({ type: 'frame' })).toBe(false)
    expect(canRound({ type: 'frame', shape: 'hexagon' })).toBe(true)
    expect(canRound(shape({ shape: 'path', path: 'M0 0H10V10Z', view: [10, 10] }))).toBe(true)
    expect(canRound(shape({ shape: 'path', path: 'M0 0C1 1 2 2 3 3Z', view: [10, 10] }))).toBe(false)
  })

  it('shows the rounding a round rectangle has built in, and keeps it sharp at 0', () => {
    expect(cornersOf(shape({ shape: 'round' }))).toBe(24)
    expect(cornersOf(shape({ shape: 'round', radius: 8 }))).toBe(8)
    expect(cornersPatch(shape({ shape: 'round' }), 0)).toEqual({ radius: SHARP })
    expect(cornersPatch(shape(), 0)).toEqual({ radius: 0 })
    expect(cornersPatch(shape(), 12)).toEqual({ radius: 12 })
    expect(cornersOf(shape({ shape: 'round', radius: SHARP }))).toBe(SHARP)
  })
})

describe('swap the ends of a line', () => {
  it('puts each end where the other was', () => {
    expect(swappedEnds({ start: 'none', end: 'arrow' })).toEqual({ start: 'arrow', end: 'none' })
    expect(swappedEnds({ start: 'circle' })).toEqual({ start: 'none', end: 'circle' })
  })
})

describe('swap a shape', () => {
  const library: Element = { id: 'new', type: 'shape', name: 'Prozess', lib: 'flow/process', look: 'sketch', keepRatio: true, x: 0, y: 0, width: 10, height: 10, rotation: 0, opacity: 1, fill: 'none' }

  it('takes the new outline and keeps place, size, colour, border, corners and text', () => {
    const old = shape({ rotation: 30, stroke: { color: '#000000', width: 2, style: 'solid' }, radius: 6, shadow: { kind: 'drop' }, text: { ...words('Hallo') } })
    const next = swapShape(old, library, 'Rechteck')
    expect(next).toMatchObject({ id: 's1', x: 100, y: 50, width: 200, height: 100, rotation: 30, fill: '#84cc16', radius: 6, lib: 'flow/process', look: 'sketch', keepRatio: true })
    expect(next.stroke).toEqual(old.stroke)
    expect(next.shadow).toEqual(old.shadow)
    expect(next.text).toEqual(old.text)
    expect('shape' in next).toBe(false)
  })

  it('leaves the library for a basic shape again', () => {
    const back = swapShape(swapShape(shape(), library, 'Rechteck'), shape({ id: 'x', shape: 'triangle', name: 'Dreieck' }), 'Prozess')
    expect(back.shape).toBe('triangle')
    expect('lib' in back).toBe(false)
    expect('look' in back).toBe(false)
    expect('keepRatio' in back).toBe(false)
  })

  it('grows evenly around its middle only when the new outline has too little room for the text', () => {
    const long = shape({ text: { ...words('Sommerfest am See mit Musik und Grill'), style: { size: 30 }, align: 'center' } })
    const fits = withShapeText(long, {})
    const star = swapShape(fits, shape({ id: 'x', shape: 'star', name: 'Stern' }), 'Rechteck')
    expect(star.height).toBeGreaterThan(fits.height)
    expect(star.width / star.height).toBeCloseTo(fits.width / fits.height, 1)
    expect(star.x + star.width / 2).toBeCloseTo(fits.x + fits.width / 2, 0)
    expect(star.y + star.height / 2).toBeCloseTo(fits.y + fits.height / 2, 0)
    // Not more than it needs: the text fits, a little smaller would not.
    const room = shapeTextRoom(star)
    expect(textHeight(shapeTextFields(star), room.width)).toBeLessThanOrEqual(room.height + 0.5)
    expect(star.height).toBeLessThan(fits.height * 4)
    expect(swapShape(shape({ text: words('Hi') }), shape({ id: 'x', shape: 'triangle' })).height).toBe(100)
  })

  it('renames only a shape that had the name of its outline', () => {
    expect(swapShape(shape(), library, 'Rechteck').name).toBe('Prozess')
    expect(swapShape(shape({ name: 'Logo-Feld' }), library, 'Rechteck').name).toBe('Logo-Feld')
  })

  it('gives a basic shape without fill and border the new fill, so it does not vanish', () => {
    const empty = shape({ fill: 'none' })
    expect(swapShape(empty, shape({ id: 'x', shape: 'star', fill: '#84cc16' })).fill).toBe('#84cc16')
    expect(swapShape({ ...empty, stroke: { color: '#000000', width: 2, style: 'solid' } }, shape({ id: 'x', shape: 'star' })).fill).toBe('none')
  })

  it('swaps shapes only, and not locked ones', () => {
    expect(canSwap(shape())).toBe(true)
    expect(canSwap(shape({ locked: true }))).toBe(false)
    expect(canSwap({ ...shape(), type: 'frame' })).toBe(false)
    expect(canSwap(null)).toBe(false)
  })
})

describe('text in shapes', () => {
  it('leaves room inside the outline: less in an ellipse, only the body of a speech bubble', () => {
    const rect = shapeTextRoom(shape())
    const ellipse = shapeTextRoom(shape({ shape: 'ellipse' }))
    const speech = shapeTextRoom(shape({ shape: 'speech' }))
    expect(rect.width).toBeGreaterThan(ellipse.width)
    expect(ellipse.x).toBeGreaterThan(rect.x)
    expect(speech.y + speech.height).toBeLessThanOrEqual(78)
    expect(rect.x + rect.width).toBeLessThanOrEqual(200)
  })

  it('gives a basic shape of the library the room of the shape it is drawn after', () => {
    const library = shapeTextRoom(shape({ shape: undefined, lib: 'basic/triangle' }))
    expect(library).toEqual(shapeTextRoom(shape({ shape: 'triangle' })))
    expect(library.width).toBeLessThan(150)
  })

  it('sizes and colours a new text for its shape', () => {
    expect(shapeTextColor(shape({ fill: '#14141a' }))).toBe('#ffffff')
    expect(shapeTextColor(shape({ fill: '#fde68a' }))).toBe('#14141a')
    expect(shapeTextColor(shape({ fill: 'none' }))).toBe('#14141a')
    expect(shapeTextSize(shape({ width: 2000, height: 2000 }))).toBe(40)
    expect(shapeTextSize(shape({ width: 20, height: 20 }))).toBe(12)
    const field = shapeTextField(shape({ fill: '#14141a' }))
    expect(textOf(field).align).toBe('center')
    expect(textOf(field).style.color).toBe('#ffffff')
  })

  it('stands the text field in the middle of the shape, turned with it', () => {
    const flat = shapeTextField(shape({ text: { ...words('Hallo'), align: 'center' } }))
    expect(flat.id).toBe('s1')
    expect(flat.type).toBe('text')
    expect(flat.x + flat.width / 2).toBeCloseTo(200)
    expect(flat.y + flat.height / 2).toBeCloseTo(100)
    // A speech bubble writes above its tail; turned by 90°, "above" goes to the right of the middle.
    const bubble = shape({ shape: 'speech', rotation: 90, text: words('Hallo') })
    const turned = shapeTextField(bubble)
    expect(turned.rotation).toBe(90)
    expect(turned.x + turned.width / 2).toBeGreaterThan(200 + 1)
    expect(turned.y + turned.height / 2).toBeCloseTo(100)
  })

  it('keeps what was typed and grows the shape downwards when it does not fit', () => {
    const typed = withShapeText(shape({ height: 40 }), { ...words('Ein langer Text, der in einem flachen Rechteck keinen Platz hat und umbrechen muss'), style: { size: 30 } })
    expect(plainText(textOf(typed.text as Record<string, unknown>).paragraphs)).toContain('langer Text')
    expect(typed.height).toBeGreaterThan(40)
    expect(typed.y).toBe(50)
    const short = withShapeText(shape(), words('Hi'))
    expect(short.height).toBe(100)
    expect(grownForText(shape({ height: 10 }))).toEqual(shape({ height: 10 }))
  })

  it('tells a shape with text from one with an empty text field, and drops the empty one', () => {
    const typing = withShapeText(shape(), { paragraphs: [] })
    expect(holdsText(typing)).toBe(true)
    expect(hasShapeText(typing)).toBe(false)
    expect(hasShapeText(withShapeText(shape(), words('A')))).toBe(true)
    expect('text' in withoutShapeText(typing)).toBe(false)
    expect(takesText({ ...shape(), type: 'frame' })).toBe(false)
  })

  it('takes only the fields of a text back from the field', () => {
    const one = shape({ text: { ...words('A'), align: 'center' } })
    const field = { ...shapeTextField(one), align: 'right', x: 999, rotation: 45 }
    const back = fromShapeField(one, field)
    expect(back.x).toBe(100)
    expect(back.rotation).toBe(0)
    expect((back.text as Record<string, unknown>).align).toBe('right')
    expect((back.text as Record<string, unknown>).x).toBeUndefined()
  })

  it('lets the bar format the text of a chosen shape, also with texts and in groups', () => {
    const one = shape({ text: words('Hallo') })
    const plain = shape({ id: 's2' })
    expect(ops.textsIn([one, plain]).map((element) => element.id)).toEqual(['s1'])
    const bold = ops.patchTexts([one, plain], ['s1', 's2'], (element) => ({ ...element, style: { ...textOf(element).style, bold: true } }))
    expect(textOf(bold[0].text as Record<string, unknown>).style.bold).toBe(true)
    expect(bold[1]).toBe(plain)
    const locked = { ...one, locked: true }
    expect(ops.patchTexts([locked], ['s1'], (element) => ({ ...element, align: 'right' }))[0]).toBe(locked)
  })
})
