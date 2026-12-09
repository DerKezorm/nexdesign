/**
 * The geometry of lines: their ends (arrows, circles, squares …), rounded caps and a bend. Pure functions, so the
 * drawing, the pictures of the side part and the tests share them. A line runs along the middle of its box from the
 * left edge to the right one; a bend lifts its middle (a quadratic curve) and the box must be tall enough to hold it.
 * A "Knicklinie" (elbow) runs along the top of its box to the right and turns down at a right angle to its bottom.
 */

export const LINE_ENDS = ['none', 'arrow', 'open', 'triangle', 'circle', 'ring', 'square', 'diamond', 'bar'] as const
export type LineEnd = (typeof LINE_ENDS)[number]

/** A stored end as the drawing understands it; unknown ones are none (older documents only knew none and arrow). */
export function lineEnd(value: unknown): LineEnd {
  return (LINE_ENDS as readonly unknown[]).includes(value) ? (value as LineEnd) : 'none'
}

/**
 * One end drawn with its tip at (0, 0), pointing along +x (the line comes from the left): SVG paths to fill or to
 * stroke with the line's width, how far the line stops short of the tip (``back``) and how far the end reaches to
 * either side of the line (``reach``).
 */
export type EndShape = { parts: { d: string; mode: 'fill' | 'stroke' }[]; back: number; reach: number }

const n = (value: number) => Math.round(value * 100) / 100

function circlePath(cx: number, r: number): string {
  return `M${n(cx - r)} 0A${n(r)} ${n(r)} 0 1 0 ${n(cx + r)} 0A${n(r)} ${n(r)} 0 1 0 ${n(cx - r)} 0Z`
}

export function endShape(kind: LineEnd, width: number, round = false): EndShape {
  const w = Math.max(0.5, width)
  const head = w * 3 + 6
  const half = head * 0.55
  const dot = w * 1.6 + 3
  // A stroked corner reaches past its point: about half the width when round, a little more than the width as a mitre.
  const inset = round ? w / 2 : w
  switch (kind) {
    case 'arrow':
      return { parts: [{ d: `M0 0L${n(-head)} ${n(-half)}L${n(-head)} ${n(half)}Z`, mode: 'fill' }], back: head * 0.8, reach: half }
    case 'open':
      return { parts: [{ d: `M${n(-head)} ${n(-half)}L${n(-inset)} 0L${n(-head)} ${n(half)}`, mode: 'stroke' }], back: inset, reach: half + w / 2 }
    case 'triangle':
      return { parts: [{ d: `M${n(-inset)} 0L${n(-head)} ${n(-half)}L${n(-head)} ${n(half)}Z`, mode: 'stroke' }], back: head, reach: half + w / 2 }
    case 'circle':
      return { parts: [{ d: circlePath(-dot, dot), mode: 'fill' }], back: dot, reach: dot }
    case 'ring':
      return { parts: [{ d: circlePath(-dot, Math.max(0.5, dot - w / 2)), mode: 'stroke' }], back: dot * 2 - w / 2, reach: dot }
    case 'square':
      return { parts: [{ d: `M${n(-dot * 2)} ${n(-dot)}H0V${n(dot)}H${n(-dot * 2)}Z`, mode: 'fill' }], back: dot, reach: dot }
    case 'diamond': {
      const d = dot * 1.25
      return { parts: [{ d: `M0 0L${n(-d)} ${n(-d * 0.8)}L${n(-d * 2)} 0L${n(-d)} ${n(d * 0.8)}Z`, mode: 'fill' }], back: d, reach: d * 0.8 }
    }
    case 'bar':
      return { parts: [{ d: `M${n(-w / 2)} ${n(-half)}V${n(half)}`, mode: 'stroke' }], back: w / 2, reach: half }
    default:
      return { parts: [], back: 0, reach: w / 2 }
  }
}

/** The bend of a line: how far its middle lifts, as a part of its length (−0.5 to 0.5; up is positive). */
export function bendOf(element: Record<string, unknown>): number {
  const value = element.bend
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(-0.5, Math.min(0.5, value)) : 0
}

/** Whether a line is a "Knicklinie": one right-angle bend from its start along the top to its end at the bottom. */
export function elbowOf(element: Record<string, unknown>): boolean {
  return element.elbow === true
}

/** Rounded caps: stored, or (older documents) round when the line has no ends, as it was drawn before. */
export function roundOf(element: Record<string, unknown>): boolean {
  if (typeof element.round === 'boolean') return element.round
  return lineEnd(element.start) === 'none' && lineEnd(element.end) === 'none'
}

/** The height a line's box needs for its width, its ends and its bend over a given length. */
export function lineHeight(width: number, start: LineEnd, end: LineEnd, bend: number, length: number): number {
  const pad = Math.max(endShape(start, width).reach, endShape(end, width).reach, width / 2)
  return Math.max(24, Math.ceil(2 * (Math.abs(bend) * length + pad) + 4))
}

type Point = { x: number; y: number }

/** Where a line runs in its box: from ``from`` to ``to`` (shortened for its ends), through ``control`` when it bends,
 * and its two tips with the direction each points to (radians). */
export type LineGeometry = {
  from: Point
  to: Point
  control: Point | null
  /** The corner of a "Knicklinie"; the line runs from ``from`` to it and on to ``to``. */
  corner: Point | null
  tips: { at: Point; angle: number; kind: LineEnd }[]
}

export function lineGeometry(box: { width: number; height: number }, width: number, start: LineEnd, end: LineEnd, bend: number, round = false, elbow = false): LineGeometry {
  if (elbow) return elbowGeometry(box, width, start, end, round)
  const y = box.height / 2
  const p0 = { x: 0, y }
  const p1 = { x: box.width, y }
  const head = endShape(start, width, round)
  const tail = endShape(end, width, round)
  const pad = Math.max(head.reach, tail.reach, width / 2)
  // The lift is kept inside the box: a line made wider by hand bends no further than its box allows.
  const room = Math.max(0, y - pad)
  const lift = Math.max(-room, Math.min(room, bend * box.width))
  const control = lift ? { x: box.width / 2, y: y - lift * 2 } : null
  const toward = (from: Point, target: Point) => {
    const dx = target.x - from.x
    const dy = target.y - from.y
    const length = Math.hypot(dx, dy) || 1
    return { x: dx / length, y: dy / length }
  }
  const mid = control ?? { x: box.width / 2, y }
  const u0 = toward(p0, mid)
  const u1 = toward(p1, mid)
  const along = (point: Point, unit: Point, by: number) => ({ x: point.x + unit.x * by, y: point.y + unit.y * by })
  return {
    from: along(p0, u0, head.back),
    to: along(p1, u1, tail.back),
    control,
    corner: null,
    tips: [
      { at: p0, angle: Math.atan2(-u0.y, -u0.x), kind: start },
      { at: p1, angle: Math.atan2(-u1.y, -u1.x), kind: end },
    ],
  }
}

/** A "Knicklinie": from the left along the top of the box (as far down as its ends need) to the right, then down at a
 * right angle to the bottom edge; each end points away from the corner. */
function elbowGeometry(box: { width: number; height: number }, width: number, start: LineEnd, end: LineEnd, round: boolean): LineGeometry {
  const head = endShape(start, width, round)
  const tail = endShape(end, width, round)
  const pad = Math.max(head.reach, tail.reach, width / 2)
  const y = Math.min(pad, box.height / 2)
  const x = Math.max(box.width / 2, box.width - pad)
  const corner = { x, y }
  const p0 = { x: 0, y }
  const p1 = { x, y: box.height }
  // The ends stop short of their tips, but never past the corner.
  const back0 = Math.min(head.back, Math.max(0, x - 0.01))
  const back1 = Math.min(tail.back, Math.max(0, box.height - y - 0.01))
  return {
    from: { x: back0, y },
    to: { x, y: box.height - back1 },
    control: null,
    corner,
    tips: [
      { at: p0, angle: Math.PI, kind: start },
      { at: p1, angle: Math.PI / 2, kind: end },
    ],
  }
}

/** "Enden tauschen": the start's end goes to the end and the other way round; the line itself stays where it is. */
export function swappedEnds(element: Record<string, unknown>): { start: LineEnd; end: LineEnd } {
  return { start: lineEnd(element.end), end: lineEnd(element.start) }
}
