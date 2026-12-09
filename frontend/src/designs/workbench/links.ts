/**
 * "Link" on any element: a web address, a mail address or a page of the same design. Kept in the
 * element's ``href`` (``link`` belongs to the QR code) as ``https://…``, ``mailto:…`` or ``page:<id of the page>``, so
 * a link to a page follows it when the pages change their order. Nothing else is ever opened: whatever a document
 * brings is checked again where it is used.
 */
import { boundsOf, type Element } from '../model'

export type LinkKind = 'web' | 'mail' | 'page'
export type Checked = { href: string; ok: boolean; kind: LinkKind | null }
type PageRef = { id: string }

const MAIL = /^[^\s@/:]+@[^\s@/]+\.[^\s@/]+$/
const PAGE_WORD = /^(?:seite|page|s\.?|p\.?)?\s*#?\s*(\d{1,3})$/i

function mailOk(rest: string): boolean {
  try {
    return MAIL.test(decodeURIComponent(rest.split('?')[0]))
  } catch {
    return false
  }
}

function webAddress(link: string): boolean {
  try {
    const url = new URL(link)
    return (url.protocol === 'https:' || url.protocol === 'http:') && !/\s/.test(link) && (url.hostname.includes('.') || url.hostname === 'localhost')
  } catch {
    return false
  }
}

/** A link as typed: "" takes it away; "Seite 3" (or "3") is the third page; a mail address gets "mailto:"; a web
 * address without its start gets "https://". Anything else (``javascript:``, ``data:``, a page that is not there)
 * is not a link. */
export function checkLink(input: string, pages: PageRef[]): Checked {
  const text = input.trim()
  if (!text) return { href: '', ok: true, kind: null }
  if (text.length > 2000) return { href: text, ok: false, kind: null }
  const page = PAGE_WORD.exec(text)
  if (page) {
    const index = Number(page[1]) - 1
    const found = pages[index]
    return found ? { href: `page:${found.id}`, ok: true, kind: 'page' } : { href: text, ok: false, kind: 'page' }
  }
  if (/^mailto:/i.test(text)) {
    return { href: 'mailto:' + text.slice(7), ok: mailOk(text.slice(7)), kind: 'mail' }
  }
  if (MAIL.test(text)) return { href: 'mailto:' + text, ok: true, kind: 'mail' }
  const href = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : 'https://' + text
  return { href, ok: webAddress(href), kind: 'web' }
}

/** Where an element's link leads, checked again (a document of another person may bring anything). */
export function linkTarget(href: unknown, pages: PageRef[]): { kind: 'web' | 'mail'; url: string } | { kind: 'page'; index: number } | null {
  if (typeof href !== 'string' || !href) return null
  if (href.startsWith('page:')) {
    const index = pages.findIndex((page) => page.id === href.slice(5))
    return index >= 0 ? { kind: 'page', index } : null
  }
  if (/^mailto:/i.test(href)) return mailOk(href.slice(7)) ? { kind: 'mail', url: href } : null
  return webAddress(href) ? { kind: 'web', url: href } : null
}

export function linkOf(element: Element): string | null {
  return typeof element.href === 'string' && element.href ? element.href : null
}

/** The link as the field shows it: "Seite 3" for a page, the address without "mailto:" for mail. */
export function linkText(href: string, pages: PageRef[], pageWord: (n: number) => string): string {
  const target = linkTarget(href, pages)
  if (!target) return href.startsWith('page:') ? '' : href
  if (target.kind === 'page') return pageWord(target.index + 1)
  if (target.kind === 'mail') return target.url.slice(7)
  return target.url
}

/** The box a link covers on a PDF sheet, in points from the sheet's bottom left: the element's box once turned (a
 * turned element gets the box around it), cut at the page's edges; null when nothing of it is on the page. */
export function pdfRect(element: Pick<Element, 'x' | 'y' | 'width' | 'height' | 'rotation'>, size: { width: number; height: number }, margin = 0): [number, number, number, number] | null {
  const box = boundsOf(element)
  const left = Math.max(0, box.x)
  const top = Math.max(0, box.y)
  const right = Math.min(size.width, box.x + box.width)
  const bottom = Math.min(size.height, box.y + box.height)
  if (right <= left || bottom <= top) return null
  const pt = (px: number) => Math.round((px / 96) * 72 * 100) / 100
  const sheetHeight = size.height + margin * 2
  return [pt(margin + left), pt(sheetHeight - (margin + bottom)), pt(margin + right), pt(sheetHeight - (margin + top))]
}

/** The front element with a link under a point of the page (turned ones turned back first), among ``elements``. */
export function linkAt(elements: Element[], at: { x: number; y: number }): Element | null {
  for (let index = elements.length - 1; index >= 0; index--) {
    const element = elements[index]
    if (element.hidden || !linkOf(element)) continue
    const angle = (-(element.rotation || 0) * Math.PI) / 180
    const cx = element.x + element.width / 2
    const cy = element.y + element.height / 2
    const lx = (at.x - cx) * Math.cos(angle) - (at.y - cy) * Math.sin(angle)
    const ly = (at.x - cx) * Math.sin(angle) + (at.y - cy) * Math.cos(angle)
    if (Math.abs(lx) <= element.width / 2 && Math.abs(ly) <= element.height / 2) return element
  }
  return null
}
