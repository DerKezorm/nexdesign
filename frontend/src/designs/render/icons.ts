/**
 * Icons (outline icons of an open set, see ``workbench/iconData.ts``): an icon element keeps its own SVG node list
 * (``nodes``, tags path, circle, rect, line, polyline, polygon, ellipse in a box of ``view`` × ``view``), so a document
 * draws it without any library. Drawn as strokes in ``color`` with ``strokeWidth`` (in units of the box), the closed
 * parts optionally filled with ``fill`` for a filled look.
 */
import type { Element } from '../model'
import { safeColor } from './paint'

export type IconAttrs = Record<string, string | number>
export type IconNode = [string, IconAttrs][]

/** The box of the set's icons. */
export const ICON_VIEW = 24
export const ICON_INK = '#14141a'
/** The fill a filled look starts with: the lime of new shapes, so the lines stay visible. */
export const ICON_FILL = '#84cc16'
export const ICON_STROKE = 2

/** A part of an icon as path data: closed parts may be filled; ``solid`` parts are always filled (dots of the set). */
export type IconPart = { d: string; closed: boolean; solid: boolean }

const n = (value: unknown): number => {
  const number = typeof value === 'number' ? value : parseFloat(String(value ?? ''))
  return Number.isFinite(number) ? number : 0
}

function points(value: unknown): number[] {
  return String(value ?? '')
    .trim()
    .split(/[\s,]+/)
    .map(Number)
    .filter((one) => Number.isFinite(one))
}

function ellipseD(cx: number, cy: number, rx: number, ry: number): string {
  if (rx <= 0 || ry <= 0) return ''
  return `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`
}

function rectD(x: number, y: number, w: number, h: number, rxIn: number, ryIn: number): string {
  if (w <= 0 || h <= 0) return ''
  let rx = rxIn || ryIn
  let ry = ryIn || rxIn
  rx = Math.max(0, Math.min(rx, w / 2))
  ry = Math.max(0, Math.min(ry, h / 2))
  if (!rx || !ry) return `M${x} ${y}H${x + w}V${y + h}H${x}Z`
  return (
    `M${x + rx} ${y}H${x + w - rx}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}` +
    `H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`
  )
}

/** One node of an icon as path data; null for tags the drawing does not know. */
export function nodePart(tag: string, attrs: IconAttrs): IconPart | null {
  const solid = attrs.fill !== undefined && attrs.fill !== 'none'
  switch (tag) {
    case 'path': {
      const d = String(attrs.d ?? '')
      return d ? { d, closed: /z/i.test(d), solid } : null
    }
    case 'circle': {
      const d = ellipseD(n(attrs.cx), n(attrs.cy), n(attrs.r), n(attrs.r))
      return d ? { d, closed: true, solid } : null
    }
    case 'ellipse': {
      const d = ellipseD(n(attrs.cx), n(attrs.cy), n(attrs.rx), n(attrs.ry))
      return d ? { d, closed: true, solid } : null
    }
    case 'rect': {
      const d = rectD(n(attrs.x), n(attrs.y), n(attrs.width), n(attrs.height), n(attrs.rx), n(attrs.ry))
      return d ? { d, closed: true, solid } : null
    }
    case 'line':
      return { d: `M${n(attrs.x1)} ${n(attrs.y1)}L${n(attrs.x2)} ${n(attrs.y2)}`, closed: false, solid }
    case 'polyline':
    case 'polygon': {
      const list = points(attrs.points)
      if (list.length < 4) return null
      let d = `M${list[0]} ${list[1]}`
      for (let i = 2; i + 1 < list.length; i += 2) d += `L${list[i]} ${list[i + 1]}`
      return { d: tag === 'polygon' ? d + 'Z' : d, closed: tag === 'polygon', solid }
    }
    default:
      return null
  }
}

/** The nodes an element keeps, checked: only pairs of a tag and its attributes. */
export function iconNodesOf(element: Element): IconNode {
  const raw = element.nodes
  if (!Array.isArray(raw)) return []
  return raw.filter((one): one is [string, IconAttrs] => Array.isArray(one) && typeof one[0] === 'string' && !!one[1] && typeof one[1] === 'object')
}

export function iconParts(nodes: IconNode): IconPart[] {
  return nodes.map(([tag, attrs]) => nodePart(tag, attrs)).filter((one): one is IconPart => !!one)
}

/** The icon's fields with their defaults. */
export function iconLook(element: Element): { color: string; strokeWidth: number; fill: string; view: number } {
  const width = typeof element.strokeWidth === 'number' && Number.isFinite(element.strokeWidth) ? element.strokeWidth : ICON_STROKE
  const view = typeof element.view === 'number' && element.view > 0 ? element.view : ICON_VIEW
  const fill = typeof element.fill === 'string' && element.fill !== 'none' ? safeColor(element.fill, ICON_INK) : 'none'
  return { color: safeColor(element.color, ICON_INK), strokeWidth: Math.min(6, Math.max(0, width)), fill, view }
}

const paths = new Map<string, Path2D>()

function path2d(d: string): Path2D {
  let path = paths.get(d)
  if (!path) {
    if (paths.size > 4000) paths.clear()
    path = new Path2D(d)
    paths.set(d, path)
  }
  return path
}

/** An icon in its box: square in the middle of it, scaled with it. */
export function drawIcon(ctx: CanvasRenderingContext2D, element: Element): void {
  const look = iconLook(element)
  const parts = iconParts(iconNodesOf(element))
  const scale = Math.min(element.width, element.height) / look.view
  if (scale <= 0) return
  ctx.save()
  ctx.translate((element.width - look.view * scale) / 2, (element.height - look.view * scale) / 2)
  ctx.scale(scale, scale)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = look.strokeWidth
  ctx.strokeStyle = look.color
  for (const part of parts) {
    const path = path2d(part.d)
    if (part.solid) {
      ctx.fillStyle = look.color
      ctx.fill(path)
    } else if (look.fill !== 'none' && part.closed) {
      ctx.fillStyle = look.fill
      ctx.fill(path)
    }
    if (look.strokeWidth > 0) ctx.stroke(path)
  }
  ctx.restore()
}
