/**
 * Colours and colour gradients of text, shapes and the page background: a paint is a
 * colour code, "none", or a gradient with two colours, linear at an angle (as CSS: 90° runs from left to right) or round
 * from a centre given as parts of the box.
 */
export type Gradient = {
  type: 'linear' | 'radial'
  angle: number
  cx: number
  cy: number
  from: string
  to: string
  /** A round gradient that ends at the nearest side of the box instead of its farthest corner (a glow that fades out
   * inside its box, "Elemente › Grafiken › Verläufe"). */
  reach?: 'side'
}
export type Paint = string | Gradient

export type Box = { x: number; y: number; width: number; height: number }

const HEX = /^#[0-9a-f]{3,8}$/i

export function isGradient(paint: unknown): paint is Gradient {
  return !!paint && typeof paint === 'object' && ((paint as Gradient).type === 'linear' || (paint as Gradient).type === 'radial')
}

export function safeColor(color: unknown, fallback = '#14141a'): string {
  return typeof color === 'string' && HEX.test(color) ? color : fallback
}

/** A paint as it may stand in a document: anything else becomes the fallback (nothing from a document runs). */
export function cleanPaint(paint: unknown, fallback: Paint = '#14141a'): Paint {
  if (paint === 'none') return 'none'
  if (isGradient(paint)) {
    return {
      type: paint.type,
      angle: Number.isFinite(paint.angle) ? paint.angle : 90,
      cx: Number.isFinite(paint.cx) ? Math.min(1, Math.max(0, paint.cx)) : 0.5,
      cy: Number.isFinite(paint.cy) ? Math.min(1, Math.max(0, paint.cy)) : 0.5,
      from: safeColor(paint.from),
      to: safeColor(paint.to),
      ...(paint.type === 'radial' && paint.reach === 'side' ? { reach: 'side' as const } : {}),
    }
  }
  return typeof paint === 'string' && HEX.test(paint) ? paint : fallback
}

export function firstColor(paint: Paint): string {
  if (isGradient(paint)) return paint.from
  return paint === 'none' ? '#000000' : paint
}

export function samePaint(a: Paint | undefined, b: Paint | undefined): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

/** The gradient's line through a box, as CSS draws it. */
function linearEnds(angle: number, box: Box): [number, number, number, number] {
  const rad = (angle * Math.PI) / 180
  const dx = Math.sin(rad)
  const dy = -Math.cos(rad)
  const half = (Math.abs(box.width * dx) + Math.abs(box.height * dy)) / 2
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  return [cx - dx * half, cy - dy * half, cx + dx * half, cy + dy * half]
}

/** A paint for a canvas, over a box in the canvas's current coordinates; ``null`` for "none". The optional ``into``
 * moves the gradient's points into another frame (a letter of text on an arc, turned around its own point). */
export function canvasPaint(ctx: CanvasRenderingContext2D, paint: Paint, box: Box, into?: (x: number, y: number) => [number, number]): string | CanvasGradient | null {
  if (paint === 'none') return null
  if (!isGradient(paint)) return safeColor(paint)
  const move = into ?? ((x: number, y: number) => [x, y] as [number, number])
  let gradient: CanvasGradient
  if (paint.type === 'linear') {
    const [x0, y0, x1, y1] = linearEnds(paint.angle, box)
    const [a, b] = move(x0, y0)
    const [c, d] = move(x1, y1)
    gradient = ctx.createLinearGradient(a, b, c, d)
  } else {
    const cx = box.x + paint.cx * box.width
    const cy = box.y + paint.cy * box.height
    const radius =
      paint.reach === 'side'
        ? Math.max(Math.min(cx - box.x, box.x + box.width - cx, cy - box.y, box.y + box.height - cy), 1)
        : Math.max(
            Math.hypot(cx - box.x, cy - box.y),
            Math.hypot(box.x + box.width - cx, cy - box.y),
            Math.hypot(cx - box.x, box.y + box.height - cy),
            Math.hypot(box.x + box.width - cx, box.y + box.height - cy),
            1,
          )
    const [a, b] = move(cx, cy)
    gradient = ctx.createRadialGradient(a, b, 0, a, b, radius)
  }
  gradient.addColorStop(0, safeColor(paint.from))
  gradient.addColorStop(1, safeColor(paint.to))
  return gradient
}

/** The paint as CSS, for swatches and the text editor. */
export function cssPaint(paint: Paint): string {
  if (paint === 'none') return 'transparent'
  if (!isGradient(paint)) return safeColor(paint)
  if (paint.type === 'linear') return `linear-gradient(${paint.angle}deg, ${safeColor(paint.from)}, ${safeColor(paint.to)})`
  return `radial-gradient(circle ${paint.reach === 'side' ? 'closest-side' : 'farthest-corner'} at ${paint.cx * 100}% ${paint.cy * 100}%, ${safeColor(paint.from)}, ${safeColor(paint.to)})`
}
