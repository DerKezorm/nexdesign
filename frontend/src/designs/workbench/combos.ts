/**
 * "Schriftkombinationen" in the side part "Text": ready groups of two or three text fields in fonts of the catalogue,
 * nexdesign's own. A combination is laid out on a frame 600 units wide; on a page it grows or shrinks to fit (most of
 * the page's width, never higher than most of its height) and lands in the middle as loose texts chosen together.
 * The words come from the language files (`combos.texts.<id>.<n>`), so a German page gets German ones.
 */
import { newId, type Element } from '../model'
import { cleanEffect, fontsOf, layout, textOf, type Align } from '../render/text'
import { fitText } from './ops'

export type ComboPart = {
  font: string
  /** Size in units of the 600-wide frame. */
  size: number
  bold?: boolean
  italic?: boolean
  color: string
  /** Letter spacing in percent of the size. */
  spacing?: number
  line?: number
  align?: Align
  caps?: boolean
  /** Lengths in units, as the effect has them. */
  effect?: Record<string, unknown>
  /** Space above, in units. */
  gap?: number
  /** Width as a part of the frame (1 is the whole). */
  width?: number
}
export type Combo = { id: string; parts: ComboPart[] }

export const COMBO_FRAME = 600

export const COMBOS: Combo[] = [
  {
    id: 'summer',
    parts: [
      { font: 'Bebas Neue', size: 132, color: '#f97316', spacing: 4, line: 1 },
      { font: 'Montserrat', size: 24, bold: true, color: '#14141a', spacing: 18, caps: true, gap: 4 },
    ],
  },
  {
    id: 'sale',
    parts: [
      { font: 'Inter', size: 20, bold: true, color: '#14141a', spacing: 30, caps: true },
      { font: 'Anton', size: 150, color: '#e11d48', spacing: 2, line: 1, effect: { type: 'splice', width: 2.5, distance: 7, angle: 45, color: '#fde047' }, gap: 6 },
      { font: 'Anton', size: 84, color: '#14141a', line: 1, effect: { type: 'hollow', width: 3 }, gap: 6 },
    ],
  },
  {
    id: 'quote',
    parts: [
      { font: 'Playfair Display', size: 42, italic: true, color: '#14141a', line: 1.25, width: 0.9 },
      { font: 'Inter', size: 18, color: '#52525b', spacing: 20, caps: true, gap: 22 },
    ],
  },
  {
    id: 'invite',
    parts: [
      { font: 'Great Vibes', size: 76, color: '#b45309', line: 1.1 },
      { font: 'Cinzel', size: 24, bold: true, color: '#14141a', spacing: 14, gap: 10 },
      { font: 'Lora', size: 20, italic: true, color: '#52525b', gap: 12 },
    ],
  },
  {
    id: 'kicker',
    parts: [
      { font: 'Inter', size: 18, bold: true, color: '#4d7c0f', spacing: 28, caps: true },
      { font: 'DM Serif Display', size: 62, color: '#14141a', line: 1.08, gap: 10, width: 0.95 },
    ],
  },
  {
    id: 'night',
    parts: [
      { font: 'Righteous', size: 80, color: '#d946ef', spacing: 2, line: 1, effect: { type: 'neon', strength: 55 } },
      { font: 'Pacifico', size: 40, color: '#06b6d4', effect: { type: 'neon', strength: 30 }, gap: 10 },
    ],
  },
  {
    id: 'retro',
    parts: [
      { font: 'Bungee', size: 104, color: '#7c3aed', line: 1, effect: { type: 'echo', distance: 6, angle: 45, color: '#f472b6' } },
      { font: 'Space Mono', size: 24, bold: true, color: '#14141a', spacing: 6, gap: 18 },
    ],
  },
  {
    id: 'wedding',
    parts: [
      { font: 'Sacramento', size: 96, color: '#14141a', line: 1.05 },
      { font: 'Cormorant Garamond', size: 26, bold: true, color: '#14141a', spacing: 40, caps: true, gap: 6 },
      { font: 'Cormorant Garamond', size: 24, color: '#78716c', spacing: 10, gap: 10 },
    ],
  },
  {
    id: 'workshop',
    parts: [
      { font: 'Fraunces', size: 84, bold: true, color: '#14141a', line: 1 },
      { font: 'Fraunces', size: 32, italic: true, color: '#3f6212', gap: 6 },
      { font: 'Work Sans', size: 20, bold: true, color: '#14141a', effect: { type: 'box', color: '#d9f99d', radius: 6, padding: 8 }, gap: 26, width: 0.62 },
    ],
  },
  {
    id: 'menu',
    parts: [
      { font: 'Caveat', size: 86, bold: true, color: '#7c2d12', line: 1 },
      { font: 'Nunito', size: 26, color: '#14141a', spacing: 4, gap: 8 },
    ],
  },
  {
    id: 'tech',
    parts: [
      { font: 'IBM Plex Mono', size: 20, color: '#4d7c0f', spacing: 10 },
      { font: 'Space Grotesk', size: 88, bold: true, color: '#14141a', spacing: -3, line: 1, gap: 4 },
      { font: 'IBM Plex Mono', size: 22, color: '#52525b', gap: 10 },
    ],
  },
  {
    id: 'games',
    parts: [
      { font: 'Unbounded', size: 70, bold: true, color: '#14141a', line: 1.05, effect: { type: 'glitch', distance: 4, angle: 0, color: '#00d4ff', second: '#ff2e88' } },
      { font: 'Outfit', size: 26, color: '#14141a', spacing: 12, caps: true, gap: 16 },
    ],
  },
  {
    id: 'magazine',
    parts: [
      { font: 'Abril Fatface', size: 64, color: '#14141a', line: 1.08, width: 0.95 },
      { font: 'Lora', size: 26, italic: true, color: '#57534e', gap: 14 },
    ],
  },
  {
    id: 'moving',
    parts: [
      { font: 'League Spartan', size: 92, bold: true, color: '#0f766e', line: 0.95 },
      { font: 'League Spartan', size: 24, color: '#14141a', gap: 14, width: 0.8 },
    ],
  },
  {
    id: 'thanks',
    parts: [
      { font: 'Pacifico', size: 112, color: '#ec4899', line: 1.1, effect: { type: 'lift', strength: 55 } },
      { font: 'Poppins', size: 24, color: '#14141a', gap: 4 },
    ],
  },
  {
    id: 'run',
    parts: [
      { font: 'Anton', size: 124, italic: true, color: '#14141a', line: 1, effect: { type: 'shadow', color: '#a3e635', distance: 8, blur: 0, angle: 45 } },
      { font: 'Barlow Condensed', size: 30, bold: true, color: '#14141a', spacing: 6, caps: true, gap: 10 },
    ],
  },
  {
    id: 'birthday',
    parts: [
      { font: 'Shrikhand', size: 84, color: '#f97316', line: 1.05, effect: { type: 'splice', width: 2, distance: 6, angle: 45, color: '#fde68a' } },
      { font: 'Fredoka', size: 30, bold: true, color: '#14141a', gap: 10 },
    ],
  },
  {
    id: 'gala',
    parts: [
      { font: 'Bodoni Moda', size: 80, italic: true, color: '#14141a', line: 1.05 },
      { font: 'Bodoni Moda', size: 20, bold: true, color: '#a16207', spacing: 45, caps: true, gap: 12 },
    ],
  },
  {
    id: 'hello',
    parts: [
      { font: 'Syne', size: 138, bold: true, color: '#14141a', line: 1, effect: { type: 'hollow', width: 2.5 } },
      { font: 'Syne', size: 28, bold: true, color: '#4d7c0f', gap: 2 },
    ],
  },
  {
    id: 'notice',
    parts: [
      { font: 'Space Mono', size: 34, bold: true, color: '#14141a', effect: { type: 'box', color: '#fde68a', radius: 4, padding: 10 }, width: 0.8 },
      { font: 'Space Mono', size: 22, color: '#14141a', line: 1.4, gap: 26, width: 0.9 },
    ],
  },
]

/** Every font a combination needs, with the letters of its words (the tiles and inserting wait for them). */
export function comboFonts(combo: Combo, words: string[]): { family: string; bold: boolean; italic: boolean; text: string }[] {
  return combo.parts.flatMap((part, index) =>
    fontsOf({ paragraphs: [{ runs: [{ text: words[index] ?? '' }] }], style: { font: part.font, size: part.size, bold: !!part.bold, italic: !!part.italic, underline: false, strike: false, color: part.color }, caps: part.caps }),
  )
}

const LENGTHS = ['distance', 'blur', 'width', 'radius', 'padding'] as const

function partElement(part: ComboPart, text: string, scale: number): Element {
  const effect = part.effect ? { ...part.effect } : null
  if (effect) for (const key of LENGTHS) if (typeof effect[key] === 'number') effect[key] = (effect[key] as number) * scale
  const width = COMBO_FRAME * (part.width ?? 1) * scale
  const lines = text.split('\n')
  return fitText({
    id: newId('e'),
    type: 'text',
    name: '',
    x: 0,
    y: 0,
    width,
    height: part.size * scale,
    rotation: 0,
    opacity: 1,
    paragraphs: lines.map((line) => ({ runs: line ? [{ text: line }] : [] })),
    style: { font: part.font, size: part.size * scale, bold: !!part.bold, italic: !!part.italic, underline: false, strike: false, color: part.color },
    align: part.align ?? 'center',
    lineHeight: part.line ?? 1.2,
    letterSpacing: part.spacing ?? 0,
    effect: cleanEffect(effect),
    ...(part.caps ? { caps: true } : {}),
  })
}

/** The parts stacked at a scale, centred on the frame's middle; returns them and their height. */
function stacked(combo: Combo, words: string[], scale: number): { elements: Element[]; height: number } {
  let y = 0
  const elements = combo.parts.map((part, index) => {
    if (index > 0) y += (part.gap ?? 8) * scale
    const element = partElement(part, words[index] ?? '', scale)
    const placed = { ...element, x: ((COMBO_FRAME * scale) - element.width) / 2, y }
    y += element.height
    return placed
  })
  return { elements, height: y }
}

/**
 * The text fields of a combination for a page: as wide as 80 % of the page at most and as high as 70 % of it at most,
 * in the middle of the page. Effects that reach out of a field (a box's padding) count as in the field.
 */
export function comboElements(combo: Combo, page: { width: number; height: number }, words: string[]): Element[] {
  const first = stacked(combo, words, 1)
  const scale = Math.max(0.05, Math.min((page.width * 0.8) / COMBO_FRAME, (page.height * 0.7) / Math.max(1, first.height)))
  const { elements, height } = stacked(combo, words, scale)
  const left = (page.width - COMBO_FRAME * scale) / 2
  const top = (page.height - height) / 2
  return elements.map((element) => ({ ...element, x: element.x + left, y: element.y + top }))
}

/** The box around a combination's fields, for drawing its tile. */
export function comboBounds(elements: Element[]): { x: number; y: number; width: number; height: number } {
  const pad = (element: Element) => {
    const effect = textOf(element).effect
    return effect?.type === 'box' ? effect.padding : 0
  }
  // The parts are centred: what counts is the width of their longest line, not the width of the field.
  const used = (element: Element) => {
    const lines = layout(textOf(element), element.width).lines
    const widest = Math.min(element.width, Math.max(0, ...lines.map((line) => line.width)))
    return { left: element.x + (element.width - widest) / 2 - pad(element), right: element.x + (element.width + widest) / 2 + pad(element) }
  }
  const left = Math.min(...elements.map((one) => used(one).left))
  const top = Math.min(...elements.map((one) => one.y - pad(one)))
  const right = Math.max(...elements.map((one) => used(one).right))
  const bottom = Math.max(...elements.map((one) => one.y + one.height + pad(one)))
  return { x: left, y: top, width: right - left, height: bottom - top }
}
