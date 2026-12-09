/**
 * Text: the model of a text field, how it breaks into lines and how it is drawn, the same on the surface,
 * in previews and in every export.
 *
 * A text field holds paragraphs of runs; each run has its text and only the formatting that differs from the field's
 * own (``style``). Blanks and line breaks stay exactly as typed; a word longer than the field breaks at its edge
 *. The field grows and shrinks in height with its text, its width is the person's. Text is only
 * ever drawn as letters: nothing in it is markup, nothing runs.
 */
import { assetsVersion, fontReady, fontString } from './assets'
import { canvasPaint, cleanPaint, firstColor, isGradient, safeColor, type Box, type Paint } from './paint'

export type TextStyle = {
  font?: string
  size?: number
  bold?: boolean
  italic?: boolean
  underline?: boolean
  strike?: boolean
  color?: Paint
}
/** A run that shows a number of the design instead of what was typed: its page's number, or the number of pages.
 * The run keeps the number as its text (``numberPages`` in ``workbench/ops.ts`` writes it); typing next to it stays
 * ordinary text. */
export type TextField = 'page' | 'count'
/** The colour of letters that keep their place but are not drawn (a text being typed or animated piece by piece). */
export const GHOST = '#00000000'
export type Run = TextStyle & { text: string; field?: TextField }
/** ``list`` makes a paragraph a point of a list, ``numbered`` (with ``list``) counts it ("1.", "2." ...); readers that
 * know only ``list`` draw a point. */
export type Paragraph = { runs: Run[]; list?: boolean; numbered?: boolean }

export type ListKind = 'bullet' | 'number'

export function listKind(paragraph: Paragraph): ListKind | null {
  return paragraph.list ? (paragraph.numbered ? 'number' : 'bullet') : null
}

/** The list fields of a paragraph of this kind, to spread into it. */
export function listFields(kind: ListKind | null): Pick<Paragraph, 'list' | 'numbered'> {
  return kind === 'number' ? { list: true, numbered: true } : kind === 'bullet' ? { list: true } : {}
}

/** The list button goes round: none → points → numbers → none. Mixed paragraphs become points. */
export function nextList(kinds: readonly (ListKind | null)[]): ListKind | null {
  if (kinds.length && kinds.every((kind) => kind === 'bullet')) return 'number'
  if (kinds.length && kinds.every((kind) => kind === 'number')) return null
  return 'bullet'
}

/** The kind all paragraphs share, or null (none, or mixed). */
export function sameList(kinds: readonly (ListKind | null)[]): ListKind | null {
  return kinds.length && kinds.every((kind) => kind === kinds[0]) ? kinds[0] : null
}

/** The mark before each paragraph: "•", a number that counts the numbered ones in a row ("1.", "2." ...), or null. */
export function listMarks(paragraphs: readonly Paragraph[]): (string | null)[] {
  let count = 0
  return paragraphs.map((paragraph) => {
    const kind = listKind(paragraph)
    count = kind === 'number' ? count + 1 : 0
    return kind === 'number' ? `${count}.` : kind === 'bullet' ? '•' : null
  })
}
export type Align = 'left' | 'center' | 'right' | 'justify'
/**
 * The effect of a text field. Lengths are design pixels (a new format scales ``distance``, ``blur``, ``width``,
 * ``radius`` and ``padding``); ``angle`` is the direction of an offset in degrees (0 to the right, 90 down);
 * ``strength`` runs from 0 to 100.
 */
export type TextEffect =
  | { type: 'shadow'; color: string; distance: number; blur: number; angle: number }
  | { type: 'outline'; color: string; width: number }
  | { type: 'box'; color: string; radius: number; padding: number }
  | { type: 'arc'; curve: number }
  /** "Anheben": a soft shadow below, as if the letters lay a little above the page. */
  | { type: 'lift'; strength: number }
  /** "Hohl": only the outline of the letters in their colour. */
  | { type: 'hollow'; width: number }
  /** "Versatz": the outline in the letters' colour over a shifted copy filled with ``color``. */
  | { type: 'splice'; width: number; distance: number; angle: number; color: string }
  /** "Echo": two fading copies behind, shifted. */
  | { type: 'echo'; distance: number; angle: number; color: string }
  /** "Glitch": two copies in ``color`` and ``second``, shifted to both sides. */
  | { type: 'glitch'; distance: number; angle: number; color: string; second: string }
  /** "Neon": a glow in the letters' colour around a lighter core. */
  | { type: 'neon'; strength: number }

export type EffectType = TextEffect['type']
export const EFFECT_TYPES: readonly EffectType[] = ['shadow', 'lift', 'hollow', 'splice', 'outline', 'echo', 'glitch', 'neon', 'box', 'arc']

export type TextFields = {
  paragraphs: Paragraph[]
  style: Required<TextStyle>
  align: Align
  lineHeight: number
  /** In percent of the size: −2 is "−2 %". */
  letterSpacing: number
  effect: TextEffect | null
  /** "Großbuchstaben": shown in capitals, the typed text stays as it is. */
  caps: boolean
}

export const SIZE_MIN = 1
export const SIZE_MAX = 800
export const DEFAULT_FONT = 'Inter'
export const STYLE_KEYS = ['font', 'size', 'bold', 'italic', 'underline', 'strike', 'color'] as const

export function defaultStyle(size: number, bold = false): Required<TextStyle> {
  return { font: DEFAULT_FONT, size, bold, italic: false, underline: false, strike: false, color: '#14141a' }
}

function num(value: unknown, fallback: number, low: number, high: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback
}

function cleanStyle(raw: unknown): TextStyle {
  const style: TextStyle = {}
  if (!raw || typeof raw !== 'object') return style
  const source = raw as Record<string, unknown>
  if (typeof source.font === 'string' && source.font.trim()) style.font = source.font.slice(0, 120)
  if (typeof source.size === 'number' && Number.isFinite(source.size)) style.size = num(source.size, 16, SIZE_MIN, SIZE_MAX)
  for (const key of ['bold', 'italic', 'underline', 'strike'] as const) if (typeof source[key] === 'boolean') style[key] = source[key] as boolean
  if (source.color !== undefined) style.color = cleanPaint(source.color)
  return style
}

/** The fields of a text element, read defensively from a document (a design of another person, a template). */
export function textOf(element: Record<string, unknown>): TextFields {
  const base = cleanStyle(element.style)
  const style: Required<TextStyle> = { ...defaultStyle(32), ...base, color: base.color && base.color !== 'none' ? base.color : '#14141a' }
  const raw = Array.isArray(element.paragraphs) ? element.paragraphs : []
  const paragraphs: Paragraph[] = raw.map((paragraph) => {
    const p = (paragraph ?? {}) as Record<string, unknown>
    const runs = (Array.isArray(p.runs) ? p.runs : [])
      .map((run) => {
        const r = (run ?? {}) as Record<string, unknown>
        const text = typeof r.text === 'string' ? r.text.replace(/[\r\n]/g, '') : ''
        const out: Run = { ...cleanStyle(r), text }
        if (r.field === 'page' || r.field === 'count') out.field = r.field
        return out
      })
      .filter((run) => run.text.length > 0)
    return { runs, ...(p.list === true ? listFields(p.numbered === true ? 'number' : 'bullet') : {}) }
  })
  const effect = cleanEffect(element.effect)
  return {
    paragraphs: paragraphs.length ? paragraphs : [{ runs: [] }],
    style,
    align: (['left', 'center', 'right', 'justify'] as const).includes(element.align as Align) ? (element.align as Align) : 'left',
    lineHeight: num(element.lineHeight, 1.2, 0.5, 5),
    letterSpacing: num(element.letterSpacing, 0, -50, 200),
    effect,
    caps: element.caps === true,
  }
}

/** The text as the field shows it: in capitals with "Großbuchstaben" (ß becomes SS, as the browser does). */
export function shownText(text: string, caps: boolean): string {
  return caps ? text.toUpperCase() : text
}

function angleOf(value: unknown, fallback: number): number {
  const turned = num(value, fallback, -3600, 3600)
  return ((turned % 360) + 360) % 360
}

/** An effect as it may stand in a document: anything unknown is none, every number within its bounds. */
export function cleanEffect(raw: unknown): TextEffect | null {
  if (!raw || typeof raw !== 'object') return null
  const e = raw as Record<string, unknown>
  switch (e.type) {
    case 'shadow':
      return { type: 'shadow', color: safeColor(e.color, '#000000'), distance: num(e.distance, 6, 0, 500), blur: num(e.blur, 8, 0, 500), angle: angleOf(e.angle, 45) }
    case 'outline':
      return { type: 'outline', color: safeColor(e.color, '#ffffff'), width: num(e.width, 3, 0, 200) }
    case 'box':
      return { type: 'box', color: safeColor(e.color, '#fde68a'), radius: num(e.radius, 8, 0, 1000), padding: num(e.padding, 12, 0, 1000) }
    case 'arc':
      return { type: 'arc', curve: num(e.curve, 40, -100, 100) }
    case 'lift':
      return { type: 'lift', strength: num(e.strength, 50, 0, 100) }
    case 'hollow':
      return { type: 'hollow', width: num(e.width, 2, 0.1, 200) }
    case 'splice':
      return { type: 'splice', width: num(e.width, 2, 0.1, 200), distance: num(e.distance, 6, 0, 500), angle: angleOf(e.angle, 45), color: safeColor(e.color, '#fb923c') }
    case 'echo':
      return { type: 'echo', distance: num(e.distance, 6, 0, 500), angle: angleOf(e.angle, 45), color: safeColor(e.color, '#14141a') }
    case 'glitch':
      return { type: 'glitch', distance: num(e.distance, 4, 0, 500), angle: angleOf(e.angle, 0), color: safeColor(e.color, '#00d4ff'), second: safeColor(e.second, '#ff2e88') }
    case 'neon':
      return { type: 'neon', strength: num(e.strength, 50, 0, 100) }
    default:
      return null
  }
}

/** The settings a new effect starts with, sized for the field's text (``size``) and coloured from its colour. */
export function effectDefaults(type: EffectType, size: number, color: string): TextEffect {
  const part = (factor: number, least = 1) => Math.max(least, Math.round(size * factor * 10) / 10)
  switch (type) {
    case 'shadow':
      return { type, color: '#000000', distance: part(0.08), blur: part(0.12), angle: 45 }
    case 'outline':
      return { type, color: '#ffffff', width: 3 }
    case 'box':
      return { type, color: '#fde68a', radius: 8, padding: part(0.3, 2) }
    case 'arc':
      return { type, curve: 40 }
    case 'lift':
      return { type, strength: 50 }
    case 'hollow':
      return { type, width: part(0.03, 0.5) }
    case 'splice':
      return { type, width: part(0.03, 0.5), distance: part(0.07), angle: 45, color: '#fb923c' }
    case 'echo':
      return { type, distance: part(0.06), angle: 45, color }
    case 'glitch':
      return { type, distance: part(0.04), angle: 0, color: '#00d4ff', second: '#ff2e88' }
    case 'neon':
      return { type, strength: 50 }
  }
}

export function plainText(paragraphs: Paragraph[]): string {
  return paragraphs.map((p) => p.runs.map((r) => r.text).join('')).join('\n')
}

/** Empty or only blanks: such a field goes when the person leaves it. */
export function blank(paragraphs: Paragraph[]): boolean {
  return plainText(paragraphs).trim() === ''
}

export function resolved(run: TextStyle, base: Required<TextStyle>): Required<TextStyle> {
  return {
    font: run.font ?? base.font,
    size: run.size ?? base.size,
    bold: run.bold ?? base.bold,
    italic: run.italic ?? base.italic,
    underline: run.underline ?? base.underline,
    strike: run.strike ?? base.strike,
    color: run.color ?? base.color,
  }
}

// ---- Editing the model --------------------------------------------------------------------------------------------

/** A run of a number field as it came back from typing: the first number in it stays the field, what was typed
 * before or after it becomes ordinary text; without a number left it is ordinary text. */
export function splitField(run: Run): Run[] {
  if (!run.field) return [run]
  const found = /^(\D*)(\d+)(.*)$/.exec(run.text)
  const plain = (text: string): Run => {
    const out: Run = { ...run, text }
    delete out.field
    return out
  }
  if (!found) return [plain(run.text)]
  return [plain(found[1]), { ...run, text: found[2] }, plain(found[3])].filter((one) => one.text)
}

/** Merges neighbours with the same formatting, drops empty runs. */
export function normalize(paragraphs: Paragraph[]): Paragraph[] {
  return paragraphs.map((paragraph) => {
    const runs: Run[] = []
    for (const run of paragraph.runs.flatMap(splitField)) {
      if (!run.text) continue
      const last = runs[runs.length - 1]
      if (last && sameStyle(last, run) && last.field === run.field) last.text += run.text
      else runs.push({ ...run })
    }
    return { runs, ...listFields(listKind(paragraph)) }
  })
}

function sameStyle(a: TextStyle, b: TextStyle): boolean {
  return STYLE_KEYS.every((key) => JSON.stringify(a[key]) === JSON.stringify(b[key]))
}

/** Gives the characters from ``start`` to ``end`` (offsets in the text with one "\n" between paragraphs) a change of
 * formatting; ``undefined`` in the change removes the run's own value, so the field's applies again. */
export function styleRange(paragraphs: Paragraph[], start: number, end: number, change: TextStyle): Paragraph[] {
  let offset = 0
  const out = paragraphs.map((paragraph) => {
    const runs: Run[] = []
    for (const run of paragraph.runs) {
      const from = offset
      const to = offset + run.text.length
      offset = to
      const a = Math.max(start, from) - from
      const b = Math.min(end, to) - from
      if (b <= a) {
        runs.push(run)
        continue
      }
      if (a > 0) runs.push({ ...run, text: run.text.slice(0, a) })
      runs.push(applied({ ...run, text: run.text.slice(a, b) }, change))
      if (b < run.text.length) runs.push({ ...run, text: run.text.slice(b) })
    }
    offset += 1
    return { ...paragraph, runs }
  })
  return normalize(out)
}

/** The characters from ``from`` to ``to`` as paragraphs (every paragraph the range touches, cut to it). */
function sliceParagraphs(paragraphs: Paragraph[], from: number, to: number): Paragraph[] {
  const out: Paragraph[] = []
  let offset = 0
  for (const paragraph of paragraphs) {
    const length = paragraph.runs.reduce((sum, run) => sum + run.text.length, 0)
    const end = offset + length
    if (end >= from && offset <= to) {
      const runs: Run[] = []
      let at = offset
      for (const run of paragraph.runs) {
        const a = Math.max(at, from)
        const b = Math.min(at + run.text.length, to)
        if (b > a) runs.push({ ...run, text: run.text.slice(a - at, b - at) })
        at += run.text.length
      }
      out.push({ ...paragraph, runs })
    }
    offset = end + 1
  }
  return out.length ? out : [{ runs: [] }]
}

/**
 * Puts ``inserted`` (with its own formatting) in the place of the characters from ``start`` to ``end``, as pasting
 * formatted text while typing does. ``caret`` is the offset right after the inserted text.
 */
export function spliceParagraphs(paragraphs: Paragraph[], start: number, end: number, inserted: Paragraph[]): { paragraphs: Paragraph[]; caret: number } {
  const total = plainText(paragraphs).length
  const before = sliceParagraphs(paragraphs, 0, Math.max(0, Math.min(start, total)))
  const after = sliceParagraphs(paragraphs, Math.max(0, Math.min(end, total)), total)
  const middle = inserted.length ? inserted : [{ runs: [] }]
  const out: Paragraph[] = before.map((paragraph) => ({ ...paragraph, runs: [...paragraph.runs] }))
  const join = (more: Paragraph[]) => {
    const last = out[out.length - 1]
    last.runs.push(...more[0].runs)
    out.push(...more.slice(1).map((paragraph) => ({ ...paragraph, runs: [...paragraph.runs] })))
  }
  join(middle)
  join(after)
  return { paragraphs: normalize(out), caret: Math.min(start, total) + plainText(middle).length }
}

function applied(run: Run, change: TextStyle): Run {
  const next: Run = { ...run }
  for (const key of STYLE_KEYS) {
    if (!(key in change)) continue
    const value = change[key]
    if (value === undefined) delete next[key]
    else (next as Record<string, unknown>)[key] = value
  }
  return next
}

/** The formatting shared by every run of a range (a value is missing where they differ). */
export function styleAt(paragraphs: Paragraph[], base: Required<TextStyle>, start: number, end: number): TextStyle {
  let offset = 0
  let found: Required<TextStyle> | null = null
  const mixed = new Set<string>()
  for (const paragraph of paragraphs) {
    for (const run of paragraph.runs) {
      const from = offset
      const to = offset + run.text.length
      offset = to
      if (to <= start || from >= end) continue
      const style = resolved(run, base)
      if (!found) found = style
      else for (const key of STYLE_KEYS) if (JSON.stringify(found[key]) !== JSON.stringify(style[key])) mixed.add(key)
    }
    offset += 1
  }
  if (!found) return base
  const out: TextStyle = { ...found }
  for (const key of mixed) delete out[key as keyof TextStyle]
  return out
}

/** A change for the whole field: into the field's own style, out of every run. */
export function styleAll(fields: Pick<TextFields, 'paragraphs' | 'style'>, change: TextStyle): Pick<TextFields, 'paragraphs' | 'style'> {
  const style = { ...fields.style } as Required<TextStyle>
  const clear: TextStyle = {}
  for (const key of STYLE_KEYS) {
    if (!(key in change) || change[key] === undefined) continue
    ;(style as Record<string, unknown>)[key] = change[key]
    ;(clear as Record<string, unknown>)[key] = undefined
  }
  const paragraphs = normalize(fields.paragraphs.map((p) => ({ ...p, runs: p.runs.map((run) => applied(run, clear)) })))
  return { paragraphs, style }
}

/** Every font a text uses (the export waits for them). */
export function fontsOf(fields: Pick<TextFields, 'paragraphs' | 'style'> & { caps?: boolean }): { family: string; bold: boolean; italic: boolean; text: string }[] {
  const seen = new Map<string, { family: string; bold: boolean; italic: boolean; text: string }>()
  for (const paragraph of fields.paragraphs) {
    const runs = paragraph.runs.length ? paragraph.runs : [{ text: '' }]
    for (const run of runs) {
      const style = resolved(run, fields.style)
      const key = `${style.font}|${style.bold}|${style.italic}`
      const entry = seen.get(key) ?? { family: style.font, bold: style.bold, italic: style.italic, text: '' }
      entry.text += fields.caps ? run.text + shownText(run.text, true) : run.text
      seen.set(key, entry)
    }
  }
  return [...seen.values()]
}

// ---- Lines ----------------------------------------------------------------------------------------------------------

type Piece = { text: string; style: Required<TextStyle>; width: number; space: boolean; font: string }
export type Placed = Piece & { x: number }
export type Line = { y: number; height: number; baseline: number; width: number; pieces: Placed[]; bullet: { x: number; style: Required<TextStyle>; font: string; text: string } | null }
export type Layout = { lines: Line[]; height: number; width: number }

let measurer: CanvasRenderingContext2D | null = null
function measuring(): CanvasRenderingContext2D | null {
  if (!measurer && typeof document !== 'undefined') {
    try {
      measurer = document.createElement('canvas').getContext('2d')
    } catch {
      measurer = null
    }
  }
  return measurer
}

const metricCache = new Map<string, { width: number; ascent: number; descent: number }>()
let cacheVersion = -1

function spacingOf(style: Required<TextStyle>, letterSpacing: number): number {
  return (letterSpacing / 100) * style.size
}

function measure(ctx: CanvasRenderingContext2D | null, text: string, style: Required<TextStyle>, font: string, letterSpacing: number) {
  if (cacheVersion !== assetsVersion()) {
    metricCache.clear()
    cacheVersion = assetsVersion()
  }
  const key = `${font}|${letterSpacing}|${text}`
  const hit = metricCache.get(key)
  if (hit) return hit
  let width = text.length * style.size * 0.55
  let ascent = style.size * 0.9
  let descent = style.size * 0.25
  if (ctx) {
    ctx.font = font
    setSpacing(ctx, 0)
    const metrics = ctx.measureText(text)
    width = metrics.width + Array.from(text).length * spacingOf(style, letterSpacing)
    if (metrics.fontBoundingBoxAscent !== undefined) {
      ascent = metrics.fontBoundingBoxAscent
      descent = metrics.fontBoundingBoxDescent
    }
  }
  const found = { width, ascent, descent }
  if (metricCache.size > 20000) metricCache.clear()
  metricCache.set(key, found)
  return found
}

const canSpace = typeof CanvasRenderingContext2D !== 'undefined' && 'letterSpacing' in CanvasRenderingContext2D.prototype

function setSpacing(ctx: CanvasRenderingContext2D, px: number): void {
  if (canSpace) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${px}px`
}

function pieces(paragraph: Paragraph, base: Required<TextStyle>, caps: boolean): { text: string; style: Required<TextStyle> }[] {
  const out: { text: string; style: Required<TextStyle> }[] = []
  for (const run of paragraph.runs) {
    const style = resolved(run, base)
    for (const part of shownText(run.text, caps).match(/\s+|\S+/g) ?? []) out.push({ text: part, style })
  }
  return out
}

/** The lines of a text field at a width: words that do not fit move on, a word wider than the field breaks at
 * its edge, blanks stay as typed. */
export function layout(fields: TextFields, width: number): Layout {
  const ctx = measuring()
  const lines: Line[] = []
  let y = 0
  const marks = listMarks(fields.paragraphs)
  fields.paragraphs.forEach((paragraph, paragraphIndex) => {
    const firstStyle = paragraph.runs.length ? resolved(paragraph.runs[0], fields.style) : fields.style
    const mark = marks[paragraphIndex]
    // Numbers need more room than a point ("10." still fits).
    const indent = mark ? firstStyle.size * (paragraph.numbered ? 1.7 : 1.1) : 0
    const room = Math.max(1, width - indent)
    let current: Placed[] = []
    let x = 0
    const items = pieces(paragraph, fields.style, fields.caps)
    const flush = (last: boolean) => {
      const sizes = current.length ? current : [{ style: firstStyle, font: fontString(firstStyle.font, firstStyle.size, firstStyle.bold, firstStyle.italic) } as Placed]
      let ascent = 0
      let descent = 0
      let biggest = 0
      for (const piece of sizes) {
        const m = measure(ctx, 'Hg', piece.style, piece.font, 0)
        ascent = Math.max(ascent, m.ascent)
        descent = Math.max(descent, m.descent)
        biggest = Math.max(biggest, piece.style.size)
      }
      const height = Math.max(biggest * fields.lineHeight, 1)
      const baseline = y + (height - (ascent + descent)) / 2 + ascent
      // Blanks at the end of a line hang over its edge and do not count for the alignment.
      let end = current.length
      while (end > 0 && current[end - 1].space) end--
      const used = end ? current[end - 1].x + current[end - 1].width : 0
      let shift = indent
      if (fields.align === 'center') shift += (room - used) / 2
      else if (fields.align === 'right') shift += room - used
      else if (fields.align === 'justify' && !last) {
        const gaps = current.slice(0, end).filter((piece) => piece.space)
        if (gaps.length && used < room) {
          const extra = (room - used) / gaps.length
          let added = 0
          for (const piece of current) {
            piece.x += added
            if (piece.space && current.indexOf(piece) < end) {
              piece.width += extra
              added += extra
            }
          }
        }
      }
      for (const piece of current) piece.x += shift
      const bulletStyle = firstStyle
      lines.push({
        y,
        height,
        baseline,
        width: used,
        pieces: current,
        bullet: mark && isFirstLine ? { x: shift - indent, style: bulletStyle, font: fontString(bulletStyle.font, bulletStyle.size, bulletStyle.bold, false), text: mark } : null,
      })
      isFirstLine = false
      y += height
      current = []
      x = 0
    }
    let isFirstLine = true
    for (const item of items) {
      const font = fontString(item.style.font, item.style.size, item.style.bold, item.style.italic)
      const space = /^\s+$/.test(item.text)
      const m = measure(ctx, item.text, item.style, font, fields.letterSpacing)
      if (space || x + m.width <= room + 0.01 || (x === 0 && m.width <= room)) {
        current.push({ text: item.text, style: item.style, width: m.width, space, font, x })
        x += m.width
        continue
      }
      if (m.width > room) {
        // A word wider than the field: letter by letter, broken where the field ends.
        let chunk = ''
        for (const letter of Array.from(item.text)) {
          const w = measure(ctx, chunk + letter, item.style, font, fields.letterSpacing).width
          if (x + w > room && (chunk || x > 0)) {
            if (chunk) current.push({ text: chunk, style: item.style, width: measure(ctx, chunk, item.style, font, fields.letterSpacing).width, space: false, font, x })
            flush(false)
            chunk = letter
          } else chunk += letter
        }
        if (chunk) {
          const w = measure(ctx, chunk, item.style, font, fields.letterSpacing).width
          current.push({ text: chunk, style: item.style, width: w, space: false, font, x })
          x += w
        }
        continue
      }
      flush(false)
      current.push({ text: item.text, style: item.style, width: m.width, space: false, font, x: 0 })
      x = m.width
    }
    flush(true)
  })
  return { lines, height: y, width }
}

/** The height a text field needs at its width, for the arc its bent height. */
export function textHeight(fields: TextFields, width: number): number {
  if (fields.effect?.type === 'arc') return arcGeometry(fields, width).height
  return Math.max(1, layout(fields, width).height)
}

// ---- Drawing --------------------------------------------------------------------------------------------------------

/** Whether every font of the field is there (the field is left out until then). */
export function textReady(fields: TextFields): boolean {
  let ok = true
  for (const one of fontsOf(fields)) if (!fontReady(one.family, one.bold, one.italic, one.text)) ok = false
  return ok
}

function decorate(ctx: CanvasRenderingContext2D, piece: Placed, baseline: number, x: number): void {
  const thick = Math.max(1, piece.style.size / 15)
  if (piece.style.underline) ctx.fillRect(x, baseline + piece.style.size * 0.12, piece.width, thick)
  if (piece.style.strike) ctx.fillRect(x, baseline - piece.style.size * 0.3, piece.width, thick)
}

/** How one pass draws the letters: shifted, in one colour instead of their own, as an outline, fainter. */
type Pass = { dx?: number; dy?: number; paint?: string; stroke?: { width: number; color?: string }; alpha?: number }

/** The offset of an effect in its direction (0° to the right, 90° down). */
export function effectOffset(distance: number, angle: number): { dx: number; dy: number } {
  const rad = (angle * Math.PI) / 180
  return { dx: Math.round(distance * Math.cos(rad) * 1000) / 1000, dy: Math.round(distance * Math.sin(rad) * 1000) / 1000 }
}

/** A colour moved towards white by ``amount`` (0 to 1): the core of neon letters. */
export function lighter(color: string, amount: number): string {
  const hex = safeColor(color, '#ffffff').slice(1)
  const full = hex.length === 3 ? hex.replace(/./g, (c) => c + c) : hex.slice(0, 6)
  const value = parseInt(full, 16)
  const mix = (shift: number) => Math.round(((value >> shift) & 255) + (255 - ((value >> shift) & 255)) * amount)
  return '#' + [16, 8, 0].map((shift) => mix(shift).toString(16).padStart(2, '0')).join('')
}

/** Canvas shadows are measured in the pixels of the screen, not of the design: they follow the canvas's scale. */
function screenScale(ctx: CanvasRenderingContext2D): number {
  const matrix = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null
  return matrix ? Math.hypot(matrix.a, matrix.b) || 1 : 1
}

function biggestSize(fields: TextFields): number {
  let size = fields.style.size
  for (const paragraph of fields.paragraphs) for (const run of paragraph.runs) if (run.size) size = Math.max(size, run.size)
  return size
}

function paintPass(ctx: CanvasRenderingContext2D, lines: Line[], fields: TextFields, box: Box, pass: Pass): void {
  const dx = pass.dx ?? 0
  const dy = pass.dy ?? 0
  ctx.save()
  if (pass.alpha !== undefined) ctx.globalAlpha *= pass.alpha
  const paintOf = (color: Paint) => (pass.paint ? pass.paint : canvasPaint(ctx, color, box))
  for (const line of lines) {
    const firstLetter = line.pieces.find((piece) => !piece.space)
    if (line.bullet && firstLetter?.style.color !== GHOST) {
      ctx.font = line.bullet.font
      setSpacing(ctx, 0)
      const paint = paintOf(line.bullet.style.color) ?? '#14141a'
      if (pass.stroke) strokeAt(ctx, line.bullet.text, line.bullet.x + dx, line.baseline + dy, { color: pass.stroke.color ?? paint, width: pass.stroke.width / 2 })
      else {
        ctx.fillStyle = paint
        ctx.fillText(line.bullet.text, line.bullet.x + dx, line.baseline + dy)
      }
    }
    for (const piece of line.pieces) {
      if (piece.style.color === GHOST) continue
      if (piece.space && !piece.style.underline && !piece.style.strike) continue
      ctx.font = piece.font
      setSpacing(ctx, spacingOf(piece.style, fields.letterSpacing))
      const paint = paintOf(piece.style.color)
      if (pass.stroke) {
        if (!paint && !pass.stroke.color) continue
        if (!piece.space) strokeAt(ctx, piece.text, piece.x + dx, line.baseline + dy, { color: pass.stroke.color ?? paint!, width: pass.stroke.width / 2 })
        continue
      }
      if (!paint) continue
      ctx.fillStyle = paint
      if (!piece.space) fillLetters(ctx, { ...piece, x: piece.x + dx }, line.baseline + dy, fields.letterSpacing)
      decorate(ctx, piece, line.baseline + dy, piece.x + dx)
    }
  }
  ctx.restore()
}

/** Draws a text field into its box (0, 0, width, height) with its effect. */
export function drawText(ctx: CanvasRenderingContext2D, fields: TextFields, width: number, height: number): void {
  const effect = fields.effect
  const box: Box = { x: 0, y: 0, width, height }
  if (effect?.type === 'box') {
    ctx.save()
    ctx.fillStyle = effect.color
    ctx.beginPath()
    const p = effect.padding
    roundRect(ctx, -p, -p, width + 2 * p, height + 2 * p, effect.radius)
    ctx.fill()
    ctx.restore()
  }
  if (effect?.type === 'arc') {
    drawArc(ctx, fields, width, height)
    return
  }
  const { lines } = layout(fields, width)
  const run = (pass: Pass = {}) => paintPass(ctx, lines, fields, box, pass)
  const scale = screenScale(ctx)
  const size = biggestSize(fields)
  ctx.save()
  ctx.textBaseline = 'alphabetic'
  switch (effect?.type) {
    case 'shadow': {
      const { dx, dy } = effectOffset(effect.distance, effect.angle)
      ctx.shadowColor = effect.color
      ctx.shadowBlur = effect.blur * scale
      ctx.shadowOffsetX = dx * scale
      ctx.shadowOffsetY = dy * scale
      run()
      break
    }
    case 'outline':
      if (effect.width > 0) run({ stroke: { width: effect.width * 2, color: effect.color } })
      run()
      break
    case 'lift': {
      const part = effect.strength / 100
      ctx.shadowColor = `rgba(0, 0, 0, ${(0.12 + part * 0.43).toFixed(3)})`
      ctx.shadowBlur = size * (0.06 + part * 0.3) * scale
      ctx.shadowOffsetX = 0
      ctx.shadowOffsetY = size * (0.015 + part * 0.05) * scale
      run()
      break
    }
    case 'hollow':
      run({ stroke: { width: effect.width } })
      break
    case 'splice': {
      const { dx, dy } = effectOffset(effect.distance, effect.angle)
      run({ dx, dy, paint: effect.color })
      run({ stroke: { width: effect.width } })
      break
    }
    case 'echo': {
      const { dx, dy } = effectOffset(effect.distance, effect.angle)
      run({ dx: dx * 2, dy: dy * 2, paint: effect.color, alpha: 0.22 })
      run({ dx, dy, paint: effect.color, alpha: 0.48 })
      run()
      break
    }
    case 'glitch': {
      const { dx, dy } = effectOffset(effect.distance, effect.angle)
      run({ dx: -dx, dy: -dy, paint: effect.color })
      run({ dx, dy, paint: effect.second })
      run()
      break
    }
    case 'neon': {
      const part = effect.strength / 100
      const glow = firstColor(fields.style.color)
      ctx.shadowColor = glow
      ctx.shadowOffsetX = 0
      ctx.shadowOffsetY = 0
      ctx.shadowBlur = size * (0.12 + part * 0.5) * scale
      run({ paint: glow })
      ctx.shadowBlur = size * (0.04 + part * 0.14) * scale
      run({ paint: glow })
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
      run({ paint: lighter(glow, 0.55 + part * 0.25) })
      break
    }
    default:
      run()
  }
  ctx.restore()
}

function strokeAt(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, effect: { color: string | CanvasGradient; width: number }): void {
  ctx.strokeStyle = effect.color
  ctx.lineWidth = effect.width * 2
  ctx.lineJoin = 'round'
  ctx.miterLimit = 2
  ctx.strokeText(text, x, y)
}

function fillLetters(ctx: CanvasRenderingContext2D, piece: Placed, baseline: number, letterSpacing: number): void {
  if (canSpace || !letterSpacing) {
    ctx.fillText(piece.text, piece.x, baseline)
    return
  }
  // Browsers without letter spacing on a canvas: letter by letter.
  let x = piece.x
  const extra = spacingOf(piece.style, letterSpacing)
  for (const letter of Array.from(piece.text)) {
    ctx.fillText(letter, x, baseline)
    x += ctx.measureText(letter).width + extra
  }
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2))
  ctx.moveTo(x + radius, y)
  ctx.lineTo(x + w - radius, y)
  ctx.arcTo(x + w, y, x + w, y + radius, radius)
  ctx.lineTo(x + w, y + h - radius)
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius)
  ctx.lineTo(x + radius, y + h)
  ctx.arcTo(x, y + h, x, y + h - radius, radius)
  ctx.lineTo(x, y + radius)
  ctx.arcTo(x, y, x + radius, y, radius)
  ctx.closePath()
}

// ---- Bent text (the curve from −100 to 100, minus bends downwards) ----------------------------------------------------

type ArcLetter = { letter: string; style: Required<TextStyle>; font: string; width: number }

function arcGeometry(fields: TextFields, width: number) {
  const ctx = measuring()
  const letters: ArcLetter[] = []
  fields.paragraphs.forEach((paragraph, index) => {
    if (index > 0) letters.push({ letter: ' ', style: fields.style, font: fontString(fields.style.font, fields.style.size, fields.style.bold, fields.style.italic), width: 0 })
    for (const run of paragraph.runs) {
      const style = resolved(run, fields.style)
      const font = fontString(style.font, style.size, style.bold, style.italic)
      for (const letter of Array.from(shownText(run.text, fields.caps))) letters.push({ letter, style, font, width: 0 })
    }
  })
  let total = 0
  let biggest = fields.style.size
  for (const one of letters) {
    one.width = measure(ctx, one.letter, one.style, one.font, fields.letterSpacing).width
    total += one.width
    biggest = Math.max(biggest, one.style.size)
  }
  const curve = fields.effect?.type === 'arc' ? fields.effect.curve : 0
  const span = (Math.abs(curve) / 100) * Math.PI * 1.5
  const lineHeight = biggest * Math.max(1, fields.lineHeight)
  if (span < 0.01 || total === 0) return { letters, total, radius: Infinity, span: 0, height: lineHeight, biggest, curve }
  const radius = total / span
  const chord = 2 * radius * Math.sin(Math.min(span, Math.PI) / 2)
  const sag = radius * (1 - Math.cos(Math.min(span, Math.PI * 2) / 2))
  const height = Math.max(lineHeight, sag + lineHeight, span > Math.PI ? radius * 2 + lineHeight : 0)
  void chord
  void width
  return { letters, total, radius, span, height, biggest, curve }
}

function drawArc(ctx: CanvasRenderingContext2D, fields: TextFields, width: number, height: number): void {
  const geometry = arcGeometry(fields, width)
  const box: Box = { x: 0, y: 0, width, height }
  ctx.save()
  ctx.textBaseline = 'alphabetic'
  const effect = fields.effect
  if (geometry.radius === Infinity) {
    let x = (width - geometry.total) / 2
    const baseline = height / 2 + geometry.biggest * 0.35
    for (const one of geometry.letters) {
      ctx.font = one.font
      ctx.fillStyle = canvasPaint(ctx, one.style.color, box) ?? '#14141a'
      ctx.fillText(one.letter, x, baseline)
      x += one.width
    }
    ctx.restore()
    return
  }
  const up = geometry.curve > 0
  const r = geometry.radius
  const cx = width / 2
  // Bent up: the circle's centre lies below the letters; bent down: above them.
  const top = geometry.biggest * 0.85
  const cy = up ? top + r : height - geometry.biggest * 0.3 - r
  let angle = -geometry.span / 2
  for (const one of geometry.letters) {
    const mid = angle + one.width / r / 2
    const px = cx + r * Math.sin(mid)
    const py = up ? cy - r * Math.cos(mid) : cy + r * Math.cos(mid)
    const turn = up ? mid : -mid
    ctx.save()
    ctx.translate(px, py)
    ctx.rotate(turn)
    ctx.font = one.font
    setSpacing(ctx, 0)
    const cos = Math.cos(-turn)
    const sin = Math.sin(-turn)
    const into = (x: number, y: number): [number, number] => [(x - px) * cos - (y - py) * sin, (x - px) * sin + (y - py) * cos]
    if (effect?.type === 'outline') strokeAt(ctx, one.letter, -one.width / 2, 0, effect)
    ctx.fillStyle = canvasPaint(ctx, one.style.color, box, into) ?? '#14141a'
    ctx.fillText(one.letter, -one.width / 2, 0)
    ctx.restore()
    angle += one.width / r
  }
  ctx.restore()
}

/** For a field filled with a gradient, the colours of the gradient's ends (PPTX takes the first). */
export function hasGradient(fields: TextFields): boolean {
  return isGradient(fields.style.color) || fields.paragraphs.some((p) => p.runs.some((r) => isGradient(r.color)))
}

/** The effect as CSS for the field being typed into (the editor shows the letters itself): close, not exact. */
export function cssEffect(effect: TextEffect | null, color: Paint, size: number): { textShadow?: string; WebkitTextStroke?: string } {
  const glow = firstColor(color)
  if (!effect) return {}
  switch (effect.type) {
    case 'shadow': {
      const { dx, dy } = effectOffset(effect.distance, effect.angle)
      return { textShadow: `${dx}px ${dy}px ${effect.blur}px ${effect.color}` }
    }
    case 'outline':
      return effect.width > 0 ? { WebkitTextStroke: `${effect.width}px ${effect.color}` } : {}
    case 'lift': {
      const part = effect.strength / 100
      return { textShadow: `0 ${size * (0.015 + part * 0.05)}px ${size * (0.06 + part * 0.3)}px rgba(0, 0, 0, ${(0.12 + part * 0.43).toFixed(3)})` }
    }
    case 'hollow':
      return { WebkitTextStroke: `${effect.width}px ${glow}` }
    case 'splice': {
      const { dx, dy } = effectOffset(effect.distance, effect.angle)
      return { textShadow: `${dx}px ${dy}px 0 ${effect.color}`, WebkitTextStroke: `${effect.width}px ${glow}` }
    }
    case 'echo': {
      const { dx, dy } = effectOffset(effect.distance, effect.angle)
      return { textShadow: `${dx}px ${dy}px 0 ${effect.color}7a, ${dx * 2}px ${dy * 2}px 0 ${effect.color}38` }
    }
    case 'glitch': {
      const { dx, dy } = effectOffset(effect.distance, effect.angle)
      return { textShadow: `${-dx}px ${-dy}px 0 ${effect.color}, ${dx}px ${dy}px 0 ${effect.second}` }
    }
    case 'neon': {
      const part = effect.strength / 100
      return { textShadow: `0 0 ${size * (0.04 + part * 0.14)}px ${glow}, 0 0 ${size * (0.12 + part * 0.5)}px ${glow}` }
    }
    default:
      return {}
  }
}
