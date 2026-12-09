/**
 * The transition "Gleiten": what stands on both pages
 * glides to its new place and takes its size, turn, see-through and colour along; everything else dissolves. An element
 * of the new page finds its partner on the page before by the same id, by the element it was copied from (``twin``,
 * set when a page is duplicated) or by the same kind and content (the same text, picture or shape). Each partner is
 * used once, in the order of the layers.
 */
import type { Element, Page } from '../model'
import { plainText, textOf } from '../render/text'

/** The element a copy came from: "Seite duplizieren" keeps it so the copy glides from its original. */
const twinOf = (element: Element) => (typeof element.twin === 'string' && element.twin ? element.twin : element.id)

function contentKey(element: Element): string | null {
  const kind = element.type
  if (kind === 'text') {
    try {
      const words = plainText(textOf(element).paragraphs).trim()
      return words ? `text:${words}` : null
    } catch {
      return null
    }
  }
  if (kind === 'image' || kind === 'frame') return typeof element.image === 'string' && element.image ? `${kind}:${element.image}` : null
  if (kind === 'shape') return `shape:${String(element.shape ?? 'rect')}:${typeof element.path === 'string' ? element.path : ''}`
  return null
}

/** For every element of ``after`` with a partner in ``before``: after id → the element before. */
export function glidePairs(before: Element[], after: Element[]): Map<string, Element> {
  const pairs = new Map<string, Element>()
  const used = new Set<string>()
  const byId = new Map(before.map((element) => [element.id, element]))
  const byTwin = new Map<string, Element>()
  for (const element of before) if (!byTwin.has(twinOf(element))) byTwin.set(twinOf(element), element)
  const take = (one: Element, partner: Element | undefined) => {
    if (!partner || used.has(partner.id) || partner.type !== one.type) return false
    pairs.set(one.id, partner)
    used.add(partner.id)
    return true
  }
  for (const one of after) {
    if (!take(one, byId.get(one.id)) && !take(one, byTwin.get(twinOf(one)))) take(one, byId.get(twinOf(one)))
  }
  for (const one of after) {
    if (pairs.has(one.id)) continue
    const key = contentKey(one)
    if (!key) continue
    take(one, before.find((element) => !used.has(element.id) && contentKey(element) === key))
  }
  return pairs
}

const lerp = (a: number, b: number, p: number) => a + (b - a) * p

function turn(a: number, b: number, p: number): number {
  let delta = (((b - a) % 360) + 540) % 360 - 180
  if (delta === -180) delta = 180
  return (((a + delta * p) % 360) + 360) % 360
}

const HEX = /^#([0-9a-f]{6})$/i

/** Two colour codes mixed; anything else (gradients, "none") changes at the middle. */
export function mixColor(a: unknown, b: unknown, p: number): unknown {
  if (typeof a === 'string' && typeof b === 'string') {
    const ma = HEX.exec(a)
    const mb = HEX.exec(b)
    if (ma && mb) {
      const na = parseInt(ma[1], 16)
      const nb = parseInt(mb[1], 16)
      const part = (shift: number) => Math.round(lerp((na >> shift) & 255, (nb >> shift) & 255, p))
      return `#${[16, 8, 0].map((shift) => part(shift).toString(16).padStart(2, '0')).join('')}`
    }
  }
  return p < 0.5 ? a : b
}

/** The new element on its way: place, size, turn, see-through, fill and text colour and size between the two. */
export function glided(before: Element, after: Element, p: number): Element {
  const out: Element = {
    ...after,
    x: lerp(before.x, after.x, p),
    y: lerp(before.y, after.y, p),
    width: lerp(before.width, after.width, p),
    height: lerp(before.height, after.height, p),
    rotation: turn(before.rotation ?? 0, after.rotation ?? 0, p),
    opacity: lerp(typeof before.opacity === 'number' ? before.opacity : 1, typeof after.opacity === 'number' ? after.opacity : 1, p),
  }
  if (after.fill !== undefined || before.fill !== undefined) out.fill = mixColor(before.fill, after.fill, p)
  if (typeof after.stroke === 'string' || typeof before.stroke === 'string') out.stroke = mixColor(before.stroke, after.stroke, p)
  const styleA = before.style as Record<string, unknown> | undefined
  const styleB = after.style as Record<string, unknown> | undefined
  if (after.type === 'text' && styleA && styleB) {
    const style: Record<string, unknown> = { ...styleB }
    if (typeof styleA.size === 'number' && typeof styleB.size === 'number') style.size = lerp(styleA.size, styleB.size, p)
    if (styleA.color !== undefined || styleB.color !== undefined) style.color = mixColor(styleA.color, styleB.color, p)
    out.style = style
  }
  return out
}

/** The pages of a show as their timelines need them: what glides in does not also play its own way in. */
export function glidingPages<T extends Pick<Page, 'elements' | 'transition'>>(pages: T[], kinds: string[]): T[] {
  return pages.map((page, index) => {
    if (index === 0 || kinds[index] !== 'glide') return page
    const pairs = glidePairs(pages[index - 1].elements, page.elements)
    if (!pairs.size) return page
    return {
      ...page,
      elements: page.elements.map((element) => {
        if (!pairs.has(element.id)) return element
        const own = element.animation as Record<string, unknown> | undefined
        const mode = own?.mode
        if (mode === 'out' || mode === 'both') return { ...element, animation: { ...own, mode: 'out' } }
        // It arrives by gliding: its own way in falls away, clicks, times and loops stay.
        return { ...element, animation: { ...(own ?? {}), kind: 'none' } }
      }),
    }
  })
}
