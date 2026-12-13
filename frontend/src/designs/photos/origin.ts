/**
 * The words around a stock photo, without a screen: the line under a hit, the group "Herkunft"
 * and the credit line on the page. The line on the page is an ordinary text field
 * marked ``creditLine``: it may be moved and styled, its words come from the photos on the page and nobody types in it.
 * Whoever deletes it turns "Quelle im Design zeigen" off for the photos of its page, also under CC BY: nexdesign puts the
 * line in and says what the licence asks, the rest is up to the person.
 */
import type { StockOrigin } from '../api'
import { newId, type DesignDocument, type Element, type Page } from '../model'
import { fitText } from '../workbench/ops'

type T = (key: string, values?: Record<string, unknown>) => string

export const SERVICE_NAMES: Record<StockOrigin['service'], string> = { openverse: 'Openverse', pexels: 'Pexels', pixabay: 'Pixabay', unsplash: 'Unsplash' }

/** "CC BY 4.0" → "by"; Openverse's three licences nexdesign shows. */
export function licenseKind(origin: Pick<StockOrigin, 'service' | 'license'>): 'by' | 'cc0' | 'pdm' | 'pexels' | 'pixabay' | 'unsplash' {
  if (origin.service !== 'openverse') return origin.service
  const license = (origin.license || '').toUpperCase()
  if (license.startsWith('CC BY')) return 'by'
  if (license === 'PDM') return 'pdm'
  return 'cc0'
}

/** Whether the licence asks for the author's name: "Quelle im Design zeigen" then says so. */
export function creditRequired(origin: Pick<StockOrigin, 'service' | 'license'>): boolean {
  return licenseKind(origin) === 'by'
}

/** Under a hit: "Pexels · J. Berg", "Openverse · CC BY", "Openverse · CC0". */
export function hitLine(hit: Pick<StockOrigin, 'service' | 'author' | 'license'>, t: T): string {
  const service = SERVICE_NAMES[hit.service]
  if (hit.service !== 'openverse') return hit.author ? `${service} · ${hit.author}` : service
  const kind = licenseKind(hit)
  return `${service} · ${kind === 'by' ? 'CC BY' : kind === 'pdm' ? t('photos.publicDomain') : 'CC0'}`
}

/** "Pexels · Foto von J. Berg". */
export function serviceLine(origin: StockOrigin, t: T): string {
  const service = SERVICE_NAMES[origin.service]
  return origin.author ? t('photos.origin.by', { service, author: origin.author }) : service
}

/** "Lizenz: Pexels-Lizenz, ohne Namensnennung erlaubt" and its kin. */
export function licenseLine(origin: StockOrigin, t: T): string {
  const kind = licenseKind(origin)
  if (kind === 'by') return t('photos.origin.licenseBy', { license: origin.license || 'CC BY' })
  return t(`photos.origin.license_${kind}`)
}

/** One photo in the credit line: "J. Berg / Pexels", "J. Berg / Openverse · CC BY 4.0". */
export function creditPart(origin: StockOrigin): string {
  const service = SERVICE_NAMES[origin.service]
  const named = origin.service === 'openverse' ? `${service} · ${origin.license || 'CC0'}` : service
  return origin.author ? `${origin.author} / ${named}` : named
}

export function isOrigin(value: unknown): value is StockOrigin {
  return !!value && typeof value === 'object' && ['openverse', 'pexels', 'pixabay', 'unsplash'].includes((value as StockOrigin).service)
}

/** The stock photos on a page whose credit shows, in the order they lie, groups included. */
function credited(elements: Element[], out: StockOrigin[] = []): StockOrigin[] {
  for (const element of elements) {
    if (Array.isArray(element.children)) credited(element.children, out)
    if (element.image && isOrigin(element.origin) && element.showCredit !== false) out.push(element.origin)
    // The images on a mockup's surfaces bring their origin along.
    for (const content of mockupContents(element)) if (isOrigin(content.origin) && content.showCredit !== false) out.push(content.origin)
  }
  return out
}

/** The words of the line: "Foto: … · …", one entry per author and service. */
export function creditText(page: Page, t: T): string {
  const parts = [...new Set(credited(page.elements).map((origin) => creditPart(origin)))]
  return parts.length ? t('photos.origin.line', { parts: parts.join(' · ') }) : ''
}

function lineOf(page: Page): Element | undefined {
  return page.elements.find((element) => element.creditLine === true)
}

function newLine(text: string, page: { width: number; height: number }): Element {
  const size = Math.max(8, Math.round(Math.min(page.width, page.height) * 0.018))
  const width = Math.round(page.width * 0.6)
  const margin = Math.round(Math.min(page.width, page.height) * 0.03)
  const element = fitText({
    id: newId('e'),
    type: 'text',
    name: '',
    creditLine: true,
    x: margin,
    y: 0,
    width,
    height: size * 1.3,
    rotation: 0,
    opacity: 1,
    paragraphs: [{ runs: [{ text }] }],
    style: { font: 'Inter', size, bold: false, italic: false, underline: false, strike: false, color: '#14141a' },
    align: 'left',
    lineHeight: 1.3,
    letterSpacing: 0,
    effect: null,
  })
  return { ...element, y: Math.max(0, page.height - margin - element.height) }
}

type Content = { origin?: unknown; showCredit?: boolean }

function mockupContents(element: Element): Content[] {
  if (element.type !== 'mockup' || !Array.isArray(element.surfaces)) return []
  return (element.surfaces as { content?: Content | null }[]).map((surface) => surface?.content).filter((content): content is Content => !!content && typeof content === 'object')
}

function creditsOff(elements: Element[]): Element[] {
  return elements.map((element) => {
    if (mockupContents(element).some((content) => isOrigin(content.origin) && content.showCredit !== false)) {
      const surfaces = (element.surfaces as { content?: Content | null }[]).map((surface) => (surface?.content && isOrigin(surface.content.origin) ? { ...surface, content: { ...surface.content, showCredit: false } } : surface))
      return { ...element, surfaces }
    }
    const children = Array.isArray(element.children) ? creditsOff(element.children) : element.children
    const off = element.image && isOrigin(element.origin) && element.showCredit !== false
    return off || children !== element.children ? { ...element, ...(off ? { showCredit: false } : {}), ...(children !== element.children ? { children } : {}) } : element
  })
}

/** A credit line the person deleted stays deleted: the photos of its page no longer show their source. */
export function creditsDropped(before: DesignDocument, given: DesignDocument): DesignDocument {
  const had = new Set(before.pages.filter((page) => lineOf(page)).map((page) => page.id))
  const pages = given.pages.map((page) => (had.has(page.id) && !lineOf(page) ? { ...page, elements: creditsOff(page.elements) } : page))
  return pages.some((page, index) => page !== given.pages[index]) ? { ...given, pages } : given
}

/** Each page's credit line as its photos ask: set, changed in its words only, or gone. The same document
 * comes back when nothing changes. */
export function syncCredits(doc: DesignDocument, size: { width: number; height: number }, t: T): DesignDocument {
  const pages = doc.pages.map((page) => {
    const text = creditText(page, t)
    const line = lineOf(page)
    if (!text && !line) return page
    if (!text) return { ...page, elements: page.elements.filter((element) => element !== line) }
    if (!line) return { ...page, elements: [...page.elements, newLine(text, size)] }
    const runs = (line.paragraphs as { runs?: { text: string }[] }[] | undefined)?.[0]?.runs ?? []
    const now = runs.map((run) => run.text).join('')
    if (now === text && (line.paragraphs as unknown[]).length === 1) return page
    const style = runs[0] && typeof runs[0] === 'object' ? { ...runs[0], text } : { text }
    const next = fitText({ ...line, paragraphs: [{ runs: [style] }] })
    return { ...page, elements: page.elements.map((element) => (element === line ? next : element)) }
  })
  return pages.some((page, index) => page !== doc.pages[index]) ? { ...doc, pages } : doc
}
