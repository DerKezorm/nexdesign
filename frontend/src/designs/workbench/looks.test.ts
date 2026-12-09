// Text and colours without the screen: effects read from documents, capitals, combinations, contrast,
// the main colours of a picture, recolouring onto a palette, font pairs and copying a look.
import { describe, expect, it } from 'vitest'

import de from '../../i18n/de.json'
import en from '../../i18n/en.json'
import type { DesignDocument, Element } from '../model'
import { effectDefaults, effectOffset, EFFECT_TYPES, layout, lighter, plainText, textOf } from '../render/text'
import { applyFonts, colorCounts, contrast, dominantColors, FONT_PAIRS, PALETTES, readableOn, recolor, STYLE_PALETTES } from './colors'
import { comboElements, COMBOS } from './combos'
import { applyStyle, pickStyle } from './styleCopy'

type Files = { readFileSync: (file: string, encoding: string) => string }
const fsName = 'node:fs'
const files = (await import(/* @vite-ignore */ fsName)) as Files
const catalogue = new Set((JSON.parse(files.readFileSync('../backend/app/services/fonts.json', 'utf-8')) as [string][]).map((entry) => entry[0]))

function text(id: string, more: Record<string, unknown> = {}): Element {
  return {
    id,
    type: 'text',
    name: '',
    x: 100,
    y: 100,
    width: 400,
    height: 50,
    rotation: 0,
    opacity: 1,
    paragraphs: [{ runs: [{ text: 'Straße frei' }] }],
    style: { font: 'Inter', size: 40, bold: false, italic: false, underline: false, strike: false, color: '#000000' },
    align: 'left',
    lineHeight: 1.2,
    letterSpacing: 0,
    effect: null,
    ...more,
  }
}

function shape(id: string, fill: string, more: Record<string, unknown> = {}): Element {
  return { id, type: 'shape', name: '', shape: 'rect', x: 0, y: 0, width: 600, height: 300, rotation: 0, opacity: 1, fill, ...more }
}

function docOf(elements: Element[], background = '#ffffff'): DesignDocument {
  return { schema: 1, format: { key: 'x', width: 800, height: 600, unit: 'px' }, pages: [{ id: 'p', name: '', background, elements }] }
}

describe('text effects', () => {
  it('reads every effect within its bounds, unknown ones as none, old shadows with their direction', () => {
    expect(textOf({ effect: { type: 'lift', strength: 500 } }).effect).toEqual({ type: 'lift', strength: 100 })
    expect(textOf({ effect: { type: 'neon', strength: 'x' } }).effect).toEqual({ type: 'neon', strength: 50 })
    expect(textOf({ effect: { type: 'glitch', color: 'red;', second: '#123456', angle: 405 } }).effect).toMatchObject({ color: '#00d4ff', second: '#123456', angle: 45 })
    expect(textOf({ effect: { type: 'hollow', width: -3 } }).effect).toEqual({ type: 'hollow', width: 0.1 })
    expect(textOf({ effect: { type: 'shadow', color: '#000000', distance: 6, blur: 8 } }).effect).toEqual({ type: 'shadow', color: '#000000', distance: 6, blur: 8, angle: 45 })
    expect(textOf({ effect: { type: 'blink' } }).effect).toBeNull()
  })

  it('starts every effect with settings the cleaning keeps', () => {
    for (const type of EFFECT_TYPES) {
      const made = effectDefaults(type, 64, '#14141a')
      expect(textOf({ effect: made }).effect).toEqual(made)
    }
  })

  it('shifts in its direction and lightens towards white', () => {
    expect(effectOffset(10, 0)).toEqual({ dx: 10, dy: 0 })
    expect(effectOffset(10, 90)).toEqual({ dx: 0, dy: 10 })
    expect(lighter('#000000', 0.5)).toBe('#808080')
    expect(lighter('#ff0000', 1)).toBe('#ffffff')
  })
})

describe('Großbuchstaben', () => {
  it('shows capitals and keeps the typed text', () => {
    const fields = textOf(text('a', { caps: true }))
    expect(fields.caps).toBe(true)
    expect(plainText(fields.paragraphs)).toBe('Straße frei')
    const shown = layout(fields, 2000).lines.flatMap((line) => line.pieces.map((piece) => piece.text)).join('')
    expect(shown).toBe('STRASSE FREI')
    expect(textOf(text('b')).caps).toBe(false)
  })
})

describe('Schriftkombinationen', () => {
  it('use fonts of the catalogue and have their words in both languages', () => {
    expect(COMBOS.length).toBeGreaterThanOrEqual(18)
    for (const combo of COMBOS) {
      for (const part of combo.parts) expect(catalogue.has(part.font), `${combo.id}: ${part.font}`).toBe(true)
      for (const words of [de.combos.texts, en.combos.texts]) expect(Object.keys((words as Record<string, Record<string, string>>)[combo.id])).toHaveLength(combo.parts.length)
    }
  })

  it('land in the middle of the page, within its width, scaled to it', () => {
    const combo = COMBOS.find((one) => one.id === 'summer')!
    const small = comboElements(combo, { width: 500, height: 500 }, ['SOMMERFEST', 'Samstag'])
    const large = comboElements(combo, { width: 2000, height: 2000 }, ['SOMMERFEST', 'Samstag'])
    expect(small).toHaveLength(2)
    for (const one of small) {
      expect(one.x).toBeGreaterThanOrEqual(0)
      expect(one.x + one.width).toBeLessThanOrEqual(500)
      expect(one.type).toBe('text')
    }
    const centre = (list: Element[]) => (Math.min(...list.map((one) => one.y)) + Math.max(...list.map((one) => one.y + one.height))) / 2
    expect(centre(small)).toBeCloseTo(250, 0)
    expect(textOf(large[0]).style.size / textOf(small[0]).style.size).toBeCloseTo(4, 1)
    expect(textOf(small[1]).caps).toBe(true)
  })
})

describe('colours', () => {
  it('measure contrast and pick a readable colour', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(readableOn('#ffffff', '#111111', ['#eeeeee'])).toBe('#111111')
    expect(readableOn('#ffffff', '#fafafa', ['#fef08a', '#1e3a8a', '#93c5fd'])).toBe('#1e3a8a')
    expect(readableOn('#777777', '#787878', ['#797979'])).toBe('#ffffff')
    expect(readableOn('#eeeeee', '#efefef', [])).toBe('#14141a')
  })

  it('find the main colours of a small picture, the biggest first, see-through pixels left out', () => {
    const pixels: number[] = []
    const add = (rgba: number[], times: number) => {
      for (let n = 0; n < times; n++) pixels.push(...rgba)
    }
    add([250, 0, 0, 255], 10)
    add([255, 4, 2, 255], 4)
    add([0, 0, 250, 255], 6)
    add([0, 255, 0, 0], 30)
    expect(dominantColors(new Uint8ClampedArray(pixels), 6)).toEqual(['#fb0101', '#0000fa'])
    expect(dominantColors(new Uint8ClampedArray([1, 2, 3, 0]))).toEqual([])
  })

  it('have ready palettes of five colours and font pairs of the catalogue', () => {
    for (const palette of [...PALETTES, ...STYLE_PALETTES]) expect(palette.colors.every((one) => /^#[0-9a-f]{6}$/.test(one))).toBe(true)
    expect(PALETTES.length).toBeGreaterThanOrEqual(8)
    expect(STYLE_PALETTES.length).toBeGreaterThanOrEqual(10)
    for (const pair of FONT_PAIRS) expect(catalogue.has(pair.heading) && catalogue.has(pair.body), pair.id).toBe(true)
  })
})

describe('Stile', () => {
  const palette = ['#f0f9ff', '#0284c7', '#0c4a6e', '#fde68a', '#082f49']
  const doc = docOf([shape('s1', '#ff0000'), shape('s2', '#ff0000', { x: 700 }), shape('s3', '#ff0000', { x: 700, y: 400 }), text('t', { x: 100, y: 100 })])

  it('ranks the colours by use and maps them onto the palette in turn; again turns the order', () => {
    expect(colorCounts(doc)).toEqual(['#ff0000', '#ffffff', '#000000'])
    const once = recolor(doc, palette)
    const page = once.pages[0]
    expect(page.elements[0].fill).toBe('#f0f9ff')
    expect(page.background).toBe('#0284c7')
    const twice = recolor(doc, palette, 1)
    expect(twice.pages[0].elements[0].fill).toBe('#0284c7')
    expect(twice.pages[0].background).toBe('#0c4a6e')
    // The words stay.
    expect(plainText(textOf(page.elements[3]).paragraphs)).toBe('Straße frei')
  })

  it('gives letters a colour that reads on the shape behind them', () => {
    // Black would become #0c4a6e on the shape's #f0f9ff: readable, it stays.
    const once = recolor(doc, palette)
    expect(textOf(once.pages[0].elements[3]).style.color).toBe('#0c4a6e')
    // Turned twice, the shape is #0c4a6e and black becomes #fde68a: readable too.
    const third = recolor(doc, palette, 2)
    expect(third.pages[0].elements[0].fill).toBe('#0c4a6e')
    const letters = textOf(third.pages[0].elements[3]).style.color as string
    expect(contrast(letters, '#0c4a6e')).toBeGreaterThanOrEqual(3)
    // A palette of light colours only: the letters fall back to black.
    const pale = recolor(doc, ['#ffffff', '#fefefe', '#fdfdfd'])
    expect(textOf(pale.pages[0].elements[3]).style.color).toBe('#14141a')
  })

  it('sets the headline font on the big texts and the body font on the rest', () => {
    const fonts = applyFonts(docOf([text('big', { style: { font: 'Inter', size: 80 } }), text('small', { style: { font: 'Inter', size: 20 } })]), 'Anton', 'Lora')
    expect(fonts.pages[0].elements.map((one) => textOf(one).style.font)).toEqual(['Anton', 'Lora'])
  })
})

describe('Stil kopieren', () => {
  it('takes the look of a text, not its words or place', () => {
    const source = text('a', { x: 5, effect: { type: 'neon', strength: 70 }, caps: true, letterSpacing: 12, style: { font: 'Anton', size: 90, bold: true, color: '#e11d48' } })
    const copied = pickStyle(source)!
    expect(copied.kind).toBe('text')
    expect(copied.fields).not.toHaveProperty('paragraphs')
    expect(copied.fields).not.toHaveProperty('x')
    const target = applyStyle(text('b', { x: 300, paragraphs: [{ runs: [{ text: 'Hallo', color: '#00ff00' }] }] }), copied)
    const fields = textOf(target)
    expect(target.x).toBe(300)
    expect(plainText(fields.paragraphs)).toBe('Hallo')
    expect(fields.paragraphs[0].runs[0].color).toBeUndefined()
    expect(fields.style).toMatchObject({ font: 'Anton', size: 90, bold: true, color: '#e11d48' })
    expect(fields).toMatchObject({ caps: true, letterSpacing: 12, effect: { type: 'neon', strength: 70 } })
  })

  it('gives another kind its main colour and opacity, an image its filters, and leaves locked ones', () => {
    const copied = pickStyle(text('a', { opacity: 0.5, style: { color: '#0284c7' } }))!
    const filled = applyStyle(shape('s', '#ff0000', { stroke: { color: '#000000', width: 2, style: 'solid' } }), copied)
    expect(filled).toMatchObject({ fill: '#0284c7', opacity: 0.5, stroke: { color: '#000000' } })
    expect(applyStyle(shape('l', '#ff0000', { locked: true }), copied).fill).toBe('#ff0000')
    const photo: Element = { id: 'i', type: 'image', name: '', image: 'img-a', x: 0, y: 0, width: 10, height: 10, rotation: 0, opacity: 1, filter: 'warm', brightness: 20 }
    const look = pickStyle(photo)!
    const other = applyStyle({ ...photo, id: 'j', image: 'img-b', brightness: 0, filter: 'original' }, look)
    expect(other).toMatchObject({ image: 'img-b', filter: 'warm', brightness: 20 })
  })
})
