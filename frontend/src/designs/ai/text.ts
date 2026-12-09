/**
 * Texte mit KI without a screen: what goes to the AI and how its proposals go into the design.
 *
 * - A proposal replaces the whole field or the marked part and takes the formatting at the start of what it
 *   replaces; line breaks become paragraphs, which keep the list mark of the paragraph they start in.
 * - "Texte füllen" takes every text field of every page, also inside groups, except locked ones, tables and the credit
 *   line of stock photos.
 * - "Nach:" offers common languages, the one chosen last on top; English by default, German for English text.
 */
import type { DesignDocument, Element } from '../model'
import { listFields, listKind, normalize, plainText, textOf, type ListKind, type Paragraph, type Run, type TextStyle } from '../render/text'
import { fitText } from '../workbench/ops'

/** The languages of "Nach:", as the server knows them (``services/ai_texts.py`` ``LANGUAGES``). */
export const LANGUAGES = ['en', 'de', 'fr', 'es', 'it', 'nl', 'pt', 'pl', 'cs', 'da', 'sv', 'no', 'fi', 'el', 'tr', 'uk', 'ru', 'ar', 'zh', 'ja'] as const
export type Language = (typeof LANGUAGES)[number]

const LAST_KEY = 'nexdesign.ai.language'

/** The run style at an offset (the character there, or the one before it at the very end). */
function runStyleAt(paragraphs: Paragraph[], at: number): { style: TextStyle; list: ListKind | null } {
  let offset = 0
  let last: { style: TextStyle; list: ListKind | null } = { style: {}, list: null }
  for (const paragraph of paragraphs) {
    const list = listKind(paragraph)
    if (!paragraph.runs.length) {
      if (offset === at) return { style: {}, list }
    }
    for (const run of paragraph.runs) {
      const { text, ...style } = run
      last = { style, list }
      if (at >= offset && at < offset + text.length) return last
      offset += text.length
    }
    if (offset === at && paragraph.runs.length) return last
    offset += 1
  }
  return last
}

/** The paragraphs with ``start`` to ``end`` (offsets in the plain text, "\n" between paragraphs) replaced by ``text``
 * in the formatting that holds at ``start``. */
export function replaceRange(paragraphs: Paragraph[], start: number, end: number, text: string): Paragraph[] {
  const { style, list } = runStyleAt(paragraphs, start)
  const before: Paragraph[] = []
  const after: Paragraph[] = []
  let head: Run[] = []
  let tail: Run[] = []
  let headList = list
  let tailList: ListKind | null = null
  let offset = 0
  paragraphs.forEach((paragraph) => {
    const length = paragraph.runs.reduce((sum, run) => sum + run.text.length, 0)
    const from = offset
    const to = offset + length
    offset = to + 1
    if (to < start) return before.push(paragraph)
    if (from > end) return after.push(paragraph)
    // This paragraph holds the start, the end or both.
    if (from <= start && start <= to) {
      headList = listKind(paragraph)
      head = cut(paragraph.runs, 0, start - from)
    }
    if (from <= end && end <= to) {
      tailList = listKind(paragraph)
      tail = cut(paragraph.runs, end - from, length)
    }
  })
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  const made: Paragraph[] = lines.map((line, index) => {
    const runs: Run[] = []
    if (index === 0) runs.push(...head)
    if (line) runs.push({ ...style, text: line })
    if (index === lines.length - 1) runs.push(...tail)
    const keep = index === 0 ? headList : index === lines.length - 1 ? tailList || list : list
    return { runs, ...listFields(keep) }
  })
  return normalize([...before, ...made, ...after])
}

function cut(runs: Run[], from: number, to: number): Run[] {
  const out: Run[] = []
  let offset = 0
  for (const run of runs) {
    const a = Math.max(from, offset) - offset
    const b = Math.min(to, offset + run.text.length) - offset
    if (b > a) out.push({ ...run, text: run.text.slice(a, b) })
    offset += run.text.length
  }
  return out
}

/** A text field as the AI sees it in "Texte füllen". */
export type FillField = { id: string; text: string; size: number }

function fillableOne(element: Element): boolean {
  return element.type === 'text' && !element.locked && element.creditLine !== true
}

function eachText(elements: Element[], visit: (element: Element) => void): void {
  for (const element of elements) {
    if (element.locked) continue
    if (element.type === 'group' && element.children) eachText(element.children, visit)
    else if (fillableOne(element)) visit(element)
  }
}

/** Every text field "Texte füllen" fills, in page order. */
export function fillable(doc: DesignDocument): FillField[] {
  const out: FillField[] = []
  for (const page of doc.pages) {
    eachText(page.elements, (element) => {
      const fields = textOf(element)
      out.push({ id: element.id, text: plainText(fields.paragraphs), size: Math.round(fields.style.size) })
    })
  }
  return out
}

/** Whether the design has a text field at all: also a locked one counts, a table does not. */
export function hasTextFields(doc: DesignDocument): boolean {
  const any = (elements: Element[]): boolean =>
    elements.some((element) => (element.type === 'group' && element.children ? any(element.children) : element.type === 'text' && element.creditLine !== true))
  return doc.pages.some((page) => any(page.elements))
}

function mapTexts(elements: Element[], change: (element: Element) => Element): Element[] {
  return elements.map((element) => {
    if (element.type === 'group' && element.children) {
      const children = mapTexts(element.children, change)
      return children === element.children ? element : { ...element, children }
    }
    return element.type === 'text' ? change(element) : element
  })
}

/** One text field with all its text replaced, grown or shrunk in height like typing. */
export function withWholeText(element: Element, text: string): Element {
  const fields = textOf(element)
  const all = plainText(fields.paragraphs)
  return fitText({ ...element, paragraphs: replaceRange(fields.paragraphs, 0, all.length, text) })
}

/** The design with the proposals of "Texte füllen"; a field whose text changed since it was asked keeps its text. */
export function applyFill(doc: DesignDocument, asked: FillField[], answers: Record<string, string>): { doc: DesignDocument; ids: string[] } {
  const before = new Map(asked.map((field) => [field.id, field.text]))
  const ids: string[] = []
  const pages = doc.pages.map((page) => {
    const elements = mapTexts(page.elements, (element) => {
      const proposal = answers[element.id]
      if (proposal === undefined || !fillableOne(element)) return element
      if (plainText(textOf(element).paragraphs) !== before.get(element.id)) return element
      ids.push(element.id)
      return withWholeText(element, proposal)
    })
    return elements.some((element, index) => element !== page.elements[index]) ? { ...page, elements } : page
  })
  return { doc: ids.length ? { ...doc, pages } : doc, ids }
}

/** The element of an id anywhere in the design, and its page. */
export function findText(doc: DesignDocument, id: string): { element: Element; page: number } | null {
  const look = (elements: Element[]): Element | null => {
    for (const element of elements) {
      if (element.id === id) return element
      if (element.type === 'group' && element.children) {
        const found = look(element.children)
        if (found) return found
      }
    }
    return null
  }
  for (let page = 0; page < doc.pages.length; page++) {
    const element = look(doc.pages[page].elements)
    if (element) return { element, page }
  }
  return null
}

/** The design with one element changed wherever it stands. */
export function withText(doc: DesignDocument, id: string, change: (element: Element) => Element): DesignDocument {
  const pages = doc.pages.map((page) => {
    const elements = mapTexts(page.elements, (element) => (element.id === id ? change(element) : element))
    return elements.some((element, index) => element !== page.elements[index]) ? { ...page, elements } : page
  })
  return { ...doc, pages }
}

// ---- "Nach:" ------------------------------------------------------------------------------------------------

const ENGLISH = new Set(['the', 'and', 'of', 'to', 'is', 'are', 'with', 'for', 'you', 'your', 'at', 'on', 'in', 'from', 'our', 'we', 'join', 'party', 'this', 'it', 'be', 'by', 'free', 'new', 'all', 'more', 'today', 'now', 'get'])
const GERMAN = new Set(['der', 'die', 'das', 'und', 'mit', 'für', 'ist', 'sind', 'ein', 'eine', 'am', 'um', 'uhr', 'zum', 'zur', 'im', 'von', 'auf', 'bei', 'wir', 'dich', 'euch', 'ihr', 'sie', 'es', 'den', 'dem', 'des', 'nicht', 'auch', 'ab', 'jetzt', 'neu', 'alle'])

/** Whether a text reads as English: more English than German words, or none known and no German letters. */
export function looksEnglish(text: string): boolean {
  const words = text.toLowerCase().match(/[\p{L}']+/gu) ?? []
  let english = 0
  let german = 0
  for (const word of words) {
    if (ENGLISH.has(word)) english++
    if (GERMAN.has(word)) german++
  }
  if (/[äöüß]/i.test(text)) german++
  return english > german
}

export function lastLanguage(): Language | null {
  try {
    const found = localStorage.getItem(LAST_KEY)
    return (LANGUAGES as readonly string[]).includes(found ?? '') ? (found as Language) : null
  } catch {
    return null
  }
}

export function rememberLanguage(language: Language): void {
  try {
    localStorage.setItem(LAST_KEY, language)
  } catch {
    // A browser without storage only forgets the choice.
  }
}

/** The language "Nach:" starts with: English, German for English text; the one chosen last when it is another. */
export function startLanguage(text: string, last: Language | null = lastLanguage()): Language {
  const own: Language = looksEnglish(text) ? 'en' : 'de'
  if (last && last !== own) return last
  return own === 'en' ? 'de' : 'en'
}

/** The list of "Nach:": the one chosen last on top, then the rest in their order. */
export function languageList(last: Language | null = lastLanguage()): Language[] {
  return last ? [last, ...LANGUAGES.filter((one) => one !== last)] : [...LANGUAGES]
}
