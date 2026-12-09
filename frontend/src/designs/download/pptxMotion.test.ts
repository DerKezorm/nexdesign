// Round "Bewegung", last part: transitions and animations in the PowerPoint download.
import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'

import type { Element, Page } from '../model'
import { partGap, showOf, SPEED_MS, timeline, transitionOf } from '../present/animation'
import { addMotion, shapeNames, shapesOf, slideEffects, timingXml, transitionXml, withMotion, type Shape } from './pptxMotion'

const box = (id: string, more: Partial<Element> = {}): Element => ({ id, type: 'shape', name: id, x: 0, y: 0, width: 100, height: 50, rotation: 0, opacity: 1, ...more })
const text = (id: string, words: string, more: Partial<Element> = {}): Element => ({ ...box(id, more), type: 'text', paragraphs: [{ runs: [{ text: words }] }], style: { size: 20 } })
const page = (elements: Element[], more: Partial<Page> = {}): Page => ({ id: 'p1', name: '', background: '#ffffff', elements, ...more })
const shapes = (...pairs: [string, number, Shape['kind']][]) => new Map(pairs.map(([id, spid, kind]) => [id, { id: spid, kind }]))

/** Parses as XML (jsdom's parser); a broken document gives a ``parsererror``. */
function parsed(xml: string): Document {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  expect(doc.getElementsByTagName('parsererror')).toHaveLength(0)
  return doc
}
const wrap = (inner: string) =>
  `<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">${inner}</p:sld>`

describe('transitions', () => {
  const of = (raw: Record<string, unknown>) => transitionOf({ transition: raw })

  it('map to the nearest PowerPoint transition with their time, and a plain fallback', () => {
    const fade = transitionXml(of({ kind: 'fade', speed: 'normal' }), null)
    expect(fade).toContain('Requires="p14"')
    expect(fade).toContain(`p14:dur="${SPEED_MS.normal}"`)
    expect(fade).toContain('<mc:Fallback><p:transition spd="med"><p:fade/></p:transition></mc:Fallback>')
    expect(transitionXml(of({ kind: 'push' }), null)).toContain('<p:push dir="l"/>')
    expect(transitionXml(of({ kind: 'push', direction: 'up' }), null)).toContain('<p:push dir="u"/>')
    expect(transitionXml(of({ kind: 'zoom', speed: 'slow' }), null)).toContain('<p:transition spd="slow"><p:zoom dir="in"/>')
    expect(transitionXml(of({ kind: 'circle', speed: 'fast' }), null)).toContain('<p:transition spd="fast"><p:circle/>')
    expect(transitionXml(of({ kind: 'line', direction: 'down' }), null)).toContain('<p:wipe dir="d"/>')
    expect(transitionXml(of({ kind: 'fade', speed: 'custom', seconds: 2.5 }), null)).toContain('p14:dur="2500"')
    parsed(wrap(transitionXml(of({ kind: 'push' }), 3000)))
  })

  it('"Gleiten" becomes Morph where PowerPoint knows it, else a fade', () => {
    const glide = transitionXml(of({ kind: 'glide' }), null)
    expect(glide).toContain('Requires="p159"')
    expect(glide).toContain('<p159:morph option="byObject"/>')
    expect(glide).toContain('<mc:Fallback><p:transition spd="med"><p:fade/></p:transition></mc:Fallback>')
    parsed(wrap(glide))
  })

  it('a page with its own time goes on by itself; without transition only that', () => {
    expect(transitionXml(of({ kind: 'none' }), null)).toBe('')
    expect(transitionXml(of({ kind: 'none' }), 4000)).toBe('<p:transition advTm="4000"><p:cut/></p:transition>')
    const both = transitionXml(of({ kind: 'fade' }), 4400)
    expect(both.match(/advTm="4400"/g)).toHaveLength(2)
  })
})

describe('animations', () => {
  it('with the page, on click, with their own start; ways in mapped to PowerPoint effects', () => {
    const line = timeline(
      page([
        box('a', { animation: { kind: 'fade' } }),
        box('b', { animation: { kind: 'slide', direction: 'left', click: true } }),
        box('c', { animation: { kind: 'wipe', from: 1.5 } }),
        box('d', { animation: { kind: 'zoom', click: true, order: 1 } }),
        box('e', { animation: { kind: 'rise' } }),
      ]),
    )
    const effects = slideEffects(line, {}, shapes(['a', 2, 'sp'], ['b', 3, 'pic'], ['c', 4, 'pic'], ['d', 5, 'pic'], ['e', 6, 'sp']), 0)
    const by = (spid: number) => effects.find((effect) => effect.shape.id === spid)
    expect(by(2)).toMatchObject({ preset: 10, how: 'fade', click: 0, delay: 0, length: SPEED_MS.normal, out: false })
    // "Hereinschieben" going left comes from the right: PowerPoint's "Fly In from right".
    // "d" has the number 1, so it comes with the first click and "b" with the second.
    expect(by(3)).toMatchObject({ preset: 2, subtype: 2, how: 'fly', direction: 'right', click: 2 })
    expect(by(4)).toMatchObject({ preset: 22, subtype: 8, how: 'wipe', direction: 'left', delay: 1500, click: 0 })
    expect(by(5)).toMatchObject({ preset: 53, how: 'zoom', click: 1, scale: 0.6 })
    expect(by(6)).toMatchObject({ preset: 42, how: 'float', direction: 'down' })
    const xml = timingXml(effects)
    const doc = parsed(wrap(xml))
    // One group with the page (begins by itself), one click: the first of the click is a click effect.
    expect(xml.match(/evt="onBegin"/g)).toHaveLength(1)
    expect(xml.match(/nodeType="clickEffect"/g)).toHaveLength(2)
    expect(xml.match(/nodeType="withEffect"/g)).toHaveLength(3)
    expect(xml).toContain('filter="wipe(left)"')
    expect(xml).toContain('<p:strVal val="1+#ppt_w/2"/>')
    // Only text shapes and tables need a build entry; text shapes animate with their background.
    expect(xml).toContain('<p:bldLst><p:bldP spid="2" grpId="0" animBg="1"/><p:bldP spid="6" grpId="0" animBg="1"/></p:bldLst>')
    // Every target is a shape of the slide, every id of a time node once.
    const ids = [...doc.getElementsByTagName('p:cTn')].map((node) => node.getAttribute('id'))
    expect(new Set(ids).size).toBe(ids.length)
    expect(new Set([...doc.getElementsByTagName('p:spTgt')].map((node) => node.getAttribute('spid')))).toEqual(new Set(['2', '3', '4', '5', '6']))
  })

  it('PowerPoint begins after the transition: times with the page are taken from its end', () => {
    const line = timeline(page([box('a', { animation: { kind: 'fade', from: 1 } }), box('b', { animation: { kind: 'fade' } })]))
    const effects = slideEffects(line, {}, shapes(['a', 2, 'pic'], ['b', 3, 'pic']), 600)
    expect(effects.map((effect) => effect.delay)).toEqual([400, 0])
  })

  it('texts by letter and word go piece by piece; by line as a whole; a picture of a text as a whole', () => {
    const line = timeline(
      page([
        text('t', 'eins zwei drei', { animation: { kind: 'ascend', unit: 'word' } }),
        text('u', 'abc', { animation: { kind: 'typewriter' } }),
        text('v', 'eins zwei', { animation: { kind: 'block', unit: 'line' } }),
        text('w', 'eins zwei', { animation: { kind: 'focus', unit: 'word' } }),
      ]),
    )
    const effects = slideEffects(line, {}, shapes(['t', 2, 'sp'], ['u', 3, 'sp'], ['v', 4, 'sp'], ['w', 5, 'pic']), 0)
    const item = line.items.get('t')
    expect(effects[0]).toMatchObject({ how: 'float', iterate: { type: 'wd', percent: Math.round(((item?.stagger ?? 0) / (item?.pieceLength ?? 1)) * 100000) } })
    expect(effects[0].length).toBe(Math.round(item?.pieceLength ?? 0))
    expect(effects[1]).toMatchObject({ how: 'fade', iterate: { type: 'lt', percent: 100000 } })
    expect(effects[2]).toMatchObject({ how: 'wipe', iterate: null })
    expect(effects[3]).toMatchObject({ how: 'fade', iterate: null })
    const xml = timingXml(effects)
    expect(xml).toContain('<p:iterate type="wd"><p:tmPct val=')
    parsed(wrap(xml))
  })

  it('ways out: with the page time when the page has one and no clicks, else on one more click', () => {
    const elements = [box('a', { animation: { kind: 'slide', mode: 'both' } }), box('b', { animation: { kind: 'fade', mode: 'both', until: 2 } }), box('v', { animation: { kind: 'fade', until: 3 } })]
    const timed = slideEffects(timeline(page(elements, { duration: 5 })), { duration: 5 }, shapes(['a', 2, 'pic'], ['b', 3, 'pic'], ['v', 5, 'pic']), 0)
    const outs = timed.filter((effect) => effect.out)
    expect(outs.find((effect) => effect.shape.id === 2)).toMatchObject({ click: 0, delay: 5000 - SPEED_MS.normal, how: 'fly', direction: 'right' })
    expect(outs.find((effect) => effect.shape.id === 3)).toMatchObject({ click: 0, delay: 2000 - SPEED_MS.normal, how: 'fade' })
    // "bis … s" without a way out: it vanishes at that time.
    expect(outs.find((effect) => effect.shape.id === 5)).toMatchObject({ click: 0, delay: 3000, how: 'appear', preset: 1 })
    // Without an own time the page waits for a click, and so does the way out (as when presenting).
    const free = slideEffects(timeline(page(elements)), {}, shapes(['a', 2, 'pic'], ['b', 3, 'pic']), 0)
    expect(free.find((effect) => effect.out && effect.shape.id === 2)).toMatchObject({ click: 1, delay: 0 })
    // "bis … s" on a page with clicks stays out: its time would not hold.
    const clicked = [...elements, box('c', { animation: { kind: 'fade', click: true } })]
    const withClick = slideEffects(timeline(page(clicked)), {}, shapes(['a', 2, 'pic'], ['b', 3, 'pic'], ['c', 4, 'pic'], ['v', 5, 'pic']), 0)
    expect(withClick.filter((effect) => effect.out).map((effect) => [effect.shape.id, effect.click])).toEqual([[2, 2]])
    const xml = timingXml(timed)
    expect(xml).toContain('presetClass="exit"')
    expect(xml).toContain('<p:strVal val="hidden"/>')
    expect(xml).toContain('transition="out"')
    parsed(wrap(xml))
  })

  it('elements that only appear later (on click, "ab … s") appear; still ones get nothing', () => {
    const line = timeline(page([box('a', { animation: { kind: 'none', click: true } }), box('b')]))
    const effects = slideEffects(line, {}, shapes(['a', 2, 'pic'], ['b', 3, 'pic']), 0)
    expect(effects).toEqual([expect.objectContaining({ preset: 1, how: 'appear', click: 1 })])
    expect(timingXml([])).toBe('')
  })

  it('a group part by part: each member its own effect, a gap apart, the way out the other way round', () => {
    const group: Element = { ...box('g', { width: 300 }), type: 'group', children: [box('a'), box('b'), box('c')], animation: { kind: 'fade', mode: 'both', parts: true } }
    const line = timeline(page([group], { duration: 6 }))
    const effects = slideEffects(line, { duration: 6 }, shapes(['a', 2, 'pic'], ['b', 3, 'pic'], ['c', 4, 'pic']), 0)
    const gap = partGap('normal', 1, 3)
    expect(effects.filter((effect) => !effect.out).map((effect) => [effect.shape.id, effect.delay])).toEqual([
      [2, 0],
      [3, gap],
      [4, 2 * gap],
    ])
    const outs = effects.filter((effect) => effect.out).sort((x, y) => x.delay - y.delay)
    expect(outs.map((effect) => effect.shape.id)).toEqual([4, 3, 2])
    expect(outs[2].delay + outs[2].length).toBe(6000)
  })
})

describe('shapes on the slide', () => {
  it('finds shapes by name and gives a table that shares an id a free one', () => {
    const xml =
      '<p:sp><p:nvSpPr><p:cNvPr id="2" name="nd:a"/></p:nvSpPr></p:sp>' +
      '<p:pic>  <p:nvPicPr>  <p:cNvPr id="3" name="nd:b" descr="x"/></p:nvPicPr></p:pic>' +
      '<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="3" name="nd:t"/></p:nvGraphicFramePr></p:graphicFrame>'
    const found = shapesOf(xml)
    expect(found.shapes.get('nd:a')).toEqual({ id: 2, kind: 'sp' })
    expect(found.shapes.get('nd:b')).toEqual({ id: 3, kind: 'pic' })
    expect(found.shapes.get('nd:t')).toEqual({ id: 4, kind: 'frame' })
    expect(found.xml).toContain('<p:cNvPr id="4" name="nd:t"/>')
  })

  it('partners of "Gleiten" share a "!!" name across their slides, as Morph pairs them', () => {
    const one = [text('a', 'Titel'), box('b')]
    const two = [text('x', 'Titel', { x: 300 }), box('b', { y: 200 }), box('n')]
    const three = [text('y', 'Titel')]
    const names = shapeNames([one, two, three], ['none', 'glide', 'glide'])
    expect(names[0].get('a')).toBe(names[1].get('x'))
    expect(names[1].get('x')).toBe(names[2].get('y'))
    expect(names[0].get('a')?.startsWith('!!')).toBe(true)
    expect(names[0].get('b')).toBe(names[1].get('b'))
    expect(names[1].get('n')).toBe('nd:n')
    expect(shapeNames([one, two], ['none', 'fade'])[1].get('x')).toBe('nd:x')
  })

  it('transition and timing go after p:clrMapOvr, where the schema wants them', () => {
    const slide = '<p:sld><p:cSld/><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>'
    expect(withMotion(slide, '<p:transition/>', '<p:timing/>')).toBe('<p:sld><p:cSld/><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr><p:transition/><p:timing/></p:sld>')
    expect(withMotion(slide, '', '')).toBe(slide)
  })
})

describe('a whole PowerPoint file', () => {
  it('pptxgenjs slides get transitions and animations aimed at their own shapes, and stay valid XML', async () => {
    const { default: PptxGenJS } = await import('pptxgenjs')
    const pages = [
      page([text('t1', 'Willkommen', { animation: { kind: 'rise' } }), text('t2', 'Untertitel', { animation: { kind: 'fade', click: true } })]),
      page([text('t3', 'Zweite Seite', { animation: { kind: 'ascend', unit: 'word' } })], { id: 'p2', transition: { kind: 'push', direction: 'up' }, duration: 4 }),
      page([text('t4', 'Zweite Seite')], { id: 'p3', transition: { kind: 'glide' } }),
    ]
    const show = showOf(pages)
    const lists = pages.map((one) => one.elements)
    const names = shapeNames(lists, show.transitions.map((one) => one.kind))
    const pptx = new PptxGenJS()
    pages.forEach((one, index) => {
      const slide = pptx.addSlide()
      // A table first: pptxgenjs numbers tables apart from the rest.
      if (index === 0) slide.addTable([[{ text: 'x' }]], { x: 0, y: 3, w: 1 })
      for (const element of one.elements) slide.addText('x', { x: 0, y: 0, w: 1, h: 1, objectName: names[index].get(element.id) })
    })
    const written = (await pptx.write({ outputType: 'uint8array' })) as Uint8Array
    const files = addMotion(unzipSync(written), show, pages, names)
    const slide = (k: number) => strFromU8(files[`ppt/slides/slide${k}.xml`])
    for (const k of [1, 2, 3]) parsed(slide(k))
    // Slide 1: no transition (as when presenting), "Aufsteigen" with the slide and "Einblenden" on click.
    expect(slide(1)).not.toContain('<p:transition')
    expect(slide(1)).toContain('presetID="42"')
    expect(slide(1)).toContain('nodeType="clickEffect"')
    // Slide 2: push upwards, its own 4 s less the transition, the text word by word.
    expect(slide(2)).toContain('<p:push dir="u"/>')
    expect(slide(2)).toContain(`advTm="${4000 - SPEED_MS.normal}"`)
    expect(slide(2)).toContain('<p:iterate type="wd">')
    // Slide 3: Morph; the gliding text plays no way in of its own and carries its partner's name.
    expect(slide(3)).toContain('p159:morph')
    expect(slide(3)).not.toContain('<p:timing>')
    expect(slide(2)).toContain(`name="${names[1].get('t3')}"`)
    expect(slide(3)).toContain(`name="${names[1].get('t3')}"`)
    // Every animation aims at a shape that is on its slide.
    for (const k of [1, 2]) {
      const xml = slide(k)
      const ids = new Set([...xml.matchAll(/<p:cNvPr id="(\d+)"/g)].map((match) => match[1]))
      for (const match of xml.matchAll(/<p:spTgt spid="(\d+)"/g)) expect(ids.has(match[1])).toBe(true)
    }
    // The table's id no longer clashes with a text's.
    const one = [...slide(1).matchAll(/<p:cNvPr id="(\d+)"/g)].map((match) => match[1])
    expect(new Set(one).size).toBe(one.length)
  })
})
