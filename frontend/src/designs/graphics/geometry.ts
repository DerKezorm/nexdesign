/**
 * Small geometry for the graphics nexdesign draws itself ("Elemente › Grafiken"): a seeded random source, SVG path
 * text from points, smooth curves through points, and filled outlines around a line (brush strokes, hand-drawn
 * arrows and underlines are filled paths, so a graphic needs nothing but ``paths`` with a colour each).
 */

export type Point = [number, number]

/** A random source that gives the same numbers for the same seed (mulberry32), so "Neu würfeln" is repeatable. */
export function seeded(seed: number): () => number {
  let a = (seed | 0) ^ 0x9e3779b9
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A number for path text: at most two decimals, no trailing zeros. */
export function num(value: number): string {
  const rounded = Math.round(value * 100) / 100
  return Object.is(rounded, -0) ? '0' : String(rounded)
}

const pt = ([x, y]: Point) => `${num(x)} ${num(y)}`

/** Straight lines through the points; closed unless ``open``. */
export function poly(points: Point[], open = false): string {
  if (!points.length) return ''
  return 'M' + points.map(pt).join('L') + (open ? '' : 'Z')
}

export function rect(x: number, y: number, w: number, h: number, r = 0): string {
  if (r <= 0) return `M${num(x)} ${num(y)}H${num(x + w)}V${num(y + h)}H${num(x)}Z`
  const k = Math.min(r, w / 2, h / 2)
  return (
    `M${num(x + k)} ${num(y)}H${num(x + w - k)}A${num(k)} ${num(k)} 0 0 1 ${num(x + w)} ${num(y + k)}V${num(y + h - k)}` +
    `A${num(k)} ${num(k)} 0 0 1 ${num(x + w - k)} ${num(y + h)}H${num(x + k)}A${num(k)} ${num(k)} 0 0 1 ${num(x)} ${num(y + h - k)}` +
    `V${num(y + k)}A${num(k)} ${num(k)} 0 0 1 ${num(x + k)} ${num(y)}Z`
  )
}

export function ellipse(cx: number, cy: number, rx: number, ry = rx): string {
  return `M${num(cx - rx)} ${num(cy)}A${num(rx)} ${num(ry)} 0 1 0 ${num(cx + rx)} ${num(cy)}A${num(rx)} ${num(ry)} 0 1 0 ${num(cx - rx)} ${num(cy)}Z`
}

/** A ring (a circle with a round hole), drawn with the even-odd rule. */
export function ring(cx: number, cy: number, r: number, width: number): string {
  return ellipse(cx, cy, r) + ellipse(cx, cy, Math.max(0.1, r - width))
}

/** A smooth closed curve through the points (Catmull-Rom as cubic Béziers). */
export function smoothClosed(points: Point[], tension = 1): string {
  const n = points.length
  if (n < 3) return poly(points)
  let d = `M${pt(points[0])}`
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n]
    const p1 = points[i]
    const p2 = points[(i + 1) % n]
    const p3 = points[(i + 2) % n]
    const c1: Point = [p1[0] + ((p2[0] - p0[0]) / 6) * tension, p1[1] + ((p2[1] - p0[1]) / 6) * tension]
    const c2: Point = [p2[0] - ((p3[0] - p1[0]) / 6) * tension, p2[1] - ((p3[1] - p1[1]) / 6) * tension]
    d += `C${pt(c1)} ${pt(c2)} ${pt(p2)}`
  }
  return d + 'Z'
}

/** Points along a smooth open curve through the given points (Catmull-Rom), ``steps`` per piece. */
export function smoothPoints(points: Point[], steps = 12): Point[] {
  if (points.length < 3) return points
  const out: Point[] = []
  const at = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))]
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = at(i - 1)
    const p1 = at(i)
    const p2 = at(i + 1)
    const p3 = at(i + 2)
    for (let s = 0; s < steps; s++) {
      const t = s / steps
      const t2 = t * t
      const t3 = t2 * t
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  out.push(points[points.length - 1])
  return out
}

/** Points along a function of t from 0 to 1. */
export function sample(fn: (t: number) => Point, steps: number): Point[] {
  return Array.from({ length: steps + 1 }, (_, i) => fn(i / steps))
}

/**
 * A filled outline around a line through ``points``: ``width`` is the thickness at a place (0 at the start, 1 at
 * the end of the line), the ends are round unless ``flat``. This is how strokes become paths of a graphic.
 */
export function stroke(points: Point[], width: number | ((t: number) => number), flat = false): string {
  const clean = points.filter((p, i) => i === 0 || Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) > 1e-6)
  if (clean.length < 2) return ''
  const w = typeof width === 'number' ? () => width : width
  const n = clean.length
  const left: Point[] = []
  const right: Point[] = []
  const normals: Point[] = []
  for (let i = 0; i < n; i++) {
    const a = clean[Math.max(0, i - 1)]
    const b = clean[Math.min(n - 1, i + 1)]
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const len = Math.hypot(dx, dy) || 1
    normals.push([-dy / len, dx / len])
  }
  for (let i = 0; i < n; i++) {
    const half = Math.max(0.05, w(i / (n - 1)) / 2)
    const [nx, ny] = normals[i]
    left.push([clean[i][0] + nx * half, clean[i][1] + ny * half])
    right.push([clean[i][0] - nx * half, clean[i][1] - ny * half])
  }
  const cap = (center: Point, normal: Point, half: number, forward: boolean): Point[] => {
    if (flat) return []
    const out: Point[] = []
    const base = Math.atan2(normal[1], normal[0])
    for (let s = 1; s < 8; s++) {
      const a = forward ? base - (Math.PI * s) / 8 : base + Math.PI - (Math.PI * s) / 8
      out.push([center[0] + Math.cos(a) * half, center[1] + Math.sin(a) * half])
    }
    return out
  }
  const endHalf = Math.max(0.05, w(1) / 2)
  const startHalf = Math.max(0.05, w(0) / 2)
  const outline = [...left, ...cap(clean[n - 1], normals[n - 1], endHalf, true), ...right.reverse(), ...cap(clean[0], [-normals[0][0], -normals[0][1]], startHalf, true)]
  return poly(outline)
}

/** The box around path points, for graphics that are made from points. */
export function bounds(points: Point[]): { x: number; y: number; w: number; h: number } {
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

/** A point on a circle; angle 0 points up, clockwise. */
export function polar(cx: number, cy: number, r: number, angle: number): Point {
  return [cx + Math.sin(angle) * r, cy - Math.cos(angle) * r]
}
