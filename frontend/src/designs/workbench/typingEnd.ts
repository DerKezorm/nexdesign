/**
 * What ending to type into a field leaves behind: an empty text field goes (a new one that never got a letter takes its
 * step with it), a shape typed empty keeps no text. The field is looked for on every page, not only on the one shown:
 * a page change ends the typing after the workbench may already show the next page.
 */
import type { DesignDocument } from '../model'
import { hasShapeText, holdsText, takesText } from '../render/shapeText'
import { blank, textOf } from '../render/text'

export type TypingEnd = { kind: 'keep' } | { kind: 'clearShapeText'; page: number } | { kind: 'dropStep' } | { kind: 'remove'; page: number }

export function typingEnd(doc: DesignDocument, one: string, created: boolean, canDropStep: boolean): TypingEnd {
  const page = doc.pages.findIndex((candidate) => candidate.elements.some((element) => element.id === one))
  const element = page < 0 ? undefined : doc.pages[page].elements.find((candidate) => candidate.id === one)
  if (!element) return { kind: 'keep' }
  if (takesText(element)) return holdsText(element) && !hasShapeText(element) ? { kind: 'clearShapeText', page } : { kind: 'keep' }
  if (!blank(textOf(element).paragraphs)) return { kind: 'keep' }
  return created && canDropStep ? { kind: 'dropStep' } : { kind: 'remove', page }
}
