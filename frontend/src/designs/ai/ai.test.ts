// @vitest-environment jsdom
/** Writing with AI without a screen: how a proposal goes into a field, what "Texte füllen" takes, "Nach:" and
 * when the button is there. */
import { beforeEach, describe, expect, it } from 'vitest'

import type { DesignDocument, Element } from '../model'
import { plainText, textOf, type Paragraph } from '../render/text'
import { accessOf } from './api'
import { applyFill, fillable, hasTextFields, languageList, looksEnglish, rememberLanguage, replaceRange, startLanguage, withWholeText } from './text'

const para = (...runs: Paragraph['runs']): Paragraph => ({ runs })

function text(id: string, value: string, extra: Partial<Element> = {}): Element {
  return { id, type: 'text', name: 'Text', x: 0, y: 0, width: 300, height: 40, rotation: 0, opacity: 1, paragraphs: [para({ text: value })], style: { size: 32 }, ...extra }
}

function doc(...pages: Element[][]): DesignDocument {
  return { schema: 1, format: { key: 'x', width: 1080, height: 1080, unit: 'px' }, pages: pages.map((elements, index) => ({ id: `p${index}`, name: '', background: '#ffffff', elements })) }
}

describe('a proposal in the field', () => {
  it('takes the formatting at the start of what it replaces, the rest goes', () => {
    const paragraphs = [para({ text: 'Sommer', bold: true }, { text: 'fest ' }, { text: 'heute', italic: true })]
    const out = replaceRange(paragraphs, 0, 17, 'Gartenfest am Samstag')
    expect(out).toEqual([para({ text: 'Gartenfest am Samstag', bold: true })])
  })

  it('a marked part alone, the text around it stays as it was', () => {
    const paragraphs = [para({ text: 'Samstag, 18. Juli · ', bold: true }, { text: 'ab 15 Uhr', italic: true })]
    const out = replaceRange(paragraphs, 20, 29, 'from 3 pm')
    expect(plainText(out)).toBe('Samstag, 18. Juli · from 3 pm')
    expect(out[0].runs).toEqual([{ text: 'Samstag, 18. Juli · ', bold: true }, { text: 'from 3 pm', italic: true }])
  })

  it('line breaks become paragraphs, emoji and umlauts stay', () => {
    const out = replaceRange([para({ text: 'alt' })], 0, 3, 'Grüße 🎉\nzweite Zeile')
    expect(out.length).toBe(2)
    expect(plainText(out)).toBe('Grüße 🎉\nzweite Zeile')
  })

  it('a part across two paragraphs joins them', () => {
    const paragraphs = [para({ text: 'eins' }), para({ text: 'zwei' }), para({ text: 'drei' })]
    expect(plainText(replaceRange(paragraphs, 2, 7, 'X'))).toBe('eiXei\ndrei')
  })

  it('a longer proposal makes the field higher, the width stays', () => {
    const field = text('a', 'Kurz')
    const grown = withWholeText(field, 'Ein sehr viel längerer Vorschlag der KI, der über mehrere Zeilen geht und noch weiter')
    expect(grown.width).toBe(300)
    expect(grown.height).toBeGreaterThan(field.height)
  })
})

describe('"Texte füllen"', () => {
  const design = doc(
    [text('h', 'Überschrift', { style: { size: 96 } }), text('l', 'Gesperrt', { locked: true }), text('c', 'Foto: X', { creditLine: true }), { id: 't', type: 'table', name: '', x: 0, y: 0, width: 10, height: 10, rotation: 0, opacity: 1 }],
    [{ id: 'g', type: 'group', name: '', x: 0, y: 0, width: 10, height: 10, rotation: 0, opacity: 1, children: [text('in', 'Datum')] }],
  )

  it('every field of every page but locked ones, tables and credit lines', () => {
    expect(fillable(design)).toEqual([
      { id: 'h', text: 'Überschrift', size: 96 },
      { id: 'in', text: 'Datum', size: 32 },
    ])
  })

  it('the proposals go into their fields; a field changed meanwhile keeps its text', () => {
    const asked = fillable(design)
    const { doc: out, ids } = applyFill(design, asked, { h: 'Petra wird 50!', in: 'Samstag, 18 Uhr', l: 'nein' })
    expect(ids).toEqual(['h', 'in'])
    expect(plainText(textOf(out.pages[0].elements[0]).paragraphs)).toBe('Petra wird 50!')
    expect(plainText(textOf(out.pages[0].elements[1]).paragraphs)).toBe('Gesperrt')
    const changed = applyFill(doc([text('h', 'Neu getippt')]), asked, { h: 'Petra wird 50!' })
    expect(changed.ids).toEqual([])
  })

  it('a design without text fields', () => {
    expect(hasTextFields(doc([]))).toBe(false)
    expect(hasTextFields(design)).toBe(true)
  })
})

describe('"Nach:"', () => {
  beforeEach(() => localStorage.clear())

  it('English by default, German for English text', () => {
    expect(looksEnglish('Join us for the summer party')).toBe(true)
    expect(looksEnglish('Sommerfest am Samstag')).toBe(false)
    expect(startLanguage('Sommerfest am Samstag', null)).toBe('en')
    expect(startLanguage('Join us for the party', null)).toBe('de')
  })

  it('the language chosen last stands on top and is taken next time', () => {
    rememberLanguage('fr')
    expect(languageList()[0]).toBe('fr')
    expect(languageList().filter((one) => one === 'fr').length).toBe(1)
    expect(startLanguage('Sommerfest am Samstag')).toBe('fr')
  })
})

describe('the button "Texte mit KI …"', () => {
  const state = (available: boolean, reason: string | null, mode: 'shared' | 'own' = 'shared') =>
    ({ available, reason, enabled: true, allowed: true, mine: true, mode, api: 'openai' as const, model: 'm', local: false, to: '' })

  it('there when it works or the person can switch it on, away when the operator or the account says no', () => {
    expect(accessOf(state(true, null))).toBe('ready')
    expect(accessOf(state(false, 'ai_switched_off'))).toBe('self')
    expect(accessOf(state(false, 'ai_incomplete', 'own'))).toBe('self')
    expect(accessOf(state(false, 'ai_incomplete'))).toBe('none')
    expect(accessOf(state(false, 'ai_off'))).toBe('none')
    expect(accessOf(state(false, 'ai_not_allowed'))).toBe('none')
    expect(accessOf(null)).toBe('none')
  })
})
