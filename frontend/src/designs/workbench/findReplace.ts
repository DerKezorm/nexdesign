/**
 * "Suchen und ersetzen" (Ctrl/⌘+F): finds a piece of text on every page of a design, in text fields (across their
 * runs), in the cells of tables and in the texts of shapes, also inside groups; replaces one hit or all of them. Pure
 * functions without the screen: the workbench shows the hits (`FindSide.tsx`) and commits what `replaceHits` gives as
 * one step of the history.
 *
 * A hit never crosses a paragraph or a number field ("Seitenzahl"). Matching ignores case unless asked; the replacement
 * takes the formatting of the character where the hit begins. Locked elements are found but stay as they are; the
 * source line of the photos (`creditLine`) is not searched, it writes itself.
 */
import type { DesignDocument, Element } from '../model'
import { normalize, textOf, type Paragraph, type Run } from '../render/text'
import { grownForText } from '../render/shapeText'
import { fitText } from './ops'

export type Spot = { kind: 'text' } | { kind: 'shape' } | { kind: 'cell'; r: number; c: number }

export type Hit = {
  page: number
  /** Ids from the element on the page down to the one that holds the text (groups first). */
  path: string[]
  spot: Spot
  paragraph: number
  start: number
  end: number
  /** The words around the hit, for the list. */
  before: string
  match: string
  after: string
  locked: boolean
}

/** At most this many hits are listed (a design with a thousand "e" stays quick). */
export const MOST_HITS = 500
const AROUND = 24
/** Stands for the characters of a number field: no query contains it, so no hit runs into one. */
const FIELD_MARK = '￿'

function escaped(query: string): string {
  return query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** The search as a pattern: a literal piece of text, case ignored unless ``matchCase``; null for an empty query. */
export function pattern(query: string, matchCase: boolean): RegExp | null {
  if (!query) return null
  return new RegExp(escaped(query), matchCase ? 'gu' : 'giu')
}

/** The paragraph's text as it is searched: number fields masked. */
function searchable(paragraph: Paragraph): string {
  return paragraph.runs.map((run) => (run.field ? FIELD_MARK.repeat(run.text.length) : run.text)).join('')
}

function plain(paragraph: Paragraph): string {
  return paragraph.runs.map((run) => run.text).join('')
}

/** Where ``element`` keeps texts: its own paragraphs, a shape's text, the cells of a table. */
function places(element: Element): { spot: Spot; paragraphs: Paragraph[] }[] {
  if (element.type === 'text') return [{ spot: { kind: 'text' }, paragraphs: textOf(element).paragraphs }]
  if (element.type === 'shape' && element.text && typeof element.text === 'object') {
    return [{ spot: { kind: 'shape' }, paragraphs: textOf(element.text as Record<string, unknown>).paragraphs }]
  }
  if (element.type === 'table' && Array.isArray(element.cells)) {
    const out: { spot: Spot; paragraphs: Paragraph[] }[] = []
    ;(element.cells as unknown[]).forEach((line, r) => {
      if (!Array.isArray(line)) return
      line.forEach((cell, c) => {
        if (cell && typeof cell === 'object') out.push({ spot: { kind: 'cell', r, c }, paragraphs: textOf(cell as Record<string, unknown>).paragraphs })
      })
    })
    return out
  }
  return []
}

/** Reading order on a page: top to bottom, then left to right (a few pixels count as the same line). */
function reading(elements: Element[]): Element[] {
  return [...elements].sort((a, b) => Math.round(a.y / 8) - Math.round(b.y / 8) || a.x - b.x)
}

/** Every hit of ``query`` in the design, page by page in reading order; at most ``MOST_HITS``. */
export function findHits(doc: DesignDocument, query: string, matchCase: boolean): Hit[] {
  const regex = pattern(query, matchCase)
  if (!regex) return []
  const hits: Hit[] = []
  const walk = (page: number, elements: Element[], above: string[], lockedAbove: boolean) => {
    for (const element of reading(elements)) {
      if (hits.length >= MOST_HITS) return
      // The source line of the photos writes itself from the photos on its page: nobody types in it.
      if (element.creditLine === true) continue
      const path = [...above, element.id]
      const locked = lockedAbove || !!element.locked
      if (element.type === 'group') {
        walk(page, element.children ?? [], path, locked)
        continue
      }
      for (const place of places(element)) {
        place.paragraphs.forEach((paragraph, index) => {
          const text = searchable(paragraph)
          const shown = plain(paragraph)
          regex.lastIndex = 0
          for (let found = regex.exec(text); found; found = regex.exec(text)) {
            if (hits.length >= MOST_HITS) return
            const start = found.index
            const end = start + found[0].length
            hits.push({
              page,
              path,
              spot: place.spot,
              paragraph: index,
              start,
              end,
              before: (start > AROUND ? '…' : '') + shown.slice(Math.max(0, start - AROUND), start),
              match: shown.slice(start, end),
              after: shown.slice(end, end + AROUND) + (end + AROUND < shown.length ? '…' : ''),
              locked,
            })
          }
        })
      }
    }
  }
  doc.pages.forEach((page, index) => walk(index, page.elements, [], false))
  return hits
}

/** A key for a hit, the same as long as the text before it stays. */
export function hitKey(hit: Hit): string {
  const spot = hit.spot.kind === 'cell' ? `cell-${hit.spot.r}-${hit.spot.c}` : hit.spot.kind
  return `${hit.page}/${hit.path.join('/')}/${spot}/${hit.paragraph}/${hit.start}`
}

/** The paragraph's runs with ``ranges`` (sorted, apart) replaced by ``replacement`` in the formatting where each
 * begins. */
export function replaceInRuns(runs: Run[], ranges: { start: number; end: number }[], replacement: string): Run[] {
  const out: Run[] = []
  let offset = 0
  let at = 0
  for (const run of runs) {
    const style: Run = { ...run }
    delete style.field
    for (let i = 0; i < run.text.length; i++) {
      const position = offset + i
      while (at < ranges.length && ranges[at].end <= position) at++
      const range = ranges[at]
      if (range && range.start === position && replacement) out.push({ ...style, text: replacement })
      if (range && position >= range.start && position < range.end) continue
      out.push({ ...run, text: run.text[i] })
    }
    offset += run.text.length
  }
  return normalize([{ runs: out }])[0].runs
}

/** The raw paragraphs of a place with the hits of each paragraph replaced. */
function replacedParagraphs(raw: unknown, byParagraph: Map<number, Hit[]>, replacement: string): unknown[] {
  const list = Array.isArray(raw) ? [...raw] : []
  const read = textOf({ paragraphs: list }).paragraphs
  for (const [index, hits] of byParagraph) {
    const paragraph = read[index]
    if (!paragraph) continue
    const ranges = [...hits].sort((a, b) => a.start - b.start).filter((hit, at, all) => at === 0 || hit.start >= all[at - 1].end)
    const old = (list[index] && typeof list[index] === 'object' ? list[index] : {}) as Record<string, unknown>
    list[index] = { ...old, runs: replaceInRuns(paragraph.runs, ranges, replacement) }
  }
  return list
}

function changedElement(element: Element, hits: Hit[], replacement: string): Element {
  const grouped = new Map<string, Map<number, Hit[]>>()
  for (const hit of hits) {
    const key = hit.spot.kind === 'cell' ? `${hit.spot.r}/${hit.spot.c}` : hit.spot.kind
    const paragraphs = grouped.get(key) ?? new Map<number, Hit[]>()
    paragraphs.set(hit.paragraph, [...(paragraphs.get(hit.paragraph) ?? []), hit])
    grouped.set(key, paragraphs)
  }
  if (element.type === 'text') {
    const byParagraph = grouped.get('text')
    return byParagraph ? fitText({ ...element, paragraphs: replacedParagraphs(element.paragraphs, byParagraph, replacement) }) : element
  }
  if (element.type === 'shape') {
    const byParagraph = grouped.get('shape')
    const text = element.text as Record<string, unknown> | undefined
    if (!byParagraph || !text) return element
    return grownForText({ ...element, text: { ...text, paragraphs: replacedParagraphs(text.paragraphs, byParagraph, replacement) } })
  }
  if (element.type === 'table' && Array.isArray(element.cells)) {
    const cells = (element.cells as unknown[]).map((line, r) =>
      Array.isArray(line)
        ? line.map((cell, c) => {
            const byParagraph = grouped.get(`${r}/${c}`)
            if (!byParagraph || !cell || typeof cell !== 'object') return cell
            const raw = cell as Record<string, unknown>
            return { ...raw, paragraphs: replacedParagraphs(raw.paragraphs, byParagraph, replacement) }
          })
        : line,
    )
    return { ...element, cells }
  }
  return element
}

/**
 * The design with ``hits`` replaced by ``replacement`` (hits in locked elements stay), and how many were replaced.
 * Hits must come from ``findHits`` on this very document. The document comes back unchanged (the same object) when
 * nothing was replaced.
 */
export function replaceHits(doc: DesignDocument, hits: Hit[], replacement: string): { doc: DesignDocument; count: number } {
  const open = hits.filter((hit) => !hit.locked)
  if (!open.length) return { doc, count: 0 }
  const byPage = new Map<number, Hit[]>()
  for (const hit of open) byPage.set(hit.page, [...(byPage.get(hit.page) ?? []), hit])
  const walk = (elements: Element[], depth: number, hits: Hit[]): Element[] =>
    elements.map((element) => {
      const mine = hits.filter((hit) => hit.path[depth] === element.id)
      if (!mine.length) return element
      if (element.type === 'group') return { ...element, children: walk(element.children ?? [], depth + 1, mine) }
      return changedElement(element, mine.filter((hit) => hit.path.length === depth + 1), replacement)
    })
  const pages = doc.pages.map((page, index) => {
    const mine = byPage.get(index)
    return mine ? { ...page, elements: walk(page.elements, 0, mine) } : page
  })
  return { doc: { ...doc, pages }, count: open.length }
}
