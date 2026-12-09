/**
 * Text in a shape: a shape keeps a text field of its own under ``text`` (the same fields as a text element: style,
 * paragraphs, align, lineHeight, letterSpacing, caps, effect). It is written in the middle of the shape, in the room the
 * outline leaves (an ellipse less than a rectangle), and turns with the shape.
 *
 * The workbench types into it like into a text field: ``shapeTextField`` gives that field as a text element in page
 * coordinates, ``withShapeText`` takes what was typed back into the shape.
 */
import type { Element } from '../model'
import { shapeDef } from '../shapes/registry'
import { firstColor, isGradient, type Paint } from './paint'
import { blank, drawText, textHeight, textOf, textReady, type TextFields } from './text'

export type Room = { x: number; y: number; width: number; height: number }

/** The fields kept in a shape's text (the rest of a text element's fields belong to the shape). */
const TEXT_KEYS = ['style', 'paragraphs', 'align', 'lineHeight', 'letterSpacing', 'caps', 'effect'] as const

/** The part of the box (x, y, width, height as parts of 1) that each outline leaves for text. */
const ROOM: Record<string, [number, number, number, number]> = {
  ellipse: [0.146, 0.146, 0.708, 0.708],
  triangle: [0.24, 0.46, 0.52, 0.5],
  diamond: [0.25, 0.25, 0.5, 0.5],
  hexagon: [0.16, 0.06, 0.68, 0.88],
  star: [0.3, 0.36, 0.4, 0.4],
  arrow: [0.02, 0.3, 0.74, 0.4],
  speech: [0, 0, 1, 0.78],
}

/** A room of its own as a shape of "Formen" keeps it: x, y, width, height as parts of the box, inside it. */
export function isRoom(value: unknown): value is [number, number, number, number] {
  if (!Array.isArray(value) || value.length !== 4 || !value.every((one) => typeof one === 'number' && Number.isFinite(one))) return false
  const [x, y, w, h] = value as number[]
  return x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1.0001 && y + h <= 1.0001
}

/** Whether ``element`` is a shape that can hold a text (basic shapes, shapes from Canva and the library). */
export function takesText(element: Element | null | undefined): element is Element & { type: 'shape' } {
  return !!element && element.type === 'shape'
}

/** Whether ``element`` holds a text that is not empty. */
export function hasShapeText(element: Element | null | undefined): boolean {
  if (!takesText(element) || !element.text || typeof element.text !== 'object') return false
  return !blank(textOf(element.text as Record<string, unknown>).paragraphs)
}

/** The room for text inside a shape, in its own box; a small margin keeps the letters off the outline. */
export function shapeTextRoom(element: Element): Room {
  const w = Math.max(1, element.width)
  const h = Math.max(1, element.height)
  let part: [number, number, number, number] = [0, 0, 1, 1]
  if (typeof element.lib === 'string') {
    const def = shapeDef(element.lib)
    // A text box of its own, or that of the basic shape it is drawn after.
    if (def?.text) part = [def.text.x, def.text.y, def.text.w, def.text.h]
    else if (def?.native && ROOM[def.native]) part = ROOM[def.native]
  } else if (element.shape === 'path' && isRoom(element.room)) part = element.room
  else if (typeof element.shape === 'string' && ROOM[element.shape]) part = ROOM[element.shape]
  const x = part[0] * w
  const y = part[1] * h
  const rw = part[2] * w
  const rh = part[3] * h
  const margin = Math.max(2, Math.min(16, rw * 0.08, rh * 0.08))
  return { x: x + margin, y: y + margin, width: Math.max(1, rw - 2 * margin), height: Math.max(1, rh - 2 * margin) }
}

function lightness(color: string): number {
  const hex = color.replace('#', '')
  const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex.slice(0, 6)
  const n = parseInt(full, 16)
  if (!Number.isFinite(n)) return 1
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
}

/** The colour of a new text in a shape: white on a dark fill, ink on a light one (or none). */
export function shapeTextColor(element: Element): string {
  const fill = element.fill as Paint | 'none' | undefined
  if (!fill || fill === 'none') return '#14141a'
  const color = isGradient(fill) ? fill.from : firstColor(fill)
  return /^#[0-9a-f]{3,8}$/i.test(color) && lightness(color) < 0.55 ? '#ffffff' : '#14141a'
}

/** The size of a new text in a shape: to the shape's size, between 12 and 40. */
export function shapeTextSize(element: Element): number {
  const room = shapeTextRoom(element)
  return Math.round(Math.max(12, Math.min(40, Math.min(room.width, room.height * 2) / 6)))
}

/** The raw text fields a shape keeps, or new ones for a shape without text (centred, sized and coloured for it). */
export function shapeTextRaw(element: Element): Record<string, unknown> {
  if (element.text && typeof element.text === 'object') return element.text as Record<string, unknown>
  return { style: { size: shapeTextSize(element), color: shapeTextColor(element) }, paragraphs: [], align: 'center' }
}

/** The text fields of a shape, read as a text element's. */
export function shapeTextFields(element: Element): TextFields {
  return textOf(shapeTextRaw(element))
}

/**
 * The shape's text as a text element on the page: where it stands (in the middle of the room, turned with the shape),
 * with the shape's id. The workbench types into it and draws its frame.
 */
export function shapeTextField(element: Element): Element {
  const room = shapeTextRoom(element)
  const raw = shapeTextRaw(element)
  const fields = textOf(raw)
  const height = textHeight(fields, room.width)
  // The middle of the text in the shape's box, then turned around the shape's middle onto the page.
  const dx = room.x + room.width / 2 - element.width / 2
  const dy = room.y + room.height / 2 - element.height / 2
  const turn = ((element.rotation || 0) * Math.PI) / 180
  const cx = element.x + element.width / 2 + dx * Math.cos(turn) - dy * Math.sin(turn)
  const cy = element.y + element.height / 2 + dx * Math.sin(turn) + dy * Math.cos(turn)
  const field: Element = { id: element.id, type: 'text', name: element.name, x: cx - room.width / 2, y: cy - height / 2, width: room.width, height, rotation: element.rotation || 0, opacity: 1 }
  for (const key of TEXT_KEYS) if (raw[key] !== undefined) field[key] = raw[key]
  return field
}

/**
 * The shape with ``change`` in its text (what was typed, a format from the bar). A text taller than the room makes the
 * shape taller, around the same top. Only the fields of a text are taken from ``change``.
 */
export function withShapeText(element: Element, change: Record<string, unknown>): Element {
  const raw: Record<string, unknown> = { ...shapeTextRaw(element) }
  for (const key of TEXT_KEYS) if (key in change) raw[key] = change[key]
  for (const key of Object.keys(raw)) if (raw[key] === undefined) delete raw[key]
  const next: Element = { ...element, text: raw }
  return grownForText(next)
}

/**
 * The shape as large as its text needs (never smaller than it is). While typing it grows downwards, around the same
 * top; ``evenly`` grows width and height alike around its middle (another outline with less room, "Form tauschen").
 */
export function grownForText(element: Element, evenly = false): Element {
  if (!hasShapeText(element)) return element
  const fields = shapeTextFields(element)
  const fits = (one: Element) => {
    const room = shapeTextRoom(one)
    return { need: textHeight(fields, room.width), room }
  }
  const first = fits(element)
  if (first.need <= first.room.height + 0.5) return element
  if (evenly) {
    // Wider rooms wrap less: grow step by step until the text fits.
    let factor = 1
    let next = element
    for (let i = 0; i < 12; i++) {
      const now = fits(next)
      if (now.need <= now.room.height + 0.5) break
      factor *= Math.max(1.04, Math.min(2, Math.sqrt(now.need / Math.max(1, now.room.height))))
      const width = element.width * factor
      const height = element.height * factor
      next = { ...element, width, height, x: element.x + (element.width - width) / 2, y: element.y + (element.height - height) / 2 }
    }
    return { ...next, width: Math.ceil(next.width), height: Math.ceil(next.height) }
  }
  // The room is a part of the height plus a margin: grow until the text fits (a few steps, the margin is capped).
  let height = element.height
  for (let i = 0; i < 4; i++) {
    const now = shapeTextRoom({ ...element, height })
    if (first.need <= now.height + 0.5) break
    height = height * (first.need / Math.max(1, now.height)) + 1
  }
  return { ...element, height: Math.ceil(height) }
}

/** Whether ``element`` is a shape that keeps a text field (also an empty one while it is typed into). */
export function holdsText(element: Element | null | undefined): element is Element & { type: 'shape' } {
  return takesText(element) && !!element.text && typeof element.text === 'object'
}

/** The shape with the text fields of ``field`` (its text as ``shapeTextField`` gave it, changed). */
export function fromShapeField(element: Element, field: Element): Element {
  const change: Record<string, unknown> = {}
  for (const key of TEXT_KEYS) change[key] = field[key]
  return withShapeText(element, change)
}

/** The shape without its text (a text typed empty). */
export function withoutShapeText(element: Element): Element {
  const next = { ...element }
  delete next.text
  return next
}

/** Whether the fonts of a shape's text are there to draw it. */
export function shapeTextReady(element: Element): boolean {
  return !hasShapeText(element) || textReady(shapeTextFields(element))
}

/** Writes a shape's text into its box (the canvas stands at the shape's top left corner, turned with it). */
export function drawShapeText(ctx: CanvasRenderingContext2D, element: Element): void {
  if (!hasShapeText(element)) return
  const fields = shapeTextFields(element)
  if (!textReady(fields)) return
  const room = shapeTextRoom(element)
  const height = textHeight(fields, room.width)
  ctx.save()
  ctx.translate(room.x, room.y + (room.height - height) / 2)
  drawText(ctx, fields, room.width, height)
  ctx.restore()
}
