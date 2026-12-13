import { describe, expect, it } from 'vitest'

import de from '../../i18n/de.json'
import type { StockOrigin } from '../api'
import type { DesignDocument, Element } from '../model'
import { creditRequired, creditText, creditsDropped, hitLine, licenseLine, syncCredits } from './origin'

/** The German words, as the page fills them. */
function t(key: string, values: Record<string, unknown> = {}): string {
  let found: unknown = de
  for (const part of key.split('.')) found = (found as Record<string, unknown>)[part]
  return String(found).replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(values[name] ?? ''))
}

const PEXELS: StockOrigin = { service: 'pexels', author: 'J. Berg', license: 'Pexels' }
const BY: StockOrigin = { service: 'openverse', author: 'Jana Berg', license: 'CC BY 4.0' }
const CC0: StockOrigin = { service: 'openverse', author: 'Ola', license: 'CC0' }
const PDM: StockOrigin = { service: 'openverse', author: 'Ola', license: 'PDM' }
const UNSPLASH: StockOrigin = { service: 'unsplash', author: 'Ola Nord', license: 'Unsplash' }
const PIXABAY: StockOrigin = { service: 'pixabay', author: 'Josch13', license: 'Pixabay' }

function photo(id: string, origin: StockOrigin, showCredit = true): Element {
  return { id, type: 'image', name: 'Foto', x: 0, y: 0, width: 100, height: 100, rotation: 0, opacity: 1, image: `i-${id}`, origin, showCredit }
}

function doc(...elements: Element[]): DesignDocument {
  return { schema: 1, format: { key: 'instagram-post', width: 1080, height: 1080, unit: 'px' }, pages: [{ id: 'p1', name: '', background: '#ffffff', elements }] }
}

const SIZE = { width: 1080, height: 1080 }

function line(found: DesignDocument): Element | undefined {
  return found.pages[0].elements.find((element) => element.creditLine === true)
}

function words(element: Element | undefined): string {
  return ((element?.paragraphs as { runs: { text: string }[] }[]) ?? []).flatMap((one) => one.runs.map((run) => run.text)).join('')
}

describe('the words of stock photos', () => {
  it('the line under a hit', () => {
    expect(hitLine(PEXELS, t)).toBe('Pexels · J. Berg')
    expect(hitLine(BY, t)).toBe('Openverse · CC BY')
    expect(hitLine(CC0, t)).toBe('Openverse · CC0')
    expect(hitLine(PDM, t)).toBe('Openverse · gemeinfrei')
  })

  it('the licence lines word for word', () => {
    expect(licenseLine(PEXELS, t)).toBe('Lizenz: Pexels-Lizenz, ohne Namensnennung erlaubt')
    expect(licenseLine(UNSPLASH, t)).toBe('Lizenz: Unsplash-Lizenz, ohne Namensnennung erlaubt')
    expect(licenseLine(BY, t)).toBe('Lizenz: CC BY 4.0, Namensnennung nötig')
    expect(licenseLine(CC0, t)).toBe('Lizenz: CC0, frei')
    expect(licenseLine(PDM, t)).toBe('Lizenz: gemeinfrei, frei')
  })

  it('only CC BY asks for the name', () => {
    expect([PEXELS, UNSPLASH, BY, CC0, PDM].map(creditRequired)).toEqual([false, false, true, false, false])
  })

  it('two photos share one line with " · "', () => {
    expect(creditText(doc(photo('a', PEXELS), photo('b', BY)).pages[0], t)).toBe('Foto: J. Berg / Pexels · Jana Berg / Openverse · CC BY 4.0')
  })

  it('a photo on a mockup keeps its source in the line, until the line is deleted', () => {
    const mockup = { id: 'm', type: 'mockup', name: '', x: 0, y: 0, width: 100, height: 100, rotation: 0, opacity: 1, photo: 'a'.repeat(32), surfaces: [{ quad: [[0, 0], [1, 0], [1, 1], [0, 1]], aspect: 1, content: { kind: 'image', image: 'b'.repeat(32), origin: BY } }] } as unknown as Element
    const before = syncCredits(doc(mockup), SIZE, t)
    expect(words(line(before))).toBe('Foto: Jana Berg / Openverse · CC BY 4.0')
    const given = { ...before, pages: [{ ...before.pages[0], elements: before.pages[0].elements.filter((element) => !element.creditLine) }] }
    expect(line(syncCredits(creditsDropped(before, given), SIZE, t))).toBeUndefined()
  })

  it('the line comes, keeps its place and style, follows the photos and goes', () => {
    const one = syncCredits(doc(photo('a', PEXELS)), SIZE, t)
    const made = line(one)
    expect(words(made)).toBe('Foto: J. Berg / Pexels')
    expect(made!.x).toBeLessThan(100)
    expect(made!.y).toBeGreaterThan(900)
    expect(syncCredits(one, SIZE, t)).toBe(one)
    // Moved and coloured by the person, then a second photo comes.
    const moved = { ...one, pages: [{ ...one.pages[0], elements: [...one.pages[0].elements.filter((e) => e !== made), { ...made!, x: 500, paragraphs: [{ runs: [{ text: 'Foto: J. Berg / Pexels', color: '#ff0000' }] }] }] }] }
    const two = syncCredits({ ...moved, pages: [{ ...moved.pages[0], elements: [photo('b', BY), ...moved.pages[0].elements] }] }, SIZE, t)
    const after = line(two)!
    expect(after.x).toBe(500)
    expect(words(after)).toBe('Foto: Jana Berg / Openverse · CC BY 4.0 · J. Berg / Pexels')
    expect((after.paragraphs as { runs: { color?: string }[] }[])[0].runs[0].color).toBe('#ff0000')
    // "Quelle im Design zeigen" off: the line goes.
    const off = syncCredits(doc(photo('a', PEXELS, false)), SIZE, t)
    expect(line(off)).toBeUndefined()
    const gone = syncCredits({ ...one, pages: [{ ...one.pages[0], elements: one.pages[0].elements.map((e) => (e.id === 'a' ? { ...e, showCredit: false } : e)) }] }, SIZE, t)
    expect(line(gone)).toBeUndefined()
  })

  it('a CC BY photo with the box off has no line either', () => {
    expect(line(syncCredits(doc(photo('a', BY, false)), SIZE, t))).toBeUndefined()
  })

  it('a deleted credit line stays deleted, also under CC BY', () => {
    for (const origin of [BY, UNSPLASH, PEXELS]) {
      const before = syncCredits(doc(photo('a', origin)), SIZE, t)
      expect(line(before)).toBeDefined()
      const given = { ...before, pages: [{ ...before.pages[0], elements: before.pages[0].elements.filter((e) => e.creditLine !== true) }] }
      const after = syncCredits(creditsDropped(before, given), SIZE, t)
      expect(line(after)).toBeUndefined()
      expect(after.pages[0].elements.find((e) => e.id === 'a')?.showCredit).toBe(false)
    }
    // Only deleting the line turns it off: another change leaves the box alone.
    const before = syncCredits(doc(photo('a', BY)), SIZE, t)
    expect(creditsDropped(before, before)).toBe(before)
  })

  it('Pixabay: named under a hit, free of credit, and in the line like the others', () => {
    expect(hitLine(PIXABAY, t)).toBe('Pixabay · Josch13')
    expect(licenseLine(PIXABAY, t)).toBe('Lizenz: Pixabay-Lizenz, ohne Namensnennung erlaubt')
    expect(creditRequired(PIXABAY)).toBe(false)
    expect(words(line(syncCredits(doc(photo('a', PIXABAY)), SIZE, t)))).toBe('Foto: Josch13 / Pixabay')
  })
})
