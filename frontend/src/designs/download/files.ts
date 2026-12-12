/**
 * The files of "Herunterladen": PNG and JPG in 1× and 2× (several pages in one ZIP file), the print
 * PDF with a bleed of 3 mm and crop marks, PowerPoint with text that stays text. Everything is
 * made in the browser from the state shown, so a person who only looks gets the last saved state.
 */
import { knowPages } from '../render/mockup'
import { unzipSync, zipSync } from 'fflate'
import { PDFDocument, rgb } from 'pdf-lib'

import { pagePx, type DesignDocument, type Element, type Page } from '../model'
import { cropOf, shadowMargin } from '../render/draw'
import { firstColor, isGradient } from '../render/paint'
import { cellText, tableLayout, tableOf } from '../render/table'
import { hasGradient, resolved, shownText, textOf, type TextFields } from '../render/text'
import { showOf } from '../present/animation'
import { linkOf, linkTarget } from '../workbench/links'
import { ungroup } from '../workbench/ops'
import { addMotion, shapeNames } from './pptxMotion'
import { addPdfLinks } from './pdfLinks'
import { backgroundPicture, blobOf, bleedPicture, elementPicture, pagePicture, pixelWidth, prepare, visible, type Size } from './render'

export type Kind = 'png' | 'jpg' | 'webp' | 'pdf' | 'pptx' | 'mp4' | 'gif'
/** ``quality``, ``gifScale`` and ``gifTransparent`` belong to the moving downloads (``motion.ts``). */
export type Choice = { kind: Kind; scale: 1 | 2; transparent: boolean; bleed: boolean; marks: boolean; quality?: 720 | 1080; gifScale?: 50 | 75 | 100; gifTransparent?: boolean }

export const BLEED_MM = 3
/** JPG and WebP are written with the same quality. */
export const PICTURE_QUALITY = 0.92
const PICTURE_TYPE = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' } as const

/** The kinds that are one picture per page (in a ZIP file for several pages). */
export function isPicture(kind: Kind): kind is 'png' | 'jpg' | 'webp' {
  return kind === 'png' || kind === 'jpg' || kind === 'webp'
}

/** "Durchsichtiger Hintergrund": PNG and WebP keep it; JPG knows no transparency. */
export function seeThrough(choice: Pick<Choice, 'kind' | 'transparent'>): boolean {
  return (choice.kind === 'png' || choice.kind === 'webp') && choice.transparent
}

let webpKnown: boolean | null = null
/** Whether this browser writes WebP from a canvas (Chrome, Edge, Firefox do; Safari gives a PNG instead). Asked once. */
export function canWriteWebp(make: () => HTMLCanvasElement = () => document.createElement('canvas')): boolean {
  if (webpKnown !== null) return webpKnown
  try {
    const canvas = make()
    canvas.width = 1
    canvas.height = 1
    webpKnown = canvas.toDataURL('image/webp').startsWith('data:image/webp')
  } catch {
    webpKnown = false
  }
  return webpKnown
}

/** For tests: forget what ``canWriteWebp`` found. */
export function forgetWebp(): void {
  webpKnown = null
}
const MM = 96 / 25.4
/** Larger pictures than this many pixels break browsers; the print PDF then goes below 300 dpi. */
const MOST_PIXELS = 60_000_000

/** A file name from the design's name: what file systems refuse goes, umlauts and emoji stay. */
export function fileName(name: string): string {
  // eslint-disable-next-line no-control-regex
  const clean = name.replace(/[/\\:*?"<>|\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().replace(/^\.+/, '')
  return clean.slice(0, 180) || 'Design'
}

export type Made = { blob: Blob; name: string }
type Stop = () => boolean

class Cancelled extends Error {}

function check(stop: Stop): void {
  if (stop()) throw new Cancelled('cancelled')
}

export function isCancelled(error: unknown): boolean {
  return error instanceof Cancelled
}

/** The chosen pages as one file. ``pages`` are indices of the document's pages, in their order. */
export async function makeFile(doc: DesignDocument, name: string, pages: number[], choice: Choice, stop: Stop = () => false, pageWord = 'Seite'): Promise<Made> {
  const size = pagePx(doc.format)
  knowPages(doc.pages, size)
  const chosen = pages.map((index) => doc.pages[index]).filter(Boolean)
  const images = await prepare(chosen)
  check(stop)
  const base = fileName(name)
  if (isPicture(choice.kind)) {
    const width = pixelWidth(doc.format, size, choice.scale)
    const type = PICTURE_TYPE[choice.kind]
    const how = { transparent: seeThrough(choice), white: choice.kind === 'jpg' }
    const files: Record<string, Uint8Array> = {}
    for (const [at, page] of chosen.entries()) {
      check(stop)
      const blob = await blobOf(pagePicture(page, size, width, images, how), type, choice.kind === 'png' ? undefined : PICTURE_QUALITY)
      // A browser that cannot write WebP gives a PNG instead: better no file than a wrong one.
      if (blob.type && blob.type !== type) throw new Error('picture type')
      if (chosen.length === 1) return { blob, name: `${base}.${choice.kind}` }
      files[`${base} – ${pageWord} ${pages[at] + 1}.${choice.kind}`] = new Uint8Array(await blob.arrayBuffer())
    }
    const zipped = zipSync(files, { level: 0 })
    return { blob: new Blob([zipped as BlobPart], { type: 'application/zip' }), name: `${base}.zip` }
  }
  if (choice.kind === 'pdf') return { blob: await printPdf(chosen, size, choice, images, stop), name: `${base}.pdf` }
  if (choice.kind !== 'pptx') throw new Error(`${choice.kind} is made by motion.ts`)
  return { blob: await slides(chosen, size, images, stop), name: `${base}.pptx` }
}

// ---- The print PDF ----------------------------------------------------------------------------------------------------

async function printPdf(pages: Page[], size: Size, choice: Choice, images: Parameters<typeof bleedPicture>[5], stop: Stop): Promise<Blob> {
  const pdf = await PDFDocument.create()
  // Crop marks need room outside the page: without a bleed they get a white margin of the same width.
  const margin = choice.bleed || choice.marks ? BLEED_MM * MM : 0
  const outer = { width: size.width + margin * 2, height: size.height + margin * 2 }
  const dpi = Math.min(300, Math.sqrt(MOST_PIXELS / ((outer.width / 96) * (outer.height / 96))))
  const pt = (px: number) => (px / 96) * 72
  const sheets: ReturnType<PDFDocument['addPage']>[] = []
  for (const page of pages) {
    check(stop)
    const picture = bleedPicture(page, size, margin, choice.bleed, dpi, images)
    const jpg = await pdf.embedJpg(await (await blobOf(picture, 'image/jpeg', 0.95)).arrayBuffer())
    const sheet = pdf.addPage([pt(outer.width), pt(outer.height)])
    sheets.push(sheet)
    sheet.drawImage(jpg, { x: 0, y: 0, width: pt(outer.width), height: pt(outer.height) })
    const trim = { x: pt(margin), y: pt(margin), width: pt(size.width), height: pt(size.height) }
    sheet.setTrimBox(trim.x, trim.y, trim.width, trim.height)
    if (choice.bleed) sheet.setBleedBox(0, 0, pt(outer.width), pt(outer.height))
    if (choice.marks) marks(sheet, trim, pt(margin))
  }
  // Links of elements as link annotations, once every sheet is there (a link may lead to a later page).
  addPdfLinks(pdf, sheets, pages, size, margin)
  const bytes = await pdf.save()
  return new Blob([bytes as BlobPart], { type: 'application/pdf' })
}

/** Crop marks in the corners, in line with the edges of the page, ending short of it. */
function marks(sheet: ReturnType<PDFDocument['addPage']>, trim: { x: number; y: number; width: number; height: number }, margin: number): void {
  const gap = (0.5 / 25.4) * 72
  const lines: [number, number, number, number][] = []
  const xs = [trim.x, trim.x + trim.width]
  const ys = [trim.y, trim.y + trim.height]
  for (const x of xs) {
    lines.push([x, 0, x, margin - gap])
    lines.push([x, trim.y + trim.height + gap, x, trim.y * 2 + trim.height])
  }
  for (const y of ys) {
    lines.push([0, y, margin - gap, y])
    lines.push([trim.x + trim.width + gap, y, trim.x * 2 + trim.width, y])
  }
  for (const [x1, y1, x2, y2] of lines) {
    // White under black, so the marks show on dark backgrounds too.
    sheet.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 1.2, color: rgb(1, 1, 1) })
    sheet.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 0.4, color: rgb(0, 0, 0) })
  }
}

// ---- PowerPoint ---------------------------------------------------------------------------------------------------------

function hex(color: string): string {
  const value = color.replace('#', '')
  if (/^[0-9a-f]{3}$/i.test(value)) return value.split('').map((c) => c + c).join('').toUpperCase()
  return value.slice(0, 6).toUpperCase()
}

/** Effects a slide has as text: the others (bent text, hollow, neon …) go as pictures, as they look. */
const SLIDE_EFFECTS = new Set(['shadow', 'outline', 'box'])

/** Whether a text can stay text on a slide: bent text, effects of its own and colour runs into pictures. */
function editableText(element: Element, fields: TextFields): boolean {
  return element.type === 'text' && (!fields.effect || SLIDE_EFFECTS.has(fields.effect.type)) && !hasGradient(fields)
}

async function dataUrl(picture: HTMLCanvasElement): Promise<string> {
  return picture.toDataURL('image/png')
}

async function slides(pages: Page[], size: Size, images: Parameters<typeof elementPicture>[1], stop: Stop): Promise<Blob> {
  const { default: PptxGenJS } = await import('pptxgenjs')
  const pptx = new PptxGenJS()
  // PowerPoint takes slides up to 56 inches: larger formats shrink to fit, as a whole.
  const fit = Math.min(1, 56 / Math.max(size.width / 96, size.height / 96))
  const inch = (px: number) => (px / 96) * fit
  pptx.defineLayout({ name: 'nexdesign', width: inch(size.width), height: inch(size.height) })
  pptx.layout = 'nexdesign'
  // Motion (transitions, ways in and out) as in presenting: the timelines of the pages as shown. A group going part by
  // part goes as its members, each a shape of its own with its own way in.
  const shown = pages.map((page) => visible(page, size))
  const show = showOf(pages.map((page, index) => ({ ...page, elements: shown[index] })))
  const lists = shown.map((list, index) =>
    list.flatMap((element) => (show.lines[index].items.get(element.id)?.parts ? ungroup([element], element.id).elements.filter((one) => !one.hidden) : [element])),
  )
  const names = shapeNames(lists, show.transitions.map((one) => one.kind))
  for (const [index, page] of pages.entries()) {
    check(stop)
    const slide = pptx.addSlide()
    // "Notizen" of the page go with it as the slide's speaker notes.
    if (page.notes?.trim()) slide.addNotes(page.notes.trim())
    const background = (page as Page & { fill?: unknown }).fill ?? page.background
    if (isGradient(background)) slide.background = { data: await dataUrl(backgroundPicture(page, size)) }
    else if (typeof background === 'string' && background !== 'none') slide.background = { color: hex(background) }
    for (const element of lists[index]) {
      const objectName = names[index].get(element.id)
      // A link of the element: to an address, or to a slide of this file.
      const target = linkTarget(linkOf(element), pages)
      const hyperlink = target ? (target.kind === 'page' ? { slide: target.index + 1 } : { url: target.url }) : null
      const box = { x: inch(element.x), y: inch(element.y), w: inch(element.width), h: inch(element.height) }
      const rotate = element.rotation || 0
      const fields = element.type === 'text' ? textOf(element) : null
      if (fields && editableText(element, fields)) {
        slide.addText(textRuns(fields, fit, hyperlink), {
          ...box,
          objectName,
          rotate,
          margin: 0,
          valign: 'top',
          fit: 'none',
          align: fields.align === 'justify' ? 'justify' : fields.align,
          lineSpacingMultiple: fields.lineHeight,
          charSpacing: (fields.letterSpacing / 100) * fields.style.size * 0.75 * fit,
          transparency: Math.round((1 - (typeof element.opacity === 'number' ? element.opacity : 1)) * 100),
          ...(fields.effect?.type === 'box' ? { fill: { color: hex(fields.effect.color) } } : {}),
          ...(fields.effect?.type === 'shadow'
            ? { shadow: { type: 'outer', color: hex(fields.effect.color), blur: fields.effect.blur * 0.75 * fit, offset: fields.effect.distance * 0.75 * fit, angle: Math.round(fields.effect.angle), opacity: 0.6 } }
            : {}),
        })
        continue
      }
      if (element.type === 'table' && !rotate && (typeof element.opacity !== 'number' || element.opacity >= 1)) {
        // A real table: its texts stay editable.
        const table = tableOf(element)
        const grid = tableLayout(table)
        const border = (width: number) => (width ? { type: 'solid' as const, pt: Math.max(0.25, width * 0.75 * fit), color: hex(table.lineColor) } : { type: 'none' as const })
        const rows = table.cells.map((line, r) =>
          line.map((cell, c) => {
            const fields = cellText(cell, table)
            return {
              text: textRuns(fields, fit),
              options: {
                ...(cell.fill && cell.fill !== 'none' ? { fill: { color: hex(firstColor(cell.fill)) } } : {}),
                align: fields.align === 'justify' ? ('justify' as const) : fields.align,
                valign: 'top' as const,
                lineSpacingMultiple: table.lineHeight,
                margin: inch(table.padding),
                border: [border(table.h[r][c]), border(table.v[r][c + 1]), border(table.h[r + 1][c]), border(table.v[r][c])] as [ReturnType<typeof border>, ReturnType<typeof border>, ReturnType<typeof border>, ReturnType<typeof border>],
              },
            }
          }),
        )
        slide.addTable(rows, { objectName, x: box.x, y: box.y, w: inch(grid.width), colW: table.cols.map(inch), rowH: grid.heights.map(inch), autoPage: false })
        continue
      }
      // A shadow reaches beyond the box: the picture and its place grow by its room all round.
      const margin = shadowMargin(element)
      const room = inch(margin)
      slide.addImage({ objectName, data: await dataUrl(elementPicture(element, images, margin)), x: box.x - room, y: box.y - room, w: box.w + room * 2, h: box.h + room * 2, rotate, ...(hyperlink ? { hyperlink } : {}) })
    }
  }
  const written = (await pptx.write({ outputType: 'uint8array' })) as Uint8Array
  const files = addMotion(unzipSync(written), show, pages, names, size)
  return new Blob([zipSync(files) as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' })
}

type Run = { text: string; options: Record<string, unknown> }

function textRuns(fields: TextFields, fit: number, hyperlink: { url: string } | { slide: number } | null = null): Run[] {
  const runs: Run[] = []
  fields.paragraphs.forEach((paragraph, index) => {
    const last = index === fields.paragraphs.length - 1
    const parts = paragraph.runs.length ? paragraph.runs : [{ text: '' }]
    parts.forEach((run, at) => {
      const style = resolved(run, fields.style)
      runs.push({
        text: shownText(run.text, fields.caps),
        options: {
          fontFace: style.font,
          fontSize: Math.max(1, Math.round(style.size * 0.75 * fit * 10) / 10),
          bold: style.bold,
          italic: style.italic,
          ...(style.underline ? { underline: { style: 'sng' } } : {}),
          ...(style.strike ? { strike: 'sngStrike' } : {}),
          color: hex(firstColor(style.color)),
          ...(fields.effect?.type === 'outline' ? { outline: { color: hex(fields.effect.color), size: fields.effect.width * 0.75 * fit } } : {}),
          ...(paragraph.list && at === 0 ? { bullet: paragraph.numbered ? { type: 'number' } : true } : {}),
          ...(hyperlink ? { hyperlink } : {}),
          ...(at === parts.length - 1 && !last ? { breakLine: true } : {}),
        },
      })
    })
  })
  return runs
}

// ---- Warnings before the print PDF ------------------------------------------------------------------------------------

/** Photos with less than 150 dpi in their size on the page: page number and dpi, formats in mm or inches only. */
export function lowPhotos(doc: DesignDocument, pages: number[]): { page: number; dpi: number }[] {
  if (doc.format.unit === 'px') return []
  const found: { page: number; dpi: number }[] = []
  const walk = (elements: Element[], page: number) => {
    for (const element of elements) {
      if (element.hidden) continue
      if (element.type === 'group') walk(element.children ?? [], page)
      if ((element.type !== 'image' && element.type !== 'frame') || !Array.isArray(element.pixels) || !element.image) continue
      const [w, h] = element.pixels as [number, number]
      const crop = cropOf(element)
      const dpi = Math.min((w * crop.w) / (element.width / 96), (h * crop.h) / (element.height / 96))
      if (dpi < 150) found.push({ page: page + 1, dpi: Math.round(dpi) })
    }
  }
  for (const index of pages) walk(doc.pages[index]?.elements ?? [], index)
  return found
}
