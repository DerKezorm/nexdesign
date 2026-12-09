/**
 * The shapes of "Formen" in their groups, all drawn by the makers of ``render/shapeGen.ts``. Each shape keeps its
 * outline (``path`` in its box ``view``) and the room for its text (``room``) inside the element it makes, so a design
 * stays the same for everybody. The basic shapes of before and the ready lines keep their own choices.
 */
import {
  blob,
  blockArrow,
  bumpy,
  clover,
  cloud,
  cornerDrop,
  drop,
  flower,
  gear,
  leaf,
  mirrorX,
  mirrorY,
  Pen,
  polar,
  polygon,
  puffyStar,
  ringBand,
  rosette,
  scalloped,
  smoothPolygon,
  softStar,
  star,
  straight,
  turn,
  waveBand,
  waveBlock,
  type Outline,
  type Pt,
} from '../../render/shapeGen'
import { LINE_PRESETS, type LinePreset } from '../elements'
import type { Basic } from '../make'
import type { Named } from '../gallery'

export type FormGroupId =
  | 'lines'
  | 'basic'
  | 'polygons'
  | 'stars'
  | 'arrows'
  | 'flow'
  | 'bubbles'
  | 'clouds'
  | 'hearts'
  | 'drops'
  | 'banners'
  | 'gears'
  | 'seals'
  | 'flowers'
  | 'abstract'

export type FormSpec = {
  id: string
  group: FormGroupId
  name: Named
  words: string[]
  /** The outline of a shape drawn here. */
  outline?: Outline
  /** Corners rounded from the start, as a part of the shorter side. */
  radius?: number
  /** Drawn in ink like a line (thin bands), not in the shape colour. */
  ink?: boolean
  /** One of the basic shapes of before. */
  basic?: Basic
  /** One of the ready lines. */
  line?: LinePreset
}

export const FORM_GROUPS: { id: FormGroupId; name: Named }[] = [
  { id: 'lines', name: { de: 'Linien', en: 'Lines' } },
  { id: 'basic', name: { de: 'Einfache Formen', en: 'Basic shapes' } },
  { id: 'polygons', name: { de: 'Polygone', en: 'Polygons' } },
  { id: 'stars', name: { de: 'Sterne', en: 'Stars' } },
  { id: 'arrows', name: { de: 'Pfeile', en: 'Arrows' } },
  { id: 'flow', name: { de: 'Flussdiagramm', en: 'Flowchart' } },
  { id: 'bubbles', name: { de: 'Sprechblasen', en: 'Speech bubbles' } },
  { id: 'clouds', name: { de: 'Wolken', en: 'Clouds' } },
  { id: 'hearts', name: { de: 'Herzen', en: 'Hearts' } },
  { id: 'drops', name: { de: 'Tropfen', en: 'Drops' } },
  { id: 'banners', name: { de: 'Banner und Bänder', en: 'Banners and ribbons' } },
  { id: 'gears', name: { de: 'Zahnräder', en: 'Gears' } },
  { id: 'seals', name: { de: 'Siegel und Rosetten', en: 'Seals and rosettes' } },
  { id: 'flowers', name: { de: 'Blüten und Blätter', en: 'Flowers and leaves' } },
  { id: 'abstract', name: { de: 'Abstraktes und Wellen', en: 'Abstract and waves' } },
]

const list: FormSpec[] = []

function add(group: FormGroupId, id: string, de: string, en: string, words: string[], outline: Outline, extra: Partial<FormSpec> = {}): void {
  list.push({ id, group, name: { de, en }, words: [...words, de.toLocaleLowerCase(), en.toLocaleLowerCase()], outline, ...extra })
}

const num = (n: number) => String(n)

// ---- Lines ------------------------------------------------------------------------------------------------------------

const LINE_NAMES: Record<string, Named> = {
  plain: { de: 'Linie', en: 'Line' },
  dashed: { de: 'Gestrichelte Linie', en: 'Dashed line' },
  dotted: { de: 'Gepunktete Linie', en: 'Dotted line' },
  arrow: { de: 'Pfeil', en: 'Arrow' },
  double: { de: 'Doppelpfeil', en: 'Double arrow' },
  open: { de: 'Offener Pfeil', en: 'Open arrow' },
  dashedArrow: { de: 'Gestrichelter Pfeil', en: 'Dashed arrow' },
  curve: { de: 'Bogenpfeil', en: 'Curved arrow' },
  elbow: { de: 'Knickpfeil', en: 'Elbow arrow' },
  dots: { de: 'Linie mit Punkten', en: 'Line with dots' },
  ringArrow: { de: 'Verbinder', en: 'Connector' },
  bars: { de: 'Maßlinie', en: 'Dimension line' },
  diamonds: { de: 'Linie mit Rauten', en: 'Line with diamonds' },
  squares: { de: 'Linie mit Quadraten', en: 'Line with squares' },
  rings: { de: 'Linie mit Ringen', en: 'Line with rings' },
  dotArrow: { de: 'Pfeil mit Punkt', en: 'Arrow from a dot' },
  barArrow: { de: 'Pfeil mit Strich', en: 'Arrow from a bar' },
  dottedArrow: { de: 'Gepunkteter Pfeil', en: 'Dotted arrow' },
  dashedDouble: { de: 'Gestrichelter Doppelpfeil', en: 'Dashed double arrow' },
  openDouble: { de: 'Offener Doppelpfeil', en: 'Open double arrow' },
  curveDouble: { de: 'Bogen mit zwei Spitzen', en: 'Curved double arrow' },
  curveLine: { de: 'Bogenlinie', en: 'Curved line' },
}

for (const preset of LINE_PRESETS) {
  const name = LINE_NAMES[preset.id] ?? { de: preset.id, en: preset.id }
  list.push({ id: `line-${preset.id}`, group: 'lines', name, words: [...preset.words, name.de.toLocaleLowerCase(), name.en.toLocaleLowerCase()], line: preset })
}

/** A band that tapers at both ends and swings once (a brush stroke). */
function swoosh(): Outline {
  const pen = new Pen()
  pen.M([0, 34])
  pen.C([50, 6], [140, -2], [200, 14])
  pen.C([150, 12], [70, 16], [0, 34])
  return pen.Z().done([20, 6, 180, 26])
}

/** Two thin bars one above the other. */
function doubleBar(): Outline {
  return new Pen().poly([[0, 0], [200, 0], [200, 4], [0, 4]]).Z().poly([[0, 12], [200, 12], [200, 16], [0, 16]]).Z().done([0, 0, 200, 16])
}

add('lines', 'wave-line', 'Wellenlinie', 'Wavy line', ['welle', 'wave', 'linie', 'line'], waveBand(200, 14, 4, 4), { ink: true })
add('lines', 'zigzag-line', 'Zickzacklinie', 'Zigzag line', ['zickzack', 'zigzag', 'linie', 'line'], waveBand(200, 14, 6, 4, true), { ink: true })
add('lines', 'swoosh', 'Geschwungenes Band', 'Swoosh', ['schwung', 'pinsel', 'brush', 'band', 'swoosh'], swoosh(), { ink: true })
add('lines', 'double-line', 'Doppellinie', 'Double line', ['doppelt', 'double', 'linie', 'line'], doubleBar(), { ink: true })
add('lines', 'thick-wave', 'Breite Welle', 'Thick wave', ['welle', 'wave', 'band'], waveBand(200, 18, 3, 10), { ink: true })
add('lines', 'loop-line', 'Schlaufen', 'Loops', ['schlaufe', 'loop', 'kringel', 'squiggle'], waveBand(200, 22, 6, 5), { ink: true })

// ---- Basic shapes -----------------------------------------------------------------------------------------------------

const BASIC_NAMES: Record<Basic, Named> = {
  rect: { de: 'Rechteck', en: 'Rectangle' },
  ellipse: { de: 'Kreis', en: 'Circle' },
  triangle: { de: 'Dreieck', en: 'Triangle' },
  star: { de: 'Stern', en: 'Star' },
  diamond: { de: 'Raute', en: 'Diamond' },
  hexagon: { de: 'Sechseck', en: 'Hexagon' },
  arrow: { de: 'Blockpfeil', en: 'Block arrow' },
  speech: { de: 'Sprechblase', en: 'Speech bubble' },
}
const BASIC_WORDS: Record<Basic, string[]> = {
  rect: ['rechteck', 'rectangle', 'quadrat', 'square'],
  ellipse: ['kreis', 'circle', 'ellipse', 'oval', 'rund', 'round'],
  triangle: ['dreieck', 'triangle'],
  star: ['stern', 'star'],
  diamond: ['raute', 'diamond', 'rhombus'],
  hexagon: ['sechseck', 'hexagon', 'wabe'],
  arrow: ['blockpfeil', 'pfeil', 'arrow', 'block arrow'],
  speech: ['sprechblase', 'speech bubble', 'blase', 'bubble'],
}

function basic(group: FormGroupId, kind: Basic): void {
  list.push({ id: `basic-${kind}`, group, name: BASIC_NAMES[kind], words: BASIC_WORDS[kind], basic: kind })
}

const square = straight([[0, 0], [100, 0], [100, 100], [0, 100]], [0, 0, 100, 100])

basic('basic', 'rect')
add('basic', 'square', 'Quadrat', 'Square', ['quadrat', 'square', 'viereck'], square)
add('basic', 'rounded-square', 'Abgerundetes Quadrat', 'Rounded square', ['abgerundet', 'rounded', 'quadrat', 'square', 'ecken'], square, { radius: 0.18 })
add('basic', 'rounded-rect', 'Abgerundetes Rechteck', 'Rounded rectangle', ['abgerundet', 'rounded', 'rechteck', 'rectangle', 'knopf', 'button'], straight([[0, 0], [100, 0], [100, 66], [0, 66]], [0, 0, 100, 66]), { radius: 0.22 })
basic('basic', 'ellipse')
add('basic', 'oval', 'Oval', 'Oval', ['oval', 'ellipse', 'ei'], new Pen().ellipse(0, 0, 60, 40).done([-42, -28, 42, 28]))
{
  const pen = new Pen()
  pen.M([-30, -20]).L([30, -20]).arc(30, 0, 20, 20, -90, 90).L([-30, 20]).arc(-30, 0, 20, 20, 90, 270)
  add('basic', 'pill', 'Pille', 'Pill', ['pille', 'pill', 'kapsel', 'stadion', 'stadium', 'knopf', 'button'], pen.Z().done([-36, -16, 36, 16]))
}
basic('basic', 'triangle')
add('basic', 'right-triangle', 'Rechtwinkliges Dreieck', 'Right triangle', ['dreieck', 'triangle', 'rechtwinklig', 'right'], straight([[0, 0], [100, 100], [0, 100]], [4, 52, 50, 96]))
basic('basic', 'diamond')
{
  const t = 100 / 3
  const plus: Pt[] = [[t, 0], [2 * t, 0], [2 * t, t], [100, t], [100, 2 * t], [2 * t, 2 * t], [2 * t, 100], [t, 100], [t, 2 * t], [0, 2 * t], [0, t], [t, t]]
  add('basic', 'cross', 'Kreuz', 'Cross', ['kreuz', 'cross', 'plus'], straight(plus, [t, t, 2 * t, 2 * t]))
  const c = ([x, y]: Pt): Pt => [x - 50, y - 50]
  add('basic', 'x-cross', 'Schräges Kreuz', 'X shape', ['kreuz', 'x', 'mal', 'cross', 'schräg'], straight(plus.map(c), [-t / 2, -t / 2, t / 2, t / 2], turn(45)))
}
{
  const pen = new Pen()
  pen.M([20, 0]).L([80, 0]).arc(100, 0, 20, 20, 180, 90).L([100, 80]).arc(100, 100, 20, 20, 270, 180).L([20, 100]).arc(0, 100, 20, 20, 0, -90).L([0, 20]).arc(0, 0, 20, 20, 90, 0)
  add('basic', 'notched', 'Eingekerbtes Quadrat', 'Notched square', ['eingekerbt', 'notched', 'quadrat', 'square', 'ticket'], pen.Z().done([14, 14, 86, 86]))
}
add('basic', 'cut-corners', 'Abgeschnittene Ecken', 'Cut corners', ['ecken', 'corners', 'abgeschnitten', 'cut', 'achteck', 'octagon'], straight([[20, 0], [80, 0], [100, 20], [100, 80], [80, 100], [20, 100], [0, 80], [0, 20]], [6, 6, 94, 94]))
add('basic', 'parallelogram', 'Parallelogramm', 'Parallelogram', ['parallelogramm', 'parallelogram', 'schräg', 'slanted'], straight([[25, 0], [100, 0], [75, 66], [0, 66]], [22, 4, 78, 62]))
add('basic', 'parallelogram-left', 'Parallelogramm links', 'Parallelogram left', ['parallelogramm', 'parallelogram', 'schräg', 'slanted'], straight([[0, 0], [75, 0], [100, 66], [25, 66]], [22, 4, 78, 62]))
add('basic', 'trapezoid', 'Trapez', 'Trapezoid', ['trapez', 'trapezoid'], straight([[22, 0], [78, 0], [100, 66], [0, 66]], [20, 6, 80, 64]))
add('basic', 'trapezoid-down', 'Umgedrehtes Trapez', 'Inverted trapezoid', ['trapez', 'trapezoid', 'umgedreht', 'inverted'], straight([[0, 0], [100, 0], [78, 66], [22, 66]], [20, 2, 80, 60]))
add('basic', 'semicircle', 'Halbkreis', 'Semicircle', ['halbkreis', 'semicircle', 'halb', 'half'], new Pen().arc(0, 0, 50, 50, 180, 360, true).Z().done([-34, -32, 34, -2]))
add('basic', 'quarter-circle', 'Viertelkreis', 'Quarter circle', ['viertelkreis', 'quarter circle', 'viertel', 'quarter'], new Pen().M([0, 100]).L([0, 0]).arc(0, 100, 100, 100, 270, 360).Z().done([4, 46, 52, 96]))
{
  const arch = (tf?: (p: Pt) => Pt) => new Pen(tf).M([0, 110]).L([0, 50]).arc(50, 50, 50, 50, 180, 360).L([100, 110]).Z().done([12, 40, 88, 104])
  add('basic', 'arch', 'Bogen oben', 'Arch', ['bogen', 'arch', 'tor', 'fenster', 'window', 'gate'], arch())
  add('basic', 'arch-down', 'Bogen unten', 'Arch down', ['bogen', 'arch', 'u'], arch(mirrorY))
}
add('basic', 'half-ring', 'Kreisbogen', 'Half ring', ['kreisbogen', 'bogen', 'ring', 'half ring', 'regenbogen', 'rainbow'], ringBand(30, 50, 180, 360))
add('basic', 'quarter-ring', 'Viertelbogen', 'Quarter ring', ['viertelbogen', 'bogen', 'quarter', 'ring'], ringBand(30, 50, 270, 360))
add('basic', 'ring', 'Ring', 'Ring', ['ring', 'kreis', 'circle', 'donut', 'loch'], new Pen().ellipse(0, 0, 50, 50).ellipse(0, 0, 32, 32, true).done([-22, -22, 22, 22]))
add('basic', 'square-ring', 'Viereckiger Rahmen', 'Square frame', ['rahmen', 'frame', 'quadrat', 'square', 'ring'], new Pen().poly([[0, 0], [100, 0], [100, 100], [0, 100]]).Z().poly([[18, 18], [18, 82], [82, 82], [82, 18]]).Z().done([20, 20, 80, 80]))
add('basic', 'crescent', 'Mondsichel', 'Crescent', ['mond', 'moon', 'sichel', 'crescent', 'nacht', 'night'], new Pen().arc(0, 0, 50, 50, 270, 90, true).arc(0, 0, 24, 50, 90, 270).Z().done([-46, -16, -26, 16]))
{
  const pen = new Pen().M([0, 0]).L([100, 0]).L([100, 45]).C([100, 80], [74, 102], [50, 115]).C([26, 102], [0, 80], [0, 45]).Z()
  add('basic', 'shield', 'Schild', 'Shield', ['schild', 'shield', 'wappen', 'badge', 'abzeichen'], pen.done([12, 8, 88, 62]))
}
add('basic', 'l-shape', 'Winkel', 'L shape', ['winkel', 'l', 'ecke', 'corner'], straight([[0, 0], [40, 0], [40, 60], [100, 60], [100, 100], [0, 100]], [2, 62, 98, 98]))
{
  const pen = new Pen().M([0, -60]).C([30, -60], [45, -5], [45, 15]).C([45, 45], [25, 60], [0, 60]).C([-25, 60], [-45, 45], [-45, 15]).C([-45, -5], [-30, -60], [0, -60]).Z()
  add('basic', 'egg', 'Ei', 'Egg', ['ei', 'egg', 'ostern', 'easter', 'oval'], pen.done([-30, -12, 30, 40]))
}

// ---- Polygons ---------------------------------------------------------------------------------------------------------

const POLY_NAMES: Record<number, Named> = {
  3: { de: 'Gleichseitiges Dreieck', en: 'Equilateral triangle' },
  4: { de: 'Viereck auf der Spitze', en: 'Square on its corner' },
  5: { de: 'Fünfeck', en: 'Pentagon' },
  6: { de: 'Sechseck stehend', en: 'Hexagon upright' },
  7: { de: 'Siebeneck', en: 'Heptagon' },
  8: { de: 'Achteck', en: 'Octagon' },
  9: { de: 'Neuneck', en: 'Nonagon' },
  10: { de: 'Zehneck', en: 'Decagon' },
  11: { de: 'Elfeck', en: 'Hendecagon' },
  12: { de: 'Zwölfeck', en: 'Dodecagon' },
}
for (let n = 3; n <= 12; n++) add('polygons', `polygon-${n}`, POLY_NAMES[n].de, POLY_NAMES[n].en, ['polygon', 'vieleck', 'eck', `${n} ecken`, `${n} corners`, num(n)], polygon(n))
basic('polygons', 'hexagon')
add('polygons', 'octagon-flat', 'Achteck liegend', 'Octagon flat', ['achteck', 'octagon', 'stop', 'polygon'], polygon(8, true))
add('polygons', 'pentagon-flat', 'Fünfeck umgedreht', 'Pentagon upside down', ['fünfeck', 'pentagon', 'polygon'], polygon(5, true))

// ---- Stars ------------------------------------------------------------------------------------------------------------

basic('stars', 'star')
const STARS: [number, number, string?][] = [
  [4, 0.38],
  [5, 0.42],
  [5, 0.6, 'fat'],
  [5, 0.28, 'thin'],
  [6, 0.55],
  [7, 0.5],
  [8, 0.5],
  [8, 0.72, 'flat'],
  [10, 0.7],
  [11, 0.72],
  [12, 0.62],
  [13, 0.78],
  [16, 0.78],
  [17, 0.82],
  [20, 0.85],
  [24, 0.86],
  [26, 0.88],
  [30, 0.88],
]
const STAR_KIND: Record<string, Named> = { fat: { de: 'breit', en: 'wide' }, thin: { de: 'schlank', en: 'slim' }, flat: { de: 'flach', en: 'flat' } }
for (const [n, inner, kind] of STARS) {
  const extra = kind ? STAR_KIND[kind] : null
  add('stars', `star-${n}${kind ? '-' + kind : ''}`, `Stern mit ${n} Zacken${extra ? ', ' + extra.de : ''}`, `${n}-point star${extra ? ', ' + extra.en : ''}`, ['stern', 'star', 'zacken', 'points', num(n), ...(n >= 16 ? ['siegel', 'seal', 'burst'] : [])], star(n, inner))
}
for (const n of [4, 5, 6, 8]) add('stars', `soft-star-${n}`, `Weicher Stern mit ${n} Zacken`, `Soft ${n}-point star`, ['stern', 'star', 'weich', 'soft', 'rund', num(n)], softStar(n, n === 4 ? 0.42 : n === 5 ? 0.46 : 0.56))
for (const n of [4, 5, 6, 8]) add('stars', `puffy-star-${n}`, `Aufgeblasener Stern mit ${n} Zacken`, `Puffy ${n}-point star`, ['stern', 'star', 'aufgeblasen', 'puffy', 'rund', num(n)], puffyStar(n, n === 4 ? 0.45 : n === 5 ? 0.5 : 0.62))
add('stars', 'sparkle', 'Funkeln', 'Sparkle', ['funkeln', 'glitzer', 'sparkle', 'glitter', 'stern', 'star'], (() => {
  const pen = new Pen()
  const pts = [polar(50, -90), polar(50, 0), polar(50, 90), polar(50, 180)]
  pen.M(pts[0])
  for (let i = 0; i < 4; i++) pen.Q([0, 0], pts[(i + 1) % 4])
  return pen.Z().done([-10, -10, 10, 10])
})())

// ---- Arrows -------------------------------------------------------------------------------------------------------------

basic('arrows', 'arrow')
const arrowDirs: [string, Named, (p: Pt) => Pt][] = [
  ['right', { de: 'Pfeil nach rechts', en: 'Arrow right' }, (p) => p],
  ['left', { de: 'Pfeil nach links', en: 'Arrow left' }, mirrorX],
  ['up', { de: 'Pfeil nach oben', en: 'Arrow up' }, turn(-90)],
  ['down', { de: 'Pfeil nach unten', en: 'Arrow down' }, turn(90)],
]
for (const [dir, name, tf] of arrowDirs) add('arrows', `arrow-${dir}`, name.de, name.en, ['pfeil', 'arrow', 'blockpfeil', 'richtung', 'direction'], blockArrow(100, 60, 0.44, 0.38, tf))
const doubleArrow: Pt[] = [[0, 30], [26, 0], [26, 17], [74, 17], [74, 0], [100, 30], [74, 60], [74, 43], [26, 43], [26, 60]]
add('arrows', 'double-h', 'Doppelpfeil waagerecht', 'Double arrow horizontal', ['doppelpfeil', 'double arrow', 'pfeil', 'arrow', 'beide', 'both'], straight(doubleArrow, [18, 17, 82, 43]))
add('arrows', 'double-v', 'Doppelpfeil senkrecht', 'Double arrow vertical', ['doppelpfeil', 'double arrow', 'pfeil', 'arrow', 'senkrecht', 'vertical'], straight(doubleArrow, [18, 17, 82, 43], turn(90)))
const chevron: Pt[] = [[0, 0], [70, 0], [100, 30], [70, 60], [0, 60], [30, 30]]
add('arrows', 'chevron', 'Winkelpfeil', 'Chevron', ['winkel', 'chevron', 'pfeil', 'arrow', 'schritt', 'step'], straight(chevron, [30, 8, 76, 52]))
add('arrows', 'chevron-left', 'Winkelpfeil links', 'Chevron left', ['winkel', 'chevron', 'pfeil', 'arrow', 'links', 'left'], straight(chevron, [30, 8, 76, 52], mirrorX))
add('arrows', 'pentagon-arrow', 'Hinweispfeil', 'Pentagon arrow', ['hinweis', 'pfeil', 'arrow', 'fünfeck', 'pentagon', 'schild', 'sign'], straight([[0, 0], [75, 0], [100, 30], [75, 60], [0, 60]], [2, 4, 80, 56]))
add('arrows', 'notched-arrow', 'Eingekerbter Pfeil', 'Notched arrow', ['pfeil', 'arrow', 'eingekerbt', 'notched'], straight([[0, 13], [62, 13], [62, 0], [100, 30], [62, 60], [62, 47], [0, 47], [14, 30]], [16, 13, 70, 47]))
{
  const a = 22
  const quad: Pt[] = [[50, 0], [72, a], [56, a], [56, 44], [100 - a, 44], [100 - a, 28], [100, 50], [100 - a, 72], [100 - a, 56], [56, 56], [56, 100 - a], [72, 100 - a], [50, 100], [28, 100 - a], [44, 100 - a], [44, 56], [a, 56], [a, 72], [0, 50], [a, 28], [a, 44], [44, 44], [44, a], [28, a]]
  add('arrows', 'quad-arrow', 'Pfeil in vier Richtungen', 'Four-way arrow', ['vier', 'four', 'kreuz', 'pfeil', 'arrow', 'richtungen', 'directions', 'bewegen', 'move'], straight(quad, [40, 40, 60, 60]))
}
add('arrows', 'curved-arrow', 'Gebogener Pfeil', 'Curved arrow', ['gebogen', 'bogen', 'curved', 'pfeil', 'arrow'], ringBand(36, 54, 200, 340, 26))
add('arrows', 'curved-arrow-down', 'Gebogener Pfeil unten', 'Curved arrow down', ['gebogen', 'bogen', 'curved', 'pfeil', 'arrow'], ringBand(36, 54, 160, 20, 26))
add('arrows', 'circle-arrow', 'Kreispfeil', 'Circular arrow', ['kreis', 'circle', 'pfeil', 'arrow', 'wiederholen', 'repeat', 'neu laden', 'reload'], ringBand(30, 48, -60, 230, 36))
{
  const pts: Pt[] = [[-50, 70]]
  for (let a = 180; a <= 360; a += 10) pts.push(polar(50, a))
  pts.push([50, 20], [66, 20], [40, 60], [14, 20], [30, 20])
  for (let a = 360; a >= 180; a -= 10) pts.push(polar(30, a))
  pts.push([-30, 70])
  add('arrows', 'u-turn', 'Wendepfeil', 'U-turn arrow', ['wende', 'u-turn', 'zurück', 'back', 'pfeil', 'arrow'], straight(pts, [-28, -26, 28, 0]))
}
add('arrows', 'thin-arrow', 'Schmaler Pfeil', 'Slim arrow', ['schmal', 'slim', 'dünn', 'thin', 'pfeil', 'arrow'], blockArrow(100, 30, 0.3, 0.24))
add('arrows', 'big-head-arrow', 'Pfeil mit großer Spitze', 'Arrow with big head', ['spitze', 'head', 'groß', 'big', 'pfeil', 'arrow'], blockArrow(100, 70, 0.3, 0.55))
add('arrows', 'bent-arrow', 'Abbiegepfeil', 'Bent arrow', ['abbiegen', 'turn', 'bent', 'knick', 'pfeil', 'arrow'], straight([[0, 100], [0, 30], [60, 30], [60, 6], [100, 45], [60, 84], [60, 60], [30, 60], [30, 100]], [2, 32, 62, 58]))
add('arrows', 'double-chevron', 'Doppelter Winkelpfeil', 'Double chevron', ['doppelt', 'double', 'winkel', 'chevron', 'vorspulen', 'forward'], new Pen().poly([[0, 0], [40, 0], [70, 30], [40, 60], [0, 60], [30, 30]]).Z().poly([[46, 0], [70, 0], [100, 30], [70, 60], [46, 60], [76, 30]]).Z().done([30, 14, 60, 46]))
add('arrows', 'triangle-arrow', 'Pfeilspitze', 'Arrowhead', ['spitze', 'arrowhead', 'dreieck', 'triangle', 'play'], straight([[0, 0], [100, 50], [0, 100], [22, 50]], [22, 34, 62, 66]))

// ---- Flowchart ----------------------------------------------------------------------------------------------------------

const rect = (w: number, h: number): Pt[] => [[0, 0], [w, 0], [w, h], [0, h]]
const hole = (x: number, y: number, w: number, h: number): Pt[] => [[x, y], [x, y + h], [x + w, y + h], [x + w, y]]
add('flow', 'process', 'Prozess', 'Process', ['prozess', 'process', 'schritt', 'step', 'fluss', 'flow'], straight(rect(100, 60), [0, 0, 100, 60]))
add('flow', 'alternate', 'Alternativer Prozess', 'Alternate process', ['alternativ', 'alternate', 'prozess', 'process', 'fluss', 'flow'], straight(rect(100, 60), [0, 0, 100, 60]), { radius: 0.2 })
add('flow', 'decision', 'Entscheidung', 'Decision', ['entscheidung', 'decision', 'raute', 'diamond', 'frage', 'fluss', 'flow'], straight([[50, 0], [100, 30], [50, 60], [0, 30]], [25, 15, 75, 45]))
add('flow', 'data', 'Daten', 'Data', ['daten', 'data', 'eingabe', 'input', 'ausgabe', 'output', 'fluss', 'flow'], straight([[20, 0], [100, 0], [80, 60], [0, 60]], [18, 2, 82, 58]))
add('flow', 'predefined', 'Vordefinierter Prozess', 'Predefined process', ['vordefiniert', 'predefined', 'unterprogramm', 'subroutine', 'fluss', 'flow'], new Pen().poly(rect(100, 60)).Z().poly(hole(10, 0, 3, 60)).Z().poly(hole(87, 0, 3, 60)).Z().done([14, 0, 86, 60]))
add('flow', 'internal-storage', 'Interner Speicher', 'Internal storage', ['speicher', 'storage', 'intern', 'fluss', 'flow'], new Pen().poly(rect(100, 60)).Z().poly(hole(0, 12, 100, 3)).Z().poly(hole(16, 0, 3, 60)).Z().done([20, 16, 100, 60]))
{
  const doc = (pen: Pen, x: number, y: number, w: number, h: number) =>
    pen.M([x, y]).L([x + w, y]).L([x + w, y + h * 0.82]).C([x + w * 0.75, y + h * 0.62], [x + w * 0.5, y + h * 1.12], [x, y + h * 0.92]).Z()
  add('flow', 'document', 'Dokument', 'Document', ['dokument', 'document', 'papier', 'paper', 'fluss', 'flow'], doc(new Pen(), 0, 0, 100, 60).done([0, 0, 100, 48]))
  const multi = new Pen()
  doc(multi, 12, 0, 88, 52)
  doc(multi, 6, 6, 88, 52)
  doc(multi, 0, 12, 88, 52)
  add('flow', 'multi-document', 'Mehrere Dokumente', 'Multiple documents', ['dokumente', 'documents', 'mehrere', 'multiple', 'fluss', 'flow'], multi.done([0, 12, 88, 56]))
}
{
  const pen = new Pen().M([-30, -20]).L([30, -20]).arc(30, 0, 20, 20, -90, 90).L([-30, 20]).arc(-30, 0, 20, 20, 90, 270).Z()
  add('flow', 'terminator', 'Start und Ende', 'Terminator', ['start', 'ende', 'end', 'terminator', 'anfang', 'fluss', 'flow'], pen.done([-36, -16, 36, 16]))
}
add('flow', 'preparation', 'Vorbereitung', 'Preparation', ['vorbereitung', 'preparation', 'sechseck', 'hexagon', 'fluss', 'flow'], straight([[20, 0], [80, 0], [100, 30], [80, 60], [20, 60], [0, 30]], [14, 4, 86, 56]))
add('flow', 'manual-input', 'Manuelle Eingabe', 'Manual input', ['manuell', 'manual', 'eingabe', 'input', 'tastatur', 'fluss', 'flow'], straight([[0, 20], [100, 0], [100, 60], [0, 60]], [2, 22, 98, 58]))
add('flow', 'manual-operation', 'Manuelle Verarbeitung', 'Manual operation', ['manuell', 'manual', 'verarbeitung', 'operation', 'trapez', 'fluss', 'flow'], straight([[0, 0], [100, 0], [80, 60], [20, 60]], [16, 2, 84, 56]))
add('flow', 'connector', 'Verbindungsstelle', 'Connector', ['verbindung', 'connector', 'kreis', 'circle', 'fluss', 'flow'], new Pen().ellipse(0, 0, 50, 50).done([-34, -34, 34, 34]))
add('flow', 'off-page', 'Seitenverbinder', 'Off-page connector', ['seite', 'page', 'verbinder', 'connector', 'fluss', 'flow'], straight([[0, 0], [100, 0], [100, 60], [50, 90], [0, 60]], [4, 4, 96, 62]))
add('flow', 'card', 'Karte', 'Card', ['karte', 'card', 'lochkarte', 'punched card', 'fluss', 'flow'], straight([[20, 0], [100, 0], [100, 60], [0, 60], [0, 20]], [8, 8, 98, 58]))
{
  const pen = new Pen().M([0, 8]).C([25, -8], [50, 24], [75, 8]).C([88, 0], [96, 2], [100, 6]).L([100, 54]).C([75, 70], [50, 38], [25, 54]).C([12, 62], [4, 60], [0, 56]).Z()
  add('flow', 'punched-tape', 'Lochstreifen', 'Punched tape', ['lochstreifen', 'punched tape', 'band', 'fluss', 'flow'], pen.done([2, 14, 98, 48]))
}
add('flow', 'collate', 'Sortieren und Zusammenstellen', 'Collate', ['zusammenstellen', 'collate', 'sanduhr', 'hourglass', 'fluss', 'flow'], straight([[0, 0], [100, 0], [50, 50], [100, 100], [0, 100], [50, 50]], [30, 4, 70, 30]))
add('flow', 'sort', 'Sortieren', 'Sort', ['sortieren', 'sort', 'raute', 'diamond', 'fluss', 'flow'], new Pen().poly([[50, 0], [100, 30], [50, 60], [0, 30]]).Z().poly(hole(2, 28.5, 96, 3)).Z().done([26, 8, 74, 26]))
add('flow', 'merge', 'Zusammenführen', 'Merge', ['zusammenführen', 'merge', 'dreieck', 'triangle', 'fluss', 'flow'], straight([[0, 0], [100, 0], [50, 80]], [26, 4, 74, 34]))
add('flow', 'extract', 'Herausziehen', 'Extract', ['herausziehen', 'extract', 'dreieck', 'triangle', 'fluss', 'flow'], straight([[50, 0], [100, 80], [0, 80]], [26, 46, 74, 76]))
{
  const pen = new Pen().M([16, 0]).L([100, 0]).C([88, 10], [88, 50], [100, 60]).L([16, 60]).C([-5, 50], [-5, 10], [16, 0]).Z()
  add('flow', 'stored-data', 'Gespeicherte Daten', 'Stored data', ['gespeichert', 'stored', 'daten', 'data', 'fluss', 'flow'], pen.done([10, 4, 86, 56]))
}
add('flow', 'delay', 'Verzögerung', 'Delay', ['verzögerung', 'delay', 'warten', 'wait', 'fluss', 'flow'], new Pen().M([0, 0]).L([60, 0]).arc(60, 30, 40, 30, -90, 90).L([0, 60]).Z().done([0, 6, 82, 54]))
{
  const pen = new Pen().M([0, 30]).L([20, 0]).L([80, 0]).arc(80, 30, 20, 30, -90, 90).L([20, 60]).Z()
  add('flow', 'display', 'Anzeige', 'Display', ['anzeige', 'display', 'bildschirm', 'screen', 'fluss', 'flow'], pen.done([18, 6, 90, 54]))
}
{
  add('flow', 'database', 'Datenbank', 'Database', ['datenbank', 'database', 'zylinder', 'cylinder', 'speicher', 'fluss', 'flow'], new Pen().M([0, 12]).arc(50, 12, 50, 12, 180, 360).L([100, 88]).arc(50, 88, 50, 12, 0, 180).Z().done([4, 28, 96, 88]))
}
add('flow', 'loop-limit', 'Schleifengrenze', 'Loop limit', ['schleife', 'loop', 'grenze', 'limit', 'fluss', 'flow'], straight([[20, 0], [80, 0], [100, 20], [100, 60], [0, 60], [0, 20]], [4, 12, 96, 58]))

// ---- Speech bubbles ---------------------------------------------------------------------------------------------------

basic('bubbles', 'speech')
const bubbleWords = ['sprechblase', 'speech bubble', 'blase', 'bubble', 'sagen', 'say', 'comic', 'chat']
const tailLeft: Pt[] = [[0, 0], [100, 0], [100, 64], [40, 64], [18, 90], [24, 64], [0, 64]]
add('bubbles', 'bubble-left', 'Sprechblase links', 'Speech bubble left', bubbleWords, straight(tailLeft, [0, 0, 100, 64]))
add('bubbles', 'bubble-right', 'Sprechblase rechts', 'Speech bubble right', bubbleWords, straight(tailLeft, [0, 0, 100, 64], mirrorX))
add('bubbles', 'bubble-middle', 'Sprechblase Mitte', 'Speech bubble middle', bubbleWords, straight([[0, 0], [100, 0], [100, 64], [60, 64], [50, 88], [40, 64], [0, 64]], [0, 0, 100, 64]))
add('bubbles', 'bubble-side', 'Sprechblase seitlich', 'Speech bubble from the side', bubbleWords, straight([[16, 0], [100, 0], [100, 64], [16, 64], [16, 44], [0, 52], [16, 26]], [16, 0, 100, 64]))
add('bubbles', 'bubble-round', 'Runde Sprechblase', 'Rounded speech bubble', bubbleWords, straight(tailLeft, [0, 0, 100, 64]), { radius: 0.16 })
add('bubbles', 'bubble-up', 'Sprechblase nach oben', 'Speech bubble upwards', bubbleWords, straight(tailLeft, [0, 0, 100, 64], mirrorY))
{
  const oval = (tf?: (p: Pt) => Pt) => new Pen(tf).arc(0, 0, 50, 34, 112, 428, true).L([-30, 52]).Z().done([-35, -23, 35, 23])
  add('bubbles', 'bubble-oval', 'Ovale Sprechblase', 'Oval speech bubble', bubbleWords, oval())
  add('bubbles', 'bubble-oval-right', 'Ovale Sprechblase rechts', 'Oval speech bubble right', bubbleWords, oval(mirrorX))
}
{
  const pen = bumpy([[-40, 14], [-44, -6], [-28, -22], [-4, -28], [20, -24], [38, -10], [44, 8], [30, 20], [8, 24], [-16, 22]], 0.42)
  pen.ellipse(-30, 40, 8, 7).ellipse(-44, 54, 5, 4)
  add('bubbles', 'thought', 'Denkblase', 'Thought bubble', ['denken', 'gedanke', 'thought', 'think', 'wolke', 'cloud', ...bubbleWords], pen.done([-34, -18, 34, 18]))
}
{
  const pts = Array.from({ length: 28 }, (_, i) => polar(i % 2 === 0 ? 50 : 38, -90 + (i * 360) / 28))
  pts[17] = polar(78, -90 + (17 * 360) / 28)
  add('bubbles', 'shout', 'Ausruf', 'Shout bubble', ['ausruf', 'shout', 'schrei', 'knall', 'bang', 'wow', ...bubbleWords], straight(pts, [-26, -26, 26, 26]))
}

// ---- Clouds -------------------------------------------------------------------------------------------------------------

const CLOUD_NAMES: Named[] = [
  { de: 'Wolke', en: 'Cloud' },
  { de: 'Flache Wolke', en: 'Flat cloud' },
  { de: 'Runde Wolke', en: 'Round cloud' },
  { de: 'Hohe Wolke', en: 'Tall cloud' },
  { de: 'Kleine Wolke', en: 'Small cloud' },
  { de: 'Schäfchenwolke', en: 'Fluffy cloud' },
]
CLOUD_NAMES.forEach((name, i) => add('clouds', `cloud-${i + 1}`, name.de, name.en, ['wolke', 'cloud', 'himmel', 'sky', 'wetter', 'weather'], cloud(i)))
add('clouds', 'cloud-puffy', 'Puffige Wolke', 'Puffy cloud', ['wolke', 'cloud', 'puffig', 'puffy'], bumpy([[-40, 10], [-40, -12], [-20, -24], [0, -28], [22, -24], [40, -12], [40, 10], [20, 18], [0, 18], [-20, 18]], 0.5).done([-32, -14, 32, 14]))

// ---- Hearts -------------------------------------------------------------------------------------------------------------

function heartPen(pen: Pen, notch = 18, tip = 92, plump = 0, map: (p: Pt) => Pt = (p) => p): Pen {
  const s = plump
  pen.M(map([50, tip]))
  pen.C(map([20 - s * 10, 70 - s * 4]), map([2 - s * 2, 52]), map([2, 30]))
  pen.C(map([2, 14]), map([14, 4]), map([28, 4]))
  pen.C(map([38, 4]), map([46, 10]), map([50, notch]))
  pen.C(map([54, 10]), map([62, 4]), map([72, 4]))
  pen.C(map([86, 4]), map([98, 14]), map([98, 30]))
  pen.C(map([98 + s * 2, 52]), map([80 + s * 10, 70 - s * 4]), map([50, tip]))
  return pen.Z()
}
const heartWords = ['herz', 'heart', 'liebe', 'love', 'valentin', 'valentine']
add('hearts', 'heart', 'Herz', 'Heart', heartWords, heartPen(new Pen()).done([24, 22, 76, 60]))
add('hearts', 'heart-deep', 'Herz mit tiefer Kerbe', 'Heart with a deep notch', heartWords, heartPen(new Pen(), 28, 98).done([24, 30, 76, 64]))
add('hearts', 'heart-plump', 'Rundes Herz', 'Plump heart', heartWords, heartPen(new Pen(), 14, 86, 1).done([22, 20, 78, 58]))
add('hearts', 'heart-slim', 'Schlankes Herz', 'Slim heart', heartWords, heartPen(new Pen(([x, y]) => [x * 0.78, y]), 18, 100).done([24, 22, 76, 62]))
add('hearts', 'heart-wide', 'Breites Herz', 'Wide heart', heartWords, heartPen(new Pen(([x, y]) => [x * 1.25, y]), 16, 84).done([24, 20, 76, 56]))
add('hearts', 'heart-tilted', 'Schräges Herz', 'Tilted heart', heartWords, heartPen(new Pen(([x, y]) => turn(-14)([x - 50, y - 50])), 18, 92).done([24, 22, 76, 60]))
{
  // Two hearts in one outline, the second a little lower to the right.
  const pen = new Pen()
  heartPen(pen, 18, 92, 0, ([x, y]) => [x * 0.72, y * 0.72])
  heartPen(pen, 18, 92, 0, ([x, y]) => [x * 0.72 + 36, y * 0.72 + 26])
  add('hearts', 'two-hearts', 'Zwei Herzen', 'Two hearts', [...heartWords, 'zwei', 'two', 'paar', 'couple'], pen.done([20, 30, 86, 76]))
}
add('hearts', 'heart-soft', 'Weiches Herz', 'Soft heart', heartWords, smoothPolygon([[50, 96], [6, 50], [4, 18], [26, 2], [50, 20], [74, 2], [96, 18], [94, 50]]).done([24, 24, 76, 60]))

// ---- Drops --------------------------------------------------------------------------------------------------------------

const dropWords = ['tropfen', 'drop', 'träne', 'tear', 'wasser', 'water']
add('drops', 'drop', 'Tropfen', 'Drop', dropWords, drop(0))
add('drops', 'drop-down', 'Tropfen nach unten', 'Drop pointing down', dropWords, drop(180))
add('drops', 'drop-right', 'Tropfen nach rechts', 'Drop pointing right', dropWords, drop(90))
add('drops', 'drop-left', 'Tropfen nach links', 'Drop pointing left', dropWords, drop(-90))
add('drops', 'drop-slim', 'Schlanker Tropfen', 'Slim drop', dropWords, drop(0, 0.78, 1.4))
add('drops', 'drop-tilted', 'Schräger Tropfen', 'Tilted drop', dropWords, drop(35))
const CORNERS: Named[] = [
  { de: 'Tropfenecke oben links', en: 'Drop corner top left' },
  { de: 'Tropfenecke oben rechts', en: 'Drop corner top right' },
  { de: 'Tropfenecke unten rechts', en: 'Drop corner bottom right' },
  { de: 'Tropfenecke unten links', en: 'Drop corner bottom left' },
]
CORNERS.forEach((name, i) => add('drops', `drop-corner-${i + 1}`, name.de, name.en, [...dropWords, 'ecke', 'corner', 'blatt', 'leaf'], cornerDrop(i)))

// ---- Banners and ribbons ------------------------------------------------------------------------------------------------

const bannerWords = ['banner', 'band', 'ribbon', 'schleife', 'titel', 'title']
add('banners', 'ribbon', 'Band mit Kerben', 'Notched ribbon', bannerWords, straight([[0, 0], [200, 0], [185, 25], [200, 50], [0, 50], [15, 25]], [16, 0, 184, 50]))
add('banners', 'ribbon-tail', 'Band mit Schwalbenschwanz', 'Swallowtail ribbon', [...bannerWords, 'schwalbenschwanz', 'swallowtail', 'fahne', 'flag'], straight([[0, 0], [200, 0], [180, 25], [200, 50], [0, 50]], [0, 0, 180, 50]))
add('banners', 'tag-both', 'Spitzes Band', 'Pointed banner', [...bannerWords, 'spitz', 'pointed', 'etikett', 'label'], straight([[15, 0], [185, 0], [200, 25], [185, 50], [15, 50], [0, 25]], [12, 0, 188, 50]))
{
  const pen = new Pen()
  pen.poly([[0, 14], [44, 14], [44, 56], [0, 56], [14, 35]]).Z()
  pen.poly([[156, 14], [200, 14], [186, 35], [200, 56], [156, 56]]).Z()
  pen.poly([[24, 0], [176, 0], [176, 44], [24, 44]]).Z()
  add('banners', 'ribbon-folded', 'Band mit Enden', 'Ribbon with ends', [...bannerWords, 'enden', 'ends', 'gefaltet', 'folded'], pen.done([28, 0, 172, 44]))
}
add('banners', 'pennant', 'Wimpel', 'Pennant', ['wimpel', 'pennant', 'fahne', 'flag', 'girlande', 'bunting'], straight([[0, 0], [120, 25], [0, 50]], [2, 12, 60, 38]))
add('banners', 'pennant-down', 'Wimpel hängend', 'Hanging pennant', ['wimpel', 'pennant', 'girlande', 'bunting', 'fahne', 'flag'], straight([[0, 0], [60, 0], [30, 70]], [10, 4, 50, 30]))
add('banners', 'bookmark', 'Lesezeichen', 'Bookmark', ['lesezeichen', 'bookmark', 'band', 'ribbon', 'merken'], straight([[0, 0], [60, 0], [60, 100], [30, 80], [0, 100]], [4, 4, 56, 72]))
{
  const pen = new Pen().M([0, 8]).C([40, -8], [80, 24], [120, 8]).C([140, 0], [155, 0], [160, 4]).L([160, 64]).C([140, 56], [120, 64], [100, 72]).C([60, 88], [30, 56], [0, 68]).Z()
  add('banners', 'flag', 'Wehende Fahne', 'Waving flag', ['fahne', 'flag', 'wehen', 'waving'], pen.done([6, 16, 154, 60]))
}
add('banners', 'arch-banner', 'Bogenband', 'Arched banner', [...bannerWords, 'bogen', 'arch', 'gebogen', 'curved'], ringBand(150, 190, 240, 300))
add('banners', 'label', 'Etikett', 'Label', ['etikett', 'label', 'anhänger', 'tag', 'preis', 'price'], straight([[24, 0], [150, 0], [150, 60], [24, 60], [0, 30]], [26, 4, 146, 56]))
{
  const pen = new Pen().M([0, 0]).L([150, 0]).L([150, 20]).arc(150, 30, 10, 10, 270, 90).L([150, 60]).L([0, 60]).L([0, 40]).arc(0, 30, 10, 10, 90, -90).Z()
  add('banners', 'ticket', 'Eintrittskarte', 'Ticket', ['ticket', 'karte', 'eintritt', 'admission', 'kino', 'cinema', 'gutschein', 'voucher'], pen.done([14, 4, 136, 56]))
}
add('banners', 'scroll', 'Spruchband', 'Scroll banner', [...bannerWords, 'spruchband', 'scroll'], waveBand(200, 16, 1, 46))

// ---- Gears --------------------------------------------------------------------------------------------------------------

const gearWords = ['zahnrad', 'gear', 'cog', 'einstellungen', 'settings', 'technik', 'technology']
const GEARS: [string, Named, Outline][] = [
  ['gear-8', { de: 'Zahnrad', en: 'Gear' }, gear(8, 0.22, 0.5, 0.25)],
  ['gear-12', { de: 'Zahnrad mit flachen Zähnen', en: 'Gear with flat teeth' }, gear(12, 0.15, 0.5, 0.2)],
  ['gear-16', { de: 'Feines Zahnrad', en: 'Fine gear' }, gear(16, 0.12, 0.5, 0.3)],
  ['gear-6', { de: 'Zahnrad mit langen Zähnen', en: 'Gear with long teeth' }, gear(6, 0.3, 0.42, 0.2)],
  ['gear-20', { de: 'Zahnrad mit vielen Zähnen', en: 'Gear with many teeth' }, gear(20, 0.1, 0.5, 0.3)],
  ['gear-round', { de: 'Zahnrad mit runden Zähnen', en: 'Gear with round teeth' }, gear(10, 0.2, 0.5, 0.25, true)],
  ['gear-24', { de: 'Zahnrad mit kurzen Zähnen', en: 'Gear with short teeth' }, gear(24, 0.08, 0.5, 0.4)],
  ['gear-5', { de: 'Klobiges Zahnrad', en: 'Chunky gear' }, gear(5, 0.3, 0.45, 0.15)],
  ['gear-thin', { de: 'Zahnrad mit dünnen Zähnen', en: 'Gear with thin teeth' }, gear(12, 0.2, 0.32, 0)],
]
for (const [id, name, outline] of GEARS) add('gears', id, name.de, name.en, gearWords, outline)

// ---- Seals and rosettes -------------------------------------------------------------------------------------------------

const sealWords = ['siegel', 'seal', 'rosette', 'abzeichen', 'badge', 'stempel', 'stamp', 'aktion', 'sale']
for (const k of [2, 3, 4, 5]) add('seals', `rosette-${k}`, `Rosette aus ${k} Quadraten`, `Rosette of ${k} squares`, [...sealWords, 'quadrate', 'squares', num(k * 4)], rosette(k))
add('seals', 'seal-12', 'Siegel mit 12 Bögen', 'Seal with 12 scallops', [...sealWords, 'bögen', 'scallops'], scalloped(12))
add('seals', 'seal-16', 'Siegel mit 16 Bögen', 'Seal with 16 scallops', [...sealWords, 'bögen', 'scallops'], scalloped(16, 0.1))
add('seals', 'seal-24', 'Siegel mit 24 Bögen', 'Seal with 24 scallops', [...sealWords, 'bögen', 'scallops'], scalloped(24, 0.08))
add('seals', 'seal-wobble', 'Siegel im Wechsel', 'Alternating seal', [...sealWords, 'wechsel', 'alternating'], scalloped(16, 0.14, 0.12))
add('seals', 'seal-zigzag', 'Zackensiegel', 'Zigzag seal', [...sealWords, 'zacken', 'zigzag'], star(32, 0.9))
add('seals', 'seal-fine', 'Feines Zackensiegel', 'Fine zigzag seal', [...sealWords, 'zacken', 'zigzag', 'fein', 'fine'], star(48, 0.93))
add('seals', 'seal-burst', 'Strahlensiegel', 'Starburst seal', [...sealWords, 'strahlen', 'burst', 'stern', 'star'], star(18, 0.78))

// ---- Flowers and leaves -------------------------------------------------------------------------------------------------

const flowerWords = ['blüte', 'blume', 'flower', 'blossom', 'natur', 'nature']
add('flowers', 'flower-5', 'Blüte mit fünf Blättern', 'Five-petal flower', flowerWords, flower(5, 0.4, 1))
add('flowers', 'flower-6', 'Blüte mit sechs Blättern', 'Six-petal flower', flowerWords, flower(6, 0.48, 1))
add('flowers', 'flower-8', 'Blüte mit acht Blättern', 'Eight-petal flower', flowerWords, flower(8, 0.55, 0.9))
add('flowers', 'flower-4', 'Blüte mit vier Blättern', 'Four-petal flower', flowerWords, flower(4, 0.3, 1.1))
add('flowers', 'daisy', 'Gänseblümchen', 'Daisy', [...flowerWords, 'gänseblümchen', 'daisy', 'margerite'], flower(12, 0.55, 0.8))
add('flowers', 'flower-16', 'Sonnenblume', 'Sunflower', [...flowerWords, 'sonnenblume', 'sunflower', 'sonne', 'sun'], flower(16, 0.62, 0.75, true))
add('flowers', 'flower-pointed', 'Blüte mit spitzen Blättern', 'Pointed flower', flowerWords, flower(5, 0.36, 1.2, true))
add('flowers', 'flower-pointed-8', 'Sternblüte', 'Star flower', [...flowerWords, 'stern', 'star'], flower(8, 0.42, 1, true))
add('flowers', 'leaf', 'Blatt', 'Leaf', ['blatt', 'leaf', 'natur', 'nature', 'pflanze', 'plant'], leaf(0.55))
add('flowers', 'leaf-slim', 'Schmales Blatt', 'Slim leaf', ['blatt', 'leaf', 'schmal', 'slim', 'pflanze', 'plant'], leaf(0.36, 10))
add('flowers', 'leaf-round', 'Rundes Blatt', 'Round leaf', ['blatt', 'leaf', 'rund', 'round', 'pflanze', 'plant'], leaf(0.78))
add('flowers', 'clover-3', 'Kleeblatt', 'Clover', ['klee', 'kleeblatt', 'clover', 'shamrock', 'glück', 'luck'], clover(3))
add('flowers', 'clover-4', 'Glücksklee', 'Four-leaf clover', ['klee', 'glücksklee', 'four-leaf clover', 'glück', 'luck'], clover(4))

// ---- Abstract and waves ---------------------------------------------------------------------------------------------------

const abstractWords = ['abstrakt', 'abstract', 'form', 'shape']
add('abstract', 'wave-top', 'Welle oben', 'Wave on top', ['welle', 'wave', 'rand', 'edge', 'boden', 'bottom'], waveBlock(200, 80, 18, 3, true))
add('abstract', 'wave-bottom', 'Welle unten', 'Wave at the bottom', ['welle', 'wave', 'rand', 'edge', 'kopf', 'header'], waveBlock(200, 80, 18, 3, false))
add('abstract', 'wave-gentle', 'Sanfte Welle', 'Gentle wave', ['welle', 'wave', 'sanft', 'gentle', 'rand', 'edge'], waveBlock(200, 60, 14, 1, true))
add('abstract', 'wave-band', 'Wellenband', 'Wave band', ['welle', 'wave', 'band'], waveBand(200, 22, 2, 30))
add('abstract', 'zigzag-band', 'Zickzackband', 'Zigzag band', ['zickzack', 'zigzag', 'band'], waveBand(200, 20, 5, 20, true))
for (let i = 1; i <= 6; i++) add('abstract', `blob-${i}`, `Fleck ${i}`, `Blob ${i}`, [...abstractWords, 'fleck', 'blob', 'organisch', 'organic', 'klecks'], blob(i * 7919, 6 + (i % 3), 0.26 + (i % 2) * 0.06, i === 3 ? 1.3 : i === 5 ? 0.85 : 1))
{
  const pts: Pt[] = []
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) pts.push(turn(i * 90)([-50 + j * 25, -50]))
  add('abstract', 'wavy-square', 'Gewelltes Quadrat', 'Wavy square', [...abstractWords, 'gewellt', 'wavy', 'quadrat', 'square'], bumpy(pts, 0.18).done([-40, -40, 40, 40]))
}
add('abstract', 'wavy-circle', 'Gewellter Kreis', 'Wavy circle', [...abstractWords, 'gewellt', 'wavy', 'kreis', 'circle'], scalloped(20, 0.05))
add('abstract', 'quatrefoil', 'Vierpass', 'Quatrefoil', [...abstractWords, 'vierpass', 'quatrefoil', 'ornament'], bumpy([[-30, -30], [30, -30], [30, 30], [-30, 30]], 0.5).done([-28, -28, 28, 28]))
{
  const pen = new Pen().M([0, -50]).C([28, -30], [28, 30], [0, 50]).C([-28, 30], [-28, -30], [0, -50]).Z()
  add('abstract', 'lens', 'Linse', 'Lens', [...abstractWords, 'linse', 'lens', 'auge', 'eye', 'spindel'], pen.done([-12, -24, 12, 24], 100))
}
add('abstract', 'double-diamond', 'Doppelraute', 'Double diamond', [...abstractWords, 'doppel', 'double', 'raute', 'diamond'], new Pen().poly([[0, 30], [35, 0], [70, 30], [35, 60]]).Z().poly([[40, 30], [75, 0], [110, 30], [75, 60]]).Z().done([24, 16, 86, 44]))
{
  const pen = new Pen().M([30, 0]).L([70, 0]).C([70, 16], [58, 24], [58, 36]).C([58, 52], [90, 60], [90, 90]).C([90, 110], [70, 120], [50, 120]).C([30, 120], [10, 110], [10, 90]).C([10, 60], [42, 52], [42, 36]).C([42, 24], [30, 16], [30, 0]).Z()
  add('abstract', 'vase', 'Vase', 'Vase', [...abstractWords, 'vase', 'krug', 'jug'], pen.done([22, 70, 78, 112]))
}
{
  const pen = new Pen().M([0, 0]).L([34, 0]).C([24, -22], [66, -22], [56, 0]).L([90, 0]).L([90, 34]).C([112, 24], [112, 66], [90, 56]).L([90, 90]).L([0, 90]).Z()
  add('abstract', 'puzzle', 'Puzzleteil', 'Puzzle piece', [...abstractWords, 'puzzle', 'teil', 'piece', 'stück'], pen.done([6, 6, 84, 84]))
}
add('abstract', 'squiggle', 'Kringel', 'Squiggle', [...abstractWords, 'kringel', 'squiggle', 'welle', 'wave'], waveBand(200, 30, 4, 14))
add('abstract', 'stairs', 'Treppe', 'Steps', [...abstractWords, 'treppe', 'stufen', 'steps', 'stairs'], straight([[0, 100], [0, 66], [33, 66], [33, 33], [66, 33], [66, 0], [100, 0], [100, 100]], [36, 68, 98, 98]))
add('abstract', 'hourglass', 'Sanduhr', 'Hourglass', [...abstractWords, 'sanduhr', 'hourglass', 'zeit', 'time'], new Pen().M([0, 0]).L([100, 0]).C([100, 40], [56, 44], [56, 60]).C([56, 76], [100, 80], [100, 120]).L([0, 120]).C([0, 80], [44, 76], [44, 60]).C([44, 44], [0, 40], [0, 0]).Z().done([14, 4, 86, 30]))

export const FORMS: FormSpec[] = list

export function formSpec(id: string): FormSpec | undefined {
  return list.find((one) => one.id === id)
}
