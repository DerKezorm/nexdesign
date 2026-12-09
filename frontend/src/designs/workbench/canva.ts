/**
 * Pasting from Canva: what Canva puts on the clipboard, read into elements of a design.
 *
 * Canva leaves ``text/plain`` and ``text/html``; in the HTML sits ``<span data-canva-clipboard="…">``, Base64 of JSON in
 * UTF-16LE with short keys (format version ``a: 5``, the page size in ``B``/``C``, the elements in ``A``, each with its
 * kind in ``A?``: ``K`` text, ``I`` image, ``J`` shape or picture frame with SVG paths, ``U`` line, ``H`` group, ``M``
 * chart, ``V`` table; ``A`` top, ``B`` left, ``D`` width, ``C`` height, ``E`` turn in degrees). Images and fonts come
 * only as Canva ids. The format is not documented and may change: whatever cannot
 * be read sensibly is left out, and when the data cannot be read at all, the formatted text of the HTML
 * still arrives.
 *
 * Nothing here runs or loads anything: the HTML is parsed into an inert document and only its text and the inline
 * styles of its spans are read; images become empty picture frames.
 */
import { newId, type Element } from '../model'
import { safeColor } from '../render/paint'
import { normalize, SIZE_MAX, SIZE_MIN, type Align, type Paragraph, type Run, type TextStyle } from '../render/text'
import { CANVA_FONTS } from './canvaFonts'
import { fitText } from './ops'

type Size = { width: number; height: number }

/** What came in and what not, for "Eingefügt". */
export type CanvaReport = {
  texts: number
  shapes: number
  frames: number
  /** Images that stay at Canva; each has a placeholder. */
  images: number
  /** Left out, by kind: "chart", "table", "video", "audio", "other". */
  skipped: Record<string, number>
  /** Fonts that were replaced, in order of their first use: ``from`` null is an unknown Canva font. */
  fonts: { from: string | null; to: string; similar: boolean }[]
  /** The Canva data could not be read: only the formatted text came. */
  fallback: boolean
}

export type CanvaPaste = {
  elements: Element[]
  report: CanvaReport
  /** All texts as paragraphs, for pasting into a text field while typing. */
  paragraphs: Paragraph[]
}

/** The only format version known (``a: 5``). */
export const CANVA_VERSION = 5
/** More than this many elements are not read (thousands of elements). */
export const MAX_ELEMENTS = 1000
/** The families of nexdesign's list of Canva fonts, while the catalogue has not come yet. */
export const CANVA_FAMILIES: ReadonlySet<string> = new Set(Object.values(CANVA_FONTS).map((font) => font.to ?? font.name))
/** Lengths beyond this are nonsense (a width of 10⁹). */
const MAX_LENGTH = 100_000
const MAX_TEXT = 20_000
const MAX_PATH = 200_000

// ---- Finding the data -----------------------------------------------------------------------------------------------

/** Whether the HTML of the clipboard comes from Canva (with its data, or at least its marker). */
export function isCanva(html: string): boolean {
  return /data-canva-clipboard\s*=/.test(html)
}

function parseHtml(html: string): Document | null {
  if (typeof DOMParser === 'undefined') return null
  try {
    // An inert document: nothing in it runs and nothing loads.
    return new DOMParser().parseFromString(html, 'text/html')
  } catch {
    return null
  }
}

/** The JSON in the marker, or null when it is missing or broken. */
export function decodeCanva(raw: string): Record<string, unknown> | null {
  try {
    const clean = raw.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/')
    if (!clean || clean.length > 40_000_000 || !/^[A-Za-z0-9+/]*={0,2}$/.test(clean)) return null
    const binary = atob(clean + '==='.slice((clean.length + 3) % 4))
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    // UTF-16LE: every other byte of plain ASCII is a zero; otherwise try UTF-8.
    let zeros = 0
    for (let i = 1; i < Math.min(bytes.length, 400); i += 2) if (bytes[i] === 0) zeros++
    const text = new TextDecoder(zeros > Math.min(bytes.length, 400) / 4 ? 'utf-16le' : 'utf-8', { fatal: false }).decode(bytes)
    const json = JSON.parse(text) as unknown
    return json && typeof json === 'object' && !Array.isArray(json) ? (json as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** Builds the clipboard HTML Canva would leave for ``data`` (for tests). */
export function encodeCanva(data: unknown, rest = ''): string {
  const text = JSON.stringify(data)
  const bytes = new Uint8Array(text.length * 2)
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    bytes[i * 2] = code & 255
    bytes[i * 2 + 1] = code >> 8
  }
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return `<html><head></head><body><div><span data-canva-clipboard="${btoa(binary)}"></span>${rest}</div></body></html>`
}

// ---- Numbers --------------------------------------------------------------------------------------------------------

function num(value: unknown, fallback: number | null = 0): number | null {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= MAX_LENGTH ? value : fallback
}

function obj(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}

/** "#abc", "#aabbcc", "rgb(1, 2, 3)" or "rgba(…)" as a colour code; anything else is null. */
export function cssColor(value: string | null | undefined): string | null {
  if (!value) return null
  const text = value.trim().toLowerCase()
  if (/^#[0-9a-f]{6}$/.test(text)) return text
  if (/^#[0-9a-f]{3}$/.test(text)) return '#' + text.slice(1).split('').map((c) => c + c).join('')
  const rgb = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/.exec(text)
  if (rgb) return '#' + rgb.slice(1, 4).map((part) => Math.min(255, Number(part)).toString(16).padStart(2, '0')).join('')
  return null
}

// ---- Fonts ---------------------------------------------------------------------------------------------

type FontChoice = { family: string; line: CanvaReport['fonts'][number] | null }

/** A similar Google Font for a Canva font that is neither a Google Font nor on nexdesign's list. */
export function similarFont(name: string): string {
  const n = name.toLowerCase()
  if (/script|signature|handwrit|\bhand\b|brush|marker|callig|\bsign\b|love|dream/.test(n)) return 'Caveat'
  if (/mono|code|typewriter|courier/.test(n)) return 'Roboto Mono'
  if (/serif|garamond|times|book|didot|bodoni|baskerville|roman|caslon/.test(n) && !/sans/.test(n)) return 'Lora'
  if (/display|black|condensed|poster|bold|heavy|impact/.test(n)) return 'Oswald'
  return 'Inter'
}

/**
 * The font for a Canva font id or name: a Google Font of the same name, else the one from nexdesign's list of known
 * Canva fonts, else a similar Google Font; an unknown id becomes Inter. ``line`` is what "Ersetzte Schriften"
 * shows (null for a font of the same name).
 */
export function chooseFont(id: string | null, name: string | null, families: ReadonlySet<string>): FontChoice {
  const known = id ? CANVA_FONTS[id.split(',')[0]] : undefined
  const shown = (name ?? known?.name ?? '').trim()
  if (shown) {
    const same = [...families].find((family) => family.toLowerCase() === shown.toLowerCase())
    if (same) return { family: same, line: null }
    if (known?.to && !known.similar) return { family: known.to, line: { from: known.name, to: known.to, similar: false } }
    const to = known?.to ?? similarFont(shown)
    return { family: to, line: { from: shown, to, similar: true } }
  }
  return { family: 'Inter', line: { from: null, to: 'Inter', similar: false } }
}

// ---- Text from the HTML --------------------------------------------------------------------------

type Block = { paragraphs: { runs: DataRun[]; list?: boolean }[]; align: Align; lineHeight: number; letterSpacing: number; size: number; family: string | null }

function inline(element: globalThis.Element): CSSStyleDeclaration | null {
  return (element as HTMLElement).style ?? null
}

function px(value: string | undefined | null): number | null {
  if (!value) return null
  const match = /^(-?[\d.]+)px$/.exec(value.trim())
  return match ? Number(match[1]) : null
}

function firstFamily(value: string | undefined | null): string | null {
  if (!value) return null
  const first = value.split(',')[0].trim().replace(/^["']|["']$/g, '').trim()
  if (!first || /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|inherit|initial)$/i.test(first)) return null
  return first.slice(0, 120)
}

/** The formatting a piece of text has from the elements around it, up to its block. */
function runStyle(node: Node, stop: globalThis.Element, base: Block): TextStyle & { family?: string | null; transform?: string } {
  const found: TextStyle & { family?: string | null; transform?: string; weight?: number } = {}
  const chain: globalThis.Element[] = []
  for (let at = node.parentElement; at && at !== stop; at = at.parentElement) chain.unshift(at)
  for (const element of chain) {
    const tag = element.tagName
    if (tag === 'B' || tag === 'STRONG') found.bold = true
    if (tag === 'I' || tag === 'EM') found.italic = true
    if (tag === 'U') found.underline = true
    if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL') found.strike = true
    const style = inline(element)
    if (!style) continue
    const size = px(style.fontSize)
    if (size) found.size = size
    const weight = style.fontWeight === 'bold' ? 700 : style.fontWeight === 'normal' ? 400 : Number(style.fontWeight)
    if (Number.isFinite(weight) && weight > 0) found.bold = weight >= 600
    if (style.fontStyle) found.italic = style.fontStyle === 'italic' || style.fontStyle === 'oblique'
    const deco = `${style.textDecoration} ${style.textDecorationLine}`
    if (/underline/.test(deco)) found.underline = true
    if (/line-through/.test(deco)) found.strike = true
    const color = cssColor(style.color)
    if (color) found.color = color
    const family = firstFamily(style.fontFamily)
    if (family) found.family = family
    if (style.textTransform) found.transform = style.textTransform
  }
  if (found.size === undefined && base.size) found.size = base.size
  return found
}

function transformed(text: string, how: string | undefined): string {
  if (how === 'uppercase') return text.toUpperCase()
  if (how === 'lowercase') return text.toLowerCase()
  return text
}

/** The text blocks of Canva's HTML: one per text element, in the order of the elements. */
export function htmlBlocks(html: string): (Block & { families: (string | null)[] })[] {
  const doc = parseHtml(html)
  if (!doc) return []
  const holders = Array.from(doc.body.querySelectorAll('div, li, td')).filter((element) =>
    Array.from(element.children).some((child) => child.tagName === 'P' || child.tagName === 'UL' || child.tagName === 'OL'),
  )
  // The innermost holders only (a div around a div with paragraphs is no block of its own).
  const blocks = holders.filter((holder) => !holders.some((other) => other !== holder && holder.contains(other)))
  return blocks.slice(0, MAX_ELEMENTS).map((holder) => {
    const style = inline(holder)
    const size = px(style?.fontSize) ?? 16
    const align = (['left', 'center', 'right', 'justify'] as const).find((one) => style?.textAlign === one) ?? 'left'
    const lineHeight = Number(style?.lineHeight)
    const spacing = /^(-?[\d.]+)em$/.exec(style?.letterSpacing ?? '')
    const block: Block & { families: (string | null)[] } = {
      paragraphs: [],
      align,
      lineHeight: Number.isFinite(lineHeight) && lineHeight > 0 ? Math.min(5, Math.max(0.5, lineHeight)) : 1.4,
      letterSpacing: spacing ? Math.min(200, Math.max(-50, Number(spacing[1]) * 100)) : 0,
      size,
      family: firstFamily(style?.fontFamily),
      families: [],
    }
    const transform = style?.textTransform || undefined
    const add = (parts: globalThis.Element[], list: boolean) => {
      for (const part of parts) {
        const runs: Run[] = []
        const walker = part.ownerDocument.createTreeWalker(part, 4 /* NodeFilter.SHOW_TEXT */)
        for (let text = walker.nextNode(); text; text = walker.nextNode()) {
          const value = (text.nodeValue ?? '').replace(/[\r\n]/g, '').replace(/\u00a0/g, ' ')
          if (!value) continue
          const found = runStyle(text, holder, block)
          const run: Run = { text: transformed(value, found.transform ?? transform) }
          if (found.size) run.size = Math.min(SIZE_MAX, Math.max(SIZE_MIN, found.size))
          if (found.bold !== undefined) run.bold = found.bold
          if (found.italic !== undefined) run.italic = found.italic
          if (found.underline) run.underline = true
          if (found.strike) run.strike = true
          if (found.color) run.color = found.color
          block.families.push(found.family ?? block.family)
          if (found.family) run.font = found.family
          runs.push(run)
        }
        block.paragraphs.push({ runs, ...(list ? { list: true } : {}) })
      }
    }
    for (const child of Array.from(holder.children)) {
      if (child.tagName === 'P') add([child], false)
      else if (child.tagName === 'UL' || child.tagName === 'OL') add(Array.from(child.querySelectorAll('li')), true)
    }
    if (!block.paragraphs.length) block.paragraphs.push({ runs: [] })
    return block
  })
}

// ---- Elements -------------------------------------------------------------------------------------------------------

/** Canva's kinds by their letter (``A?``), as read from its clipboard in format version 5. */
const KINDS: Record<string, 'text' | 'image' | 'shape' | 'line' | 'group'> = { K: 'text', I: 'image', J: 'shape', U: 'line', H: 'group' }
/** Kinds Canva has that nexdesign leaves out: ``M`` chart, ``V`` table. */
const SKIPPED: Record<string, string> = { M: 'chart', V: 'table' }

function skippedKind(kind: unknown, raw: Record<string, unknown>): string {
  if (typeof kind === 'string' && SKIPPED[kind]) return SKIPPED[kind]
  const hint = JSON.stringify(raw).slice(0, 2000).toLowerCase()
  if (/video|\.mp4|\.webm|\.mov/.test(hint)) return 'video'
  if (/audio|\.mp3|\.m4a|\.wav/.test(hint)) return 'audio'
  return 'other'
}

type Placement = { scale: number; dx: number; dy: number }

/**
 * Where the elements go: a Canva page of the same size 1:1 at the same place; another size fitted in at the same
 * proportions, in the middle, so nothing sticks out.
 */
export function placement(canva: Size | null, page: Size): Placement {
  if (!canva || canva.width <= 0 || canva.height <= 0) return { scale: 1, dx: 0, dy: 0 }
  if (Math.abs(canva.width - page.width) < 0.5 && Math.abs(canva.height - page.height) < 0.5) return { scale: 1, dx: 0, dy: 0 }
  const scale = Math.min(page.width / canva.width, page.height / canva.height)
  return { scale, dx: (page.width - canva.width * scale) / 2, dy: (page.height - canva.height * scale) / 2 }
}

/**
 * How the coordinates of a list map onto the Canva page: the page itself, or a group (``H``) whose children stand in
 * its own size ``b`` × ``a``, stretched to its box and turned with it.
 */
type Frame = { x: number; y: number; sx: number; sy: number; turn: number; w: number; h: number }
const PAGE_FRAME: Frame = { x: 0, y: 0, sx: 1, sy: 1, turn: 0, w: 0, h: 0 }

type Box = { x: number; y: number; width: number; height: number; rotation: number }

function turnDegrees(value: unknown): number {
  const turn = num(value, 0) ?? 0
  return ((turn % 360) + 360) % 360
}

/** A point of a list in Canva page coordinates. */
function onPage(frame: Frame, x: number, y: number): [number, number] {
  const px = x * frame.sx
  const py = y * frame.sy
  if (!frame.turn) return [frame.x + px, frame.y + py]
  const rad = (frame.turn * Math.PI) / 180
  const cx = frame.w / 2
  const cy = frame.h / 2
  const rx = px - cx
  const ry = py - cy
  return [frame.x + cx + rx * Math.cos(rad) - ry * Math.sin(rad), frame.y + cy + rx * Math.sin(rad) + ry * Math.cos(rad)]
}

/** The box of an element on the Canva page (before ``placement``), or null when its numbers are nonsense. */
function canvaBox(raw: Record<string, unknown>, frame: Frame): Box | null {
  const width = num(raw.D, null)
  const height = num(raw.C, null)
  // ``A`` is the top, ``B`` the left (a page of Canva is ``B`` wide and ``C`` high).
  const y = num(raw.A, 0)
  const x = num(raw.B, 0)
  if (width === null || height === null || x === null || y === null || width <= 0 || height <= 0) return null
  const w = width * frame.sx
  const h = height * frame.sy
  const [cx, cy] = onPage(frame, x + width / 2, y + height / 2)
  return { x: cx - w / 2, y: cy - h / 2, width: w, height: h, rotation: (turnDegrees(raw.E) + frame.turn) % 360 }
}

function placed(found: Box, at: Placement): Box {
  return { x: at.dx + found.x * at.scale, y: at.dy + found.y * at.scale, width: found.width * at.scale, height: found.height * at.scale, rotation: found.rotation }
}

/** A path as Canva gives it: only drawing commands and numbers. */
function cleanPath(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim() || value.length > MAX_PATH) return null
  return /^[MmLlHhVvCcSsQqTtAaZz0-9eE.,+\-\s]+$/.test(value) ? value.trim() : null
}

const RECT_PATH = /^M\s*0[\s,]+0\s*H\s*([\d.]+)\s*V\s*([\d.]+)\s*H\s*0\s*[zZ]$/

type Piece = { d: string; fill: string | null; image: boolean }

/** The paths of a shape (``b``): ``A`` the SVG path, ``B.C`` its colour, ``B.A`` true for an image slot. */
function pieces(raw: Record<string, unknown>): Piece[] {
  const list = Array.isArray(raw.b) ? raw.b : []
  const out: Piece[] = []
  for (const item of list.slice(0, 200)) {
    const part = obj(item)
    const d = cleanPath(part?.A)
    if (!part || !d) continue
    const inner = obj(part.B)
    const image = !!inner && inner.A === true
    out.push({ d, fill: cssColor(typeof inner?.C === 'string' ? inner.C : null), image })
  }
  return out
}

/** A shape or a frame of Canva (``J``): its SVG paths in their own box (``a``: ``D`` × ``C``). */
function shapeOrFrame(raw: Record<string, unknown>, place: Box): { element: Element; kind: 'shape' | 'frame'; image: boolean } | null {
  const parts = pieces(raw)
  if (!parts.length) return null
  const view = obj(raw.a)
  const vw = num(view?.D, null) ?? place.width
  const vh = num(view?.C, null) ?? place.height
  if (!vw || !vh || vw <= 0 || vh <= 0) return null
  const base = { id: newId('e'), name: '', ...place, opacity: 1 }
  const slot = parts.find((part) => part.image)
  if (slot) {
    const rect = RECT_PATH.exec(slot.d)
    const frame: Element = parts.length === 1 && rect && Number(rect[1]) === vw && Number(rect[2]) === vh
      ? { ...base, type: 'frame', shape: 'rect' }
      : { ...base, type: 'frame', shape: 'path', path: slot.d, view: [vw, vh] }
    // Frames with more paths (a phone around its screen): every path in its colour, the image slot in its place.
    if (parts.length > 1) frame.paths = parts.map((part) => (part === slot ? { d: part.d, slot: true } : { d: part.d, fill: part.fill ?? '#000000' }))
    // The image itself stays at Canva: the frame waits empty, "Bild hier hineinziehen".
    const inner = obj(obj(raw.b && Array.isArray(raw.b) ? obj(raw.b[parts.indexOf(slot)])?.B : null)?.B)
    return { element: frame, kind: 'frame', image: !!obj(inner?.A) }
  }
  const element: Element = {
    ...base,
    type: 'shape',
    shape: 'path',
    path: parts[0].d,
    paths: parts.map((part) => ({ d: part.d, fill: part.fill ?? '#000000' })),
    view: [vw, vh],
    fill: parts[0].fill ?? '#000000',
  }
  return { element, kind: 'shape', image: false }
}

/** A line of Canva (``U``): from ``b.C`` to ``c.C`` (``A`` y, ``B`` x), ``a`` its width, ``d`` its colour. */
function lineElement(raw: Record<string, unknown>, frame: Frame, at: Placement): Element | null {
  const from = obj(obj(raw.b)?.C)
  const to = obj(obj(raw.c)?.C)
  const y1 = num(from?.A, null)
  const x1 = num(from?.B, null)
  const y2 = num(to?.A, null)
  const x2 = num(to?.B, null)
  if (x1 === null || y1 === null || x2 === null || y2 === null) return null
  const [ax, ay] = onPage(frame, x1, y1)
  const [bx, by] = onPage(frame, x2, y2)
  const length = Math.hypot(bx - ax, by - ay) * at.scale
  if (!(length > 0)) return null
  const thick = Math.min(500, Math.max(0.5, (num(raw.a, 4) ?? 4) * at.scale * Math.max(frame.sx, frame.sy)))
  const height = Math.max(24, thick * 2)
  const cx = at.dx + ((ax + bx) / 2) * at.scale
  const cy = at.dy + ((ay + by) / 2) * at.scale
  const rotation = ((((Math.atan2(by - ay, bx - ax) * 180) / Math.PI) % 360) + 360) % 360
  return {
    id: newId('e'),
    type: 'line',
    name: '',
    x: cx - length / 2,
    y: cy - height / 2,
    width: length,
    height,
    rotation,
    opacity: 1,
    start: 'none',
    end: 'none',
    stroke: { color: cssColor(typeof raw.d === 'string' ? raw.d : null) ?? '#000000', width: thick, style: 'solid' },
  }
}

/** How much wider a text without line breaks in Canva gets (replacement fonts run up to about a sixth wider). */
const UNWRAP_ROOM = 0.16

export type Names = { text: string; shape: string; frame: string }
const NO_NAMES: Names = { text: '', shape: '', frame: '' }

/** Picks the family for a Canva font id (or a font name from the HTML) and notes the replacement. */
type FontPick = (id: string | undefined, name: string | null) => string

function textElement(place: Box, block: DataBlock, at: Placement, pick: FontPick, names: Names): Element {
  let base: string | null = null
  const fallbackFamily = () => (base ??= pick(undefined, block.family))
  const paragraphs = normalize(
    block.paragraphs.map((paragraph) => ({
      ...paragraph,
      runs: paragraph.runs.map(({ fontId, ...run }) => {
        const family = fontId || run.font ? pick(fontId, run.font ?? null) : fallbackFamily()
        const size = run.size ?? block.size
        return { ...run, font: family, size: Math.min(SIZE_MAX, Math.max(SIZE_MIN, size * at.scale)) }
      }),
    })),
  )
  const size = Math.min(SIZE_MAX, Math.max(SIZE_MIN, block.size * at.scale))
  const first = paragraphs.flatMap((p) => p.runs)[0]
  const element: Element = {
    id: newId('e'),
    type: 'text',
    name: names.text,
    ...place,
    opacity: 1,
    paragraphs,
    style: {
      font: first?.font ?? fallbackFamily(),
      size: first?.size ?? size,
      bold: first?.bold ?? false,
      italic: first?.italic ?? false,
      underline: false,
      strike: false,
      color: safeColor(first?.color, '#000000'),
    },
    align: block.align,
    lineHeight: block.lineHeight,
    letterSpacing: block.letterSpacing,
    effect: null,
  }
  return fitText(unwrapped(element, place))
}

/**
 * A text that Canva shows without breaking a line gets some room more, so that a wider replacement font does not
 * break it either. The box grows from the side its text is aligned to, its middle turns with it.
 */
function unwrapped(element: Element, place: Box): Element {
  const paragraphs = (element.paragraphs as Paragraph[]) ?? []
  const largest = Math.max(0, ...paragraphs.flatMap((p) => p.runs.map((run) => run.size ?? 0)))
  const lineHeight = typeof element.lineHeight === 'number' ? element.lineHeight : 1.4
  if (!largest || !paragraphs.length) return element
  const lines = Math.max(1, Math.round(place.height / (largest * lineHeight)))
  if (lines > paragraphs.length) return element
  const extra = place.width * UNWRAP_ROOM
  const shift = element.align === 'left' ? extra / 2 : element.align === 'right' ? -extra / 2 : 0
  const rad = ((element.rotation ?? 0) * Math.PI) / 180
  const cx = place.x + place.width / 2 + shift * Math.cos(rad)
  const cy = place.y + place.height / 2 + shift * Math.sin(rad)
  const width = place.width + extra
  return { ...element, x: cx - width / 2, y: cy - place.height / 2, width }
}

// ---- Text from the data --------------------------------------------------------------------------------

/**
 * Canva keeps a text as its characters (``a.C.A``, one string per paragraph, each ending in a line break) and a list
 * of changes (``a.C.C``) with the distance from the change before (``a.C.D``): each change sets attributes from its
 * place on until a later change sets them again or clears them. A key is cleared by the letter after it set to true
 * (``J: true`` clears the weight ``I``).
 */
const CLEARS: Record<string, string> = { D: 'C', H: 'G', J: 'I', N: 'M', d: 'c', r: 'q', BD: 'BC', BH: 'BG', X: 'W', Z: 'Y', '1': '0', L: 'K', T: 'S', f: 'e' }

/** A run as read from the data: the text, its formatting and the Canva font id. */
type DataRun = Run & { fontId?: string }
type DataBlock = Block

function weightBold(value: unknown): boolean | undefined {
  if (typeof value !== 'string') return undefined
  const named: Record<string, number> = { thin: 100, extralight: 200, light: 300, normal: 400, regular: 400, medium: 500, semibold: 600, bold: 700, extrabold: 800, black: 900, heavy: 900 }
  const weight = named[value.toLowerCase().replace(/[^a-z]/g, '')] ?? Number(value)
  return Number.isFinite(weight) ? weight >= 600 : undefined
}

function emSize(value: unknown): number | null {
  const match = typeof value === 'string' ? /^(-?[\d.]+)em$/.exec(value.trim()) : null
  return match ? Number(match[1]) : null
}

/** The formatting of a run from the attributes in effect (``C`` font, ``G`` size, ``I`` weight, ``q`` style, ``M`` colour). */
function dataStyle(attrs: Record<string, unknown>, transform: string | undefined): Omit<DataRun, 'text'> & { transform?: string } {
  const out: Omit<DataRun, 'text'> & { transform?: string } = {}
  if (typeof attrs.C === 'string' && attrs.C.length < 80) out.fontId = attrs.C
  const size = px(typeof attrs.G === 'string' ? attrs.G : null)
  if (size) out.size = Math.min(SIZE_MAX, Math.max(SIZE_MIN, size))
  const bold = weightBold(attrs.I)
  if (bold !== undefined) out.bold = bold
  if (attrs.q === 'italic' || attrs.q === 'oblique') out.italic = true
  if (typeof attrs.K === 'string' && /underline/.test(attrs.K)) out.underline = true
  if (typeof attrs.S === 'string' && /line-through|strike/.test(attrs.S)) out.strike = true
  const color = cssColor(typeof attrs.M === 'string' ? attrs.M : null)
  if (color) out.color = color
  const how = typeof attrs['0'] === 'string' ? attrs['0'] : transform
  if (how && how !== 'none') out.transform = how
  return out
}

/** The text of a Canva text element with the formatting of every run, or null when the data cannot be read. */
export function dataBlock(raw: Record<string, unknown>, fallbackSize: number): DataBlock | null {
  const content = obj(obj(raw.a)?.C)
  if (!content || !Array.isArray(content.A)) return null
  const strings = content.A.filter((part): part is string => typeof part === 'string')
  const text = strings.join('').slice(0, MAX_TEXT)
  if (!text.replace(/\s/g, '')) return null
  const changes = Array.isArray(content.C) ? content.C.slice(0, 5000).map((change) => obj(change) ?? {}) : []
  const gaps = Array.isArray(content.D) ? content.D.slice(0, 5000) : []
  // Where each change starts; a broken list falls back to the first change for the whole text.
  const starts: number[] = []
  let at = 0
  for (let i = 0; i < changes.length; i++) {
    const gap = gaps[i]
    if (typeof gap !== 'number' || !Number.isFinite(gap) || gap < 0) break
    at += gap
    starts.push(at)
  }
  const states: Record<string, unknown>[] = []
  let state: Record<string, unknown> = {}
  for (let i = 0; i < Math.max(1, starts.length); i++) {
    state = { ...state }
    for (const [key, value] of Object.entries(changes[i] ?? {})) {
      if (value === true && CLEARS[key]) delete state[CLEARS[key]]
      else state[key] = value
    }
    states.push(state)
  }
  if (!starts.length) starts.push(0)
  const first = states[0] ?? {}
  const block: DataBlock = {
    paragraphs: [{ runs: [] }],
    align: (['left', 'center', 'right', 'justify'] as const).find((one) => first.c === one) ?? 'left',
    lineHeight: Math.min(5, Math.max(0.5, emSize(first.Y) ?? 1.4)),
    letterSpacing: Math.min(200, Math.max(-50, (emSize(first.BC) ?? 0) * 100)),
    size: px(typeof first.G === 'string' ? first.G : null) ?? fallbackSize,
    family: null,
  }
  const piece = (from: number, to: number, attrs: Record<string, unknown>) => {
    const style = dataStyle(attrs, undefined)
    const { transform, ...look } = style
    const parts = transformed(text.slice(from, to), transform).split('\n')
    parts.forEach((part, index) => {
      if (index > 0) block.paragraphs.push({ runs: [] })
      if (part) block.paragraphs[block.paragraphs.length - 1].runs.push({ text: part, ...look })
    })
  }
  for (let i = 0; i < starts.length; i++) {
    const from = Math.min(text.length, starts[i])
    const to = Math.min(text.length, i + 1 < starts.length ? starts[i + 1] : text.length)
    if (to > from) piece(from, to, states[i])
  }
  // Canva ends every paragraph with a line break: the last one leaves an empty paragraph behind.
  if (block.paragraphs.length > 1 && !block.paragraphs[block.paragraphs.length - 1].runs.length) block.paragraphs.pop()
  return block
}

function plain(paragraphs: Paragraph[]): string {
  return paragraphs.map((p) => p.runs.map((r) => r.text).join('')).join('\n').replace(/\s+/g, ' ').trim()
}

/**
 * The elements of a Canva clipboard for a page of ``page``, or null when the HTML is no Canva clipboard (then the
 * paste goes on as usual). ``families`` are the Google Fonts nexdesign knows. Groups of Canva come apart into
 * their elements; charts, tables and what else nexdesign has no kind for is left out and counted.
 */
export function readCanva(html: string, page: Size | null, families: ReadonlySet<string>, names: Names = NO_NAMES): CanvaPaste | null {
  if (!isCanva(html)) return null
  const doc = parseHtml(html)
  const marker = doc?.querySelector('[data-canva-clipboard]')?.getAttribute('data-canva-clipboard') ?? ''
  const data = decodeCanva(marker)
  const blocks = htmlBlocks(html)
  const report: CanvaReport = { texts: 0, shapes: 0, frames: 0, images: 0, skipped: {}, fonts: [], fallback: false }
  const fontLine = (line: CanvaReport['fonts'][number] | null) => {
    if (line && !report.fonts.some((one) => one.from === line.from && one.to === line.to)) report.fonts.push(line)
  }
  const pick: FontPick = (id, name) => {
    const choice = chooseFont(id ?? null, name, families)
    fontLine(choice.line)
    return choice.family
  }
  const list = data && data.a === CANVA_VERSION && Array.isArray(data.A) ? (data.A as unknown[]) : null
  if (!list) return fallback(blocks, page ?? { width: 1000, height: 1000 }, pick, names, report)

  const canvaPage = num(data!.B, null) && num(data!.C, null) ? { width: num(data!.B)!, height: num(data!.C)! } : null
  const at = page ? placement(canvaPage, page) : { scale: 1, dx: 0, dy: 0 }
  const elements: Element[] = []
  const typed: Paragraph[] = []
  let textIndex = 0
  let seen = 0

  const addText = (block: DataBlock, place: Box) => {
    const element = textElement(place, block, at, pick, names)
    elements.push(element)
    typed.push(...(element.paragraphs as Paragraph[]))
    report.texts += 1
  }

  const read = (items: unknown[], frame: Frame, depth: number) => {
    for (const item of items) {
      if (seen >= MAX_ELEMENTS) {
        skip(report, 'other')
        continue
      }
      seen += 1
      const raw = obj(item)
      if (!raw) continue
      const kind = KINDS[String(raw['A?'])]
      if (kind === 'text') {
        const fromHtml = blocks[textIndex]
        textIndex += 1
        // The data has every run with its font; the HTML (in the same order) stands in when the data cannot be read.
        const block: DataBlock | null = dataBlock(raw, fromHtml?.size ?? 16) ?? fromHtml ?? null
        const found = canvaBox(raw, frame)
        if (!block || !found) skip(report, 'other')
        else addText(block, placed(found, at))
        continue
      }
      if (kind === 'group') {
        const found = canvaBox(raw, frame)
        const children = Array.isArray(raw.c) ? raw.c : null
        const ownW = num(raw.b, null)
        const ownH = num(raw.a, null)
        if (!found || !children || depth > 20) {
          skip(report, 'other')
          continue
        }
        const turn = turnDegrees(raw.E)
        const sx = ownW && ownW > 0 ? (num(raw.D) ?? found.width) / ownW : 1
        const sy = ownH && ownH > 0 ? (num(raw.C) ?? found.height) / ownH : 1
        // The group's box without its own turn: its children turn with it around its middle.
        const plain = canvaBox({ ...raw, E: 0 }, { ...frame })
        if (!plain) continue
        read(children, { x: plain.x, y: plain.y, sx: sx * frame.sx, sy: sy * frame.sy, turn: (frame.turn + turn) % 360, w: plain.width, h: plain.height }, depth + 1)
        continue
      }
      if (kind === 'line') {
        const element = lineElement(raw, frame, at)
        if (!element) skip(report, 'other')
        else {
          elements.push(element)
          report.shapes += 1
        }
        continue
      }
      const found = canvaBox(raw, frame)
      if (!found) {
        skip(report, kind ? 'other' : skippedKind(raw['A?'], raw))
        continue
      }
      const place = placed(found, at)
      if (kind === 'image') {
        elements.push({ id: newId('e'), type: 'frame', name: names.frame, shape: 'rect', ...place, opacity: 1 })
        report.frames += 1
        report.images += 1
        continue
      }
      if (kind === 'shape') {
        const made = shapeOrFrame(raw, place)
        if (!made) {
          skip(report, 'other')
          continue
        }
        elements.push({ ...made.element, name: made.kind === 'frame' ? names.frame : names.shape })
        if (made.kind === 'frame') {
          report.frames += 1
          if (made.image) report.images += 1
        } else report.shapes += 1
        // A text written into the shape (``f``) comes as a text field over it, in the shape's box ``D`` (own size).
        const inside = Array.isArray(raw.f) ? obj(raw.f[0]) : null
        const block = inside ? dataBlock({ a: { C: obj(inside.A)?.C } }, 16) : null
        if (block && made.kind === 'shape') {
          const view = obj(raw.a)
          const area = obj(inside!.D)
          const vw = num(view?.D, null)
          const vh = num(view?.C, null)
          const ay = num(area?.A, null)
          const ax = num(area?.B, null)
          const aw = num(area?.D, null)
          const ah = num(area?.C, null)
          const fits = vw && vh && ax !== null && ay !== null && aw && ah
          const inner: Box = fits
            ? { x: place.x + (ax! / vw!) * place.width, y: place.y + (ay! / vh!) * place.height, width: (aw! / vw!) * place.width, height: (ah! / vh!) * place.height, rotation: place.rotation }
            : place
          // Turned shapes turn around their middle: the text field keeps the same middle.
          if (fits && place.rotation) {
            inner.x = place.x + (place.width - inner.width) / 2
            inner.y = place.y + (place.height - inner.height) / 2
          }
          addText(block, inner)
        }
        continue
      }
      skip(report, skippedKind(raw['A?'], raw))
    }
  }
  read(list, PAGE_FRAME, 0)
  return { elements, report, paragraphs: typed }
}

function skip(report: CanvaReport, kind: string, count = 1): void {
  report.skipped[kind] = (report.skipped[kind] ?? 0) + count
}

/** Only the formatted text, one field below the other in the middle of the page. */
function fallback(blocks: ReturnType<typeof htmlBlocks>, page: Size, pick: FontPick, names: Names, report: CanvaReport): CanvaPaste {
  report.fallback = true
  const width = Math.round(page.width * 0.7)
  const elements: Element[] = []
  const typed: Paragraph[] = []
  let y = 0
  for (const block of blocks) {
    if (!plain(block.paragraphs)) continue
    const element = textElement({ x: (page.width - width) / 2, y, width, height: block.size * 1.4, rotation: 0 }, block, { scale: 1, dx: 0, dy: 0 }, pick, names)
    elements.push(element)
    typed.push(...(element.paragraphs as Paragraph[]))
    y += element.height + Math.max(8, block.size * 0.6)
    report.texts += 1
  }
  const top = Math.max(0, (page.height - y) / 2)
  return { elements: elements.map((element) => ({ ...element, y: element.y + top })), report, paragraphs: typed }
}

// ---- Lines for "Eingefügt" ------------------------------------------------------------------------------------

type Translate = (key: string, options?: Record<string, unknown>) => string

/** The kinds left out, in the order they are named. */
const SKIPPED_ORDER = ['chart', 'table', 'video', 'audio', 'other'] as const

export function countLine(report: CanvaReport, t: Translate): string {
  const parts = [
    report.texts ? t('canva.texts', { count: report.texts }) : '',
    report.shapes ? t('canva.shapes', { count: report.shapes }) : '',
    report.frames ? t('canva.frames', { count: report.frames }) : '',
  ].filter(Boolean)
  return t('canva.counts', { list: parts.join(', ') })
}

export function skippedLine(report: CanvaReport, t: Translate): string {
  const parts = SKIPPED_ORDER.filter((kind) => report.skipped[kind]).map((kind) => t(`canva.kinds.${kind}`, { count: report.skipped[kind] }))
  return parts.length ? t('canva.skipped', { list: parts.join(', ') }) : ''
}

