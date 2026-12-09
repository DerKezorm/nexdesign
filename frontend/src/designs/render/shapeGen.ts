/**
 * Makers of outlines for the shapes and frames of "Elemente": regular polygons, stars, gears, rosettes, flowers,
 * clouds, hearts, drops, banners, arrows, bubbles and more. Everything is drawn here as SVG path data, no picture or
 * path from elsewhere. A maker draws in its own coordinates (often around 0, 0); ``Pen.done`` moves the drawing into
 * a box starting at 0, 0 whose longer side is 100, and gives that box as ``view`` – the form an element with
 * ``shape: 'path'`` keeps (see ``draw.ts``). Outlines made only of straight lines stay straight (M, L, Z), so their
 * corners can be rounded (``corners.ts``).
 */

export type Pt = [number, number]
/** A room for text, as parts of the box: x, y, width, height. */
export type Room = [number, number, number, number]
/** An outline in its box. ``room`` is where a text goes inside it (the middle part of the box when missing). */
export type Outline = { d: string; view: [number, number]; room?: Room }

type Cmd = { c: 'M' | 'L' | 'C' | 'Q' | 'Z'; p: Pt[] }

const DEG = Math.PI / 180

function round(value: number, places = 2): number {
  const k = 10 ** places
  const out = Math.round(value * k) / k
  return Object.is(out, -0) ? 0 : out
}

export function polar(r: number, angle: number, cx = 0, cy = 0): Pt {
  return [cx + Math.cos(angle * DEG) * r, cy + Math.sin(angle * DEG) * r]
}

/**
 * Draws an outline command by command. ``tf`` changes every point as it is drawn (turning, mirroring), so one maker
 * gives several positions of a shape.
 */
export class Pen {
  private cmds: Cmd[] = []
  private at: Pt | null = null
  private start: Pt | null = null

  constructor(private readonly tf: (p: Pt) => Pt = (p) => p) {}

  M(p: Pt): this {
    this.cmds.push({ c: 'M', p: [this.tf(p)] })
    this.at = p
    this.start = p
    return this
  }

  L(p: Pt): this {
    if (!this.at) return this.M(p)
    this.cmds.push({ c: 'L', p: [this.tf(p)] })
    this.at = p
    return this
  }

  C(a: Pt, b: Pt, p: Pt): this {
    this.cmds.push({ c: 'C', p: [this.tf(a), this.tf(b), this.tf(p)] })
    this.at = p
    return this
  }

  Q(a: Pt, p: Pt): this {
    this.cmds.push({ c: 'Q', p: [this.tf(a), this.tf(p)] })
    this.at = p
    return this
  }

  /** Straight lines through all ``points``; the first one starts a new outline when ``move``. */
  poly(points: Pt[], move = true): this {
    points.forEach((p, i) => (i === 0 && move ? this.M(p) : this.L(p)))
    return this
  }

  /** An elliptic arc around (cx, cy) from angle ``a0`` to ``a1`` (degrees, clockwise on the screen when a1 > a0). */
  arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, move = false): this {
    const begin: Pt = [cx + Math.cos(a0 * DEG) * rx, cy + Math.sin(a0 * DEG) * ry]
    if (move || !this.at) this.M(begin)
    else if (Math.hypot(this.at[0] - begin[0], this.at[1] - begin[1]) > 1e-6) this.L(begin)
    const steps = Math.max(1, Math.ceil(Math.abs(a1 - a0) / 90))
    const step = (a1 - a0) / steps
    for (let i = 0; i < steps; i++) {
      const s = (a0 + step * i) * DEG
      const e = (a0 + step * (i + 1)) * DEG
      const k = (4 / 3) * Math.tan((e - s) / 4)
      const p0: Pt = [cx + Math.cos(s) * rx, cy + Math.sin(s) * ry]
      const p3: Pt = [cx + Math.cos(e) * rx, cy + Math.sin(e) * ry]
      const p1: Pt = [p0[0] - Math.sin(s) * rx * k, p0[1] + Math.cos(s) * ry * k]
      const p2: Pt = [p3[0] + Math.sin(e) * rx * k, p3[1] - Math.cos(e) * ry * k]
      this.C(p1, p2, p3)
    }
    return this
  }

  /** A whole ellipse as its own outline, clockwise (``ccw`` turns it the other way: a hole in a clockwise outline). */
  ellipse(cx: number, cy: number, rx: number, ry: number, ccw = false): this {
    this.arc(cx, cy, rx, ry, 0, ccw ? -360 : 360, true)
    return this.Z()
  }

  Z(): this {
    this.cmds.push({ c: 'Z', p: [] })
    if (this.start) this.at = this.start
    return this
  }

  /** The points the outline really passes through (curves sampled), for its box. */
  private samples(): Pt[] {
    const out: Pt[] = []
    let cur: Pt = [0, 0]
    let first: Pt = [0, 0]
    for (const cmd of this.cmds) {
      if (cmd.c === 'M') {
        cur = cmd.p[0]
        first = cur
        out.push(cur)
      } else if (cmd.c === 'L') {
        cur = cmd.p[0]
        out.push(cur)
      } else if (cmd.c === 'C') {
        const [a, b, p] = cmd.p
        for (let i = 1; i <= 16; i++) {
          const t = i / 16
          const u = 1 - t
          out.push([u * u * u * cur[0] + 3 * u * u * t * a[0] + 3 * u * t * t * b[0] + t * t * t * p[0], u * u * u * cur[1] + 3 * u * u * t * a[1] + 3 * u * t * t * b[1] + t * t * t * p[1]])
        }
        cur = p
      } else if (cmd.c === 'Q') {
        const [a, p] = cmd.p
        for (let i = 1; i <= 12; i++) {
          const t = i / 12
          const u = 1 - t
          out.push([u * u * cur[0] + 2 * u * t * a[0] + t * t * p[0], u * u * cur[1] + 2 * u * t * a[1] + t * t * p[1]])
        }
        cur = p
      } else cur = first
    }
    return out
  }

  /**
   * The outline in a box from 0, 0 whose longer side is ``size``. ``room`` (x0, y0, x1, y1 in the maker's own
   * coordinates, before ``tf``) becomes the room for text as parts of the box.
   */
  done(room?: [number, number, number, number], size = 100): Outline {
    const pts = this.samples()
    const xs = pts.map((p) => p[0])
    const ys = pts.map((p) => p[1])
    const x0 = Math.min(...xs)
    const y0 = Math.min(...ys)
    const w = Math.max(1e-6, Math.max(...xs) - x0)
    const h = Math.max(1e-6, Math.max(...ys) - y0)
    const s = size / Math.max(w, h)
    const f = (p: Pt) => `${round((p[0] - x0) * s)} ${round((p[1] - y0) * s)}`
    const d = this.cmds.map((cmd) => cmd.c + cmd.p.map(f).join(' ')).join('')
    const out: Outline = { d, view: [round(w * s), round(h * s)] }
    if (room) {
      const a = this.tf([room[0], room[1]])
      const b = this.tf([room[2], room[3]])
      const rx0 = Math.max(0, (Math.min(a[0], b[0]) - x0) / w)
      const ry0 = Math.max(0, (Math.min(a[1], b[1]) - y0) / h)
      const rx1 = Math.min(1, (Math.max(a[0], b[0]) - x0) / w)
      const ry1 = Math.min(1, (Math.max(a[1], b[1]) - y0) / h)
      out.room = [round(rx0, 3), round(ry0, 3), round(Math.max(0.05, rx1 - rx0), 3), round(Math.max(0.05, ry1 - ry0), 3)]
    }
    return out
  }
}

// ---- Turning and mirroring --------------------------------------------------------------------------------------------

export function turn(degrees: number): (p: Pt) => Pt {
  const c = Math.cos(degrees * DEG)
  const s = Math.sin(degrees * DEG)
  return ([x, y]) => [x * c - y * s, x * s + y * c]
}

export const mirrorX = ([x, y]: Pt): Pt => [-x, y]
export const mirrorY = ([x, y]: Pt): Pt => [x, -y]

/** The room of a square inside a circle of radius ``r`` around 0, 0. */
function innerSquare(r: number): [number, number, number, number] {
  const k = r / Math.SQRT2
  return [-k, -k, k, k]
}

// ---- Polygons and stars ---------------------------------------------------------------------------------------------

/** A regular polygon with ``n`` corners, the first one at the top (``flat`` turns half a step: an edge on top). */
export function polygon(n: number, flat = false): Outline {
  const start = -90 + (flat ? 180 / n : 0)
  const pts = Array.from({ length: n }, (_, i) => polar(50, start + (i * 360) / n))
  return new Pen().poly(pts).Z().done(innerSquare(50 * Math.cos(Math.PI / n)))
}

function starPoints(n: number, inner: number, outer = 50, start = -90): Pt[] {
  return Array.from({ length: n * 2 }, (_, i) => polar(i % 2 === 0 ? outer : outer * inner, start + (i * 180) / n))
}

/** A star with ``n`` points; ``inner`` is the radius of its valleys as a part of the points' radius. */
export function star(n: number, inner: number): Outline {
  return new Pen().poly(starPoints(n, inner)).Z().done(innerSquare(50 * inner * Math.cos(Math.PI / (2 * n)) * 0.98))
}

/** A star with rounded points and sharp valleys ("weich"). */
export function softStar(n: number, inner: number): Outline {
  const pts = starPoints(n, inner)
  const pen = new Pen()
  const along = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  for (let i = 0; i < pts.length; i += 2) {
    const tip = pts[i]
    const before = pts[(i - 1 + pts.length) % pts.length]
    const after = pts[i + 1]
    const a = along(tip, before, 0.32)
    const b = along(tip, after, 0.32)
    if (i === 0) pen.M(a)
    else pen.L(a)
    pen.Q(tip, b)
    pen.L(after)
  }
  return pen.Z().done(innerSquare(50 * inner * 0.95))
}

/** A smooth outline through the middles of the edges of ``pts``, each corner a curve (a "puffed up" polygon). */
export function smoothPolygon(pts: Pt[], pen = new Pen()): Pen {
  const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const n = pts.length
  pen.M(mid(pts[n - 1], pts[0]))
  for (let i = 0; i < n; i++) pen.Q(pts[i], mid(pts[i], pts[(i + 1) % n]))
  return pen.Z()
}

/** A star whose points and valleys are all round ("aufgeblasen"). */
export function puffyStar(n: number, inner: number): Outline {
  return smoothPolygon(starPoints(n, inner)).done(innerSquare(50 * inner * 0.9))
}

/** A seal made of ``k`` squares turned against each other ("Rosette"), as one outline with 4k points. */
export function rosette(k: number): Outline {
  const n = 4 * k
  const inner = Math.cos(Math.PI / 4) / Math.cos(Math.PI / 4 - Math.PI / n)
  return star(n, inner)
}

/** A round outline with ``n`` bulges of the same size (a seal, a simple flower). ``depth`` is how far they reach. */
export function scalloped(n: number, depth = 0.15, wobble = 0): Outline {
  const pen = new Pen()
  const ring = 50 * (1 - depth)
  for (let i = 0; i < n; i++) {
    const a0 = -90 + (i * 360) / n
    const a1 = a0 + 360 / n
    const p0 = polar(ring, a0)
    const p1 = polar(ring, a1)
    const reach = 50 * (wobble && i % 2 ? 1 - wobble : 1)
    const c0 = polar(reach * 1.12, a0 + 360 / n / 6)
    const c1 = polar(reach * 1.12, a1 - 360 / n / 6)
    if (i === 0) pen.M(p0)
    pen.C(c0, c1, p1)
  }
  return pen.Z().done(innerSquare(ring * 0.98))
}

// ---- Gears ----------------------------------------------------------------------------------------------------------

/**
 * A gear with ``teeth``: ``depth`` is how long the teeth are (a part of the radius), ``width`` how much of each step
 * the tooth takes, ``taper`` how much narrower its top is. Straight lines only, so its corners can be rounded.
 */
export function gear(teeth: number, depth: number, width = 0.5, taper = 0.25, round = false): Outline {
  const outer = 50
  const root = outer * (1 - depth)
  const step = 360 / teeth
  const pts: Pt[] = []
  for (let i = 0; i < teeth; i++) {
    const a = -90 + i * step - (step * width) / 2
    const top = step * width * (1 - taper)
    const side = (step * width - top) / 2
    pts.push(polar(root, a), polar(outer, a + side), polar(outer, a + side + top), polar(root, a + step * width))
    // The root between two teeth follows the circle.
    const gap = step * (1 - width)
    for (let j = 1; j < 3; j++) pts.push(polar(root, a + step * width + (gap * j) / 3))
  }
  if (round) return smoothPolygon(pts).done(innerSquare(root * 0.95))
  return new Pen().poly(pts).Z().done(innerSquare(root * 0.95))
}

// ---- Flowers and leaves -----------------------------------------------------------------------------------------------

/**
 * A flower with ``petals``: each petal leaves the inner circle (``inner`` of the radius) and swells out to the full
 * radius; ``fat`` widens the petals, ``tip`` gives them a point.
 */
export function flower(petals: number, inner = 0.45, fat = 1, tip = false): Outline {
  const pen = new Pen()
  const step = 360 / petals
  const r0 = 50 * inner
  for (let i = 0; i < petals; i++) {
    const a0 = -90 + i * step - step / 2
    const a1 = a0 + step
    const mid = (a0 + a1) / 2
    const p0 = polar(r0, a0)
    const p1 = polar(r0, a1)
    if (i === 0) pen.M(p0)
    if (tip) {
      const top = polar(50, mid)
      pen.C(polar(50 * 0.8, a0 - (step * (fat - 1)) / 2), polar(50 * 0.9, mid - step * 0.18 * fat), top)
      pen.C(polar(50 * 0.9, mid + step * 0.18 * fat), polar(50 * 0.8, a1 + (step * (fat - 1)) / 2), p1)
    } else {
      const spread = (step / 2) * (fat - 0.15)
      pen.C(polar(50 * 1.18, mid - spread), polar(50 * 1.18, mid + spread), p1)
    }
  }
  return pen.Z().done(innerSquare(r0 * 1.05))
}

/** A leaf: two arcs meeting in points at the top and bottom; ``bend`` leans the tip. */
export function leaf(width = 0.55, bend = 0): Outline {
  const w = 50 * width
  const pen = new Pen()
  pen.M([0, 50])
  pen.C([-w * 1.3, 20], [-w * 1.1 + bend, -30], [bend, -50])
  pen.C([w * 1.1 + bend, -30], [w * 1.3, 20], [0, 50])
  return pen.Z().done([-w * 0.45, -18, w * 0.45, 22])
}

/** A clover of three or four leaves (hearts around the middle). */
export function clover(leaves: number): Outline {
  const pen = new Pen()
  for (let i = 0; i < leaves; i++) {
    const tf = turn((i * 360) / leaves)
    // A heart pointing to the middle, its lobes outwards.
    const p = (x: number, y: number): Pt => tf([x, y])
    if (i === 0) pen.M(p(0, -4))
    else pen.L(p(0, -4))
    pen.C(p(-18, -14), p(-30, -34), p(-20, -46))
    pen.C(p(-12, -54), p(-2, -50), p(0, -42))
    pen.C(p(2, -50), p(12, -54), p(20, -46))
    pen.C(p(30, -34), p(18, -14), p(0, -4))
  }
  return pen.Z().done(innerSquare(10))
}

// ---- Clouds -----------------------------------------------------------------------------------------------------------

/** An outline of bumps over the corners ``pts`` (clockwise): every edge swells outwards by ``bulge`` of its length. */
export function bumpy(pts: Pt[], bulge = 0.5, pen = new Pen()): Pen {
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length
  const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length]
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const len = Math.hypot(dx, dy)
    let nx = dy / len
    let ny = -dx / len
    // Outwards: away from the middle.
    const mx = (a[0] + b[0]) / 2 - cx
    const my = (a[1] + b[1]) / 2 - cy
    if (nx * mx + ny * my < 0) {
      nx = -nx
      ny = -ny
    }
    const h = len * bulge * 1.33
    if (i === 0) pen.M(a)
    pen.C([a[0] + nx * h - dx * 0.05, a[1] + ny * h - dy * 0.05], [b[0] + nx * h + dx * 0.05, b[1] + ny * h + dy * 0.05], b)
  })
  return pen.Z()
}

/** Clouds from their corners (clockwise, before the bumps). */
const CLOUD_BASES: Pt[][] = [
  [[-40, 18], [-44, -2], [-28, -18], [-8, -26], [14, -22], [30, -10], [44, 4], [40, 18], [20, 22], [0, 22], [-20, 22]],
  [[-46, 14], [-40, -6], [-20, -16], [0, -24], [22, -16], [40, -4], [46, 14], [24, 18], [0, 18], [-24, 18]],
  [[-30, 20], [-38, 0], [-22, -20], [4, -24], [26, -16], [36, 4], [28, 20], [0, 24]],
  [[-48, 10], [-36, -8], [-16, -12], [-4, -28], [18, -24], [28, -8], [46, -2], [44, 14], [20, 16], [-6, 16], [-28, 16]],
  [[-36, 16], [-40, -4], [-24, -22], [-2, -30], [20, -22], [36, -6], [38, 14], [12, 22], [-12, 22]],
  [[-44, 0], [-30, -20], [-6, -26], [18, -22], [38, -10], [44, 10], [26, 24], [0, 28], [-26, 22]],
]

export function cloud(which: number): Outline {
  const base = CLOUD_BASES[which % CLOUD_BASES.length]
  const xs = base.map((p) => p[0])
  const ys = base.map((p) => p[1])
  const room: [number, number, number, number] = [Math.min(...xs) * 0.8, Math.min(...ys) * 0.7, Math.max(...xs) * 0.8, Math.max(...ys) * 0.9]
  return bumpy(base, 0.42).done(room)
}

// ---- Hearts and drops -------------------------------------------------------------------------------------------------

/**
 * A heart in a box of 100 × 100: ``notch`` how deep the dip between the lobes is, ``tip`` how low and sharp the point,
 * ``plump`` how round the sides are.
 */
export function heart(notch = 18, tip = 92, plump = 0, tf?: (p: Pt) => Pt): Outline {
  const pen = new Pen(tf)
  const s = plump
  pen.M([50, tip])
  pen.C([20 - s * 10, 70 - s * 4], [2 - s * 2, 52], [2, 30])
  pen.C([2, 14], [14, 4], [28, 4])
  pen.C([38, 4], [46, 10], [50, notch])
  pen.C([54, 10], [62, 4], [72, 4])
  pen.C([86, 4], [98, 14], [98, 30])
  pen.C([98 + s * 2, 52], [80 + s * 10, 70 - s * 4], [50, tip])
  return pen.Z().done([24, 22, 76, 60])
}

/** A drop with its point at the top, turned by ``degrees``; ``slim`` makes it narrower, ``sharp`` the point longer. */
export function drop(degrees = 0, slim = 1, sharp = 1): Outline {
  const pen = new Pen(turn(degrees))
  const w = 42 * slim
  pen.M([0, -50 - 10 * (sharp - 1)])
  pen.C([0, -50], [w, -12], [w, 12])
  pen.arc(0, 12, w, 34 * slim + 4, 0, 180)
  pen.C([-w, -12], [0, -50], [0, -50 - 10 * (sharp - 1)])
  return pen.Z().done([-w * 0.62, -4, w * 0.62, 34])
}

/** A box with three round corners and one point ("Tropfen" lying in a corner); ``corner`` 0 to 3 from top left. */
export function cornerDrop(corner: number): Outline {
  const tf = turn(corner * 90)
  const pen = new Pen(tf)
  pen.M([-50, -50])
  pen.L([0, -50])
  pen.arc(0, 0, 50, 50, -90, 180)
  return pen.Z().done([-40, -40, 35, 35])
}

// ---- Straight helpers ---------------------------------------------------------------------------------------------------

/** A straight outline through ``pts`` in its box; ``room`` in the same coordinates. */
export function straight(pts: Pt[], room?: [number, number, number, number], tf?: (p: Pt) => Pt): Outline {
  return new Pen(tf).poly(pts).Z().done(room)
}

/** A block arrow pointing right in a box ``w`` × ``h``: ``shaft`` the height of its shaft, ``head`` the length of the
 * head (parts of w and h). */
export function blockArrow(w: number, h: number, shaft = 0.44, head = 0.38, tf?: (p: Pt) => Pt): Outline {
  const s0 = (h * (1 - shaft)) / 2
  const hx = w * (1 - head)
  return straight([[0, s0], [hx, s0], [hx, 0], [w, h / 2], [hx, h], [hx, h - s0], [0, h - s0]], [0, s0, hx + (w - hx) * 0.3, h - s0], tf)
}

/** A band along a circle from ``a0`` to ``a1`` (degrees) between the radii ``r0`` and ``r1``, with an arrow head at
 * its end when ``head``; straight lines only (the circle in small steps). */
export function ringBand(r0: number, r1: number, a0: number, a1: number, head = 0, tf?: (p: Pt) => Pt): Outline {
  const steps = Math.max(8, Math.round(Math.abs(a1 - a0) / 6))
  const outer: Pt[] = []
  const inner: Pt[] = []
  const end = head ? a1 - Math.sign(a1 - a0) * head : a1
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((end - a0) * i) / steps
    outer.push(polar(r1, a))
    inner.push(polar(r0, a))
  }
  const pts: Pt[] = [...outer]
  if (head) {
    const mid = (r0 + r1) / 2
    const wide = (r1 - r0) * 0.95
    pts.push(polar(mid + wide, end), polar(mid, a1), polar(mid - wide, end))
  }
  pts.push(...inner.reverse())
  // A long band (a round arrow) keeps its text in the middle; a short one (an arched banner) on the band itself.
  if (Math.abs(a1 - a0) >= 180) {
    const r = (r0 + r1) / 2
    return straight(pts, [-r * 0.5, -r * 0.5, r * 0.5, r * 0.5], tf)
  }
  const ra = a0 + (end - a0) * 0.18
  const rb = a0 + (end - a0) * 0.82
  const near = [polar(r0, ra), polar(r0, rb), polar(r1, ra), polar(r1, rb), polar(r0, (ra + rb) / 2), polar(r1, (ra + rb) / 2)]
  const xs = near.map((p) => p[0])
  const ys = near.map((p) => p[1])
  return straight(pts, [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], tf)
}

// ---- Free outlines --------------------------------------------------------------------------------------------------------

/** A small random generator with a seed, so a drawing comes out the same every time. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A smooth closed curve through ``pts`` (Catmull-Rom as cubics). */
export function smoothClosed(pts: Pt[], pen = new Pen(), tension = 1): Pen {
  const n = pts.length
  pen.M(pts[0])
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n]
    const p1 = pts[i]
    const p2 = pts[(i + 1) % n]
    const p3 = pts[(i + 2) % n]
    const k = tension / 6
    pen.C([p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k], [p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k], p2)
  }
  return pen.Z()
}

/** A blob: a smooth round outline with ``n`` swellings of random size (``seed`` keeps it the same). */
export function blob(seed: number, n = 7, spread = 0.28, stretch = 1): Outline {
  const rnd = seeded(seed)
  const pts = Array.from({ length: n }, (_, i) => {
    const a = -90 + (i * 360) / n + (rnd() - 0.5) * (180 / n)
    const r = 50 * (1 - spread + rnd() * spread)
    const p = polar(r, a)
    return [p[0] * stretch, p[1]] as Pt
  })
  return smoothClosed(pts).done(innerSquare(50 * (1 - spread) * 0.95).map((v, i) => (i % 2 === 0 ? v * stretch : v)) as [number, number, number, number])
}

/** A band of constant height ``thick`` that waves ``waves`` times along its width ``w`` with the height ``amp``. */
export function waveBand(w: number, amp: number, waves: number, thick: number, zigzag = false): Outline {
  const n = waves * 2
  const top: Pt[] = []
  for (let i = 0; i <= n; i++) top.push([(w * i) / n, i % 2 === 0 ? 0 : amp])
  const pen = new Pen()
  if (zigzag) {
    pen.poly(top)
    for (let i = n; i >= 0; i--) pen.L([top[i][0], top[i][1] + thick])
    return pen.Z().done([0, 0, w, amp + thick])
  }
  const curve = (pts: Pt[], first: boolean) => {
    pts.forEach((p, i) => {
      if (i === 0) {
        if (first) pen.M(p)
        else pen.L(p)
        return
      }
      const q = pts[i - 1]
      const dx = (p[0] - q[0]) / 2
      pen.C([q[0] + dx, q[1]], [p[0] - dx, p[1]], p)
    })
  }
  curve(top, true)
  curve(top.map(([x, y]) => [x, y + thick] as Pt).reverse(), false)
  return pen.Z().done([0, 0, w, amp + thick])
}

/** A block with a wavy edge on top (``top``) or at the bottom: waves for the edge of a page. */
export function waveBlock(w: number, h: number, amp: number, waves: number, top = true, second = 0): Outline {
  const pen = new Pen(top ? undefined : ([x, y]) => [x, h - y])
  const n = waves * 2
  pen.M([0, h])
  pen.L([0, amp])
  for (let i = 1; i <= n; i++) {
    const x0 = (w * (i - 1)) / n
    const x1 = (w * i) / n
    const y1 = i % 2 === 0 ? amp : amp * (second ? 1 - second : 0)
    const y0 = (i - 1) % 2 === 0 ? amp : amp * (second ? 1 - second : 0)
    const dx = (x1 - x0) / 2
    pen.C([x0 + dx, y0], [x1 - dx, y1], [x1, y1])
  }
  pen.L([w, h])
  return pen.Z().done([0, amp, w, h])
}
