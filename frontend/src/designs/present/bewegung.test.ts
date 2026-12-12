// Round "Bewegung": the time function every preview, presentation and download draws with, the moving downloads' frames,
// "Ein Stil für alles" and the text pieces.
import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'

import { startChoice } from '../download/choice'
import { frameCount, gifDelays, gifSize, videoSize } from '../download/motion'
import type { DesignDocument, Element, Page } from '../model'
import { autoClock, clockText, elementAnimationOf, GONE, lookAt, MIN_PAGE_MS, momentAt, moves, pageAnimationOf, showOf, SHOWN, SPEED_MS, timeline, transitionAt, transitionOf, type Timeline } from './animation'
import { withOneStyle } from './oneStyle'
import motionCases from './motionCases.json'
import { maskedText, pieceCount, pieceMap } from './pieces'

type Fs = { readFileSync: (file: string) => Uint8Array; readdirSync: (folder: string) => string[] }
// Loaded by name at run time: the app's TypeScript knows no node types.
const fsName = 'node:fs'
const fs = (await import(/* @vite-ignore */ fsName)) as Fs

const SIZE = { width: 1000, height: 1000 }
const box = (id: string, more: Partial<Element> = {}): Element => ({ id, type: 'shape', name: id, x: 0, y: 0, width: 100, height: 50, rotation: 0, opacity: 1, ...more })
const text = (id: string, words: string, more: Partial<Element> = {}): Element => ({ ...box(id, more), type: 'text', paragraphs: [{ runs: [{ text: words }] }], style: { size: 20 } })
const page = (elements: Element[], more: Partial<Page> = {}): Page => ({ id: 'p1', name: '', background: '#ffffff', elements, ...more })
const at = (line: Timeline, id: string, t: number) => lookAt(line, id, t, autoClock(line), SIZE)

describe('stored animations', () => {
  it('older values keep working: kind and speed alone, unknown values fall back', () => {
    expect(pageAnimationOf({ animation: { kind: 'rise', speed: 'slow' } })).toMatchObject({ kind: 'rise', speed: 'slow', mode: 'in', reverse: false, direction: null })
    expect(pageAnimationOf({ animation: { kind: 'explode' } }).kind).toBe('none')
    expect(transitionOf({ transition: { kind: 'push', speed: 'fast' } })).toEqual({ kind: 'push', speed: 'fast', seconds: 1, direction: null })
    expect(elementAnimationOf(box('a', { animation: { kind: 'typewriter', click: true, order: 2 } }))).toMatchObject({ kind: 'typewriter', click: true, order: 2, loop: 'none', from: null, until: null })
    expect(elementAnimationOf(box('a'))).toBeNull()
    // Wild numbers are held inside their range.
    expect(elementAnimationOf(box('a', { animation: { kind: 'fade', speed: 'custom', seconds: 500, from: -3 } }))).toMatchObject({ seconds: 20, from: 0 })
  })

  it('shipped templates: the still ones look the same at any time, the moving ones end as they stand still', () => {
    // vitest runs in the app's frontend/ folder.
    const folder = '../backend/app/builtin_templates'
    const files = fs.readdirSync(folder).filter((name) => name.endsWith('.nexdesign'))
    expect(files.length).toBeGreaterThan(600)
    let elements = 0
    let moving = 0
    for (const name of files) {
      const unpacked = unzipSync(new Uint8Array(fs.readFileSync(`${folder}/${name}`)), { filter: (file) => file.name === 'document.json' })
      const doc = JSON.parse(strFromU8(unpacked['document.json'])) as DesignDocument
      if (moves(doc.pages)) {
        moving++
        for (const one of doc.pages) {
          const line = timeline(one)
          // Everything has come in before the page ends, and what does not loop then looks as on a still picture
          // (PNG, JPG and PDF draw the page as it stands).
          for (const item of line.items.values()) expect(line.starts[item.step] + item.delay + item.inLength, `${name} ${item.id}`).toBeLessThanOrEqual(line.duration - 1000)
          for (const element of one.elements) {
            if (element.hidden) continue
            const own = elementAnimationOf(element)
            const end = at(line, element.id, line.duration - 1)
            if (!own || own.loop === 'none') expect(end, `${name} ${element.id}`).toEqual(SHOWN)
            else expect(end.alpha + at(line, element.id, line.duration - 400).alpha, `${name} ${element.id}`).toBeGreaterThan(0)
          }
        }
        continue
      }
      for (const one of doc.pages) {
        const line = timeline(one)
        expect(line.steps).toBe(0)
        expect(line.duration).toBe(MIN_PAGE_MS)
        for (const element of one.elements) {
          if (element.hidden) continue
          elements++
          for (const t of [0, 1, 1500, MIN_PAGE_MS - 1]) expect(at(line, element.id, t)).toEqual(SHOWN)
        }
      }
    }
    expect(moving).toBeGreaterThanOrEqual(40)
    expect(moving).toBeLessThanOrEqual(50)
    expect(elements).toBeGreaterThan(5000)
    // Reads every shipped template: more than vitest's five seconds on a slow runner.
  }, 60_000)

  it('says whether a design moves like the server does, for every shared case', () => {
    expect(motionCases.length).toBeGreaterThanOrEqual(20)
    for (const one of motionCases) expect(moves(one.pages as unknown as Page[]), one.name).toBe(one.moves)
  })
})

describe('page duration', () => {
  it('follows the animations with two seconds to look at, at least three seconds; an own duration wins', () => {
    expect(timeline(page([box('a')])).duration).toBe(3000)
    const slow = timeline(page([box('a', { animation: { kind: 'fade', speed: 'custom', seconds: 4 } })]))
    expect(slow.auto).toBe(6000)
    // A way out is added to the end.
    expect(timeline(page([box('a', { animation: { kind: 'fade', speed: 'custom', seconds: 4, mode: 'both' } })])).auto).toBe(10000)
    expect(timeline(page([box('a')], { duration: 7.5 })).duration).toBe(7500)
    expect(timeline(page([box('a')], { duration: 0.01 })).duration).toBe(500)
  })

  it('a show adds the pages; the page after begins with its transition while the one before stays at its end', () => {
    const show = showOf([page([box('a')], { duration: 4 }), page([box('b')], { duration: 5, transition: { kind: 'fade', speed: 'normal' } })])
    expect(show.starts).toEqual([0, 4000])
    expect(show.total).toBe(9000)
    expect(momentAt(show, 1000)).toEqual({ index: 0, t: 1000, before: null })
    const during = momentAt(show, 4300)
    expect(during.index).toBe(1)
    expect(during.before).toMatchObject({ index: 0, p: 300 / SPEED_MS.normal })
    expect(momentAt(show, 4000 + SPEED_MS.normal).before).toBeNull()
    // The very end still shows the last page.
    expect(momentAt(show, 99999).index).toBe(1)
    expect(clockText(show.total)).toBe('0:09')
  })
})

describe('in, out, both', () => {
  const line = (more: Record<string, unknown>) => timeline(page([box('a', { animation: { kind: 'slide', speed: 'custom', seconds: 1, ...more } })], { duration: 5 }))

  it('"Rein" comes and stays, "Raus" is there and goes, "Beides" does both', () => {
    const into = line({ mode: 'in' })
    expect(at(into, 'a', 0).alpha).toBe(0)
    expect(at(into, 'a', 4999)).toEqual(SHOWN)
    const out = line({ mode: 'out' })
    expect(at(out, 'a', 0)).toEqual(SHOWN)
    expect(at(out, 'a', 4500).dx).toBeGreaterThan(0)
    expect(at(out, 'a', 5000)).toEqual(GONE)
    const both = line({ mode: 'both' })
    expect(at(both, 'a', 500).dx).toBeLessThan(0)
    expect(at(both, 'a', 2500)).toEqual(SHOWN)
    expect(at(both, 'a', 4600).dx).toBeGreaterThan(0)
  })

  it('it goes out the way it came, or back with "am Ende umkehren"', () => {
    const on = at(line({ mode: 'both', direction: 'right' }), 'a', 4500).dx
    const back = at(line({ mode: 'both', direction: 'right', reverse: true }), 'a', 4500).dx
    // Coming in from the left it moves right; going on it leaves to the right, turned back to the left.
    expect(at(line({ mode: 'both', direction: 'right' }), 'a', 100).dx).toBeLessThan(0)
    expect(on).toBeGreaterThan(0)
    expect(back).toBeLessThan(0)
  })

  it('four directions for moving styles', () => {
    const dx = (direction: string) => at(line({ direction }), 'a', 100)
    expect(dx('left').dx).toBeGreaterThan(0)
    expect(dx('right').dx).toBeLessThan(0)
    expect(dx('up').dy).toBeGreaterThan(0)
    expect(dx('down').dy).toBeLessThan(0)
  })

  it('new styles: pop overshoots, wipe uncovers, blur sharpens, stamp lands from bigger', () => {
    const look = (kind: string, t: number) => at(timeline(page([box('a', { animation: { kind, speed: 'custom', seconds: 1 } })])), 'a', t)
    expect(Math.max(...[500, 600, 700, 800].map((t) => look('pop', t).scale))).toBeGreaterThan(1)
    expect(look('wipe', 500).wipe).toMatchObject({ direction: 'right', fromEnd: false })
    expect(look('blur', 100).blur).toBeGreaterThan(look('blur', 800).blur)
    expect(look('stamp', 100).scale).toBeGreaterThan(1)
    expect(look('float', 100).dy).toBeGreaterThan(0)
  })
})

describe('times and loops', () => {
  it('"ab … s" lets an element come later, "bis … s" takes it away', () => {
    const line = timeline(page([box('a', { animation: { kind: 'fade', speed: 'fast', from: 1, until: 2 } })], { duration: 4 }))
    expect(at(line, 'a', 900)).toEqual(GONE)
    expect(at(line, 'a', 1100).alpha).toBeGreaterThan(0)
    expect(at(line, 'a', 1500)).toEqual(SHOWN)
    expect(at(line, 'a', 2000)).toEqual(GONE)
    // Without a style it simply appears and disappears.
    const plain = timeline(page([box('b', { animation: { kind: 'none', from: 0.5, until: 1 } })]))
    expect(at(plain, 'b', 400)).toEqual(GONE)
    expect(at(plain, 'b', 600)).toEqual(SHOWN)
    expect(at(plain, 'b', 1000)).toEqual(GONE)
  })

  it('loops keep moving with their strength; a page that loops never stands still', () => {
    const loop = (loop: string, strength: string) => timeline(page([box('a', { animation: { kind: 'page', loop, strength } })]))
    const pulse = loop('pulse', 'strong')
    expect(pulse.moving).toBe(true)
    expect(at(pulse, 'a', 400).scale).toBeGreaterThan(1.05)
    expect(Math.abs(at(loop('wiggle', 'weak'), 'a', 225).rotate)).toBeLessThan(Math.abs(at(loop('wiggle', 'strong'), 'a', 225).rotate))
    expect(at(loop('spin', 'strong'), 'a', 500).rotate).toBeCloseTo(90)
    expect(at(loop('blink', 'medium'), 'a', 600).alpha).toBeLessThan(0.5)
    expect(at(loop('zoomIn', 'medium'), 'a', 2999).scale).toBeGreaterThan(at(loop('zoomIn', 'medium'), 'a', 100).scale)
  })

  it('slow zoom and pan move the picture inside a photo, the whole element otherwise', () => {
    const photo = box('p', { type: 'image', image: 'i1', animation: { kind: 'page', loop: 'pan', loopDirection: 'left' } } as Partial<Element>)
    const line = timeline(page([photo, box('s', { animation: { kind: 'page', loop: 'pan' } })]))
    const inside = at(line, 'p', 2900)
    expect(inside.crop!.x).toBeLessThan(0)
    expect(inside.dx).toBe(0)
    expect(at(line, 's', 2900).dx).toBeGreaterThan(0)
  })
})

describe('text in pieces', () => {
  it('letters, words and lines; blanks belong to no letter or word', () => {
    const words = text('t', 'Hallo schöne Welt 👋')
    expect(pieceCount(words, 'letter')).toBe(16)
    expect(pieceCount(words, 'word')).toBe(4)
    expect(pieceCount(words, 'line')).toBeGreaterThanOrEqual(1)
    const map = pieceMap(words, 'word')
    expect(map.of.slice(0, 7)).toEqual([0, 0, 0, 0, 0, -1, 1])
    const masked = maskedText(words, map, (piece) => piece === 1)
    const runs = (masked.paragraphs as { runs: { text: string; color?: string }[] }[])[0].runs
    expect(runs.map((run) => run.text).join('')).toBe('Hallo schöne Welt 👋')
    expect(runs.find((run) => run.text.includes('schöne'))!.color).not.toBe('#00000000')
  })

  it('the pieces come one after another, a word style by words', () => {
    const line = timeline(page([text('t', 'eins zwei drei', { animation: { kind: 'ascend', unit: 'word', speed: 'normal' } })]))
    const item = line.items.get('t')!
    expect(item.pieces).toBe(3)
    const pieces = at(line, 't', item.stagger + 1).pieces!
    expect(pieces.part(0)).toBeGreaterThan(pieces.part(1))
    expect(pieces.part(2)).toBe(0)
    expect(at(line, 't', item.inLength + 1)).toEqual(SHOWN)
  })
})

describe('transitions with a direction', () => {
  it('circle opens from the middle, line wipes along its direction', () => {
    expect(transitionAt('circle', 0.5).to.clip).toMatchObject({ kind: 'circle' })
    expect(transitionAt('line', 0.5, false, 'up').to.clip).toMatchObject({ kind: 'line', direction: 'up' })
    expect(transitionAt('push', 0.5, false, 'down').from.dy).toBeGreaterThan(0)
  })
})

describe('"Ein Stil für alles"', () => {
  const doc: DesignDocument = {
    schema: 1,
    format: { key: 'post', width: 1000, height: 1000, unit: 'px' },
    pages: [
      page([
        { ...text('h', 'Großer Titel'), style: { size: 80 } },
        text('small', 'klein'),
        box('photo', { type: 'image', width: 800, height: 600 } as Partial<Element>),
        box('dot', { width: 40, height: 40, animation: { click: true, order: 2 } }),
        { ...text('credit', 'Foto: Jemand'), style: { size: 90 }, creditLine: true } as Element,
      ]),
    ],
  }

  it('headings get a text style, large photos a motion with a loop, small things a loop; clicks stay', () => {
    const styled = withOneStyle(doc, 'lively', SIZE).pages[0]
    const anim = (id: string) => styled.elements.find((element) => element.id === id)!.animation as Record<string, unknown> | undefined
    expect(styled.animation).toMatchObject({ kind: 'pop' })
    expect(styled.transition).toMatchObject({ kind: 'push' })
    expect(anim('h')).toMatchObject({ kind: 'jump' })
    expect(anim('small')).toBeUndefined()
    expect(anim('photo')).toMatchObject({ kind: 'zoom', loop: 'zoomIn' })
    expect(anim('dot')).toMatchObject({ loop: 'pulse', click: true, order: 2 })
    expect(anim('credit')).toBeUndefined()
  })

  it('"Alle entfernen" takes every animation and transition, but keeps clicks', () => {
    const plain = withOneStyle(withOneStyle(doc, 'playful', SIZE), null, SIZE).pages[0]
    expect(plain.animation).toBeUndefined()
    expect(plain.transition).toBeUndefined()
    expect(plain.elements.find((element) => element.id === 'h')!.animation).toBeUndefined()
    expect(plain.elements.find((element) => element.id === 'dot')!.animation).toEqual({ click: true, order: 2 })
  })
})

describe('frames of the moving downloads', () => {
  it('videos are 30 and GIFs 15 frames a second, as long as the show', () => {
    expect(frameCount(4000, 30)).toBe(120)
    expect(frameCount(4000, 15)).toBe(60)
    expect(frameCount(10, 30)).toBe(1)
    const delays = gifDelays(15, 15)
    // Hundredths alternate (70, 60, 70 …), in ms; one second of frames lasts one second.
    expect(new Set(delays)).toEqual(new Set([60, 70]))
    expect(delays.reduce((sum, one) => sum + one, 0)).toBe(1000)
    expect(gifDelays(60, 15).reduce((sum, one) => sum + one, 0)).toBe(4000)
  })

  it('video sizes: the short side is the quality, even numbers, the long side at most 4096', () => {
    expect(videoSize({ width: 1080, height: 1080 }, 720)).toEqual({ width: 720, height: 720 })
    expect(videoSize({ width: 1920, height: 1080 }, 1080)).toEqual({ width: 1920, height: 1080 })
    expect(videoSize({ width: 1080, height: 1920 }, 720)).toEqual({ width: 720, height: 1280 })
    const odd = videoSize({ width: 1000, height: 333 }, 720)
    expect(odd.width % 2 + (odd.height % 2)).toBe(0)
    const banner = videoSize({ width: 1500, height: 100 }, 1080)
    expect(banner.width).toBeLessThanOrEqual(4096)
  })

  it('GIF sizes: the page in pixels, long side at most 1080, times 50, 75 or 100 %', () => {
    const post = { key: 'post', width: 1080, height: 1350, unit: 'px' as const }
    expect(gifSize(post, { width: 1080, height: 1350 }, 100)).toEqual({ width: 864, height: 1080 })
    expect(gifSize(post, { width: 1080, height: 1350 }, 50)).toEqual({ width: 432, height: 540 })
    const small = { key: 'x', width: 400, height: 300, unit: 'px' as const }
    expect(gifSize(small, { width: 400, height: 300 }, 75)).toEqual({ width: 300, height: 225 })
  })

  it('the dialog remembers video and GIF choices, older choices come back unchanged', () => {
    localStorage.setItem('nexdesign.download.m1', JSON.stringify({ kind: 'gif', scale: 1, gifScale: 50, gifTransparent: true, quality: 720 }))
    expect(startChoice('m1', 'px')).toEqual({ kind: 'gif', scale: 1, transparent: false, bleed: true, marks: false, quality: 720, gifScale: 50, gifTransparent: true })
    localStorage.setItem('nexdesign.download.m2', JSON.stringify({ kind: 'mp4', gifScale: 33 }))
    expect(startChoice('m2', 'px')).toEqual({ kind: 'mp4', scale: 1, transparent: false, bleed: true, marks: false })
  })
})
