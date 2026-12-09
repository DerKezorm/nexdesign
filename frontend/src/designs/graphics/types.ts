/**
 * The data of "Elemente › Grafiken": a graphic is a list of filled paths in its own box, each with its colour (alpha
 * included) and, where its SVG asks for it, the even-odd rule. On a page it becomes a shape with ``shape: 'path'``,
 * ``path``/``fill`` of its first path and every path in ``paths`` (``render/draw.ts``), and keeps where it came from in
 * ``graphic`` (``GraphicRef``), so its colours can be changed one by one and a generated one can be made anew.
 */
import type { Gradient } from '../render/paint'

export type Named = { de: string; en: string }

export type GraphicPath = { d: string; fill: string; rule?: 'evenodd' }

export type GraphicData = { view: [number, number]; paths: GraphicPath[] }

/** Where a graphic on a page came from: its set and id; a generated one also its seed and its colours in order. */
export type GraphicRef = { set: string; id: string; seed?: number; colors?: string[] }

/** A graphic nexdesign draws itself: from a seed (``seeded`` ones can be made anew) and its colours. */
export type OwnItem = {
  id: string
  name: Named
  words: string[]
  colors: string[]
  make?: (seed: number, colors: string[]) => GraphicData
  /** A gradient into transparency instead of paths: its outline, its paint and its width / height. */
  gradient?: (colors: string[]) => { shape: 'rect' | 'ellipse'; fill: Gradient; ratio: number }
  seeded?: boolean
  /** How large it starts, as part of the page's shorter side (or of its width for ``wide`` ones). */
  size?: number
  /** Long and flat (waves, dividers, underlines): starts as wide as most of the page. */
  wide?: boolean
  /** May be stretched freely (patterns, waves, gradients); the others keep their proportions. */
  stretch?: boolean
}

export type OwnGroup = { id: string; name: Named; items: OwnItem[] }

/** A graphic of a freely licensed set, as ``scripts/graphic-sets.py`` writes it. */
export type SetGraphic = { id: string; de: string; en: string; words: string[]; view: [number, number]; paths: [string, string, 1?][] }
