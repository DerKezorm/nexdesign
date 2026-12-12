/**
 * Drawing a design: every kind of element and whole pages, on any 2D canvas. The surface of the workbench (through
 * Konva), the previews of tiles and versions and every export use these same functions, so they look alike.
 *
 * An element is drawn in its own box from (0, 0) to (width, height); ``drawElement`` puts it into place first (turned
 * around its centre, with its opacity), the surface lets Konva do that.
 */
import qrcode from 'qrcode-generator'

import type { Element, Page } from '../model'
import { styled, type Look } from '../shapes/library/looks'
import { shapePath, type ShapeKind } from '../shapes/library/geometry'
import { matrixOf, type ShapeElement } from '../shapes/library/types'
import { shapeDef } from '../shapes/registry'
import { assetsVersion, fontReady, fontString, imageNow, type Quality } from './assets'
import { drawSticker, stickerReady } from '../stickers'
import { chartOf, chartReady, drawChart } from './chart'
import { ADJUST_KEYS, FILTERS, filtered, NO_ADJUST, ONLY_UP, type Adjust, type FilterName, type ImageLook } from './filters'
import { cropOf } from './crop'
import { roundedOutline } from './corners'
import { drawShapeText, shapeTextReady } from './shapeText'
import { drawEraseMask, eraseOf } from './erase'
import { lettersOf } from './frames'
import { drawIcon } from './icons'
import { drawMockup } from './mockup'
import { bendOf, elbowOf, endShape, lineEnd, lineGeometry, roundOf } from './lines'
import { canvasPaint, cleanPaint, firstColor, isGradient, safeColor, type Box, type Paint } from './paint'
import { penLook, penOf } from '../workbench/pens'
import { drawTable, tableOf, tableReady } from './table'
import { drawText, roundRect, textOf, textReady } from './text'

export type DrawOptions = {
  /** Which version of images: the workbench draws the smaller one, the export the full one. */
  quality: Quality
  /** The workbench shows empty picture frames with a sample picture and images that still load as grey areas; the
   * export leaves them out. */
  editing: boolean
  /** Elements left out (the text being typed into, which the editor shows itself). */
  skip?: Set<string>
  /** The shape whose text is being typed into: the shape is drawn, its text left out, the editor shows it. */
  skipText?: string
  /** The table cell being typed into: its text is left out, the editor shows it. */
  skipCell?: { id: string; r: number; c: number }
  /** Images are taken from here instead of the cache (the export, after it waited for them). */
  images?: Map<string, CanvasImageSource & { width: number; height: number }>
  /** The time (ms) moving stickers ("Bewegt") show; without it they stand still at their chosen picture (pictures,
   * PDF, PowerPoint, the surface where less motion is wished). */
  time?: number
  /** Drawing a page a mockup shows: mockups in it do not show pages in turn. */
  nested?: boolean
}

const GREY = '#d4d4dc'
const INK = '#1f2430'

export type Stroke = { color: string; width: number; style: 'solid' | 'dashed' | 'dotted' }

export function strokeOf(element: Element): Stroke | null {
  const raw = element.stroke as Partial<Stroke> | undefined
  if (!raw || typeof raw !== 'object' || !(typeof raw.width === 'number' && raw.width > 0)) return null
  const style = raw.style === 'dashed' || raw.style === 'dotted' ? raw.style : 'solid'
  return { color: safeColor(raw.color, INK), width: Math.min(raw.width, 500), style }
}

function dash(ctx: CanvasRenderingContext2D, stroke: { width: number; style: string }): void {
  const w = stroke.width
  if (stroke.style === 'dashed') ctx.setLineDash([w * 3, w * 2])
  else if (stroke.style === 'dotted') ctx.setLineDash([0.001, w * 2])
  else ctx.setLineDash([])
  ctx.lineCap = stroke.style === 'dotted' ? 'round' : 'butt'
}

function fillOf(element: Element, fallback: Paint): Paint {
  return cleanPaint(element.fill, fallback)
}

export const BASIC_SHAPES: ShapeKind[] = ['rect', 'round', 'ellipse', 'triangle', 'diamond', 'hexagon', 'star', 'arrow', 'speech']

/** An SVG path drawn in its own box ``view`` (width, height), stretched to w × h (shapes and frames from Canva). */
export type ViewPath = { d: string; view: [number, number] }

/** The SVG path and box of an element with ``shape: 'path'``, or null when they are missing or broken. */
export function viewPath(element: Element, d = element.path): ViewPath | null {
  const view = element.view
  if (typeof d !== 'string' || !d || !Array.isArray(view) || view.length !== 2) return null
  const [vw, vh] = view
  if (typeof vw !== 'number' || typeof vh !== 'number' || !(vw > 0) || !(vh > 0)) return null
  return { d, view: [vw, vh] }
}

/** Parsed SVG paths by their text: graphics bring hundreds of paths, drawn again on every frame. */
const parsedPaths = new Map<string, Path2D>()

function parsed(d: string): Path2D {
  let own = parsedPaths.get(d)
  if (!own) {
    own = new Path2D(d)
    if (parsedPaths.size >= 6000) parsedPaths.delete(parsedPaths.keys().next().value as string)
    parsedPaths.set(d, own)
  }
  return own
}

function stretched(path: ViewPath, w: number, h: number): Path2D | null {
  if (typeof Path2D === 'undefined') return null
  const out = new Path2D()
  try {
    const own = parsed(path.d)
    if (typeof DOMMatrix === 'undefined') return own
    out.addPath(own, new DOMMatrix().scale(w / path.view[0], h / path.view[1]))
  } catch {
    out.rect(0, 0, w, h)
  }
  return out
}

/** The outline of a basic shape (or of a picture frame) as a path in its box; ``path`` for ``kind`` "path". */
export function outline(kind: string | undefined, w: number, h: number, radius = 0, path: ViewPath | null = null): Path2D | null {
  if (typeof Path2D === 'undefined') return null
  if (radius > 0 && kind && kind !== 'rect') {
    const rounded = roundedOutline(kind, w, h, radius, path)
    if (rounded) return new Path2D(rounded)
  }
  if (kind === 'path' && path) return stretched(path, w, h)
  if (!kind || kind === 'rect') {
    const path = new Path2D()
    if (radius > 0) {
      const r = Math.min(radius, w / 2, h / 2)
      path.moveTo(r, 0)
      path.lineTo(w - r, 0)
      path.arcTo(w, 0, w, r, r)
      path.lineTo(w, h - r)
      path.arcTo(w, h, w - r, h, r)
      path.lineTo(r, h)
      path.arcTo(0, h, 0, h - r, r)
      path.lineTo(0, r)
      path.arcTo(0, 0, r, 0, r)
      path.closePath()
    } else path.rect(0, 0, w, h)
    return path
  }
  return new Path2D(shapePath((BASIC_SHAPES.includes(kind as ShapeKind) ? kind : 'rect') as ShapeKind, w, h))
}

// ---- Shapes ---------------------------------------------------------------------------------------------------------

/** The rule a path of ``paths`` is filled with: ``rule: 'evenodd'`` where its SVG asked for it (graphics). */
function ruleOf(item: unknown): CanvasFillRule {
  return item && typeof item === 'object' && (item as Record<string, unknown>).rule === 'evenodd' ? 'evenodd' : 'nonzero'
}

/** The further paths of a shape from Canva or of a graphic, each in its own colour (the first one has the shape's
 * fill). A graphic may have hundreds of them. */
function morePaths(element: Element): { path: ViewPath; fill: string; rule: CanvasFillRule }[] {
  if (element.shape !== 'path' || !Array.isArray(element.paths)) return []
  return (element.paths as unknown[]).slice(1, 600).flatMap((one) => {
    const item = one && typeof one === 'object' ? (one as Record<string, unknown>) : null
    const path = item ? viewPath(element, item.d as string | undefined) : null
    return path ? [{ path, fill: safeColor(item?.fill, '#000000'), rule: ruleOf(item) }] : []
  })
}

function drawBasic(ctx: CanvasRenderingContext2D, element: Element): void {
  const w = element.width
  const h = element.height
  const path = outline(element.shape as string | undefined, w, h, numberOr(element.radius, 0), viewPath(element))
  if (!path) return
  const box: Box = { x: 0, y: 0, width: w, height: h }
  const paint = canvasPaint(ctx, fillOf(element, '#c9c9d4'), box)
  if (paint) {
    ctx.fillStyle = paint
    ctx.fill(path, element.shape === 'path' && Array.isArray(element.paths) ? ruleOf(element.paths[0]) : 'nonzero')
  }
  for (const more of morePaths(element)) {
    const own = stretched(more.path, w, h)
    if (!own) continue
    ctx.fillStyle = more.fill
    ctx.fill(own, more.rule)
  }
  const stroke = strokeOf(element)
  if (stroke) {
    ctx.save()
    ctx.clip(path)
    ctx.strokeStyle = stroke.color
    ctx.lineWidth = stroke.width * 2
    ctx.lineJoin = 'round'
    dash(ctx, { ...stroke, width: stroke.width * 2 })
    ctx.stroke(path)
    ctx.restore()
  }
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function lightness(color: string): number {
  const hex = color.replace('#', '')
  const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex.slice(0, 6)
  const n = parseInt(full, 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255
}

function elementPath(el: ShapeElement): Path2D {
  switch (el.t) {
    case 'path':
      return new Path2D(el.d ?? '')
    case 'rect': {
      const p = new Path2D()
      const x = Number(el.x ?? 0)
      const y = Number(el.y ?? 0)
      const w = Number(el.width ?? 0)
      const h = Number(el.height ?? 0)
      const r = Math.min(Number(el.rx ?? 0), w / 2, h / 2)
      if (r > 0) p.roundRect(x, y, w, h, r)
      else p.rect(x, y, w, h)
      return p
    }
    case 'circle': {
      const p = new Path2D()
      p.arc(Number(el.cx ?? 0), Number(el.cy ?? 0), Math.max(0, Number(el.r ?? 0)), 0, Math.PI * 2)
      return p
    }
    case 'ellipse': {
      const p = new Path2D()
      p.ellipse(Number(el.cx ?? 0), Number(el.cy ?? 0), Math.max(0, Number(el.rx ?? 0)), Math.max(0, Number(el.ry ?? 0)), 0, 0, Math.PI * 2)
      return p
    }
    case 'line': {
      const p = new Path2D()
      p.moveTo(Number(el.x1 ?? 0), Number(el.y1 ?? 0))
      p.lineTo(Number(el.x2 ?? 0), Number(el.y2 ?? 0))
      return p
    }
    default:
      return new Path2D()
  }
}

function pathMatrix(el: ShapeElement): DOMMatrix | null {
  if (el.t !== 'path') return null
  const m = matrixOf(el.m)
  if (m) {
    const numbers = m.replace(/^matrix\(|\)$/g, '').split(/[\s,]+/).map(Number)
    if (numbers.length === 6 && numbers.every(Number.isFinite)) return new DOMMatrix(numbers)
  }
  if (el.tx !== undefined || el.ty !== undefined || el.sx !== undefined || el.sy !== undefined) {
    return new DOMMatrix([Number(el.sx ?? 1), 0, 0, Number(el.sy ?? 1), Number(el.tx ?? 0), Number(el.ty ?? 0)])
  }
  return null
}

/** A shape of the library in its box, in its look, with the element's fill and line. */
function drawLibrary(ctx: CanvasRenderingContext2D, element: Element, editing: boolean): void {
  const key = String(element.lib)
  const found = shapeDef(key)
  const w = element.width
  const h = element.height
  if (!found || typeof Path2D === 'undefined' || typeof DOMMatrix === 'undefined') {
    if (editing) {
      ctx.fillStyle = GREY
      ctx.fillRect(0, 0, w, h)
    }
    return
  }
  const look = (['smooth', 'sketch', 'line'] as const).includes(element.look as Look) ? (element.look as Look) : 'smooth'
  const def = styled(found, key, look)
  const box: Box = { x: 0, y: 0, width: w, height: h }
  const fill = fillOf(element, 'none')
  const stroke = strokeOf(element)
  const line = stroke ? stroke.color : INK
  const ink = stroke ? stroke.color : fill !== 'none' && !isGradient(fill) && lightness(fill) < 0.5 ? '#ffffff' : INK
  const scale = new DOMMatrix([w / def.vw, 0, 0, h / def.vh, 0, 0])
  const weight = stroke ? stroke.width / 2 : 1
  const colour = (role: unknown): string | CanvasGradient | null => {
    if (typeof role === 'string' && /^#[0-9a-f]{6}$/i.test(role)) return role
    switch (role) {
      case 'fill':
        return fill === 'none' ? '#ffffff' : canvasPaint(ctx, fill, box)
      case 'line':
        return line
      case 'ink':
        return ink
      case 'soft':
        return hexAlpha(line, 0.16)
      case 'paper':
        return '#ffffff'
      default:
        return null
    }
  }
  for (const el of def.elements) {
    const path = new Path2D()
    const inner = pathMatrix(el)
    path.addPath(elementPath(el), inner ? scale.multiply(inner) : scale)
    const fillPaint = el.t === 'line' ? null : colour(el.f)
    if (fillPaint) {
      ctx.fillStyle = fillPaint
      ctx.fill(path)
    }
    const strokePaint = colour(el.s)
    if (strokePaint) {
      const width = (el.w ?? 2) * weight
      ctx.strokeStyle = strokePaint
      ctx.lineWidth = width
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      if (el.dash) ctx.setLineDash([width * 3, width * 2.5])
      else if (stroke && stroke.style !== 'solid') dash(ctx, { width, style: stroke.style })
      else ctx.setLineDash([])
      ctx.stroke(path)
    }
  }
  ctx.setLineDash([])
}

function hexAlpha(color: string, alpha: number): string {
  const hex = color.replace('#', '')
  const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex.slice(0, 6)
  const n = parseInt(full, 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

// ---- Lines and strokes ----------------------------------------------------------------------------------------------

export type { LineEnd } from './lines'

/** A line along the middle of its box, turned with the element, straight or bent, with its two ends. */
function drawLine(ctx: CanvasRenderingContext2D, element: Element): void {
  const stroke = strokeOf(element) ?? { color: INK, width: 3, style: 'solid' as const }
  const start = lineEnd(element.start)
  const end = lineEnd(element.end)
  const round = roundOf(element)
  const shape = lineGeometry(element, stroke.width, start, end, bendOf(element), round, elbowOf(element))
  ctx.strokeStyle = stroke.color
  ctx.fillStyle = stroke.color
  ctx.lineWidth = stroke.width
  dash(ctx, stroke)
  if (stroke.style !== 'dotted') ctx.lineCap = round ? 'round' : 'butt'
  ctx.lineJoin = round ? 'round' : 'miter'
  const { from, to, control, corner } = shape
  if (corner) {
    ctx.beginPath()
    ctx.moveTo(from.x, from.y)
    ctx.lineTo(corner.x, corner.y)
    ctx.lineTo(to.x, to.y)
    ctx.stroke()
  } else if (Math.hypot(to.x - from.x, to.y - from.y) > 0.01 && (control || to.x > from.x)) {
    ctx.beginPath()
    ctx.moveTo(from.x, from.y)
    if (control) ctx.quadraticCurveTo(control.x, control.y, to.x, to.y)
    else ctx.lineTo(to.x, to.y)
    ctx.stroke()
  }
  ctx.setLineDash([])
  if (typeof Path2D === 'undefined') return
  for (const tip of shape.tips) {
    const parts = endShape(tip.kind, stroke.width, round).parts
    if (!parts.length) continue
    ctx.save()
    ctx.translate(tip.at.x, tip.at.y)
    ctx.rotate(tip.angle)
    for (const part of parts) {
      const path = new Path2D(part.d)
      if (part.mode === 'fill') ctx.fill(path)
      else ctx.stroke(path)
    }
    ctx.restore()
  }
}

/** A stroke drawn by hand: its points as parts of its box; one point is a dot. The pen
 * gives its ends, and the highlighter multiplies with what lies below. */
function drawStroke(ctx: CanvasRenderingContext2D, element: Element): void {
  const points = Array.isArray(element.points) ? (element.points as unknown[]).map(Number).filter(Number.isFinite) : []
  const stroke = strokeOf(element) ?? { color: INK, width: 5, style: 'solid' as const }
  const look = penLook(penOf(element))
  const w = element.width
  const h = element.height
  ctx.save()
  if (look.multiply) ctx.globalCompositeOperation = 'multiply'
  ctx.strokeStyle = stroke.color
  ctx.fillStyle = stroke.color
  ctx.lineWidth = stroke.width
  ctx.lineCap = look.cap
  ctx.lineJoin = 'round'
  if (points.length < 4) {
    const x = (points[0] ?? 0.5) * w
    const y = (points[1] ?? 0.5) * h
    ctx.beginPath()
    if (look.cap === 'round') ctx.arc(x, y, stroke.width / 2, 0, Math.PI * 2)
    else ctx.rect(x - stroke.width / 2, y - stroke.width / 2, stroke.width, stroke.width)
    ctx.fill()
    ctx.restore()
    return
  }
  ctx.beginPath()
  ctx.moveTo(points[0] * w, points[1] * h)
  // Through the middles of the segments: a smooth line without corners at every point.
  for (let i = 2; i < points.length - 2; i += 2) {
    const mx = ((points[i] + points[i + 2]) / 2) * w
    const my = ((points[i + 1] + points[i + 3]) / 2) * h
    ctx.quadraticCurveTo(points[i] * w, points[i + 1] * h, mx, my)
  }
  ctx.lineTo(points[points.length - 2] * w, points[points.length - 1] * h)
  ctx.stroke()
  ctx.restore()
}

// ---- QR code ----------------------------------------------------------------------------------

/** Error correction "Q": a quarter of the code may be dirty or covered and it still reads. */
export function qrModules(link: string): boolean[][] | null {
  try {
    const code = qrcode(0, 'Q')
    code.addData(unescape(encodeURIComponent(link)), 'Byte')
    code.make()
    const count = code.getModuleCount()
    return Array.from({ length: count }, (_, row) => Array.from({ length: count }, (_, col) => code.isDark(row, col)))
  } catch {
    return null
  }
}

const qrCache = new Map<string, boolean[][] | null>()

export const QR_QUIET = 4

/** Always on white with a margin, as squares without pixels: sharp in every size. */
function drawQr(ctx: CanvasRenderingContext2D, element: Element): void {
  const link = typeof element.link === 'string' ? element.link : ''
  let modules = qrCache.get(link)
  if (modules === undefined) {
    modules = qrModules(link)
    if (qrCache.size > 50) qrCache.clear()
    qrCache.set(link, modules)
  }
  const side = Math.min(element.width, element.height)
  const ox = (element.width - side) / 2
  const oy = (element.height - side) / 2
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(ox, oy, side, side)
  if (!modules) return
  const count = modules.length + QR_QUIET * 2
  const cell = side / count
  ctx.fillStyle = safeColor(element.color, '#14141a')
  ctx.beginPath()
  modules.forEach((row, r) => {
    let run = -1
    row.forEach((dark, c) => {
      if (dark && run < 0) run = c
      if ((!dark || c === row.length - 1) && run >= 0) {
        const endCol = dark ? c + 1 : c
        // A hair wider, so no seam shows between the squares.
        ctx.rect(ox + (QR_QUIET + run) * cell, oy + (QR_QUIET + r) * cell, (endCol - run) * cell + 0.02, cell + 0.02)
        run = -1
      }
    })
  })
  ctx.fill()
}

// ---- Images and picture frames ----------------------------------------------------------------------------------------

export { cropOf, type Crop } from './crop'

export function lookOf(element: Element): ImageLook {
  const clamp = (value: unknown, low = -100) => Math.round(Math.min(100, Math.max(low, numberOr(value, 0))))
  const filter = (FILTERS as readonly string[]).includes(element.filter as string) ? (element.filter as FilterName) : 'original'
  const raw = element.adjust && typeof element.adjust === 'object' ? (element.adjust as Record<string, unknown>) : null
  let adjust: Adjust = NO_ADJUST
  if (raw) {
    adjust = { ...NO_ADJUST }
    for (const key of ADJUST_KEYS) adjust[key] = clamp(raw[key], ONLY_UP.has(key) ? 0 : -100)
  }
  const tone = element.duotone && typeof element.duotone === 'object' ? (element.duotone as Record<string, unknown>) : null
  const hex = (value: unknown, fallback: string) => (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback)
  return {
    filter,
    strength: element.strength === undefined ? 100 : clamp(element.strength, 0),
    brightness: clamp(element.brightness),
    contrast: clamp(element.contrast),
    saturation: clamp(element.saturation),
    grayscale: element.grayscale === true,
    adjust,
    duotone: tone ? { dark: hex(tone.dark, '#14141a'), light: hex(tone.light, '#ffffff') } : null,
  }
}

function source(id: string, options: DrawOptions): (CanvasImageSource & { width: number; height: number }) | null {
  return options.images?.get(id) ?? imageNow(id, options.quality)
}

/**
 * The sample picture of an empty frame in the workbench, the one the tiles of "Rahmen" show: a sky, a sun, a cloud and
 * two hills in a box of 100 × 100, scaled to cover the frame. Exports never draw it.
 */
let samplePaths: { cloud: Path2D; hill: Path2D; front: Path2D } | null = null

export function drawSample(ctx: CanvasRenderingContext2D, w: number, h: number, clip: Path2D | null): void {
  if (typeof Path2D === 'undefined') {
    ctx.fillStyle = GREY
    if (clip) ctx.fill(clip)
    else ctx.fillRect(0, 0, w, h)
    return
  }
  samplePaths ??= {
    cloud: new Path2D('M18 34C18 29 24 27 27 30C29 25 37 25 38 31C42 30 45 33 43 36H19C17 36 17 35 18 34Z'),
    hill: new Path2D('M0 68C18 54 38 56 58 66C74 74 88 62 100 58V100H0Z'),
    front: new Path2D('M0 84C22 70 50 76 70 86C84 93 94 88 100 85V100H0Z'),
  }
  ctx.save()
  if (clip) ctx.clip(clip)
  else {
    ctx.beginPath()
    ctx.rect(0, 0, w, h)
    ctx.clip()
  }
  const k = Math.max(w, h, 1) / 100
  ctx.translate((w - 100 * k) / 2, (h - 100 * k) / 2)
  ctx.scale(k, k)
  const sky = ctx.createLinearGradient(0, 0, 0, 100)
  sky.addColorStop(0, '#7cc3f0')
  sky.addColorStop(1, '#dff2ff')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, 100, 100)
  ctx.fillStyle = '#ffd166'
  ctx.beginPath()
  ctx.arc(70, 30, 11, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha *= 0.9
  ctx.fillStyle = '#ffffff'
  ctx.fill(samplePaths.cloud)
  ctx.globalAlpha /= 0.9
  ctx.fillStyle = '#86c97e'
  ctx.fill(samplePaths.hill)
  ctx.fillStyle = '#3f9a5a'
  ctx.fill(samplePaths.front)
  ctx.restore()
}

/** An image of "Meine Bilder" cut to its crop, turned over, filtered, with corners and a border. */
function drawImage(ctx: CanvasRenderingContext2D, element: Element, options: DrawOptions, clip: Path2D | null): void {
  const id = typeof element.image === 'string' ? element.image : ''
  const w = element.width
  const h = element.height
  const radius = numberOr(element.radius, 0)
  const shape = clip ?? (radius > 0 ? outline('rect', w, h, radius) : null)
  const found = id ? source(id, options) : null
  if (!found) {
    if (options.editing) {
      ctx.fillStyle = GREY
      if (shape) ctx.fill(shape)
      else ctx.fillRect(0, 0, w, h)
    }
    return
  }
  const look = lookOf(element)
  const drawn = filtered(found, `${id}|${options.quality}`, look)
  ctx.save()
  if (shape) ctx.clip(shape)
  const strokes = eraseOf(element)
  const erased = strokes.length ? erasedPicture(ctx, element, drawn, strokes) : null
  if (erased) {
    ctx.drawImage(erased, 0, 0, w, h)
  } else {
    placePicture(ctx, element, drawn)
  }
  ctx.restore()
  const stroke = strokeOf(element)
  if (stroke) {
    ctx.save()
    const border = shape ?? outline('rect', w, h, 0)
    if (border) {
      ctx.clip(border)
      ctx.strokeStyle = stroke.color
      ctx.lineWidth = stroke.width * 2
      dash(ctx, { ...stroke, width: stroke.width * 2 })
      ctx.stroke(border)
    }
    ctx.restore()
  }
}

/** The picture cut to its crop and turned over, into the element's box (0, 0, width, height). */
function placePicture(ctx: CanvasRenderingContext2D, element: Element, drawn: CanvasImageSource & { width: number; height: number }): void {
  const crop = cropOf(element)
  ctx.save()
  ctx.translate(element.flipX ? element.width : 0, element.flipY ? element.height : 0)
  ctx.scale(element.flipX ? -1 : 1, element.flipY ? -1 : 1)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(drawn, crop.x * drawn.width, crop.y * drawn.height, crop.w * drawn.width, crop.h * drawn.height, 0, 0, element.width, element.height)
  ctx.restore()
}

const erasedLayers = new WeakMap<Element, { key: string; layer: HTMLCanvasElement | OffscreenCanvas }>()

/** The picture with its eraser strokes (``render/erase.ts``): drawn on a layer as large as the element on the target,
 * the strokes' mask applied with ``destination-in``. Kept per element while it and the target's scale stay. */
function erasedPicture(ctx: CanvasRenderingContext2D, element: Element, drawn: CanvasImageSource & { width: number; height: number }, strokes: ReturnType<typeof eraseOf>): HTMLCanvasElement | OffscreenCanvas | null {
  const w = Math.max(element.width, 1)
  const h = Math.max(element.height, 1)
  const matrix = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null
  const scale = matrix ? Math.max(Math.hypot(matrix.a, matrix.b), Math.hypot(matrix.c, matrix.d)) : 1
  const k = Math.max(0.05, Math.min(scale, 4096 / Math.max(w, h)))
  const key = `${k.toFixed(3)}|${drawn.width}x${drawn.height}|${assetsVersion()}`
  const kept = erasedLayers.get(element)
  if (kept && kept.key === key) return kept.layer
  const width = Math.max(1, Math.ceil(w * k))
  const height = Math.max(1, Math.ceil(h * k))
  const layer = scratch(width, height)
  const mask = scratch(width, height)
  const lctx = layer?.getContext('2d') as CanvasRenderingContext2D | null
  const mctx = mask?.getContext('2d') as CanvasRenderingContext2D | null
  if (!layer || !mask || !lctx || !mctx) return null
  lctx.scale(width / w, height / h)
  placePicture(lctx, element, drawn)
  // The mask in pixels of the whole picture, placed through the same crop and flip as the picture.
  const crop = cropOf(element)
  mctx.scale(width / w, height / h)
  mctx.translate(element.flipX ? w : 0, element.flipY ? h : 0)
  mctx.scale(element.flipX ? -1 : 1, element.flipY ? -1 : 1)
  mctx.scale(w / (crop.w * drawn.width), h / (crop.h * drawn.height))
  mctx.translate(-crop.x * drawn.width, -crop.y * drawn.height)
  drawEraseMask(mctx, strokes, drawn.width, drawn.height)
  lctx.setTransform(1, 0, 0, 1, 0, 0)
  lctx.globalCompositeOperation = 'destination-in'
  lctx.drawImage(mask, 0, 0)
  erasedLayers.set(element, { key, layer })
  return layer
}

/** A picture frame: its image in its outline, or a grey area in the workbench only. */
function drawFrame(ctx: CanvasRenderingContext2D, element: Element, options: DrawOptions): void {
  if (element.shape === 'letters') return drawLetters(ctx, element, options)
  // A rectangular frame may have round corners (the "Ecken" of a grid).
  const kind = typeof element.shape === 'string' ? element.shape : 'ellipse'
  const path = outline(kind, element.width, element.height, numberOr(element.radius, 0), viewPath(element))
  const around = framePaths(element)
  const slot = around.findIndex((one) => one.slot)
  fillPaths(ctx, element, around.slice(0, slot < 0 ? around.length : slot))
  if (typeof element.image !== 'string' || !element.image) {
    if (options.editing && path) drawSample(ctx, element.width, element.height, path)
  } else drawImage(ctx, element, options, path)
  if (slot >= 0) fillPaths(ctx, element, around.slice(slot + 1))
}

// ---- Frames of letters -------------------------------------------------------------------------------------------------

type LetterBox = { size: number; x: number; y: number }

/** Where the letters stand in a box: as large as fits, in the middle, measured by their ink, not their line. */
function letterBox(ctx: CanvasRenderingContext2D, letters: string, font: string, w: number, h: number): LetterBox | null {
  ctx.save()
  ctx.font = fontString(font, 100, false, false)
  const m = ctx.measureText(letters)
  ctx.restore()
  const left = m.actualBoundingBoxLeft || 0
  const inkW = left + (m.actualBoundingBoxRight || m.width)
  const ascent = m.actualBoundingBoxAscent || 72
  const inkH = ascent + (m.actualBoundingBoxDescent || 0)
  if (!(inkW > 0) || !(inkH > 0)) return null
  const k = Math.min(w / inkW, h / inkH)
  return { size: 100 * k, x: (w - inkW * k) / 2 + left * k, y: (h - inkH * k) / 2 + ascent * k }
}

/** Width / height of letters in a font as they will be drawn (the frame's proportions); 1 without a canvas. */
export function lettersRatio(letters: string, font: string): number {
  if (typeof document === 'undefined') return 1
  const ctx = document.createElement('canvas').getContext('2d')
  if (!ctx) return 1
  ctx.font = fontString(font, 100, false, false)
  const m = ctx.measureText(letters)
  const inkW = (m.actualBoundingBoxLeft || 0) + (m.actualBoundingBoxRight || m.width)
  const inkH = (m.actualBoundingBoxAscent || 72) + (m.actualBoundingBoxDescent || 0)
  return inkW > 0 && inkH > 0 ? inkW / inkH : 1
}

function scratch(width: number, height: number): HTMLCanvasElement | OffscreenCanvas | null {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height)
  if (typeof document === 'undefined') return null
  const one = document.createElement('canvas')
  one.width = width
  one.height = height
  return one
}

/** A frame of letters: the image (or the grey of an empty frame) shows only through the letters. Drawn on a canvas of
 * its own as large as the frame on the target, so it is as sharp on the workbench as in the export. */
function drawLetters(ctx: CanvasRenderingContext2D, element: Element, options: DrawOptions): void {
  const { letters, font } = lettersOf(element)
  if (!fontReady(font, false, false, letters)) return
  const w = element.width
  const h = element.height
  const place = letterBox(ctx, letters, font, w, h)
  if (!place) return
  const matrix = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null
  const scale = matrix ? Math.max(Math.hypot(matrix.a, matrix.b), Math.hypot(matrix.c, matrix.d)) : 1
  const k = Math.max(0.05, Math.min(scale, 4096 / Math.max(w, h, 1)))
  const off = scratch(Math.max(1, Math.ceil(w * k)), Math.max(1, Math.ceil(h * k)))
  const octx = off?.getContext('2d') as CanvasRenderingContext2D | null
  if (!off || !octx) return
  octx.scale(k, k)
  octx.font = fontString(font, place.size, false, false)
  octx.textBaseline = 'alphabetic'
  octx.fillStyle = '#000000'
  octx.fillText(letters, place.x, place.y)
  octx.globalCompositeOperation = 'source-in'
  const filled = typeof element.image === 'string' && !!element.image
  if (filled) drawImage(octx, { ...element, stroke: undefined, radius: 0 }, options, null)
  else if (options.editing) drawSample(octx, w, h, null)
  ctx.drawImage(off, 0, 0, w, h)
  const stroke = strokeOf(element)
  if (stroke) {
    ctx.save()
    ctx.font = fontString(font, place.size, false, false)
    ctx.strokeStyle = stroke.color
    ctx.lineWidth = stroke.width
    ctx.lineJoin = 'round'
    dash(ctx, stroke)
    ctx.strokeText(letters, place.x, place.y)
    ctx.restore()
  }
}

/** The paths of a frame from Canva around its image (a phone around its screen); ``slot`` marks the image's own. */
type FramePath = { path: ViewPath | null; fill: string; slot: boolean }

function framePaths(element: Element): FramePath[] {
  if (element.shape !== 'path' || !Array.isArray(element.paths)) return []
  return (element.paths as unknown[]).slice(0, 200).flatMap((one): FramePath[] => {
    const item = one && typeof one === 'object' ? (one as Record<string, unknown>) : null
    if (!item) return []
    if (item.slot === true) return [{ path: null, fill: '', slot: true }]
    const path = viewPath(element, item.d as string | undefined)
    return path ? [{ path, fill: safeColor(item.fill, '#000000'), slot: false }] : []
  })
}

function fillPaths(ctx: CanvasRenderingContext2D, element: Element, list: { path: ViewPath | null; fill: string }[]): void {
  for (const one of list) {
    const own = one.path ? stretched(one.path, element.width, element.height) : null
    if (!own) continue
    ctx.fillStyle = one.fill
    ctx.fill(own)
  }
}

// ---- Elements and pages ---------------------------------------------------------------------------------------------

/** Whether an element can be drawn as it will look (its fonts are there); a text waits for its fonts. */
export function elementReady(element: Element): boolean {
  if (element.type === 'text') return textReady(textOf(element))
  if (element.type === 'shape') return shapeTextReady(element)
  if (element.type === 'group') return (element.children ?? []).every(elementReady)
  if (element.type === 'table') return tableReady(tableOf(element))
  if (element.type === 'chart') return chartReady(chartOf(element))
  if (element.type === 'sticker') return stickerReady(element)
  if (element.type === 'frame' && element.shape === 'letters') {
    const { letters, font } = lettersOf(element)
    return fontReady(font, false, false, letters)
  }
  return true
}

// ---- Shadow and glow ------------------------------------------------------------------------------------------------

/**
 * "Schatten" or "Leuchten" of an element that is not a text (texts have their effects). Lengths are design pixels;
 * ``angle`` is the direction of the shadow in degrees (0 to the right, 90 down) on the page, also when the element is
 * turned; ``opacity`` runs from 0 to 1.
 */
export type Shadow = { kind: 'drop' | 'glow'; color: string; blur: number; distance: number; angle: number; opacity: number }

export const SHADOW_DEFAULTS: Record<Shadow['kind'], Shadow> = {
  drop: { kind: 'drop', color: '#000000', blur: 18, distance: 14, angle: 45, opacity: 0.5 },
  glow: { kind: 'glow', color: '#facc15', blur: 24, distance: 0, angle: 0, opacity: 0.85 },
}

function within(value: unknown, fallback: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, numberOr(value, fallback)))
}

/** The shadow of an element as it may stand in a document: anything unknown is none, every number within its bounds. */
export function cleanShadow(raw: unknown): Shadow | null {
  if (!raw || typeof raw !== 'object') return null
  const s = raw as Record<string, unknown>
  if (s.kind !== 'drop' && s.kind !== 'glow') return null
  const base = SHADOW_DEFAULTS[s.kind]
  const turned = within(s.angle, base.angle, -3600, 3600)
  return {
    kind: s.kind,
    color: safeColor(s.color, base.color),
    blur: within(s.blur, base.blur, 0, 500),
    distance: s.kind === 'glow' ? 0 : within(s.distance, base.distance, 0, 1000),
    angle: ((turned % 360) + 360) % 360,
    opacity: within(s.opacity, base.opacity, 0, 1),
  }
}

export function shadowOf(element: Element): Shadow | null {
  if (element.type === 'text') return null
  const shadow = cleanShadow(element.shadow)
  return shadow && shadow.opacity > 0 ? shadow : null
}

/** How far a shadow reaches beyond the element's box, in design pixels (0 without one). */
export function shadowMargin(element: Element): number {
  const shadow = shadowOf(element)
  return shadow ? Math.ceil(shadow.blur * 1.5 + shadow.distance + 2) : 0
}

const layers = new WeakMap<Element, { key: string; layer: HTMLCanvasElement | OffscreenCanvas }>()

/**
 * The shadow alone, under the element: the element is drawn once into a layer of its own as sharp as on the target, and
 * that layer casts the canvas's shadow from far outside the target, so only the shadow lands (an element of several
 * fills would otherwise cast one shadow per fill). Layers are kept per element while it does not change.
 */
function drawShadow(ctx: CanvasRenderingContext2D, element: Element, options: DrawOptions, shadow: Shadow): void {
  if (typeof ctx.getTransform !== 'function') return
  const w = Math.max(element.width, 1)
  const h = Math.max(element.height, 1)
  const matrix = ctx.getTransform()
  const scale = Math.max(Math.hypot(matrix.a, matrix.b), Math.hypot(matrix.c, matrix.d), 0.01)
  // Room for what an element draws beyond its box (line ends, borders, a library shape's strokes).
  const pad = Math.max(8, Math.max(w, h) * 0.08 + (strokeOf(element)?.width ?? 0) * 3)
  const k = Math.max(0.05, Math.min(scale, 4096 / (w + pad * 2), 4096 / (h + pad * 2)))
  const key = `${k.toFixed(3)}|${options.quality}|${options.editing}|${assetsVersion()}`
  let found = layers.get(element)
  if (!found || found.key !== key) {
    const layer = scratch(Math.max(1, Math.ceil((w + pad * 2) * k)), Math.max(1, Math.ceil((h + pad * 2) * k)))
    const lctx = layer?.getContext('2d') as CanvasRenderingContext2D | null
    if (!layer || !lctx) return
    lctx.scale(k, k)
    lctx.translate(pad, pad)
    drawOwn(lctx, element, options)
    found = { key, layer }
    layers.set(element, found)
  }
  // The offset of the canvas's shadow is in pixels of the target, not turned or scaled with the element. The copy
  // that casts it lies beyond the whole target, or it would show a second time on a wide page.
  const reach = (ctx.canvas.width + ctx.canvas.height) / scale
  const away = reach + (w + pad * 2) * 2 + shadow.blur * 4 + shadow.distance * 2 + 100
  const angle = (shadow.angle * Math.PI) / 180
  ctx.save()
  ctx.shadowColor = rgba(shadow.color, shadow.opacity)
  ctx.shadowBlur = shadow.blur * scale
  ctx.shadowOffsetX = -matrix.a * away + Math.cos(angle) * shadow.distance * scale
  ctx.shadowOffsetY = -matrix.b * away + Math.sin(angle) * shadow.distance * scale
  const times = shadow.kind === 'glow' ? 2 : 1
  for (let i = 0; i < times; i++) ctx.drawImage(found.layer, away - pad, -pad, w + pad * 2, h + pad * 2)
  ctx.restore()
}

function rgba(color: string, alpha: number): string {
  const hex = color.replace('#', '')
  const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex.slice(0, 6)
  const n = parseInt(full, 16)
  return Number.isFinite(n) ? `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})` : `rgba(0, 0, 0, ${alpha})`
}

/** One element in its own box (0, 0, width, height), without its place, turn or opacity; with its shadow or glow. */
export function drawLocal(ctx: CanvasRenderingContext2D, element: Element, options: DrawOptions): void {
  if (element.width <= 0 && element.height <= 0) return
  const shadow = shadowOf(element)
  if (shadow) drawShadow(ctx, element, options, shadow)
  drawOwn(ctx, element, options)
}

/** The element itself, without its shadow. */
function drawOwn(ctx: CanvasRenderingContext2D, element: Element, options: DrawOptions): void {
  switch (element.type) {
    case 'shape':
      if (typeof element.lib === 'string') drawLibrary(ctx, element, options.editing)
      else drawBasic(ctx, element)
      if (options.skipText !== element.id) drawShapeText(ctx, element)
      return
    case 'text': {
      const fields = textOf(element)
      if (textReady(fields)) drawText(ctx, fields, element.width, element.height)
      return
    }
    case 'line':
      drawLine(ctx, element)
      return
    case 'draw':
      drawStroke(ctx, element)
      return
    case 'qr':
      drawQr(ctx, element)
      return
    case 'image':
      drawImage(ctx, element, options, null)
      return
    case 'frame':
      drawFrame(ctx, element, options)
      return
    case 'table':
      drawTable(ctx, element, options.skipCell?.id === element.id ? options.skipCell : undefined)
      return
    case 'icon':
      drawIcon(ctx, element)
      return
    case 'chart':
      drawChart(ctx, element)
      return
    case 'group':
      for (const child of element.children ?? []) drawElement(ctx, child, options)
      return
    case 'sticker':
      drawSticker(ctx, element, options.time, options.editing)
      return
    case 'mockup':
      drawMockup(ctx, element, {
        image: (id) => source(id, options),
        editing: options.editing,
        sample: (c, w, h) => drawSample(c, w, h, null),
        page: options.nested ? null : (c, page, size) => drawPage(c, page, size, { ...options, editing: false, nested: true }),
        version: assetsVersion(),
      })
      return
    default:
      if (options.editing) {
        ctx.fillStyle = typeof element.fill === 'string' ? safeColor(element.fill, GREY) : GREY
        ctx.fillRect(0, 0, element.width, element.height)
      }
  }
}

/** One element in its place: moved, turned around its centre, with its opacity. Hidden ones are left out. */
export function drawElement(ctx: CanvasRenderingContext2D, element: Element, options: DrawOptions): void {
  if (element.hidden || options.skip?.has(element.id)) return
  ctx.save()
  ctx.translate(element.x + element.width / 2, element.y + element.height / 2)
  if (element.rotation) ctx.rotate((element.rotation * Math.PI) / 180)
  ctx.translate(-element.width / 2, -element.height / 2)
  ctx.globalAlpha *= typeof element.opacity === 'number' ? Math.min(1, Math.max(0, element.opacity)) : 1
  drawLocal(ctx, element, options)
  ctx.restore()
}

export function backgroundOf(page: Page): Paint {
  return cleanPaint((page as Page & { fill?: unknown }).fill ?? page.background, '#ffffff')
}

/** A page: its background (unless the export wants it see-through) and its elements, cut at its edges. */
export function drawPage(ctx: CanvasRenderingContext2D, page: Page, size: { width: number; height: number }, options: DrawOptions & { background?: boolean }): void {
  const box: Box = { x: 0, y: 0, width: size.width, height: size.height }
  if (options.background !== false) {
    const paint = canvasPaint(ctx, backgroundOf(page), box)
    if (paint) {
      ctx.fillStyle = paint
      ctx.fillRect(0, 0, size.width, size.height)
    }
  }
  for (const element of page.elements) drawElement(ctx, element, options)
}

export { firstColor, roundRect }
