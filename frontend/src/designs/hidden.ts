/**
 * Hidden pages ("Seite ausblenden"): a page marked ``hidden`` stays in the workbench, greyed in the page strip, and is
 * left out when presenting, on the page for guests and in downloads (unless "Ausgeblendete Seiten mitnehmen" is set).
 */
import type { DesignDocument, Page } from './model'

export function isHiddenPage(page: Pick<Page, 'hidden'>): boolean {
  return page.hidden === true
}

const kept = new WeakMap<DesignDocument, { doc: DesignDocument; indices: number[] }>()

/** The design without its hidden pages, and where each page left stands in the whole design. A design whose pages are
 * all hidden keeps them all (presenting nothing helps nobody). The same design gives the same answer object. */
export function shownPages(doc: DesignDocument): { doc: DesignDocument; indices: number[] } {
  const found = kept.get(doc)
  if (found) return found
  const indices = doc.pages.flatMap((page, index) => (isHiddenPage(page) ? [] : [index]))
  const made = !indices.length || indices.length === doc.pages.length ? { doc, indices: doc.pages.map((_, index) => index) } : { doc: { ...doc, pages: indices.map((index) => doc.pages[index]) }, indices }
  kept.set(doc, made)
  return made
}

/** Where to start among the shown pages for a page of the whole design: itself, or the next shown one after it (the
 * last shown one at the end). */
export function startAmong(indices: number[], page: number): number {
  const at = indices.findIndex((index) => index >= page)
  return at < 0 ? Math.max(0, indices.length - 1) : at
}

/** The pages of a download: the hidden ones only when they are wanted. */
export function withoutHidden(pages: Pick<Page, 'hidden'>[], indices: number[], keepHidden: boolean): number[] {
  if (keepHidden) return indices
  const shown = indices.filter((index) => pages[index] && !isHiddenPage(pages[index]))
  return shown.length > 0 ? shown : indices
}
