/**
 * The tools of "Zeichnen": "Stift" (thin and round), "Marker" (thick and flat), "Leuchtstift" (see-through,
 * multiplied with what lies under it) and "Radierer", which takes away every stroke it touches. Each pen keeps its own
 * colour and width; a stroke keeps its pen in ``pen`` (missing is "Stift", so older strokes stay as they were) and its
 * see-through in its ``opacity``.
 */
import type { Element } from '../model'

export const PENS = ['pen', 'marker', 'highlighter'] as const
export type Pen = (typeof PENS)[number]
export type DrawTool = Pen | 'eraser'
export const DRAW_TOOLS: readonly DrawTool[] = [...PENS, 'eraser']

export type PenSetting = { color: string; width: number }

/** How each tool starts: the eraser's width is its diameter. */
export const PEN_START: Record<DrawTool, PenSetting> = {
  pen: { color: '#14141a', width: 5 },
  marker: { color: '#2563eb', width: 16 },
  highlighter: { color: '#facc15', width: 28 },
  eraser: { color: '#000000', width: 24 },
}

/** The see-through of a new stroke of the highlighter. */
export const HIGHLIGHT_OPACITY = 0.45

export function penOf(element: Record<string, unknown>): Pen {
  return element.pen === 'marker' || element.pen === 'highlighter' ? element.pen : 'pen'
}

/** The line's look per pen: the ends, and whether it multiplies with what lies below. */
export function penLook(pen: Pen): { cap: CanvasLineCap; multiply: boolean } {
  if (pen === 'marker') return { cap: 'square', multiply: false }
  if (pen === 'highlighter') return { cap: 'butt', multiply: true }
  return { cap: 'round', multiply: false }
}

type Point = { x: number; y: number }

function segmentDistance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length = dx * dx + dy * dy
  const t = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

/** Whether the eraser, a circle of ``radius`` round ``at`` (page coordinates), touches the drawn line of a stroke;
 * turned strokes are turned back around their centre first. */
export function strokeHit(element: Element, at: Point, radius: number): boolean {
  if (element.type !== 'draw') return false
  const angle = (-(element.rotation || 0) * Math.PI) / 180
  const cx = element.x + element.width / 2
  const cy = element.y + element.height / 2
  const local = {
    x: (at.x - cx) * Math.cos(angle) - (at.y - cy) * Math.sin(angle) + element.width / 2,
    y: (at.x - cx) * Math.sin(angle) + (at.y - cy) * Math.cos(angle) + element.height / 2,
  }
  const raw = Array.isArray(element.points) ? (element.points as unknown[]).map(Number).filter(Number.isFinite) : []
  const stroke = element.stroke as { width?: unknown } | undefined
  const half = (typeof stroke?.width === 'number' ? stroke.width : 5) / 2
  const reach = radius + half
  const points: Point[] = []
  for (let i = 0; i + 1 < raw.length; i += 2) points.push({ x: raw[i] * element.width, y: raw[i + 1] * element.height })
  if (!points.length) points.push({ x: element.width / 2, y: element.height / 2 })
  if (points.length === 1) return Math.hypot(local.x - points[0].x, local.y - points[0].y) <= reach
  for (let i = 0; i < points.length - 1; i++) if (segmentDistance(local, points[i], points[i + 1]) <= reach) return true
  return false
}

/** The points between two places of the eraser, no further apart than half its radius, so a fast move misses
 * nothing. */
export function eraserPath(from: Point, to: Point, radius: number): Point[] {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / Math.max(1, radius / 2)))
  return Array.from({ length: steps }, (_, i) => ({ x: from.x + ((to.x - from.x) * (i + 1)) / steps, y: from.y + ((to.y - from.y) * (i + 1)) / steps }))
}

/** The strokes of ``elements`` the eraser touches along ``path``; locked and hidden ones stay. */
export function erasedBy(elements: Element[], path: Point[], radius: number): string[] {
  return elements.filter((element) => element.type === 'draw' && !element.locked && !element.hidden && path.some((at) => strokeHit(element, at, radius))).map((element) => element.id)
}
