/**
 * The eraser of photos ("Radierer" in "Foto bearbeiten"): strokes wiped over an image make parts of it see-through,
 * strokes of "Wiederherstellen" bring them back. They are kept on the element in the coordinates of the whole picture
 * (0 to 1 of its width and height, before crop and flip) and their width as a part of the picture's width, so cropping,
 * resizing and flipping keep them where they were wiped. The shared renderer applies them in order to a mask, so the
 * surface, previews and every export show the same.
 */
import type { Element } from '../model'
import { cropOf } from './crop'

export type EraseMode = 'erase' | 'restore'
export type EraseStroke = { mode: EraseMode; size: number; points: number[] }

/** At most this many strokes on one image; the oldest go first (a document stays small). */
export const ERASE_MOST = 300
/** At most this many points in one stroke. */
const POINTS_MOST = 2000

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

/** The strokes of an element as the drawing understands them; broken ones are left out. */
export function eraseOf(element: Element): EraseStroke[] {
  if (!Array.isArray(element.erase)) return []
  return (element.erase as unknown[]).slice(-ERASE_MOST).flatMap((raw): EraseStroke[] => {
    if (!raw || typeof raw !== 'object') return []
    const one = raw as Record<string, unknown>
    const points = Array.isArray(one.points) ? (one.points as unknown[]).slice(0, POINTS_MOST * 2) : []
    if (points.length < 2 || points.length % 2 || !points.every(finite) || !finite(one.size) || one.size <= 0) return []
    return [{ mode: one.mode === 'restore' ? 'restore' : 'erase', size: Math.min(4, one.size), points: points as number[] }]
  })
}

/** A point of the element's own box (0 to width, 0 to height) on the whole picture (0 to 1), through crop and flip. */
export function toImagePoint(element: Element, local: { x: number; y: number }): { u: number; v: number } {
  const crop = cropOf(element)
  let fx = local.x / Math.max(1e-6, element.width)
  let fy = local.y / Math.max(1e-6, element.height)
  if (element.flipX) fx = 1 - fx
  if (element.flipY) fy = 1 - fy
  return { u: crop.x + fx * crop.w, v: crop.y + fy * crop.h }
}

/** The other way: a point of the picture in the element's own box. */
export function fromImagePoint(element: Element, point: { u: number; v: number }): { x: number; y: number } {
  const crop = cropOf(element)
  let fx = (point.u - crop.x) / crop.w
  let fy = (point.v - crop.y) / crop.h
  if (element.flipX) fx = 1 - fx
  if (element.flipY) fy = 1 - fy
  return { x: fx * element.width, y: fy * element.height }
}

/** A brush ``width`` design pixels wide on the element, as a part of the whole picture's width. */
export function brushOnImage(element: Element, width: number): number {
  return (width * cropOf(element).w) / Math.max(1e-6, element.width)
}

/** A point of the page in the element's own box (turned back around its centre). */
export function pageToLocal(element: Element, at: { x: number; y: number }): { x: number; y: number } {
  const angle = (-(element.rotation || 0) * Math.PI) / 180
  const cx = element.x + element.width / 2
  const cy = element.y + element.height / 2
  return {
    x: (at.x - cx) * Math.cos(angle) - (at.y - cy) * Math.sin(angle) + element.width / 2,
    y: (at.x - cx) * Math.sin(angle) + (at.y - cy) * Math.cos(angle) + element.height / 2,
  }
}

/** A wiped stroke made of points of the page: in the picture's coordinates, rounded, at most ``POINTS_MOST`` points. */
export function strokeOnImage(element: Element, mode: EraseMode, width: number, pagePoints: { x: number; y: number }[]): EraseStroke | null {
  if (!pagePoints.length) return null
  const step = Math.max(1, Math.ceil(pagePoints.length / POINTS_MOST))
  const round = (value: number) => Math.round(value * 10000) / 10000
  const points = pagePoints
    .filter((_, index) => index % step === 0 || index === pagePoints.length - 1)
    .flatMap((at) => {
      const point = toImagePoint(element, pageToLocal(element, at))
      return [round(point.u), round(point.v)]
    })
  const size = round(brushOnImage(element, width))
  return size > 0 ? { mode, size, points } : null
}

/**
 * The mask of the strokes on a context whose coordinates are pixels of the picture (``width`` × ``height``): opaque
 * where the picture stays, cleared (``destination-out``) where it was wiped, opaque again where it was brought back.
 */
export function drawEraseMask(ctx: CanvasRenderingContext2D, strokes: EraseStroke[], width: number, height: number): void {
  ctx.save()
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = '#000000'
  ctx.fillRect(0, 0, width, height)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const stroke of strokes) {
    ctx.globalCompositeOperation = stroke.mode === 'erase' ? 'destination-out' : 'source-over'
    ctx.strokeStyle = '#000000'
    ctx.fillStyle = '#000000'
    const lineWidth = stroke.size * width
    const p = stroke.points
    if (p.length === 2) {
      ctx.beginPath()
      ctx.arc(p[0] * width, p[1] * height, lineWidth / 2, 0, Math.PI * 2)
      ctx.fill()
      continue
    }
    ctx.lineWidth = lineWidth
    ctx.beginPath()
    ctx.moveTo(p[0] * width, p[1] * height)
    for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i] * width, p[i + 1] * height)
    ctx.stroke()
  }
  ctx.restore()
}
