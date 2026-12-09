/**
 * The side part "Elemente": its sections in their order and what each tile puts on the page. Pure data, so the panel
 * and the tests share it. Icons and charts bring their own data (``iconData.ts``, ``render/chart.ts``).
 */
import { CHART_PRESETS } from '../render/chart'
import type { LineEnd } from '../render/lines'
import type { Look } from '../shapes/library/looks'
import { LIBRARY_COUNT } from '../shapes/registry'
import { GRIDS } from './grids'
import { ICON_COUNT, ICON_FEATURED } from './iconData'
import type { Basic } from './make'

export type LinePreset = {
  id: string
  start: LineEnd
  end: LineEnd
  style: 'solid' | 'dashed' | 'dotted'
  round?: boolean
  bend?: number
  /** A "Knicklinie" with one right-angle bend. */
  elbow?: boolean
  words: string[]
}

/** The ready lines of "Linien und Pfeile". */
export const LINE_PRESETS: LinePreset[] = [
  { id: 'plain', start: 'none', end: 'none', style: 'solid', words: ['linie', 'line', 'strich'] },
  { id: 'dashed', start: 'none', end: 'none', style: 'dashed', words: ['gestrichelt', 'dashed', 'linie', 'line'] },
  { id: 'dotted', start: 'none', end: 'none', style: 'dotted', round: true, words: ['gepunktet', 'dotted', 'punkte', 'dots', 'linie', 'line'] },
  { id: 'arrow', start: 'none', end: 'arrow', style: 'solid', words: ['pfeil', 'arrow'] },
  { id: 'double', start: 'arrow', end: 'arrow', style: 'solid', words: ['doppelpfeil', 'double arrow', 'pfeil', 'arrow'] },
  { id: 'open', start: 'none', end: 'open', style: 'solid', round: true, words: ['offener pfeil', 'open arrow', 'pfeil', 'arrow'] },
  { id: 'dashedArrow', start: 'none', end: 'arrow', style: 'dashed', words: ['gestrichelt', 'dashed', 'pfeil', 'arrow'] },
  { id: 'curve', start: 'none', end: 'arrow', style: 'solid', round: true, bend: 0.18, words: ['bogen', 'kurve', 'curve', 'curved', 'pfeil', 'arrow'] },
  { id: 'elbow', start: 'none', end: 'arrow', style: 'solid', elbow: true, words: ['knick', 'knicklinie', 'winkel', 'elbow', 'connector', 'verbinder', 'pfeil', 'arrow'] },
  { id: 'dots', start: 'circle', end: 'circle', style: 'solid', words: ['punkte', 'kreise', 'circles', 'dots', 'verbinder', 'connector'] },
  { id: 'ringArrow', start: 'ring', end: 'arrow', style: 'solid', words: ['kreis', 'ring', 'pfeil', 'arrow', 'verbinder', 'connector'] },
  { id: 'bars', start: 'bar', end: 'bar', style: 'solid', words: ['maß', 'maßlinie', 'dimension', 'balken', 'bar'] },
  { id: 'diamonds', start: 'diamond', end: 'diamond', style: 'solid', words: ['raute', 'diamond', 'linie', 'line'] },
  { id: 'squares', start: 'square', end: 'square', style: 'solid', words: ['quadrat', 'square', 'linie', 'line', 'verbinder', 'connector'] },
  { id: 'rings', start: 'ring', end: 'ring', style: 'solid', words: ['ring', 'kreis', 'circle', 'linie', 'line', 'verbinder', 'connector'] },
  { id: 'dotArrow', start: 'circle', end: 'arrow', style: 'solid', words: ['punkt', 'dot', 'pfeil', 'arrow', 'verbinder', 'connector'] },
  { id: 'barArrow', start: 'bar', end: 'triangle', style: 'solid', words: ['strich', 'bar', 'pfeil', 'arrow'] },
  { id: 'dottedArrow', start: 'none', end: 'open', style: 'dotted', round: true, words: ['gepunktet', 'dotted', 'pfeil', 'arrow'] },
  { id: 'dashedDouble', start: 'arrow', end: 'arrow', style: 'dashed', words: ['gestrichelt', 'dashed', 'doppelpfeil', 'double arrow'] },
  { id: 'openDouble', start: 'open', end: 'open', style: 'solid', round: true, words: ['offen', 'open', 'doppelpfeil', 'double arrow'] },
  { id: 'curveDouble', start: 'arrow', end: 'arrow', style: 'solid', round: true, bend: 0.2, words: ['bogen', 'curve', 'doppelpfeil', 'double arrow'] },
  { id: 'curveLine', start: 'none', end: 'none', style: 'solid', round: true, bend: 0.22, words: ['bogen', 'kurve', 'curve', 'linie', 'line'] },
]

/** What a tile of "Elemente" puts on the page. ``line`` with ``arrow`` alone is the older form (dragged tiles). */
export type ShapeChoice =
  | { kind: 'basic'; shape: Basic }
  | { kind: 'line'; arrow: boolean; preset?: string }
  | { kind: 'frame'; frame?: string }
  | { kind: 'grid'; layout: string }
  | { kind: 'qr' }
  | { kind: 'library'; key: string; look: Look }
  | { kind: 'icon'; icon: string }
  | { kind: 'chart'; preset: string }
  | { kind: 'gallery'; id: string }

/** The sections built into "Elemente" and their places between the sections that register themselves (``gallery.ts``:
 * shapes 10, frames 20, graphics 30). ``library`` is the plan library with its looks. */
export const BUILTIN_ORDER = { icons: 40, grids: 50, charts: 60, library: 70, qr: 80 } as const
export type SectionId = keyof typeof BUILTIN_ORDER

/** The tiles a built-in section shows first in the overview, so its row shows what the section holds. */
export const FEATURED: Partial<Record<SectionId, string[]>> = {
  grids: ['twoCols', 'bigLeft', 'twoByTwo', 'mosaic'],
  icons: ICON_FEATURED,
  charts: ['grouped', 'lines', 'donut', 'progressRing'],
}

/** The tiles of the built-in sections (the number in the search field adds those of the registered ones). */
export const BUILTIN_COUNT = GRIDS.length + LIBRARY_COUNT + 1 + ICON_COUNT + CHART_PRESETS.length

/** Whether a tile answers a search: by its name on the screen or one of its words (German and English). */
export function tileMatches(needle: string, label: string, words: readonly string[]): boolean {
  if (!needle) return true
  return label.toLocaleLowerCase().includes(needle) || words.some((word) => word.includes(needle))
}
