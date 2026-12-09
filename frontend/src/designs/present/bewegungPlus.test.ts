// Motion: own motion paths, moving stickers, more styles and transitions.
import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'

import { addMotion, slideEffects, timingXml, transitionXml, type Shape } from '../download/pptxMotion'
import type { Element, Page } from '../model'
import { allStickers, drawSticker, recoloredSticker, STICKER_GROUPS, stickerColors, stickerDef, stickerElement, stickerFonts } from '../stickers'
import {
  autoClock,
  BASIC_MOTIONS,
  elementAnimationOf,
  hasDirection,
  lookAt,
  moves,
  SHOWN,
  showOf,
  storedAnimation,
  TEXT_MOTIONS,
  timeline,
  transitionAt,
  transitionOf,
  TRANSITIONS,
  type Timeline,
} from './animation'
import { pieceLook } from './frames'
import { MAX_HANDLES, movedHandle, pathHandles, pathLine, pathLook, pathOf, pathPlace, pptxPath, recorded, type MotionPath, type Sample } from './motionPath'

const SIZE = { width: 1000, height: 600 }
const box = (id: string, more: Partial<Element> = {}): Element => ({ id, type: 'shape', name: id, x: 100, y: 100, width: 100, height: 50, rotation: 0, opacity: 1, ...more })
const page = (elements: Element[], more: Partial<Page> = {}): Page => ({ id: 'p1', name: '', background: '#ffffff', elements, ...more })
const at = (line: Timeline, id: string, t: number) => lookAt(line, id, t, autoClock(line), SIZE)

/** A drag to the right and then down, 30 samples a second. */
function drag(): Sample[] {
  const out: Sample[] = []
  for (let i = 0; i <= 30; i++) out.push({ x: 500 + i * 10, y: 300, t: 1000 + i * 33 })
  for (let i = 1; i <= 30; i++) out.push({ x: 800, y: 300 + i * 6, t: 2000 + i * 33 })
  return out
}

const L: MotionPath = { points: [[0, 0, 0], [300, 0, 1000], [300, 180, 2000]], use: 'move', orient: false, even: false }

describe('motion path: recording', () => {
  it('keeps few handles, relative to where the drag began, and its time', () => {
    const way = recorded(drag(), Math.hypot(1000, 600))!
    expect(way.points.length).toBeGreaterThanOrEqual(3)
    expect(way.points.length).toBeLessThanOrEqual(MAX_HANDLES)
    expect(way.points[0]).toEqual([0, 0, 0])
    const last = way.points[way.points.length - 1]
    expect(last[0]).toBeCloseTo(300, 0)
    expect(last[1]).toBeCloseTo(180, 0)
    // 60 samples over about 2 s.
    expect(way.seconds).toBeGreaterThan(1.5)
    expect(way.seconds).toBeLessThan(2.5)
  })

  it('a wobbly long drag still gives at most the handles there are', () => {
    const samples: Sample[] = []
    for (let i = 0; i < 400; i++) samples.push({ x: i * 3, y: Math.sin(i / 3) * 40, t: i * 16 })
    expect(recorded(samples, 1166)!.points.length).toBeLessThanOrEqual(MAX_HANDLES)
  })

  it('Shift makes a straight line; a drag that went nowhere is no way', () => {
    expect(recorded(drag(), 1166, true)!.points).toHaveLength(2)
    expect(recorded([{ x: 0, y: 0, t: 0 }, { x: 2, y: 1, t: 400 }], 1166)).toBeNull()
    expect(recorded([{ x: 0, y: 0, t: 0 }], 1166)).toBeNull()
  })

  it('reads stored ways with care', () => {
    expect(pathOf(null)).toBeNull()
    expect(pathOf({ points: [[0, 0]] })).toBeNull()
    expect(pathOf({ points: [[0, 0], ['x', 1]] })).toBeNull()
    const read = pathOf({ points: [[0, 0, 0], [10, 5, -3], [20, 0]], use: 'move', orient: true })!
    // Times never go back.
    expect(read.points.map((one) => one[2])).toEqual([0, 0, 1])
    expect(read.use).toBe('move')
    expect(read.orient).toBe(true)
    expect(read.even).toBe(false)
  })
})

describe('motion path: playing', () => {
  it('"Während der Seite" begins at the place, "Hinein zum Platz" ends there', () => {
    expect(pathLook(L, 0)).toMatchObject({ dx: 0, dy: 0 })
    const end = pathLook(L, 1)
    expect(end.dx).toBeCloseTo(300, 0)
    expect(end.dy).toBeCloseTo(180, 0)
    const enter = { ...L, use: 'enter' as const }
    const begin = pathLook(enter, 0)
    expect(begin.dx).toBeCloseTo(-300, 0)
    expect(begin.dy).toBeCloseTo(-180, 0)
    expect(pathLook(enter, 1)).toMatchObject({ dx: 0, dy: 0 })
  })

  it('goes through its handles', () => {
    const line = pathLine(L, 200)
    const near = (x: number, y: number) => Math.min(...line.map((one) => Math.hypot(one.x - x, one.y - y)))
    expect(near(300, 0)).toBeLessThan(3)
  })

  it('keeps the recorded speed, or an even one', () => {
    // The first stretch (300 px) and the second (180 px) take a second each as recorded …
    expect(pathPlace(L, 0.5).x).toBeCloseTo(300, -1)
    // … with "Tempo gleichmäßig" half the time is half the length.
    const even = pathPlace({ ...L, even: true }, 0.5)
    expect(Math.hypot(even.x, even.y)).toBeLessThan(260)
  })

  it('"Ausrichtung an der Bahn" turns along it, from the way it leaves in', () => {
    const turning = { ...L, orient: true }
    expect(pathLook(turning, 0).rotate).toBeCloseTo(0, 0)
    expect(pathLook(turning, 1).rotate).toBeGreaterThan(60)
    expect(pathLook(L, 1).rotate).toBe(0)
  })

  it('moving a handle keeps the element in its place', () => {
    const handles = pathHandles(L)
    const moved = movedHandle(L, 1, { x: handles[1].x, y: handles[1].y - 50 })
    expect(moved.points[0]).toEqual([0, 0, 0])
    expect(moved.points[1][1]).toBeCloseTo(-50, 1)
    // "Hinein zum Platz": moving the last handle moves the rest; it still ends at the place.
    const enter = { ...L, use: 'enter' as const }
    const shifted = movedHandle(enter, 2, { x: 40, y: 20 })
    expect(pathLook(shifted, 1)).toMatchObject({ dx: 0, dy: 0 })
  })

  it('in the time function: before, along and after its time', () => {
    const during = timeline(page([box('a', { animation: { kind: 'path', speed: 'custom', seconds: 2, from: 1, path: L } })]))
    expect(at(during, 'a', 500)).toEqual(SHOWN)
    const half = at(during, 'a', 2000)
    expect(half.alpha).toBe(1)
    expect(Math.hypot(half.dx, half.dy)).toBeGreaterThan(50)
    const after = at(during, 'a', 3500)
    expect(after.dx).toBeCloseTo(300, 0)
    expect(after.dy).toBeCloseTo(180, 0)

    const into = timeline(page([box('a', { animation: { kind: 'path', speed: 'custom', seconds: 2, from: 1, path: { ...L, use: 'enter' } } })]))
    expect(at(into, 'a', 500).alpha).toBe(0)
    expect(at(into, 'a', 1100).dx).toBeLessThan(-200)
    expect(at(into, 'a', 3500)).toMatchObject({ alpha: 1, dx: 0, dy: 0 })
    expect(into.duration).toBeGreaterThanOrEqual(3000)
  })

  it('less motion: a way during the page stands still, a way in fades in', () => {
    const during = timeline(page([box('a', { animation: { kind: 'path', path: L } })]), true)
    expect(at(during, 'a', 300)).toMatchObject({ dx: 0, dy: 0, alpha: 1 })
    const into = timeline(page([box('a', { animation: { kind: 'path', path: { ...L, use: 'enter' } } })]), true)
    expect(into.items.get('a')!.motion).toBe('fade')
  })

  it('a broken way follows the page; only what differs is stored', () => {
    expect(elementAnimationOf(box('a', { animation: { kind: 'path', path: { points: [] } } }))!.kind).toBe('page')
    const stored = storedAnimation({ ...elementAnimationOf(box('a', { animation: { kind: 'fade' } }))!, kind: 'path', path: L, speed: 'custom', seconds: 2 })
    expect(Object.keys(stored).sort()).toEqual(['kind', 'path', 'seconds', 'speed'])
  })
})

describe('more styles', () => {
  const NEW_BASIC = ['quake', 'tumble', 'neon', 'collage', 'bar'] as const
  const NEW_TEXT = ['shift', 'merge', 'burst', 'roll', 'skate', 'scatter'] as const

  it('are offered, with a direction where they go a way', () => {
    for (const kind of NEW_BASIC) expect(BASIC_MOTIONS).toContain(kind)
    for (const kind of NEW_TEXT) expect(TEXT_MOTIONS).toContain(kind)
    for (const kind of ['quake', 'tumble', 'collage', 'bar', 'colorWipe', 'flow', 'stack', 'overlay']) expect(hasDirection(kind)).toBe(true)
  })

  it('come from somewhere else and end exactly in place', () => {
    for (const kind of NEW_BASIC) {
      const line = timeline(page([box('a', { animation: { kind } })]))
      const item = line.items.get('a')!
      const start = at(line, 'a', 1)
      const differs = start.alpha < 1 || start.dx !== 0 || start.dy !== 0 || start.scale !== 1 || start.rotate !== 0 || !!start.bar || !!start.glow
      expect(differs, kind).toBe(true)
      const done = at(line, 'a', item.inLength + 10)
      expect(done.alpha, kind).toBe(1)
      expect(done.dx, kind).toBeCloseTo(0, 5)
      expect(done.dy, kind).toBeCloseTo(0, 5)
      expect(done.scale, kind).toBeCloseTo(1, 5)
      expect(done.rotate, kind).toBeCloseTo(0, 5)
      expect(done.bar ?? null, kind).toBeNull()
    }
  })

  it('text pieces end where they belong', () => {
    const piece = { x: 10, y: 10, width: 20, height: 30 }
    for (const kind of NEW_TEXT) {
      const start = pieceLook(kind, 0, false, piece, 3, { width: 400, height: 300 })
      const differs = start.alpha < 1 || start.dx !== 0 || start.dy !== 0 || start.scale !== 1 || start.rotate !== 0
      expect(differs, kind).toBe(true)
      const end = pieceLook(kind, 1, false, piece, 3, { width: 400, height: 300 })
      expect(end.alpha, kind).toBeCloseTo(1, 5)
      expect(end.dx, kind).toBeCloseTo(0, 5)
      expect(end.dy, kind).toBeCloseTo(0, 5)
      expect(end.scale, kind).toBeCloseTo(1, 5)
      expect(end.rotate, kind).toBeCloseTo(0, 5)
    }
  })

  it('less motion: every new style only fades', () => {
    for (const kind of [...NEW_BASIC, ...NEW_TEXT]) {
      const line = timeline(page([box('a', { animation: { kind } })]), true)
      expect(line.items.get('a')!.motion, kind).toBe('fade')
    }
  })
})

describe('more transitions', () => {
  it('begin with the old page and end with the new one', () => {
    for (const kind of ['colorWipe', 'flow', 'stack', 'overlay'] as const) {
      expect(TRANSITIONS).toContain(kind)
      const end = transitionAt(kind, 1)
      expect(end.to.alpha, kind).toBeCloseTo(1, 5)
      expect(end.to.dx, kind).toBeCloseTo(0, 5)
      expect(end.to.dy, kind).toBeCloseTo(0, 5)
      expect(end.to.clip ?? null, kind).toBeNull()
    }
  })

  it('"Farbwischer" covers the page with a band halfway', () => {
    const half = transitionAt('colorWipe', 0.5, false, 'right')
    expect(half.band).toBeTruthy()
    expect(half.band!.to - half.band!.from).toBeGreaterThan(0.5)
    expect(transitionAt('colorWipe', 0.5, true).band).toBeUndefined()
  })

  it('"Stapeln" leaves the old page still, the new one comes over it', () => {
    const half = transitionAt('stack', 0.5, false, 'left')
    expect(half.from.dx).toBe(0)
    expect(half.to.dx).toBeGreaterThan(0)
  })
})

describe('moving stickers', () => {
  const list = allStickers()

  it('between 60 and 100, in their groups, each with a name and search words', () => {
    expect(list.length).toBeGreaterThanOrEqual(60)
    expect(list.length).toBeLessThanOrEqual(100)
    expect(new Set(list.map((one) => one.id)).size).toBe(list.length)
    for (const group of STICKER_GROUPS) expect(list.filter((one) => one.group === group.id).length, group.id).toBeGreaterThanOrEqual(8)
    for (const one of list) {
      expect(one.name.de && one.name.en, one.id).toBeTruthy()
      expect(one.words.length, one.id).toBeGreaterThan(0)
      expect(one.colors.length, one.id).toBeGreaterThan(0)
      expect(one.period, one.id).toBeGreaterThanOrEqual(300)
      expect(one.view[0] > 0 && one.view[1] > 0, one.id).toBe(true)
      if (one.word) expect(one.word.de && one.word.en, one.id).toBeTruthy()
    }
  })

  it('put on a page in its size, word in the language, colours of their own', () => {
    const def = stickerDef('words/new')!
    const de = stickerElement(def, { width: 1080, height: 1080 }, 'de', 'e1')
    expect(de.type).toBe('sticker')
    expect(de.text).toBe('NEU')
    expect(stickerElement(def, { width: 1080, height: 1080 }, 'en', 'e1').text).toBe('NEW')
    expect(de.width).toBeGreaterThan(200)
    expect(de.x + de.width / 2).toBeCloseTo(540, 0)
    expect(stickerFonts(de)[0].text).toBe('NEU')
    const patch = recoloredSticker(de, 0, '#123456')
    expect(stickerColors({ ...de, ...patch } as Element)[0]).toBe('#123456')
    // A colour that is no colour falls back to the sticker's own.
    expect(stickerColors({ ...de, colors: ['red'] } as Element)[0]).toBe(def.colors[0])
  })

  it('draw every one, still and at any moment, without errors', () => {
    const calls: string[] = []
    const ctx = new Proxy({} as Record<string, unknown>, {
      get(target, key) {
        if (key in target) return target[key as string]
        if (key === 'measureText') return (text: string) => ({ width: text.length * 10 })
        return (...args: unknown[]) => {
          calls.push(String(key))
          return args.length ? undefined : undefined
        }
      },
      set(target, key, value) {
        target[key as string] = value
        return true
      },
    }) as unknown as CanvasRenderingContext2D
    for (const one of list) {
      const element = stickerElement(one, { width: 500, height: 500 }, 'de', 's')
      for (const time of [undefined, 0, 333, one.period * 0.5, one.period * 7.3]) drawSticker(ctx, element, time, false)
    }
    expect(calls.length).toBeGreaterThan(list.length)
  })

  it('make a design move, in groups too, unless hidden', () => {
    const sticker = { ...box('s'), type: 'sticker', sticker: 'arrows/nudge-right' } as Element
    expect(moves([page([sticker])])).toBe(true)
    expect(moves([page([{ ...box('g'), type: 'group', children: [sticker] } as Element])])).toBe(true)
    expect(moves([page([{ ...sticker, hidden: true }])])).toBe(false)
    expect(timeline(page([sticker])).moving).toBe(true)
  })
})

describe('PowerPoint', () => {
  const shapes = (...pairs: [string, number, Shape['kind']][]) => new Map(pairs.map(([id, spid, kind]) => [id, { id: spid, kind }]))
  const of = (raw: Record<string, unknown>) => transitionOf({ transition: raw })

  it('new transitions map to the nearest one', () => {
    expect(transitionXml(of({ kind: 'colorWipe', direction: 'left' }), null)).toContain('<p:wipe dir="l"/>')
    expect(transitionXml(of({ kind: 'flow' }), null)).toContain('<p:push dir="l"/>')
    expect(transitionXml(of({ kind: 'stack', direction: 'up' }), null)).toContain('<p:cover dir="u"/>')
    expect(transitionXml(of({ kind: 'overlay' }), null)).toContain('<p:fade/>')
  })

  it('new styles map to the nearest effect', () => {
    const kinds = ['quake', 'tumble', 'neon', 'collage', 'bar'] as const
    const line = timeline(page(kinds.map((kind) => box(kind, { animation: { kind } }))))
    const effects = slideEffects(line, {}, shapes(...kinds.map((kind, index) => [kind, index + 2, 'pic'] as [string, number, Shape['kind']])), 0)
    const how = Object.fromEntries(effects.map((effect) => [kinds[effect.shape.id - 2], effect.how]))
    expect(how).toEqual({ quake: 'fly', tumble: 'zoom', neon: 'fade', collage: 'fly', bar: 'wipe' })
  })

  it('a way becomes a motion path; a way in appears first', () => {
    const line = timeline(
      page([
        box('a', { animation: { kind: 'path', speed: 'custom', seconds: 2, path: L } }),
        box('b', { animation: { kind: 'path', speed: 'custom', seconds: 1, path: { ...L, use: 'enter' } } }),
      ]),
    )
    const effects = slideEffects(line, {}, shapes(['a', 2, 'pic'], ['b', 3, 'pic']), 0, SIZE)
    const a = effects.filter((effect) => effect.shape.id === 2)
    expect(a.map((effect) => effect.how)).toEqual(['path'])
    expect(a[0].length).toBe(2000)
    expect(a[0].path!.startsWith('M 0.00000 0.00000')).toBe(true)
    expect(a[0].path!.endsWith('E')).toBe(true)
    const b = effects.filter((effect) => effect.shape.id === 3)
    expect(b.map((effect) => effect.how)).toEqual(['appear', 'path'])
    expect(b[1].path).toMatch(/L -?0\.00000 -?0\.00000 E$/)
    const xml = timingXml(effects)
    expect(xml).toContain('presetClass="path"')
    expect(xml).toContain('<p:animMotion origin="layout" path="M 0.00000 0.00000')
    const doc = new DOMParser().parseFromString(`<r xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">${xml}</r>`, 'application/xml')
    expect(doc.getElementsByTagName('parsererror')).toHaveLength(0)
    expect(pptxPath(L, SIZE)).toContain('L 0.30000 0.30000 E')
  })

  it('stickers go into the file as a still picture (nothing in the timing)', () => {
    const sticker = { ...box('s'), type: 'sticker', sticker: 'words/new' } as Element
    const pages = [page([sticker])]
    const show = showOf(pages)
    const slide = '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree></p:spTree></p:cSld><p:clrMapOvr/></p:sld>'
    const files = addMotion({ 'ppt/slides/slide1.xml': new TextEncoder().encode(slide) }, show, pages, [new Map()], SIZE)
    expect(strFromU8(files['ppt/slides/slide1.xml'])).not.toContain('<p:timing>')
    expect(unzipSync).toBeTypeOf('function')
  })
})
