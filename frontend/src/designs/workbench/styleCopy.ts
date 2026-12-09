/**
 * "Stil kopieren" (a paint roller): the look of one element, without its words, picture, place or size, put onto
 * another. The same kind takes the whole look; another kind takes what it can of it: the main colour (letters, fill,
 * line, icon) and the opacity.
 */
import type { Element } from '../model'
import { strokeOf } from '../render/draw'
import { firstColor, isGradient, type Paint } from '../render/paint'
import { plainText, styleAll, styleAt, textOf, type TextStyle } from '../render/text'
import { fitText } from './ops'

export type StyleKind = 'text' | 'shape' | 'image' | 'line' | 'draw' | 'icon' | 'qr'

export type CopiedStyle = {
  kind: StyleKind
  /** The fields the same kind takes over. */
  fields: Record<string, unknown>
  /** The main colour, for other kinds. */
  color: string | null
  opacity: number
}

const IMAGE_KEYS = ['filter', 'strength', 'brightness', 'contrast', 'saturation', 'grayscale', 'adjust', 'duotone', 'radius', 'stroke', 'shadow'] as const

/** The kind of look an element has; ``null`` for what has none to copy (a group, a table, a chart). */
export function styleKind(element: Element): StyleKind | null {
  switch (element.type) {
    case 'text':
      return 'text'
    case 'image':
      return 'image'
    case 'frame':
      return typeof element.image === 'string' && element.image ? 'image' : 'shape'
    case 'shape':
      return 'shape'
    case 'line':
      return 'line'
    case 'draw':
      return 'draw'
    case 'icon':
      return 'icon'
    case 'qr':
      return 'qr'
    default:
      return null
  }
}

function pick(element: Element, keys: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const key of keys) out[key] = element[key] === undefined ? undefined : structuredClone(element[key])
  return out
}

function paintColor(paint: unknown): string | null {
  if (isGradient(paint)) return paint.from
  return typeof paint === 'string' && paint !== 'none' ? paint : null
}

/** The look of an element, or ``null`` when it has none to copy. */
export function pickStyle(element: Element): CopiedStyle | null {
  const kind = styleKind(element)
  if (!kind) return null
  const opacity = typeof element.opacity === 'number' ? element.opacity : 1
  switch (kind) {
    case 'text': {
      const fields = textOf(element)
      const all = plainText(fields.paragraphs).length
      // What every letter shares; where the letters differ, the field's own.
      const shared = styleAt(fields.paragraphs, fields.style, 0, Math.max(1, all))
      const style = { ...fields.style, ...shared } as Required<TextStyle>
      return {
        kind,
        fields: { style, align: fields.align, lineHeight: fields.lineHeight, letterSpacing: fields.letterSpacing, effect: fields.effect ? structuredClone(fields.effect) : null, caps: fields.caps },
        color: firstColor(style.color),
        opacity,
      }
    }
    case 'shape':
      return { kind, fields: pick(element, ['fill', 'stroke', 'radius', 'shadow']), color: paintColor(element.fill) ?? strokeOf(element)?.color ?? null, opacity }
    case 'image':
      return { kind, fields: pick(element, IMAGE_KEYS), color: strokeOf(element)?.color ?? null, opacity }
    case 'line':
      return { kind, fields: pick(element, ['stroke', 'round', 'start', 'end', 'shadow']), color: strokeOf(element)?.color ?? null, opacity }
    case 'draw':
      return { kind, fields: pick(element, ['stroke', 'shadow']), color: strokeOf(element)?.color ?? null, opacity }
    case 'icon':
      return { kind, fields: pick(element, ['color', 'strokeWidth', 'fill', 'shadow']), color: paintColor(element.color), opacity }
    case 'qr':
      return { kind, fields: pick(element, ['color', 'shadow']), color: paintColor(element.color), opacity }
  }
}

function withFields(element: Element, fields: Record<string, unknown>): Element {
  const next: Element = { ...element }
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) delete next[key]
    else next[key] = structuredClone(value)
  }
  return next
}

/** ``element`` with the copied look; a locked element stays as it is. */
export function applyStyle(element: Element, copied: CopiedStyle): Element {
  const kind = styleKind(element)
  if (!kind || element.locked) return element
  const base: Element = { ...element, opacity: copied.opacity }
  const color = copied.color
  if (kind === copied.kind) {
    if (kind === 'text') {
      const { style, ...rest } = copied.fields
      const styled = styleAll(textOf(base), style as TextStyle)
      return fitText(withFields({ ...base, ...styled }, rest))
    }
    // A line keeps its own direction of arrows when only its look comes; its ends are part of the look.
    return withFields(base, copied.fields)
  }
  if (!color) return base
  switch (kind) {
    case 'text':
      return fitText({ ...base, ...styleAll(textOf(base), { color: color as Paint }) })
    case 'shape':
      return { ...base, fill: color }
    case 'line':
    case 'draw': {
      const stroke = strokeOf(base)
      return stroke ? { ...base, stroke: { ...stroke, color } } : base
    }
    case 'icon':
    case 'qr':
      return { ...base, color }
    default:
      return base
  }
}
