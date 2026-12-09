/**
 * "Eigene Bewegungsbahn": an element moved along a way drawn by hand. While recording, the pointer's places and times
 * are taken as they come (``Sample``); when it is let go they are simplified to a few handles (Ramer–Douglas–Peucker)
 * that keep their times, and a smooth curve runs through them (centripetal Catmull–Rom). The curve is what plays; the
 * handles are what can be moved afterwards. The tempo is the drag's own (each piece between two handles takes the time
 * it took) or even ("Tempo gleichmäßig"). Shift while recording gives a straight line from the start to the pointer.
 *
 * Stored in ``animation.path`` of the element (``kind: 'path'``), lengths in design pixels relative to the element's
 * place when the recording began, times in ms from the start of the drag:
 * ``{ points: [[x, y, ms], …], use: 'enter' | 'move', orient: boolean, even: boolean }``. The duration is the
 * animation's ``seconds``. "Hinein zum Platz" (``enter``) comes along the way and ends at the element's place; "Während
 * der Seite" (``move``) leaves its place along the way and stays at its end.
 */

export type PathPoint = [number, number, number]
export type PathUse = 'enter' | 'move'
export const PATH_USES = ['enter', 'move'] as const
export type MotionPath = { points: PathPoint[]; use: PathUse; orient: boolean; even: boolean }
/** One place of the pointer while recording: design pixels from where the drag began, ms since then. */
export type Sample = { x: number; y: number; t: number }

/** At most this many handles after simplifying; a drag shorter than ``MIN_PATH_PX`` is no way at all. */
export const MAX_HANDLES = 14
export const MIN_PATH_PX = 6
export const MIN_PATH_S = 0.3
export const MAX_PATH_S = 20
const MAX_POINTS = 64
const STEPS = 24

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

/** The way as stored, or null when it is none (fewer than two usable points). Every number is kept within bounds. */
export function pathOf(raw: unknown): MotionPath | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (!Array.isArray(r.points)) return null
  const points: PathPoint[] = []
  let last = -1
  for (const one of r.points.slice(0, MAX_POINTS)) {
    if (!Array.isArray(one) || !finite(one[0]) || !finite(one[1])) continue
    const t = finite(one[2]) ? Math.max(last, one[2]) : last + 1
    last = t
    points.push([Math.max(-1e5, Math.min(1e5, one[0])), Math.max(-1e5, Math.min(1e5, one[1])), t])
  }
  if (points.length < 2) return null
  return { points, use: r.use === 'move' ? 'move' : 'enter', orient: r.orient === true, even: r.even === true }
}

function distanceToLine(p: Sample, a: Sample, b: Sample): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length = Math.hypot(dx, dy)
  if (length < 1e-9) return Math.hypot(p.x - a.x, p.y - a.y)
  return Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / length
}

/** Ramer–Douglas–Peucker: the samples that stay within ``tolerance`` of the line through the kept ones. */
export function simplify(samples: Sample[], tolerance: number): Sample[] {
  if (samples.length <= 2) return [...samples]
  const keep = new Array<boolean>(samples.length).fill(false)
  keep[0] = true
  keep[samples.length - 1] = true
  const stack: [number, number][] = [[0, samples.length - 1]]
  while (stack.length) {
    const [from, to] = stack.pop()!
    let far = -1
    let farthest = tolerance
    for (let i = from + 1; i < to; i++) {
      const d = distanceToLine(samples[i], samples[from], samples[to])
      if (d > farthest) {
        farthest = d
        far = i
      }
    }
    if (far >= 0) {
      keep[far] = true
      stack.push([from, far], [far, to])
    }
  }
  return samples.filter((_, index) => keep[index])
}

/** The handles of a recording: simplified until at most ``MAX_HANDLES`` stay; ``straight`` (Shift) keeps only start
 * and end. ``scale`` is the size of the page (its diagonal) the tolerance follows. Null when the drag went nowhere. */
export function recorded(samples: Sample[], scale: number, straight = false): { points: PathPoint[]; seconds: number } | null {
  const list = samples.filter((one) => finite(one.x) && finite(one.y) && finite(one.t))
  if (list.length < 2) return null
  const first = list[0]
  const moved = list.map((one) => ({ x: one.x - first.x, y: one.y - first.y, t: Math.max(0, one.t - first.t) }))
  const far = Math.max(...moved.map((one) => Math.hypot(one.x, one.y)))
  if (far < MIN_PATH_PX) return null
  let kept: Sample[]
  if (straight) kept = [moved[0], moved[moved.length - 1]]
  else {
    let tolerance = Math.max(1.5, scale * 0.006)
    kept = simplify(moved, tolerance)
    while (kept.length > MAX_HANDLES) {
      tolerance *= 1.5
      kept = simplify(moved, tolerance)
    }
  }
  const total = kept[kept.length - 1].t
  const seconds = Math.min(MAX_PATH_S, Math.max(MIN_PATH_S, Math.round(total / 100) / 10))
  // A drag that stood still at its end: the time it stood is not part of the way.
  const points: PathPoint[] = kept.map((one) => [Math.round(one.x * 10) / 10, Math.round(one.y * 10) / 10, Math.round(one.t)])
  return { points, seconds }
}

// ---- The curve ----------------------------------------------------------------------------------------------------------

/** The curve through the handles as a table: points along it, their distance from the start, and for each handle where
 * it lies in the table. */
export type Track = { xs: number[]; ys: number[]; along: number[]; length: number; handleAt: number[]; times: number[] }

const tracks = new WeakMap<PathPoint[], Track>()

/** Centripetal Catmull–Rom between p1 and p2 at u (0 to 1). */
function catmull(p0: [number, number], p1: [number, number], p2: [number, number], p3: [number, number], u: number): [number, number] {
  const knot = (a: [number, number], b: [number, number]) => Math.max(1e-4, Math.hypot(b[0] - a[0], b[1] - a[1]) ** 0.5)
  const t0 = 0
  const t1 = t0 + knot(p0, p1)
  const t2 = t1 + knot(p1, p2)
  const t3 = t2 + knot(p2, p3)
  const t = t1 + (t2 - t1) * u
  const mix = (a: [number, number], b: [number, number], ta: number, tb: number): [number, number] => {
    const k = (t - ta) / (tb - ta)
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]
  }
  const a1 = mix(p0, p1, t0, t1)
  const a2 = mix(p1, p2, t1, t2)
  const a3 = mix(p2, p3, t2, t3)
  const b1 = mix(a1, a2, t0, t2)
  const b2 = mix(a2, a3, t1, t3)
  return mix(b1, b2, t1, t2)
}

export function trackOf(points: PathPoint[]): Track {
  const known = tracks.get(points)
  if (known) return known
  const p = points.map((one) => [one[0], one[1]] as [number, number])
  const xs: number[] = []
  const ys: number[] = []
  const handleAt: number[] = []
  const n = p.length
  for (let i = 0; i < n - 1; i++) {
    // The ends are mirrored, so the curve leaves the first handle and reaches the last one along the line to its neighbour.
    const before = i > 0 ? p[i - 1] : ([2 * p[0][0] - p[1][0], 2 * p[0][1] - p[1][1]] as [number, number])
    const after = i + 2 < n ? p[i + 2] : ([2 * p[n - 1][0] - p[n - 2][0], 2 * p[n - 1][1] - p[n - 2][1]] as [number, number])
    handleAt.push(xs.length)
    for (let s = 0; s < STEPS; s++) {
      const [x, y] = catmull(before, p[i], p[i + 1], after, s / STEPS)
      xs.push(x)
      ys.push(y)
    }
  }
  handleAt.push(xs.length)
  xs.push(p[n - 1][0])
  ys.push(p[n - 1][1])
  const along = [0]
  for (let i = 1; i < xs.length; i++) along.push(along[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]))
  const total = points[n - 1][2] - points[0][2]
  const times = points.map((one) => (total > 0 ? (one[2] - points[0][2]) / total : 0))
  const track = { xs, ys, along, length: along[along.length - 1], handleAt, times }
  tracks.set(points, track)
  return track
}

/** The place in the table (a fractional index) at ``u`` of the way: by distance (even) or by the recorded times. */
function indexAt(track: Track, u: number, even: boolean): number {
  const last = track.xs.length - 1
  const v = Math.min(1, Math.max(0, u))
  if (track.length <= 0) return 0
  const byLength = (from: number, to: number, part: number) => {
    const goal = track.along[from] + (track.along[to] - track.along[from]) * part
    let lo = from
    let hi = to
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (track.along[mid] < goal) lo = mid
      else hi = mid
    }
    const span = track.along[hi] - track.along[lo]
    return lo + (span > 0 ? (goal - track.along[lo]) / span : 0)
  }
  const timed = track.times.some((time, index) => index > 0 && time > track.times[index - 1])
  if (even || !timed) return byLength(0, last, v)
  // The piece between two handles takes the share of the time it took while recording, evenly within it.
  let k = 0
  while (k < track.times.length - 2 && track.times[k + 1] <= v) k++
  const span = track.times[k + 1] - track.times[k]
  const part = span > 0 ? (v - track.times[k]) / span : 1
  return byLength(track.handleAt[k], track.handleAt[k + 1], Math.min(1, Math.max(0, part)))
}

/** Where the way is at ``u`` (0 to 1): the offset from where it began and the direction it goes there (degrees). */
export function pathPlace(path: MotionPath, u: number): { x: number; y: number; angle: number } {
  const track = trackOf(path.points)
  const at = indexAt(track, u, path.even)
  const i = Math.min(track.xs.length - 2, Math.max(0, Math.floor(at)))
  const f = at - i
  const x = track.xs[i] + (track.xs[i + 1] - track.xs[i]) * f
  const y = track.ys[i] + (track.ys[i + 1] - track.ys[i]) * f
  return { x, y, angle: angleAt(track, at) }
}

function angleAt(track: Track, at: number): number {
  const last = track.xs.length - 1
  let a = Math.max(0, Math.floor(at) - 1)
  let b = Math.min(last, Math.ceil(at) + 1)
  // Where the way stands still a moment, look further for a direction.
  while (a > 0 && b < last && Math.hypot(track.xs[b] - track.xs[a], track.ys[b] - track.ys[a]) < 1e-6) {
    a--
    b++
  }
  return (Math.atan2(track.ys[b] - track.ys[a], track.xs[b] - track.xs[a]) * 180) / Math.PI
}

/** The look of an element on its way at ``u``: offset and turn. "Hinein zum Platz" ends at the place (the way is moved
 * so that its end lies there), "Während der Seite" begins at it. With "Ausrichtung an der Bahn" the element turns with
 * the way, measured from the direction it arrives in (in) or leaves in (during), so it stands as placed there. */
export function pathLook(path: MotionPath, u: number): { dx: number; dy: number; rotate: number } {
  const here = pathPlace(path, u)
  const anchor = pathPlace(path, path.use === 'enter' ? 1 : 0)
  let rotate = 0
  if (path.orient) {
    rotate = here.angle - anchor.angle
    rotate = ((((rotate + 180) % 360) + 360) % 360) - 180
  }
  return { dx: here.x - anchor.x, dy: here.y - anchor.y, rotate }
}

/** Points along the whole way (offsets from the element's place as it plays), for the dotted line. */
export function pathLine(path: MotionPath, count = 80): { x: number; y: number }[] {
  const anchor = pathPlace(path, path.use === 'enter' ? 1 : 0)
  const track = trackOf(path.points)
  const step = Math.max(1, Math.floor(track.xs.length / count))
  const out: { x: number; y: number }[] = []
  for (let i = 0; i < track.xs.length; i += step) out.push({ x: track.xs[i] - anchor.x, y: track.ys[i] - anchor.y })
  out.push({ x: track.xs[track.xs.length - 1] - anchor.x, y: track.ys[track.ys.length - 1] - anchor.y })
  return out
}

/** The handles as offsets from the element's place as it plays. */
export function pathHandles(path: MotionPath): { x: number; y: number }[] {
  const anchor = pathPlace(path, path.use === 'enter' ? 1 : 0)
  return path.points.map((one) => ({ x: one[0] - anchor.x, y: one[1] - anchor.y }))
}

/** The way with handle ``index`` moved to ``to`` (an offset as ``pathHandles`` gives it). For "Hinein zum Platz" the
 * last handle is the place itself: moving it moves all the others the other way, so the element keeps its place. */
export function movedHandle(path: MotionPath, index: number, to: { x: number; y: number }): MotionPath {
  const anchor = pathPlace(path, path.use === 'enter' ? 1 : 0)
  const target = { x: to.x + anchor.x, y: to.y + anchor.y }
  const points = path.points.map((one) => [...one] as PathPoint)
  if (!points[index]) return path
  points[index] = [Math.round(target.x * 10) / 10, Math.round(target.y * 10) / 10, points[index][2]]
  // The first point stays the origin of the stored way: everything is moved so that it is (0, 0) again.
  const [ox, oy] = points[0]
  const shifted = points.map((one) => [Math.round((one[0] - ox) * 10) / 10, Math.round((one[1] - oy) * 10) / 10, one[2]] as PathPoint)
  return { ...path, points: shifted }
}

/** The bounds of the way as it plays (offsets), to keep an eye on what leaves the page. */
export function pathBounds(path: MotionPath): { left: number; top: number; right: number; bottom: number } {
  const line = pathLine(path, 120)
  return {
    left: Math.min(...line.map((one) => one.x)),
    top: Math.min(...line.map((one) => one.y)),
    right: Math.max(...line.map((one) => one.x)),
    bottom: Math.max(...line.map((one) => one.y)),
  }
}

/** The way as a PowerPoint motion path: offsets from the shape's place in parts of the slide's width and height, along
 * the curve, from where it begins playing to where it ends ("Hinein zum Platz" ends at 0 0, "Während" begins there). */
export function pptxPath(path: MotionPath, size: { width: number; height: number }, count = 40): string {
  const line = pathLine(path, count)
  const parts = line.map((one, index) => {
    const x = one.x / size.width
    const y = one.y / size.height
    return `${index === 0 ? 'M' : 'L'} ${x.toFixed(5)} ${y.toFixed(5)}`
  })
  return `${parts.join(' ')} E`
}
