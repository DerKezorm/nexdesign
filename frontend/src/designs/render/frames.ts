/**
 * Picture frames beyond the plain outlines: organic shapes, devices with their screen as the image's place, a
 * polaroid, a film strip, and frames made of letters. Every frame keeps what it needs inside the element (``shape``,
 * ``path``, ``view``, ``paths``; ``letters`` and ``font``), so documents stay self-contained. Pure data and functions:
 * the drawing (``draw.ts``), the side part and the tests share them.
 */
import type { Element } from '../model'

/** What a frame of the catalogue puts into its element, and its proportions (width / height). */
export type FrameSpec = { id: string; fields: Partial<Element>; ratio: number; words: string[] }

const r = (value: number) => Math.round(value * 100) / 100

/** A rounded rectangle as an SVG path, clockwise. */
export function roundedRect(x: number, y: number, w: number, h: number, radius: number): string {
  const k = Math.max(0, Math.min(radius, w / 2, h / 2))
  if (!k) return `M${r(x)} ${r(y)}H${r(x + w)}V${r(y + h)}H${r(x)}Z`
  return (
    `M${r(x + k)} ${r(y)}H${r(x + w - k)}A${r(k)} ${r(k)} 0 0 1 ${r(x + w)} ${r(y + k)}V${r(y + h - k)}` +
    `A${r(k)} ${r(k)} 0 0 1 ${r(x + w - k)} ${r(y + h)}H${r(x + k)}A${r(k)} ${r(k)} 0 0 1 ${r(x)} ${r(y + h - k)}` +
    `V${r(y + k)}A${r(k)} ${r(k)} 0 0 1 ${r(x + k)} ${r(y)}Z`
  )
}

/** A rectangle drawn the other way round: inside a clockwise path it cuts a hole (the holes of a film strip). */
function hole(x: number, y: number, w: number, h: number): string {
  return `M${r(x)} ${r(y)}V${r(y + h)}H${r(x + w)}V${r(y)}Z`
}

/** A round outline with ``count`` bulges (a flower or a seal). */
export function scallop(count: number, size = 100): string {
  const c = size / 2
  const ring = size * 0.4
  const bulge = ring * Math.sin(Math.PI / count) * 1.15
  const point = (i: number) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / count
    return `${r(c + Math.cos(angle) * ring)} ${r(c + Math.sin(angle) * ring)}`
  }
  let d = `M${point(0)}`
  for (let i = 1; i <= count; i++) d += `A${r(bulge)} ${r(bulge)} 0 0 1 ${point(i)}`
  return d + 'Z'
}

// Organic outlines in a box of 100 × 100 (the arch is taller).
const HEART = 'M50 92C20 70 2 52 2 30C2 14 14 4 28 4C38 4 46 10 50 18C54 10 62 4 72 4C86 4 98 14 98 30C98 52 80 70 50 92Z'
const ARCH = 'M0 140V50A50 50 0 0 1 100 50V140Z'
const BLOB_1 = 'M52 4C74 2 96 16 97 40C98 62 86 74 74 86C62 98 40 100 24 90C8 80 2 62 4 44C6 24 28 6 52 4Z'
const BLOB_2 = 'M30 6C48 -1 70 6 84 18C98 30 100 52 92 68C84 84 66 98 46 96C26 94 8 82 4 62C0 42 12 14 30 6Z'
const BLOB_3 = 'M50 2C78 2 98 22 96 46C94 64 98 82 82 92C66 102 40 98 22 90C6 82 2 62 4 44C6 20 24 2 50 2Z'
const DROP = 'M50 2C50 2 92 46 92 66A42 32 0 0 1 8 66C8 46 50 2 50 2Z'

const BODY = '#1f2430'
const METAL = '#a3a9b6'
const DARK_METAL = '#7d8493'

function pathFrame(id: string, d: string, view: [number, number], words: string[]): FrameSpec {
  return { id, fields: { shape: 'path', path: d, view }, ratio: view[0] / view[1], words }
}

/** A frame with parts around its image: ``before`` lies under the image, ``after`` on top of it. */
function partsFrame(id: string, view: [number, number], slot: string, before: { d: string; fill: string }[], after: { d: string; fill: string }[], words: string[]): FrameSpec {
  return {
    id,
    fields: { shape: 'path', path: slot, view, paths: [...before, { d: slot, slot: true }, ...after], keepRatio: true },
    ratio: view[0] / view[1],
    words,
  }
}

function phone(): FrameSpec {
  const slot = roundedRect(6, 16, 88, 170, 6)
  return partsFrame('phone', [100, 200], slot, [{ d: roundedRect(0, 0, 100, 200, 16), fill: BODY }], [{ d: roundedRect(46, 7, 8, 3, 1.5), fill: '#3a4152' }], ['handy', 'smartphone', 'phone', 'mobile', 'gerät', 'device', 'mockup'])
}

function tablet(): FrameSpec {
  const slot = roundedRect(10, 14, 140, 192, 3)
  return partsFrame('tablet', [160, 220], slot, [{ d: roundedRect(0, 0, 160, 220, 14), fill: BODY }], [{ d: roundedRect(77, 5, 6, 4, 2), fill: '#3a4152' }], ['tablet', 'gerät', 'device', 'mockup'])
}

function laptop(): FrameSpec {
  const slot = roundedRect(40, 10, 240, 152, 1)
  return partsFrame(
    'laptop',
    [320, 196],
    slot,
    [
      { d: roundedRect(30, 0, 260, 174, 10), fill: BODY },
      { d: 'M0 174H320V184Q320 196 306 196H14Q0 196 0 184Z', fill: METAL },
    ],
    [{ d: roundedRect(136, 174, 48, 6, 3), fill: DARK_METAL }],
    ['laptop', 'notebook', 'computer', 'gerät', 'device', 'mockup'],
  )
}

function monitor(): FrameSpec {
  const slot = roundedRect(8, 8, 284, 166, 1)
  return partsFrame(
    'monitor',
    [300, 236],
    slot,
    [
      { d: roundedRect(0, 0, 300, 186, 8), fill: BODY },
      { d: 'M132 186H168L174 224H126Z', fill: METAL },
      { d: roundedRect(92, 222, 116, 14, 6), fill: METAL },
    ],
    [],
    ['monitor', 'bildschirm', 'screen', 'desktop', 'computer', 'gerät', 'device', 'mockup'],
  )
}

function polaroid(): FrameSpec {
  const slot = 'M7 7H93V93H7Z'
  return partsFrame(
    'polaroid',
    [100, 120],
    slot,
    [
      { d: 'M0 0H100V120H0Z', fill: '#dedee4' },
      { d: 'M0.7 0.7H99.3V119.3H0.7Z', fill: '#ffffff' },
    ],
    [],
    ['polaroid', 'sofortbild', 'instant photo', 'foto', 'photo', 'karte', 'card'],
  )
}

function film(): FrameSpec {
  const holes: string[] = []
  for (let x = 5; x + 9 <= 160; x += 16) holes.push(hole(x, 4, 8, 6), hole(x, 90, 8, 6))
  const slot = 'M0 16H160V84H0Z'
  return partsFrame('film', [160, 100], slot, [{ d: 'M0 0H160V100H0Z' + holes.join(''), fill: '#14141a' }], [], ['film', 'filmstreifen', 'film strip', 'kino', 'cinema', 'negativ'])
}

/** The frames of "Rahmen", in their order. */
export const FRAMES: FrameSpec[] = [
  { id: 'circle', fields: { shape: 'ellipse' }, ratio: 1, words: ['kreis', 'circle', 'rund', 'round', 'oval'] },
  { id: 'rect', fields: { shape: 'rect' }, ratio: 4 / 3, words: ['rechteck', 'rectangle', 'quadrat', 'square'] },
  { id: 'round', fields: { shape: 'round' }, ratio: 1, words: ['abgerundet', 'rounded', 'ecken', 'corners'] },
  { id: 'triangle', fields: { shape: 'triangle' }, ratio: 1, words: ['dreieck', 'triangle'] },
  { id: 'diamond', fields: { shape: 'diamond' }, ratio: 1, words: ['raute', 'diamond', 'rhombus'] },
  { id: 'hexagon', fields: { shape: 'hexagon' }, ratio: 1.15, words: ['sechseck', 'hexagon', 'wabe'] },
  { id: 'star', fields: { shape: 'star' }, ratio: 1, words: ['stern', 'star'] },
  pathFrame('heart', HEART, [100, 96], ['herz', 'heart', 'liebe', 'love']),
  pathFrame('arch', ARCH, [100, 140], ['bogen', 'arch', 'tor', 'fenster', 'window']),
  pathFrame('drop', DROP, [100, 100], ['tropfen', 'drop', 'träne']),
  pathFrame('flower', scallop(10), [100, 100], ['blume', 'flower', 'siegel', 'seal', 'wellen']),
  pathFrame('blob1', BLOB_1, [100, 100], ['fleck', 'blob', 'organisch', 'organic', 'form']),
  pathFrame('blob2', BLOB_2, [100, 100], ['fleck', 'blob', 'organisch', 'organic', 'form']),
  pathFrame('blob3', BLOB_3, [100, 100], ['kiesel', 'pebble', 'blob', 'organisch', 'organic']),
  phone(),
  tablet(),
  laptop(),
  monitor(),
  polaroid(),
  film(),
  { id: 'letters', fields: { shape: 'letters', letters: 'ABC', font: 'Anton', keepRatio: true }, ratio: 1.3, words: ['buchstaben', 'letters', 'text', 'wort', 'word', 'schrift', 'font'] },
]

export function frameSpec(id: string | undefined): FrameSpec | undefined {
  return FRAMES.find((one) => one.id === id)
}

// ---- Frames of letters -----------------------------------------------------------------------------------------------

export const LETTERS_MAX = 12

/** Bold fonts of the catalogue for frames of letters: the image shows through wide strokes. */
export const LETTER_FONTS = ['Anton', 'Archivo Black', 'Bowlby One', 'Titan One', 'Alfa Slab One', 'Bebas Neue', 'Shrikhand'] as const

/** Letters as a frame keeps them: no blanks at the ends, no line breaks, at most twelve characters. */
export function cleanLetters(input: string): string {
  const flat = input.replace(/\s+/g, ' ').trim()
  return Array.from(flat).slice(0, LETTERS_MAX).join('')
}

/** The letters and font of a frame of letters; broken or empty fields fall back to "ABC" in Anton. */
export function lettersOf(element: Record<string, unknown>): { letters: string; font: string } {
  const letters = typeof element.letters === 'string' ? cleanLetters(element.letters) : ''
  const font = typeof element.font === 'string' && element.font.trim() ? element.font : LETTER_FONTS[0]
  return { letters: letters || 'ABC', font }
}

/** The fields of a frame of letters after the letters or the font changed: the width follows the new proportions
 * (``ratio`` measured by the caller), the middle stays where it was. */
export function lettersPatch(element: Pick<Element, 'x' | 'width' | 'height'>, letters: string, font: string, ratio: number): Partial<Element> {
  const width = Math.max(8, element.height * (ratio > 0 && Number.isFinite(ratio) ? ratio : 1))
  return { letters: cleanLetters(letters) || 'ABC', font, width, x: element.x + (element.width - width) / 2 }
}
