/**
 * "Form tauschen": a shape takes another outline (a basic shape or one of the library) and keeps everything else –
 * its place, size, turn, colour, border, corners, shadow, text and name of its own. Only when the new outline has too
 * little room for the text does the shape grow, evenly around its middle.
 */
import type { Element } from '../model'
import { strokeOf } from '../render/draw'
import { grownForText } from '../render/shapeText'

/** The fields that make a shape's outline; everything else stays when it is swapped. */
export const OUTLINE_KEYS = ['shape', 'lib', 'look', 'path', 'view', 'paths', 'keepRatio', 'room'] as const

/** Whether ``element`` can take another outline ("Form tauschen"): a shape, not locked. */
export function canSwap(element: Element | null | undefined): element is Element {
  return !!element && element.type === 'shape' && !element.locked
}

/**
 * ``element`` with the outline of ``from`` (a new shape as the side part would place it). The name follows when it was
 * the name of the old outline (``oldName``); a fill that would leave a basic shape invisible takes the new one's.
 */
export function swapShape(element: Element, from: Element, oldName?: string): Element {
  const next: Element = { ...element }
  for (const key of OUTLINE_KEYS) {
    if (from[key] === undefined) delete next[key]
    else next[key] = structuredClone(from[key])
  }
  const invisible = next.fill === undefined || (next.fill === 'none' && !strokeOf(next) && typeof next.lib !== 'string')
  if (invisible && from.fill !== undefined) next.fill = from.fill
  if (typeof from.name === 'string' && (!element.name || element.name === oldName)) next.name = from.name
  // An outline with less room for the text (a star after a rectangle) grows evenly around its middle until it holds it.
  return grownForText(next, true)
}
