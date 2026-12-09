/**
 * Drawing a page while it moves: each element in its look of the moment (see-through, moved, zoomed, turned, blurred,
 * wiped, a text piece by piece, a photo zooming inside its frame), drawn by the same functions as the surface and the
 * export. ``drawMoment`` draws a whole design at a time of its show, transitions included: playing in the editor, the
 * MP4 and the GIF all go through it.
 */
import type { Element, Page } from '../model'
import { cropOf } from '../render/crop'
import { backgroundOf, drawElement, type DrawOptions } from '../render/draw'
import { canvasPaint, firstColor } from '../render/paint'
import { textOf } from '../render/text'
import { backOut, ease, lookAt, momentAt, autoClock, seeded, SHOWN, transitionAt, type Band, type Direction, type Layer, type Look, type Pieces, type Show, type Wipe } from './animation'
import { glided, glidePairs } from './glide'
import { maskedText, pieceMap, type Box } from './pieces'

type Size = { width: number; height: number }

/** A text with only the first part of its letters to see (``part`` from 0 to 1), the others in their places. */
export function typedElement(element: Element, part: number): Element {
  const map = pieceMap(element, 'letter')
  const shown = Math.round(Math.min(1, Math.max(0, part)) * map.count)
  return maskedText(element, map, (piece) => piece < shown)
}

/** The scale the context draws with (canvas pixels per design pixel): filters are in canvas pixels. */
function drawScale(ctx: CanvasRenderingContext2D): number {
  const m = ctx.getTransform()
  return Math.hypot(m.a, m.b) || 1
}

function setBlur(ctx: CanvasRenderingContext2D, radius: number): void {
  if (radius > 0.05 && 'filter' in ctx) ctx.filter = `blur(${(radius * drawScale(ctx)).toFixed(2)}px)`
}

/** Moves the context into the element's own box (0, 0, width, height), as ``drawElement`` does. */
function intoElement(ctx: CanvasRenderingContext2D, element: Element): void {
  ctx.translate(element.x + element.width / 2, element.y + element.height / 2)
  if (element.rotation) ctx.rotate((element.rotation * Math.PI) / 180)
  ctx.translate(-element.width / 2, -element.height / 2)
}

/** Cuts to the part of the element a wipe shows; shadows beside the moving edge stay. */
function clipWipe(ctx: CanvasRenderingContext2D, element: Element, wipe: Wipe): void {
  const far = 1e5
  const { width: w, height: h } = element
  const before = ctx.getTransform()
  intoElement(ctx, element)
  let rect: [number, number, number, number]
  const p = wipe.part
  const horizontal = wipe.direction === 'left' || wipe.direction === 'right'
  // Coming: the side it starts from shows first. Going on out: the side it goes to stays last.
  const fromLow = (wipe.direction === 'right' || wipe.direction === 'down') !== wipe.fromEnd
  if (horizontal) rect = fromLow ? [-far, -far, far + p * w, 2 * far] : [w - p * w, -far, far, 2 * far]
  else rect = fromLow ? [-far, -far, 2 * far, far + p * h] : [-far, h - p * h, 2 * far, far]
  ctx.beginPath()
  ctx.rect(...rect)
  ctx.clip()
  ctx.setTransform(before)
}

function cropped(element: Element, crop: NonNullable<Look['crop']>): Element {
  const old = cropOf(element)
  const w = old.w / crop.zoom
  const h = old.h / crop.zoom
  const roomX = (old.w - w) / 2
  const roomY = (old.h - h) / 2
  const x = Math.min(1 - w, Math.max(0, old.x + roomX + crop.x * roomX))
  const y = Math.min(1 - h, Math.max(0, old.y + roomY + crop.y * roomY))
  return { ...element, crop: { x, y, w, h } }
}

/** One moving piece of a text: see-through, its offset (design px, along the text and across it), its size (also only
 * across, when it rolls), its turn, blur, and for "Block" the bar. */
type PieceLook = { alpha: number; dx: number; dy: number; scale: number; sy: number; rotate: number; blur: number; bar: { from: number; to: number } | null; text: boolean }
const STILL: PieceLook = { alpha: 1, dx: 0, dy: 0, scale: 1, sy: 1, rotate: 0, blur: 0, bar: null, text: true }

export function pieceLook(motion: Pieces['motion'], p: number, leaving: boolean, box: Box, index: number, room: { width: number; height: number }): PieceLook {
  const e = ease(p)
  const k = 1 - e
  const height = Math.max(1, box.height)
  switch (motion) {
    case 'ascend':
      return { ...STILL, alpha: e, dy: (leaving ? -1 : 1) * k * height * 0.6 }
    case 'jump':
      return { ...STILL, alpha: Math.min(1, p * 3), dy: (1 - backOut(p)) * height * 0.8 }
    case 'focus':
      return { ...STILL, alpha: e, blur: k * height * 0.35 }
    case 'block':
      // The bar grows over the place, the piece appears under it, the bar goes on and away.
      return p < 0.5 ? { ...STILL, bar: { from: 0, to: ease(p * 2) }, text: false } : { ...STILL, bar: { from: ease(p * 2 - 1), to: 1 } }
    case 'shift':
      // Each piece slides in sideways from a little way off.
      return { ...STILL, alpha: e, dx: (leaving ? -1 : 1) * k * height * 1.4 }
    case 'merge': {
      // The pieces come together from around the text towards its middle.
      const cx = box.x + box.width / 2 - room.width / 2
      const cy = box.y + box.height / 2 - room.height / 2
      return { ...STILL, alpha: e, dx: cx * 0.9 * k, dy: cy * 0.9 * k + (cy === 0 ? 0 : 0), scale: 1 + 0.4 * k }
    }
    case 'burst':
      // Each piece pops out of its middle, a little turned.
      return { ...STILL, alpha: Math.min(1, p * 3), scale: Math.max(0, backOut(p)), rotate: (seeded(index, 1) - 0.5) * 50 * k }
    case 'roll':
      // Each piece rolls down into its place, as if turned over its top edge.
      return { ...STILL, alpha: Math.min(1, e * 1.5), sy: Math.max(0.02, e), dy: -k * height * 0.45 }
    case 'skate':
      // Comes skating in from the right, leaning, and glides a little too far.
      return { ...STILL, alpha: Math.min(1, e * 2), dx: (1 - backOut(p)) * height * 3.5, rotate: -14 * k }
    case 'scatter': {
      // From all over the place, turned, each piece in its own way.
      const angle = seeded(index, 2) * Math.PI * 2
      const far = (0.35 + 0.65 * seeded(index, 3)) * Math.max(room.width, room.height) * 0.55
      return { ...STILL, alpha: e, dx: Math.cos(angle) * far * k, dy: Math.sin(angle) * far * k, rotate: (seeded(index, 4) - 0.5) * 200 * k }
    }
    default:
      return { ...STILL, alpha: p > 0 ? 1 : 0 }
  }
}

function drawPieces(ctx: CanvasRenderingContext2D, element: Element, pieces: Pieces, options: DrawOptions): void {
  const map = pieceMap(element, pieces.unit)
  const parts = Array.from({ length: map.count }, (_, index) => pieces.part(index))
  const done = parts.map((part) => part >= 1)
  // Everything already in place in one go, then each piece under way on its own.
  if (done.some(Boolean)) drawElement(ctx, maskedText(element, map, (piece) => (piece < 0 ? true : done[piece])), options)
  const turn = ((element.rotation || 0) * Math.PI) / 180
  const color = firstColor(textOf(element).style.color) || '#14141a'
  const room = { width: element.width, height: element.height }
  parts.forEach((part, index) => {
    if (part <= 0 || part >= 1) return
    const box = map.boxes[index]
    const look = pieceLook(pieces.motion, part, pieces.leaving, box, index, room)
    if (look.alpha <= 0.001 || look.scale <= 0.001) return
    ctx.save()
    ctx.globalAlpha *= look.alpha
    if (look.text) {
      if (look.blur) setBlur(ctx, look.blur)
      ctx.save()
      if (look.dx || look.dy || look.scale !== 1 || look.sy !== 1 || look.rotate) {
        // Into the element's own box, around the piece's middle, and back out: ``drawElement`` goes in again.
        const cx = box.x + box.width / 2
        const cy = box.y + box.height / 2
        intoElement(ctx, element)
        ctx.translate(cx + look.dx, cy + look.dy)
        if (look.rotate) ctx.rotate((look.rotate * Math.PI) / 180)
        ctx.scale(look.scale, look.scale * look.sy)
        ctx.translate(-cx, -cy)
        ctx.translate(element.width / 2, element.height / 2)
        if (turn) ctx.rotate(-turn)
        ctx.translate(-(element.x + element.width / 2), -(element.y + element.height / 2))
      }
      drawElement(ctx, maskedText(element, map, (piece) => piece === index), options)
      ctx.restore()
      if (look.blur && 'filter' in ctx) ctx.filter = 'none'
    }
    if (look.bar) {
      const box = map.boxes[index]
      intoElement(ctx, element)
      ctx.globalAlpha *= typeof element.opacity === 'number' ? Math.min(1, Math.max(0, element.opacity)) : 1
      ctx.fillStyle = color
      ctx.fillRect(box.x + box.width * look.bar.from, box.y, box.width * (look.bar.to - look.bar.from), box.height)
    }
    ctx.restore()
  })
}

/** A page with every element in its look (``lookOf`` answers by id; missing is fully there); ``background`` false
 * leaves the page see-through (a transparent GIF). */
export function drawAnimated(ctx: CanvasRenderingContext2D, page: Page, size: Size, options: DrawOptions & { background?: boolean }, lookOf: (id: string) => Look, elements: Element[] = page.elements): void {
  if (options.background !== false) {
    const paint = canvasBackground(ctx, page, size)
    if (paint) {
      ctx.fillStyle = paint
      ctx.fillRect(0, 0, size.width, size.height)
    }
  }
  for (const element of elements) drawLooking(ctx, element, lookOf(element.id) ?? SHOWN, options, lookOf)
}

/** One element in its look; a group going part by part draws each member in its own look inside the group's box. */
function drawLooking(ctx: CanvasRenderingContext2D, element: Element, look: Look, options: DrawOptions, lookOf: (id: string) => Look): void {
  if (look.alpha <= 0.001 || look.scale <= 0.001) return
  ctx.save()
  ctx.globalAlpha *= Math.min(1, look.alpha)
  if (look.dx || look.dy) ctx.translate(look.dx, look.dy)
  if (look.scale !== 1 || look.rotate) {
    const cx = element.x + element.width / 2
    const cy = element.y + element.height / 2
    ctx.translate(cx, cy)
    if (look.rotate) ctx.rotate((look.rotate * Math.PI) / 180)
    if (look.scale !== 1) ctx.scale(look.scale, look.scale)
    ctx.translate(-cx, -cy)
  }
  if (look.parts && element.type === 'group') {
    if (!element.hidden && !options.skip?.has(element.id)) {
      // As ``drawElement`` does: into the group's box, with its opacity, then each member as it looks now.
      intoElement(ctx, element)
      ctx.globalAlpha *= typeof element.opacity === 'number' ? Math.min(1, Math.max(0, element.opacity)) : 1
      for (const child of element.children ?? []) if (!child.hidden) drawLooking(ctx, child, lookOf(child.id) ?? SHOWN, options, lookOf)
    }
    ctx.restore()
    return
  }
  if (look.wipe) clipWipe(ctx, element, look.wipe)
  const shown = look.crop ? cropped(element, look.crop) : element
  if (look.glow && look.glow > 0.05 && 'filter' in ctx && !look.bar?.hide) {
    // "Leuchten": the element once more, blurred and brighter, under it.
    ctx.save()
    setBlur(ctx, look.glow)
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha *= 0.7
    drawElement(ctx, shown, options)
    ctx.restore()
  }
  if (look.blur) setBlur(ctx, look.blur)
  if (!look.bar?.hide) {
    if (look.pieces && element.type === 'text') drawPieces(ctx, shown, look.pieces, options)
    else drawElement(ctx, shown, options)
  }
  if (look.blur && 'filter' in ctx) ctx.filter = 'none'
  if (look.bar) drawBar(ctx, element, look.bar)
  ctx.restore()
}

/** The colour of an element's bar ("Balken"): its text colour, fill or line, else dark ink. */
export function barColor(element: Element): string {
  if (element.type === 'text') return firstColor(textOf(element).style.color) || '#14141a'
  const fill = typeof element.fill === 'string' ? element.fill : firstColor(element.fill as never)
  if (typeof fill === 'string' && /^#[0-9a-f]{6}/i.test(fill)) return fill.slice(0, 7)
  const stroke = (element.stroke as { color?: unknown } | undefined)?.color
  if (typeof stroke === 'string' && /^#[0-9a-f]{6}/i.test(stroke)) return stroke.slice(0, 7)
  if (Array.isArray(element.colors) && typeof element.colors[0] === 'string') return element.colors[0]
  return '#14141a'
}

/** "Balken" over the element's box: the part from ``from`` to ``to`` along its direction. */
function drawBar(ctx: CanvasRenderingContext2D, element: Element, bar: NonNullable<Look['bar']>): void {
  const { width: w, height: h } = element
  intoElement(ctx, element)
  ctx.fillStyle = barColor(element)
  const horizontal = bar.direction === 'left' || bar.direction === 'right'
  const forward = bar.direction === 'right' || bar.direction === 'down'
  const length = horizontal ? w : h
  const a = forward ? bar.from * length : length - bar.to * length
  const b = forward ? bar.to * length : length - bar.from * length
  if (horizontal) ctx.fillRect(a, 0, b - a, h)
  else ctx.fillRect(0, a, w, b - a)
}

function canvasBackground(ctx: CanvasRenderingContext2D, page: Page, size: Size) {
  return canvasPaint(ctx, backgroundOf(page), { x: 0, y: 0, width: size.width, height: size.height })
}

/** Puts a drawn picture down as a layer of a transition: see-through, moved, zoomed, cut to a circle or a line. */
export function drawLayer(ctx: CanvasRenderingContext2D, picture: CanvasImageSource, width: number, height: number, layer: Layer): void {
  if (layer.alpha <= 0.001) return
  ctx.save()
  ctx.globalAlpha = layer.alpha
  if (layer.clip?.kind === 'circle') {
    ctx.beginPath()
    ctx.arc(width / 2, height / 2, Math.max(0.01, layer.clip.part * Math.hypot(width, height) * 0.5), 0, Math.PI * 2)
    ctx.clip()
  } else if (layer.clip?.kind === 'line') {
    const p = layer.clip.part
    const rect: [number, number, number, number] =
      layer.clip.direction === 'right' ? [0, 0, p * width, height] : layer.clip.direction === 'left' ? [width - p * width, 0, p * width, height] : layer.clip.direction === 'down' ? [0, 0, width, p * height] : [0, height - p * height, width, p * height]
    ctx.beginPath()
    ctx.rect(...rect)
    ctx.clip()
  }
  ctx.translate(width / 2 + layer.dx * width, height / 2 + layer.dy * height)
  ctx.scale(layer.scale, layer.scale)
  ctx.drawImage(picture, -width / 2, -height / 2, width, height)
  ctx.restore()
}

/** "Gleiten" at ``p`` (0 to 1) into a context scaled to design pixels: the page before (in ``lookBefore``, its end)
 * dissolves, the new one (in ``lookAfter``) comes over it, and what both have glides from its old place to its new. */
export function drawGlide(
  ctx: CanvasRenderingContext2D,
  before: { page: Page; elements: Element[]; look: (id: string) => Look },
  after: { page: Page; elements: Element[]; look: (id: string) => Look },
  p: number,
  size: Size,
  options: DrawOptions & { background?: boolean },
): void {
  const e = ease(Math.min(1, Math.max(0, p)))
  if (options.background !== false) {
    for (const [page, alpha] of [
      [before.page, 1],
      [after.page, e],
    ] as const) {
      const paint = canvasBackground(ctx, page, size)
      if (!paint || alpha <= 0) continue
      ctx.save()
      ctx.globalAlpha = alpha
      ctx.fillStyle = paint
      ctx.fillRect(0, 0, size.width, size.height)
      ctx.restore()
    }
  }
  const pairs = glidePairs(before.elements, after.elements)
  // A partner that is not there yet ("ab … s") or no more: the element before dissolves like the rest.
  for (const id of [...pairs.keys()]) if (after.look(id).alpha <= 0.001) pairs.delete(id)
  const gone = new Set([...pairs.values()].map((element) => element.id))
  const plain = { ...options, background: false }
  // Only the elements of the page fade: the members of a group going part by part fade with it.
  const tops = new Set([...before.elements, ...after.elements].map((element) => element.id))
  const faded = (id: string, look: Look, alpha: number): Look => (tops.has(id) ? { ...look, alpha: look.alpha * alpha } : look)
  drawAnimated(ctx, before.page, size, plain, (id) => faded(id, before.look(id), 1 - e), before.elements.filter((element) => !gone.has(element.id)))
  const list = after.elements.map((element) => {
    const partner = pairs.get(element.id)
    return partner ? glided(partner, element, e) : element
  })
  drawAnimated(ctx, after.page, size, plain, (id) => (pairs.has(id) ? after.look(id) : faded(id, after.look(id), e)), list)
}

export type MomentPages = { pages: Page[]; lists: Element[][]; size: Size }

/** A page of a show at its time ``t``, into a context already scaled to design pixels. */
export function drawShowPage(ctx: CanvasRenderingContext2D, show: Show, from: MomentPages, index: number, t: number, options: DrawOptions & { background?: boolean }): void {
  const line = show.lines[index]
  const clock = autoClock(line)
  // Moving stickers play with the page's time, unless less motion is wished.
  const timed = show.reduced ? options : { ...options, time: t }
  drawAnimated(ctx, from.pages[index], from.size, timed, (id) => lookAt(line, id, t, clock, from.size), from.lists[index])
}

/** Two canvases for transitions, kept between frames. */
export type Scratch = { a: HTMLCanvasElement | OffscreenCanvas | null; b: HTMLCanvasElement | OffscreenCanvas | null }

function scratchCanvas(scratch: Scratch, key: 'a' | 'b', width: number, height: number): HTMLCanvasElement | OffscreenCanvas {
  let one = scratch[key]
  if (!one) {
    one = typeof document !== 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(width, height)
    scratch[key] = one
  }
  if (one.width !== width || one.height !== height) {
    one.width = width
    one.height = height
  }
  return one
}

/** The whole design at ``time`` ms of its show onto ``ctx`` (``width`` × ``height`` canvas pixels). */
export function drawMoment(ctx: CanvasRenderingContext2D, show: Show, from: MomentPages, time: number, width: number, height: number, options: DrawOptions & { background?: boolean }, scratch: Scratch): number {
  const moment = momentAt(show, time)
  const pageTo = (target: CanvasRenderingContext2D, index: number, t: number) => {
    target.setTransform(1, 0, 0, 1, 0, 0)
    target.clearRect(0, 0, width, height)
    target.scale(width / from.size.width, height / from.size.height)
    drawShowPage(target, show, from, index, t, options)
  }
  if (!moment.before) {
    pageTo(ctx, moment.index, moment.t)
    return moment.index
  }
  if (moment.before.transition.kind === 'glide' && !show.reduced) {
    const was = moment.before.index
    const end = show.lines[was].duration
    const lookOf = (index: number, t: number) => {
      const line = show.lines[index]
      const clock = autoClock(line)
      return (id: string) => lookAt(line, id, t, clock, from.size)
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, width, height)
    ctx.scale(width / from.size.width, height / from.size.height)
    drawGlide(
      ctx,
      { page: from.pages[was], elements: from.lists[was], look: lookOf(was, end) },
      { page: from.pages[moment.index], elements: from.lists[moment.index], look: lookOf(moment.index, moment.t) },
      moment.before.p,
      from.size,
      options,
    )
    return moment.index
  }
  const before = scratchCanvas(scratch, 'a', width, height)
  const after = scratchCanvas(scratch, 'b', width, height)
  const bctx = before.getContext('2d') as CanvasRenderingContext2D | null
  const actx = after.getContext('2d') as CanvasRenderingContext2D | null
  if (!bctx || !actx) {
    pageTo(ctx, moment.index, moment.t)
    return moment.index
  }
  pageTo(bctx, moment.before.index, show.lines[moment.before.index].duration)
  pageTo(actx, moment.index, moment.t)
  const layers = transitionAt(moment.before.transition.kind, moment.before.p, show.reduced, moment.before.transition.direction)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, width, height)
  if (options.background !== false) {
    ctx.fillStyle = '#000000'
    ctx.fillRect(0, 0, width, height)
  }
  drawLayer(ctx, before, width, height, layers.from)
  drawLayer(ctx, after, width, height, layers.to)
  if (layers.band) drawBand(ctx, width, height, layers.band, bandColor(from.pages[moment.index]))
  return moment.index
}

/** The colour of "Farbwischer": the strongest colour on the new page (its biggest coloured shape or text), else a dark
 * ink, never the page's own background. */
export function bandColor(page: Page): string {
  const ground = (typeof page.background === 'string' ? page.background : '#ffffff').toLowerCase().slice(0, 7)
  let best: { color: string; area: number } | null = null
  const walk = (list: Element[]) => {
    for (const element of list) {
      if (element.hidden) continue
      if (element.type === 'group') {
        walk(element.children ?? [])
        continue
      }
      const color = barColor(element).toLowerCase()
      if (color === ground || color === '#14141a') continue
      const rgb = parseInt(color.slice(1, 7), 16)
      const r = (rgb >> 16) & 255
      const g = (rgb >> 8) & 255
      const b = rgb & 255
      const strength = Math.max(r, g, b) - Math.min(r, g, b)
      const area = element.width * element.height * (0.3 + strength / 255)
      if (!best || area > best.area) best = { color, area }
    }
  }
  walk(page.elements)
  return (best as { color: string } | null)?.color ?? '#14141a'
}

/** The band of "Farbwischer" over a whole canvas. */
export function drawBand(ctx: CanvasRenderingContext2D, width: number, height: number, band: Band, color: string): void {
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.fillStyle = color
  const way: Direction = band.direction
  const horizontal = way === 'left' || way === 'right'
  const forward = way === 'right' || way === 'down'
  const length = horizontal ? width : height
  const a = forward ? band.from * length : length - band.to * length
  const b = forward ? band.to * length : length - band.from * length
  if (horizontal) ctx.fillRect(a, 0, b - a, height)
  else ctx.fillRect(0, a, width, b - a)
  ctx.restore()
}
