/**
 * Mockups: a photo with one or more surfaces (a screen, a poster) that show an image or a page of the design, in
 * perspective, with the light and shadow of the photo on them and what lies in front (a thumb, tape) on top.
 *
 * An element of type ``mockup`` carries everything it draws with (``backend/app/services/mockups.py › element``):
 * ``photo`` and ``pixels``, ``front``, and per surface its four corners ``quad`` (clockwise from top left, as parts of
 * the photo), ``aspect`` (the real width / height of the surface), ``shade`` (multiplied, its alpha is where the
 * surface is), ``light`` (laid on with screen) and ``content``.
 *
 * The content is drawn upright on a layer of its own and carried onto the surface over a mesh of triangles, each with
 * the affine map of its corners; the corners of the mesh come from the projective map of the surface. Canvas 2D only,
 * so the surface, the downloads and the server's browser draw the very same picture.
 */
import type { Element, Page } from '../model'
import { cropOf, type Crop } from './crop'

type Source = CanvasImageSource & { width: number; height: number }
type Point = { x: number; y: number }
type Quad = [Point, Point, Point, Point]

/** An image may bring the origin of a stock photo: its source shows in the page's credit line like an image's. */
export type MockupContent = { kind: 'image'; image: string; pixels?: [number, number]; crop?: Crop; origin?: Record<string, unknown>; showCredit?: boolean } | { kind: 'page'; page: string }

/** A surface that is not flat (a mug, a bottle, cloth): where each point of a grid over the content lies on the
 * photo, as parts of the photo; ``points`` row by row, ``(cols + 1) × (rows + 1)`` of them. */
export type Grid = { cols: number; rows: number; points: Point[] }

export type MockupSurface = {
  quad: Quad
  aspect: number
  warp: unknown
  grid: Grid | null
  shade: string | null
  light: string | null
  content: MockupContent | null
}

export type Mockup = {
  photo: string
  pixels: [number, number]
  front: string | null
  surfaces: MockupSurface[]
  lighting: boolean
}

const id = (value: unknown): string | null => (typeof value === 'string' && /^[0-9a-f]{32}$/.test(value) ? value : null)
const finite = (value: unknown, fallback: number): number => (typeof value === 'number' && Number.isFinite(value) ? value : fallback)

const MAX_GRID = 64

function gridOf(raw: unknown): Grid | null {
  if (!raw || typeof raw !== 'object') return null
  const one = raw as Record<string, unknown>
  const cols = one.cols
  const rows = one.rows
  if (one.kind !== 'grid' || !Number.isInteger(cols) || !Number.isInteger(rows)) return null
  const c = cols as number
  const r = rows as number
  if (c < 1 || r < 1 || c > MAX_GRID || r > MAX_GRID || !Array.isArray(one.points) || one.points.length !== (c + 1) * (r + 1)) return null
  const points: Point[] = []
  for (const pair of one.points as unknown[]) {
    if (!Array.isArray(pair) || !Number.isFinite(pair[0]) || !Number.isFinite(pair[1])) return null
    points.push({ x: pair[0] as number, y: pair[1] as number })
  }
  return { cols: c, rows: r, points }
}

function cleanContent(raw: unknown): MockupContent | null {
  if (!raw || typeof raw !== 'object') return null
  const one = raw as Record<string, unknown>
  if (one.kind === 'page' && typeof one.page === 'string' && one.page) return { kind: 'page', page: one.page }
  const image = id(one.image)
  if (one.kind === 'image' && image) {
    const pixels = Array.isArray(one.pixels) && one.pixels.length === 2 ? ([finite(one.pixels[0], 1), finite(one.pixels[1], 1)] as [number, number]) : undefined
    const crop = one.crop && typeof one.crop === 'object' ? cropOf({ crop: one.crop } as unknown as Element) : undefined
    const origin = one.origin && typeof one.origin === 'object' && typeof (one.origin as Record<string, unknown>).service === 'string' ? (one.origin as Record<string, unknown>) : undefined
    const showCredit = one.showCredit === false ? false : undefined
    return { kind: 'image', image, ...(pixels ? { pixels } : {}), ...(crop ? { crop } : {}), ...(origin ? { origin } : {}), ...(origin && showCredit === false ? { showCredit } : {}) }
  }
  return null
}

/** The fields of a mockup element, checked: anything broken falls back to what draws nothing wrong. */
export function mockupOf(element: Element): Mockup | null {
  const photo = id(element.photo)
  if (!photo) return null
  const raw = Array.isArray(element.pixels) ? element.pixels : []
  const pixels: [number, number] = [Math.max(1, finite(raw[0], 1)), Math.max(1, finite(raw[1], 1))]
  const surfaces: MockupSurface[] = []
  for (const item of Array.isArray(element.surfaces) ? (element.surfaces as unknown[]) : []) {
    if (!item || typeof item !== 'object') continue
    const one = item as Record<string, unknown>
    const corners = Array.isArray(one.quad) ? (one.quad as unknown[]) : []
    if (corners.length !== 4) continue
    const quad = corners.map((corner) => {
      const pair = Array.isArray(corner) ? corner : []
      return { x: finite(pair[0], 0), y: finite(pair[1], 0) }
    }) as Quad
    surfaces.push({ quad, aspect: Math.max(0.05, Math.min(20, finite(one.aspect, 1))), warp: one.warp ?? null, grid: gridOf(one.warp), shade: id(one.shade), light: id(one.light), content: cleanContent(one.content) })
  }
  return { photo, pixels, front: id(element.front), surfaces, lighting: element.lighting !== false }
}

/** Every image a mockup draws with (photo, layers, images on its surfaces): what the export waits for. */
export function mockupImages(element: Element): string[] {
  const mockup = mockupOf(element)
  if (!mockup) return []
  const ids = [mockup.photo, mockup.front]
  for (const surface of mockup.surfaces) {
    ids.push(surface.shade, surface.light)
    if (surface.content?.kind === 'image') ids.push(surface.content.image)
  }
  return ids.filter((one): one is string => !!one)
}

// ---- Pages a mockup can show ------------------------------------------------------------------------------------

/** The pages of the documents open here, by id, with their size: a surface showing a page draws it from here.
 * Whoever holds a document (the workbench, a download, the server's drawing, a preview) tells it with ``knowPages``. */
const known = new Map<string, { page: Page; size: { width: number; height: number } }>()
const KNOWN_KEPT = 600

export function knowPages(pages: Page[], size: { width: number; height: number }): void {
  for (const page of pages) {
    known.delete(page.id)
    known.set(page.id, { page, size })
  }
  while (known.size > KNOWN_KEPT) known.delete(known.keys().next().value!)
}

export function knownPage(pageId: string): { page: Page; size: { width: number; height: number } } | null {
  return known.get(pageId) ?? null
}

/** The pages the mockups among ``elements`` show (to load their fonts and images before an export). */
export function shownPages(elements: Element[]): Page[] {
  const found: Page[] = []
  for (const element of elements) {
    if (element.type !== 'mockup') continue
    for (const surface of mockupOf(element)?.surfaces ?? []) {
      if (surface.content?.kind !== 'page') continue
      const page = knownPage(surface.content.page)
      if (page) found.push(page.page)
    }
  }
  return found
}

/** The element with ``content`` on surface ``at`` (a new object; the rest stays). */
export function withContent(element: Element, at: number, content: MockupContent | null): Element {
  const surfaces = Array.isArray(element.surfaces) ? (element.surfaces as Record<string, unknown>[]) : []
  if (!surfaces[at]) return element
  return { ...element, surfaces: surfaces.map((surface, index) => (index === at ? { ...surface, content } : surface)) }
}

// ---- Geometry ---------------------------------------------------------------------------------------------------

/** The projective map of the unit square onto a quad (corners clockwise from top left). */
export function projective(q: Quad): (u: number, v: number) => Point {
  const [p0, p1, p2, p3] = q
  const dx1 = p1.x - p2.x
  const dx2 = p3.x - p2.x
  const dx3 = p0.x - p1.x + p2.x - p3.x
  const dy1 = p1.y - p2.y
  const dy2 = p3.y - p2.y
  const dy3 = p0.y - p1.y + p2.y - p3.y
  let g = 0
  let h = 0
  if (Math.abs(dx3) > 1e-9 || Math.abs(dy3) > 1e-9) {
    const den = dx1 * dy2 - dx2 * dy1
    if (Math.abs(den) > 1e-12) {
      g = (dx3 * dy2 - dx2 * dy3) / den
      h = (dx1 * dy3 - dx3 * dy1) / den
    }
  }
  const a = p1.x - p0.x + g * p1.x
  const b = p3.x - p0.x + h * p3.x
  const d = p1.y - p0.y + g * p1.y
  const e = p3.y - p0.y + h * p3.y
  return (u, v) => {
    const w = g * u + h * v + 1
    return { x: (a * u + b * v + p0.x) / w, y: (d * u + e * v + p0.y) / w }
  }
}

/** Whether a point lies inside a polygon (a quad, the outline of a grid), in the same units as the polygon. */
export function insideQuad(q: Point[], point: Point): boolean {
  let inside = false
  for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
    const a = q[i]
    const b = q[j]
    if (a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/** The surface of an element under a point of the element's box (0, 0, width, height), or -1. Last surface first. */
export function surfaceAt(element: Element, x: number, y: number): number {
  const mockup = mockupOf(element)
  if (!mockup) return -1
  for (let at = mockup.surfaces.length - 1; at >= 0; at--) {
    if (insideQuad(scaled(outline(mockup.surfaces[at]), element.width, element.height), { x, y })) return at
  }
  return -1
}

function scaled<T extends Point[]>(q: T, w: number, h: number): T {
  return q.map((p) => ({ x: p.x * w, y: p.y * h })) as T
}

/** The edge of a surface, clockwise: its quad, or the border of its grid. */
export function outline(surface: MockupSurface): Point[] {
  const grid = surface.grid
  if (!grid) return surface.quad
  const at = (col: number, row: number) => grid.points[row * (grid.cols + 1) + col]
  const edge: Point[] = []
  for (let col = 0; col <= grid.cols; col++) edge.push(at(col, 0))
  for (let row = 1; row <= grid.rows; row++) edge.push(at(grid.cols, row))
  for (let col = grid.cols - 1; col >= 0; col--) edge.push(at(col, grid.rows))
  for (let row = grid.rows - 1; row >= 1; row--) edge.push(at(0, row))
  return edge
}

/** The map of the unit square along a grid: bilinear inside each of its cells. */
export function gridMap(grid: Grid, place: (p: Point) => Point): (u: number, v: number) => Point {
  const points = grid.points.map(place)
  const at = (col: number, row: number) => points[row * (grid.cols + 1) + col]
  return (u, v) => {
    const cu = Math.min(grid.cols - 1, Math.max(0, Math.floor(u * grid.cols)))
    const cv = Math.min(grid.rows - 1, Math.max(0, Math.floor(v * grid.rows)))
    const fu = u * grid.cols - cu
    const fv = v * grid.rows - cv
    const a = at(cu, cv)
    const b = at(cu + 1, cv)
    const c = at(cu + 1, cv + 1)
    const d = at(cu, cv + 1)
    return {
      x: (1 - fv) * ((1 - fu) * a.x + fu * b.x) + fv * ((1 - fu) * d.x + fu * c.x),
      y: (1 - fv) * ((1 - fu) * a.y + fu * b.y) + fv * ((1 - fu) * d.y + fu * c.y),
    }
  }
}

/**
 * The image on surface ``at`` as a flat picture frame lying over the surface: as large as the surface's area, in its
 * proportions, centred on it and turned with the mockup. The crop editor cuts it like any frame; ``null`` when the
 * surface shows no image (a page has no cut).
 */
export function surfaceFrame(element: Element, at: number): Element | null {
  const surface = mockupOf(element)?.surfaces[at]
  const content = surface?.content
  if (!surface || content?.kind !== 'image') return null
  const edge = scaled(outline(surface), element.width, element.height)
  let area = 0
  let cx = 0
  let cy = 0
  for (let i = 0, j = edge.length - 1; i < edge.length; j = i++) {
    const cross = edge[j].x * edge[i].y - edge[i].x * edge[j].y
    area += cross
    cx += (edge[j].x + edge[i].x) * cross
    cy += (edge[j].y + edge[i].y) * cross
  }
  if (Math.abs(area) < 1e-6) return null
  cx /= 3 * area
  cy /= 3 * area
  area = Math.abs(area) / 2
  const width = Math.sqrt(area * surface.aspect)
  const height = width / surface.aspect
  // The middle of the surface on the page: the mockup turns around its own middle.
  const angle = ((element.rotation || 0) * Math.PI) / 180
  const dx = cx - element.width / 2
  const dy = cy - element.height / 2
  const mx = element.x + element.width / 2 + dx * Math.cos(angle) - dy * Math.sin(angle)
  const my = element.y + element.height / 2 + dx * Math.sin(angle) + dy * Math.cos(angle)
  const pixels: [number, number] = content.pixels ?? [width, height]
  return {
    id: element.id,
    type: 'frame',
    name: element.name,
    opacity: 1,
    x: mx - width / 2,
    y: my - height / 2,
    width,
    height,
    rotation: element.rotation || 0,
    image: content.image,
    pixels,
    crop: content.crop ?? coverCropFor(pixels, surface.aspect),
  } as Element
}

/** The part of a picture of ``pixels`` that covers a surface of ``aspect``, in the middle, as parts of the picture. */
export function coverCropFor(pixels: [number, number], aspect: number): Crop {
  const ratio = pixels[0] / pixels[1]
  if (ratio > aspect) {
    const w = aspect / ratio
    return { x: (1 - w) / 2, y: 0, w, h: 1 }
  }
  const h = ratio / aspect
  return { x: 0, y: (1 - h) / 2, w: 1, h }
}

/** The affine map that carries triangle ``s`` onto triangle ``d``, as canvas ``setTransform`` arguments. */
export function triangleMap(s: [Point, Point, Point], d: [Point, Point, Point]): [number, number, number, number, number, number] | null {
  const [s0, s1, s2] = s
  const [d0, d1, d2] = d
  const den = (s1.x - s0.x) * (s2.y - s0.y) - (s2.x - s0.x) * (s1.y - s0.y)
  if (Math.abs(den) < 1e-9) return null
  const a = ((d1.x - d0.x) * (s2.y - s0.y) - (d2.x - d0.x) * (s1.y - s0.y)) / den
  const c = ((d2.x - d0.x) * (s1.x - s0.x) - (d1.x - d0.x) * (s2.x - s0.x)) / den
  const b = ((d1.y - d0.y) * (s2.y - s0.y) - (d2.y - d0.y) * (s1.y - s0.y)) / den
  const dd = ((d2.y - d0.y) * (s1.x - s0.x) - (d1.y - d0.y) * (s2.x - s0.x)) / den
  return [a, b, c, dd, d0.x - a * s0.x - c * s0.y, d0.y - b * s0.x - dd * s0.y]
}

// ---- Drawing ----------------------------------------------------------------------------------------------------

type Layer = HTMLCanvasElement | OffscreenCanvas
type LayerContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

function layer(width: number, height: number): Layer | null {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h)
  if (typeof document === 'undefined') return null
  const one = document.createElement('canvas')
  one.width = w
  one.height = h
  return one
}

/** The image with its edge pixels repeated PAD pixels around it. */
function padded(image: Layer): Layer | null {
  const w = image.width
  const h = image.height
  const out = layer(w + PAD * 2, h + PAD * 2)
  const ctx = out?.getContext('2d') as LayerContext | null
  if (!out || !ctx) return null
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(image, PAD, PAD)
  ctx.drawImage(image, 0, 0, w, 1, PAD, 0, w, PAD)
  ctx.drawImage(image, 0, h - 1, w, 1, PAD, h + PAD, w, PAD)
  ctx.drawImage(image, 0, 0, 1, h, 0, PAD, PAD, h)
  ctx.drawImage(image, w - 1, 0, 1, h, w + PAD, PAD, PAD, h)
  ctx.drawImage(image, 0, 0, 1, 1, 0, 0, PAD, PAD)
  ctx.drawImage(image, w - 1, 0, 1, 1, w + PAD, 0, PAD, PAD)
  ctx.drawImage(image, 0, h - 1, 1, 1, 0, h + PAD, PAD, PAD)
  ctx.drawImage(image, w - 1, h - 1, 1, 1, w + PAD, h + PAD, PAD, PAD)
  return out
}

const MESH = 16
/** How far each triangle reaches over its edges, in pixels of the layer: no seams between them. */
const OVERLAP = 0.6
/** The content is drawn from a copy with its edge pixels repeated this far around it. */
const PAD = 4
const MAX_LAYER = 4096
const MAX_CONTENT = 2048

/** What the drawing of a mockup needs from the drawer: images as they are now, the sample picture of empty frames
 * and a page drawn into a context (``null`` where pages are not drawn, inside a shown page). */
export type MockupHelp = {
  image: (id: string) => Source | null
  editing: boolean
  sample: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
  page: ((ctx: CanvasRenderingContext2D, page: Page, size: { width: number; height: number }) => void) | null
  /** Grows when fonts or images arrive: a shown page is drawn again then. */
  version: number
}

/** The content of a surface upright on a layer of ``aspect``; null when there is nothing to show. */
function contentLayer(surface: MockupSurface, height: number, help: MockupHelp): { layer: Layer; key: string } | null {
  const ch = Math.max(16, Math.min(MAX_CONTENT, Math.round(height)))
  let cw = Math.round(ch * surface.aspect)
  let chh = ch
  if (cw > MAX_CONTENT) {
    cw = MAX_CONTENT
    chh = Math.round(cw / surface.aspect)
  }
  const content = surface.content
  if (content?.kind === 'image') {
    const image = help.image(content.image)
    if (!image) return null
    const pixels: [number, number] = [image.width, image.height]
    const crop = content.crop ?? coverCropFor(pixels, surface.aspect)
    const out = layer(cw, chh)
    const ctx = out?.getContext('2d') as LayerContext | null
    if (!out || !ctx) return null
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, crop.x * image.width, crop.y * image.height, crop.w * image.width, crop.h * image.height, 0, 0, cw, chh)
    return { layer: out, key: `i${content.image}|${image.width}|${JSON.stringify(crop)}|${cw}` }
  }
  if (content?.kind === 'page') {
    const shown = knownPage(content.page)
    if (!shown || !help.page) return null
    const out = layer(cw, chh)
    const ctx = out?.getContext('2d') as CanvasRenderingContext2D | null
    if (!out || !ctx) return null
    const k = Math.max(cw / shown.size.width, chh / shown.size.height)
    ctx.translate((cw - shown.size.width * k) / 2, (chh - shown.size.height * k) / 2)
    ctx.scale(k, k)
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, shown.size.width, shown.size.height)
    ctx.clip()
    help.page(ctx, shown.page, shown.size)
    ctx.restore()
    return { layer: out, key: `p${content.page}|${pageVersion(shown.page)}|${help.version}|${cw}` }
  }
  if (!help.editing) return null
  const out = layer(cw, chh)
  const ctx = out?.getContext('2d') as CanvasRenderingContext2D | null
  if (!out || !ctx) return null
  help.sample(ctx, cw, chh)
  return { layer: out, key: `s${cw}` }
}

const pageVersions = new WeakMap<Page, number>()
let pageCounter = 0
function pageVersion(page: Page): number {
  let found = pageVersions.get(page)
  if (found === undefined) {
    found = ++pageCounter
    pageVersions.set(page, found)
  }
  return found
}

type Drawn = { key: string; layer: Layer; box: { x: number; y: number; w: number; h: number } }
/** The surfaces as last drawn, per element and surface: moving an element or drawing the surface again costs
 * nothing as long as size, scale, content and light stay. */
const drawnSurfaces = new Map<string, Drawn>()
const DRAWN_KEPT = 60

function remember(key: string, drawn: Drawn): void {
  drawnSurfaces.delete(key)
  drawnSurfaces.set(key, drawn)
  while (drawnSurfaces.size > DRAWN_KEPT) drawnSurfaces.delete(drawnSurfaces.keys().next().value!)
}

/** One surface: its content carried onto the quad, cut to the surface, with the photo's shade and light. */
function surfaceLayer(element: Element, mockup: Mockup, surface: MockupSurface, scale: number, help: MockupHelp, at: number): Drawn | null {
  const w = element.width
  const h = element.height
  const q = scaled(surface.quad, w, h)
  const edge = scaled(outline(surface), w, h)
  const left = Math.min(...edge.map((p) => p.x))
  const top = Math.min(...edge.map((p) => p.y))
  const right = Math.max(...edge.map((p) => p.x))
  const bottom = Math.max(...edge.map((p) => p.y))
  let s = scale
  if ((right - left) * s > MAX_LAYER || (bottom - top) * s > MAX_LAYER) s = MAX_LAYER / Math.max(right - left, bottom - top)
  const tall = Math.max(Math.hypot(q[3].x - q[0].x, q[3].y - q[0].y), Math.hypot(q[2].x - q[1].x, q[2].y - q[1].y), (bottom - top) * (surface.grid ? 1 : 0)) * s
  const content = contentLayer(surface, tall, help)
  if (!content) return null
  const shade = surface.shade ? help.image(surface.shade) : null
  const light = mockup.lighting && surface.light ? help.image(surface.light) : null
  const box = { x: left, y: top, w: right - left, h: bottom - top }
  const key = [element.id, at, w, h, s.toFixed(4), content.key, mockup.lighting, shade ? shade.width : 0, light ? light.width : 0, JSON.stringify(surface.quad), surface.grid ? surface.grid.points.length : 0].join('|')
  const cacheKey = `${element.id}|${at}`
  const cached = drawnSurfaces.get(cacheKey)
  if (cached && cached.key === key) return cached
  const out = layer(box.w * s, box.h * s)
  const ctx = out?.getContext('2d') as LayerContext | null
  if (!out || !ctx) return null
  // Read at its edge, the content would be blended with the empty space past it: its last pixels would come out
  // half see-through, and the photo under them (a light screen) would show as a line. Its edge pixels are repeated
  // around it, so it stays opaque up to the edge of the surface.
  const src = padded(content.layer)
  if (!src) return null
  const place = (p: Point) => ({ x: (p.x * w - left) * s, y: (p.y * h - top) * s })
  const map = surface.grid ? gridMap(surface.grid, place) : projective(q.map((p) => ({ x: (p.x - left) * s, y: (p.y - top) * s })) as Quad)
  const cols = surface.grid ? Math.max(MESH, surface.grid.cols * 2) : MESH
  const rows = surface.grid ? Math.max(MESH, surface.grid.rows * 2) : MESH
  const cw = content.layer.width
  const ch = content.layer.height
  ctx.imageSmoothingQuality = 'high'
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const u0 = col / cols
      const u1 = (col + 1) / cols
      const v0 = row / rows
      const v1 = (row + 1) / rows
      const s00 = { x: u0 * cw, y: v0 * ch }
      const s10 = { x: u1 * cw, y: v0 * ch }
      const s11 = { x: u1 * cw, y: v1 * ch }
      const s01 = { x: u0 * cw, y: v1 * ch }
      const d00 = map(u0, v0)
      const d10 = map(u1, v0)
      const d11 = map(u1, v1)
      const d01 = map(u0, v1)
      const cell = { x: Math.max(-PAD, s00.x - 2), y: Math.max(-PAD, s00.y - 2), w: 0, h: 0 }
      cell.w = Math.min(cw + PAD, s11.x + 2) - cell.x
      cell.h = Math.min(ch + PAD, s11.y + 2) - cell.y
      for (const [sa, da] of [
        [[s00, s10, s11], [d00, d10, d11]],
        [[s00, s11, s01], [d00, d11, d01]],
      ] as [[Point, Point, Point], [Point, Point, Point]][]) {
        const m = triangleMap(sa, da)
        if (!m) continue
        const cx = (da[0].x + da[1].x + da[2].x) / 3
        const cy = (da[0].y + da[1].y + da[2].y) / 3
        ctx.save()
        ctx.beginPath()
        da.forEach((p, i) => {
          const len = Math.hypot(p.x - cx, p.y - cy) || 1
          const x = p.x + ((p.x - cx) / len) * OVERLAP
          const y = p.y + ((p.y - cy) / len) * OVERLAP
          if (i === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        })
        ctx.closePath()
        ctx.clip()
        ctx.setTransform(...m)
        ctx.drawImage(src, cell.x + PAD, cell.y + PAD, cell.w, cell.h, cell.x, cell.y, cell.w, cell.h)
        ctx.restore()
      }
    }
  }
  // The layers lie over the whole photo: only the part over this surface is taken.
  const [pw, ph] = [shade?.width ?? 1, shade?.height ?? 1]
  const part = (image: Source) => {
    const kx = image.width / w
    const ky = image.height / h
    ctx.drawImage(image, left * kx, top * ky, box.w * kx, box.h * ky, 0, 0, out.width, out.height)
  }
  // Light and shade go on the content while it is still opaque, and only then is it cut to the surface: multiply
  // and screen also paint where the layer is see-through, so on the soft edge of a screen they would lighten the
  // content into a seam, and where the content itself is see-through (a logo) they would leave a grey patch. The
  // outline of the content is kept and laid on again.
  const keep = () => {
    const copy = layer(out.width, out.height)
    const copyCtx = copy?.getContext('2d') as LayerContext | null
    if (!copy || !copyCtx) return null
    copyCtx.drawImage(out, 0, 0)
    return copy
  }
  const lit = (shade && pw > 1 && ph > 1 && mockup.lighting) || light
  const kept = lit ? keep() : null
  if (shade && pw > 1 && ph > 1 && mockup.lighting) {
    ctx.globalCompositeOperation = 'multiply'
    part(shade)
  }
  if (light) {
    ctx.globalCompositeOperation = 'screen'
    part(light)
  }
  if (kept) {
    ctx.globalCompositeOperation = 'destination-in'
    ctx.drawImage(kept, 0, 0)
  }
  if (shade && pw > 1 && ph > 1) {
    ctx.globalCompositeOperation = 'destination-in'
    part(shade)
  }
  ctx.globalCompositeOperation = 'source-over'
  const drawn = { key, layer: out, box }
  remember(cacheKey, drawn)
  return drawn
}

/** A mockup in its box (0, 0, width, height): the photo, its surfaces, what lies in front. */
export function drawMockup(ctx: CanvasRenderingContext2D, element: Element, help: MockupHelp): void {
  const mockup = mockupOf(element)
  const w = element.width
  const h = element.height
  const photo = mockup ? help.image(mockup.photo) : null
  if (!mockup || !photo) {
    if (help.editing) {
      ctx.fillStyle = '#d4d4dc'
      ctx.fillRect(0, 0, w, h)
    }
    return
  }
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(photo, 0, 0, w, h)
  const matrix = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null
  const scale = matrix ? Math.max(0.01, Math.hypot(matrix.a, matrix.b)) : 1
  mockup.surfaces.forEach((surface, at) => {
    const drawn = surfaceLayer(element, mockup, surface, scale, help, at)
    if (drawn) ctx.drawImage(drawn.layer, drawn.box.x, drawn.box.y, drawn.box.w, drawn.box.h)
  })
  const front = mockup.front ? help.image(mockup.front) : null
  if (front) ctx.drawImage(front, 0, 0, w, h)
}
