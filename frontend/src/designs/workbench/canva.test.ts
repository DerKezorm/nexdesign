// Pasting from Canva, with what Canva put on the clipboard in format version 5 (ids of designs and pictures
// replaced).
import { describe, expect, it } from 'vitest'

import de from '../../i18n/de.json'
import type { Element } from '../model'
import { spliceParagraphs, type Paragraph } from '../render/text'
import { chooseFont, countLine, dataBlock, decodeCanva, encodeCanva, isCanva, MAX_ELEMENTS, placement, readCanva, skippedLine, type CanvaReport } from './canva'
import a4 from './canva-samples/a4-images.json'
import group from './canva-samples/probe-group.json'
import a4Text from './canva-samples/a4-text.html?raw'

const FAMILIES = new Set(['Inter', 'Montserrat', 'Open Sans', 'Playfair Display', 'Poppins', 'Caveat', 'Lora', 'Oswald', 'Roboto Mono', 'Questrial', 'Arimo'])
const A4 = { width: 793.7007874015748, height: 1122.51968503937 }
const SQUARE = { width: 1080, height: 1080 }

const text = (element: Element) => (element.paragraphs as Paragraph[]).map((p) => p.runs.map((r) => r.text).join('')).join('\n')
const clip = (data: unknown, rest = '') => encodeCanva(data, rest)

function t(key: string, options: Record<string, unknown> = {}): string {
  const parts = key.split('.')
  let node: unknown = de
  const count = typeof options.count === 'number' ? options.count : undefined
  for (const part of parts) node = (node as Record<string, unknown>)?.[part]
  if (node && typeof node === 'object' && count !== undefined) node = (node as Record<string, unknown>)[count === 1 ? 'one' : 'other']
  const found = typeof node === 'string' ? node : (() => {
    const plural = (key + (count === 1 ? '_one' : '_other')).split('.')
    let at: unknown = de
    for (const part of plural) at = (at as Record<string, unknown>)?.[part]
    return typeof at === 'string' ? at : key
  })()
  return found.replace(/\{\{(\w+)\}\}/g, (_, name) => String(options[name] ?? ''))
}

describe('the clipboard', () => {
  it('knows Canva by its marker and reads the data in UTF-16LE', () => {
    const html = clip(group)
    expect(isCanva(html)).toBe(true)
    expect(isCanva('<p>Hallo</p>')).toBe(false)
    const marker = /data-canva-clipboard="([^"]+)"/.exec(html)![1]
    expect(decodeCanva(marker)?.a).toBe(5)
    expect(decodeCanva('kaputt!!')).toBeNull()
  })
})

describe('texts, shapes and frames', () => {
  it('reads a page with pictures and frames: frames empty, texts with their formatting', () => {
    const read = readCanva(clip(a4, a4Text), A4, FAMILIES)!
    expect(read.report).toMatchObject({ texts: 2, shapes: 0, frames: 7, images: 7, fallback: false })
    const texts = read.elements.filter((element) => element.type === 'text')
    expect(text(texts[0])).toMatch(/^Lorem ipsum dolor sit amet/)
    expect(texts[0].align).toBe('justify')
    expect((texts[0].paragraphs as Paragraph[])[0].runs[0]).toMatchObject({ font: 'Montserrat', size: 16, bold: false })
    // Same page size: 1:1 at the same place.
    expect(texts[0].x).toBeCloseTo(429.29, 1)
    expect(texts[0].y).toBeCloseTo(79.37, 1)
    expect(texts[1].y).toBeCloseTo(826.58, 1)
    // Everything Canva had on its page stays on it (A is the top, B the left).
    for (const element of read.elements.filter((one) => one.type !== 'frame')) expect(element.x + element.width).toBeLessThanOrEqual(A4.width + 0.5)
    const frames = read.elements.filter((element) => element.type === 'frame')
    expect(frames).toHaveLength(7)
    expect(frames.every((frame) => !frame.image)).toBe(true)
  })

  it('takes groups apart, keeps turns, colours, lines and the bold words', () => {
    const read = readCanva(clip(group), SQUARE, FAMILIES)!
    // The circle, the line; the chart and the table are left out.
    expect(read.report).toMatchObject({ texts: 3, shapes: 2, frames: 0, images: 0 })
    expect(read.report.skipped).toEqual({ chart: 1, table: 1 })
    const circle = read.elements.find((element) => element.type === 'shape')!
    expect(circle).toMatchObject({ shape: 'path', fill: '#000000', width: 324, height: 324 })
    expect(circle.rotation).toBeCloseTo(310.37, 1)
    // The group's top is 119, its left 74: its children move with it (the circle sits in the middle of the page).
    expect(circle.x).toBeCloseTo(378, 0)
    expect(circle.y).toBeCloseTo(378, 0)
    const alphaBox = read.elements.find((element) => element.type === 'text')!
    expect(alphaBox.x + alphaBox.width / 2).toBeCloseTo(540, 0)
    const line = read.elements.find((element) => element.type === 'line')!
    expect(line.rotation).toBeCloseTo(0, 3)
    expect(line.x + line.width / 2).toBeCloseTo(540, 0)
    expect(line.y + line.height / 2).toBeCloseTo(540, 0)
    expect(line.width).toBeCloseTo(345.6, 1)
    expect((line.stroke as { color: string }).color).toBe('#ffffff')
    const alpha = read.elements.find((element) => element.type === 'text' && text(element).startsWith('Alpha'))!
    expect(text(alpha)).toBe('Alpha Beta Gamma Delta Epsilon\nZweite Zeile')
    const runs = (alpha.paragraphs as Paragraph[])[0].runs
    expect(runs.filter((run) => run.bold).map((run) => run.text)).toEqual([' Beta', 'Epsilon'])
    expect((alpha.paragraphs as Paragraph[])[1].runs).toMatchObject([{ text: 'Zweite Zeile', bold: true }])
    expect(runs[0]).toMatchObject({ font: 'Open Sans', size: 42.6666 })
  })

  it('decodes runs from the changes and their distances', () => {
    const block = dataBlock({ a: { C: { A: ['ab cd ef\n'], C: [{ C: 'YAFdtQi73Xs,0', G: '20px', c: 'right' }, { I: 'bold', M: '#ff0000' }, { J: true, N: true }], D: [0, 3, 2] } } }, 16)!
    expect(block.align).toBe('right')
    expect(block.paragraphs).toHaveLength(1)
    expect(block.paragraphs[0].runs).toEqual([
      { text: 'ab ', fontId: 'YAFdtQi73Xs,0', size: 20 },
      { text: 'cd', fontId: 'YAFdtQi73Xs,0', size: 20, bold: true, color: '#ff0000' },
      { text: ' ef', fontId: 'YAFdtQi73Xs,0', size: 20 },
    ])
  })
})

describe('a paste from Canva into nexdesign as it came from the clipboard', () => {
  const textItem = (extra: Record<string, unknown>, text: string, look: Record<string, unknown>) => ({
    'A?': 'K',
    ...extra,
    a: { C: { A: [`${text}\n`], C: [{ C: 'YAFdJjTk5UU,0', G: '48px', Y: '1.4em', ...look }], D: [0] } },
  })

  it('keeps a phone around its empty screen, in its colours', () => {
    const phone = {
      'A?': 'J', A: 390, B: 570, D: 140, C: 277, a: { D: 206, C: 408 },
      b: [
        { A: 'M0 0H206V408H0z', B: { A: false, C: '#000000' } },
        { A: 'M10 10H196V398H10z', B: { A: true } },
        { A: 'M90 15H114V20H90z', B: { A: false, C: '#555555' } },
      ],
    }
    const read = readCanva(clip({ a: 5, B: 1080, C: 1080, A: [phone] }), SQUARE, FAMILIES)!
    expect(read.report).toMatchObject({ frames: 1, shapes: 0 })
    expect(read.elements[0]).toMatchObject({ type: 'frame', shape: 'path', path: 'M10 10H196V398H10z', x: 570, y: 390 })
    expect(read.elements[0].paths).toEqual([
      { d: 'M0 0H206V408H0z', fill: '#000000' },
      { d: 'M10 10H196V398H10z', slot: true },
      { d: 'M90 15H114V20H90z', fill: '#555555' },
    ])
  })

  it('gives a text on one line some room for a wider font, from the side it is aligned to', () => {
    const one = textItem({ A: 100, B: 100, D: 400, C: 57.4 }, 'Samstag, 12. Juni', { c: 'center', I: 'bold' })
    const left = textItem({ A: 300, B: 100, D: 400, C: 57.4 }, 'Links', { c: 'left' })
    const two = textItem({ A: 500, B: 60, D: 620, C: 193.1 }, 'Sommerfest 2027', { c: 'center', G: '74.6667px' })
    const read = readCanva(clip({ a: 5, B: 1080, C: 1080, A: [one, left, two] }), SQUARE, FAMILIES)!
    const [centred, leftOne, broken] = read.elements
    expect(centred.width).toBeCloseTo(464, 0)
    expect(centred.x + centred.width / 2).toBeCloseTo(300, 3)
    expect(leftOne.x).toBeCloseTo(100, 3)
    expect(leftOne.width).toBeCloseTo(464, 0)
    // Canva breaks this one itself: it keeps its width.
    expect(broken).toMatchObject({ x: 60, width: 620 })
  })

  it('knows Shrikhand', () => {
    expect(chooseFont('YACkoEA0Kc0,1', null, new Set(['Shrikhand']))).toEqual({ family: 'Shrikhand', line: null })
  })
})

describe('fonts', () => {
  it('keeps Google Fonts, replaces the others and names them', () => {
    expect(chooseFont('YAFdtQi73Xs,0', null, FAMILIES)).toEqual({ family: 'Montserrat', line: null })
    expect(chooseFont('YAFdJjTk5UU,0', null, FAMILIES)).toEqual({ family: 'Inter', line: { from: 'Canva Sans', to: 'Inter', similar: false } })
    expect(chooseFont('YACgETiWKS8,0', null, FAMILIES).line).toEqual({ from: 'Glacial Indifference', to: 'Questrial', similar: true })
    expect(chooseFont('YAunknown00,0', null, FAMILIES)).toEqual({ family: 'Inter', line: { from: null, to: 'Inter', similar: false } })
  })

  it('lists every replaced font once', () => {
    const read = readCanva(clip(group), SQUARE, FAMILIES)!
    // Shrikhand in the third text (not among the families of this test).
    expect(read.report.fonts).toContainEqual({ from: 'Shrikhand', to: 'Inter', similar: true })
    expect(new Set(read.report.fonts.map((one) => `${one.from}`)).size).toBe(read.report.fonts.length)
  })
})

describe('when Canva changes its format', () => {
  it('a broken marker brings the formatted text', () => {
    const html = `<span data-canva-clipboard="AAAA"></span>${a4Text}`
    const read = readCanva(html, A4, FAMILIES)!
    expect(read.report.fallback).toBe(true)
    expect(read.report.texts).toBe(2)
    expect(read.elements.every((element) => element.type === 'text')).toBe(true)
    expect(read.elements[0].align).toBe('justify')
  })

  it('an unknown version brings the formatted text too', () => {
    const read = readCanva(clip({ ...group, a: 6 }, a4Text), A4, FAMILIES)!
    expect(read.report.fallback).toBe(true)
  })
})

describe('limits', () => {
  it('fits another page size in the middle', () => {
    expect(placement(SQUARE, SQUARE)).toEqual({ scale: 1, dx: 0, dy: 0 })
    const at = placement({ width: 1000, height: 500 }, SQUARE)
    expect(at.scale).toBeCloseTo(1.08)
    expect(at.dy).toBeCloseTo(270)
  })

  it('leaves out nonsense and stops at the limit', () => {
    const many = { ...group, A: Array.from({ length: MAX_ELEMENTS + 5 }, () => ({ 'A?': 'J', A: 0, B: 0, D: 10, C: 10, a: { D: 10, C: 10 }, b: [{ A: 'M0 0H10V10H0z', B: { C: '#123456' } }] })) }
    const read = readCanva(clip(many), SQUARE, FAMILIES)!
    expect(read.elements).toHaveLength(MAX_ELEMENTS)
    expect(read.report.skipped.other).toBe(5)
    const bad = { ...group, A: [{ 'A?': 'J', A: 0, B: 0, D: 1e12, C: 10, b: [{ A: 'M0 0H10V10H0z' }] }, { 'A?': 'J', A: 0, B: 0, D: 10, C: 10, a: { D: 10, C: 10 }, b: [{ A: '<script>alert(1)</script>' }] }] }
    const none = readCanva(clip(bad), SQUARE, FAMILIES)!
    expect(none.elements).toHaveLength(0)
    expect(none.report.skipped.other).toBe(2)
  })
})

describe('"Eingefügt"', () => {
  it('names only the kinds that came, in singular and plural', () => {
    const report: CanvaReport = { texts: 1, shapes: 0, frames: 3, images: 3, skipped: { chart: 1 }, fonts: [], fallback: false }
    expect(countLine(report, t)).toBe('Aus Canva eingefügt: 1 Text, 3 Bildrahmen.')
    expect(skippedLine(report, t)).toBe('Ausgelassen: 1 Diagramm.')
    expect(t('canva.images', { count: 3 })).toBe('3 Bilder kommen aus Canva nicht mit, Platzhalter stehen an ihrer Stelle. Zieh eigene Bilder hinein.')
    expect(t('canva.images', { count: 1 })).toBe('1 Bild kommt aus Canva nicht mit, ein Platzhalter steht an seiner Stelle. Zieh ein eigenes Bild hinein.')
  })
})

describe('pasting while typing', () => {
  it('puts the formatted paragraphs at the cursor', () => {
    const field: Paragraph[] = [{ runs: [{ text: 'Hallo Welt' }] }]
    const read = readCanva(clip(group), null, FAMILIES)!
    const alpha = read.paragraphs.slice(0, 2)
    const next = spliceParagraphs(field, 6, 10, alpha)
    expect(next.paragraphs.map((p) => p.runs.map((r) => r.text).join(''))).toEqual(['Hallo Alpha Beta Gamma Delta Epsilon', 'Zweite Zeile'])
    expect(next.paragraphs[0].runs.find((run) => run.text === ' Beta')).toMatchObject({ bold: true, font: 'Open Sans' })
    expect(next.caret).toBe(6 + 'Alpha Beta Gamma Delta Epsilon\nZweite Zeile'.length)
    // Unscaled sizes when there is no page to fit into.
    expect(next.paragraphs[0].runs[1].size).toBeCloseTo(42.67, 1)
  })
})
