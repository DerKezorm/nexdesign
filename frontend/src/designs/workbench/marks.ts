/**
 * What the surface shows over the page without it being part of the design: the safe margin
 * ("Ränder anzeigen"), the bleed of print formats ("Beschnitt anzeigen", as the print PDF adds it) and the distances of
 * a moved element to its neighbours and the page's edges ("Abstände anzeigen"), with snapping to equal spacing.
 */
import { BLEED_MM } from '../download/files'
import type { Box, DesignFormat } from '../model'

const MM = 96 / 25.4

/** The safe margin inside the page edges, in design pixels: 3 mm on print formats, 5 % of the shorter side on screen
 * formats. */
export function safeMargin(format: Pick<DesignFormat, 'unit'>, page: { width: number; height: number }): number {
  if (format.unit === 'px') return Math.round(Math.min(page.width, page.height) * 0.05)
  return 3 * MM
}

/** The bleed beyond the page edges a print PDF adds (``download/files.ts``); null for screen formats. */
export function bleedOf(format: Pick<DesignFormat, 'unit'>): number | null {
  return format.unit === 'px' ? null : BLEED_MM * MM
}

/** A distance to show: a line from (x1, y1) to (x2, y2) on the page and its length. */
export type Gap = { axis: 'x' | 'y'; x1: number; y1: number; x2: number; y2: number; length: number }

const overlap = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0)

/**
 * The distances of a box to the nearest box on each side that lies level with it (overlapping across), or else to the
 * page's edge on that side. Boxes lying on or across it are not neighbours.
 */
export function gapsAround(box: Box, others: Box[], page: { width: number; height: number }): Gap[] {
  const gaps: Gap[] = []
  const cy = Math.max(box.y, 0) / 2 + Math.min(box.y + box.height, page.height) / 2
  const cx = Math.max(box.x, 0) / 2 + Math.min(box.x + box.width, page.width) / 2
  const level = others.filter((other) => overlap(box.y, box.y + box.height, other.y, other.y + other.height) > 0)
  const upright = others.filter((other) => overlap(box.x, box.x + box.width, other.x, other.x + other.width) > 0)
  const across = (other: Box, axis: 'x' | 'y') => {
    const y0 = Math.max(box.y, other.y)
    const y1 = Math.min(box.y + box.height, other.y + other.height)
    const x0 = Math.max(box.x, other.x)
    const x1 = Math.min(box.x + box.width, other.x + other.width)
    return axis === 'x' ? (y0 + y1) / 2 : (x0 + x1) / 2
  }
  const left = level.filter((other) => other.x + other.width <= box.x).sort((a, b) => b.x + b.width - (a.x + a.width))[0]
  const right = level.filter((other) => other.x >= box.x + box.width).sort((a, b) => a.x - b.x)[0]
  const up = upright.filter((other) => other.y + other.height <= box.y).sort((a, b) => b.y + b.height - (a.y + a.height))[0]
  const down = upright.filter((other) => other.y >= box.y + box.height).sort((a, b) => a.y - b.y)[0]
  const push = (gap: Omit<Gap, 'length'>) => {
    const length = Math.hypot(gap.x2 - gap.x1, gap.y2 - gap.y1)
    if (length > 0.5) gaps.push({ ...gap, length })
  }
  if (left) push({ axis: 'x', x1: left.x + left.width, y1: across(left, 'x'), x2: box.x, y2: across(left, 'x') })
  else if (box.x > 0 && box.x < page.width) push({ axis: 'x', x1: 0, y1: cy, x2: box.x, y2: cy })
  if (right) push({ axis: 'x', x1: box.x + box.width, y1: across(right, 'x'), x2: right.x, y2: across(right, 'x') })
  else if (box.x + box.width < page.width && box.x + box.width > 0) push({ axis: 'x', x1: box.x + box.width, y1: cy, x2: page.width, y2: cy })
  if (up) push({ axis: 'y', x1: across(up, 'y'), y1: up.y + up.height, x2: across(up, 'y'), y2: box.y })
  else if (box.y > 0 && box.y < page.height) push({ axis: 'y', x1: cx, y1: 0, x2: cx, y2: box.y })
  if (down) push({ axis: 'y', x1: across(down, 'y'), y1: box.y + box.height, x2: across(down, 'y'), y2: down.y })
  else if (box.y + box.height < page.height && box.y + box.height > 0) push({ axis: 'y', x1: cx, y1: box.y + box.height, x2: cx, y2: page.height })
  return gaps
}

/** The distances between two boxes (Alt over another element): across each axis where they do not overlap. */
export function gapsBetween(a: Box, b: Box): Gap[] {
  const gaps: Gap[] = []
  const [l, r] = a.x + a.width <= b.x ? [a, b] : b.x + b.width <= a.x ? [b, a] : [null, null]
  if (l && r) {
    const y = Math.max(l.y, r.y) / 2 + Math.min(l.y + l.height, r.y + r.height) / 2
    gaps.push({ axis: 'x', x1: l.x + l.width, y1: y, x2: r.x, y2: y, length: r.x - (l.x + l.width) })
  }
  const [t, d] = a.y + a.height <= b.y ? [a, b] : b.y + b.height <= a.y ? [b, a] : [null, null]
  if (t && d) {
    const x = Math.max(t.x, d.x) / 2 + Math.min(t.x + t.width, d.x + d.width) / 2
    gaps.push({ axis: 'y', x1: x, y1: t.y + t.height, x2: x, y2: d.y, length: d.y - (t.y + t.height) })
  }
  return gaps
}

/**
 * Snapping to equal spacing on one axis: the shift that puts the moving box exactly in the middle between its nearest
 * neighbours level with it on either side, or as far from one of them as two other neighbours stand apart in a row.
 * Null when nothing is within ``threshold``.
 */
export function equalSpacing(box: Box, others: Box[], axis: 'x' | 'y', threshold: number): number | null {
  const start = (one: Box) => (axis === 'x' ? one.x : one.y)
  const size = (one: Box) => (axis === 'x' ? one.width : one.height)
  const level = others.filter((other) => (axis === 'x' ? overlap(box.y, box.y + box.height, other.y, other.y + other.height) : overlap(box.x, box.x + box.width, other.x, other.x + other.width)) > 0)
  const before = level.filter((other) => start(other) + size(other) <= start(box) + threshold).sort((a, b) => start(b) + size(b) - (start(a) + size(a)))
  const after = level.filter((other) => start(other) >= start(box) + size(box) - threshold).sort((a, b) => start(a) - start(b))
  const candidates: number[] = []
  if (before[0] && after[0]) {
    // In the middle between the two.
    const room = start(after[0]) - (start(before[0]) + size(before[0]))
    candidates.push(start(before[0]) + size(before[0]) + (room - size(box)) / 2 - start(box))
  }
  // As far from the neighbour as the two before it (or after it) stand apart.
  if (before[0] && before[1] && start(before[1]) + size(before[1]) <= start(before[0])) {
    const space = start(before[0]) - (start(before[1]) + size(before[1]))
    candidates.push(start(before[0]) + size(before[0]) + space - start(box))
  }
  if (after[0] && after[1] && start(after[0]) + size(after[0]) <= start(after[1])) {
    const space = start(after[1]) - (start(after[0]) + size(after[0]))
    candidates.push(start(after[0]) - space - size(box) - start(box))
  }
  const best = candidates.filter((shift) => Math.abs(shift) <= threshold).sort((a, b) => Math.abs(a) - Math.abs(b))[0]
  return best === undefined ? null : best
}
