/**
 * New elements for the page: a click puts one in the middle of the page, dragging puts it where
 * the pointer lets go (``at`` is its centre then). Sizes follow the page, so a shape is as visible on a poster as on a
 * story.
 */
import { newId, type Element } from '../model'
import { exampleChart, type ChartPreset, type ChartWords } from '../render/chart'
import { qrModules } from '../render/draw'
import type { FrameSpec } from '../render/frames'
import { ICON_INK, ICON_STROKE, ICON_VIEW, type IconNode } from '../render/icons'
import { lineHeight, type LineEnd } from '../render/lines'
import { newTableFields, tableFromTexts, withTable, type TableFields } from '../render/table'
import type { ShapeDef } from '../shapes/library/types'
import { HIGHLIGHT_OPACITY, type Pen } from './pens'

type Size = { width: number; height: number }
type At = { x: number; y: number } | undefined

function placed(element: Record<string, unknown> & { width: number; height: number }, page: Size, at: At): Element {
  const cx = at?.x ?? page.width / 2
  const cy = at?.y ?? page.height / 2
  return { ...element, x: cx - element.width / 2, y: cy - element.height / 2 } as Element
}

function side(page: Size, part = 0.3): number {
  return Math.max(16, Math.min(page.width, page.height) * part)
}

export const INK = '#14141a'
export const SHAPE_FILL = '#84cc16'

export type Basic = 'rect' | 'ellipse' | 'triangle' | 'star' | 'diamond' | 'hexagon' | 'arrow' | 'speech'

const BASIC_HEIGHT: Partial<Record<Basic, number>> = { rect: 0.75, arrow: 0.6, speech: 0.8 }

export function newBasic(kind: Basic, name: string, page: Size, at?: At): Element {
  const s = side(page)
  return placed(
    { id: newId('e'), type: 'shape', name, shape: kind, width: s, height: s * (BASIC_HEIGHT[kind] ?? 1), rotation: 0, opacity: 1, fill: SHAPE_FILL, radius: 0 },
    page,
    at,
  )
}

/** "Linie", and "Pfeil": a line with an arrow at its end. */
export function newLine(arrow: boolean, name: string, page: Size, at?: At): Element {
  return newLineOf({ start: 'none', end: arrow ? 'arrow' : 'none', style: 'solid' }, name, page, at)
}

/** A line of "Linien und Pfeile": its ends, its kind of stroke, rounded caps and a bend; its box holds all of it. */
export function newLineOf(preset: { start: LineEnd; end: LineEnd; style: 'solid' | 'dashed' | 'dotted'; round?: boolean; bend?: number; elbow?: boolean }, name: string, page: Size, at?: At): Element {
  const width = side(page, 0.4)
  const strokeWidth = 3
  const bend = preset.elbow ? 0 : (preset.bend ?? 0)
  return placed(
    {
      id: newId('e'),
      type: 'line',
      name,
      width,
      height: preset.elbow ? Math.round(width * 0.5) : lineHeight(strokeWidth, preset.start, preset.end, bend, width),
      rotation: 0,
      opacity: 1,
      start: preset.start,
      end: preset.end,
      round: preset.round ?? false,
      ...(bend ? { bend } : {}),
      ...(preset.elbow ? { elbow: true } : {}),
      stroke: { color: INK, width: strokeWidth, style: preset.style },
    },
    page,
    at,
  )
}

export function newFrame(name: string, page: Size, at?: At): Element {
  const s = side(page)
  return placed({ id: newId('e'), type: 'frame', name, shape: 'ellipse', width: s, height: s, rotation: 0, opacity: 1 }, page, at)
}

/** A frame of "Rahmen" in its own proportions; ``ratio`` overrides them (letters measured in the browser). */
export function newFrameOf(spec: FrameSpec, name: string, page: Size, at?: At, ratio = spec.ratio): Element {
  const s = side(page, 0.36)
  const width = ratio >= 1 ? s : s * ratio
  const height = ratio >= 1 ? s / ratio : s
  return placed({ id: newId('e'), type: 'frame', name, ...structuredClone(spec.fields), width, height, rotation: 0, opacity: 1 }, page, at)
}

/** A shape of the library in its own proportions, in the look chosen above the library. */
export function newLibrary(key: string, def: ShapeDef, look: string, name: string, page: Size, at?: At): Element {
  const s = side(page)
  const w = def.w ?? def.vw
  const h = def.h ?? def.vh
  const scale = s / Math.max(w, h)
  return placed(
    { id: newId('e'), type: 'shape', name, lib: key, look, width: w * scale, height: h * scale, rotation: 0, opacity: 1, fill: def.fill ?? 'none', ...(def.keep ? { keepRatio: true } : {}) },
    page,
    at,
  )
}

/** An icon of the set, square, with its own copy of its nodes (self-contained documents). */
export function newIcon(name: string, nodes: IconNode, label: string, page: Size, at?: At): Element {
  const s = side(page, 0.2)
  return placed(
    { id: newId('e'), type: 'icon', name: label, icon: name, nodes: structuredClone(nodes), view: ICON_VIEW, color: ICON_INK, strokeWidth: ICON_STROKE, fill: 'none', width: s, height: s, rotation: 0, opacity: 1, keepRatio: true },
    page,
    at,
  )
}

/** A chart of the side part with its example data in the words of the interface. */
export function newChart(preset: ChartPreset, words: ChartWords, label: string, page: Size, at?: At): Element {
  const chart = exampleChart(preset, words)
  const s = side(page, 0.6)
  let width = s
  let height = s * 0.66
  if (preset.kind === 'progressBar') height = Math.max(8, s * 0.07)
  else if (preset.kind === 'progressRing') {
    width = side(page, 0.3)
    height = width
  } else if (preset.kind === 'pie' || preset.kind === 'donut') {
    width = side(page, 0.45)
    height = width * 1.1
  }
  return placed({ id: newId('e'), type: 'chart', name: label, chart, width, height, rotation: 0, opacity: 1 }, page, at)
}

export function newQr(link: string, color: string, name: string, page: Size, at?: At): Element {
  const s = side(page, 0.25)
  return placed({ id: newId('e'), type: 'qr', name, link, color, width: s, height: s, rotation: 0, opacity: 1, keepRatio: true }, page, at)
}

/** A stroke from its points on the page: its box around them, the points as parts of the box; a tap
 * without moving is a dot. */
export function newStroke(points: number[], color: string, width: number, name: string, pen: Pen = 'pen'): Element {
  const xs = points.filter((_, index) => index % 2 === 0)
  const ys = points.filter((_, index) => index % 2 === 1)
  const half = width / 2
  let x0 = Math.min(...xs) - half
  let y0 = Math.min(...ys) - half
  let x1 = Math.max(...xs) + half
  let y1 = Math.max(...ys) + half
  const dot = points.length < 4 || (x1 - x0 <= width + 0.5 && y1 - y0 <= width + 0.5)
  if (dot) {
    x0 = xs[0] - half
    y0 = ys[0] - half
    x1 = xs[0] + half
    y1 = ys[0] + half
  }
  const w = Math.max(1, x1 - x0)
  const h = Math.max(1, y1 - y0)
  const normal = dot ? [0.5, 0.5] : points.map((value, index) => (index % 2 === 0 ? (value - x0) / w : (value - y0) / h))
  const made: Element = { id: newId('e'), type: 'draw', name, x: x0, y: y0, width: w, height: h, rotation: 0, opacity: pen === 'highlighter' ? HIGHLIGHT_OPACITY : 1, points: normal.map((n) => Math.round(n * 10000) / 10000), stroke: { color, width, style: 'solid' } }
  // A stroke of the plain pen stays as before (older strokes have no pen).
  if (pen !== 'pen') made.pen = pen
  return made
}

/** An image of "Meine Bilder" in its own proportions. */
export function newImage(info: { id: string; name: string; width: number; height: number }, name: string, page: Size, at?: At): Element {
  const fit = Math.min((page.width * 0.6) / info.width, (page.height * 0.6) / info.height, 1)
  const scale = fit > 0 ? fit : 1
  return placed({ id: newId('e'), type: 'image', name, image: info.id, width: Math.max(8, info.width * scale), height: Math.max(8, info.height * scale), rotation: 0, opacity: 1, keepRatio: true }, page, at)
}

/** The link of a QR code as nexdesign keeps it: blanks off, "https://" added when missing; whether it
 * is a web address and fits into a code. */
export function qrLink(input: string): { link: string; ok: boolean; tooLong: boolean } {
  let link = input.trim()
  if (!link) return { link, ok: false, tooLong: false }
  if (!/^[a-z][a-z0-9+.-]*:/i.test(link)) link = 'https://' + link
  let ok: boolean
  try {
    const url = new URL(link)
    ok = (url.protocol === 'https:' || url.protocol === 'http:') && !/\s/.test(link) && (url.hostname.includes('.') || url.hostname === 'localhost')
  } catch {
    ok = false
  }
  const tooLong = ok && (link.length > 2900 || qrModules(link) === null)
  return { link, ok: ok && !tooLong, tooLong }
}

/** "Tabelle einfügen": an empty table, 70 % of the page wide, in its middle; or a pasted one. */
export function newTable(rows: number, cols: number, name: string, page: Size, texts?: string[][]): Element | null {
  const width = Math.round(page.width * 0.7)
  const size = Math.max(10, Math.round(Math.min(page.width, page.height) * 0.03))
  const fields: TableFields | null = texts ? tableFromTexts(texts, width, size) : newTableFields(rows, cols, width, size)
  if (!fields) return null
  const made = withTable({ id: newId('e'), type: 'table', name, x: 0, y: 0, width, height: 0, rotation: 0, opacity: 1 }, fields)
  return placed(made, page, undefined)
}
