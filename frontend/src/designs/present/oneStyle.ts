/**
 * "Ein Stil für alles" without AI: every page of a design gets one matching set of animations at once. Headings (the
 * biggest texts of a page) get a text motion, large photos a motion and a slow zoom or pan, the rest the page's style,
 * and every page a transition. Click steps, their order and the times "ab … s / bis … s" stay as they were.
 */
import type { DesignDocument, Element, Page } from '../model'
import { textOf } from '../render/text'
import type { ElementAnimation } from './animation'

export const ONE_STYLES = ['calm', 'lively', 'elegant', 'playful'] as const
export type OneStyle = (typeof ONE_STYLES)[number]

type Recipe = {
  page: Record<string, unknown>
  heading: Partial<ElementAnimation>
  picture: Partial<ElementAnimation>
  small: Partial<ElementAnimation> | null
  transition: Record<string, unknown>
}

const RECIPES: Record<OneStyle, Recipe> = {
  calm: {
    page: { kind: 'fade', speed: 'normal' },
    heading: { kind: 'ascend', unit: 'word', speed: 'normal' },
    picture: { kind: 'fade', speed: 'slow', loop: 'zoomIn', strength: 'weak' },
    small: null,
    transition: { kind: 'fade', speed: 'normal' },
  },
  lively: {
    page: { kind: 'pop', speed: 'fast' },
    heading: { kind: 'jump', unit: 'letter', speed: 'normal' },
    picture: { kind: 'zoom', speed: 'normal', loop: 'zoomIn', strength: 'medium' },
    small: { kind: 'page', loop: 'pulse', strength: 'weak' },
    transition: { kind: 'push', speed: 'normal' },
  },
  elegant: {
    page: { kind: 'float', speed: 'slow' },
    heading: { kind: 'focus', unit: 'word', speed: 'slow' },
    picture: { kind: 'fade', speed: 'slow', loop: 'pan', strength: 'weak' },
    small: null,
    transition: { kind: 'line', speed: 'slow' },
  },
  playful: {
    page: { kind: 'stamp', speed: 'normal' },
    heading: { kind: 'typewriter', unit: 'letter', speed: 'normal' },
    picture: { kind: 'pop', speed: 'normal' },
    small: { kind: 'page', loop: 'wiggle', strength: 'weak' },
    transition: { kind: 'circle', speed: 'normal' },
  },
}

/** What an element keeps of its own animation: clicks and times. */
function kept(element: Element): Partial<ElementAnimation> {
  const raw = (element.animation ?? {}) as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const key of ['click', 'order', 'from', 'until']) if (raw[key] !== undefined) out[key] = raw[key]
  return out as Partial<ElementAnimation>
}

function textSize(element: Element): number {
  const fields = textOf(element)
  let size = fields.style.size
  for (const paragraph of fields.paragraphs) for (const run of paragraph.runs) if (typeof run.size === 'number') size = Math.max(size, run.size)
  return size
}

function isPicture(element: Element): boolean {
  return element.type === 'image' || (element.type === 'frame' && typeof element.image === 'string' && !!element.image)
}

function styled(page: Page, recipe: Recipe | null, pageArea: number): Page {
  const texts = page.elements.filter((element) => element.type === 'text' && element.creditLine !== true)
  const biggest = Math.max(0, ...texts.map(textSize))
  const elements = page.elements.map((element) => {
    const keep = kept(element)
    const has = Object.keys(keep).length > 0
    if (!recipe) {
      if (!has) {
        const { animation: _gone, ...rest } = element
        void _gone
        return rest as Element
      }
      return { ...element, animation: keep }
    }
    let own: Partial<ElementAnimation> | null = null
    if (element.type === 'text' && element.creditLine !== true && biggest > 0 && textSize(element) >= biggest * 0.8) own = recipe.heading
    else if (isPicture(element) && element.width * element.height >= pageArea * 0.2) own = recipe.picture
    else if (recipe.small && element.type !== 'text' && element.width * element.height <= pageArea * 0.04) own = recipe.small
    if (!own && !has) {
      const { animation: _gone, ...rest } = element
      void _gone
      return rest as Element
    }
    return { ...element, animation: { ...(own ?? { kind: 'page' }), ...keep } }
  })
  if (!recipe) {
    const { animation: _a, transition: _t, ...rest } = page
    void _a
    void _t
    return { ...rest, elements }
  }
  return { ...page, animation: { ...recipe.page }, transition: { ...recipe.transition }, elements }
}

/** The design with one style for everything, or (``null``) without any animation and transition. */
export function withOneStyle(doc: DesignDocument, style: OneStyle | null, size: { width: number; height: number }): DesignDocument {
  const recipe = style ? RECIPES[style] : null
  return { ...doc, pages: doc.pages.map((page) => styled(page, recipe, size.width * size.height)) }
}
