/**
 * Moving stickers ("Elemente › Bewegt"): nexdesign's own little pictures that move by themselves, drawn as vectors
 * with motion of their own (no Lottie, nothing from outside). A sticker is made of parts (a path, a circle or its
 * word), each in one of the sticker's colours, and each part may move: shift, turn, grow, fade, or be drawn along its
 * line. The motion is a loop of ``period`` ms given as keys per channel; ``still`` is the moment of the loop shown
 * where nothing moves (pictures, PDF, PowerPoint, the surface where less motion is wished).
 *
 * On the page a sticker is ``{ type: 'sticker', sticker: '<id>', colors: [...], text?: '…' }``: the colours can be
 * changed one by one like those of a graphic, a sticker with a word keeps the word it was placed with (in the
 * language of the app then). The time comes from ``DrawOptions.time``.
 */
import type { Element } from '../model'
import { fontReady, fontString } from '../render/assets'

/** How a value goes from one key to the next. */
export type Ease = 'lin' | 'io' | 'out' | 'in' | 'back'
/** A key: at ``phase`` (0 to 1 of the loop) the value, and how it goes on to the next key. */
export type Key = [number, number, Ease?]
export type Channel = Key[]
/** x, y: shift (view units); r: turn (degrees); s, sx, sy: size (1 = own); a: see-through; draw: how much of the line
 * is drawn (0 to 1, needs ``len``). */
export type Channels = Partial<Record<'x' | 'y' | 'r' | 's' | 'sx' | 'sy' | 'a' | 'draw', Channel>>

export type Part = {
  d?: string
  circle?: [number, number, number]
  /** The sticker's word, fitted into ``box`` (view units). */
  text?: boolean
  box?: [number, number, number, number]
  /** Colour index of the fill (none without). */
  fill?: number
  /** Colour index and width of the line. */
  stroke?: [number, number]
  /** Fill with the even-odd rule (holes). */
  evenodd?: boolean
  /** Length of the line, for ``draw``. */
  len?: number
  /** Where it turns and grows around (view units); its middle without. */
  o?: [number, number]
  k?: Channels
  /** This part runs this much (0 to 1) of the loop ahead: copies of one part one after another. */
  shift?: number
}

export type Named = { de: string; en: string }
export type StickerDef = {
  id: string
  group: string
  name: Named
  words: string[]
  view: [number, number]
  colors: string[]
  period: number
  still: number
  parts: Part[]
  /** The word of a sticker with a word, in both languages. */
  word?: Named
  font?: string
}

export const STICKER_FONT = 'Poppins'

const clamp = (v: number) => Math.min(1, Math.max(0, v))

function eased(how: Ease | undefined, p: number): number {
  switch (how) {
    case 'io':
      return p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2
    case 'out':
      return 1 - (1 - p) ** 3
    case 'in':
      return p ** 3
    case 'back': {
      const c = 1.70158
      const x = p - 1
      return 1 + (c + 1) * x ** 3 + c * x ** 2
    }
    default:
      return p
  }
}

/** A channel's value at ``phase`` of the loop (keys sorted by phase; before the first and after the last they hold). */
export function valueAt(channel: Channel, phase: number): number {
  if (!channel.length) return 0
  const p = phase - Math.floor(phase)
  if (p <= channel[0][0]) return channel[0][1]
  for (let i = 0; i < channel.length - 1; i++) {
    const [at, value, how] = channel[i]
    const [next, nextValue] = channel[i + 1]
    if (p <= next) {
      const span = next - at
      const k = span > 0 ? eased(how, (p - at) / span) : 1
      return value + (nextValue - value) * k
    }
  }
  return channel[channel.length - 1][1]
}

/** Where in its loop a sticker is at ``time`` ms (null: its still picture). */
export function phaseAt(def: Pick<StickerDef, 'period' | 'still'>, time: number | undefined): number {
  if (time === undefined || !Number.isFinite(time)) return def.still
  return (((time / Math.max(1, def.period) + def.still) % 1) + 1) % 1
}

/** The look of a part at ``phase``. */
export function partLook(part: Part, phase: number): { x: number; y: number; r: number; sx: number; sy: number; a: number; draw: number } {
  const k = part.k ?? {}
  const p = phase + (part.shift ?? 0)
  const value = (name: keyof Channels, fallback: number) => (k[name] ? valueAt(k[name]!, p) : fallback)
  const s = value('s', 1)
  return { x: value('x', 0), y: value('y', 0), r: value('r', 0), sx: s * value('sx', 1), sy: s * value('sy', 1), a: clamp(value('a', 1)), draw: clamp(value('draw', 1)) }
}

const registry = new Map<string, StickerDef>()

export function addStickers(defs: StickerDef[]): void {
  for (const def of defs) registry.set(def.id, def)
}

export function stickerDef(id: unknown): StickerDef | null {
  return typeof id === 'string' ? (registry.get(id) ?? null) : null
}

export function allStickers(): StickerDef[] {
  return [...registry.values()]
}

const HEX = /^#[0-9a-f]{6}$/i

/** The colours of a sticker on the page: its own, else the sticker's. */
export function stickerColors(element: Element): string[] {
  const def = stickerDef(element.sticker)
  const own = Array.isArray(element.colors) ? element.colors : []
  return (def?.colors ?? []).map((color, index) => (typeof own[index] === 'string' && HEX.test(own[index] as string) ? (own[index] as string) : color))
}

export function stickerText(element: Element, def: StickerDef | null): string {
  if (typeof element.text === 'string' && element.text.trim()) return element.text.slice(0, 40)
  return def?.word?.de ?? ''
}

/** The font a sticker's word needs (for downloads, which wait for it). */
export function stickerFonts(element: Element): { family: string; bold: boolean; italic: boolean; text: string }[] {
  const def = stickerDef(element.sticker)
  return def?.word ? [{ family: def.font ?? STICKER_FONT, bold: true, italic: false, text: stickerText(element, def) }] : []
}

export function stickerReady(element: Element): boolean {
  const def = stickerDef(element.sticker)
  if (!def?.word) return true
  return fontReady(def.font ?? STICKER_FONT, true, false, stickerText(element, def))
}

const paths = new Map<string, Path2D | null>()

function pathOf(d: string): Path2D | null {
  if (paths.has(d)) return paths.get(d)!
  let made: Path2D | null
  try {
    made = typeof Path2D === 'function' ? new Path2D(d) : null
  } catch {
    made = null
  }
  paths.set(d, made)
  return made
}

function centre(part: Part): [number, number] {
  if (part.o) return part.o
  if (part.circle) return [part.circle[0], part.circle[1]]
  if (part.box) return [part.box[0] + part.box[2] / 2, part.box[1] + part.box[3] / 2]
  return [0, 0]
}

/** A sticker in its own box (0, 0, width, height) at ``time`` ms (its still picture without). */
export function drawSticker(ctx: CanvasRenderingContext2D, element: Element, time: number | undefined, editing: boolean): void {
  const def = stickerDef(element.sticker)
  if (!def) {
    if (editing) {
      ctx.fillStyle = '#d4d4dc'
      ctx.fillRect(0, 0, element.width, element.height)
    }
    return
  }
  const colors = stickerColors(element)
  const phase = phaseAt(def, time)
  const [vw, vh] = def.view
  ctx.save()
  ctx.scale(element.width / vw, element.height / vh)
  for (const part of def.parts) {
    const look = partLook(part, phase)
    if (look.a <= 0.001 || Math.abs(look.sx) < 1e-4 || Math.abs(look.sy) < 1e-4) continue
    const [ox, oy] = centre(part)
    ctx.save()
    ctx.globalAlpha *= look.a
    ctx.translate(ox + look.x, oy + look.y)
    if (look.r) ctx.rotate((look.r * Math.PI) / 180)
    if (look.sx !== 1 || look.sy !== 1) ctx.scale(look.sx, look.sy)
    ctx.translate(-ox, -oy)
    if (part.text) drawWord(ctx, part, def, element, colors)
    else {
      let shape: Path2D | null = null
      if (part.d) shape = pathOf(part.d)
      else if (part.circle && typeof Path2D === 'function') {
        shape = new Path2D()
        shape.arc(part.circle[0], part.circle[1], Math.max(0, part.circle[2]), 0, Math.PI * 2)
      }
      if (shape) {
        if (part.fill !== undefined && colors[part.fill]) {
          ctx.fillStyle = colors[part.fill]
          ctx.fill(shape, part.evenodd ? 'evenodd' : 'nonzero')
        }
        if (part.stroke && colors[part.stroke[0]]) {
          ctx.strokeStyle = colors[part.stroke[0]]
          ctx.lineWidth = part.stroke[1]
          ctx.lineCap = 'round'
          ctx.lineJoin = 'round'
          if (part.len && look.draw < 1) ctx.setLineDash([Math.max(0.001, part.len * look.draw), part.len * 2])
          if (look.draw > 0) ctx.stroke(shape)
          ctx.setLineDash([])
        }
      }
    }
    ctx.restore()
  }
  ctx.restore()
}

function drawWord(ctx: CanvasRenderingContext2D, part: Part, def: StickerDef, element: Element, colors: string[]): void {
  const word = stickerText(element, def)
  const box = part.box ?? [0, 0, def.view[0], def.view[1]]
  const family = def.font ?? STICKER_FONT
  if (!word || !fontReady(family, true, false, word)) return
  let size = box[3]
  ctx.font = fontString(family, size, true, false)
  const width = ctx.measureText(word).width
  if (width > box[2]) size = (size * box[2]) / width
  ctx.font = fontString(family, size, true, false)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const x = box[0] + box[2] / 2
  const y = box[1] + box[3] / 2 + size * 0.06
  if (part.stroke && colors[part.stroke[0]]) {
    ctx.lineWidth = part.stroke[1]
    ctx.lineJoin = 'round'
    ctx.strokeStyle = colors[part.stroke[0]]
    ctx.strokeText(word, x, y)
  }
  if (part.fill !== undefined && colors[part.fill]) {
    ctx.fillStyle = colors[part.fill]
    ctx.fillText(word, x, y)
  }
}

/** The element a sticker becomes on a page: about a third of the page's shorter side, in its own proportions. */
export function stickerElement(def: StickerDef, page: { width: number; height: number }, language: string, id: string): Element {
  const side = Math.max(24, Math.min(page.width, page.height) * 0.32)
  const ratio = def.view[0] / def.view[1]
  const width = ratio >= 1 ? side : side * ratio
  const height = ratio >= 1 ? side / ratio : side
  const word = def.word ? (language.startsWith('de') ? def.word.de : def.word.en) : undefined
  return {
    id,
    type: 'sticker',
    name: language.startsWith('de') ? def.name.de : def.name.en,
    sticker: def.id,
    colors: [...def.colors],
    ...(word ? { text: word } : {}),
    x: (page.width - width) / 2,
    y: (page.height - height) / 2,
    width,
    height,
    rotation: 0,
    opacity: 1,
    keepRatio: true,
  } as Element
}

/** The sticker with colour ``index`` changed. */
export function recoloredSticker(element: Element, index: number, color: string): Partial<Element> {
  const colors = stickerColors(element)
  colors[index] = color
  return { colors }
}
