/**
 * The frames of "Rahmen" in their groups: every shape of "Formen" as a frame, film and photo, devices, paper, flowers,
 * blobs of colour, retro ornaments, letters and numbers, and grids of several frames. All drawn here.
 *
 * A single frame is a ``FrameSpec`` like those of ``render/frames.ts`` (its image in the ``slot`` part, parts before
 * and after it). A frame with several images (a film strip, a contact sheet) is a ``FrameSet``: parts around and one
 * frame per cell, placed together as a group; an image dragged onto a cell lands in that cell.
 */
import { FRAMES, roundedRect, type FrameSpec } from '../../render/frames'
import { blob, flower, leaf, scalloped, seeded, star, type Outline, type Pt } from '../../render/shapeGen'
import type { Named } from '../gallery'
import { FORMS } from './formData'

export type FrameGroupId = 'shapes' | 'photo' | 'devices' | 'paper' | 'flowers' | 'blobs' | 'retro' | 'letters' | 'grids'

export const FRAME_GROUPS: { id: FrameGroupId; name: Named }[] = [
  { id: 'shapes', name: { de: 'Einfache Formen', en: 'Basic shapes' } },
  { id: 'photo', name: { de: 'Film und Foto', en: 'Film and photo' } },
  { id: 'devices', name: { de: 'Geräte', en: 'Devices' } },
  { id: 'paper', name: { de: 'Papier', en: 'Paper' } },
  { id: 'flowers', name: { de: 'Blumen', en: 'Flowers' } },
  { id: 'blobs', name: { de: 'Farbkleckse', en: 'Blobs of color' } },
  { id: 'retro', name: { de: 'Retro und Ornamente', en: 'Retro and ornaments' } },
  { id: 'letters', name: { de: 'Buchstaben und Zahlen', en: 'Letters and numbers' } },
  { id: 'grids', name: { de: 'Raster', en: 'Grids' } },
]

export type Part = { d: string; fill: string }
/** A cell of a frame with several images: its box in the set's view, and its outline in that box. */
export type Cell = { x: number; y: number; w: number; h: number; shape?: 'rect' | 'ellipse' | 'path'; d?: string; view?: [number, number]; round?: number; turn?: number }
export type FrameSet = { view: [number, number]; before: Part[]; after: Part[]; cells: Cell[] }

export type GalleryFrame = {
  id: string
  group: FrameGroupId
  name: Named
  words: string[]
  /** A single frame; ``radius`` rounds its corners as a part of the shorter side. */
  spec?: FrameSpec & { radius?: number }
  /** A frame with several images. */
  set?: FrameSet
  /** The name on the screen comes from the language files (the frames of before). */
  legacy?: boolean
}

const list: GalleryFrame[] = []

const r = (v: number) => Math.round(v * 100) / 100

function words(de: string, en: string, more: string[]): string[] {
  return [...more, de.toLocaleLowerCase(), en.toLocaleLowerCase(), 'rahmen', 'frame']
}

/** A frame whose image fills ``slot``, with parts drawn before (under) and after (over) the image. */
function parts(group: FrameGroupId, id: string, de: string, en: string, more: string[], view: [number, number], slot: string, before: Part[] = [], after: Part[] = []): void {
  const spec: FrameSpec = {
    id,
    fields: before.length || after.length ? { shape: 'path', path: slot, view, paths: [...before, { d: slot, slot: true }, ...after], keepRatio: true } : { shape: 'path', path: slot, view },
    ratio: view[0] / view[1],
    words: [],
  }
  list.push({ id, group, name: { de, en }, words: words(de, en, more), spec })
}

function set(group: FrameGroupId, id: string, de: string, en: string, more: string[], frameSet: FrameSet): void {
  list.push({ id, group, name: { de, en }, words: words(de, en, [...more, 'mehrere', 'several', 'collage']), set: frameSet })
}

function ellipse(cx: number, cy: number, rx: number, ry: number): string {
  return `M${r(cx - rx)} ${r(cy)}A${r(rx)} ${r(ry)} 0 1 1 ${r(cx + rx)} ${r(cy)}A${r(rx)} ${r(ry)} 0 1 1 ${r(cx - rx)} ${r(cy)}Z`
}

function rect(x: number, y: number, w: number, h: number): string {
  return `M${r(x)} ${r(y)}H${r(x + w)}V${r(y + h)}H${r(x)}Z`
}

/** A rectangle the other way round: inside a clockwise outline it cuts a hole. */
function hole(x: number, y: number, w: number, h: number): string {
  return `M${r(x)} ${r(y)}V${r(y + h)}H${r(x + w)}V${r(y)}Z`
}

function poly(pts: Pt[]): string {
  return 'M' + pts.map(([x, y]) => `${r(x)} ${r(y)}`).join('L') + 'Z'
}

/** An outline of "Formen" moved and scaled into a box. */
function placed(outline: Outline, x: number, y: number, w: number, h: number): string {
  const sx = w / outline.view[0]
  const sy = h / outline.view[1]
  return outline.d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, a: string, b: string) => `${r(x + Number(a) * sx)} ${r(y + Number(b) * sy)}`)
}

// ---- Basic shapes: the frames of before and every shape of "Formen" ---------------------------------------------------

const LEGACY_GROUP: Record<string, FrameGroupId> = {
  circle: 'shapes',
  rect: 'shapes',
  round: 'shapes',
  triangle: 'shapes',
  diamond: 'shapes',
  hexagon: 'shapes',
  star: 'shapes',
  heart: 'shapes',
  arch: 'retro',
  drop: 'shapes',
  flower: 'flowers',
  blob1: 'blobs',
  blob2: 'blobs',
  blob3: 'blobs',
  phone: 'devices',
  tablet: 'devices',
  laptop: 'devices',
  monitor: 'devices',
  polaroid: 'photo',
  film: 'photo',
  letters: 'letters',
}
const LEGACY_NAMES: Record<string, Named> = {
  circle: { de: 'Kreis', en: 'Circle' },
  rect: { de: 'Rechteck', en: 'Rectangle' },
  round: { de: 'Abgerundet', en: 'Rounded' },
  triangle: { de: 'Dreieck', en: 'Triangle' },
  diamond: { de: 'Raute', en: 'Diamond' },
  hexagon: { de: 'Sechseck', en: 'Hexagon' },
  star: { de: 'Stern', en: 'Star' },
  heart: { de: 'Herz', en: 'Heart' },
  arch: { de: 'Bogen', en: 'Arch' },
  drop: { de: 'Tropfen', en: 'Drop' },
  flower: { de: 'Blume', en: 'Flower' },
  blob1: { de: 'Fleck 1', en: 'Blob 1' },
  blob2: { de: 'Fleck 2', en: 'Blob 2' },
  blob3: { de: 'Kiesel', en: 'Pebble' },
  phone: { de: 'Handy', en: 'Phone' },
  tablet: { de: 'Tablet', en: 'Tablet' },
  laptop: { de: 'Laptop', en: 'Laptop' },
  monitor: { de: 'Bildschirm', en: 'Monitor' },
  polaroid: { de: 'Sofortbild', en: 'Instant photo' },
  film: { de: 'Filmstreifen', en: 'Film strip' },
  letters: { de: 'Buchstaben', en: 'Letters' },
}
for (const spec of FRAMES) {
  const name = LEGACY_NAMES[spec.id] ?? { de: spec.id, en: spec.id }
  list.push({ id: spec.id, group: LEGACY_GROUP[spec.id] ?? 'shapes', name, words: words(name.de, name.en, spec.words), spec, legacy: true })
}

/** The shapes of "Formen" that make no sense as a frame: lines, the flowchart, the basic shapes already above. */
const SKIP_FORMS = new Set(['ring', 'square-ring', 'half-ring', 'quarter-ring', 'double-line'])
for (const form of FORMS) {
  if (!form.outline || form.group === 'lines' || form.group === 'flow' || form.ink || SKIP_FORMS.has(form.id)) continue
  const spec: FrameSpec & { radius?: number } = { id: `form-${form.id}`, fields: { shape: 'path', path: form.outline.d, view: form.outline.view }, ratio: form.outline.view[0] / form.outline.view[1], words: [], radius: form.radius }
  list.push({ id: spec.id, group: 'shapes', name: form.name, words: [...form.words, 'rahmen', 'frame'], spec })
}

// ---- Film and photo -----------------------------------------------------------------------------------------------------

const PAPER = '#ffffff'
const EDGE = '#d9d9e0'
const FILM = '#17171d'
const TAPE = '#f1e3a8cc'

function framed(x: number, y: number, w: number, h: number): Part[] {
  return [
    { d: rect(x, y, w, h), fill: EDGE },
    { d: rect(x + 0.6, y + 0.6, w - 1.2, h - 1.2), fill: PAPER },
  ]
}

parts('photo', 'instant-square', 'Sofortbild quadratisch', 'Square instant photo', ['sofortbild', 'polaroid', 'instant', 'foto', 'photo'], [100, 116], rect(7, 7, 86, 86), framed(0, 0, 100, 116))
parts('photo', 'instant-wide', 'Sofortbild breit', 'Wide instant photo', ['sofortbild', 'polaroid', 'instant', 'foto', 'photo', 'breit', 'wide'], [140, 112], rect(7, 7, 126, 82), framed(0, 0, 140, 112))
parts('photo', 'instant-mini', 'Sofortbild hoch', 'Tall instant photo', ['sofortbild', 'polaroid', 'instant', 'foto', 'photo', 'mini', 'hoch'], [86, 136], rect(6, 6, 74, 104), framed(0, 0, 86, 136))
parts('photo', 'instant-tape', 'Sofortbild mit Klebeband', 'Instant photo with tape', ['sofortbild', 'polaroid', 'klebeband', 'tape', 'foto', 'photo'], [100, 124], rect(7, 15, 86, 86), framed(0, 8, 100, 116), [{ d: poly([[30, 0], [72, 4], [70, 18], [28, 14]]), fill: TAPE }])
parts('photo', 'photo-border', 'Foto mit weißem Rand', 'Photo with a white border', ['foto', 'photo', 'rand', 'border', 'abzug', 'print'], [130, 100], rect(5, 5, 120, 90), framed(0, 0, 130, 100))
{
  const corner = (x: number, y: number, sx: number, sy: number) => poly([[x, y], [x + 22 * sx, y], [x, y + 22 * sy]])
  parts('photo', 'photo-corners', 'Foto mit Fotoecken', 'Photo with photo corners', ['fotoecken', 'photo corners', 'album', 'foto', 'photo', 'vintage'], [130, 100], rect(4, 4, 122, 92), [], [corner(0, 0, 1, 1), corner(130, 0, -1, 1), corner(130, 100, -1, -1), corner(0, 100, 1, -1)].map((d) => ({ d, fill: '#2a2a33' })))
}
parts('photo', 'photo-stack', 'Fotostapel', 'Stack of photos', ['stapel', 'stack', 'fotos', 'photos', 'abzüge', 'prints'], [140, 120], rect(14, 16, 112, 88), [
  { d: poly([[22, 0], [140, 14], [128, 120], [10, 106]]), fill: EDGE },
  { d: poly([[23, 1.4], [138.6, 15], [127, 118.6], [11.4, 105]]), fill: '#f4f4f6' },
  ...framed(8, 10, 124, 100),
])
parts('photo', 'slide', 'Dia', 'Slide', ['dia', 'slide', 'diapositiv', 'analog', 'retro'], [100, 100], roundedRect(18, 24, 64, 52, 3), [{ d: roundedRect(0, 0, 100, 100, 8), fill: '#ecebe4' }, { d: roundedRect(14, 20, 72, 60, 5), fill: '#c8c6bb' }])
{
  // A film strip: holes along both edges, one image per cell.
  const strip = (cells: number, vertical = false): FrameSet => {
    const cell = 100
    const gap = 8
    const len = cells * cell + (cells + 1) * gap
    const holes: string[] = []
    for (let x = 6; x + 8 <= len; x += 16) holes.push(hole(x, 6, 8, 8), hole(x, cell + 26, 8, 8))
    const body = rect(0, 0, len, cell + 40) + holes.join('')
    const out: FrameSet = { view: [len, cell + 40], before: [{ d: body, fill: FILM }], after: [], cells: Array.from({ length: cells }, (_, i) => ({ x: gap + i * (cell + gap), y: 20, w: cell, h: cell, shape: 'rect' as const })) }
    if (!vertical) return out
    return {
      view: [cell + 40, len],
      before: [{ d: rect(0, 0, cell + 40, len) + Array.from({ length: Math.floor((len - 14) / 16) + 1 }, (_, i) => hole(6, 6 + i * 16, 8, 8) + hole(cell + 26, 6 + i * 16, 8, 8)).join(''), fill: FILM }],
      after: [],
      cells: out.cells.map((one) => ({ ...one, x: one.y, y: one.x })),
    }
  }
  set('photo', 'film-2', 'Filmstreifen mit 2 Bildern', 'Film strip with 2 pictures', ['film', 'filmstreifen', 'film strip', 'kino', 'cinema', 'negativ'], strip(2))
  set('photo', 'film-3', 'Filmstreifen mit 3 Bildern', 'Film strip with 3 pictures', ['film', 'filmstreifen', 'film strip', 'kino', 'cinema', 'negativ'], strip(3))
  set('photo', 'film-4', 'Filmstreifen mit 4 Bildern', 'Film strip with 4 pictures', ['film', 'filmstreifen', 'film strip', 'kino', 'cinema', 'negativ'], strip(4))
  set('photo', 'film-3-up', 'Filmstreifen senkrecht', 'Upright film strip', ['film', 'filmstreifen', 'film strip', 'senkrecht', 'vertical'], strip(3, true))
}
{
  // A photo booth strip: four pictures one under the other on white.
  const cells: Cell[] = Array.from({ length: 4 }, (_, i) => ({ x: 8, y: 8 + i * 74, w: 84, h: 66, shape: 'rect' }))
  set('photo', 'booth', 'Fotostreifen', 'Photo booth strip', ['fotoautomat', 'photo booth', 'streifen', 'strip', 'fotos', 'photos'], { view: [100, 8 + 4 * 74 + 18], before: framed(0, 0, 100, 8 + 4 * 74 + 18), after: [], cells })
}
{
  // A contact sheet: three rows of three on dark film.
  const cells: Cell[] = []
  for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) cells.push({ x: 10 + col * 64, y: 10 + row * 50, w: 58, h: 42, shape: 'rect' })
  set('photo', 'contact-sheet', 'Kontaktbogen', 'Contact sheet', ['kontaktbogen', 'contact sheet', 'abzüge', 'film', 'raster', 'grid'], { view: [208, 166], before: [{ d: rect(0, 0, 208, 166), fill: '#24242b' }], after: [], cells })
}
{
  // Three instant photos side by side, turned a little.
  const cells: Cell[] = [
    { x: 8, y: 14, w: 70, h: 70, shape: 'rect', turn: -6 },
    { x: 92, y: 8, w: 70, h: 70, shape: 'rect', turn: 3 },
    { x: 176, y: 16, w: 70, h: 70, shape: 'rect', turn: -2 },
  ]
  const back = cells.map((one) => {
    const cx = one.x + one.w / 2
    const cy = one.y + one.h / 2 + 6
    const a = ((one.turn ?? 0) * Math.PI) / 180
    const corner = (dx: number, dy: number): Pt => [cx + dx * Math.cos(a) - dy * Math.sin(a), cy + dx * Math.sin(a) + dy * Math.cos(a)]
    return { d: poly([corner(-41, -47), corner(41, -47), corner(41, 47), corner(-41, 47)]), fill: PAPER }
  })
  set('photo', 'instant-trio', 'Drei Sofortbilder', 'Three instant photos', ['sofortbild', 'polaroid', 'drei', 'three', 'fotos', 'photos'], { view: [254, 110], before: back, after: [], cells })
}

// ---- Devices ------------------------------------------------------------------------------------------------------------

const BODY = '#1f2430'
const METAL = '#a3a9b6'
const DARK_METAL = '#7d8493'

parts('devices', 'phone-modern', 'Handy mit Kamerainsel', 'Phone with a camera notch', ['handy', 'smartphone', 'phone', 'mobile', 'gerät', 'device', 'mockup'], [100, 204], roundedRect(5, 5, 90, 194, 13), [{ d: roundedRect(0, 0, 100, 204, 17), fill: BODY }], [{ d: roundedRect(36, 10, 28, 8, 4), fill: '#0b0d12' }])
parts('devices', 'phone-classic', 'Handy mit Taste', 'Phone with a home button', ['handy', 'smartphone', 'phone', 'taste', 'button', 'gerät', 'device', 'mockup'], [100, 200], rect(7, 26, 86, 148), [{ d: roundedRect(0, 0, 100, 200, 14), fill: '#e9e9ee' }, { d: ellipse(50, 187, 7, 7), fill: '#cfd0d8' }, { d: roundedRect(40, 12, 20, 3, 1.5), fill: '#cfd0d8' }])
parts('devices', 'phone-landscape', 'Handy quer', 'Phone sideways', ['handy', 'smartphone', 'phone', 'quer', 'landscape', 'gerät', 'device', 'mockup'], [204, 100], roundedRect(5, 5, 194, 90, 13), [{ d: roundedRect(0, 0, 204, 100, 17), fill: BODY }], [{ d: roundedRect(10, 36, 8, 28, 4), fill: '#0b0d12' }])
parts('devices', 'tablet-landscape', 'Tablet quer', 'Tablet sideways', ['tablet', 'ipad', 'quer', 'landscape', 'gerät', 'device', 'mockup'], [220, 160], roundedRect(12, 10, 196, 140, 3), [{ d: roundedRect(0, 0, 220, 160, 14), fill: BODY }])
parts('devices', 'tablet-light', 'Helles Tablet', 'Light tablet', ['tablet', 'ipad', 'hell', 'light', 'gerät', 'device', 'mockup'], [160, 220], roundedRect(10, 14, 140, 192, 3), [{ d: roundedRect(0, 0, 160, 220, 14), fill: '#e9e9ee' }])
parts('devices', 'laptop-light', 'Heller Laptop', 'Light laptop', ['laptop', 'notebook', 'computer', 'hell', 'light', 'gerät', 'device', 'mockup'], [320, 196], roundedRect(40, 10, 240, 152, 1), [
  { d: roundedRect(30, 0, 260, 174, 10), fill: '#d6d7de' },
  { d: 'M0 174H320V184Q320 196 306 196H14Q0 196 0 184Z', fill: '#e4e5ea' },
], [{ d: roundedRect(136, 174, 48, 6, 3), fill: '#b9bbc4' }])
parts('devices', 'tv', 'Fernseher', 'TV', ['fernseher', 'tv', 'television', 'bildschirm', 'screen', 'gerät', 'device', 'mockup'], [300, 196], rect(6, 6, 288, 162), [
  { d: roundedRect(0, 0, 300, 174, 4), fill: '#101216' },
  { d: poly([[60, 174], [72, 174], [56, 196], [44, 196]]), fill: DARK_METAL },
  { d: poly([[228, 174], [240, 174], [256, 196], [244, 196]]), fill: DARK_METAL },
])
parts('devices', 'watch-round', 'Runde Uhr', 'Round watch', ['uhr', 'watch', 'smartwatch', 'rund', 'round', 'gerät', 'device', 'mockup'], [100, 160], ellipse(50, 80, 38, 38), [
  { d: roundedRect(28, 0, 44, 160, 10), fill: '#3b3f4a' },
  { d: ellipse(50, 80, 46, 46), fill: METAL },
  { d: ellipse(50, 80, 41, 41), fill: BODY },
], [{ d: roundedRect(95, 72, 5, 16, 2), fill: DARK_METAL }])
parts('devices', 'watch-square', 'Eckige Uhr', 'Square watch', ['uhr', 'watch', 'smartwatch', 'eckig', 'square', 'gerät', 'device', 'mockup'], [100, 170], roundedRect(18, 42, 64, 80, 12), [
  { d: roundedRect(26, 0, 48, 170, 10), fill: '#3b3f4a' },
  { d: roundedRect(10, 34, 80, 96, 20), fill: BODY },
], [{ d: roundedRect(90, 60, 5, 18, 2), fill: DARK_METAL }])
{
  const browser = (dark: boolean) => {
    const bar = dark ? '#2a2d36' : '#e6e7ec'
    const field = dark ? '#3a3e4a' : '#ffffff'
    return [
      { d: roundedRect(0, 0, 240, 170, 8), fill: bar },
      { d: ellipse(12, 11, 3.5, 3.5), fill: '#ef6b5f' },
      { d: ellipse(23, 11, 3.5, 3.5), fill: '#f2bf4a' },
      { d: ellipse(34, 11, 3.5, 3.5), fill: '#5bc46a' },
      { d: roundedRect(48, 5, 150, 12, 6), fill: field },
    ]
  }
  parts('devices', 'browser', 'Browserfenster', 'Browser window', ['browser', 'fenster', 'window', 'webseite', 'website', 'mockup'], [240, 170], rect(0, 22, 240, 148), browser(false))
  parts('devices', 'browser-dark', 'Dunkles Browserfenster', 'Dark browser window', ['browser', 'fenster', 'window', 'webseite', 'website', 'dunkel', 'dark', 'mockup'], [240, 170], rect(0, 22, 240, 148), browser(true))
}
parts('devices', 'app-window', 'Programmfenster', 'App window', ['fenster', 'window', 'programm', 'app', 'computer', 'mockup'], [240, 170], rect(56, 20, 184, 150), [
  { d: roundedRect(0, 0, 240, 170, 8), fill: '#e6e7ec' },
  { d: rect(0, 20, 56, 150), fill: '#d7d8df' },
  { d: ellipse(12, 10, 3.5, 3.5), fill: '#ef6b5f' },
  { d: ellipse(23, 10, 3.5, 3.5), fill: '#f2bf4a' },
  { d: ellipse(34, 10, 3.5, 3.5), fill: '#5bc46a' },
])
{
  const corners = (w: number, h: number, k: number, t: number): Part[] =>
    [
      poly([[0, 0], [k, 0], [k, t], [t, t], [t, k], [0, k]]),
      poly([[w, 0], [w, k], [w - t, k], [w - t, t], [w - k, t], [w - k, 0]]),
      poly([[w, h], [w - k, h], [w - k, h - t], [w - t, h - t], [w - t, h - k], [w, h - k]]),
      poly([[0, h], [0, h - k], [t, h - k], [t, h - t], [k, h - t], [k, h]]),
    ].map((d) => ({ d, fill: '#ffffff' }))
  parts('devices', 'viewfinder', 'Sucher', 'Viewfinder', ['sucher', 'viewfinder', 'kamera', 'camera', 'foto', 'photo', 'aufnahme', 'rec'], [160, 110], rect(0, 0, 160, 110), [], [...corners(160, 110, 20, 3), { d: ellipse(140, 14, 4, 4), fill: '#ef4444' }])
}

// ---- Paper --------------------------------------------------------------------------------------------------------------

/** A sheet with torn edges on the given sides (top, right, bottom, left), its tears from ``seed``. */
function torn(x: number, y: number, w: number, h: number, sides: [boolean, boolean, boolean, boolean], seed: number, amp = 6): string {
  const rnd = seeded(seed)
  const edge = (from: Pt, to: Pt, tear: boolean, inward: Pt): Pt[] => {
    if (!tear) return [from]
    const len = Math.hypot(to[0] - from[0], to[1] - from[1])
    const n = Math.max(6, Math.round(len / 5))
    return Array.from({ length: n }, (_, i) => {
      const t = i / n
      const depth = i === 0 ? 0 : rnd() * amp
      return [from[0] + (to[0] - from[0]) * t + inward[0] * depth, from[1] + (to[1] - from[1]) * t + inward[1] * depth] as Pt
    })
  }
  const a: Pt = [x, y]
  const b: Pt = [x + w, y]
  const c: Pt = [x + w, y + h]
  const d: Pt = [x, y + h]
  return poly([...edge(a, b, sides[0], [0, 1]), ...edge(b, c, sides[1], [-1, 0]), ...edge(c, d, sides[2], [0, -1]), ...edge(d, a, sides[3], [1, 0])])
}

const SHEET = '#fbfaf5'
const TORN: [string, Named, [boolean, boolean, boolean, boolean]][] = [
  ['torn-top', { de: 'Gerissen oben', en: 'Torn on top' }, [true, false, false, false]],
  ['torn-bottom', { de: 'Gerissen unten', en: 'Torn at the bottom' }, [false, false, true, false]],
  ['torn-both', { de: 'Gerissen oben und unten', en: 'Torn on top and bottom' }, [true, false, true, false]],
  ['torn-sides', { de: 'Gerissen an den Seiten', en: 'Torn at the sides' }, [false, true, false, true]],
  ['torn-all', { de: 'Ringsum gerissen', en: 'Torn all around' }, [true, true, true, true]],
]
TORN.forEach(([id, name, sides], i) => {
  parts('paper', id, name.de, name.en, ['gerissen', 'torn', 'papier', 'paper', 'riss', 'rip'], [140, 110], torn(8, 8, 124, 94, sides, 101 + i, 5), [{ d: torn(0, 0, 140, 110, sides, 201 + i, 7), fill: SHEET }])
})
{
  // A postage stamp: a white edge with round bites, the picture inside.
  const stamp = (w: number, h: number, bite: number): string => {
    let d = `M0 0`
    const along = (from: Pt, to: Pt) => {
      const len = Math.hypot(to[0] - from[0], to[1] - from[1])
      const n = Math.max(2, Math.round(len / (bite * 3)))
      const ux = (to[0] - from[0]) / len
      const uy = (to[1] - from[1]) / len
      for (let i = 1; i < n; i++) {
        const cx = from[0] + ((to[0] - from[0]) * i) / n
        const cy = from[1] + ((to[1] - from[1]) * i) / n
        d += `L${r(cx - ux * bite)} ${r(cy - uy * bite)}A${bite} ${bite} 0 0 0 ${r(cx + ux * bite)} ${r(cy + uy * bite)}`
      }
      d += `L${r(to[0])} ${r(to[1])}`
    }
    along([0, 0], [w, 0])
    along([w, 0], [w, h])
    along([w, h], [0, h])
    along([0, h], [0, 0])
    return d + 'Z'
  }
  parts('paper', 'stamp', 'Briefmarke', 'Postage stamp', ['briefmarke', 'stamp', 'post', 'mail', 'zackenrand', 'perforiert'], [110, 130], rect(12, 12, 86, 106), [{ d: stamp(110, 130, 4), fill: '#ffffff' }])
  parts('paper', 'stamp-wide', 'Briefmarke quer', 'Wide postage stamp', ['briefmarke', 'stamp', 'post', 'mail', 'quer', 'zackenrand'], [140, 110], rect(12, 12, 116, 86), [{ d: stamp(140, 110, 4), fill: '#ffffff' }])
  const zig: Pt[] = []
  const zag = (from: Pt, to: Pt, inward: Pt) => {
    const n = 14
    for (let i = 0; i < n; i++) {
      const t = i / n
      const depth = i % 2 ? 4 : 0
      zig.push([from[0] + (to[0] - from[0]) * t + inward[0] * depth, from[1] + (to[1] - from[1]) * t + inward[1] * depth])
    }
  }
  zag([0, 0], [110, 0], [0, 1])
  zag([110, 0], [110, 130], [-1, 0])
  zag([110, 130], [0, 130], [0, -1])
  zag([0, 130], [0, 0], [1, 0])
  parts('paper', 'stamp-zigzag', 'Zackenrand', 'Pinked edge', ['zackenrand', 'zickzack', 'zigzag', 'briefmarke', 'stamp', 'pinked'], [110, 130], rect(12, 12, 86, 106), [{ d: poly(zig), fill: '#ffffff' }])
}
{
  const tape = (cx: number, cy: number, w: number, h: number, deg: number): Part => {
    const a = (deg * Math.PI) / 180
    const c = (dx: number, dy: number): Pt => [cx + dx * Math.cos(a) - dy * Math.sin(a), cy + dx * Math.sin(a) + dy * Math.cos(a)]
    return { d: poly([c(-w / 2, -h / 2), c(w / 2, -h / 2), c(w / 2, h / 2), c(-w / 2, h / 2)]), fill: TAPE }
  }
  parts('paper', 'tape-two', 'Klebeband an zwei Ecken', 'Tape on two corners', ['klebeband', 'tape', 'washi', 'ecken', 'corners', 'papier', 'paper'], [140, 110], rect(8, 8, 124, 94), [], [tape(14, 12, 40, 14, -38), tape(126, 98, 40, 14, -38)])
  parts('paper', 'tape-four', 'Klebeband an allen Ecken', 'Tape on every corner', ['klebeband', 'tape', 'washi', 'ecken', 'corners', 'papier', 'paper'], [140, 110], rect(8, 8, 124, 94), [], [tape(14, 12, 40, 14, -38), tape(126, 12, 40, 14, 38), tape(126, 98, 40, 14, -38), tape(14, 98, 40, 14, 38)])
  parts('paper', 'tape-top', 'Klebeband oben', 'Tape on top', ['klebeband', 'tape', 'washi', 'papier', 'paper', 'notiz', 'note'], [120, 130], rect(6, 12, 108, 114), [{ d: rect(0, 6, 120, 124), fill: SHEET }], [tape(60, 8, 46, 16, -3)])
}
{
  // Crumpled: an uneven outline with small kinks all round.
  const rnd = seeded(77)
  const pts: Pt[] = []
  const walk = (from: Pt, to: Pt) => {
    for (let i = 0; i < 9; i++) {
      const t = i / 9
      pts.push([from[0] + (to[0] - from[0]) * t + (rnd() - 0.5) * 5, from[1] + (to[1] - from[1]) * t + (rnd() - 0.5) * 5])
    }
  }
  walk([4, 4], [136, 2])
  walk([136, 2], [138, 108])
  walk([138, 108], [2, 106])
  walk([2, 106], [4, 4])
  parts('paper', 'crumpled', 'Zerknittert', 'Crumpled', ['zerknittert', 'crumpled', 'knitter', 'papier', 'paper'], [140, 110], poly(pts.map(([x, y]) => [Math.max(0, Math.min(140, x)), Math.max(0, Math.min(110, y))] as Pt)))
}
parts('paper', 'dog-ear', 'Eselsohr', 'Folded corner', ['eselsohr', 'dog ear', 'gefaltet', 'folded', 'ecke', 'corner', 'papier', 'paper'], [120, 140], poly([[0, 0], [120, 0], [120, 112], [92, 140], [0, 140]]), [], [{ d: poly([[120, 112], [96, 116], [92, 140]]), fill: '#e3e1d8' }])
{
  const lines: string[] = []
  for (let y = 30; y < 160; y += 12) lines.push(rect(0, y, 130, 0.8))
  parts('paper', 'notebook', 'Heftseite', 'Notebook page', ['heft', 'notebook', 'seite', 'page', 'linien', 'lined', 'schule', 'school', 'papier', 'paper'], [130, 170], rect(26, 30, 96, 124), [{ d: rect(0, 0, 130, 170), fill: SHEET }, { d: lines.join(''), fill: '#b9d3ea' }, { d: rect(20, 0, 1.2, 170), fill: '#e7a0a0' }])
}

// ---- Flowers ------------------------------------------------------------------------------------------------------------

{
  const petals = (n: number, color: string): Part => ({ d: placed(flower(n, 0.5, 1), 0, 0, 100, 100), fill: color })
  parts('flowers', 'bloom-pink', 'Rosa Blüte', 'Pink blossom', ['blüte', 'blume', 'flower', 'rosa', 'pink'], [100, 100], ellipse(50, 50, 28, 28), [petals(8, '#f6a5c0')])
  parts('flowers', 'bloom-yellow', 'Sonnenblume', 'Sunflower', ['sonnenblume', 'sunflower', 'gelb', 'yellow', 'blume', 'flower', 'sommer', 'summer'], [100, 100], ellipse(50, 50, 30, 30), [{ d: placed(flower(18, 0.62, 0.8, true), 0, 0, 100, 100), fill: '#f6c445' }])
  parts('flowers', 'bloom-white', 'Margerite', 'Marguerite', ['margerite', 'gänseblümchen', 'daisy', 'weiß', 'white', 'blume', 'flower'], [100, 100], ellipse(50, 50, 24, 24), [{ d: placed(flower(14, 0.45, 0.75), 0, 0, 100, 100), fill: '#ffffff' }])
  parts('flowers', 'bloom-violet', 'Violette Blüte', 'Violet blossom', ['blüte', 'blume', 'flower', 'violett', 'lila', 'purple'], [100, 100], ellipse(50, 50, 26, 26), [{ d: placed(flower(5, 0.45, 1.1), 0, 0, 100, 100), fill: '#b39ddb' }])
  const wreath: Part[] = []
  for (let i = 0; i < 12; i++) {
    const a = (i * 30 * Math.PI) / 180
    const lw = leaf(0.5)
    const cx = 50 + Math.cos(a) * 40
    const cy = 50 + Math.sin(a) * 40
    const s = 16
    // A leaf turned along the ring.
    const d = lw.d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, px: string, py: string) => {
      const x = ((Number(px) - lw.view[0] / 2) / 100) * s
      const y = ((Number(py) - lw.view[1] / 2) / 100) * s * 1.6
      const t = a + Math.PI / 4
      return `${r(cx + x * Math.cos(t) - y * Math.sin(t))} ${r(cy + x * Math.sin(t) + y * Math.cos(t))}`
    })
    wreath.push({ d, fill: i % 2 ? '#5f9e5a' : '#7cb872' })
  }
  parts('flowers', 'wreath', 'Blätterkranz', 'Leaf wreath', ['kranz', 'wreath', 'blätter', 'leaves', 'grün', 'green', 'natur', 'nature'], [100, 100], ellipse(50, 50, 34, 34), wreath)
  parts('flowers', 'flower-slot-8', 'Blütenform', 'Blossom shape', ['blüte', 'blume', 'flower', 'form', 'shape'], [100, 100], placed(flower(8, 0.55, 0.9), 0, 0, 100, 100))
  parts('flowers', 'flower-slot-5', 'Fünf Blütenblätter', 'Five petals', ['blüte', 'blume', 'flower', 'fünf', 'five'], [100, 100], placed(flower(5, 0.4, 1), 0, 0, 100, 100))
  parts('flowers', 'flower-slot-12', 'Blüte mit zwölf Blättern', 'Twelve petals', ['blüte', 'blume', 'flower', 'zwölf', 'twelve'], [100, 100], placed(flower(12, 0.6, 0.8), 0, 0, 100, 100))
  parts('flowers', 'leaf-slot', 'Blattform', 'Leaf shape', ['blatt', 'leaf', 'natur', 'nature', 'grün', 'green'], [leaf(0.6).view[0], 100], leaf(0.6).d)
  parts('flowers', 'scallop-flower', 'Gewellte Blüte', 'Scalloped blossom', ['blüte', 'blume', 'flower', 'gewellt', 'scalloped'], [100, 100], placed(scalloped(10, 0.18), 0, 0, 100, 100), [{ d: placed(scalloped(10, 0.18), -6, -6, 112, 112), fill: '#ffd6a5' }])
  parts('flowers', 'flower-ring', 'Blumenring', 'Ring of flowers', ['blumen', 'flowers', 'ring', 'kranz', 'wreath'], [100, 100], ellipse(50, 50, 32, 32), Array.from({ length: 10 }, (_, i) => {
    const a = (i * 36 * Math.PI) / 180
    return { d: placed(flower(5, 0.45, 1), 50 + Math.cos(a) * 40 - 10, 50 + Math.sin(a) * 40 - 10, 20, 20), fill: ['#f6a5c0', '#ffd166', '#b39ddb', '#f28b82', '#a7d8f0'][i % 5] }
  }))
}

// ---- Blobs of colour ----------------------------------------------------------------------------------------------------

const SPLASH = ['#ffd166', '#f6a5c0', '#a7d8f0', '#b5e48c', '#ffb703', '#cdb4db']
for (let i = 1; i <= 12; i++) {
  const shape = blob(i * 104729, 6 + (i % 4), 0.22 + (i % 3) * 0.06, i % 4 === 0 ? 1.25 : 1)
  const ratio = shape.view[0] / shape.view[1]
  const w = 100 * Math.max(1, ratio)
  const h = 100 / Math.min(1, ratio)
  if (i <= 6) {
    parts('blobs', `blob-${i}`, `Klecks ${i}`, `Blob ${i}`, ['klecks', 'fleck', 'blob', 'organisch', 'organic', 'farbe', 'color', 'colour'], [w, h], placed(shape, 0, 0, w, h))
  } else {
    const back = blob(i * 7907, 7, 0.24)
    parts('blobs', `blob-splash-${i - 6}`, `Klecks mit Farbe ${i - 6}`, `Blob with color ${i - 6}`, ['klecks', 'fleck', 'blob', 'farbe', 'color', 'colour', 'bunt', 'colorful', 'colourful'], [w + 16, h + 16], placed(shape, 8, 8, w, h), [{ d: placed(back, 0, 0, w + 16, h + 16), fill: SPLASH[i % SPLASH.length] }])
  }
}
parts('blobs', 'blob-double', 'Zwei Kleckse', 'Two blobs', ['klecks', 'fleck', 'blob', 'zwei', 'two'], [130, 100], placed(blob(31337, 7, 0.25), 4, 4, 92, 92), [{ d: placed(blob(4242, 6, 0.3), 54, 26, 76, 74), fill: '#a7d8f0' }])

// ---- Retro and ornaments ------------------------------------------------------------------------------------------------

const GOLD = '#c9a24b'
{
  // Inward-cut corners like an old label.
  const label = (w: number, h: number, k: number) =>
    `M${k} 0H${w - k}A${k} ${k} 0 0 0 ${w} ${k}V${h - k}A${k} ${k} 0 0 0 ${w - k} ${h}H${k}A${k} ${k} 0 0 0 0 ${h - k}V${k}A${k} ${k} 0 0 0 ${k} 0Z`
  parts('retro', 'vintage-label', 'Altes Etikett', 'Vintage label', ['etikett', 'label', 'vintage', 'retro', 'ornament'], [140, 100], label(140, 100, 16))
  parts('retro', 'vintage-gold', 'Etikett mit Goldrand', 'Label with a gold edge', ['etikett', 'label', 'gold', 'vintage', 'retro', 'ornament'], [140, 100], `M14 8H126A14 14 0 0 0 132 22V78A14 14 0 0 0 126 92H14A14 14 0 0 0 8 78V22A14 14 0 0 0 14 8Z`, [{ d: label(140, 100, 16), fill: GOLD }])
}
{
  const step = (w: number, h: number, k: number) =>
    poly([[2 * k, 0], [w - 2 * k, 0], [w - 2 * k, k], [w - k, k], [w - k, 2 * k], [w, 2 * k], [w, h - 2 * k], [w - k, h - 2 * k], [w - k, h - k], [w - 2 * k, h - k], [w - 2 * k, h], [2 * k, h], [2 * k, h - k], [k, h - k], [k, h - 2 * k], [0, h - 2 * k], [0, 2 * k], [k, 2 * k], [k, k], [2 * k, k]])
  parts('retro', 'art-deco', 'Art déco', 'Art deco', ['art deco', 'stufen', 'steps', 'retro', 'zwanziger', 'twenties', 'gatsby'], [120, 150], step(120, 150, 10))
  parts('retro', 'art-deco-gold', 'Art déco mit Gold', 'Art deco in gold', ['art deco', 'gold', 'retro', 'zwanziger', 'twenties', 'gatsby'], [130, 160], step(120, 150, 10).replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, a: string, b: string) => `${r(Number(a) + 5)} ${r(Number(b) + 5)}`), [{ d: step(130, 160, 10), fill: GOLD }])
}
parts('retro', 'gothic', 'Spitzbogen', 'Gothic arch', ['spitzbogen', 'gothic', 'kirche', 'church', 'fenster', 'window', 'bogen', 'arch'], [100, 150], 'M0 150V70C0 30 30 8 50 0C70 8 100 30 100 70V150Z')
parts('retro', 'onion', 'Zwiebelbogen', 'Onion arch', ['zwiebel', 'onion', 'bogen', 'arch', 'orient', 'palast', 'palace'], [100, 150], 'M0 150V64C0 44 20 34 34 24C44 16 48 8 50 0C52 8 56 16 66 24C80 34 100 44 100 64V150Z')
parts('retro', 'keyhole', 'Schlüsselloch', 'Keyhole', ['schlüsselloch', 'keyhole', 'tür', 'door', 'geheim', 'secret'], [100, 150], 'M50 0A40 40 0 0 1 76 70L100 150H0L24 70A40 40 0 0 1 50 0Z')
parts('retro', 'mirror', 'Spiegel', 'Mirror', ['spiegel', 'mirror', 'oval', 'retro', 'ornament'], [100, 140], ellipse(50, 70, 40, 60), [{ d: placed(scalloped(26, 0.06), 0, 0, 100, 140), fill: GOLD }])
parts('retro', 'cameo', 'Kamee', 'Cameo', ['kamee', 'cameo', 'oval', 'medaillon', 'locket', 'vintage'], [100, 130], ellipse(50, 65, 36, 50), [{ d: ellipse(50, 65, 50, 65), fill: '#e8d9c0' }, { d: ellipse(50, 65, 42, 56), fill: GOLD }])
parts('retro', 'octagon-gold', 'Achteck mit Goldrand', 'Octagon with a gold edge', ['achteck', 'octagon', 'gold', 'retro', 'ornament'], [100, 100], poly([[33, 8], [67, 8], [92, 33], [92, 67], [67, 92], [33, 92], [8, 67], [8, 33]]), [{ d: poly([[29, 0], [71, 0], [100, 29], [100, 71], [71, 100], [29, 100], [0, 71], [0, 29]]), fill: GOLD }])
parts('retro', 'double-border', 'Doppelter Rahmen', 'Double border', ['doppelt', 'double', 'rand', 'border', 'klassisch', 'classic'], [120, 150], rect(14, 14, 92, 122), [{ d: rect(0, 0, 120, 150), fill: '#2f3a4a' }, { d: rect(6, 6, 108, 138), fill: '#e8e3d6' }, { d: rect(10, 10, 100, 130), fill: '#2f3a4a' }])
parts('retro', 'seal-frame', 'Siegelrahmen', 'Seal frame', ['siegel', 'seal', 'abzeichen', 'badge', 'stern', 'star'], [100, 100], ellipse(50, 50, 34, 34), [{ d: placed(star(28, 0.88), 0, 0, 100, 100), fill: GOLD }])
parts('retro', 'tombstone', 'Rundbogenfenster', 'Round-arched window', ['rundbogen', 'fenster', 'window', 'bogen', 'arch', 'retro'], [100, 150], 'M8 150V54A42 42 0 0 1 92 54V150Z', [{ d: 'M0 150V54A50 50 0 0 1 100 54V150Z', fill: '#f2efe6' }])
{
  // A window with bars: four panes, each its own image place.
  const cells: Cell[] = [
    { x: 10, y: 10, w: 56, h: 66, shape: 'rect' },
    { x: 74, y: 10, w: 56, h: 66, shape: 'rect' },
    { x: 10, y: 84, w: 56, h: 66, shape: 'rect' },
    { x: 74, y: 84, w: 56, h: 66, shape: 'rect' },
  ]
  set('retro', 'window-panes', 'Sprossenfenster', 'Window with panes', ['fenster', 'window', 'sprossen', 'panes', 'vier', 'four'], { view: [140, 160], before: [{ d: rect(0, 0, 140, 160), fill: '#f2efe6' }], after: [], cells })
}

// ---- Letters and numbers ------------------------------------------------------------------------------------------------

const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''), ...'0123456789'.split('')]
for (const one of LETTERS) {
  const id = `letter-${one}`
  const spec: FrameSpec = { id, fields: { shape: 'letters', letters: one, font: 'Anton', keepRatio: true }, ratio: 0.55, words: [] }
  const digit = /\d/.test(one)
  list.push({ id, group: 'letters', name: { de: digit ? `Zahl ${one}` : `Buchstabe ${one}`, en: digit ? `Number ${one}` : `Letter ${one}` }, words: [one.toLocaleLowerCase(), digit ? 'zahl' : 'buchstabe', digit ? 'number' : 'letter', 'rahmen', 'frame'], spec })
}
const WORDS: [string, string][] = [
  ['LOVE', 'Anton'],
  ['HELLO', 'Archivo Black'],
  ['HI', 'Bowlby One'],
  ['JOY', 'Titan One'],
  ['2027', 'Anton'],
  ['YES', 'Alfa Slab One'],
  ['WOW', 'Shrikhand'],
  ['SALE', 'Bebas Neue'],
]
for (const [text, font] of WORDS) {
  const id = `word-${text.toLocaleLowerCase()}`
  const spec: FrameSpec = { id, fields: { shape: 'letters', letters: text, font, keepRatio: true }, ratio: Math.max(1, text.length * 0.6), words: [] }
  list.push({ id, group: 'letters', name: { de: `Wort ${text}`, en: `Word ${text}` }, words: [text.toLocaleLowerCase(), 'wort', 'word', 'buchstaben', 'letters', 'rahmen', 'frame'], spec })
}

// ---- Grids of several frames --------------------------------------------------------------------------------------------

{
  const circle: Pick<Cell, 'shape'> = { shape: 'ellipse' }
  set('grids', 'two-circles', 'Zwei Kreise', 'Two circles', ['kreise', 'circles', 'zwei', 'two'], { view: [210, 100], before: [], after: [], cells: [{ x: 0, y: 0, w: 100, h: 100, ...circle }, { x: 110, y: 0, w: 100, h: 100, ...circle }] })
  set('grids', 'three-circles', 'Drei Kreise', 'Three circles', ['kreise', 'circles', 'drei', 'three'], { view: [320, 100], before: [], after: [], cells: [0, 1, 2].map((i) => ({ x: i * 110, y: 0, w: 100, h: 100, ...circle })) })
  set('grids', 'circle-cluster', 'Kreise in Gruppe', 'Cluster of circles', ['kreise', 'circles', 'gruppe', 'cluster', 'blasen', 'bubbles'], { view: [200, 160], before: [], after: [], cells: [{ x: 0, y: 20, w: 110, h: 110, ...circle }, { x: 112, y: 0, w: 80, h: 80, ...circle }, { x: 118, y: 86, w: 70, h: 70, ...circle }] })
  const heartForm = FORMS.find((one) => one.id === 'heart')?.outline
  if (heartForm) {
    const cell = (x: number, y: number, w: number): Cell => ({ x, y, w, h: (w * heartForm.view[1]) / heartForm.view[0], shape: 'path', d: heartForm.d, view: heartForm.view })
    set('grids', 'two-hearts', 'Zwei Herzen', 'Two hearts', ['herzen', 'hearts', 'zwei', 'two', 'liebe', 'love', 'paar', 'couple'], { view: [210, 100], before: [], after: [], cells: [cell(0, 0, 100), cell(110, 0, 100)] })
    set('grids', 'three-hearts', 'Drei Herzen', 'Three hearts', ['herzen', 'hearts', 'drei', 'three', 'liebe', 'love'], { view: [320, 100], before: [], after: [], cells: [cell(0, 0, 100), cell(110, 0, 100), cell(220, 0, 100)] })
  }
  const hexForm = FORMS.find((one) => one.id === 'polygon-6')?.outline
  if (hexForm) {
    const w = 80
    const h = (w * hexForm.view[1]) / hexForm.view[0]
    const hex = (x: number, y: number): Cell => ({ x, y, w, h, shape: 'path', d: hexForm.d, view: hexForm.view })
    set('grids', 'honeycomb-3', 'Waben drei', 'Honeycomb of three', ['waben', 'honeycomb', 'sechseck', 'hexagon', 'drei', 'three'], { view: [w * 2 + 4, h * 1.75 + 4], before: [], after: [], cells: [hex(0, 0), hex(w + 4, 0), hex((w + 4) / 2, h * 0.75 + 4)] })
    set('grids', 'honeycomb-7', 'Waben sieben', 'Honeycomb of seven', ['waben', 'honeycomb', 'sechseck', 'hexagon', 'sieben', 'seven'], {
      view: [w * 3 + 8, h * 2.5 + 8],
      before: [],
      after: [],
      cells: [hex((w + 4) / 2, 0), hex((w + 4) * 1.5, 0), hex(0, h * 0.75 + 4), hex(w + 4, h * 0.75 + 4), hex((w + 4) * 2, h * 0.75 + 4), hex((w + 4) / 2, h * 1.5 + 8), hex((w + 4) * 1.5, h * 1.5 + 8)],
    })
  }
  const triangle = (pts: Pt[], box: [number, number, number, number]): Cell => {
    const [x, y, w, h] = box
    return { x, y, w, h, shape: 'path', d: poly(pts.map(([px, py]) => [px - x, py - y] as Pt)), view: [w, h] }
  }
  set('grids', 'diagonal-2', 'Schräg geteilt', 'Split diagonally', ['schräg', 'diagonal', 'geteilt', 'split', 'zwei', 'two'], { view: [160, 120], before: [], after: [], cells: [triangle([[0, 0], [150, 0], [0, 112]], [0, 0, 150, 112]), triangle([[160, 8], [160, 120], [10, 120]], [10, 8, 150, 112])] })
  set('grids', 'diamonds-3', 'Drei Rauten', 'Three diamonds', ['rauten', 'diamonds', 'drei', 'three'], {
    view: [200, 146],
    before: [],
    after: [],
    cells: [
      triangle([[50, 0], [96, 46], [50, 92], [4, 46]], [4, 0, 92, 92]),
      triangle([[150, 0], [196, 46], [150, 92], [104, 46]], [104, 0, 92, 92]),
      triangle([[100, 54], [146, 100], [100, 146], [54, 100]], [54, 54, 92, 92]),
    ],
  })
  set('grids', 'stripes-3', 'Drei Streifen', 'Three stripes', ['streifen', 'stripes', 'drei', 'three', 'spalten', 'columns'], { view: [160, 200], before: [], after: [], cells: [0, 1, 2].map((i) => ({ x: i * 54, y: 0, w: 50, h: 200, shape: 'rect' as const, round: 0.5 })) })
  const archForm = FORMS.find((one) => one.id === 'arch')?.outline
  if (archForm) {
    const h = (60 * archForm.view[1]) / archForm.view[0]
    set('grids', 'arches-3', 'Drei Bögen', 'Three arches', ['bögen', 'arches', 'drei', 'three', 'fenster', 'windows'], { view: [196, h], before: [], after: [], cells: [0, 1, 2].map((i) => ({ x: i * 68, y: 0, w: 60, h, shape: 'path' as const, d: archForm.d, view: archForm.view })) })
  }
  const starForm = FORMS.find((one) => one.id === 'star-5')?.outline
  if (starForm) set('grids', 'stars-3', 'Drei Sterne', 'Three stars', ['sterne', 'stars', 'drei', 'three'], { view: [300, 96], before: [], after: [], cells: [0, 1, 2].map((i) => ({ x: i * 102, y: 0, w: 96, h: 96 * (starForm.view[1] / starForm.view[0]), shape: 'path' as const, d: starForm.d, view: starForm.view })) })
  set('grids', 'big-and-two-circles', 'Großer Kreis mit zwei kleinen', 'Big circle and two small', ['kreise', 'circles', 'groß', 'big', 'klein', 'small'], { view: [170, 120], before: [], after: [], cells: [{ x: 0, y: 0, w: 120, h: 120, ...circle }, { x: 120, y: 4, w: 50, h: 50, ...circle }, { x: 120, y: 66, w: 50, h: 50, ...circle }] })
}

export const GALLERY_FRAMES: GalleryFrame[] = list

export function galleryFrame(id: string): GalleryFrame | undefined {
  return list.find((one) => one.id === id)
}
