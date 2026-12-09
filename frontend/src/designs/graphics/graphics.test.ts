// @vitest-environment jsdom
/**
 * "Elemente › Grafiken": nexdesign's own graphics (G1–G3), their colours one by one (G4), the freely licensed sets
 * (G5–G7) and how a graphic is drawn and shown on its tile.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import type { Element } from '../model'
import { drawElement } from '../render/draw'
import { canvasPaint, cleanPaint, cssPaint, type Gradient } from '../render/paint'
import { OWN_ALL, OWN_COUNT, OWN_ITEMS, ownPicture } from './catalogue'
import { baseColor, canReroll, graphicColors, isGraphic, ownElement, pathElement, recolored, rerolled, withAlphaOf } from './element'
import { GRAPHIC_SECTIONS } from './gallery'
import { ring, seeded, stroke } from './geometry'
import { DARK_GROUND, groundFor, LIGHT_GROUND } from './ground'
import { loadData, loadIndex, loadIndexes, setFetcher, setGraphic, setIndex, SETS } from './sets'
import type { GraphicData } from './types'

const PAGE = { width: 1080, height: 1350 }

// Loaded by name at run time: the page's TypeScript knows no Node types. vitest runs in frontend/.
const fsName = 'node:fs'
const fs = (await import(/* @vite-ignore */ fsName)) as { readFileSync: (file: string, encoding: string) => string }

/** A path the canvas can read: SVG commands and finite numbers, nothing else, and something to draw. */
function validPath(d: string): boolean {
  if (!/^[Mm]/.test(d.trim())) return false
  if (/NaN|Infinity|undefined|null|e[+-]?\d{3}/.test(d)) return false
  return /^[MmLlHhVvCcSsQqTtAaZz0-9eE.,\s+-]+$/.test(d)
}

function checkData(data: GraphicData, label: string): void {
  expect(data.view.length, label).toBe(2)
  for (const side of data.view) expect(Number.isFinite(side) && side > 0, label).toBe(true)
  expect(data.paths.length, label).toBeGreaterThan(0)
  for (const path of data.paths) {
    expect(validPath(path.d), `${label}: ${path.d.slice(0, 60)}`).toBe(true)
    expect(path.fill, label).toMatch(/^#[0-9a-f]{6}([0-9a-f]{2})?$/)
  }
}

// ---- G1–G3: nexdesign's own ---------------------------------------------------------------------------------------

describe('own graphics', () => {
  it('are hundreds, in groups, each with an id of its own, German and English names and words', () => {
    expect(OWN_COUNT).toBeGreaterThanOrEqual(320)
    const ids = OWN_ALL.flatMap((group) => group.items.map((item) => item.id))
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.length).toBe(OWN_COUNT)
    for (const group of OWN_ALL) {
      expect(group.items.length, group.id).toBeGreaterThan(0)
      expect(group.name.de && group.name.en, group.id).toBeTruthy()
      for (const item of group.items) {
        expect(item.name.de.trim() && item.name.en.trim(), item.id).toBeTruthy()
        expect(item.words.length, item.id).toBeGreaterThan(1)
        expect(item.colors.length, item.id).toBeGreaterThan(0)
        expect(!!item.make !== !!item.gradient, item.id).toBe(true)
      }
    }
  })

  it('has the groups the task names', () => {
    const groups = OWN_ALL.map((group) => group.id)
    for (const id of ['gradients', 'blobs', 'waves', 'circles', 'patterns', 'confetti', 'rays', 'tape', 'paper', 'seals', 'labels', 'frames', 'dividers', 'brushes', 'squiggles', 'arrows', 'underlines']) {
      expect(groups, id).toContain(id)
    }
  })

  it('draws every one as valid paths, in its own colours only', () => {
    for (const item of OWN_ITEMS.values()) {
      if (item.gradient) continue
      const data = ownPicture(item)
      expect(data, item.id).not.toBeNull()
      checkData(data!, item.id)
      const own = new Set(item.colors.map(baseColor))
      for (const path of data!.paths) expect(own.has(baseColor(path.fill)), `${item.id} ${path.fill}`).toBe(true)
    }
  })

  it('gradients fade into transparency in the chosen colour, over the whole page', () => {
    const gradients = [...OWN_ITEMS.values()].filter((item) => item.gradient)
    expect(gradients.length).toBeGreaterThanOrEqual(60)
    for (const item of gradients) {
      const { fill } = item.gradient!(['#3b9cff'])
      expect(baseColor(fill.from), item.id).toBe('#3b9cff')
      expect(baseColor(fill.to), item.id).toBe('#3b9cff')
      expect([fill.from, fill.to].some((color) => color.endsWith('00')), item.id).toBe(true)
    }
    const element = ownElement(OWN_ITEMS.get(gradients[0].id)!, 'own', 'Verlauf', PAGE)
    expect(Math.max(element.width / PAGE.width, element.height / PAGE.height)).toBeCloseTo(1)
  })

  it('generated ones differ from seed to seed and stay the same for one seed', () => {
    const seededItems = [...OWN_ITEMS.values()].filter((item) => item.seeded)
    expect(seededItems.length).toBeGreaterThanOrEqual(30)
    for (const item of seededItems) {
      const a = JSON.stringify(item.make!(1, item.colors))
      expect(JSON.stringify(item.make!(1, item.colors)), item.id).toBe(a)
      expect(JSON.stringify(item.make!(2, item.colors)), item.id).not.toBe(a)
    }
  })

  it('the geometry helpers are repeatable and give holes by even-odd', () => {
    const a = seeded(7)
    const b = seeded(7)
    expect([a(), a(), a()]).toEqual([b(), b(), b()])
    expect(validPath(ring(50, 50, 40, 8))).toBe(true)
    expect(validPath(stroke([[0, 0], [50, 20], [100, 0]], 6))).toBe(true)
    const circles = OWN_ITEMS.get('rings-1')
    if (circles) expect(ownPicture(circles)!.paths.some((path) => path.rule === 'evenodd')).toBe(true)
  })
})

// ---- G4: colours one by one, "Neu würfeln" ----------------------------------------------------------------------

describe('colours of a graphic', () => {
  const blob = () => {
    const item = [...OWN_ITEMS.values()].find((one) => one.seeded && one.make && one.colors.length >= 2)!
    return { item, element: ownElement(item, 'own', 'Grafik', PAGE) }
  }

  it('is a graphic and names each colour once, without its alpha', () => {
    const { item, element } = blob()
    expect(isGraphic(element)).toBe(true)
    expect(isGraphic({ ...element, graphic: undefined } as Element)).toBe(false)
    const colors = graphicColors(element)
    expect(new Set(colors).size).toBe(colors.length)
    for (const color of colors) expect(item.colors.map(baseColor)).toContain(color)
  })

  it('changes one colour and keeps the others and every alpha', () => {
    const data: GraphicData = { view: [10, 10], paths: [{ d: 'M0 0H10V10Z', fill: '#ff0000' }, { d: 'M0 0H5V5Z', fill: '#ff000033' }, { d: 'M5 5H10V10Z', fill: '#00ff00' }] }
    const element = pathElement(data, { set: 'phosphor-duotone', id: 'x' }, 'x', PAGE)
    expect(graphicColors(element)).toEqual(['#ff0000', '#00ff00'])
    const patch = recolored(element, '#ff0000', '#123456')
    const paths = patch.paths as GraphicData['paths']
    expect(paths.map((path) => path.fill)).toEqual(['#123456', '#12345633', '#00ff00'])
    expect(patch.fill).toBe('#123456')
    expect(withAlphaOf('#abcdef', '#11223380')).toBe('#abcdef80')
  })

  it('a gradient changes its colour and keeps fading out', () => {
    const item = [...OWN_ITEMS.values()].find((one) => one.gradient)!
    const element = ownElement(item, 'own', 'Verlauf', PAGE)
    const [color] = graphicColors(element)
    const fill = recolored(element, color, '#ff6b5e').fill as Gradient
    expect(baseColor(fill.from)).toBe('#ff6b5e')
    expect(baseColor(fill.to)).toBe('#ff6b5e')
    expect([fill.from, fill.to].some((one) => one.endsWith('00'))).toBe(true)
  })

  it('"Neu würfeln" makes a generated graphic anew in its current colours', () => {
    const { element } = blob()
    expect(canReroll(element)).toBe(true)
    const [first] = graphicColors(element)
    const painted = { ...element, ...recolored(element, first, '#101010') } as Element
    const next = rerolled(painted)!
    expect(next.paths).not.toEqual(painted.paths)
    expect((next.graphic as { seed: number }).seed).toBe(2)
    expect(graphicColors({ ...painted, ...next } as Element)).toContain('#101010')
  })

  it('only own generated graphics can be rolled again', () => {
    const data: GraphicData = { view: [1, 1], paths: [{ d: 'M0 0H1V1Z', fill: '#000000' }] }
    const fromSet = pathElement(data, { set: 'emoji-smileys', id: 'x' }, 'x', PAGE)
    expect(canReroll(fromSet)).toBe(false)
    expect(rerolled(fromSet)).toBeNull()
    const fixed = [...OWN_ITEMS.values()].find((one) => one.make && !one.seeded)!
    expect(canReroll(ownElement(fixed, 'own', 'x', PAGE))).toBe(false)
  })

  it('a graphic keeps its proportions unless it may be stretched', () => {
    const data: GraphicData = { view: [200, 100], paths: [{ d: 'M0 0H200V100Z', fill: '#000000' }] }
    const element = pathElement(data, { set: 'x', id: 'y' }, 'y', PAGE)
    expect(element.keepRatio).toBe(true)
    expect(element.width / element.height).toBeCloseTo(2)
    expect(element.x + element.width / 2).toBeCloseTo(PAGE.width / 2)
    expect(pathElement(data, { set: 'x', id: 'y' }, 'y', PAGE, { stretch: true }).keepRatio).toBeUndefined()
  })
})

// ---- G5–G7: the sets ---------------------------------------------------------------------------------------------

describe('sets', () => {
  beforeAll(() => {
    // A set's file as Vite names it (``/src/designs/graphics/data/….json``), read from the disk.
    setFetcher(async (url) => {
      const path = url.split('?')[0]
      const at = path.indexOf('src/designs/graphics/data/')
      return JSON.parse(fs.readFileSync(path.slice(at), 'utf8'))
    })
  })

  it('loads every index and its paths, one graphic for every name', async () => {
    await loadIndexes()
    const counts: Record<string, number> = {}
    for (const set of SETS) {
      const index = setIndex(set.id)!
      const data = await loadData(set)
      expect(data.length, set.id).toBe(index.length)
      const ids = index.map((one) => one.id)
      expect(new Set(ids).size, set.id).toBe(ids.length)
      counts[set.id] = index.length
      for (const entry of index) {
        expect(entry.name.de.trim() && entry.name.en.trim(), `${set.id}/${entry.id}`).toBeTruthy()
        expect(entry.words.length, `${set.id}/${entry.id}`).toBeGreaterThan(1)
      }
      data.forEach((one, at) => checkData(one, `${set.id}/${ids[at]}`))
      expect(set.credit.de && set.credit.en, set.id).toBeTruthy()
    }
    expect(counts['phosphor-fill']).toBeGreaterThanOrEqual(1400)
    expect(counts['phosphor-duotone']).toBe(counts['phosphor-fill'])
    const emoji = SETS.filter((set) => set.id.startsWith('emoji-')).reduce((sum, set) => sum + counts[set.id], 0)
    expect(emoji).toBeGreaterThanOrEqual(1500)
    expect(counts['open-peeps']).toBeGreaterThanOrEqual(90)
    expect(counts.humaaans).toBeGreaterThanOrEqual(30)
  }, 60_000)

  it('brings no logos of companies or social media', async () => {
    for (const set of SETS) {
      const index = await loadIndex(set)
      const logos = index.filter((one) => /(^|-)logo$|facebook|instagram|twitter|tiktok|whatsapp|youtube|linkedin|google|apple-logo|microsoft-|amazon/.test(one.id))
      expect(logos.map((one) => one.id), set.id).toEqual([])
    }
  })

  it('finds graphics by German and English words', async () => {
    await loadIndexes()
    const find = (setId: string, word: string) => setIndex(setId)!.filter((one) => one.words.includes(word) || one.name.de.toLowerCase().includes(word)).map((one) => one.id)
    expect(find('phosphor-fill', 'heart')).toContain('heart')
    expect(find('phosphor-fill', 'herz')).toContain('heart')
    expect(find('emoji-nature', 'katze').length).toBeGreaterThan(0)
    expect(find('emoji-nature', 'cat').length).toBeGreaterThan(0)
  })

  it('keeps the even-odd rule where an SVG asked for it (holes in people and emoji)', async () => {
    for (const id of ['humaaans', 'open-peeps', 'emoji-nature']) {
      const data = await loadData(SETS.find((set) => set.id === id)!)
      expect(data.some((one) => one.paths.some((path) => path.rule === 'evenodd')), id).toBe(true)
    }
  })

  it('a duotone icon has its light part at 20 %', async () => {
    const found = await setGraphic('phosphor-duotone', 'heart')
    expect(found!.data.paths.some((path) => path.fill === '#14141a33')).toBe(true)
    expect(found!.data.paths.some((path) => path.fill === '#14141a')).toBe(true)
  })

  it('every tile of the sections puts a graphic on the page; featured tiles exist', async () => {
    await loadIndexes()
    expect(GRAPHIC_SECTIONS.map((section) => section.id)).toEqual(['graphics', 'people', 'emoji', 'icon-styles'])
    for (const section of GRAPHIC_SECTIONS) {
      const tiles = section.groups().flatMap((group) => group.items ?? [])
      const ids = tiles.map((tile) => tile.id)
      expect(new Set(ids).size, section.id).toBe(ids.length)
      for (const group of section.groups()) if (group.id.startsWith('emoji') || group.id.startsWith('phosphor') || group.id === 'humaaans' || group.id === 'open-peeps') expect(group.credit?.de, group.id).toBeTruthy()
      for (const id of section.featured ?? []) expect(ids, `${section.id}: ${id}`).toContain(id)
      // One tile of each group: the first, once its paths are there (its picture loads them).
      for (const group of section.groups()) {
        const tile = group.items?.[0]
        if (!tile) continue
        const made = await tile.make!(PAGE)
        const element = Array.isArray(made) ? made[0] : made
        expect(isGraphic(element), tile.id).toBe(true)
        expect(element.width > 0 && element.height > 0, tile.id).toBe(true)
      }
    }
  }, 60_000)
})

// ---- Showing and drawing -------------------------------------------------------------------------------------------

describe('tiles and drawing', () => {
  it('dark graphics lie on a light ground, light ones on a dark ground', () => {
    expect(groundFor(['#14141a'])).toBe(LIGHT_GROUND)
    expect(groundFor(['#14141a', '#ffffff'])).toBe(LIGHT_GROUND)
    expect(groundFor(['#ffffff', '#fff7e0'])).toBe(DARK_GROUND)
    expect(groundFor(['#ffc53d'])).toBe(LIGHT_GROUND)
  })

  it('a round gradient may reach only to the nearest side', () => {
    const glow: Gradient = { type: 'radial', angle: 0, cx: 0.5, cy: 0.5, from: '#ff0000', to: '#ff000000', reach: 'side' }
    expect(cleanPaint(glow)).toEqual(glow)
    expect(cleanPaint({ ...glow, type: 'linear' })).not.toHaveProperty('reach')
    expect(cssPaint(glow)).toContain('closest-side')
    expect(cssPaint({ ...glow, reach: undefined })).toContain('farthest-corner')
    const radii: number[] = []
    const ctx = { createRadialGradient: (...args: number[]) => (radii.push(args[5]), { addColorStop() {} }) } as unknown as CanvasRenderingContext2D
    canvasPaint(ctx, glow, { x: 0, y: 0, width: 200, height: 100 })
    canvasPaint(ctx, { ...glow, reach: undefined }, { x: 0, y: 0, width: 200, height: 100 })
    expect(radii[0]).toBeCloseTo(50)
    expect(radii[1]).toBeCloseTo(Math.hypot(100, 50))
  })

  describe('paths with holes', () => {
    const saved = { Path2D: globalThis.Path2D, DOMMatrix: globalThis.DOMMatrix }
    afterEach(() => {
      globalThis.Path2D = saved.Path2D
      globalThis.DOMMatrix = saved.DOMMatrix
    })

    it('fill each path by its own rule and colour', () => {
      class FakePath {
        d: string
        constructor(d?: string) {
          this.d = d ?? ''
        }
        addPath(other: FakePath) {
          this.d = other.d
        }
        rect() {}
      }
      globalThis.Path2D = FakePath as unknown as typeof Path2D
      globalThis.DOMMatrix = class {
        scale() {
          return this
        }
      } as unknown as typeof DOMMatrix
      const fills: [string, string, string][] = []
      const ctx = new Proxy(
        { fill: (path: FakePath, rule: string) => fills.push([path.d, rule, String(ctx.fillStyle)]) } as Record<string, unknown>,
        {
          get: (target, key) => (key in target ? target[key as string] : () => undefined),
          set: (target, key, value) => ((target[key as string] = value), true),
        },
      ) as unknown as CanvasRenderingContext2D & { fillStyle: string }
      const data: GraphicData = {
        view: [10, 10],
        paths: [
          { d: 'M0 0H10V10H0ZM2 2H8V8H2Z', fill: '#111111', rule: 'evenodd' },
          { d: 'M1 1H2V2Z', fill: '#222222' },
          { d: 'M3 3H9V9H3ZM4 4H5V5H4Z', fill: '#333333', rule: 'evenodd' },
        ],
      }
      const element = pathElement(data, { set: 'test', id: 'holes' }, 'x', PAGE)
      drawElement(ctx, element, { quality: 'display', editing: false })
      expect(fills.map(([d, rule, color]) => [d.slice(0, 6), rule, color])).toEqual([
        ['M0 0H1', 'evenodd', '#111111'],
        ['M1 1H2', 'nonzero', '#222222'],
        ['M3 3H9', 'evenodd', '#333333'],
      ])
    })
  })
})
