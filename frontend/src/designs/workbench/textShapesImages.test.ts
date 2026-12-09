// Without the screen: text model, shapes and QR codes and the looks of images.
import { describe, expect, it } from 'vitest'

import { apply, PLAIN } from '../render/filters'
import { blank, plainText, styleRange, textOf } from '../render/text'
import { BUILTIN } from '../shapes/library/builtin'
import { EXTRA } from '../shapes/library/extra'
import { EXTRA_SIZE, LIBRARY_COUNT } from '../shapes/registry'
import { newStroke, qrLink } from './make'
import { versionTime } from './versions'
import { BUILTIN_COUNT } from './elements'
import { shapeMatches } from './ShapePanels'

describe('text model', () => {
  it('keeps text as letters, blanks as typed, and drops line breaks inside runs', () => {
    const fields = textOf({ paragraphs: [{ runs: [{ text: '<b>a</b>  b\r\nc', bold: 'yes', size: 9999 }] }] })
    expect(plainText(fields.paragraphs)).toBe('<b>a</b>  bc')
    expect(fields.paragraphs[0].runs[0].bold).toBeUndefined()
    expect(fields.paragraphs[0].runs[0].size).toBe(800)
  })

  it('an empty field is blank, one with only spaces too', () => {
    expect(blank(textOf({}).paragraphs)).toBe(true)
    expect(blank(textOf({ paragraphs: [{ runs: [{ text: '   ' }] }] }).paragraphs)).toBe(true)
  })

  it('formats only the marked word and merges equal neighbours', () => {
    const { paragraphs } = textOf({ paragraphs: [{ runs: [{ text: 'Unser Sommerfest' }] }] })
    const marked = styleRange(paragraphs, 6, 16, { font: 'Lobster' })
    expect(marked[0].runs.map((run) => [run.text, run.font])).toEqual([
      ['Unser ', undefined],
      ['Sommerfest', 'Lobster'],
    ])
    const back = styleRange(marked, 6, 16, { font: undefined })
    expect(back[0].runs).toHaveLength(1)
  })

  it('reads unknown effects and colours as none', () => {
    const fields = textOf({ effect: { type: 'script' }, style: { color: 'javascript:alert(1)' } })
    expect(fields.effect).toBeNull()
    expect(fields.style.color).not.toContain('javascript')
  })
})

describe('QR codes', () => {
  it.each([
    [' verein.example.com ', 'https://verein.example.com', true],
    ['http://example.org/a?b=1', 'http://example.org/a?b=1', true],
    ['hallo welt', 'https://hallo welt', false],
    ['javascript:alert(1)', 'javascript:alert(1)', false],
    ['', '', false],
  ])('%j becomes %j', (typed, link, ok) => {
    const answer = qrLink(typed)
    expect(answer.link).toBe(link)
    expect(answer.ok).toBe(ok)
  })

  it('a link too long for a code says so', () => {
    const answer = qrLink('https://example.com/' + 'a'.repeat(3000))
    expect(answer).toMatchObject({ ok: false, tooLong: true })
  })
})

describe('shapes', () => {
  it('the search counts every shape', () => {
    expect(EXTRA.reduce((sum, pkg) => sum + pkg.shapes.length, 0)).toBe(EXTRA_SIZE)
    // The grids and the QR code, the icons of the set and the charts; shapes and frames count in the gallery.
    expect(BUILTIN_COUNT).toBe(LIBRARY_COUNT + 15 + 1638 + 13)
  })

  it('finds a heart in German and English, whatever the case', () => {
    const all = [...BUILTIN, ...EXTRA].flatMap((pkg) => pkg.shapes)
    for (const needle of ['herz', 'heart']) expect(all.some((def) => shapeMatches(def, needle))).toBe(true)
    expect(all.some((def) => shapeMatches(def, 'HERZ'.toLocaleLowerCase()))).toBe(true)
  })

  it('a tap without moving draws a dot', () => {
    const dot = newStroke([100, 50, 100.2, 50.1], '#000000', 10, 'Strich')
    expect(dot).toMatchObject({ x: 95, y: 45, width: 10, height: 10, points: [0.5, 0.5] })
    const line = newStroke([0, 0, 100, 0], '#000000', 4, 'Strich')
    expect(line.width).toBe(104)
  })
})

describe('image looks', () => {
  it('plain leaves the pixels, Schwarzweiß makes them grey', () => {
    const pixels = new Uint8ClampedArray([200, 100, 50, 255])
    apply(pixels, PLAIN)
    expect([...pixels]).toEqual([200, 100, 50, 255])
    apply(pixels, { ...PLAIN, grayscale: true })
    expect(pixels[0]).toBe(pixels[1])
    expect(pixels[1]).toBe(pixels[2])
  })
})

describe('times of versions', () => {
  const de: Record<string, string> = {
    'workbench.history.today': 'Heute, {{time}}',
    'workbench.history.yesterday': 'Gestern, {{time}}',
    'workbench.history.todayLower': 'heute, {{time}}',
    'workbench.history.yesterdayLower': 'gestern, {{time}}',
    'workbench.history.day': '{{date}}, {{time}}',
  }
  const t = (key: string, values: Record<string, unknown> = {}) => de[key].replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(values[name]))

  it.each([
    ['same day, just after midnight', new Date(2026, 11, 7, 0, 1), new Date(2026, 11, 7, 23, 59), 'Heute, 00:01'],
    ['the day before, just before midnight', new Date(2026, 11, 6, 23, 59), new Date(2026, 11, 7, 0, 1), 'Gestern, 23:59'],
    ['over the change of the year', new Date(2025, 11, 31, 18, 3), new Date(2026, 0, 1, 9, 0), 'Gestern, 18:03'],
    ['earlier this year', new Date(2026, 11, 5, 14, 20), new Date(2026, 11, 7, 10, 0), '5. Dez., 14:20'],
    ['an earlier year', new Date(2025, 11, 5, 14, 20), new Date(2026, 0, 3, 10, 0), '5. Dez. 2025, 14:20'],
    ['over the change to summer time', new Date(2026, 2, 28, 22, 0), new Date(2026, 2, 29, 23, 30), 'Gestern, 22:00'],
  ])('%s', (_, at, now, shown) => expect(versionTime(at, now, 'de', t)).toBe(shown))

  it('in a sentence it is lower case: "Ältere Fassung von heute, 10:42"', () => {
    expect(versionTime(new Date(2026, 11, 7, 10, 42), new Date(2026, 11, 7, 12, 0), 'de', t, true)).toBe('heute, 10:42')
  })
})
