/**
 * Colours for the whole design, without the screen: readable contrast, ready palettes, the main colours of a photo,
 * recolouring a design onto a palette ("Stile") and setting a pair of fonts on its texts. nexdesign's own palettes and
 * pairs; the fonts are all in the catalogue.
 */
import { boundsOf, type DesignDocument, type Element, type Page } from '../model'
import { isGradient } from '../render/paint'
import { styleAll, textOf } from '../render/text'
import { fitText } from './ops'

// ---- Contrast -----------------------------------------------------------------------------------------------------------

function channels(color: string): [number, number, number] {
  let hex = color.replace('#', '')
  if (hex.length === 3) hex = hex.replace(/./g, (c) => c + c)
  const value = parseInt(hex.slice(0, 6), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

/** The relative luminance of a colour code (WCAG). */
export function luminance(color: string): number {
  const [r, g, b] = channels(color).map((one) => {
    const c = one / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** The contrast of two colours, 1 to 21 (WCAG). */
export function contrast(a: string, b: string): number {
  const la = luminance(a)
  const lb = luminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

const INK = '#14141a'
const PAPER = '#ffffff'

/**
 * A colour for text on ``background``: ``wanted`` when it reads well enough (``least``, 4.5 for running text, 3 for
 * large), else the colour of ``choices`` that reads best, else black or white.
 */
export function readableOn(background: string, wanted: string, choices: string[], least = 4.5): string {
  if (contrast(wanted, background) >= least) return wanted
  let best = wanted
  let score = contrast(wanted, background)
  for (const one of choices) {
    const found = contrast(one, background)
    if (found > score) {
      best = one
      score = found
    }
  }
  if (score >= least) return best
  return contrast(INK, background) >= contrast(PAPER, background) ? INK : PAPER
}

// ---- Ready palettes ------------------------------------------------------------------------------------------------------

export type Palette = { id: string; colors: string[] }

/** "Paletten" in the colour field: five colours each. */
/** "Standardfarben": always in sight under the colours of the design, a row of greys and two of hues (light, full). */
export const STANDARD: string[] = [
  '#ffffff', '#e4e4e7', '#a1a1aa', '#71717a', '#3f3f46', '#000000',
  '#ef4444', '#f97316', '#facc15', '#84cc16', '#22c55e', '#14b8a6', '#0ea5e9', '#3b82f6', '#8b5cf6', '#ec4899',
  '#fecaca', '#fed7aa', '#fef08a', '#d9f99d', '#bbf7d0', '#99f6e4', '#bae6fd', '#bfdbfe', '#ddd6fe', '#fbcfe8',
]

export const PALETTES: Palette[] = [
  { id: 'lime', colors: ['#f7fee7', '#d9f99d', '#84cc16', '#3f6212', '#14141a'] },
  { id: 'sunset', colors: ['#fff7ed', '#fdba74', '#f97316', '#be123c', '#4c0519'] },
  { id: 'sea', colors: ['#ecfeff', '#67e8f9', '#0891b2', '#164e63', '#0b1f2a'] },
  { id: 'forest', colors: ['#f0fdf4', '#86efac', '#15803d', '#14532d', '#1c1917'] },
  { id: 'berry', colors: ['#fdf2f8', '#f9a8d4', '#db2777', '#701a75', '#1e1b4b'] },
  { id: 'sand', colors: ['#fafaf9', '#e7e5e4', '#d6b98c', '#92400e', '#292524'] },
  { id: 'night', colors: ['#0f172a', '#1e293b', '#6366f1', '#a5b4fc', '#f8fafc'] },
  { id: 'candy', colors: ['#fefce8', '#fde047', '#fb7185', '#38bdf8', '#312e81'] },
]

/** "Stile": palettes for a whole design, with a pair of fonts each (headline, body). */
export const STYLE_PALETTES: Palette[] = [
  { id: 'fresh', colors: ['#ffffff', '#ecfccb', '#84cc16', '#365314', '#14141a'] },
  { id: 'coral', colors: ['#fff1ee', '#ffb4a2', '#ff6f59', '#254441', '#0b132b'] },
  { id: 'ocean', colors: ['#f0f9ff', '#bae6fd', '#0284c7', '#0c4a6e', '#082f49'] },
  { id: 'earth', colors: ['#faf6f0', '#e9d8c4', '#c2703d', '#6b4226', '#2b1d14'] },
  { id: 'mono', colors: ['#ffffff', '#e4e4e7', '#a1a1aa', '#3f3f46', '#09090b'] },
  { id: 'plum', colors: ['#faf5ff', '#e9d5ff', '#a855f7', '#581c87', '#1a0b2e'] },
  { id: 'citrus', colors: ['#fffbeb', '#fde68a', '#f59e0b', '#16a34a', '#1f2937'] },
  { id: 'midnight', colors: ['#0b1020', '#1d2440', '#f43f5e', '#fbbf24', '#f8fafc'] },
  { id: 'mint', colors: ['#f0fdfa', '#99f6e4', '#14b8a6', '#115e59', '#042f2e'] },
  { id: 'rose', colors: ['#fff1f2', '#fecdd3', '#e11d48', '#881337', '#1c1917'] },
]

export type FontPair = { id: string; heading: string; body: string }

export const FONT_PAIRS: FontPair[] = [
  { id: 'classic', heading: 'Playfair Display', body: 'Lato' },
  { id: 'modern', heading: 'Space Grotesk', body: 'Inter' },
  { id: 'bold', heading: 'Anton', body: 'Work Sans' },
  { id: 'friendly', heading: 'Fredoka', body: 'Nunito' },
  { id: 'elegant', heading: 'Cormorant Garamond', body: 'Montserrat' },
  { id: 'editorial', heading: 'DM Serif Display', body: 'DM Sans' },
  { id: 'retro', heading: 'Bungee', body: 'Space Mono' },
  { id: 'hand', heading: 'Caveat', body: 'Poppins' },
  { id: 'clean', heading: 'Outfit', body: 'Lora' },
  { id: 'loud', heading: 'Unbounded', body: 'Manrope' },
]

// ---- The main colours of a picture ------------------------------------------------------------------------------------

function hex([r, g, b]: number[]): string {
  return '#' + [r, g, b].map((one) => Math.max(0, Math.min(255, Math.round(one))).toString(16).padStart(2, '0')).join('')
}

/**
 * The ``count`` main colours of RGBA pixels (a small k-means, starting from colours far apart, the same every time),
 * the biggest group first. See-through pixels count for nothing; colours closer than a few steps are one.
 */
export function dominantColors(data: ArrayLike<number>, count = 6): string[] {
  const points: number[][] = []
  for (let at = 0; at + 3 < data.length; at += 4) if (data[at + 3] >= 128) points.push([data[at], data[at + 1], data[at + 2]])
  if (!points.length) return []
  const distance = (a: number[], b: number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
  // Start: the mean, then each time the point farthest from every centre chosen so far.
  const mean = [0, 1, 2].map((c) => points.reduce((sum, p) => sum + p[c], 0) / points.length)
  const centres: number[][] = [points.reduce((best, p) => (distance(p, mean) < distance(best, mean) ? p : best), points[0]).slice()]
  const nearest = points.map((p) => distance(p, centres[0]))
  while (centres.length < count) {
    let far = -1
    let at = 0
    nearest.forEach((value, index) => {
      if (value > far) {
        far = value
        at = index
      }
    })
    if (far < 64) break
    centres.push(points[at].slice())
    points.forEach((p, index) => (nearest[index] = Math.min(nearest[index], distance(p, centres[centres.length - 1]))))
  }
  const owner = new Array<number>(points.length).fill(0)
  for (let round = 0; round < 12; round++) {
    let moved = false
    points.forEach((p, index) => {
      let best = 0
      for (let c = 1; c < centres.length; c++) if (distance(p, centres[c]) < distance(p, centres[best])) best = c
      if (owner[index] !== best) moved = true
      owner[index] = best
    })
    const sums = centres.map(() => [0, 0, 0, 0])
    points.forEach((p, index) => {
      const sum = sums[owner[index]]
      sum[0] += p[0]
      sum[1] += p[1]
      sum[2] += p[2]
      sum[3] += 1
    })
    sums.forEach((sum, c) => {
      if (sum[3]) centres[c] = [sum[0] / sum[3], sum[1] / sum[3], sum[2] / sum[3]]
    })
    if (!moved && round > 0) break
  }
  const sizes = centres.map((_, c) => owner.filter((one) => one === c).length)
  const order = centres.map((_, c) => c).filter((c) => sizes[c] > 0).sort((a, b) => sizes[b] - sizes[a])
  const out: string[] = []
  for (const c of order) {
    const code = hex(centres[c])
    if (!out.some((one) => distance(channels(one), channels(code)) < 100)) out.push(code)
  }
  return out
}

// ---- Recolouring a design ---------------------------------------------------------------------------------------------

/** Keys whose values are never colours, even when they look like one (typed text, links, names). */
const NOT_COLOR = new Set(['text', 'link', 'name', 'id', 'image', 'original', 'labels', 'icon', 'nodes', 'lib', 'look', 'font'])
const HEX6 = /^#[0-9a-f]{6}$/i

/** Calls ``visit`` for every colour code in a value, with whether it colours letters (a text's or a cell's ``color``,
 * a chart's ``textColor``); ``replace`` gives the value with each colour exchanged. */
function walkColors(value: unknown, visit: (color: string, letters: boolean) => string, letters = false, key = ''): unknown {
  if (typeof value === 'string') return HEX6.test(value) && !NOT_COLOR.has(key) ? visit(value.toLowerCase(), letters) : value
  if (Array.isArray(value)) return value.map((one) => walkColors(one, visit, letters, key === 'slices' ? key : ''))
  if (!value || typeof value !== 'object') return value
  if (isGradient(value)) return { ...value, from: walkColors(value.from, visit, letters, 'from'), to: walkColors(value.to, visit, letters, 'to') }
  const out: Record<string, unknown> = {}
  const record = value as Record<string, unknown>
  const isText = record.type === 'text'
  for (const [inner, child] of Object.entries(record)) {
    if (NOT_COLOR.has(inner)) {
      out[inner] = child
      continue
    }
    if (inner === 'effect') out[inner] = walkColors(child, visit, false, inner)
    else if (inner === 'textColor') out[inner] = walkColors(child, visit, true, inner)
    else if (isText && (inner === 'style' || inner === 'paragraphs')) out[inner] = walkColors(child, visit, true, inner)
    else if (inner === 'cells') out[inner] = walkColors(child, visit, true, inner)
    else if (letters && inner === 'fill') out[inner] = walkColors(child, visit, false, inner)
    else out[inner] = walkColors(child, visit, letters, inner)
  }
  return out
}

/** The colours of a design, most used first (a colour of the letters counts like any other). */
export function colorCounts(doc: DesignDocument): string[] {
  const count = new Map<string, number>()
  for (const page of doc.pages) walkColors(page, (color) => {
    count.set(color, (count.get(color) ?? 0) + 1)
    return color
  })
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([color]) => color)
}

/** The colour behind a point of the page: the front filled shape or frame under it, else the page's background. */
function behind(elements: Element[], below: number, x: number, y: number, page: string): string {
  for (let index = below - 1; index >= 0; index--) {
    const element = elements[index]
    if (element.hidden || (element.type !== 'shape' && element.type !== 'frame')) continue
    const fill = isGradient(element.fill) ? element.fill.from : element.fill
    if (typeof fill !== 'string' || !HEX6.test(fill) || (element.opacity ?? 1) < 0.5) continue
    const box = boundsOf(element)
    if (x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height) return fill.toLowerCase()
  }
  return page
}

function pageColor(page: Page): string {
  const fill = (page as Page & { fill?: unknown }).fill
  const found = isGradient(fill) ? fill.from : page.background
  return typeof found === 'string' && HEX6.test(found) ? found.toLowerCase() : '#ffffff'
}

/**
 * The design on a palette: its colours, most used first, become the palette's colours in turn,
 * ``shift`` turns the order (clicking the palette again). Letters then get a colour that reads on what lies behind them
 * (the palette's best, or black or white).
 */
export function recolor(doc: DesignDocument, palette: string[], shift = 0): DesignDocument {
  const colors = palette.map((one) => one.toLowerCase()).filter((one) => HEX6.test(one))
  if (!colors.length) return doc
  const ranked = colorCounts(doc)
  const map = new Map(ranked.map((color, index) => [color, colors[(index + shift) % colors.length]]))
  const plain = (value: unknown) => walkColors(value, (color) => map.get(color) ?? color)
  const pages = doc.pages.map((page) => {
    const swapped = plain(page) as Page
    const background = pageColor(swapped)
    const elements = swapped.elements.map((element, index) => {
      if (element.type !== 'text') return element
      const box = boundsOf(element)
      const under = behind(swapped.elements, index, box.x + box.width / 2, box.y + box.height / 2, background)
      const fields = textOf(element)
      const effect = fields.effect
      // On a box of its own, the letters read on the box.
      const ground = effect?.type === 'box' ? effect.color.toLowerCase() : under
      const large = fields.style.size >= 32 || (fields.style.size >= 24 && fields.style.bold)
      return walkColors(element, (color, letters) => (letters ? readableOn(ground, color, colors, large ? 3 : 4.5) : color)) as Element
    })
    return { ...swapped, elements }
  })
  return { ...doc, pages }
}

// ---- A pair of fonts ------------------------------------------------------------------------------------------------------

function biggest(element: Element): number {
  const fields = textOf(element)
  let size = fields.style.size
  for (const paragraph of fields.paragraphs) for (const run of paragraph.runs) if (run.size) size = Math.max(size, run.size)
  return size
}

/**
 * The headline font for the big texts of each page (at least 70 % of the page's biggest size), the body font for the
 * rest; a page with one text gives it the headline font. Every text keeps its words and sizes.
 */
export function applyFonts(doc: DesignDocument, heading: string, body: string): DesignDocument {
  const pages = doc.pages.map((page) => {
    const sizes = page.elements.filter((element) => element.type === 'text').map(biggest)
    if (!sizes.length) return page
    const top = Math.max(...sizes)
    const elements = page.elements.map((element) => {
      if (element.type !== 'text' || element.creditLine === true) return element
      const font = biggest(element) >= top * 0.7 ? heading : body
      return fitText({ ...element, ...styleAll(textOf(element), { font }) })
    })
    return { ...page, elements }
  })
  return { ...doc, pages }
}

/** Every font of a pair with the letters of the design's texts (applying waits for them, so the fields measure right). */
export function textsOf(doc: DesignDocument): string {
  return doc.pages
    .flatMap((page) => page.elements)
    .filter((element) => element.type === 'text')
    .map((element) => textOf(element).paragraphs.map((p) => p.runs.map((r) => r.text).join('')).join(' '))
    .join(' ')
    .slice(0, 2000)
}
