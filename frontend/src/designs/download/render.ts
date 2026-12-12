/**
 * Pages as pictures for the downloads: drawn by the same functions as the surface, with the full
 * images and only once every font and image is there. Hidden elements and those wholly beside the page are left out
 *; what reaches over the edge is cut at the edge of the picture.
 */
import { boundsOf, type DesignFormat, type Element, type Page } from '../model'
import { fontName, fontsLoaded, fontWorks, imageLoaded } from '../render/assets'
import { backgroundOf, drawElement, drawPage, type DrawOptions } from '../render/draw'
import { chartOf, chartText } from '../render/chart'
import { canvasPaint } from '../render/paint'
import { tableFonts, tableOf } from '../render/table'
import { lettersOf } from '../render/frames'
import { mockupImages, shownPages } from '../render/mockup'
import { fontsOf, textOf } from '../render/text'
import { hasShapeText, shapeTextFields } from '../render/shapeText'
import { stickerFonts } from '../stickers'

export type Size = { width: number; height: number }
type Source = CanvasImageSource & { width: number; height: number }

/** Every element, groups opened. */
export function flat(elements: Element[]): Element[] {
  return elements.flatMap((element) => (element.type === 'group' ? [element, ...flat(element.children ?? [])] : [element]))
}

/** Every element, groups opened, with the elements of the pages mockups among them show. */
function withShown(elements: Element[]): Element[] {
  const all = flat(elements)
  return [...all, ...shownPages(all).flatMap((page) => flat(page.elements))]
}

/** The images an element draws with: its own, or the photo, layers and content of a mockup. */
function imagesOf(element: Element): string[] {
  if (element.type === 'mockup') return mockupImages(element)
  return typeof element.image === 'string' && element.image ? [element.image] : []
}

/** What the export shows of a page: not hidden, and at least partly on it. */
export function visible(page: Page, size: Size): Element[] {
  return page.elements.filter((element) => {
    if (element.hidden) return false
    const box = boundsOf(element)
    return box.x < size.width && box.y < size.height && box.x + box.width > 0 && box.y + box.height > 0
  })
}

type FontWanted = { family: string; bold: boolean; italic: boolean; text: string }

/** The fonts one element draws with. */
function fontsWanted(element: Element): FontWanted[] {
  if (element.type === 'text') return fontsOf(textOf(element))
  if (element.type === 'shape' && hasShapeText(element)) return fontsOf(shapeTextFields(element))
  if (element.type === 'table') return tableFonts(tableOf(element))
  if (element.type === 'chart') {
    const chart = chartOf(element)
    return [{ family: chart.font, bold: false, italic: false, text: chartText(chart) }]
  }
  if (element.type === 'frame' && element.shape === 'letters') {
    const { letters, font } = lettersOf(element)
    return [{ family: font, bold: false, italic: false, text: letters }]
  }
  if (element.type === 'sticker') return stickerFonts(element)
  return []
}

/** What could not be loaded for a download: on which page (counted from 1), an image or a font, and its name. */
export type Missing = { page: number; kind: 'image' | 'font'; name: string }

/**
 * Asks for every image and font the chosen pages draw with and says what does not come, before anything is drawn:
 * a picture without it would show an empty place or a stand-in font and still look finished.
 */
export async function missingOf(pages: Page[], numbers: number[], size: Size): Promise<Missing[]> {
  const found: Missing[] = []
  const seen = new Set<string>()
  const add = (one: Missing) => {
    const key = `${one.page}|${one.kind}|${one.name}`
    if (seen.has(key)) return
    seen.add(key)
    found.push(one)
  }
  await Promise.all(
    pages.map(async (page, at) => {
      const number = numbers[at] ?? at + 1
      const elements = withShown(visible(page, size))
      await Promise.all(
        elements.flatMap((element) => [
          ...imagesOf(element).map((id) => imageLoaded(id, 'full').then((image) => !image && add({ page: number, kind: 'image', name: String(element.name ?? '') }))),
          ...fontsWanted(element).map((one) => fontWorks(one).then((works) => !works && add({ page: number, kind: 'font', name: fontName(one.family) }))),
        ]),
      )
    }),
  )
  return found.sort((a, b) => a.page - b.page || a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name))
}

/** Waits for the fonts and the full images of the pages; resolves with the images to draw from. */
export async function prepare(pages: Page[]): Promise<Map<string, Source>> {
  const elements = pages.flatMap((page) => withShown(page.elements))
  const fonts = elements.flatMap(fontsWanted)
  const ids = [...new Set(elements.flatMap(imagesOf))]
  const images = new Map<string, Source>()
  await Promise.all([
    fontsLoaded(fonts),
    ...ids.map(async (id) => {
      const image = await imageLoaded(id, 'full')
      if (image) images.set(id, image)
    }),
  ])
  return images
}

/** Pixels at 96 per inch in a design; formats in mm or inches go out at 150 dpi for 1× and 300 for 2×. */
export function pixelWidth(format: DesignFormat, size: Size, scale: 1 | 2): number {
  if (format.unit === 'px') return Math.round(size.width * scale)
  return Math.round((size.width / 96) * 150 * scale)
}

/** Known limits for when nothing can be tried: browsers on iPhone and iPad stop at about 16.7 million pixels;
 * Chrome at about 268 million and 32,767 pixels a side (Firefox draws more). */
export function canvasLimits(): { side: number; area: number } {
  const apple = typeof navigator !== 'undefined' && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1))
  return apple ? { side: 16_384, area: 16_777_216 } : { side: 32_767, area: 268_435_456 }
}

/** Tries whether this browser draws a picture of ``width`` × ``height``: a canvas of that size, one point in its far
 * corner, read back. ``null`` when nothing can be tried here (no canvas at all). */
export type Probe = (width: number, height: number) => boolean | null

export const browserProbe: Probe = (width, height) => {
  if (typeof document === 'undefined') return null
  const one = document.createElement('canvas')
  try {
    one.width = width
    one.height = height
    if (one.width !== width || one.height !== height) return false
    const ctx = one.getContext('2d')
    if (!ctx) return width === 1 && height === 1 ? null : false
    ctx.fillStyle = '#000000'
    ctx.fillRect(width - 1, height - 1, 1, 1)
    return ctx.getImageData(width - 1, height - 1, 1, 1).data[3] === 255
  } catch {
    return width === 1 && height === 1 ? null : false
  } finally {
    // Gives the memory back at once.
    one.width = 0
    one.height = 0
  }
}

/** Pictures every browser draws; nothing is tried for them. */
const SURE_SIDE = 8_192
const SURE_AREA = 16_777_216
const answers = new WeakMap<Probe, Map<string, boolean>>()

/** Whether this browser draws a picture of ``width`` × ``height``: tried once per size and remembered; where nothing
 * can be tried, the known limits decide. Nothing that the browser can draw is closed. */
export function canvasDraws(width: number, height: number, probe: Probe = browserProbe, limits = canvasLimits()): boolean {
  if (width <= SURE_SIDE && height <= SURE_SIDE && width * height <= SURE_AREA) return true
  let known = answers.get(probe)
  if (!known) answers.set(probe, (known = new Map()))
  const key = `${width}x${height}`
  const before = known.get(key)
  if (before !== undefined) return before
  const tried = probe(1, 1) === null ? null : probe(width, height)
  const answer = tried ?? (width <= limits.side && height <= limits.side && width * height <= limits.area)
  known.set(key, answer)
  return answer
}

/** Whether a page as a PNG, JPG or WebP in ``scale`` can be drawn by this browser. */
export function pictureFits(format: DesignFormat, size: Size, scale: 1 | 2, draws: (width: number, height: number) => boolean = canvasDraws): boolean {
  const width = pixelWidth(format, size, scale)
  const height = Math.round((width * size.height) / size.width)
  return draws(width, height)
}

export function canvas(width: number, height: number): HTMLCanvasElement {
  const one = document.createElement('canvas')
  one.width = Math.max(1, Math.round(width))
  one.height = Math.max(1, Math.round(height))
  return one
}

function options(images: Map<string, Source>): DrawOptions {
  return { quality: 'full', editing: false, images }
}

/** A page as a picture ``width`` pixels wide; see-through without its background, white under a JPG. */
export function pagePicture(page: Page, size: Size, width: number, images: Map<string, Source>, how: { transparent: boolean; white: boolean }): HTMLCanvasElement {
  const k = width / size.width
  const out = canvas(width, size.height * k)
  const ctx = out.getContext('2d')
  if (!ctx) throw new Error('canvas')
  if (how.white) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, out.width, out.height)
  }
  ctx.scale(k, k)
  drawPage(ctx, { ...page, elements: visible(page, size) }, size, { ...options(images), background: !how.transparent })
  return out
}

const EDGE = 0.5

/**
 * A page with a margin all round (the bleed of the print PDF): the background runs over the edge, and images and
 * shapes that end at the edge run on with it; what reaches over the edge shows up to the margin.
 */
export function bleedPicture(page: Page, size: Size, margin: number, bleed: boolean, dpi: number, images: Map<string, Source>): HTMLCanvasElement {
  const k = dpi / 96
  const out = canvas((size.width + margin * 2) * k, (size.height + margin * 2) * k)
  const ctx = out.getContext('2d')
  if (!ctx) throw new Error('canvas')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, out.width, out.height)
  ctx.scale(k, k)
  ctx.translate(margin, margin)
  const shown = visible(page, size)
  if (!bleed) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, size.width, size.height)
    ctx.clip()
    drawPage(ctx, { ...page, elements: shown }, size, options(images))
    ctx.restore()
    return out
  }
  const paint = canvasPaint(ctx, backgroundOf(page), { x: 0, y: 0, width: size.width, height: size.height })
  if (paint) {
    ctx.fillStyle = paint
    ctx.fillRect(-margin, -margin, size.width + margin * 2, size.height + margin * 2)
  }
  // First the stretched copies of what ends exactly at an edge, then the page itself over them.
  for (const element of shown) {
    if (!['image', 'frame', 'shape'].includes(element.type) || (element.rotation || 0) % 360 !== 0) continue
    const left = Math.abs(element.x) <= EDGE
    const top = Math.abs(element.y) <= EDGE
    const right = Math.abs(element.x + element.width - size.width) <= EDGE
    const bottom = Math.abs(element.y + element.height - size.height) <= EDGE
    if (!left && !top && !right && !bottom) continue
    const x = element.x - (left ? margin : 0)
    const y = element.y - (top ? margin : 0)
    drawElement(ctx, { ...element, x, y, width: element.width + (left ? margin : 0) + (right ? margin : 0), height: element.height + (top ? margin : 0) + (bottom ? margin : 0) }, options(images))
  }
  for (const element of shown) drawElement(ctx, element, options(images))
  return out
}

/** One element alone as a picture of its own box, for what a slide cannot hold as it is; with ``margin``
 * design pixels all round (room for its shadow, ``shadowMargin``). */
export function elementPicture(element: Element, images: Map<string, Source>, margin = 0): HTMLCanvasElement {
  const most = 2400
  const k = Math.max(0.25, Math.min(2, most / Math.max(element.width + margin * 2, element.height + margin * 2, 1)))
  const out = canvas((element.width + margin * 2) * k, (element.height + margin * 2) * k)
  const ctx = out.getContext('2d')
  if (!ctx) throw new Error('canvas')
  ctx.scale(k, k)
  ctx.globalAlpha = typeof element.opacity === 'number' ? Math.min(1, Math.max(0, element.opacity)) : 1
  drawElement(ctx, { ...element, x: margin, y: margin, rotation: 0, opacity: 1 }, options(images))
  return out
}

export function backgroundPicture(page: Page, size: Size): HTMLCanvasElement {
  const k = Math.min(1, 2000 / Math.max(size.width, size.height))
  const out = canvas(size.width * k, size.height * k)
  const ctx = out.getContext('2d')
  if (!ctx) throw new Error('canvas')
  ctx.scale(k, k)
  drawPage(ctx, { ...page, elements: [] }, size, { quality: 'full', editing: false })
  return out
}

export function blobOf(picture: HTMLCanvasElement, type: 'image/png' | 'image/jpeg' | 'image/webp', quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => picture.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('blob'))), type, quality))
}
