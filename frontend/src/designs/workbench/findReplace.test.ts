// "Suchen und ersetzen": finding across pages, runs, tables, shapes and groups; replacing one or all.
import { describe, expect, it } from 'vitest'

import type { DesignDocument, Element } from '../model'
import { textOf } from '../render/text'
import { findHits, hitKey, MOST_HITS, replaceHits, replaceInRuns } from './findReplace'
import { asksForFind, shortcutText, SHORTCUTS } from './shortcuts'

const base = { name: '', x: 0, y: 0, width: 400, height: 40, rotation: 0, opacity: 1 }
const text = (id: string, runs: { text: string; bold?: boolean; field?: 'page' }[][], more: Partial<Element> = {}): Element => ({
  ...base,
  id,
  type: 'text',
  paragraphs: runs.map((line) => ({ runs: line })),
  ...more,
})
const doc = (...pages: Element[][]): DesignDocument => ({
  schema: 1,
  format: { key: 'custom', width: 800, height: 600, unit: 'px' },
  pages: pages.map((elements, index) => ({ id: `p${index}`, name: '', background: '#ffffff', elements })),
})
const words = (element: Element): string[] => textOf(element).paragraphs.map((p) => p.runs.map((run) => run.text).join(''))

describe('findHits', () => {
  it('finds every hit on every page, case ignored unless asked', () => {
    const d = doc([text('a', [[{ text: 'Sommerfest im Sommer' }]])], [text('b', [[{ text: 'Kein sommer hier' }]])])
    expect(findHits(d, 'sommer', false).map((hit) => [hit.page, hit.start])).toEqual([
      [0, 0],
      [0, 14],
      [1, 5],
    ])
    expect(findHits(d, 'sommer', true).map((hit) => [hit.page, hit.start])).toEqual([[1, 5]])
    expect(findHits(d, '', false)).toEqual([])
  })

  it('finds a word spread over runs with other formatting and shows the words around it', () => {
    const d = doc([text('a', [[{ text: 'Groß' }, { text: 'er Tag', bold: true }]])])
    const [hit] = findHits(d, 'roßer t', false)
    expect([hit.start, hit.end, hit.before, hit.match, hit.after]).toEqual([1, 8, 'G', 'roßer T', 'ag'])
  })

  it('treats the query literally', () => {
    const d = doc([text('a', [[{ text: 'Preis (netto) 5.00 * 2' }]])])
    expect(findHits(d, '(netto)', false)).toHaveLength(1)
    expect(findHits(d, '5.00 *', false)).toHaveLength(1)
    expect(findHits(d, '5x00', false)).toHaveLength(0)
  })

  it('looks into tables, shapes with text and groups, never across a page number', () => {
    const table: Element = { ...base, id: 't', type: 'table', cols: [100, 100], rows: [30], cells: [[{ paragraphs: [{ runs: [{ text: 'Tor 1' }] }] }, { paragraphs: [{ runs: [{ text: 'Tor 2' }] }] }]] }
    const shape: Element = { ...base, id: 's', type: 'shape', shape: 'rect', text: { paragraphs: [{ runs: [{ text: 'Tor!' }] }] } }
    const group: Element = { ...base, id: 'g', type: 'group', children: [text('in', [[{ text: 'Tor im Glück' }]])] }
    const field = text('n', [[{ text: 'Seite ' }, { text: '1', field: 'page' }]])
    const d = doc([table, shape, group, field])
    const hits = findHits(d, 'tor', false)
    expect(hits.map((hit) => `${hit.path.join('>')}:${hit.spot.kind}`).sort()).toEqual(['g>in:text', 's:shape', 't:cell', 't:cell'])
    expect(findHits(d, 'Seite 1', false)).toHaveLength(0)
    expect(findHits(d, 'Seite ', false)).toHaveLength(1)
  })

  it('lists the pages in reading order and keeps keys apart', () => {
    const d = doc([text('low', [[{ text: 'x' }]], { y: 300 }), text('high', [[{ text: 'x' }]], { y: 10 })])
    const hits = findHits(d, 'x', false)
    expect(hits.map((hit) => hit.path[0])).toEqual(['high', 'low'])
    expect(new Set(hits.map(hitKey)).size).toBe(2)
  })

  it('leaves out the source line of the photos, which writes itself', () => {
    const credit = text('c', [[{ text: 'Foto: Anna auf Unsplash' }]], { creditLine: true })
    const line = text('t', [[{ text: 'Unsplash zeigt Fotos' }]])
    expect(findHits(doc([credit, line]), 'unsplash', false).map((hit) => hit.path)).toEqual([['t']])
  })

  it('stops at the most hits it lists', () => {
    const d = doc([text('a', [[{ text: 'e'.repeat(MOST_HITS + 50) }]])])
    expect(findHits(d, 'e', false)).toHaveLength(MOST_HITS)
  })
})

describe('replaceInRuns', () => {
  it('takes the formatting where the hit begins and keeps the rest', () => {
    const runs = replaceInRuns([{ text: 'ab' }, { text: 'cd', bold: true }], [{ start: 1, end: 3 }], 'XY')
    expect(runs).toEqual([{ text: 'aXY' }, { text: 'd', bold: true }])
  })

  it('removes the hit when the replacement is empty and handles several hits', () => {
    expect(replaceInRuns([{ text: 'a-b-c' }], [{ start: 1, end: 2 }, { start: 3, end: 4 }], '')).toEqual([{ text: 'abc' }])
    expect(replaceInRuns([{ text: 'aa' }], [{ start: 0, end: 1 }, { start: 1, end: 2 }], 'bb')).toEqual([{ text: 'bbbb' }])
  })
})

describe('replaceHits', () => {
  it('replaces all hits on all pages in one new document and leaves the old one as it was', () => {
    const d = doc([text('a', [[{ text: 'Sommerfest' }], [{ text: 'im Sommer' }]])], [text('b', [[{ text: 'sommer' }]])])
    const made = replaceHits(d, findHits(d, 'sommer', false), 'Winter')
    expect(made.count).toBe(3)
    expect(words(made.doc.pages[0].elements[0])).toEqual(['Winterfest', 'im Winter'])
    expect(words(made.doc.pages[1].elements[0])).toEqual(['Winter'])
    expect(words(d.pages[0].elements[0])).toEqual(['Sommerfest', 'im Sommer'])
  })

  it('replaces just one hit', () => {
    const d = doc([text('a', [[{ text: 'eins eins eins' }]])])
    const hits = findHits(d, 'eins', false)
    expect(words(replaceHits(d, [hits[1]], 'zwei').doc.pages[0].elements[0])).toEqual(['eins zwei eins'])
  })

  it('reaches tables, shapes and groups and keeps their other fields', () => {
    const table: Element = { ...base, id: 't', type: 'table', cols: [100], rows: [30], lineColor: '#123456', cells: [[{ paragraphs: [{ runs: [{ text: 'Alt' }] }], fill: '#ff0000' }]] }
    const shape: Element = { ...base, id: 's', type: 'shape', shape: 'rect', text: { align: 'center', paragraphs: [{ runs: [{ text: 'Alt' }] }] } }
    const group: Element = { ...base, id: 'g', type: 'group', children: [text('in', [[{ text: 'Alt' }]]), text('other', [[{ text: 'Rest' }]])] }
    const d = doc([table, shape, group])
    const made = replaceHits(d, findHits(d, 'alt', false), 'Neu').doc.pages[0].elements
    const cell = (made[0].cells as { paragraphs: { runs: { text: string }[] }[]; fill: string }[][])[0][0]
    expect([cell.paragraphs[0].runs[0].text, cell.fill, made[0].lineColor]).toEqual(['Neu', '#ff0000', '#123456'])
    expect([(made[1].text as { align: string }).align, words({ ...base, id: 'x', type: 'text', ...(made[1].text as object) })[0]]).toEqual(['center', 'Neu'])
    expect(words(made[2].children![0])).toEqual(['Neu'])
    expect(made[2].children![1]).toBe(group.children![1])
  })

  it('leaves locked elements and locked groups as they are', () => {
    const d = doc([text('a', [[{ text: 'x' }]], { locked: true }), { ...base, id: 'g', type: 'group', locked: true, children: [text('in', [[{ text: 'x' }]])] }, text('b', [[{ text: 'x' }]], { y: 99 })])
    const hits = findHits(d, 'x', false)
    expect(hits.filter((hit) => hit.locked)).toHaveLength(2)
    const made = replaceHits(d, hits, 'y')
    expect(made.count).toBe(1)
    expect(made.doc.pages[0].elements[0]).toBe(d.pages[0].elements[0])
    expect(made.doc.pages[0].elements[1]).toBe(d.pages[0].elements[1])
    expect(replaceHits(d, hits.filter((hit) => hit.locked), 'y').doc).toBe(d)
  })
})

describe('the shortcut', () => {
  const key = (k: string, more: Partial<KeyboardEvent> = {}) => ({ key: k, ctrlKey: false, metaKey: false, altKey: false, ...more })
  it('opens with Ctrl+F on Windows and Linux and with ⌘F on a Mac, not with AltGr or alone', () => {
    expect(asksForFind(key('f', { ctrlKey: true }))).toBe(true)
    expect(asksForFind(key('F', { ctrlKey: true, shiftKey: true } as Partial<KeyboardEvent>))).toBe(true)
    expect(asksForFind(key('f', { metaKey: true }))).toBe(true)
    expect(asksForFind(key('f', { ctrlKey: true, altKey: true }))).toBe(false)
    expect(asksForFind(key('f'))).toBe(false)
  })
  it('reads as the platform names it', () => {
    const word = (name: string) => (name === 'mod' ? 'Strg' : name)
    expect(shortcutText(['mod', 'F'], false, word)).toBe('Strg+F')
    expect(shortcutText(['mod', 'F'], true, word)).toBe('⌘F')
    expect(SHORTCUTS[0].items.some((item) => item.id === 'find')).toBe(true)
  })
})
