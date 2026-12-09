/**
 * The document of a design, as `backend/app/services/document.py` keeps it: the format, the pages and their elements.
 * Lengths are design pixels (a pixel of a px format, 1/96 inch of a mm or in format); the workbench shows them in the
 * unit of the format. Fields of its own that an element kind adds stay untouched here.
 */
import type { Unit } from './api'

export const SCHEMA = 1
export const MAX_PAGES = 100

export type Element = {
  id: string
  type: string
  name: string
  x: number
  y: number
  width: number
  height: number
  rotation: number
  opacity: number
  locked?: boolean
  hidden?: boolean
  /** Shapes, frames, the page: a colour code, "none" or a gradient (``render/paint.ts``). */
  fill?: unknown
  children?: Element[]
  [key: string]: unknown
}

/** ``background`` is a colour code; a gradient stands in ``fill`` with its first colour as background.
 * ``notes`` are the speaker's notes of the page, for the presenter view. ``guides`` are the page's "Hilfslinien" (``workbench/guides.ts``), ``animation`` how its elements come in and ``transition`` how it
 * comes after the page before it (``present/animation.ts``). */
export type Page = {
  id: string
  name: string
  background: string
  fill?: unknown
  notes?: string
  /** "Seite ausblenden": left out when presenting, for guests and in downloads (``hidden.ts``). */
  hidden?: boolean
  guides?: { x: number[]; y: number[] }
  animation?: unknown
  transition?: unknown
  /** "Seitendauer" in seconds (``present/animation.ts``); without it the page lasts as long as its animations. */
  duration?: number
  elements: Element[]
}
export type DesignFormat = { key: string; width: number; height: number; unit: Unit }
export type DesignDocument = { schema: number; format: DesignFormat; pages: Page[] }

/** Design pixels per unit. */
export const PX_PER: Record<Unit, number> = { px: 1, mm: 96 / 25.4, in: 96 }
/** The bounds of an own size. */
export const BOUNDS: Record<Unit, [number, number]> = { px: [40, 8000], mm: [10, 2000], in: [0.4, 80] }
/** The fixed step of the grid, in the unit of the format. */
export const GRID_STEP: Record<Unit, number> = { px: 10, mm: 5, in: 0.25 }

export function pagePx(format: DesignFormat): { width: number; height: number } {
  const factor = PX_PER[format.unit]
  return { width: format.width * factor, height: format.height * factor }
}

export function newId(prefix = ''): string {
  const bytes = new Uint8Array(8)
  crypto.getRandomValues(bytes)
  return prefix + Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function blankPage(): Page {
  return { id: newId('p'), name: '', background: '#ffffff', elements: [] }
}

/** An element and everything in it with new ids (a copy, pasting). */
export function withNewIds(element: Element): Element {
  return {
    ...structuredClone(element),
    id: newId('e'),
    children: element.children?.map(withNewIds),
  }
}

/** A copy of a page with new ids for it and its elements. Each element keeps the id it was copied from in ``twin``,
 * so the transition "Gleiten" moves it from its original (``present/glide.ts``). */
export function copyPage(page: Page): Page {
  return { ...structuredClone(page), id: newId('p'), elements: page.elements.map((element) => ({ ...withNewIds(element), twin: typeof element.twin === 'string' ? element.twin : element.id })) }
}

// ---- Numbers --------------------------------------------------------------------------------------------------------

/**
 * A number as people type it: comma and point are both the decimal sign, units ("°",
 * "%", "px", "mm", "in") and blanks are passed over. `null` for nonsense or nothing.
 */
export function parseNumber(text: string): number | null {
  const cleaned = text.replace(/\s+/g, '').replace(/(px|mm|in|°|%)$/i, '').replace(',', '.')
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(cleaned)) return null
  const value = Number(cleaned)
  return Number.isFinite(value) ? value : null
}

/** The turn in 0 to 359.99… degrees (−90 is 270). */
export function normalizeRotation(value: number): number {
  const turned = ((value % 360) + 360) % 360
  return Math.round(turned * 100) / 100
}

/** An own size as typed: the number, or why it is not one (`missing`, `invalid`, `bounds`). */
export function parseSize(text: string, unit: Unit): { value: number | null; problem: '' | 'missing' | 'invalid' | 'bounds' } {
  if (!text.trim()) return { value: null, problem: 'missing' }
  const value = parseNumber(text.replace(/(px|mm|in)$/i, ''))
  if (value === null || value <= 0) return { value: null, problem: 'invalid' }
  if (unit === 'px' && !Number.isInteger(value)) return { value: null, problem: 'invalid' }
  const [low, high] = BOUNDS[unit]
  if (value < low || value > high) return { value, problem: 'bounds' }
  return { value, problem: '' }
}

/** A length in the unit of the format, rounded as the fields show it. */
export function toUnit(px: number, unit: Unit): number {
  const value = px / PX_PER[unit]
  const digits = unit === 'px' ? 0 : unit === 'mm' ? 1 : 2
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

export function fromUnit(value: number, unit: Unit): number {
  return value * PX_PER[unit]
}

/** A number in the language of the page (a comma in German). */
export function shown(value: number, lang: string, digits = 2): string {
  return new Intl.NumberFormat(lang, { maximumFractionDigits: digits }).format(value)
}

// ---- Geometry -------------------------------------------------------------------------------------------------------

export type Box = { x: number; y: number; width: number; height: number }

/** The box around an element once it is turned around its centre. */
export function boundsOf(element: Pick<Element, 'x' | 'y' | 'width' | 'height' | 'rotation'>): Box {
  const angle = ((element.rotation || 0) * Math.PI) / 180
  const cos = Math.abs(Math.cos(angle))
  const sin = Math.abs(Math.sin(angle))
  const width = element.width * cos + element.height * sin
  const height = element.width * sin + element.height * cos
  const cx = element.x + element.width / 2
  const cy = element.y + element.height / 2
  return { x: cx - width / 2, y: cy - height / 2, width, height }
}

export function unionOf(boxes: Box[]): Box {
  const left = Math.min(...boxes.map((box) => box.x))
  const top = Math.min(...boxes.map((box) => box.y))
  const right = Math.max(...boxes.map((box) => box.x + box.width))
  const bottom = Math.max(...boxes.map((box) => box.y + box.height))
  return { x: left, y: top, width: right - left, height: bottom - top }
}

/** Where the dragged box snaps: to edges and centres of the other boxes and of the page, to the
 * page's guides and to the grid when it shows. Returns the shift and the guide lines to draw (page
 * coordinates). */
export function snap(
  moving: Box,
  others: Box[],
  page: { width: number; height: number },
  threshold: number,
  grid: number | null,
  guides: { x: number[]; y: number[] } | null = null,
): { dx: number; dy: number; vertical: number[]; horizontal: number[] } {
  const targetsX = [0, page.width / 2, page.width, ...(guides?.x ?? [])]
  const targetsY = [0, page.height / 2, page.height, ...(guides?.y ?? [])]
  for (const box of others) {
    targetsX.push(box.x, box.x + box.width / 2, box.x + box.width)
    targetsY.push(box.y, box.y + box.height / 2, box.y + box.height)
  }
  const edgesX = [moving.x, moving.x + moving.width / 2, moving.x + moving.width]
  const edgesY = [moving.y, moving.y + moving.height / 2, moving.y + moving.height]
  const best = (edges: number[], targets: number[]) => {
    let found: { shift: number; at: number } | null = null
    for (const edge of edges) {
      for (const target of targets) {
        const shift = target - edge
        if (Math.abs(shift) <= threshold && (!found || Math.abs(shift) < Math.abs(found.shift))) found = { shift, at: target }
      }
    }
    return found
  }
  const bx = best(edgesX, targetsX)
  const by = best(edgesY, targetsY)
  let dx = bx?.shift ?? 0
  let dy = by?.shift ?? 0
  if (grid && !bx) dx = Math.round(moving.x / grid) * grid - moving.x
  if (grid && !by) dy = Math.round(moving.y / grid) * grid - moving.y
  return { dx, dy, vertical: bx ? [bx.at] : [], horizontal: by ? [by.at] : [] }
}

/** Where a handle snaps while it changes size: the edges it moves go to the page's edges and middle, its guides, the
 * edges and middles of the others and, without any of them near, the grid; like `snap` for moving. A corner
 * that keeps the proportions snaps the nearer of its two edges and carries the other along. Unturned boxes only. */
export function snapResize(
  start: Box,
  next: Box,
  anchor: string,
  others: Box[],
  page: { width: number; height: number },
  threshold: number,
  grid: number | null,
  guides: { x: number[]; y: number[] } | null = null,
): { box: Box; vertical: number[]; horizontal: number[] } {
  const targetsX = [0, page.width / 2, page.width, ...(guides?.x ?? [])]
  const targetsY = [0, page.height / 2, page.height, ...(guides?.y ?? [])]
  for (const box of others) {
    targetsX.push(box.x, box.x + box.width / 2, box.x + box.width)
    targetsY.push(box.y, box.y + box.height / 2, box.y + box.height)
  }
  const nearest = (edge: number, targets: number[]): { shift: number; at: number | null } | null => {
    let found: { shift: number; at: number | null } | null = null
    for (const target of targets) {
      const shift = target - edge
      if (Math.abs(shift) <= threshold && (!found || Math.abs(shift) < Math.abs(found.shift))) found = { shift, at: target }
    }
    if (!found && grid) found = { shift: Math.round(edge / grid) * grid - edge, at: null }
    return found
  }
  const left = anchor.includes('left')
  const right = anchor.includes('right')
  const top = anchor.includes('top')
  const bottom = anchor.includes('bottom')
  const edgeX = left ? next.x : right ? next.x + next.width : null
  const edgeY = top ? next.y : bottom ? next.y + next.height : null
  const sx = edgeX === null ? null : nearest(edgeX, targetsX)
  const sy = edgeY === null ? null : nearest(edgeY, targetsY)
  const ratio = start.width / start.height
  const keeps = edgeX !== null && edgeY !== null && Math.abs(next.width / next.height - ratio) < 0.001 * ratio
  let { x, y, width, height } = next
  const setX = (shift: number) => (left ? ((x += shift), (width -= shift)) : (width += shift))
  const setY = (shift: number) => (top ? ((y += shift), (height -= shift)) : (height += shift))
  let vertical: number[] = []
  let horizontal: number[] = []
  if (keeps) {
    // One edge decides, the other follows the proportions from the fixed corner.
    const useX = sx && (!sy || Math.abs(sx.shift) <= Math.abs(sy.shift)) ? sx : null
    const useY = !useX && sy ? sy : null
    const fixedX = left ? next.x + next.width : next.x
    const fixedY = top ? next.y + next.height : next.y
    if (useX) {
      setX(useX.shift)
      height = width / ratio
      if (useX.at !== null) vertical = [useX.at]
    } else if (useY) {
      setY(useY.shift)
      width = height * ratio
      if (useY.at !== null) horizontal = [useY.at]
    }
    x = left ? fixedX - width : fixedX
    y = top ? fixedY - height : fixedY
  } else {
    if (sx) {
      setX(sx.shift)
      if (sx.at !== null) vertical = [sx.at]
    }
    if (sy) {
      setY(sy.shift)
      if (sy.at !== null) horizontal = [sy.at]
    }
  }
  if (width < 1 || height < 1) return { box: next, vertical: [], horizontal: [] }
  return { box: { x, y, width, height }, vertical, horizontal }
}

/** Where `align` puts a box against a frame (the page, or the boxes of all chosen elements). */
export function aligned(box: Box, frame: Box, how: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom'): { dx: number; dy: number } {
  switch (how) {
    case 'left':
      return { dx: frame.x - box.x, dy: 0 }
    case 'center':
      return { dx: frame.x + frame.width / 2 - (box.x + box.width / 2), dy: 0 }
    case 'right':
      return { dx: frame.x + frame.width - (box.x + box.width), dy: 0 }
    case 'top':
      return { dx: 0, dy: frame.y - box.y }
    case 'middle':
      return { dx: 0, dy: frame.y + frame.height / 2 - (box.y + box.height / 2) }
    case 'bottom':
      return { dx: 0, dy: frame.y + frame.height - (box.y + box.height) }
  }
}
