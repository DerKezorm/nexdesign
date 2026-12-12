/**
 * Things that load first (an upload, a stock photo, a tile whose drawing comes from the server) are asked for on one
 * page, maybe for one picture frame, and arrive a moment later. Meanwhile the person goes on working: adds a page,
 * types, deletes. What arrives lands on the document as it is then, where it was asked for; when that page or frame
 * went meanwhile, it lands nowhere and nothing changes.
 */
import type { DesignDocument, Element } from '../model'
import { patchDeep, withElements } from './ops'

/** Where something that loads first was asked for: its page (by id), a point on it, the picture frame it is for. */
/** ``surface``: the surface of a mockup the image goes onto. */
export type Aim = { page: string; at?: { x: number; y: number }; frame?: string; surface?: number }

/** An element that may lie inside groups. */
export function findDeep(elements: readonly Element[], id: string): Element | null {
  for (const element of elements) {
    if (element.id === id) return element
    if (element.type === 'group' && element.children) {
      const found = findDeep(element.children, id)
      if (found) return found
    }
  }
  return null
}

/** The element on the page that holds ``id``: itself, or the group around it. */
export function topOf(elements: readonly Element[], id: string): string | null {
  for (const element of elements) {
    if (element.id === id) return element.id
    if (element.type === 'group' && element.children && findDeep(element.children, id)) return element.id
  }
  return null
}

/**
 * What arrived, on ``doc`` as it is now: into the frame of ``aim`` (``fill`` gives the filled frame) or, without a
 * frame, ``element`` onto the page. The new document, the index of the page and what to choose there; null when the
 * page or the frame is gone.
 */
export function landed(
  doc: DesignDocument,
  aim: Aim,
  element: Element | null,
  fill?: (frame: Element) => Element,
): { doc: DesignDocument; index: number; chosen: string } | null {
  const index = doc.pages.findIndex((page) => page.id === aim.page)
  if (index < 0) return null
  const list = doc.pages[index].elements
  if (aim.frame) {
    const frame = findDeep(list, aim.frame)
    if (!frame || !fill) return null
    const top = topOf(list, aim.frame) ?? aim.frame
    return { doc: withElements(doc, index, (now) => patchDeep(now, aim.frame!, fill)), index, chosen: top }
  }
  if (!element) return null
  return { doc: withElements(doc, index, (now) => [...now, element]), index, chosen: element.id }
}
