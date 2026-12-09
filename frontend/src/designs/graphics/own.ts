/**
 * The graphics nexdesign draws itself, part 1 (G1, G2): gradients into transparency, blobs, waves, patterns of
 * circles, dots and lines, confetti, sparkles and rays. Every one is our own path or generator; ``seeded`` ones come
 * out new with "Neu würfeln".
 */
import type { Gradient } from '../render/paint'
import { ellipse, num, poly, polar, rect, ring, sample, seeded, smoothClosed, stroke, type Point } from './geometry'
import type { GraphicData, GraphicPath, Named, OwnGroup, OwnItem } from './types'

export const C = {
  ink: '#1d1d24',
  white: '#ffffff',
  coral: '#ff6b5e',
  sun: '#ffc53d',
  mint: '#2fbf8f',
  sky: '#3b9cff',
  violet: '#8b5cf6',
  rose: '#ff8fb1',
  peach: '#ffb48a',
  cream: '#f3e7c9',
  sage: '#9cc5a1',
  navy: '#24335f',
  lime: '#84cc16',
  teal: '#14b8a6',
  sand: '#e9d5b5',
  kraft: '#c9a27a',
}

const COLOR_NAMES: Record<string, Named> = {
  [C.ink]: { de: 'Schwarz', en: 'Black' },
  [C.white]: { de: 'Weiß', en: 'White' },
  [C.coral]: { de: 'Koralle', en: 'Coral' },
  [C.sun]: { de: 'Sonnengelb', en: 'Sun yellow' },
  [C.mint]: { de: 'Minze', en: 'Mint' },
  [C.sky]: { de: 'Himmelblau', en: 'Sky blue' },
  [C.violet]: { de: 'Violett', en: 'Violet' },
  [C.rose]: { de: 'Rosa', en: 'Pink' },
  [C.navy]: { de: 'Nachtblau', en: 'Navy' },
  [C.peach]: { de: 'Pfirsich', en: 'Peach' },
}

const colorWords = (color: string) => {
  const name = COLOR_NAMES[color]
  return name ? [name.de.toLocaleLowerCase(), name.en.toLocaleLowerCase()] : []
}

const one = (d: string, fill: string, rule = false): GraphicPath => (rule ? { d, fill, rule: 'evenodd' } : { d, fill })

/** Builds a graphic from paths in a box. */
const g = (w: number, h: number, paths: GraphicPath[]): GraphicData => ({ view: [w, h], paths: paths.filter((p) => p.d) })

/** One item per colour set: ``id-1``, ``id-2`` …, names with the colour's name when there are several. */
function variants(base: Omit<OwnItem, 'id' | 'colors' | 'name'> & { id: string; name: Named }, palettes: string[][]): OwnItem[] {
  return palettes.map((colors, index) => {
    const color = COLOR_NAMES[colors[0]]
    const name = palettes.length > 1 && color ? { de: `${base.name.de} · ${color.de}`, en: `${base.name.en} · ${color.en}` } : base.name
    return { ...base, id: palettes.length > 1 ? `${base.id}-${index + 1}` : base.id, name, colors, words: [...base.words, ...colorWords(colors[0])] }
  })
}

// ---- G1 Gradients into transparency ------------------------------------------------------------------------------

const GRADIENT_COLORS = [C.ink, C.white, C.coral, C.sky, C.violet, C.sun]
const clear = (color: string) => color.slice(0, 7) + '00'

type Fade = { id: string; name: Named; words: string[]; shape: 'rect' | 'ellipse'; ratio: number; paint: (color: string) => Gradient }

const linear = (angle: number) => (color: string): Gradient => ({ type: 'linear', angle, cx: 0.5, cy: 0.5, from: color, to: clear(color) })
const radial = (cx: number, cy: number, side = false) => (color: string): Gradient => ({ type: 'radial', angle: 0, cx, cy, from: color, to: clear(color), ...(side ? { reach: 'side' as const } : {}) })

const FADES: Fade[] = [
  { id: 'up', name: { de: 'Verlauf nach oben', en: 'Fade upwards' }, words: ['oben', 'up', 'unten', 'bottom'], shape: 'rect', ratio: 2, paint: linear(0) },
  { id: 'down', name: { de: 'Verlauf nach unten', en: 'Fade downwards' }, words: ['unten', 'down', 'oben', 'top'], shape: 'rect', ratio: 2, paint: linear(180) },
  { id: 'left', name: { de: 'Verlauf nach links', en: 'Fade to the left' }, words: ['links', 'left', 'seitlich', 'side'], shape: 'rect', ratio: 0.75, paint: linear(270) },
  { id: 'right', name: { de: 'Verlauf nach rechts', en: 'Fade to the right' }, words: ['rechts', 'right', 'seitlich', 'side'], shape: 'rect', ratio: 0.75, paint: linear(90) },
  { id: 'up-right', name: { de: 'Verlauf schräg nach oben rechts', en: 'Fade up and right' }, words: ['schräg', 'diagonal', 'ecke', 'corner'], shape: 'rect', ratio: 1, paint: linear(45) },
  { id: 'up-left', name: { de: 'Verlauf schräg nach oben links', en: 'Fade up and left' }, words: ['schräg', 'diagonal', 'ecke', 'corner'], shape: 'rect', ratio: 1, paint: linear(315) },
  { id: 'down-right', name: { de: 'Verlauf schräg nach unten rechts', en: 'Fade down and right' }, words: ['schräg', 'diagonal', 'ecke', 'corner'], shape: 'rect', ratio: 1, paint: linear(135) },
  { id: 'down-left', name: { de: 'Verlauf schräg nach unten links', en: 'Fade down and left' }, words: ['schräg', 'diagonal', 'ecke', 'corner'], shape: 'rect', ratio: 1, paint: linear(225) },
  { id: 'glow', name: { de: 'Runder Schein', en: 'Round glow' }, words: ['rund', 'round', 'kreis', 'circle', 'schein', 'glow', 'licht', 'light'], shape: 'rect', ratio: 1, paint: radial(0.5, 0.5, true) },
  { id: 'glow-top', name: { de: 'Schein von oben', en: 'Glow from the top' }, words: ['rund', 'round', 'oben', 'top', 'licht', 'light'], shape: 'rect', ratio: 1.6, paint: radial(0.5, 0) },
  { id: 'corner-top-left', name: { de: 'Schein aus der Ecke oben links', en: 'Glow from the top left' }, words: ['rund', 'round', 'ecke', 'corner'], shape: 'rect', ratio: 1, paint: radial(0, 0) },
  { id: 'corner-top-right', name: { de: 'Schein aus der Ecke oben rechts', en: 'Glow from the top right' }, words: ['rund', 'round', 'ecke', 'corner'], shape: 'rect', ratio: 1, paint: radial(1, 0) },
  { id: 'corner-bottom-left', name: { de: 'Schein aus der Ecke unten links', en: 'Glow from the bottom left' }, words: ['rund', 'round', 'ecke', 'corner'], shape: 'rect', ratio: 1, paint: radial(0, 1) },
  { id: 'corner-bottom-right', name: { de: 'Schein aus der Ecke unten rechts', en: 'Glow from the bottom right' }, words: ['rund', 'round', 'ecke', 'corner'], shape: 'rect', ratio: 1, paint: radial(1, 1) },
  {
    id: 'vignette',
    name: { de: 'Vignette', en: 'Vignette' },
    words: ['rand', 'edge', 'abdunkeln', 'darken', 'rahmen', 'frame', 'rund', 'round'],
    shape: 'rect',
    ratio: 1,
    paint: (color) => ({ type: 'radial', angle: 0, cx: 0.5, cy: 0.5, from: clear(color), to: color }),
  },
]

const GRADIENTS: OwnItem[] = FADES.flatMap((fade) =>
  variants(
    {
      id: `fade-${fade.id}`,
      name: fade.name,
      words: ['verlauf', 'gradient', 'farbverlauf', 'transparent', 'durchsichtig', 'fade', 'ausblenden', ...fade.words],
      gradient: (colors) => ({ shape: fade.shape, fill: fade.paint(colors[0]), ratio: fade.ratio }),
      stretch: true,
    },
    GRADIENT_COLORS.map((color) => [color]),
  ),
)

// ---- G2 Blobs ------------------------------------------------------------------------------------------------------

function blobPoints(rand: () => number, cx: number, cy: number, r: number, count: number, wobble: number): Point[] {
  const turn = rand() * Math.PI * 2
  return Array.from({ length: count }, (_, i) => {
    const a = turn + (Math.PI * 2 * i) / count + (rand() - 0.5) * 0.5
    return polar(cx, cy, r * (1 - wobble + wobble * rand()), a)
  })
}

const blob = (count: number, wobble: number) => (seed: number, colors: string[]) => g(100, 100, [one(smoothClosed(blobPoints(seeded(seed), 50, 50, 50, count, wobble)), colors[0])])

const blobInner = (seed: number, colors: string[]) => {
  const rand = seeded(seed)
  return g(100, 100, [one(smoothClosed(blobPoints(rand, 50, 50, 50, 7, 0.3)), colors[0]), one(smoothClosed(blobPoints(rand, 52, 50, 30, 6, 0.3)), colors[1])])
}

const blobPair = (seed: number, colors: string[]) => {
  const rand = seeded(seed)
  return g(130, 100, [one(smoothClosed(blobPoints(rand, 50, 50, 50, 7, 0.32)), colors[0]), one(smoothClosed(blobPoints(rand, 95, 62, 34, 6, 0.3)), colors[1])])
}

const blobDots = (seed: number, colors: string[]) => {
  const rand = seeded(seed)
  const dots = Array.from({ length: 9 }, () => ellipse(8 + rand() * 84, 8 + rand() * 84, 1.6 + rand() * 2.4)).join('')
  return g(100, 100, [one(smoothClosed(blobPoints(rand, 50, 50, 46, 8, 0.28)), colors[0]), one(dots, colors[1])])
}

const BLOB_WORDS = ['fleck', 'blob', 'klecks', 'organisch', 'organic', 'form', 'shape', 'abstrakt', 'abstract']

const BLOBS: OwnItem[] = [
  ...[C.coral, C.sun, C.mint, C.sky, C.violet, C.rose, C.peach, C.sage, C.navy, C.cream, C.teal, C.ink].map((color, index) => ({
    id: `blob-${index + 1}`,
    name: { de: `Fleck ${index + 1}`, en: `Blob ${index + 1}` },
    words: [...BLOB_WORDS, ...colorWords(color)],
    colors: [color],
    make: blob(5 + (index % 4), 0.22 + (index % 3) * 0.08),
    seeded: true,
  })),
  ...[
    [C.peach, C.coral],
    [C.sage, C.mint],
    [C.cream, C.sun],
    [C.sky, C.navy],
  ].map((colors, index) => ({ id: `blob-inner-${index + 1}`, name: { de: `Fleck mit Kern ${index + 1}`, en: `Blob with core ${index + 1}` }, words: [...BLOB_WORDS, 'zwei', 'two'], colors, make: blobInner, seeded: true })),
  ...[
    [C.rose, C.sun],
    [C.mint, C.sky],
    [C.violet, C.peach],
    [C.coral, C.cream],
  ].map((colors, index) => ({ id: `blob-pair-${index + 1}`, name: { de: `Fleckenpaar ${index + 1}`, en: `Blob pair ${index + 1}` }, words: [...BLOB_WORDS, 'paar', 'pair', 'zwei', 'two'], colors, make: blobPair, seeded: true })),
  ...[
    [C.cream, C.coral],
    [C.sky, C.white],
    [C.sun, C.ink],
    [C.sage, C.navy],
  ].map((colors, index) => ({ id: `blob-dots-${index + 1}`, name: { de: `Fleck mit Punkten ${index + 1}`, en: `Blob with dots ${index + 1}` }, words: [...BLOB_WORDS, 'punkte', 'dots'], colors, make: blobDots, seeded: true })),
]

// ---- G2 Waves --------------------------------------------------------------------------------------------------------

/** A band 200 wide whose top edge waves (``down`` flips it so the edge waves at the bottom). */
function waveBand(rand: () => number, top: number, amplitude: number, waves: number, down: boolean, height = 60): string {
  const phase = rand() * Math.PI * 2
  const second = 0.25 + rand() * 0.35
  const points = sample((t) => {
    const x = 200 * t
    const y = top + amplitude * (Math.sin(phase + Math.PI * 2 * waves * t) + second * Math.sin(phase * 1.7 + Math.PI * 2 * waves * 2.1 * t)) / (1 + second)
    return [x, down ? height - y : y]
  }, 96)
  const close: Point[] = down ? [[200, 0], [0, 0]] : [[200, height], [0, height]]
  return poly([...points, ...close])
}

const waves = (layers: number, amplitude: number, count: number, down: boolean) => (seed: number, colors: string[]) => {
  const rand = seeded(seed)
  const paths: GraphicPath[] = []
  for (let i = 0; i < layers; i++) {
    const top = amplitude + (i * (60 - amplitude * 2.2)) / Math.max(layers, 1)
    paths.push(one(waveBand(rand, top, amplitude * (1 - i * 0.12), count + (i % 2 ? 0.5 : 0), down), colors[i % colors.length]))
  }
  return g(200, 60, paths)
}

const waveLines = (lines: number) => (seed: number, colors: string[]) => {
  const rand = seeded(seed)
  const phase = rand() * Math.PI
  const paths = Array.from({ length: lines }, (_, i) =>
    one(stroke(sample((t) => [4 + 192 * t, 10 + i * 12 + 6 * Math.sin(phase + Math.PI * 2 * 3 * t)], 120), 3.2), colors[i % colors.length]),
  )
  return g(200, 20 + (lines - 1) * 12, paths)
}

const WAVE_WORDS = ['welle', 'wellen', 'wave', 'waves', 'meer', 'sea', 'wasser', 'water', 'band']

const WAVE_KINDS: { id: string; de: string; en: string; layers: number; amp: number; count: number; palettes: string[][] }[] = [
  { id: 'wave-soft', de: 'Sanfte Welle', en: 'Gentle wave', layers: 1, amp: 8, count: 1.2, palettes: [[C.sky], [C.coral]] },
  { id: 'wave', de: 'Welle', en: 'Wave', layers: 1, amp: 10, count: 2.5, palettes: [[C.mint], [C.violet]] },
  { id: 'wave-many', de: 'Kleine Wellen', en: 'Small waves', layers: 1, amp: 5, count: 6, palettes: [[C.navy], [C.sun]] },
  { id: 'waves-2', de: 'Zwei Wellen', en: 'Two waves', layers: 2, amp: 9, count: 1.6, palettes: [[C.sky, C.navy], [C.peach, C.coral]] },
  { id: 'waves-3', de: 'Schichtwellen', en: 'Layered waves', layers: 3, amp: 8, count: 1.4, palettes: [[C.sage, C.mint, C.teal], [C.cream, C.peach, C.coral], [C.rose, C.violet, C.navy]] },
  { id: 'waves-4', de: 'Vier Schichtwellen', en: 'Four layered waves', layers: 4, amp: 6, count: 1.8, palettes: [[C.sky, '#2f7fd6', '#24589f', C.navy], [C.sun, C.peach, C.coral, '#c7423a']] },
]

const WAVES: OwnItem[] = [
  ...WAVE_KINDS.flatMap((kind) =>
    [false, true].flatMap((down) =>
      kind.palettes.map((colors, index) => ({
        id: `${kind.id}${down ? '-top' : ''}-${index + 1}`,
        name: { de: `${kind.de}${down ? ' oben' : ''} ${index + 1}`, en: `${kind.en}${down ? ' at the top' : ''} ${index + 1}` },
        words: [...WAVE_WORDS, ...(kind.layers > 1 ? ['schicht', 'layers', 'schichten', 'layered'] : []), ...(down ? ['oben', 'top'] : ['unten', 'bottom'])],
        colors,
        make: waves(kind.layers, kind.amp, kind.count, down),
        seeded: true,
        wide: true,
        stretch: true,
      })),
    ),
  ),
  { id: 'wave-line', name: { de: 'Wellenlinie', en: 'Wavy line' }, words: [...WAVE_WORDS, 'linie', 'line'], colors: [C.ink], make: waveLines(1), seeded: true, wide: true, stretch: true },
  { id: 'wave-lines-3', name: { de: 'Drei Wellenlinien', en: 'Three wavy lines' }, words: [...WAVE_WORDS, 'linien', 'lines'], colors: [C.coral, C.sun, C.sky], make: waveLines(3), seeded: true, wide: true, stretch: true },
]

// ---- Circles and arcs ----------------------------------------------------------------------------------------------

const CIRCLE_WORDS = ['kreis', 'kreise', 'circle', 'circles', 'rund', 'round', 'muster', 'pattern']

const concentric = (colors: string[]) => g(100, 100, Array.from({ length: 5 }, (_, i) => one(ring(50, 50, 50 - i * 10, 5), colors[i % colors.length], true)))
const target = (colors: string[]) => g(100, 100, [one(ellipse(50, 50, 50), colors[0]), one(ellipse(50, 50, 36), colors[1]), one(ellipse(50, 50, 22), colors[0]), one(ellipse(50, 50, 9), colors[1])])
const circleGrid = (colors: string[]) => g(100, 100, [one(Array.from({ length: 16 }, (_, i) => ellipse(12.5 + (i % 4) * 25, 12.5 + Math.floor(i / 4) * 25, 10)).join(''), colors[0])])
const circleRow = (colors: string[]) => g(200, 40, Array.from({ length: 5 }, (_, i) => one(ellipse(20 + i * 40, 20, 18), colors[i % colors.length])))
const halfCircles = (colors: string[]) => g(200, 25, [one(Array.from({ length: 8 }, (_, i) => `M${i * 25} 25A12.5 12.5 0 0 1 ${i * 25 + 25} 25Z`).join(''), colors[0])])
const overlapCircles = (colors: string[]) =>
  g(160, 100, [one(ellipse(50, 50, 48), colors[0]), one(ellipse(110, 50, 48), colors[1]), one(`M80 11.6A48 48 0 0 1 80 88.4A48 48 0 0 1 80 11.6Z`, colors[2])])
const rainbow = (colors: string[]) =>
  g(200, 100, colors.map((color, i) => {
    const r = 100 - i * 18
    const inner = r - 16
    return one(`M${num(100 - r)} 100A${r} ${r} 0 0 1 ${num(100 + r)} 100H${num(100 + inner)}A${inner} ${inner} 0 0 0 ${num(100 - inner)} 100Z`, color)
  }))
/** Four squares, each with a quarter circle in another corner. */
const quarterTiles = (colors: string[]) => {
  const corners: Point[] = [[0, 0], [100, 0], [0, 100], [100, 100]]
  const parts = corners.map(([cx, cy], i) => {
    const sx = cx === 0 ? 1 : -1
    const sy = cy === 0 ? 1 : -1
    const [ox, oy] = [(i % 2) * 50, Math.floor(i / 2) * 50]
    const [px, py] = [cx === 0 ? ox : ox + 50, cy === 0 ? oy : oy + 50]
    return `M${px} ${py}L${px + sx * 50} ${py}A50 50 0 0 ${sx * sy > 0 ? 1 : 0} ${px} ${py + sy * 50}Z`
  })
  return g(100, 100, [one(parts.join(''), colors[0])])
}
const dotRing = (colors: string[]) => g(100, 100, [one(Array.from({ length: 18 }, (_, i) => { const [x, y] = polar(50, 50, 44, (Math.PI * 2 * i) / 18); return ellipse(x, y, 4.5) }).join(''), colors[0])])
const scatterCircles = (seed: number, colors: string[]) => {
  const rand = seeded(seed)
  return g(100, 100, Array.from({ length: 14 }, (_, i) => one(ellipse(10 + rand() * 80, 10 + rand() * 80, 3 + rand() * 9), colors[i % colors.length])))
}
const arcsStack = (colors: string[]) =>
  g(100, 64, Array.from({ length: 4 }, (_, i) => one(stroke(sample((t) => polar(50, 60, 46 - i * 11, -Math.PI / 2 + Math.PI * t), 40), 5), colors[i % colors.length])))

const fixed = (fn: (colors: string[]) => GraphicData) => (_seed: number, colors: string[]) => fn(colors)

const CIRCLES: OwnItem[] = [
  ...variants({ id: 'rings', name: { de: 'Ringe', en: 'Rings' }, words: [...CIRCLE_WORDS, 'ringe', 'rings', 'konzentrisch'], make: fixed(concentric) }, [[C.ink], [C.coral, C.sun], [C.sky, C.navy]]),
  ...variants({ id: 'target', name: { de: 'Zielscheibe', en: 'Target' }, words: [...CIRCLE_WORDS, 'ziel', 'target'], make: fixed(target) }, [[C.coral, C.white], [C.navy, C.sun]]),
  ...variants({ id: 'circle-grid', name: { de: 'Kreisraster', en: 'Circle grid' }, words: [...CIRCLE_WORDS, 'raster', 'grid'], make: fixed(circleGrid), stretch: true }, [[C.sun], [C.ink]]),
  { id: 'circle-row', name: { de: 'Kreisreihe', en: 'Row of circles' }, words: [...CIRCLE_WORDS, 'reihe', 'row'], colors: [C.coral, C.sun, C.mint, C.sky, C.violet], make: fixed(circleRow), wide: true },
  ...variants({ id: 'half-circles', name: { de: 'Halbkreise', en: 'Half circles' }, words: [...CIRCLE_WORDS, 'halbkreis', 'half circle', 'bogen', 'scallop'], make: fixed(halfCircles), wide: true, stretch: true }, [[C.coral], [C.navy]]),
  { id: 'overlap', name: { de: 'Überlappende Kreise', en: 'Overlapping circles' }, words: [...CIRCLE_WORDS, 'überlappen', 'overlap', 'venn'], colors: [C.sky, C.rose, C.violet], make: fixed(overlapCircles) },
  ...variants({ id: 'rainbow', name: { de: 'Regenbogen', en: 'Rainbow' }, words: ['regenbogen', 'rainbow', 'bogen', 'arc', 'arcs', 'bögen', 'retro'], make: fixed(rainbow) }, [[C.coral, C.sun, C.mint, C.sky], ['#c86b4a', '#e3a35f', '#e9cf97', '#9cb79a']]),
  ...variants({ id: 'quarters', name: { de: 'Viertelkreise', en: 'Quarter circles' }, words: [...CIRCLE_WORDS, 'viertel', 'quarter', 'bauhaus'], make: fixed(quarterTiles) }, [[C.navy], [C.coral]]),
  ...variants({ id: 'dot-ring', name: { de: 'Punktekreis', en: 'Ring of dots' }, words: [...CIRCLE_WORDS, 'punkte', 'dots', 'kranz', 'wreath'], make: fixed(dotRing) }, [[C.ink], [C.sun]]),
  { id: 'circle-scatter', name: { de: 'Verstreute Kreise', en: 'Scattered circles' }, words: [...CIRCLE_WORDS, 'verstreut', 'scattered', 'bubbles', 'blasen'], colors: [C.coral, C.sun, C.sky], make: scatterCircles, seeded: true },
  { id: 'arcs', name: { de: 'Bögen', en: 'Arcs' }, words: [...CIRCLE_WORDS, 'bogen', 'bögen', 'arc', 'arcs', 'linien', 'lines'], colors: [C.coral, C.sun, C.mint, C.sky], make: fixed(arcsStack) },
]

// ---- Dots and lines --------------------------------------------------------------------------------------------------

const PATTERN_WORDS = ['muster', 'pattern', 'textur', 'texture', 'hintergrund', 'background']

const dotGrid = (offset: boolean) => (colors: string[]) => {
  const dots: string[] = []
  for (let row = 0; row < 10; row++) for (let col = 0; col < 10; col++) dots.push(ellipse(5 + col * 10 + (offset && row % 2 ? 5 : 0), 5 + row * 10, 2))
  return g(105, 100, [one(dots.join(''), colors[0])])
}
const halftone = (colors: string[]) => {
  const dots: string[] = []
  for (let row = 0; row < 12; row++) for (let col = 0; col < 24; col++) {
    const r = 3.6 * (1 - col / 24) + 0.25
    dots.push(ellipse(4 + col * 8 + (row % 2 ? 4 : 0), 4 + row * 8, r))
  }
  return g(200, 96, [one(dots.join(''), colors[0])])
}
const halftoneRound = (colors: string[]) => {
  const dots: string[] = []
  for (let row = 0; row < 13; row++) for (let col = 0; col < 13; col++) {
    const x = 4 + col * 7.67
    const y = 4 + row * 7.67
    const r = 3.6 * Math.max(0, 1 - Math.hypot(x - 50, y - 50) / 60)
    if (r > 0.3) dots.push(ellipse(x, y, r))
  }
  return g(100, 100, [one(dots.join(''), colors[0])])
}
const dotScatter = (seed: number, colors: string[]) => {
  const rand = seeded(seed)
  return g(100, 100, [one(Array.from({ length: 60 }, () => ellipse(3 + rand() * 94, 3 + rand() * 94, 0.8 + rand() * 1.8)).join(''), colors[0])])
}
const dotTriangle = (colors: string[]) => {
  const dots: string[] = []
  for (let row = 0; row < 8; row++) for (let col = 0; col <= row; col++) dots.push(ellipse(50 - row * 6 + col * 12, 6 + row * 12, 3))
  return g(100, 96, [one(dots.join(''), colors[0])])
}

const stripes = (angle: 'h' | 'v' | 'd') => (colors: string[]) => {
  if (angle === 'd') return diagonalStripes(colors[0])
  const parts: string[] = []
  for (let i = 0; i < 10; i++) parts.push(angle === 'h' ? rect(0, i * 10, 100, 4.5) : rect(i * 10, 0, 4.5, 100))
  return g(100, 100, [one(parts.join(''), colors[0])])
}

/** Diagonal stripes cut to their square by hand (graphics are not clipped): each stripe is the part of the square
 * between the lines x + y = k and x + y = k + 4.5. */
function diagonalStripes(color: string): GraphicData {
  const square: Point[] = [[0, 0], [100, 0], [100, 100], [0, 100]]
  const onLine = (k: number): Point[] =>
    ([[k - 100, 100], [100, k - 100], [k, 0], [0, k]] as Point[]).filter(([x, y]) => x >= 0 && x <= 100 && y >= 0 && y <= 100)
  const parts: string[] = []
  for (let k = 0; k < 200; k += 10) {
    const corners = [...onLine(k), ...onLine(k + 4.5), ...square.filter(([x, y]) => x + y > k && x + y < k + 4.5)]
    const unique = corners.filter((p, i) => corners.findIndex((q) => Math.abs(q[0] - p[0]) < 1e-6 && Math.abs(q[1] - p[1]) < 1e-6) === i)
    if (unique.length < 3) continue
    const cx = unique.reduce((sum, p) => sum + p[0], 0) / unique.length
    const cy = unique.reduce((sum, p) => sum + p[1], 0) / unique.length
    unique.sort((p, q) => Math.atan2(p[1] - cy, p[0] - cx) - Math.atan2(q[1] - cy, q[0] - cx))
    parts.push(poly(unique))
  }
  return g(100, 100, [one(parts.join(''), color)])
}
const zigzag = (colors: string[]) => g(100, 100, Array.from({ length: 6 }, (_, row) => one(stroke(Array.from({ length: 11 }, (_, i) => [i * 10, 8 + row * 17 + (i % 2 ? 6 : 0)] as Point), 2.4, true), colors[row % colors.length])))
const wavy = (colors: string[]) => g(100, 100, Array.from({ length: 7 }, (_, row) => one(stroke(sample((t) => [100 * t, 6 + row * 14.5 + 3 * Math.sin(Math.PI * 2 * 3 * t)], 60), 2, true), colors[0])))
const gridLines = (colors: string[]) => {
  const parts: string[] = []
  for (let i = 0; i <= 10; i++) {
    parts.push(rect(i * 10 - 0.6, 0, 1.2, 100))
    parts.push(rect(0, i * 10 - 0.6, 100, 1.2))
  }
  return g(100, 100, [one(parts.join(''), colors[0])])
}
const chevrons = (colors: string[]) => g(100, 100, Array.from({ length: 6 }, (_, row) => one(stroke([[0, 12 + row * 16], [25, 4 + row * 16], [50, 12 + row * 16], [75, 4 + row * 16], [100, 12 + row * 16]], 3, true), colors[row % colors.length])))
const plusses = (colors: string[]) => {
  const parts: string[] = []
  for (let row = 0; row < 6; row++) for (let col = 0; col < 6; col++) {
    const x = 8 + col * 17 + (row % 2 ? 8 : 0)
    const y = 8 + row * 17
    parts.push(rect(x - 4, y - 1, 8, 2) + rect(x - 1, y - 4, 2, 8))
  }
  return g(110, 100, [one(parts.join(''), colors[0])])
}
const speedLines = (seed: number, colors: string[]) => {
  const rand = seeded(seed)
  return g(200, 60, Array.from({ length: 9 }, (_, i) => {
    const y = 4 + i * 6.5
    const x = rand() * 60
    return one(stroke([[x, y], [x + 80 + rand() * 110, y]], (t) => 2.6 * (1 - t * 0.8)), colors[0])
  }))
}

const PATTERNS: OwnItem[] = [
  ...variants({ id: 'dots', name: { de: 'Punkteraster', en: 'Dot grid' }, words: [...PATTERN_WORDS, 'punkte', 'dots', 'raster', 'grid', 'polka'], make: fixed(dotGrid(false)), stretch: true }, [[C.ink], [C.coral]]),
  ...variants({ id: 'dots-offset', name: { de: 'Versetzte Punkte', en: 'Offset dots' }, words: [...PATTERN_WORDS, 'punkte', 'dots', 'polka'], make: fixed(dotGrid(true)), stretch: true }, [[C.sun], [C.sky]]),
  ...variants({ id: 'halftone', name: { de: 'Rasterpunkte', en: 'Halftone' }, words: [...PATTERN_WORDS, 'punkte', 'dots', 'halftone', 'raster', 'comic', 'verlauf'], make: fixed(halftone), wide: true, stretch: true }, [[C.ink], [C.coral]]),
  ...variants({ id: 'halftone-round', name: { de: 'Runde Rasterpunkte', en: 'Round halftone' }, words: [...PATTERN_WORDS, 'punkte', 'dots', 'halftone', 'rund', 'round'], make: fixed(halftoneRound) }, [[C.violet], [C.ink]]),
  ...variants({ id: 'dots-scatter', name: { de: 'Gesprenkelt', en: 'Speckles' }, words: [...PATTERN_WORDS, 'punkte', 'dots', 'sprenkel', 'speckle', 'terrazzo'], make: dotScatter, seeded: true, stretch: true }, [[C.ink], [C.mint]]),
  { id: 'dot-triangle', name: { de: 'Punktedreieck', en: 'Triangle of dots' }, words: [...PATTERN_WORDS, 'punkte', 'dots', 'dreieck', 'triangle'], colors: [C.coral], make: fixed(dotTriangle) },
  ...variants({ id: 'stripes', name: { de: 'Streifen quer', en: 'Horizontal stripes' }, words: [...PATTERN_WORDS, 'streifen', 'stripes', 'linien', 'lines'], make: fixed(stripes('h')), stretch: true }, [[C.ink], [C.sky]]),
  { id: 'stripes-v', name: { de: 'Streifen längs', en: 'Vertical stripes' }, words: [...PATTERN_WORDS, 'streifen', 'stripes', 'linien', 'lines'], colors: [C.coral], make: fixed(stripes('v')), stretch: true },
  ...variants({ id: 'stripes-diagonal', name: { de: 'Streifen schräg', en: 'Diagonal stripes' }, words: [...PATTERN_WORDS, 'streifen', 'stripes', 'schräg', 'diagonal'], make: fixed(stripes('d')) }, [[C.sun], [C.ink]]),
  { id: 'zigzag', name: { de: 'Zickzack', en: 'Zigzag' }, words: [...PATTERN_WORDS, 'zickzack', 'zigzag', 'linien', 'lines'], colors: [C.coral, C.sky], make: fixed(zigzag), stretch: true },
  { id: 'wavy-lines', name: { de: 'Wellenlinien', en: 'Wavy lines' }, words: [...PATTERN_WORDS, 'welle', 'wave', 'linien', 'lines'], colors: [C.navy], make: fixed(wavy), stretch: true },
  ...variants({ id: 'grid-lines', name: { de: 'Karomuster', en: 'Grid' }, words: [...PATTERN_WORDS, 'karo', 'grid', 'raster', 'gitter', 'linien', 'lines', 'papier'], make: fixed(gridLines), stretch: true }, [[C.ink], [C.sky]]),
  { id: 'chevrons', name: { de: 'Fischgrät', en: 'Chevrons' }, words: [...PATTERN_WORDS, 'chevron', 'fischgrät', 'zickzack', 'zigzag'], colors: [C.mint, C.navy], make: fixed(chevrons), stretch: true },
  ...variants({ id: 'plus', name: { de: 'Pluszeichen', en: 'Plus signs' }, words: [...PATTERN_WORDS, 'plus', 'kreuz', 'cross'], make: fixed(plusses), stretch: true }, [[C.ink], [C.violet]]),
  { id: 'speed-lines', name: { de: 'Tempolinien', en: 'Speed lines' }, words: [...PATTERN_WORDS, 'tempo', 'speed', 'bewegung', 'motion', 'linien', 'lines', 'comic'], colors: [C.ink], make: speedLines, seeded: true, wide: true, stretch: true },
]

// ---- Confetti and sparkles -----------------------------------------------------------------------------------------

const PARTY = [C.coral, C.sun, C.mint, C.sky, C.violet, C.rose]
const PASTEL = ['#f7b2ad', '#f9dc8c', '#a8e0c6', '#a9cdf6', '#c9b6f5', '#ffc9dc']

function sparkle(cx: number, cy: number, r: number, thin = 0.28): string {
  const pts: Point[] = []
  for (let i = 0; i < 8; i++) pts.push(polar(cx, cy, i % 2 ? r * thin : r, (Math.PI * i) / 4))
  return smoothClosed(pts, 0.35)
}

const confetti = (mode: 'mix' | 'dots' | 'strips' | 'burst') => (seed: number, colors: string[]) => {
  const rand = seeded(seed)
  const parts: string[][] = colors.map(() => [])
  const count = mode === 'burst' ? 46 : 40
  for (let i = 0; i < count; i++) {
    let x = 6 + rand() * 188
    let y = 6 + rand() * 128
    if (mode === 'burst') {
      const a = rand() * Math.PI * 2
      const r = 14 + Math.pow(rand(), 0.7) * 54
      ;[x, y] = polar(100, 70, r, a)
    }
    const color = parts[i % colors.length]
    const kind = mode === 'dots' ? 0 : mode === 'strips' ? 1 : Math.floor(rand() * 3)
    const turn = rand() * Math.PI
    if (kind === 0) color.push(ellipse(x, y, 2 + rand() * 2.4))
    else if (kind === 1) {
      const w = 3 + rand() * 3
      const h = 9 + rand() * 6
      const corners: Point[] = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([px, py]) => [x + px * Math.cos(turn) - py * Math.sin(turn), y + px * Math.sin(turn) + py * Math.cos(turn)])
      color.push(poly(corners))
    } else {
      color.push(stroke(sample((t) => [x - 7 * Math.cos(turn) + 14 * t * Math.cos(turn) + 2.4 * Math.sin(Math.PI * 3 * t) * -Math.sin(turn), y - 7 * Math.sin(turn) + 14 * t * Math.sin(turn) + 2.4 * Math.sin(Math.PI * 3 * t) * Math.cos(turn)], 18), 2.2))
    }
  }
  return g(200, 140, parts.map((list, i) => one(list.join(''), colors[i])))
}

const sparkles = (count: number) => (seed: number, colors: string[]) => {
  const rand = seeded(seed)
  if (count === 1) return g(100, 100, [one(sparkle(50, 50, 50), colors[0])])
  if (count === 3) return g(100, 100, [one(sparkle(38, 58, 38), colors[0]), one(sparkle(80, 20, 18), colors[1 % colors.length]), one(sparkle(82, 78, 12), colors[2 % colors.length])])
  return g(200, 140, colors.map((color) => one(Array.from({ length: Math.ceil(count / colors.length) }, () => sparkle(10 + rand() * 180, 10 + rand() * 120, 4 + rand() * 9)).join(''), color)))
}

const twinkle = (colors: string[]) => g(100, 100, [one(rect(46, 0, 8, 100, 4) + rect(0, 46, 100, 8, 4), colors[0]), one(ellipse(18, 18, 5) + ellipse(82, 18, 5) + ellipse(18, 82, 5) + ellipse(82, 82, 5), colors[1 % colors.length])])

const CONFETTI_WORDS = ['konfetti', 'confetti', 'party', 'feier', 'celebration', 'geburtstag', 'birthday', 'fest']
const SPARKLE_WORDS = ['funkeln', 'sparkle', 'glitzer', 'glitter', 'stern', 'star', 'magie', 'magic', 'neu', 'new']

const CONFETTI: OwnItem[] = [
  { id: 'confetti', name: { de: 'Konfetti', en: 'Confetti' }, words: CONFETTI_WORDS, colors: PARTY, make: confetti('mix'), seeded: true, stretch: true },
  { id: 'confetti-pastel', name: { de: 'Konfetti in Pastell', en: 'Pastel confetti' }, words: [...CONFETTI_WORDS, 'pastell', 'pastel'], colors: PASTEL, make: confetti('mix'), seeded: true, stretch: true },
  { id: 'confetti-dots', name: { de: 'Konfettipunkte', en: 'Confetti dots' }, words: [...CONFETTI_WORDS, 'punkte', 'dots'], colors: PARTY, make: confetti('dots'), seeded: true, stretch: true },
  { id: 'confetti-strips', name: { de: 'Konfettistreifen', en: 'Confetti strips' }, words: [...CONFETTI_WORDS, 'streifen', 'strips'], colors: [C.sun, C.coral, C.sky], make: confetti('strips'), seeded: true, stretch: true },
  { id: 'confetti-gold', name: { de: 'Goldkonfetti', en: 'Gold confetti' }, words: [...CONFETTI_WORDS, 'gold', 'silvester', 'new year', 'hochzeit', 'wedding'], colors: ['#d4a72c', '#f2d27a', '#b8862b'], make: confetti('mix'), seeded: true, stretch: true },
  { id: 'confetti-burst', name: { de: 'Konfettiknall', en: 'Confetti burst' }, words: [...CONFETTI_WORDS, 'knall', 'burst', 'explosion'], colors: PARTY, make: confetti('burst'), seeded: true },
  ...variants({ id: 'sparkle', name: { de: 'Funkeln', en: 'Sparkle' }, words: SPARKLE_WORDS, make: sparkles(1) }, [[C.sun], [C.ink], [C.white]]),
  ...variants({ id: 'sparkles', name: { de: 'Drei Funken', en: 'Three sparkles' }, words: SPARKLE_WORDS, make: sparkles(3) }, [[C.sun, C.coral, C.sky], [C.ink, C.ink, C.ink]]),
  { id: 'sparkle-scatter', name: { de: 'Sternenstaub', en: 'Stardust' }, words: [...SPARKLE_WORDS, 'staub', 'dust', 'himmel', 'sky', 'nacht', 'night'], colors: [C.sun, C.white], make: sparkles(16), seeded: true, stretch: true },
  { id: 'twinkle', name: { de: 'Glanzkreuz', en: 'Twinkle' }, words: [...SPARKLE_WORDS, 'kreuz', 'cross', 'glanz', 'shine'], colors: [C.sun, C.coral], make: fixed(twinkle) },
]

// ---- Rays ------------------------------------------------------------------------------------------------------------

const rays = (count: number, around: 'full' | 'half' | 'corner', core = false) => (_seed: number, colors: string[]) => {
  const span = around === 'full' ? Math.PI * 2 : around === 'half' ? Math.PI : Math.PI / 2
  const start = around === 'full' ? 0 : around === 'half' ? -Math.PI / 2 : Math.PI / 2
  const [cx, cy, r, w, h] = around === 'full' ? [50, 50, 50, 100, 100] : around === 'half' ? [100, 100, 100, 200, 100] : [0, 0, 100, 100, 100]
  // Cut the rays to their circle: each ray is a wedge of the circle.
  const wedges = Array.from({ length: count }, (_, i) => {
    const a0 = start + (span * i) / count
    const a1 = a0 + span / count / 2
    const [x0, y0] = polar(cx, cy, r, a0)
    const [x1, y1] = polar(cx, cy, r, a1)
    return `M${num(cx)} ${num(cy)}L${num(x0)} ${num(y0)}A${r} ${r} 0 0 1 ${num(x1)} ${num(y1)}Z`
  })
  const paths = [one(wedges.join(''), colors[0])]
  if (core) paths.push(one(ellipse(cx, cy, r * 0.34), colors[1 % colors.length]))
  return g(w, h, paths)
}

const burstLines = (count: number) => (_seed: number, colors: string[]) =>
  g(100, 100, [one(Array.from({ length: count }, (_, i) => stroke([polar(50, 50, 22, (Math.PI * 2 * i) / count), polar(50, 50, 48, (Math.PI * 2 * i) / count)], 3.4)).join(''), colors[0])])

const RAY_WORDS = ['strahlen', 'rays', 'sunburst', 'strahlenkranz', 'sonne', 'sun', 'retro', 'kranz']

const RAYS: OwnItem[] = [
  ...variants({ id: 'rays-12', name: { de: 'Strahlenkranz 12', en: 'Sunburst 12' }, words: RAY_WORDS, make: rays(12, 'full') }, [[C.sun], [C.ink]]),
  ...variants({ id: 'rays-24', name: { de: 'Strahlenkranz 24', en: 'Sunburst 24' }, words: RAY_WORDS, make: rays(24, 'full') }, [[C.coral], [C.sky]]),
  ...variants({ id: 'rays-36', name: { de: 'Feiner Strahlenkranz', en: 'Fine sunburst' }, words: RAY_WORDS, make: rays(36, 'full') }, [[C.peach], [C.violet]]),
  ...variants({ id: 'rays-half', name: { de: 'Halber Strahlenkranz', en: 'Half sunburst' }, words: [...RAY_WORDS, 'halb', 'half', 'aufgang', 'sunrise'], make: rays(16, 'half'), wide: true }, [[C.sun], [C.coral]]),
  { id: 'rays-corner', name: { de: 'Strahlen aus der Ecke', en: 'Rays from a corner' }, words: [...RAY_WORDS, 'ecke', 'corner'], colors: [C.sun], make: rays(6, 'corner') },
  ...variants({ id: 'sun', name: { de: 'Sonne mit Strahlen', en: 'Sun with rays' }, words: [...RAY_WORDS, 'sommer', 'summer'], make: rays(16, 'full', true) }, [[C.sun, C.coral], [C.peach, C.sun]]),
  ...variants({ id: 'burst-lines', name: { de: 'Strahlenlinien', en: 'Ray lines' }, words: [...RAY_WORDS, 'linien', 'lines', 'comic', 'blitz'], make: burstLines(16) }, [[C.ink], [C.coral]]),
]

export const OWN_GROUPS: OwnGroup[] = [
  { id: 'gradients', name: { de: 'Verläufe', en: 'Gradients' }, items: GRADIENTS },
  { id: 'blobs', name: { de: 'Flecken', en: 'Blobs' }, items: BLOBS },
  { id: 'waves', name: { de: 'Wellen', en: 'Waves' }, items: WAVES },
  { id: 'circles', name: { de: 'Kreise und Bögen', en: 'Circles and arcs' }, items: CIRCLES },
  { id: 'patterns', name: { de: 'Muster', en: 'Patterns' }, items: PATTERNS },
  { id: 'confetti', name: { de: 'Konfetti und Funkeln', en: 'Confetti and sparkles' }, items: CONFETTI },
  { id: 'rays', name: { de: 'Strahlen', en: 'Rays' }, items: RAYS },
]
