/**
 * The page the server's own browser opens (``backend/app/services/renderer.py``) to draw designs for programs and other
 * nex apps: the export for programs and the picture of a design's first page for other nex apps. It draws with the very
 * functions of "Herunterladen" (``designs/download``), so a file made here is the file the person gets in the browser.
 * It also puts new texts into the fields of a design made from a template with the function of the
 * workbench, so a field grows like typing. Fonts and images come over the server's routes, which the server's
 * browser answers itself; nothing leaves the server.
 */
import { withWholeText } from './designs/ai/text'
import { makeFile, type Choice, type Kind } from './designs/download/files'
import { blobOf, pagePicture, prepare } from './designs/download/render'
import { pagePx, type DesignDocument, type Element } from './designs/model'
import { knowPages } from './designs/render/mockup'
import { syncCredits } from './designs/photos/origin'
import { coverCrop } from './designs/workbench/CropEditor'
import de from './i18n/de.json'
import en from './i18n/en.json'

type File = { name: string; type: string; data: string }

function base64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',', 2)[1] ?? '')
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

/** The chosen pages as one file, as "Herunterladen" makes it (one page PNG/JPG, several in a ZIP, the PDF). */
async function exportFile(doc: DesignDocument, name: string, pages: number[], kind: Kind, scale: 1 | 2): Promise<File> {
  const choice: Choice = { kind, scale, transparent: false, bleed: true, marks: false }
  const made = await makeFile(doc, name, pages, choice)
  return { name: made.name, type: made.blob.type, data: await base64(made.blob) }
}

/** The first page (or another) as a JPEG ``width`` pixels wide on white: the picture in a note and the preview. */
async function picture(doc: DesignDocument, page: number, width: number): Promise<File> {
  const size = pagePx(doc.format)
  knowPages(doc.pages, size)
  const shown = doc.pages[page] ?? doc.pages[0]
  const images = await prepare([shown])
  const blob = await blobOf(pagePicture(shown, size, Math.round(width), images, { transparent: false, white: true }), 'image/jpeg', 0.9)
  return { name: 'picture.jpg', type: 'image/jpeg', data: await base64(blob) }
}

function mapAll(elements: Element[], change: (element: Element) => Element): Element[] {
  return elements.map((element) => {
    const changed = change(element)
    if (changed.type === 'group' && changed.children) return { ...changed, children: mapAll(changed.children, change) }
    return changed
  })
}

/** An image of "Meine Bilder" as the server names it for a field. */
type Placed = { id: string; width: number; height: number; origin?: Record<string, unknown> | null }

/** The words of nexdesign in one language, for the credit line of stock photos. */
function words(lang: string): (key: string, values?: Record<string, unknown>) => string {
  const table = (lang === 'de' ? de : en) as unknown as Record<string, unknown>
  return (key, values) => {
    let found: unknown = table
    for (const part of key.split('.')) found = found && typeof found === 'object' ? (found as Record<string, unknown>)[part] : undefined
    const text = typeof found === 'string' ? found : key
    return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name: string) => String(values?.[name] ?? ''))
  }
}

/** New texts into the fields named by their ids, each whole field replaced in the formatting at its start and grown or
 * shrunk in height like typing (the function "Texte füllen" uses); new images into picture frames and images, cut to
 * cover them like an image dropped into a frame. The fonts load first, so the heights are right. A stock
 * photo brings its credit line, as in the workbench. */
async function fill(doc: DesignDocument, texts: Record<string, string>, images: Record<string, Placed> = {}, lang = 'en'): Promise<DesignDocument> {
  await prepare(doc.pages)
  const change = (element: Element): Element => {
    if (element.type === 'text' && Object.hasOwn(texts, element.id)) return withWholeText(element, texts[element.id])
    if ((element.type === 'frame' || element.type === 'image') && Object.hasOwn(images, element.id)) {
      const info = images[element.id]
      const pixels: [number, number] = [info.width, info.height]
      const placed: Element = { ...element, image: info.id, pixels, crop: coverCrop(element, pixels) }
      delete placed.origin
      delete placed.showCredit
      return info.origin ? { ...placed, origin: info.origin, showCredit: true } : placed
    }
    return element
  }
  const pages = doc.pages.map((page) => ({ ...page, elements: mapAll(page.elements, change) }))
  const filled = { ...doc, pages }
  return Object.keys(images).length ? syncCredits(filled, pagePx(doc.format), words(lang)) : filled
}

declare global {
  interface Window {
    nexdesignRender: {
      exportFile: typeof exportFile
      picture: typeof picture
      fill: typeof fill
    }
  }
}

window.nexdesignRender = { exportFile, picture, fill }
