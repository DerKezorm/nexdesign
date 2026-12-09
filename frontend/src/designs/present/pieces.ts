/**
 * A text in pieces for its animation: letter by letter, word by word or line by line. Every character of the text
 * (the paragraphs one after another, without a sign between them) belongs to a piece or, for blanks between letters
 * and words, to none. A piece's box comes from the same line layout the text is drawn with.
 */
import type { Element } from '../model'
import { GHOST, layout, textOf, type Paragraph } from '../render/text'

export type Unit = 'letter' | 'word' | 'line'
export type Box = { x: number; y: number; width: number; height: number }
/** ``of[c]`` is the piece of character c (-1: none); ``boxes[i]`` where piece i stands in the element. */
export type PieceMap = { count: number; of: number[]; boxes: Box[] }

const cache = new WeakMap<Element, Map<Unit, PieceMap>>()

function characters(paragraphs: Paragraph[]): string[] {
  return paragraphs.map((paragraph) => paragraph.runs.map((run) => run.text).join(''))
}

function measured(element: Element): { lines: { y: number; height: number; pieces: { text: string; x: number; width: number }[] }[] } | null {
  try {
    return layout(textOf(element), Math.max(1, element.width))
  } catch {
    return null
  }
}

export function pieceMap(element: Element, unit: Unit): PieceMap {
  const known = cache.get(element)?.get(unit)
  if (known) return known
  const texts = characters(textOf(element).paragraphs)
  const of: number[] = []
  let count = 0
  const lines = measured(element)
  if (unit === 'line') {
    // Lines from the layout: every character of a line, blanks too.
    let at = 0
    for (const line of lines?.lines ?? []) {
      const length = line.pieces.reduce((sum, piece) => sum + piece.text.length, 0)
      if (!length) continue
      for (let i = 0; i < length; i++) of[at + i] = count
      at += length
      count++
    }
    const total = texts.reduce((sum, text) => sum + text.length, 0)
    for (let i = 0; i < total; i++) if (of[i] === undefined) of[i] = Math.max(0, count - 1)
    if (!count && total) count = 1
  } else {
    for (const text of texts) {
      let inWord = false
      for (let i = 0; i < text.length; i++) {
        const char = text[i]
        if (/\s/.test(char)) {
          of.push(-1)
          inWord = false
          continue
        }
        // The second half of a pair (an emoji) stays with its first.
        const low = i > 0 && /[\uDC00-\uDFFF]/.test(char) && /[\uD800-\uDBFF]/.test(text[i - 1])
        if (unit === 'letter') {
          if (!low) count++
          of.push(count - 1)
        } else {
          if (!inWord) count++
          inWord = true
          of.push(count - 1)
        }
      }
    }
  }
  // Boxes: each character takes its share of the width of the laid-out piece it is in.
  const boxes: Box[] = Array.from({ length: count }, () => ({ x: Infinity, y: Infinity, width: -Infinity, height: -Infinity }))
  let at = 0
  for (const line of lines?.lines ?? []) {
    for (const piece of line.pieces) {
      const length = piece.text.length
      for (let i = 0; i < length; i++) {
        const index = of[at + i]
        if (index === undefined || index < 0 || !boxes[index]) continue
        const box = boxes[index]
        const left = piece.x + (piece.width * i) / length
        const right = piece.x + (piece.width * (i + 1)) / length
        box.x = Math.min(box.x, left)
        box.y = Math.min(box.y, line.y)
        box.width = Math.max(box.width, right)
        box.height = Math.max(box.height, line.y + line.height)
      }
      at += length
    }
  }
  for (const box of boxes) {
    if (!Number.isFinite(box.x)) Object.assign(box, { x: 0, y: 0, width: 0, height: 0 })
    else Object.assign(box, { width: box.width - box.x, height: box.height - box.y })
  }
  const made = { count, of, boxes }
  if (!cache.has(element)) cache.set(element, new Map())
  cache.get(element)!.set(unit, made)
  return made
}

export function pieceCount(element: Element, unit: Unit): number {
  return element.type === 'text' ? pieceMap(element, unit).count : 0
}

/** The text with only the pieces ``keep`` answers yes for (blanks: ``keep(-1)``); the others keep their places and are
 * not drawn, so no line moves. */
export function maskedText(element: Element, map: PieceMap, keep: (piece: number) => boolean): Element {
  const fields = textOf(element)
  let at = 0
  const paragraphs: Paragraph[] = fields.paragraphs.map((paragraph) => ({
    ...paragraph,
    runs: paragraph.runs.flatMap((run) => {
      if (run.field) {
        const shown = keep(map.of[at] ?? -1)
        at += run.text.length
        return [shown ? run : { ...run, color: GHOST }]
      }
      const out: typeof paragraph.runs = []
      let text = ''
      let state: boolean | null = null
      for (const char of run.text.split('')) {
        const shown = keep(map.of[at] ?? -1)
        at++
        if (state !== null && shown !== state) {
          out.push(state ? { ...run, text } : { ...run, text, color: GHOST })
          text = ''
        }
        state = shown
        text += char
      }
      if (text) out.push(state ? { ...run, text } : { ...run, text, color: GHOST })
      return out
    }),
  }))
  return { ...element, paragraphs, style: fields.style }
}
