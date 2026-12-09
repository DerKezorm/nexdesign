/**
 * The graphics nexdesign draws itself, part 2: the decorations the built-in templates use, as elements of their
 * own (tape, torn paper, tickets, seals, badges, labels, frame lines, dividers) and the hand-drawn pieces (brush
 * strokes, squiggles, arrows and underlines). Every path is drawn here.
 */
import { ellipse, num, poly, polar, rect, ring, sample, seeded, smoothClosed, smoothPoints, stroke, type Point } from './geometry'
import { C } from './own'
import type { GraphicData, GraphicPath, OwnGroup, OwnItem } from './types'

const one = (d: string, fill: string, rule = false): GraphicPath => (rule ? { d, fill, rule: 'evenodd' } : { d, fill })
const g = (w: number, h: number, paths: GraphicPath[]): GraphicData => ({ view: [w, h], paths: paths.filter((p) => p.d) })

// ---- Tape --------------------------------------------------------------------------------------------------------------

/** A strip of tape 120 × 30 with torn, jagged short ends. */
function tapeOutline(rand: () => number): Point[] {
  const left: Point[] = []
  const right: Point[] = []
  for (let i = 0; i <= 8; i++) {
    const y = (30 * i) / 8
    left.push([2 + rand() * 4 - (i % 2 ? 2 : 0), y])
    right.push([118 - rand() * 4 + (i % 2 ? 2 : 0), 30 - y])
  }
  return [...left, ...right]
}

const tape = (pattern: 'plain' | 'stripes' | 'dots' | 'grid' | 'hearts') => (seed: number, colors: string[]) => {
  const rand = seeded(seed)
  const outline = tapeOutline(rand)
  const paths = [one(poly(outline), colors[0])]
  const ink = colors[1] ?? colors[0]
  if (pattern === 'stripes') paths.push(one(Array.from({ length: 9 }, (_, i) => poly([[10 + i * 12, 0], [16 + i * 12, 0], [10 + i * 12, 30], [4 + i * 12, 30]])).join(''), ink))
  if (pattern === 'dots') paths.push(one(Array.from({ length: 18 }, (_, i) => ellipse(12 + (i % 9) * 12 + (i >= 9 ? 6 : 0), i >= 9 ? 21 : 9, 2.4)).join(''), ink))
  if (pattern === 'grid') paths.push(one([...Array.from({ length: 9 }, (_, i) => rect(10 + i * 12, 0, 1.4, 30)), rect(6, 9, 108, 1.4), rect(6, 20, 108, 1.4)].join(''), ink))
  if (pattern === 'hearts') {
    const heart = (x: number, y: number) => `M${num(x)} ${num(y + 3)}C${num(x - 5)} ${num(y - 1)} ${num(x - 2)} ${num(y - 5)} ${num(x)} ${num(y - 2)}C${num(x + 2)} ${num(y - 5)} ${num(x + 5)} ${num(y - 1)} ${num(x)} ${num(y + 3)}Z`
    paths.push(one(Array.from({ length: 6 }, (_, i) => heart(16 + i * 18, i % 2 ? 19 : 13)).join(''), ink))
  }
  return g(120, 30, paths)
}

const TAPE_WORDS = ['klebeband', 'tape', 'washi', 'klebestreifen', 'masking tape', 'scrapbook', 'collage']

const TAPES: OwnItem[] = [
  { id: 'tape', name: { de: 'Klebeband', en: 'Tape' }, words: TAPE_WORDS, colors: ['#efe6cfd9'], make: tape('plain'), seeded: true, size: 0.4 },
  { id: 'tape-white', name: { de: 'Klebeband weiß', en: 'White tape' }, words: [...TAPE_WORDS, 'weiß', 'white'], colors: ['#ffffffcc'], make: tape('plain'), seeded: true, size: 0.4 },
  { id: 'tape-pink', name: { de: 'Klebeband rosa', en: 'Pink tape' }, words: [...TAPE_WORDS, 'rosa', 'pink'], colors: ['#ffb3c8d9'], make: tape('plain'), seeded: true, size: 0.4 },
  { id: 'tape-mint', name: { de: 'Klebeband Minze', en: 'Mint tape' }, words: [...TAPE_WORDS, 'minze', 'mint', 'grün', 'green'], colors: ['#a8e0c6d9'], make: tape('plain'), seeded: true, size: 0.4 },
  { id: 'tape-stripes', name: { de: 'Klebeband gestreift', en: 'Striped tape' }, words: [...TAPE_WORDS, 'streifen', 'stripes'], colors: ['#fff4d6e6', '#ff8fb1cc'], make: tape('stripes'), seeded: true, size: 0.4 },
  { id: 'tape-stripes-blue', name: { de: 'Klebeband blau gestreift', en: 'Blue striped tape' }, words: [...TAPE_WORDS, 'streifen', 'stripes', 'blau', 'blue'], colors: ['#ffffffe6', '#3b9cffcc'], make: tape('stripes'), seeded: true, size: 0.4 },
  { id: 'tape-dots', name: { de: 'Klebeband gepunktet', en: 'Dotted tape' }, words: [...TAPE_WORDS, 'punkte', 'dots'], colors: ['#ffd98ae6', '#ffffffd9'], make: tape('dots'), seeded: true, size: 0.4 },
  { id: 'tape-grid', name: { de: 'Klebeband kariert', en: 'Checked tape' }, words: [...TAPE_WORDS, 'karo', 'grid', 'kariert'], colors: ['#d8e8f7e6', '#3b9cff99'], make: tape('grid'), seeded: true, size: 0.4 },
  { id: 'tape-hearts', name: { de: 'Klebeband mit Herzen', en: 'Tape with hearts' }, words: [...TAPE_WORDS, 'herz', 'heart', 'liebe', 'love'], colors: ['#fde2e8e6', '#ff6b5e'], make: tape('hearts'), seeded: true, size: 0.4 },
  { id: 'tape-kraft', name: { de: 'Klebeband Kraftpapier', en: 'Kraft tape' }, words: [...TAPE_WORDS, 'kraftpapier', 'kraft', 'braun', 'brown'], colors: ['#c9a27ae6'], make: tape('plain'), seeded: true, size: 0.4 },
]

// ---- Torn paper --------------------------------------------------------------------------------------------------------

function rough(rand: () => number, from: Point, to: Point, teeth: number, depth: number, normal: Point): Point[] {
  return Array.from({ length: teeth + 1 }, (_, i) => {
    const t = i / teeth
    const d = (i === 0 || i === teeth ? 0.3 : rand()) * depth
    return [from[0] + (to[0] - from[0]) * t + normal[0] * d, from[1] + (to[1] - from[1]) * t + normal[1] * d]
  })
}

const torn = (edges: 'top' | 'bottom' | 'both' | 'all', ratio: number) => (seed: number, colors: string[]) => {
  const rand = seeded(seed)
  const w = 200
  const h = 200 * ratio
  const depth = 7
  const top = edges === 'top' || edges === 'both' || edges === 'all' ? rough(rand, [0, depth], [w, depth], 40, -depth, [0, 1]) : [[0, 0], [w, 0]] as Point[]
  const right = edges === 'all' ? rough(rand, [w - depth, 0], [w - depth, h], Math.round(h / 6), -depth, [-1, 0]).slice(1, -1) : []
  const bottom = edges === 'bottom' || edges === 'both' || edges === 'all' ? rough(rand, [w, h - depth], [0, h - depth], 40, -depth, [0, -1]) : [[w, h], [0, h]] as Point[]
  const left = edges === 'all' ? rough(rand, [depth, h], [depth, 0], Math.round(h / 6), -depth, [1, 0]).slice(1, -1) : []
  const paths = [one(poly([...top, ...right, ...bottom, ...left]), colors[0])]
  // A thin lighter line along a torn edge, the fibres of the paper.
  if (colors[1] && edges !== 'all') {
    const line = edges === 'top' ? top : bottom
    paths.push(one(stroke(line, 1.6), colors[1]))
  }
  return g(w, h, paths)
}

const TORN_WORDS = ['riss', 'gerissen', 'torn', 'papier', 'paper', 'zettel', 'notiz', 'note', 'collage']

const TORN: OwnItem[] = [
  { id: 'torn-bottom', name: { de: 'Papier unten gerissen', en: 'Paper torn at the bottom' }, words: [...TORN_WORDS, 'unten', 'bottom'], colors: [C.white, '#e9e4d8'], make: torn('bottom', 0.4), seeded: true, wide: true, stretch: true },
  { id: 'torn-top', name: { de: 'Papier oben gerissen', en: 'Paper torn at the top' }, words: [...TORN_WORDS, 'oben', 'top'], colors: [C.white, '#e9e4d8'], make: torn('top', 0.4), seeded: true, wide: true, stretch: true },
  { id: 'torn-strip', name: { de: 'Papierstreifen', en: 'Paper strip' }, words: [...TORN_WORDS, 'streifen', 'strip', 'band'], colors: [C.white], make: torn('both', 0.22), seeded: true, wide: true, stretch: true },
  { id: 'torn-strip-cream', name: { de: 'Papierstreifen creme', en: 'Cream paper strip' }, words: [...TORN_WORDS, 'streifen', 'strip', 'creme', 'cream'], colors: [C.cream], make: torn('both', 0.22), seeded: true, wide: true, stretch: true },
  { id: 'torn-strip-kraft', name: { de: 'Streifen Kraftpapier', en: 'Kraft paper strip' }, words: [...TORN_WORDS, 'streifen', 'strip', 'kraft', 'braun', 'brown'], colors: [C.kraft], make: torn('both', 0.22), seeded: true, wide: true, stretch: true },
  { id: 'torn-piece', name: { de: 'Papierstück', en: 'Scrap of paper' }, words: [...TORN_WORDS, 'stück', 'piece', 'schnipsel', 'scrap'], colors: [C.white], make: torn('all', 0.7), seeded: true },
  { id: 'torn-piece-cream', name: { de: 'Papierstück creme', en: 'Cream scrap of paper' }, words: [...TORN_WORDS, 'stück', 'piece', 'creme', 'cream'], colors: [C.cream], make: torn('all', 0.7), seeded: true },
  { id: 'torn-piece-black', name: { de: 'Papierstück schwarz', en: 'Black scrap of paper' }, words: [...TORN_WORDS, 'stück', 'piece', 'schwarz', 'black'], colors: [C.ink], make: torn('all', 0.7), seeded: true },
]

// ---- Tickets --------------------------------------------------------------------------------------------------------------

function ticketPath(w: number, h: number, r: number): string {
  const m = h / 2
  return `M0 0H${w}V${num(m - r)}A${r} ${r} 0 0 0 ${w} ${num(m + r)}V${h}H0V${num(m + r)}A${r} ${r} 0 0 0 0 ${num(m - r)}Z`
}

function couponPath(w: number, h: number, r: number): string {
  return `M${r} 0H${w - r}A${r} ${r} 0 0 0 ${w} ${r}V${h - r}A${r} ${r} 0 0 0 ${w - r} ${h}H${r}A${r} ${r} 0 0 0 0 ${h - r}V${r}A${r} ${r} 0 0 0 ${r} 0Z`
}

function zigzagTicket(w: number, h: number, teeth: number): string {
  const left: Point[] = []
  const right: Point[] = []
  const step = h / teeth
  for (let i = 0; i <= teeth; i++) {
    left.push([i % 2 ? 5 : 0, h - i * step])
    right.push([i % 2 ? w - 5 : w, i * step])
  }
  return poly([...right, ...left])
}

const ticket = (kind: 'notch' | 'stub' | 'coupon' | 'zigzag') => (_seed: number, colors: string[]) => {
  const w = 200
  const h = 90
  const paths: GraphicPath[] = []
  if (kind === 'coupon') paths.push(one(couponPath(w, h, 12), colors[0]))
  else if (kind === 'zigzag') paths.push(one(zigzagTicket(w, h, 18), colors[0]))
  else paths.push(one(ticketPath(w, h, 12), colors[0]))
  const ink = colors[1]
  if (ink && kind === 'stub') paths.push(one(Array.from({ length: 9 }, (_, i) => ellipse(150, 8 + i * 9.25, 1.6)).join(''), ink))
  if (ink && kind === 'coupon') paths.push(one(Array.from({ length: 22 }, (_, i) => rect(14 + i * 8, 10, 4.5, 1.5)).join('') + Array.from({ length: 22 }, (_, i) => rect(14 + i * 8, 78.5, 4.5, 1.5)).join(''), ink))
  if (ink && kind === 'notch') paths.push(one(rect(20, 14, 160, 62, 6) + rect(23, 17, 154, 56, 4), ink, true))
  return g(w, h, paths)
}

const TICKET_WORDS = ['ticket', 'eintrittskarte', 'karte', 'gutschein', 'voucher', 'coupon', 'kino', 'cinema', 'konzert', 'concert']

const TICKETS: OwnItem[] = [
  { id: 'ticket', name: { de: 'Ticket', en: 'Ticket' }, words: TICKET_WORDS, colors: [C.sun], make: ticket('notch'), size: 0.5 },
  { id: 'ticket-frame', name: { de: 'Ticket mit Rahmen', en: 'Ticket with a frame' }, words: [...TICKET_WORDS, 'rahmen', 'frame'], colors: [C.coral, C.white], make: ticket('notch'), size: 0.5 },
  { id: 'ticket-stub', name: { de: 'Ticket mit Abriss', en: 'Ticket with a stub' }, words: [...TICKET_WORDS, 'abriss', 'stub', 'perforiert'], colors: [C.navy, C.white], make: ticket('stub'), size: 0.5 },
  { id: 'ticket-stub-cream', name: { de: 'Ticket mit Abriss creme', en: 'Cream ticket with a stub' }, words: [...TICKET_WORDS, 'abriss', 'stub', 'creme', 'cream'], colors: [C.cream, C.ink], make: ticket('stub'), size: 0.5 },
  { id: 'coupon', name: { de: 'Gutschein', en: 'Coupon' }, words: [...TICKET_WORDS, 'rabatt', 'discount'], colors: [C.mint, C.white], make: ticket('coupon'), size: 0.5 },
  { id: 'ticket-zigzag', name: { de: 'Ticket mit Zackenrand', en: 'Ticket with zigzag edges' }, words: [...TICKET_WORDS, 'zacken', 'zigzag'], colors: [C.rose], make: ticket('zigzag'), size: 0.5 },
]

// ---- Seals and badges ------------------------------------------------------------------------------------------------

function scallop(cx: number, cy: number, r: number, bumps: number, depth: number): string {
  const pts: Point[] = []
  const steps = bumps * 10
  for (let i = 0; i < steps; i++) {
    const a = (Math.PI * 2 * i) / steps
    pts.push(polar(cx, cy, r * (1 - depth) + r * depth * Math.cos(bumps * a), a))
  }
  return poly(pts)
}

function starburst(cx: number, cy: number, r: number, points: number, inner: number): string {
  return poly(Array.from({ length: points * 2 }, (_, i) => polar(cx, cy, i % 2 ? r * inner : r, (Math.PI * i) / points)))
}

function stamp(w: number, h: number, r: number): string {
  // A postage stamp: a rectangle whose edges are bitten by half circles.
  let d = rect(0, 0, w, h)
  const holes: string[] = []
  const across = Math.round(w / (r * 3))
  const down = Math.round(h / (r * 3))
  for (let i = 0; i <= across; i++) {
    const x = (w * i) / across
    holes.push(ellipse(x, 0, r), ellipse(x, h, r))
  }
  for (let i = 1; i < down; i++) {
    const y = (h * i) / down
    holes.push(ellipse(0, y, r), ellipse(w, y, r))
  }
  d += holes.join('')
  return d
}

const seal = (kind: 'scallop' | 'burst' | 'ring' | 'rosette' | 'stamp' | 'burst-ring') => (_seed: number, colors: string[]) => {
  const second = colors[1] ?? C.white
  if (kind === 'scallop') return g(100, 100, [one(scallop(50, 50, 50, 16, 0.06), colors[0])])
  if (kind === 'burst') return g(100, 100, [one(starburst(50, 50, 50, 20, 0.84), colors[0])])
  if (kind === 'burst-ring') return g(100, 100, [one(starburst(50, 50, 50, 24, 0.86), colors[0]), one(ring(50, 50, 36, 2.2), second, true)])
  if (kind === 'ring') return g(100, 100, [one(scallop(50, 50, 50, 22, 0.05), colors[0]), one(ring(50, 50, 40, 2.4) + ring(50, 50, 34, 1.2), second, true)])
  if (kind === 'stamp') return g(100, 120, [one(stamp(100, 120, 4), colors[0], true), one(rect(10, 10, 80, 100) + rect(13, 13, 74, 94), second, true)])
  // A rosette: a seal with two ribbon tails below it.
  return g(100, 140, [
    one(poly([[30, 70], [48, 82], [40, 138], [30, 124], [18, 130]]) + poly([[70, 70], [52, 82], [60, 138], [70, 124], [82, 130]]), second),
    one(scallop(50, 50, 50, 18, 0.07), colors[0]),
    one(ring(50, 50, 36, 2.4), second, true),
  ])
}

const SEAL_WORDS = ['siegel', 'seal', 'plakette', 'badge', 'stempel', 'stamp', 'aktion', 'sale', 'angebot', 'offer']

const SEALS: OwnItem[] = [
  { id: 'seal-scallop', name: { de: 'Wellensiegel', en: 'Scalloped seal' }, words: [...SEAL_WORDS, 'welle', 'scallop', 'rund', 'round'], colors: [C.coral], make: seal('scallop'), size: 0.3 },
  { id: 'seal-scallop-dark', name: { de: 'Wellensiegel dunkel', en: 'Dark scalloped seal' }, words: [...SEAL_WORDS, 'welle', 'scallop', 'dunkel', 'dark'], colors: [C.navy], make: seal('scallop'), size: 0.3 },
  { id: 'seal-burst', name: { de: 'Sternsiegel', en: 'Starburst seal' }, words: [...SEAL_WORDS, 'stern', 'star', 'burst', 'zacken'], colors: [C.sun], make: seal('burst'), size: 0.3 },
  { id: 'seal-burst-red', name: { de: 'Sternsiegel rot', en: 'Red starburst seal' }, words: [...SEAL_WORDS, 'stern', 'star', 'burst', 'rot', 'red'], colors: ['#e5383b'], make: seal('burst'), size: 0.3 },
  { id: 'seal-burst-ring', name: { de: 'Sternsiegel mit Ring', en: 'Starburst seal with a ring' }, words: [...SEAL_WORDS, 'stern', 'star', 'ring'], colors: [C.violet, C.white], make: seal('burst-ring'), size: 0.3 },
  { id: 'seal-ring', name: { de: 'Siegel mit Ring', en: 'Seal with rings' }, words: [...SEAL_WORDS, 'ring', 'qualität', 'quality'], colors: [C.mint, C.white], make: seal('ring'), size: 0.3 },
  { id: 'seal-gold', name: { de: 'Goldsiegel', en: 'Gold seal' }, words: [...SEAL_WORDS, 'gold', 'urkunde', 'certificate', 'preis', 'award'], colors: ['#d4a72c', '#fff3c4'], make: seal('ring'), size: 0.3 },
  { id: 'rosette', name: { de: 'Rosette', en: 'Rosette' }, words: [...SEAL_WORDS, 'rosette', 'preis', 'award', 'gewinner', 'winner', 'schleife', 'ribbon'], colors: [C.sky, C.navy], make: seal('rosette'), size: 0.3 },
  { id: 'rosette-red', name: { de: 'Rosette rot', en: 'Red rosette' }, words: [...SEAL_WORDS, 'rosette', 'preis', 'award', 'rot', 'red'], colors: [C.coral, '#b8322b'], make: seal('rosette'), size: 0.3 },
  { id: 'stamp', name: { de: 'Briefmarke', en: 'Postage stamp' }, words: [...SEAL_WORDS, 'briefmarke', 'post', 'postage'], colors: [C.cream, C.coral], make: seal('stamp'), size: 0.3 },
]

const badge = (kind: 'circle' | 'shield' | 'hexagon' | 'banner' | 'laurel' | 'circle-dashed') => (_seed: number, colors: string[]) => {
  const second = colors[1] ?? C.white
  if (kind === 'circle') return g(100, 100, [one(ellipse(50, 50, 50), colors[0]), one(ring(50, 50, 44, 2) + ring(50, 50, 39, 1), second, true)])
  if (kind === 'circle-dashed') {
    const dashes = Array.from({ length: 28 }, (_, i) => stroke([polar(50, 50, 42, (Math.PI * 2 * i) / 28), polar(50, 50, 42, (Math.PI * 2 * (i + 0.5)) / 28)], 2, true)).join('')
    return g(100, 100, [one(ellipse(50, 50, 50), colors[0]), one(dashes, second)])
  }
  if (kind === 'shield') {
    const shield = 'M50 0C64 8 80 10 96 10V46C96 76 76 92 50 104C24 92 4 76 4 46V10C20 10 36 8 50 0Z'
    const inner = 'M50 8C62 14 76 17 88 17V46C88 71 71 85 50 95C29 85 12 71 12 46V17C24 17 38 14 50 8Z'
    return g(100, 104, [one(shield, colors[0]), one(inner + 'M50 12C61 18 73 20 84 20V46C84 69 69 81 50 90C31 81 16 69 16 46V20C27 20 39 18 50 12Z', second, true)])
  }
  if (kind === 'hexagon') {
    const hex = (r: number) => poly(Array.from({ length: 6 }, (_, i) => polar(43.3, 50, r, (Math.PI * i) / 3)))
    return g(87, 100, [one(hex(50), colors[0]), one(hex(43) + hex(40), second, true)])
  }
  if (kind === 'banner') {
    return g(140, 100, [
      one(ellipse(70, 46, 46), colors[0]),
      one(poly([[0, 52], [14, 46], [14, 52]]) + poly([[140, 52], [126, 46], [126, 52]]), colors[2] ?? '#00000040'),
      one(poly([[0, 52], [140, 52], [128, 64], [140, 76], [0, 76], [12, 64]]), second),
    ])
  }
  // A laurel wreath: leaves along two arcs.
  const leaves: string[] = []
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const a = side * (Math.PI * 0.2 + (Math.PI * 0.7 * i) / 8) + Math.PI
      const [x, y] = polar(50, 50, 42, a)
      const dir = a + side * Math.PI * 0.5
      const tip: Point = [x + Math.sin(dir) * 13, y - Math.cos(dir) * 13]
      const ox = Math.cos(dir) * 4.2
      const oy = Math.sin(dir) * 4.2
      leaves.push(smoothClosed([[x, y], [(x + tip[0]) / 2 + ox, (y + tip[1]) / 2 + oy], tip, [(x + tip[0]) / 2 - ox, (y + tip[1]) / 2 - oy]], 0.8))
    }
  }
  const stems = [-1, 1].map((side) => stroke(sample((t) => polar(50, 50, 42, Math.PI + side * (Math.PI * 0.15 + Math.PI * 0.78 * t)), 30), 2)).join('')
  return g(100, 100, [one(leaves.join('') + stems, colors[0])])
}

const BADGE_WORDS = ['abzeichen', 'badge', 'plakette', 'emblem', 'logo', 'wappen']

const BADGES: OwnItem[] = [
  { id: 'badge-circle', name: { de: 'Rundes Abzeichen', en: 'Round badge' }, words: [...BADGE_WORDS, 'rund', 'round', 'kreis', 'circle'], colors: [C.navy, C.sun], make: badge('circle'), size: 0.3 },
  { id: 'badge-circle-light', name: { de: 'Rundes Abzeichen hell', en: 'Light round badge' }, words: [...BADGE_WORDS, 'rund', 'round', 'hell', 'light'], colors: [C.cream, C.coral], make: badge('circle'), size: 0.3 },
  { id: 'badge-dashed', name: { de: 'Abzeichen mit Stichen', en: 'Stitched badge' }, words: [...BADGE_WORDS, 'naht', 'stitch', 'aufnäher', 'patch'], colors: [C.mint, C.white], make: badge('circle-dashed'), size: 0.3 },
  { id: 'badge-shield', name: { de: 'Wappenschild', en: 'Shield' }, words: [...BADGE_WORDS, 'schild', 'shield', 'verein', 'club', 'sport'], colors: [C.coral, C.white], make: badge('shield'), size: 0.3 },
  { id: 'badge-shield-dark', name: { de: 'Wappenschild dunkel', en: 'Dark shield' }, words: [...BADGE_WORDS, 'schild', 'shield', 'verein', 'club', 'dunkel', 'dark'], colors: [C.ink, C.sun], make: badge('shield'), size: 0.3 },
  { id: 'badge-hexagon', name: { de: 'Sechseckiges Abzeichen', en: 'Hexagon badge' }, words: [...BADGE_WORDS, 'sechseck', 'hexagon'], colors: [C.violet, C.white], make: badge('hexagon'), size: 0.3 },
  { id: 'badge-banner', name: { de: 'Abzeichen mit Band', en: 'Badge with a banner' }, words: [...BADGE_WORDS, 'band', 'banner', 'schleife', 'ribbon'], colors: [C.sky, C.coral, '#b8322b'], make: badge('banner'), size: 0.36 },
  { id: 'laurel', name: { de: 'Lorbeerkranz', en: 'Laurel wreath' }, words: [...BADGE_WORDS, 'lorbeer', 'laurel', 'kranz', 'wreath', 'sieger', 'winner', 'preis', 'award', 'blätter', 'leaves'], colors: [C.ink], make: badge('laurel'), size: 0.36 },
  { id: 'laurel-gold', name: { de: 'Lorbeerkranz gold', en: 'Gold laurel wreath' }, words: [...BADGE_WORDS, 'lorbeer', 'laurel', 'kranz', 'wreath', 'gold'], colors: ['#c99a2e'], make: badge('laurel'), size: 0.36 },
]

// ---- Labels and banners -------------------------------------------------------------------------------------------

const label = (kind: 'tag' | 'ribbon' | 'flag' | 'pill' | 'sign' | 'price' | 'bracket' | 'folded' | 'notched') => (_seed: number, colors: string[]) => {
  const second = colors[1] ?? C.white
  switch (kind) {
    case 'tag':
      return g(160, 80, [one('M40 0H152A8 8 0 0 1 160 8V72A8 8 0 0 1 152 80H40L0 40Z' + ellipse(26, 40, 6), colors[0], true), one(ring(26, 40, 9, 2.4), second, true)])
    case 'price':
      return g(100, 140, [one('M50 0L100 36V132A8 8 0 0 1 92 140H8A8 8 0 0 1 0 132V36Z' + ellipse(50, 30, 7), colors[0], true)])
    case 'ribbon':
      return g(200, 60, [
        one(poly([[0, 14], [30, 14], [30, 54], [0, 54], [12, 34]]) + poly([[200, 14], [170, 14], [170, 54], [200, 54], [188, 34]]), second),
        one(poly([[20, 46], [30, 54], [30, 46]]) + poly([[180, 46], [170, 54], [170, 46]]), colors[2] ?? second),
        one(rect(20, 6, 160, 40), colors[0]),
      ])
    case 'flag':
      return g(200, 50, [one(poly([[0, 0], [200, 0], [184, 25], [200, 50], [0, 50]]), colors[0])])
    case 'pill':
      return g(200, 56, [one(rect(0, 0, 200, 56, 28), colors[0]), one(rect(6, 6, 188, 44, 22) + rect(8, 8, 184, 40, 20), second, true)])
    case 'sign':
      return g(200, 70, [one(poly([[0, 0], [170, 0], [200, 35], [170, 70], [0, 70]]), colors[0])])
    case 'bracket':
      return g(200, 70, [one('M14 0H186A14 14 0 0 0 200 14V56A14 14 0 0 0 186 70H14A14 14 0 0 0 0 56V14A14 14 0 0 0 14 0Z', colors[0])])
    case 'folded':
      return g(200, 70, [one(poly([[0, 0], [188, 0], [188, 58], [0, 58]]), colors[0]), one(poly([[188, 0], [200, 12], [200, 70], [188, 58]]), second)])
    case 'notched':
      return g(200, 60, [one(poly([[0, 0], [200, 0], [190, 30], [200, 60], [0, 60], [10, 30]]), colors[0])])
  }
}

const LABEL_WORDS = ['etikett', 'label', 'schild', 'sign', 'band', 'banner', 'titel', 'title', 'überschrift', 'heading']

const LABELS: OwnItem[] = [
  { id: 'label-tag', name: { de: 'Anhänger', en: 'Gift tag' }, words: [...LABEL_WORDS, 'anhänger', 'tag', 'geschenk', 'gift'], colors: [C.kraft, C.white], make: label('tag'), size: 0.4 },
  { id: 'label-price', name: { de: 'Preisschild', en: 'Price tag' }, words: [...LABEL_WORDS, 'preis', 'price', 'sale', 'verkauf'], colors: [C.coral], make: label('price'), size: 0.3 },
  { id: 'label-ribbon', name: { de: 'Schleifenband', en: 'Ribbon banner' }, words: [...LABEL_WORDS, 'schleife', 'ribbon'], colors: [C.coral, '#d9534a', '#a83a32'], make: label('ribbon'), wide: true },
  { id: 'label-ribbon-blue', name: { de: 'Schleifenband blau', en: 'Blue ribbon banner' }, words: [...LABEL_WORDS, 'schleife', 'ribbon', 'blau', 'blue'], colors: [C.sky, '#2a6fc0', '#1d4f8c'], make: label('ribbon'), wide: true },
  { id: 'label-flag', name: { de: 'Wimpelband', en: 'Pennant banner' }, words: [...LABEL_WORDS, 'wimpel', 'pennant', 'fahne', 'flag'], colors: [C.navy], make: label('flag'), wide: true, stretch: true },
  { id: 'label-notched', name: { de: 'Band mit Kerben', en: 'Notched banner' }, words: [...LABEL_WORDS, 'kerbe', 'notch'], colors: [C.sun], make: label('notched'), wide: true, stretch: true },
  { id: 'label-pill', name: { de: 'Pille mit Rand', en: 'Pill with a border' }, words: [...LABEL_WORDS, 'pille', 'pill', 'knopf', 'button'], colors: [C.mint, C.white], make: label('pill'), wide: true },
  { id: 'label-sign', name: { de: 'Wegweiser', en: 'Signpost' }, words: [...LABEL_WORDS, 'wegweiser', 'pfeil', 'arrow', 'richtung', 'direction'], colors: [C.violet], make: label('sign'), wide: true },
  { id: 'label-bracket', name: { de: 'Etikett mit Hohlecken', en: 'Label with hollow corners' }, words: [...LABEL_WORDS, 'ecken', 'corners', 'vintage'], colors: [C.cream], make: label('bracket'), wide: true },
  { id: 'label-folded', name: { de: 'Gefaltetes Band', en: 'Folded banner' }, words: [...LABEL_WORDS, 'gefaltet', 'folded', 'ecke', 'corner'], colors: [C.coral, '#b8322b'], make: label('folded'), wide: true },
]

// ---- Frame lines and dividers ------------------------------------------------------------------------------------------

const frameLine = (kind: 'single' | 'double' | 'round' | 'corners' | 'dashed' | 'dotted' | 'circle' | 'circle-double' | 'arch') => (_seed: number, colors: string[]) => {
  const c = colors[0]
  switch (kind) {
    case 'single':
      return g(100, 100, [one(rect(0, 0, 100, 100) + rect(2, 2, 96, 96), c, true)])
    case 'double':
      return g(100, 100, [one(rect(0, 0, 100, 100) + rect(2, 2, 96, 96) + rect(5, 5, 90, 90) + rect(6, 6, 88, 88), c, true)])
    case 'round':
      return g(100, 100, [one(rect(0, 0, 100, 100, 12) + rect(2, 2, 96, 96, 10), c, true)])
    case 'corners': {
      const k = 18
      const t = 2.4
      return g(100, 100, [one([rect(0, 0, k, t), rect(0, 0, t, k), rect(100 - k, 0, k, t), rect(100 - t, 0, t, k), rect(0, 100 - t, k, t), rect(0, 100 - k, t, k), rect(100 - k, 100 - t, k, t), rect(100 - t, 100 - k, t, k)].join(''), c)])
    }
    case 'dashed': {
      const parts: string[] = []
      for (let i = 0; i < 10; i++) parts.push(rect(i * 10 + 1, 0, 6, 1.8), rect(i * 10 + 1, 98.2, 6, 1.8), rect(0, i * 10 + 1, 1.8, 6), rect(98.2, i * 10 + 1, 1.8, 6))
      return g(100, 100, [one(parts.join(''), c)])
    }
    case 'dotted': {
      const parts: string[] = []
      for (let i = 0; i <= 20; i++) parts.push(ellipse(i * 5, 1.2, 1.2), ellipse(i * 5, 98.8, 1.2))
      for (let i = 1; i < 20; i++) parts.push(ellipse(1.2, i * 5, 1.2), ellipse(98.8, i * 5, 1.2))
      return g(100, 100, [one(parts.join(''), c)])
    }
    case 'circle':
      return g(100, 100, [one(ring(50, 50, 50, 1.6), c, true)])
    case 'circle-double':
      return g(100, 100, [one(ring(50, 50, 50, 1.6) + ring(50, 50, 46, 0.8), c, true)])
    case 'arch':
      return g(100, 140, [one('M0 140V50A50 50 0 0 1 100 50V140Z' + 'M2 138V50A48 48 0 0 1 98 50V138Z', c, true)])
  }
}

const FRAME_WORDS = ['rahmen', 'frame', 'rahmenlinie', 'border', 'rand', 'kontur', 'outline', 'linie', 'line']

const FRAME_LINES: OwnItem[] = [
  { id: 'frame-single', name: { de: 'Rahmenlinie', en: 'Frame line' }, words: [...FRAME_WORDS, 'eckig', 'square'], colors: [C.ink], make: frameLine('single'), stretch: true, size: 0.6 },
  { id: 'frame-double', name: { de: 'Doppelte Rahmenlinie', en: 'Double frame line' }, words: [...FRAME_WORDS, 'doppelt', 'double'], colors: [C.ink], make: frameLine('double'), stretch: true, size: 0.6 },
  { id: 'frame-white', name: { de: 'Rahmenlinie weiß', en: 'White frame line' }, words: [...FRAME_WORDS, 'weiß', 'white', 'foto', 'photo'], colors: [C.white], make: frameLine('single'), stretch: true, size: 0.6 },
  { id: 'frame-round', name: { de: 'Runde Rahmenlinie', en: 'Rounded frame line' }, words: [...FRAME_WORDS, 'abgerundet', 'rounded'], colors: [C.ink], make: frameLine('round'), size: 0.6 },
  { id: 'frame-corners', name: { de: 'Eckmarken', en: 'Corner marks' }, words: [...FRAME_WORDS, 'ecken', 'corners', 'marken'], colors: [C.ink], make: frameLine('corners'), stretch: true, size: 0.6 },
  { id: 'frame-dashed', name: { de: 'Gestrichelter Rahmen', en: 'Dashed frame' }, words: [...FRAME_WORDS, 'gestrichelt', 'dashed', 'ausschneiden', 'cut'], colors: [C.ink], make: frameLine('dashed'), size: 0.6 },
  { id: 'frame-dotted', name: { de: 'Gepunkteter Rahmen', en: 'Dotted frame' }, words: [...FRAME_WORDS, 'gepunktet', 'dotted', 'punkte', 'dots'], colors: [C.coral], make: frameLine('dotted'), size: 0.6 },
  { id: 'frame-circle', name: { de: 'Kreislinie', en: 'Circle line' }, words: [...FRAME_WORDS, 'kreis', 'circle', 'rund', 'round'], colors: [C.ink], make: frameLine('circle'), size: 0.5 },
  { id: 'frame-circle-double', name: { de: 'Doppelte Kreislinie', en: 'Double circle line' }, words: [...FRAME_WORDS, 'kreis', 'circle', 'doppelt', 'double'], colors: [C.ink], make: frameLine('circle-double'), size: 0.5 },
  { id: 'frame-arch', name: { de: 'Bogenlinie', en: 'Arch line' }, words: [...FRAME_WORDS, 'bogen', 'arch', 'tor'], colors: [C.ink], make: frameLine('arch'), size: 0.5 },
]

const divider = (kind: 'dot' | 'diamond' | 'dots' | 'dashed' | 'dotline' | 'wavy' | 'zigzag' | 'ornament' | 'tapered' | 'double' | 'star' | 'heart') => (_seed: number, colors: string[]) => {
  const c = colors[0]
  const accent = colors[1] ?? c
  switch (kind) {
    case 'dot':
      return g(200, 12, [one(rect(0, 5.2, 88, 1.6) + rect(112, 5.2, 88, 1.6), c), one(ellipse(100, 6, 5), accent)])
    case 'diamond':
      return g(200, 14, [one(rect(0, 6.2, 86, 1.6) + rect(114, 6.2, 86, 1.6), c), one(poly([[100, 0], [107, 7], [100, 14], [93, 7]]), accent)])
    case 'dots':
      return g(200, 10, [one(rect(0, 4.2, 76, 1.6) + rect(124, 4.2, 76, 1.6), c), one(ellipse(88, 5, 3) + ellipse(100, 5, 3) + ellipse(112, 5, 3), accent)])
    case 'dashed':
      return g(200, 4, [one(Array.from({ length: 20 }, (_, i) => rect(i * 10, 0, 6, 4)).join(''), c)])
    case 'dotline':
      return g(200, 5, [one(Array.from({ length: 26 }, (_, i) => ellipse(2.5 + i * 7.8, 2.5, 2.5)).join(''), c)])
    case 'wavy':
      return g(200, 14, [one(stroke(sample((t) => [3 + 194 * t, 7 + 4 * Math.sin(Math.PI * 2 * 8 * t)], 160), 2.2), c)])
    case 'zigzag':
      return g(200, 12, [one(stroke(Array.from({ length: 25 }, (_, i) => [2 + i * 8.17, i % 2 ? 2 : 10] as Point), 2, true), c)])
    case 'ornament': {
      const curl = (dir: number) =>
        stroke(sample((t) => {
          const a = Math.PI * 2.2 * t
          const r = 9 * (1 - t * 0.6)
          return [100 + dir * (12 + 60 * (1 - t) + r * Math.sin(a) * 0.4), 10 - r * Math.cos(a) * (t > 0.6 ? 1 : 0.2)]
        }, 60), (t) => 2.4 * (1 - t * 0.6))
      return g(200, 22, [one(curl(-1) + curl(1) + rect(0, 9.4, 26, 1.2) + rect(174, 9.4, 26, 1.2), c), one(poly([[100, 3], [106, 10], [100, 17], [94, 10]]), accent)])
    }
    case 'tapered':
      return g(200, 6, [one(stroke([[2, 3], [100, 3], [198, 3]], (t) => 0.4 + 5 * Math.sin(Math.PI * t)), c)])
    case 'double':
      return g(200, 7, [one(rect(0, 0, 200, 1.8) + rect(0, 5.2, 200, 1.8), c)])
    case 'star': {
      const star = poly(Array.from({ length: 10 }, (_, i) => polar(100, 9, i % 2 ? 3.6 : 9, (Math.PI * i) / 5)))
      return g(200, 18, [one(rect(0, 8.2, 84, 1.6) + rect(116, 8.2, 84, 1.6), c), one(star, accent)])
    }
    case 'heart':
      return g(200, 16, [one(rect(0, 7.2, 84, 1.6) + rect(116, 7.2, 84, 1.6), c), one('M100 15C88 8 90 0 95.5 1C98 1.5 99.3 3 100 4.5C100.7 3 102 1.5 104.5 1C110 0 112 8 100 15Z', accent)])
  }
}

const DIVIDER_WORDS = ['trenner', 'trennlinie', 'divider', 'linie', 'line', 'separator', 'abschnitt', 'section']

const DIVIDERS: OwnItem[] = [
  { id: 'divider-dot', name: { de: 'Trenner mit Punkt', en: 'Divider with a dot' }, words: [...DIVIDER_WORDS, 'punkt', 'dot'], colors: [C.ink, C.coral], make: divider('dot'), wide: true },
  { id: 'divider-diamond', name: { de: 'Trenner mit Raute', en: 'Divider with a diamond' }, words: [...DIVIDER_WORDS, 'raute', 'diamond'], colors: [C.ink, C.ink], make: divider('diamond'), wide: true },
  { id: 'divider-dots', name: { de: 'Trenner mit drei Punkten', en: 'Divider with three dots' }, words: [...DIVIDER_WORDS, 'punkte', 'dots'], colors: [C.ink, C.sun], make: divider('dots'), wide: true },
  { id: 'divider-star', name: { de: 'Trenner mit Stern', en: 'Divider with a star' }, words: [...DIVIDER_WORDS, 'stern', 'star'], colors: [C.ink, '#d4a72c'], make: divider('star'), wide: true },
  { id: 'divider-heart', name: { de: 'Trenner mit Herz', en: 'Divider with a heart' }, words: [...DIVIDER_WORDS, 'herz', 'heart', 'liebe', 'love', 'hochzeit', 'wedding'], colors: [C.ink, C.coral], make: divider('heart'), wide: true },
  { id: 'divider-ornament', name: { de: 'Ornament', en: 'Ornament' }, words: [...DIVIDER_WORDS, 'ornament', 'schnörkel', 'flourish', 'elegant', 'vintage'], colors: [C.ink, C.ink], make: divider('ornament'), wide: true },
  { id: 'divider-dashed', name: { de: 'Gestrichelte Linie', en: 'Dashed line' }, words: [...DIVIDER_WORDS, 'gestrichelt', 'dashed'], colors: [C.ink], make: divider('dashed'), wide: true, stretch: true },
  { id: 'divider-dotline', name: { de: 'Punktlinie', en: 'Dotted line' }, words: [...DIVIDER_WORDS, 'punkte', 'dots', 'gepunktet', 'dotted'], colors: [C.ink], make: divider('dotline'), wide: true },
  { id: 'divider-wavy', name: { de: 'Wellenlinie fein', en: 'Fine wavy line' }, words: [...DIVIDER_WORDS, 'welle', 'wavy', 'wave'], colors: [C.ink], make: divider('wavy'), wide: true, stretch: true },
  { id: 'divider-zigzag', name: { de: 'Zickzacklinie', en: 'Zigzag line' }, words: [...DIVIDER_WORDS, 'zickzack', 'zigzag'], colors: [C.ink], make: divider('zigzag'), wide: true, stretch: true },
  { id: 'divider-tapered', name: { de: 'Spitz auslaufende Linie', en: 'Tapered line' }, words: [...DIVIDER_WORDS, 'spitz', 'tapered', 'elegant'], colors: [C.ink], make: divider('tapered'), wide: true, stretch: true },
  { id: 'divider-double', name: { de: 'Doppellinie', en: 'Double line' }, words: [...DIVIDER_WORDS, 'doppelt', 'double'], colors: [C.ink], make: divider('double'), wide: true, stretch: true },
]

// ---- By hand: brush strokes, squiggles, arrows, underlines -------------------------------------------------------------

/** A brush stroke along points: a body with ragged edges and a few dry streaks at its end. */
function brush(rand: () => number, points: Point[], width: number, dry = true): string {
  const line = smoothPoints(points, 14)
  const jitter = Array.from({ length: line.length }, () => 0.82 + rand() * 0.3)
  const body = stroke(line, (t) => width * jitter[Math.min(jitter.length - 1, Math.round(t * (jitter.length - 1)))] * (t < 0.06 ? 0.55 + t * 7 : t > 0.9 ? 1 - (t - 0.9) * 4 : 1))
  if (!dry) return body
  const streaks: string[] = []
  for (let i = 0; i < 3; i++) {
    const offset = (rand() - 0.5) * width * 0.8
    const from = Math.floor(line.length * (0.55 + rand() * 0.2))
    const part = line.slice(from).map(([x, y], k, list): Point => {
      const next = list[Math.min(list.length - 1, k + 1)]
      const prev = list[Math.max(0, k - 1)]
      const dx = next[0] - prev[0]
      const dy = next[1] - prev[1]
      const len = Math.hypot(dx, dy) || 1
      return [x - (dy / len) * offset, y + (dx / len) * offset + 0]
    })
    const extra = part.length > 1 ? [...part, [part[part.length - 1][0] + (part[part.length - 1][0] - part[part.length - 2][0]) * 3, part[part.length - 1][1]] as Point] : part
    streaks.push(stroke(extra, (t) => width * 0.12 * (1 - t)))
  }
  return body + streaks.join('')
}

const brushStroke = (shape: 'straight' | 'swoosh' | 'circle' | 'dab' | 'wave' | 'marker') => (seed: number, colors: string[]) => {
  const rand = seeded(seed)
  const c = colors[0]
  switch (shape) {
    case 'straight':
      return g(200, 40, [one(brush(rand, [[10, 22], [70, 19], [130, 21], [190, 18]], 26), c)])
    case 'swoosh':
      return g(200, 60, [one(brush(rand, [[10, 48], [60, 38], [120, 24], [190, 12]], 22), c)])
    case 'wave':
      return g(200, 50, [one(brush(rand, [[10, 30], [55, 14], [100, 30], [145, 40], [190, 22]], 18), c)])
    case 'circle': {
      const start = rand() * Math.PI
      const pts = sample((t) => polar(60, 56, 46 + 4 * Math.sin(t * 9), start + Math.PI * 2.15 * t), 40)
      return g(120, 112, [one(stroke(pts, (t) => 9 * (t < 0.08 ? 0.4 + t * 7.5 : t > 0.85 ? 1 - (t - 0.85) * 5 : 1) * (0.85 + rand() * 0.25)), c)])
    }
    case 'dab': {
      const pts: Point[] = Array.from({ length: 10 }, (_, i) => polar(40, 30, 26 + rand() * 6, (Math.PI * 2 * i) / 10))
      pts.forEach((p, i) => (p[0] = 40 + (p[0] - 40) * (1.4 + (i % 2) * 0.1)))
      return g(84, 60, [one(smoothClosed(pts), c)])
    }
    case 'marker': {
      const top = rough(rand, [2, 4], [198, 6], 24, 2.4, [0, 1])
      const bottom = rough(rand, [198, 30], [2, 28], 24, 2.4, [0, -1])
      return g(200, 34, [one(poly([...top, ...bottom]), c)])
    }
  }
}

const BRUSH_WORDS = ['pinsel', 'brush', 'pinselstrich', 'brush stroke', 'farbe', 'paint', 'strich', 'stroke', 'von hand', 'hand drawn']

const BRUSHES: OwnItem[] = [
  { id: 'brush', name: { de: 'Pinselstrich', en: 'Brush stroke' }, words: BRUSH_WORDS, colors: [C.coral], make: brushStroke('straight'), seeded: true, wide: true },
  { id: 'brush-dark', name: { de: 'Pinselstrich dunkel', en: 'Dark brush stroke' }, words: [...BRUSH_WORDS, 'schwarz', 'black'], colors: [C.ink], make: brushStroke('straight'), seeded: true, wide: true },
  { id: 'brush-swoosh', name: { de: 'Pinselschwung', en: 'Brush swoosh' }, words: [...BRUSH_WORDS, 'schwung', 'swoosh'], colors: [C.sun], make: brushStroke('swoosh'), seeded: true, wide: true },
  { id: 'brush-wave', name: { de: 'Pinselwelle', en: 'Brush wave' }, words: [...BRUSH_WORDS, 'welle', 'wave'], colors: [C.sky], make: brushStroke('wave'), seeded: true, wide: true },
  { id: 'brush-circle', name: { de: 'Pinselkreis', en: 'Brush circle' }, words: [...BRUSH_WORDS, 'kreis', 'circle', 'einkreisen', 'ring'], colors: [C.coral], make: brushStroke('circle'), seeded: true, size: 0.4 },
  { id: 'brush-circle-dark', name: { de: 'Pinselkreis dunkel', en: 'Dark brush circle' }, words: [...BRUSH_WORDS, 'kreis', 'circle', 'schwarz', 'black'], colors: [C.ink], make: brushStroke('circle'), seeded: true, size: 0.4 },
  { id: 'brush-dab', name: { de: 'Farbtupfer', en: 'Paint dab' }, words: [...BRUSH_WORDS, 'tupfer', 'dab', 'klecks'], colors: [C.mint], make: brushStroke('dab'), seeded: true, size: 0.3 },
  { id: 'brush-dab-pink', name: { de: 'Farbtupfer rosa', en: 'Pink paint dab' }, words: [...BRUSH_WORDS, 'tupfer', 'dab', 'rosa', 'pink'], colors: [C.rose], make: brushStroke('dab'), seeded: true, size: 0.3 },
  { id: 'marker', name: { de: 'Textmarker', en: 'Highlighter' }, words: [...BRUSH_WORDS, 'marker', 'textmarker', 'highlighter', 'hervorheben', 'highlight'], colors: ['#ffe14d'], make: brushStroke('marker'), seeded: true, wide: true, stretch: true },
  { id: 'marker-pink', name: { de: 'Textmarker rosa', en: 'Pink highlighter' }, words: [...BRUSH_WORDS, 'marker', 'textmarker', 'highlighter', 'rosa', 'pink'], colors: ['#ff8fb1'], make: brushStroke('marker'), seeded: true, wide: true, stretch: true },
]

const hand = (rand: () => number, points: Point[], width: number) => stroke(smoothPoints(points.map(([x, y]) => [x + (rand() - 0.5) * 1.2, y + (rand() - 0.5) * 1.2]), 10), (t) => width * (0.75 + 0.35 * Math.sin(Math.PI * t)))

const squiggle = (kind: 'loops' | 'spiral' | 'scribble' | 'zigzag' | 'curl' | 'heart' | 'star' | 'swirl' | 'cloud' | 'lines') => (seed: number, colors: string[]) => {
  const rand = seeded(seed)
  const c = colors[0]
  switch (kind) {
    case 'loops':
      return g(200, 50, [one(hand(rand, sample((t) => [10 + 170 * t + 14 * Math.cos(Math.PI * 2 * 6 * t + Math.PI), 25 + 14 * Math.sin(Math.PI * 2 * 6 * t + Math.PI)], 220), 3.2), c)])
    case 'spiral':
      return g(100, 100, [one(hand(rand, sample((t) => polar(50, 50, 4 + 42 * t, Math.PI * 2 * 3.2 * t), 160), 3.4), c)])
    case 'scribble': {
      const pts: Point[] = Array.from({ length: 18 }, (_, i) => [10 + (i / 17) * 140 + (rand() - 0.5) * 20, i % 2 ? 12 + rand() * 12 : 52 + rand() * 12])
      return g(160, 76, [one(hand(rand, pts, 3), c)])
    }
    case 'zigzag':
      return g(200, 40, [one(hand(rand, Array.from({ length: 13 }, (_, i) => [6 + i * 15.6, i % 2 ? 8 : 32] as Point), 3.4), c)])
    case 'curl':
      return g(160, 70, [one(hand(rand, sample((t) => {
        const a = Math.PI * 2 * 1.15 * t
        return [10 + 140 * t + 22 * Math.sin(a) * Math.sin(Math.PI * t), 40 - 26 * Math.sin(a * 0.5 + 0.2) * Math.sin(Math.PI * t)]
      }, 120), 3.2), c)])
    case 'heart':
      return g(100, 90, [one(hand(rand, sample((t) => {
        const a = Math.PI * 2 * t * 1.05
        return [50 + 40 * Math.pow(Math.sin(a), 3), 40 - (32 * Math.cos(a) - 12 * Math.cos(2 * a) - 5 * Math.cos(3 * a) - 2 * Math.cos(4 * a))]
      }, 120), 3.4), c)])
    case 'star':
      return g(100, 96, [one(hand(rand, [...Array.from({ length: 11 }, (_, i) => polar(50, 52, i % 2 ? 20 : 46, (Math.PI * i) / 5)), polar(50, 52, 44, Math.PI * 0.1)], 3.2), c)])
    case 'swirl':
      return g(120, 100, [one(hand(rand, sample((t) => {
        const r = 44 * (1 - t) + 4
        return [60 + r * Math.cos(Math.PI * 2 * 2.2 * t) * 1.1, 50 + r * Math.sin(Math.PI * 2 * 2.2 * t) * 0.9]
      }, 160), 3.4), c)])
    case 'cloud': {
      const bumps = 7
      return g(160, 90, [one(hand(rand, sample((t) => {
        const a = Math.PI * 2 * t
        const r = 1 + 0.18 * Math.abs(Math.sin(bumps * a))
        return [80 + 66 * r * Math.cos(a), 45 + 32 * r * Math.sin(a)]
      }, 200), 3), c)])
    }
    case 'lines':
      return g(100, 60, [one([0, 1, 2].map((i) => hand(rand, [[10 + i * 30, 50], [22 + i * 30, 10]], 4)).join(''), c)])
  }
}

const SQUIGGLE_WORDS = ['kringel', 'squiggle', 'gekritzel', 'doodle', 'von hand', 'hand drawn', 'skizze', 'sketch']

const SQUIGGLES: OwnItem[] = [
  { id: 'squiggle-loops', name: { de: 'Schlaufen', en: 'Loops' }, words: [...SQUIGGLE_WORDS, 'schlaufe', 'loop'], colors: [C.ink], make: squiggle('loops'), seeded: true, wide: true },
  { id: 'squiggle-spiral', name: { de: 'Spirale', en: 'Spiral' }, words: [...SQUIGGLE_WORDS, 'spirale', 'spiral'], colors: [C.ink], make: squiggle('spiral'), seeded: true, size: 0.3 },
  { id: 'squiggle-scribble', name: { de: 'Gekritzel', en: 'Scribble' }, words: [...SQUIGGLE_WORDS, 'kritzel', 'scribble'], colors: [C.coral], make: squiggle('scribble'), seeded: true, size: 0.35 },
  { id: 'squiggle-zigzag', name: { de: 'Zickzack von Hand', en: 'Hand-drawn zigzag' }, words: [...SQUIGGLE_WORDS, 'zickzack', 'zigzag'], colors: [C.sky], make: squiggle('zigzag'), seeded: true, wide: true },
  { id: 'squiggle-curl', name: { de: 'Schnörkel', en: 'Curl' }, words: [...SQUIGGLE_WORDS, 'schnörkel', 'curl', 'locke'], colors: [C.ink], make: squiggle('curl'), seeded: true, size: 0.35 },
  { id: 'squiggle-swirl', name: { de: 'Wirbel', en: 'Swirl' }, words: [...SQUIGGLE_WORDS, 'wirbel', 'swirl'], colors: [C.violet], make: squiggle('swirl'), seeded: true, size: 0.3 },
  { id: 'doodle-heart', name: { de: 'Herz von Hand', en: 'Hand-drawn heart' }, words: [...SQUIGGLE_WORDS, 'herz', 'heart', 'liebe', 'love'], colors: [C.coral], make: squiggle('heart'), seeded: true, size: 0.3 },
  { id: 'doodle-star', name: { de: 'Stern von Hand', en: 'Hand-drawn star' }, words: [...SQUIGGLE_WORDS, 'stern', 'star'], colors: [C.sun], make: squiggle('star'), seeded: true, size: 0.3 },
  { id: 'doodle-cloud', name: { de: 'Wolke von Hand', en: 'Hand-drawn cloud' }, words: [...SQUIGGLE_WORDS, 'wolke', 'cloud', 'gedanke', 'thought'], colors: [C.ink], make: squiggle('cloud'), seeded: true, size: 0.4 },
  { id: 'doodle-lines', name: { de: 'Akzentstriche', en: 'Accent strokes' }, words: [...SQUIGGLE_WORDS, 'striche', 'strokes', 'akzent', 'accent', 'betonen', 'emphasis'], colors: [C.ink], make: squiggle('lines'), seeded: true, size: 0.2 },
]

/** An arrow drawn by hand: its line through the points and a head of two short strokes at its end. */
function handArrow(rand: () => number, points: Point[], width: number, both = false): string {
  const line = smoothPoints(points, 12)
  const head = (tip: Point, from: Point) => {
    const a = Math.atan2(tip[1] - from[1], tip[0] - from[0])
    const len = width * 5
    const left: Point = [tip[0] - len * Math.cos(a - 0.5), tip[1] - len * Math.sin(a - 0.5)]
    const right: Point = [tip[0] - len * Math.cos(a + 0.5), tip[1] - len * Math.sin(a + 0.5)]
    return stroke([left, tip], width) + stroke([right, tip], width)
  }
  const n = line.length
  return hand(rand, points, width) + head(line[n - 1], line[Math.max(0, n - 5)]) + (both ? head(line[0], line[Math.min(n - 1, 4)]) : '')
}

const arrow = (kind: 'curve' | 'loop' | 'zigzag' | 'straight' | 'bend' | 'round' | 'double' | 'spiral' | 'wave' | 'up' | 'down' | 'u-turn') => (seed: number, colors: string[]) => {
  const rand = seeded(seed)
  const c = colors[0]
  const w = 3.2
  switch (kind) {
    case 'curve':
      return g(160, 80, [one(handArrow(rand, [[8, 70], [50, 22], [110, 14], [150, 34]], w), c)])
    case 'loop':
      return g(170, 90, [one(handArrow(rand, sample((t) => {
        const a = Math.PI * 2 * t
        return t < 0.35 ? [10 + 160 * t, 70 - 60 * t] : t < 0.65 ? [66 + 22 * Math.cos(a * 1.6 - 1), 46 + 22 * Math.sin(a * 1.6 - 1)] : [64 + 100 * (t - 0.65) / 0.35, 50 + 26 * (t - 0.65) / 0.35]
      }, 40), w), c)])
    case 'zigzag':
      return g(170, 60, [one(handArrow(rand, [[8, 50], [40, 12], [70, 46], [104, 14], [140, 34], [160, 20]], w), c)])
    case 'straight':
      return g(170, 24, [one(handArrow(rand, [[6, 12], [80, 11], [160, 13]], w), c)])
    case 'bend':
      return g(120, 100, [one(handArrow(rand, [[10, 10], [60, 12], [92, 30], [100, 90]], w), c)])
    case 'round':
      return g(100, 100, [one(handArrow(rand, sample((t) => polar(50, 50, 40, Math.PI * 0.2 + Math.PI * 1.6 * t), 30), w), c)])
    case 'double':
      return g(170, 60, [one(handArrow(rand, [[8, 44], [60, 14], [110, 14], [162, 44]], w, true), c)])
    case 'spiral':
      return g(170, 90, [one(handArrow(rand, sample((t) => [10 + 150 * t + 24 * Math.sin(Math.PI * 2 * 2 * t) * Math.sin(Math.PI * t), 50 - 26 * Math.cos(Math.PI * 2 * 2 * t) * Math.sin(Math.PI * t) - 10 * t], 60), w), c)])
    case 'wave':
      return g(170, 44, [one(handArrow(rand, sample((t) => [8 + 152 * t, 22 + 12 * Math.sin(Math.PI * 2 * 2 * t)], 40), w), c)])
    case 'up':
      return g(60, 140, [one(handArrow(rand, [[30, 130], [24, 80], [34, 40], [30, 10]], w), c)])
    case 'down':
      return g(110, 130, [one(handArrow(rand, [[10, 10], [60, 20], [90, 60], [70, 120]], w), c)])
    case 'u-turn':
      return g(130, 100, [one(handArrow(rand, [[14, 90], [14, 30], [64, 8], [112, 30], [112, 80]], w), c)])
  }
}

const ARROW_WORDS = ['pfeil', 'arrow', 'von hand', 'hand drawn', 'skizze', 'sketch', 'hinweis', 'pointer', 'zeigen']

const ARROWS: OwnItem[] = [
  { id: 'arrow-curve', name: { de: 'Bogenpfeil', en: 'Curved arrow' }, words: [...ARROW_WORDS, 'bogen', 'curve', 'gebogen'], colors: [C.ink], make: arrow('curve'), seeded: true, size: 0.35 },
  { id: 'arrow-loop', name: { de: 'Pfeil mit Schlaufe', en: 'Arrow with a loop' }, words: [...ARROW_WORDS, 'schlaufe', 'loop'], colors: [C.ink], make: arrow('loop'), seeded: true, size: 0.35 },
  { id: 'arrow-zigzag', name: { de: 'Zickzackpfeil', en: 'Zigzag arrow' }, words: [...ARROW_WORDS, 'zickzack', 'zigzag'], colors: [C.coral], make: arrow('zigzag'), seeded: true, size: 0.35 },
  { id: 'arrow-straight', name: { de: 'Gerader Pfeil von Hand', en: 'Straight hand-drawn arrow' }, words: [...ARROW_WORDS, 'gerade', 'straight'], colors: [C.ink], make: arrow('straight'), seeded: true, size: 0.35 },
  { id: 'arrow-bend', name: { de: 'Knickpfeil von Hand', en: 'Bent hand-drawn arrow' }, words: [...ARROW_WORDS, 'knick', 'bent', 'unten', 'down'], colors: [C.ink], make: arrow('bend'), seeded: true, size: 0.3 },
  { id: 'arrow-round', name: { de: 'Kreispfeil', en: 'Circular arrow' }, words: [...ARROW_WORDS, 'kreis', 'circle', 'wiederholen', 'repeat'], colors: [C.sky], make: arrow('round'), seeded: true, size: 0.3 },
  { id: 'arrow-double', name: { de: 'Doppelpfeil von Hand', en: 'Hand-drawn double arrow' }, words: [...ARROW_WORDS, 'doppelt', 'double', 'beide', 'both'], colors: [C.ink], make: arrow('double'), seeded: true, size: 0.35 },
  { id: 'arrow-spiral', name: { de: 'Spiralpfeil', en: 'Spiral arrow' }, words: [...ARROW_WORDS, 'spirale', 'spiral', 'kringel'], colors: [C.violet], make: arrow('spiral'), seeded: true, size: 0.35 },
  { id: 'arrow-wave', name: { de: 'Wellenpfeil', en: 'Wavy arrow' }, words: [...ARROW_WORDS, 'welle', 'wavy'], colors: [C.mint], make: arrow('wave'), seeded: true, size: 0.35 },
  { id: 'arrow-up', name: { de: 'Pfeil nach oben von Hand', en: 'Hand-drawn arrow up' }, words: [...ARROW_WORDS, 'oben', 'up', 'hoch'], colors: [C.ink], make: arrow('up'), seeded: true, size: 0.3 },
  { id: 'arrow-down', name: { de: 'Pfeil nach unten von Hand', en: 'Hand-drawn arrow down' }, words: [...ARROW_WORDS, 'unten', 'down', 'runter'], colors: [C.coral], make: arrow('down'), seeded: true, size: 0.3 },
  { id: 'arrow-u-turn', name: { de: 'Wendepfeil', en: 'U-turn arrow' }, words: [...ARROW_WORDS, 'wende', 'u-turn', 'zurück', 'back'], colors: [C.ink], make: arrow('u-turn'), seeded: true, size: 0.3 },
]

const underline = (kind: 'plain' | 'double' | 'wavy' | 'swoosh' | 'zigzag' | 'thick' | 'oval' | 'scribble' | 'arrow' | 'curved') => (seed: number, colors: string[]) => {
  const rand = seeded(seed)
  const c = colors[0]
  // Every roll moves the points a little and bends the curves another way: drawn by hand, never twice the same.
  const wobble = (points: Point[], by: number): Point[] => points.map(([x, y]) => [x, y + (rand() - 0.5) * by])
  const k = 0.8 + rand() * 0.4
  switch (kind) {
    case 'plain':
      return g(200, 16, [one(stroke(smoothPoints(wobble([[4, 10], [70, 7], [140, 8], [196, 5]], 3), 10), (t) => 4.2 * (1 - 0.5 * t)), c)])
    case 'double':
      return g(200, 24, [one(stroke(smoothPoints(wobble([[4, 8], [100, 6], [196, 7]], 3), 10), (t) => 3.6 * (1 - 0.5 * t)) + stroke(smoothPoints(wobble([[18, 19], [110, 17], [186, 18]], 3), 10), (t) => 3 * (1 - 0.5 * t)), c)])
    case 'wavy':
      return g(200, 20, [one(hand(rand, sample((t) => [6 + 188 * t, 10 + 5 * Math.sin(Math.PI * 2 * 5 * t)], 120), 3.4), c)])
    case 'swoosh':
      return g(200, 36, [one(stroke(sample((t) => [6 + 188 * t, 30 - 22 * k * Math.pow(t, 1.6 + k)], 60), (t) => 1.2 + 6 * Math.sin(Math.PI * Math.pow(t, 0.7))), c)])
    case 'curved':
      return g(200, 28, [one(stroke(sample((t) => [6 + 188 * t, 8 + 16 * k * Math.sin(Math.PI * Math.pow(t, k))], 60), (t) => 1.2 + 5 * Math.sin(Math.PI * t)), c)])
    case 'zigzag':
      return g(200, 18, [one(hand(rand, Array.from({ length: 21 }, (_, i) => [5 + i * 9.5, i % 2 ? 4 : 14] as Point), 2.6), c)])
    case 'thick': {
      const top = rough(rand, [2, 3], [198, 2], 24, 2.2, [0, 1])
      const bottom = rough(rand, [198, 16], [2, 18], 24, 2.2, [0, -1])
      return g(200, 20, [one(poly([...top, ...bottom]), c)])
    }
    case 'oval':
      return g(200, 80, [one(stroke(sample((t) => {
        const a = Math.PI * 2 * (1.06 + 0.1 * k) * t - Math.PI * (0.6 + 0.2 * k)
        return [100 + 94 * Math.cos(a) * (1 - t * 0.05 * k), 40 + 34 * Math.sin(a) * (1 + t * 0.07 * k)]
      }, 120), (t) => 3.6 * (t < 0.05 ? 0.4 + t * 12 : t > 0.9 ? 1 - (t - 0.9) * 6 : 1)), c)])
    case 'scribble':
      return g(200, 30, [one(hand(rand, Array.from({ length: 12 }, (_, i) => [6 + i * 17 + rand() * 4, i % 2 ? 6 + rand() * 4 : 22 + rand() * 4] as Point), 2.6), c)])
    case 'arrow':
      return g(200, 30, [one(handArrow(rand, [[6, 22], [80, 18], [150, 16], [192, 10]], 3.2), c)])
  }
}

const UNDERLINE_WORDS = ['unterstreichung', 'unterstreichen', 'underline', 'betonen', 'emphasis', 'von hand', 'hand drawn', 'linie', 'line']

const UNDERLINES: OwnItem[] = [
  { id: 'underline', name: { de: 'Unterstreichung', en: 'Underline' }, words: UNDERLINE_WORDS, colors: [C.coral], make: underline('plain'), seeded: true, wide: true },
  { id: 'underline-double', name: { de: 'Doppelt unterstrichen', en: 'Double underline' }, words: [...UNDERLINE_WORDS, 'doppelt', 'double'], colors: [C.ink], make: underline('double'), seeded: true, wide: true },
  { id: 'underline-wavy', name: { de: 'Wellig unterstrichen', en: 'Wavy underline' }, words: [...UNDERLINE_WORDS, 'welle', 'wavy'], colors: [C.sky], make: underline('wavy'), seeded: true, wide: true },
  { id: 'underline-swoosh', name: { de: 'Schwung', en: 'Swoosh' }, words: [...UNDERLINE_WORDS, 'schwung', 'swoosh'], colors: [C.coral], make: underline('swoosh'), seeded: true, wide: true },
  { id: 'underline-curved', name: { de: 'Lächeln', en: 'Smile curve' }, words: [...UNDERLINE_WORDS, 'bogen', 'curve', 'lächeln', 'smile'], colors: [C.sun], make: underline('curved'), seeded: true, wide: true },
  { id: 'underline-zigzag', name: { de: 'Zickzack unterstrichen', en: 'Zigzag underline' }, words: [...UNDERLINE_WORDS, 'zickzack', 'zigzag'], colors: [C.violet], make: underline('zigzag'), seeded: true, wide: true },
  { id: 'underline-thick', name: { de: 'Dicker Strich', en: 'Thick stroke' }, words: [...UNDERLINE_WORDS, 'dick', 'thick', 'marker'], colors: [C.sun], make: underline('thick'), seeded: true, wide: true, stretch: true },
  { id: 'underline-oval', name: { de: 'Einkreisen', en: 'Circle around' }, words: [...UNDERLINE_WORDS, 'einkreisen', 'circle', 'oval', 'markieren', 'mark'], colors: [C.coral], make: underline('oval'), seeded: true, wide: true, stretch: true },
  { id: 'underline-scribble', name: { de: 'Gekritzelt unterstrichen', en: 'Scribbled underline' }, words: [...UNDERLINE_WORDS, 'kritzel', 'scribble'], colors: [C.ink], make: underline('scribble'), seeded: true, wide: true },
  { id: 'underline-arrow', name: { de: 'Unterstreichung mit Pfeil', en: 'Underline with an arrow' }, words: [...UNDERLINE_WORDS, 'pfeil', 'arrow'], colors: [C.ink], make: underline('arrow'), seeded: true, wide: true },
]

export const DECO_GROUPS: OwnGroup[] = [
  { id: 'tape', name: { de: 'Klebeband', en: 'Tape' }, items: TAPES },
  { id: 'paper', name: { de: 'Papier und Tickets', en: 'Paper and tickets' }, items: [...TORN, ...TICKETS] },
  { id: 'seals', name: { de: 'Siegel und Abzeichen', en: 'Seals and badges' }, items: [...SEALS, ...BADGES] },
  { id: 'labels', name: { de: 'Etiketten und Bänder', en: 'Labels and banners' }, items: LABELS },
  { id: 'frames', name: { de: 'Rahmenlinien', en: 'Frame lines' }, items: FRAME_LINES },
  { id: 'dividers', name: { de: 'Trenner', en: 'Dividers' }, items: DIVIDERS },
  { id: 'brushes', name: { de: 'Pinselstriche', en: 'Brush strokes' }, items: BRUSHES },
  { id: 'squiggles', name: { de: 'Kringel', en: 'Squiggles' }, items: SQUIGGLES },
  { id: 'arrows', name: { de: 'Pfeile von Hand', en: 'Hand-drawn arrows' }, items: ARROWS },
  { id: 'underlines', name: { de: 'Unterstreichungen', en: 'Underlines' }, items: UNDERLINES },
]
