/**
 * Rounded corners for every shape made of straight edges: the basic shapes and the paths from Canva that only hold
 * straight lines. Pure functions that give SVG path data, so tests can read them without a canvas.
 */
import type { ShapeKind } from '../shapes/library/geometry'

export type Point = [number, number]

/** The basic shapes that can have rounded corners ("Ecken"); the ellipse has none. */
export const ROUNDABLE: ShapeKind[] = ['rect', 'round', 'triangle', 'diamond', 'hexagon', 'star', 'arrow', 'speech']

/** The built-in rounding of a shape that is rounded already without a radius of its own ("round", "speech"). */
export function builtInRadius(kind: string | undefined, w: number, h: number): number {
  if (kind === 'round') return Math.min(24, w / 4, h / 4)
  if (kind === 'speech') return Math.min(20, w / 5, h / 5)
  return 0
}

/** The corners of a basic shape in its box, clockwise; null for the ellipse and unknown kinds. */
export function polygonPoints(kind: string | undefined, w: number, h: number): Point[] | null {
  switch (kind ?? 'rect') {
    case 'rect':
    case 'round':
      return [[0, 0], [w, 0], [w, h], [0, h]]
    case 'triangle':
      return [[w / 2, 0], [w, h], [0, h]]
    case 'diamond':
      return [[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]]
    case 'hexagon':
      return [[w * 0.25, 0], [w * 0.75, 0], [w, h / 2], [w * 0.75, h], [w * 0.25, h], [0, h / 2]]
    case 'star': {
      const points: Point[] = []
      for (let i = 0; i < 10; i++) {
        const angle = -Math.PI / 2 + (i * Math.PI) / 5
        const r = i % 2 === 0 ? 0.5 : 0.21
        points.push([w / 2 + Math.cos(angle) * w * r, h / 2 + Math.sin(angle) * h * r * 1.05 + h * 0.04])
      }
      return points
    }
    case 'arrow':
      return [[0, h * 0.3], [w * 0.62, h * 0.3], [w * 0.62, 0], [w, h / 2], [w * 0.62, h], [w * 0.62, h * 0.7], [0, h * 0.7]]
    case 'speech': {
      const bh = h * 0.78
      return [[0, 0], [w, 0], [w, bh], [w * 0.38, bh], [w * 0.18, h], [w * 0.22, bh], [0, bh]]
    }
    default:
      return null
  }
}

function num(value: number): string {
  return String(Math.round(value * 1000) / 1000)
}

/**
 * One closed outline through ``points`` with every corner rounded by ``radius``. A corner gets less where its edges
 * are too short (at most half of the shorter edge each), straight runs stay as they are.
 */
export function roundedPolygon(points: Point[], radius: number): string {
  const n = points.length
  if (n < 3) return ''
  const parts: string[] = []
  for (let i = 0; i < n; i++) {
    const p = points[i]
    const a = points[(i + n - 1) % n]
    const b = points[(i + 1) % n]
    const ax = a[0] - p[0]
    const ay = a[1] - p[1]
    const bx = b[0] - p[0]
    const by = b[1] - p[1]
    const la = Math.hypot(ax, ay)
    const lb = Math.hypot(bx, by)
    const cos = la > 0 && lb > 0 ? (ax * bx + ay * by) / (la * lb) : 1
    const angle = Math.acos(Math.max(-1, Math.min(1, cos)))
    // Straight on (or folded back): no corner to round.
    if (radius <= 0 || la === 0 || lb === 0 || angle < 1e-3 || Math.PI - angle < 1e-3) {
      parts.push(`${parts.length ? 'L' : 'M'}${num(p[0])} ${num(p[1])}`)
      continue
    }
    const tan = Math.tan(angle / 2)
    const t = Math.min(radius / tan, la / 2, lb / 2)
    const r = t * tan
    const t1: Point = [p[0] + (ax / la) * t, p[1] + (ay / la) * t]
    const t2: Point = [p[0] + (bx / lb) * t, p[1] + (by / lb) * t]
    // Turning to the right on the screen (y downwards) is a clockwise arc.
    const sweep = -ax * by + ay * bx > 0 ? 1 : 0
    parts.push(`${parts.length ? 'L' : 'M'}${num(t1[0])} ${num(t1[1])}`)
    parts.push(`A${num(r)} ${num(r)} 0 0 ${sweep} ${num(t2[0])} ${num(t2[1])}`)
  }
  return parts.join('') + 'Z'
}

/**
 * The outlines of an SVG path made only of straight lines (M, L, H, V, Z, also relative), each as a list of corners;
 * null if the path holds curves or arcs, which keep their own shape.
 */
export function straightOutlines(d: string): Point[][] | null {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g)
  if (!tokens) return null
  const outlines: Point[][] = []
  let current: Point[] = []
  let x = 0
  let y = 0
  let startX = 0
  let startY = 0
  let command = ''
  let i = 0
  const next = (): number => {
    const value = Number(tokens[i++])
    if (!Number.isFinite(value)) throw new Error('number')
    return value
  }
  const close = () => {
    if (current.length >= 3) outlines.push(current)
    current = []
  }
  try {
    while (i < tokens.length) {
      if (/[a-zA-Z]/.test(tokens[i])) command = tokens[i++]
      else if (!command) return null
      const rel = command === command.toLowerCase()
      switch (command.toUpperCase()) {
        case 'M': {
          close()
          const nx = next()
          const ny = next()
          x = rel ? x + nx : nx
          y = rel ? y + ny : ny
          startX = x
          startY = y
          current.push([x, y])
          command = rel ? 'l' : 'L'
          break
        }
        case 'L': {
          const nx = next()
          const ny = next()
          x = rel ? x + nx : nx
          y = rel ? y + ny : ny
          current.push([x, y])
          break
        }
        case 'H':
          x = rel ? x + next() : next()
          current.push([x, y])
          break
        case 'V':
          y = rel ? y + next() : next()
          current.push([x, y])
          break
        case 'Z':
          x = startX
          y = startY
          close()
          break
        default:
          return null
      }
    }
  } catch {
    return null
  }
  close()
  // A last corner on the first one (the path went back before Z) is the same corner.
  return outlines.map((points) => {
    const first = points[0]
    const last = points[points.length - 1]
    return Math.abs(first[0] - last[0]) < 1e-6 && Math.abs(first[1] - last[1]) < 1e-6 ? points.slice(0, -1) : points
  }).filter((points) => points.length >= 3)
}

/**
 * The rounded outline of a shape as SVG path data in its box w × h, or null when the shape keeps its own outline
 * (no radius, an ellipse, a path with curves). ``path`` is the SVG path and its box for ``kind`` "path".
 */
export function roundedOutline(kind: string | undefined, w: number, h: number, radius: number, path: { d: string; view: [number, number] } | null = null): string | null {
  if (!(radius > 0) || !(w > 0) || !(h > 0)) return null
  if (kind === 'path') {
    if (!path) return null
    const outlines = straightOutlines(path.d)
    if (!outlines || !outlines.length) return null
    const sx = w / path.view[0]
    const sy = h / path.view[1]
    return outlines.map((points) => roundedPolygon(points.map(([px, py]) => [px * sx, py * sy]), radius)).join('')
  }
  const points = polygonPoints(kind, w, h)
  return points ? roundedPolygon(points, radius) : null
}

/** Whether ``element``'s outline can take rounded corners ("Ecken" in the panel and the bar). */
export function canRound(element: { type?: string; shape?: unknown; lib?: unknown; path?: unknown; view?: unknown }): boolean {
  if (typeof element.lib === 'string') return false
  // A frame without a kind of its own is round (see ``drawFrame``).
  const kind = typeof element.shape === 'string' ? element.shape : element.type === 'frame' ? 'ellipse' : 'rect'
  if (kind === 'path') {
    if (typeof element.path !== 'string' || !Array.isArray(element.view)) return false
    const outlines = straightOutlines(element.path)
    return !!outlines && outlines.length > 0
  }
  return (ROUNDABLE as string[]).includes(kind)
}

/** What the corners store for "0" on a shape that is rounded by itself ("round", "speech"): sharp, but its own. */
export const SHARP = 0.01

/** The corners as the panel shows them: the own radius, or the rounding a "round" or "speech" has built in. */
export function cornersOf(element: { shape?: unknown; radius?: unknown; width: number; height: number }): number {
  const own = typeof element.radius === 'number' && element.radius > 0 ? element.radius : 0
  return own || Math.round(builtInRadius(element.shape as string | undefined, element.width, element.height))
}

/** The change for corners set to ``radius``; "0" on a shape rounded by itself stays sharp (``SHARP``). */
export function cornersPatch(element: { shape?: unknown; width: number; height: number }, radius: number): { radius: number } {
  const r = Math.max(0, Number.isFinite(radius) ? radius : 0)
  return { radius: r === 0 && builtInRadius(element.shape as string | undefined, element.width, element.height) > 0 ? SHARP : r }
}
