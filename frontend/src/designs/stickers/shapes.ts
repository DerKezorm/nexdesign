/**
 * Small helpers for drawing stickers as paths: polygons, stars, hearts, pills, path lengths, and the loops their parts
 * move in. Coordinates are view units of the sticker (mostly 100 × 100).
 */
import type { Channel, Ease, Part, StickerDef } from './engine'

const r1 = (n: number) => Math.round(n * 10) / 10

/** A star or a burst: ``n`` points between radius ``outer`` and ``inner``, the first one up. */
export function star(cx: number, cy: number, outer: number, inner: number, n: number, turn = -90): string {
  const out: string[] = []
  for (let i = 0; i < n * 2; i++) {
    const radius = i % 2 === 0 ? outer : inner
    const angle = ((turn + (i * 180) / n) * Math.PI) / 180
    out.push(`${i === 0 ? 'M' : 'L'}${r1(cx + Math.cos(angle) * radius)} ${r1(cy + Math.sin(angle) * radius)}`)
  }
  return out.join(' ') + ' Z'
}

/** A regular polygon. */
export function polygon(cx: number, cy: number, radius: number, n: number, turn = -90): string {
  const out: string[] = []
  for (let i = 0; i < n; i++) {
    const angle = ((turn + (i * 360) / n) * Math.PI) / 180
    out.push(`${i === 0 ? 'M' : 'L'}${r1(cx + Math.cos(angle) * radius)} ${r1(cy + Math.sin(angle) * radius)}`)
  }
  return out.join(' ') + ' Z'
}

/** A heart of width ``w`` around (cx, cy). */
export function heart(cx: number, cy: number, w: number): string {
  const k = w / 84
  const p = (x: number, y: number) => `${r1(cx + (x - 50) * k)} ${r1(cy + (y - 52) * k)}`
  return `M${p(50, 84)} C${p(20, 64)} ${p(8, 46)} ${p(20, 30)} C${p(30, 17)} ${p(46, 21)} ${p(50, 34)} C${p(54, 21)} ${p(70, 17)} ${p(80, 30)} C${p(92, 46)} ${p(80, 64)} ${p(50, 84)} Z`
}

/** A rectangle with round corners. */
export function rounded(x: number, y: number, w: number, h: number, radius: number): string {
  const r = Math.min(radius, w / 2, h / 2)
  return `M${r1(x + r)} ${r1(y)} H${r1(x + w - r)} A${r1(r)} ${r1(r)} 0 0 1 ${r1(x + w)} ${r1(y + r)} V${r1(y + h - r)} A${r1(r)} ${r1(r)} 0 0 1 ${r1(x + w - r)} ${r1(y + h)} H${r1(x + r)} A${r1(r)} ${r1(r)} 0 0 1 ${r1(x)} ${r1(y + h - r)} V${r1(y + r)} A${r1(r)} ${r1(r)} 0 0 1 ${r1(x + r)} ${r1(y)} Z`
}

/** A four-pointed sparkle. */
export function sparkle(cx: number, cy: number, radius: number): string {
  const q = radius * 0.22
  return `M${r1(cx)} ${r1(cy - radius)} Q${r1(cx + q)} ${r1(cy - q)} ${r1(cx + radius)} ${r1(cy)} Q${r1(cx + q)} ${r1(cy + q)} ${r1(cx)} ${r1(cy + radius)} Q${r1(cx - q)} ${r1(cy + q)} ${r1(cx - radius)} ${r1(cy)} Q${r1(cx - q)} ${r1(cy - q)} ${r1(cx)} ${r1(cy - radius)} Z`
}

/** A wavy line from x0 to x1 at height y. */
export function wave(x0: number, x1: number, y: number, height: number, bumps: number): string {
  const step = (x1 - x0) / bumps
  let d = `M${r1(x0)} ${r1(y)}`
  for (let i = 0; i < bumps; i++) d += ` Q${r1(x0 + step * (i + 0.5))} ${r1(y + (i % 2 ? height : -height))} ${r1(x0 + step * (i + 1))} ${r1(y)}`
  return d
}

/** A zigzag from x0 to x1 at height y. */
export function zigzag(x0: number, x1: number, y: number, height: number, teeth: number): string {
  const step = (x1 - x0) / teeth
  let d = `M${r1(x0)} ${r1(y)}`
  for (let i = 0; i < teeth; i++) d += ` L${r1(x0 + step * (i + 0.5))} ${r1(y + (i % 2 ? height : -height))} L${r1(x0 + step * (i + 1))} ${r1(y)}`
  return d
}

/** The length of a path made of absolute M, L, H, V, C, Q, A and Z (arcs counted as straight; enough for dashes). */
export function pathLength(d: string): number {
  const tokens = d.match(/[MLHVCQAZ]|-?\d*\.?\d+/gi) ?? []
  let i = 0
  let x = 0
  let y = 0
  let sx = 0
  let sy = 0
  let length = 0
  let command = 'M'
  const num = () => Number(tokens[i++])
  const bezier = (points: [number, number][]) => {
    let last = points[0]
    for (let s = 1; s <= 16; s++) {
      const t = s / 16
      let list = points
      while (list.length > 1) list = list.slice(1).map((point, index) => [list[index][0] + (point[0] - list[index][0]) * t, list[index][1] + (point[1] - list[index][1]) * t])
      length += Math.hypot(list[0][0] - last[0], list[0][1] - last[1])
      last = list[0]
    }
  }
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) command = tokens[i++].toUpperCase()
    switch (command) {
      case 'M':
        x = sx = num()
        y = sy = num()
        command = 'L'
        break
      case 'L': {
        const nx = num()
        const ny = num()
        length += Math.hypot(nx - x, ny - y)
        x = nx
        y = ny
        break
      }
      case 'H': {
        const nx = num()
        length += Math.abs(nx - x)
        x = nx
        break
      }
      case 'V': {
        const ny = num()
        length += Math.abs(ny - y)
        y = ny
        break
      }
      case 'C': {
        const points: [number, number][] = [[x, y], [num(), num()], [num(), num()], [num(), num()]]
        bezier(points)
        ;[x, y] = points[3]
        break
      }
      case 'Q': {
        const points: [number, number][] = [[x, y], [num(), num()], [num(), num()]]
        bezier(points)
        ;[x, y] = points[2]
        break
      }
      case 'A': {
        i += 5
        const nx = num()
        const ny = num()
        length += Math.hypot(nx - x, ny - y) * 1.3
        x = nx
        y = ny
        break
      }
      case 'Z':
        length += Math.hypot(sx - x, sy - y)
        x = sx
        y = sy
        break
      default:
        i++
    }
  }
  return length
}

// ---- Loops --------------------------------------------------------------------------------------------------------------

/** There and back: ``a`` at the start and end of the loop, ``b`` in its middle. */
export const swing = (a: number, b: number, ease: Ease = 'io'): Channel => [
  [0, a, ease],
  [0.5, b, ease],
  [1, a],
]
/** Round and round. */
export const turning = (turns = 1): Channel => [
  [0, 0],
  [1, 360 * turns],
]
/** An eye that blinks once a loop. */
export const blink: Channel = [
  [0, 1],
  [0.44, 1, 'io'],
  [0.48, 0.08, 'io'],
  [0.53, 1],
  [1, 1],
]
/** Pops up, stays, and goes again. */
export const popInOut: Channel = [
  [0, 0, 'back'],
  [0.22, 1],
  [0.84, 1, 'in'],
  [1, 0],
]
/** A line drawn, held, and gone again. */
export const drawn: Channel = [
  [0, 0, 'io'],
  [0.45, 1],
  [1, 1],
]
export const fadeAtEnd: Channel = [
  [0, 1],
  [0.82, 1, 'io'],
  [0.98, 0],
  [1, 0],
]
/** Bounces up and lands, twice. */
export const hop = (height: number): Channel => [
  [0, 0, 'out'],
  [0.25, -height, 'in'],
  [0.5, 0, 'out'],
  [0.65, -height * 0.35, 'in'],
  [0.8, 0],
  [1, 0],
]
/** Squashed a little where it lands. */
export const squash: Channel = [
  [0, 1],
  [0.47, 1, 'out'],
  [0.52, 0.86, 'io'],
  [0.6, 1],
  [1, 1],
]
/** Shakes briefly, then rests. */
export const shake = (amount: number): Channel => [
  [0, 0],
  [0.06, amount],
  [0.12, -amount],
  [0.18, amount * 0.7],
  [0.24, -amount * 0.7],
  [0.3, amount * 0.3],
  [0.36, 0],
  [1, 0],
]
/** Off, on, off for a moment each loop (``on`` from ``a`` to ``b``). */
export const window_ = (a: number, b: number): Channel => [
  [0, 0],
  [a, 0, 'out'],
  [a + 0.06, 1],
  [b, 1, 'in'],
  [Math.min(1, b + 0.06), 0],
  [1, 0],
]
/** From the middle outwards and fading (confetti, sparks). */
export const outward = (distance: number): Channel => [
  [0, 0, 'out'],
  [0.7, distance],
  [1, distance],
]
export const fadeOut: Channel = [
  [0, 0],
  [0.06, 1],
  [0.5, 1, 'in'],
  [0.85, 0],
  [1, 0],
]

/** Fills in the lengths of the lines that are drawn. */
export function withLengths(def: StickerDef): StickerDef {
  return { ...def, parts: def.parts.map((part): Part => (part.k?.draw && part.d && !part.len ? { ...part, len: Math.ceil(pathLength(part.d)) + 2 } : part)) }
}
