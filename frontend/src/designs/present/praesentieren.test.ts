// Presenting without the screen: animation and click steps, links (also in the PDF), the eraser and guides.
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRef, PDFString } from 'pdf-lib'
import { describe, expect, it } from 'vitest'

import { addPdfLinks } from '../download/pdfLinks'
import { snap, type Element, type Page } from '../model'
import { GHOST, plainText, textOf } from '../render/text'
import { guideAt, guidesOf, withGuide } from '../workbench/guides'
import { checkLink, linkAt, linkTarget, pdfRect } from '../workbench/links'
import { newStroke } from '../workbench/make'
import { erasedBy, eraserPath, penOf, strokeHit } from '../workbench/pens'
import { autoClock, backward, forward, GONE, lookAt, settledClock, SHOWN, SPEED_MS, timeline, transitionAt, transitionMs, type Timeline } from './animation'
import { typedElement } from './frames'

const box = (id: string, more: Partial<Element> = {}): Element => ({ id, type: 'shape', name: id, x: 0, y: 0, width: 100, height: 50, rotation: 0, opacity: 1, ...more })
const text = (id: string, words: string, more: Partial<Element> = {}): Element => ({ ...box(id, more), type: 'text', paragraphs: [{ runs: [{ text: words }] }], style: { size: 20 } })
const page = (elements: Element[], more: Partial<Page> = {}): Page => ({ id: 'p1', name: '', background: '#ffffff', elements, ...more })

const SIZE = { width: 1000, height: 1000 }
const at = (line: Timeline, id: string, t: number) => lookAt(line, id, t, autoClock(line), SIZE)

describe('animation: when elements come in', () => {
  it('without any animation everything is there with the page and nothing waits for a click', () => {
    const line = timeline(page([box('a'), box('b')]))
    expect(line.steps).toBe(0)
    expect(at(line, 'a', 0)).toEqual(SHOWN)
  })

  it('the page animation moves every element; "Nacheinander" lets them come one after another', () => {
    const line = timeline(page([box('a'), box('b'), box('c')], { animation: { kind: 'sequence', speed: 'normal' } }))
    const delays = ['a', 'b', 'c'].map((id) => line.items.get(id)!.delay)
    expect(delays[0]).toBe(0)
    expect(delays[1]).toBeGreaterThan(0)
    expect(delays[2]).toBeCloseTo(delays[1] * 2)
    expect(line.lengths[0]).toBeCloseTo(delays[2] + SPEED_MS.normal)
    // The third has not begun while the first is under way.
    expect(at(line, 'c', delays[1]).alpha).toBe(0)
    expect(at(line, 'a', delays[1]).alpha).toBeGreaterThan(0)
  })

  it('an element animation overrides the page; text styles only for texts', () => {
    const line = timeline(
      page([box('a', { animation: { kind: 'zoom', speed: 'fast' } }), box('b', { animation: { kind: 'typewriter' } }), text('t', 'Hallo Welt', { animation: { kind: 'typewriter', speed: 'normal' } })], {
        animation: { kind: 'fade', speed: 'slow' },
      }),
    )
    expect(line.items.get('a')).toMatchObject({ motion: 'zoom', inLength: SPEED_MS.fast })
    expect(line.items.get('b')!.motion).toBe('fade')
    const typed = line.items.get('t')!
    expect(typed.motion).toBe('typewriter')
    expect(typed.pieces).toBe(9)
    const half = at(line, 't', typed.inLength / 2).pieces!
    expect(half.part(0)).toBe(1)
    expect(half.part(8)).toBe(0)
  })

  it('"Erst bei Klick" waits: by its number (the same number together), else in the order of the layers', () => {
    const line = timeline(
      page([
        box('late', { animation: { kind: 'fade', click: true } }),
        box('first', { animation: { kind: 'fade', click: true, order: 1 } }),
        box('withFirst', { animation: { kind: 'rise', click: true, order: 1 } }),
        box('second', { animation: { kind: 'page', click: true, order: 2 } }),
        box('always'),
      ]),
    )
    expect(line.steps).toBe(3)
    expect(line.items.get('first')!.step).toBe(1)
    expect(line.items.get('withFirst')!.step).toBe(1)
    expect(line.items.get('second')!.step).toBe(2)
    expect(line.items.get('late')!.step).toBe(3)
    expect(line.items.get('always')!.step).toBe(0)
    // Before its click an element is not there, after its step it stays.
    const one = settledClock(line, 1)
    expect(lookAt(line, 'second', 99999, one.clock, SIZE)).toEqual(GONE)
    const two = settledClock(line, 2)
    expect(lookAt(line, 'first', two.t, two.clock, SIZE)).toEqual(SHOWN)
    // Hidden elements are not planned at all.
    expect(timeline(page([box('x', { hidden: true, animation: { click: true } })])).steps).toBe(0)
  })

  it('less motion: everything only fades, quickly, at once', () => {
    const line = timeline(page([box('a'), text('t', 'abc', { animation: { kind: 'typewriter', loop: 'spin' } })], { animation: { kind: 'sequence', speed: 'slow' } }), true)
    expect([...line.items.values()].every((item) => item.motion === 'fade' && item.delay === 0 && item.inLength === 200 && item.pieces === 0 && item.loop === 'none')).toBe(true)
    expect(transitionMs({ kind: 'push', speed: 'slow', seconds: 1, direction: null }, true)).toBe(200)
    expect(transitionAt('push', 0.5, true).to.dx).toBe(0)
  })

  it('moving looks: rising comes from below, sliding from the left, zooming from smaller', () => {
    const look = (kind: string) => at(timeline(page([box('a', { animation: { kind } })])), 'a', 0)
    expect(look('rise').dy).toBeGreaterThan(0)
    expect(look('slide').dx).toBeLessThan(0)
    expect(look('zoom').scale).toBeLessThan(1)
    expect(at(timeline(page([box('a', { animation: { kind: 'zoom' } })])), 'a', 5000)).toEqual(SHOWN)
  })

  it('"Weiter" plays the click steps of a page before it turns; "Zurück" shows the page before whole', () => {
    const steps = [2, 0, 1]
    expect(forward({ page: 0, step: 0 }, steps)).toEqual({ page: 0, step: 1 })
    expect(forward({ page: 0, step: 2 }, steps)).toEqual({ page: 1, step: 0 })
    expect(forward({ page: 2, step: 1 }, steps)).toEqual({ page: 2, step: 1 })
    expect(backward({ page: 1, step: 0 }, steps)).toEqual({ page: 0, step: 2 })
    expect(backward({ page: 0, step: 1 }, steps)).toEqual({ page: 0, step: 0 })
    expect(backward({ page: 0, step: 0 }, steps)).toEqual({ page: 0, step: 0 })
  })

  it('transitions move the page before out and the new one in', () => {
    expect(transitionAt('push', 0).to.dx).toBe(1)
    expect(transitionAt('push', 1).from.dx).toBe(-1)
    expect(transitionAt('fade', 1).to.alpha).toBe(1)
    expect(transitionMs({ kind: 'none', speed: 'slow', seconds: 1, direction: null })).toBe(0)
  })

  it('"Schreibmaschine" keeps the untyped letters in their places, see-through', () => {
    const element = text('t', 'Hallo Welt')
    const half = typedElement(element, 0.5)
    const fields = textOf(half)
    expect(plainText(fields.paragraphs)).toBe('Hallo Welt')
    const runs = fields.paragraphs[0].runs
    expect(runs.map((run) => run.text).join('')).toBe('Hallo Welt')
    expect(runs.filter((run) => run.color !== GHOST).map((run) => run.text).join('').trim()).toBe('Hallo')
    expect(textOf(typedElement(element, 1)).paragraphs[0].runs.every((run) => run.color !== GHOST)).toBe(true)
  })
})

describe('links', () => {
  const pages = [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }]
  it('takes web and mail addresses and pages of the design, nothing else', () => {
    expect(checkLink('nexapps.dev/x', pages)).toEqual({ href: 'https://nexapps.dev/x', ok: true, kind: 'web' })
    expect(checkLink('anna@example.org', pages)).toEqual({ href: 'mailto:anna@example.org', ok: true, kind: 'mail' })
    expect(checkLink('Seite 2', pages)).toEqual({ href: 'page:p2', ok: true, kind: 'page' })
    expect(checkLink('page 3', pages).href).toBe('page:p3')
    expect(checkLink('3', pages).href).toBe('page:p3')
    expect(checkLink('Seite 4', pages).ok).toBe(false)
    expect(checkLink('javascript:alert(1)', pages).ok).toBe(false)
    expect(checkLink('data:text/html,hi', pages).ok).toBe(false)
    expect(checkLink('ftp://example.org', pages).ok).toBe(false)
    expect(checkLink('mailto:%E0', pages).ok).toBe(false)
    expect(checkLink('', pages)).toEqual({ href: '', ok: true, kind: null })
  })

  it('checks a stored link again where it is used; a page link follows its page', () => {
    expect(linkTarget('javascript:alert(1)', pages)).toBeNull()
    expect(linkTarget('page:p3', [{ id: 'p3' }, { id: 'p1' }])).toEqual({ kind: 'page', index: 0 })
    expect(linkTarget('page:gone', pages)).toBeNull()
    expect(linkTarget('mailto:anna@example.com', pages)).toEqual({ kind: 'mail', url: 'mailto:anna@example.com' })
  })

  it('a turned element gets the box around it in the PDF, in points from the bottom, cut at the page', () => {
    const size = { width: 960, height: 960 }
    expect(pdfRect({ x: 96, y: 96, width: 192, height: 96, rotation: 0 }, size)).toEqual([72, 576, 216, 648])
    const turned = pdfRect({ x: 96, y: 96, width: 192, height: 96, rotation: 90 }, size)!
    // 90°: 96 wide and 192 high round the same centre (192, 144).
    expect(turned).toEqual([108, 540, 180, 684])
    expect(pdfRect({ x: -50, y: 0, width: 100, height: 96, rotation: 0 }, size)![0]).toBe(0)
    expect(pdfRect({ x: 2000, y: 0, width: 100, height: 96, rotation: 0 }, size)).toBeNull()
    // With a bleed the sheet is larger by the margin on every side.
    expect(pdfRect({ x: 0, y: 0, width: 96, height: 96, rotation: 0 }, size, 96)).toEqual([72, 720, 144, 792])
  })

  it('finds the front linked element under a point, turned ones too', () => {
    const elements = [box('back', { href: 'https://a.de', width: 400, height: 400 }), box('turned', { href: 'page:p2', x: 100, y: 100, width: 200, height: 20, rotation: 90 }), box('plain', { x: 0, y: 0, width: 50, height: 50 })]
    expect(linkAt(elements, { x: 200, y: 50 })?.id).toBe('turned')
    expect(linkAt(elements, { x: 290, y: 110 })?.id).toBe('back')
    expect(linkAt(elements, { x: 10, y: 10 })?.id).toBe('back')
  })

  it('puts link annotations into the PDF: addresses as URI, pages as a jump to their sheet', async () => {
    const pdf = await PDFDocument.create()
    const size = { width: 960, height: 540 }
    const sheets = [pdf.addPage([720, 405]), pdf.addPage([720, 405])]
    const pages = [page([box('web', { href: 'https://nexapps.dev', x: 96, y: 96, rotation: 30 }), box('bad', { href: 'javascript:x' })]), { ...page([box('jump', { href: 'page:p1' })]), id: 'p2' }]
    expect(addPdfLinks(pdf, sheets, pages, size, 0)).toBe(2)
    const loaded = await PDFDocument.load(await pdf.save())
    const annots = (index: number) => {
      const list = loaded.getPage(index).node.Annots() as PDFArray
      return list.asArray().map((ref) => loaded.context.lookup(ref as PDFRef) as PDFDict)
    }
    const [web] = annots(0)
    expect(web.get(PDFName.of('Subtype'))).toEqual(PDFName.of('Link'))
    const action = web.lookup(PDFName.of('A'), PDFDict)
    expect((action.lookup(PDFName.of('URI')) as PDFString).decodeText()).toBe('https://nexapps.dev')
    const [jump] = annots(1)
    const dest = jump.lookup(PDFName.of('Dest'), PDFArray)
    expect(dest.get(0)).toEqual(loaded.getPage(0).ref)
  })
})

describe('drawing tools', () => {
  it('keeps the pen in the stroke; the plain pen and older strokes stay as before', () => {
    const pen = newStroke([0, 0, 100, 0], '#000000', 4, 'Strich')
    expect(pen.pen).toBeUndefined()
    expect(penOf(pen)).toBe('pen')
    const marker = newStroke([0, 0, 100, 0], '#000000', 16, 'Strich', 'highlighter')
    expect(marker.pen).toBe('highlighter')
    expect(marker.opacity).toBeLessThan(1)
  })

  it('the eraser touches a stroke along its line, not just in its box', () => {
    // A diagonal from the top left to the bottom right of a 100 × 100 box.
    const stroke = { ...newStroke([0, 0, 100, 100], '#000000', 4, 'Strich') }
    expect(strokeHit(stroke, { x: 50, y: 50 }, 3)).toBe(true)
    expect(strokeHit(stroke, { x: 90, y: 10 }, 3)).toBe(false)
    // Turned by 90°, the line goes the other way.
    const turned = { ...stroke, rotation: 90 }
    expect(strokeHit(turned, { x: 90, y: 10 }, 3)).toBe(true)
    expect(strokeHit(turned, { x: 90, y: 90 }, 3)).toBe(false)
    // A dot is hit near its middle.
    const dot = newStroke([10, 10], '#000000', 10, 'Punkt')
    expect(strokeHit(dot, { x: 16, y: 10 }, 2)).toBe(true)
  })

  it('a fast move of the eraser misses nothing between; locked strokes and other kinds stay', () => {
    const across = newStroke([50, 0, 50, 100], '#000000', 2, 'Strich')
    const locked = { ...newStroke([60, 0, 60, 100], '#000000', 2, 'Strich'), locked: true }
    const path = eraserPath({ x: 0, y: 50 }, { x: 100, y: 50 }, 4)
    expect(path.length).toBeGreaterThan(40)
    expect(erasedBy([across, locked, box('shape')], path, 4)).toEqual([across.id])
  })
})

describe('guides', () => {
  it('snap the dragged box to a guide like to an edge', () => {
    const result = snap({ x: 203, y: 0, width: 50, height: 50 }, [], { width: 1000, height: 1000 }, 6, null, { x: [200], y: [] })
    expect(result.dx).toBe(-3)
    expect(result.vertical).toEqual([200])
  })

  it('are put down, moved and taken away; pulled back onto the ruler or beside the page they go', () => {
    let guides = guidesOf({ guides: { x: [100, 'x'], y: null } } as unknown as Page)
    expect(guides).toEqual({ x: [100], y: [] })
    guides = withGuide(guides, 'y', null, 40)
    guides = withGuide(guides, 'x', 0, 120)
    expect(guides).toEqual({ x: [120], y: [40] })
    expect(withGuide(guides, 'x', 0, null)).toEqual({ x: [], y: [40] })
    const view = { x: 100, y: 50, scale: 0.5 }
    const size = { width: 800, height: 600 }
    expect(guideAt('y', { x: 300, y: 150 }, view, size)).toEqual({ at: 200, away: false })
    expect(guideAt('y', { x: 300, y: 10 }, view, size).away).toBe(true)
    expect(guideAt('x', { x: 600, y: 10 }, view, size)).toEqual({ at: 1000, away: true })
  })
})
