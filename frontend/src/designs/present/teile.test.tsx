// Groups in motion: a group moves as one or, with "Teile nacheinander", part by part.
import { fireEvent } from '@testing-library/dom'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

import '../../i18n'
import type { DesignDocument, Element, Page } from '../model'
import { AnimatePanel } from '../workbench/AnimatePanel'
import { autoClock, elementAnimationOf, GONE, lookAt, partGap, showOf, SHOWN, SPEED_MS, timeline, type Timeline } from './animation'
import { drawAnimated } from './frames'

const drawn: { id: string; alpha: number }[] = []
vi.mock('../render/draw', async (original) => ({
  ...(await original<typeof import('../render/draw')>()),
  drawElement: (ctx: CanvasRenderingContext2D, element: Element) => drawn.push({ id: element.id, alpha: ctx.globalAlpha }),
}))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const SIZE = { width: 1000, height: 1000 }
const box = (id: string, more: Partial<Element> = {}): Element => ({ id, type: 'shape', name: id, x: 0, y: 0, width: 100, height: 50, rotation: 0, opacity: 1, ...more })
const text = (id: string, words: string, more: Partial<Element> = {}): Element => ({ ...box(id, more), type: 'text', paragraphs: [{ runs: [{ text: words }] }], style: { size: 20 } })
const group = (animation: Record<string, unknown> | undefined, children = [box('a'), box('b', { x: 100 }), box('c', { x: 200 })]): Element =>
  ({ ...box('g', { width: 300 }), type: 'group', children, ...(animation ? { animation } : {}) })
const page = (elements: Element[], more: Partial<Page> = {}): Page => ({ id: 'p1', name: '', background: '#ffffff', elements, ...more })
const at = (line: Timeline, id: string, t: number) => lookAt(line, id, t, autoClock(line), SIZE)

describe('a group as one (the default)', () => {
  it('without the checkbox nothing changes: one item for the group, none for its members', () => {
    const line = timeline(page([group({ kind: 'fade' })]))
    expect(elementAnimationOf(group({ kind: 'fade' }))?.parts).toBe(false)
    expect([...line.items.keys()]).toEqual(['g'])
    expect(line.items.get('g')).toMatchObject({ parts: null, outEarly: 0, inLength: SPEED_MS.normal })
    expect(at(line, 'g', SPEED_MS.normal / 2).alpha).toBeGreaterThan(0)
    expect(at(line, 'g', SPEED_MS.normal / 2).alpha).toBeLessThan(1)
  })

  it('"Teile nacheinander" on a group that does not move, or with one member, changes nothing', () => {
    expect(timeline(page([group({ kind: 'none', parts: true })])).items.get('g')?.parts).toBeNull()
    expect(timeline(page([group({ kind: 'fade', parts: true }, [box('a')])])).items.get('g')?.parts).toBeNull()
  })
})

describe('a group part by part', () => {
  const gap = partGap('normal', 1, 3)

  it('each member comes a gap after the one below it; the group lasts until the last is there', () => {
    expect(gap).toBe(Math.round(SPEED_MS.normal * 0.4))
    const line = timeline(page([group({ kind: 'rise', parts: true })]))
    expect(line.items.get('g')?.parts).toEqual(['a', 'b', 'c'])
    expect(['a', 'b', 'c'].map((id) => line.items.get(id)?.delay)).toEqual([0, gap, 2 * gap])
    expect(line.items.get('g')?.inLength).toBe(2 * gap + SPEED_MS.normal)
    expect(line.lengths[0]).toBe(2 * gap + SPEED_MS.normal)
    // Just after the start: the first is coming, the others are not there yet.
    expect(at(line, 'a', 10).alpha).toBeGreaterThan(0)
    expect(at(line, 'b', 10)).toEqual(GONE)
    expect(at(line, 'c', gap + 10)).toEqual(GONE)
    expect(at(line, 'c', 2 * gap + SPEED_MS.normal)).toEqual(SHOWN)
    // The group itself only shows; its members move.
    expect(at(line, 'g', 10)).toMatchObject({ alpha: 1, parts: true })
  })

  it('going out the other way round: the top member leaves first, the bottom one is gone with the group', () => {
    const line = timeline(page([group({ kind: 'fade', mode: 'both', parts: true })], { duration: 5 }))
    expect(['a', 'b', 'c'].map((id) => line.items.get(id)?.outEarly)).toEqual([0, gap, 2 * gap])
    expect(line.items.get('g')?.outLength).toBe(2 * gap + SPEED_MS.normal)
    expect(line.exits).toBe(2 * gap + SPEED_MS.normal)
    const end = 5000
    expect(at(line, 'c', end - 2 * gap)).toEqual(GONE)
    expect(at(line, 'c', end - 2 * gap - 1).alpha).toBeLessThan(0.1)
    expect(at(line, 'a', end - 2 * gap - 1).alpha).toBeGreaterThan(0.9)
    expect(at(line, 'a', end - SPEED_MS.normal - 1).alpha).toBe(1)
    expect(at(line, 'a', end - 10).alpha).toBeLessThan(0.1)
    expect(at(line, 'a', end)).toEqual(GONE)
  })

  it('"Hinaus" only: all members are there from the start and leave one after another', () => {
    const line = timeline(page([group({ kind: 'fade', mode: 'out', parts: true })], { duration: 4 }))
    expect(['a', 'b', 'c'].map((id) => at(line, id, 0))).toEqual([SHOWN, SHOWN, SHOWN])
  })

  it('clicks, "ab … s" and "bis … s" belong to the group as a whole', () => {
    const line = timeline(page([box('x'), group({ kind: 'fade', parts: true, click: true, from: 1, until: 4 })], { duration: 6 }))
    expect(line.steps).toBe(1)
    expect(['a', 'b', 'c'].map((id) => line.items.get(id)?.step)).toEqual([1, 1, 1])
    expect(['a', 'b', 'c'].map((id) => line.items.get(id)?.delay)).toEqual([1000, 1000 + gap, 1000 + 2 * gap])
    expect(['a', 'b', 'c'].map((id) => line.items.get(id)?.until)).toEqual([4000, 4000, 4000])
    // Before the click nothing of the group is there.
    const waiting = { starts: [0, Number.POSITIVE_INFINITY], end: Number.POSITIVE_INFINITY, span: 6000 }
    expect(lookAt(line, 'a', 3000, waiting, SIZE)).toEqual(GONE)
    expect(lookAt(line, 'g', 3000, waiting, SIZE)).toEqual(GONE)
  })

  it('a text among the members goes word by word with a text style; the other members fade', () => {
    const members = [box('a'), text('t', 'eins zwei drei vier'), box('c')]
    const line = timeline(page([group({ kind: 'ascend', unit: 'word', parts: true }, members)]))
    expect(line.items.get('t')).toMatchObject({ motion: 'ascend', unit: 'word', pieces: 4 })
    expect(line.items.get('a')).toMatchObject({ motion: 'fade', pieces: 0 })
    const look = at(line, 't', gap + 50)
    expect(look.pieces?.unit).toBe('word')
    expect(look.pieces?.part(3)).toBe(0)
  })

  it('less motion: the group fades in as one', () => {
    const line = timeline(page([group({ kind: 'rise', parts: true })]), true)
    expect(line.items.get('g')?.parts).toBeNull()
    expect(line.items.has('a')).toBe(false)
  })

  it('the stagger stays within 4 s for big groups and follows the tempo', () => {
    expect(partGap('normal', 1, 41)).toBe(100)
    expect(partGap('slow', 1, 3)).toBeGreaterThan(partGap('fast', 1, 3))
    expect(partGap('custom', 2, 3)).toBe(800)
    expect(partGap('normal', 1, 1)).toBe(0)
  })

  it('the whole show and the hidden members: hidden ones stay out', () => {
    const members = [box('a'), box('b', { hidden: true }), box('c')]
    const show = showOf([page([group({ kind: 'fade', parts: true }, members)])])
    expect(show.lines[0].items.get('g')?.parts).toEqual(['a', 'c'])
    expect(show.lines[0].items.get('c')?.delay).toBe(partGap('normal', 1, 2))
  })
})

describe('drawing a group part by part', () => {
  it('draws each member in its own look (playing, presenting, MP4 and GIF all draw like this)', () => {
    const line = timeline(page([group({ kind: 'fade', parts: true })]))
    const ctx = document.createElement('canvas').getContext('2d') ?? fakeContext()
    drawn.length = 0
    const one = page([group({ kind: 'fade', parts: true })])
    drawAnimated(ctx, one, SIZE, { quality: 'display', editing: false, background: false }, (id) => at(line, id, partGap('normal', 1, 3) + 10))
    // "c" has not begun yet, "b" just began, "a" is on its way.
    expect(drawn.map((one) => one.id)).toEqual(['a', 'b'])
    expect(drawn[0].alpha).toBeGreaterThan(drawn[1].alpha)
  })

  it('as one: the whole group in one look', () => {
    drawn.length = 0
    const ctx = fakeContext()
    drawAnimated(ctx, page([group({ kind: 'fade' })]), SIZE, { quality: 'display', editing: false, background: false }, () => ({ ...SHOWN, alpha: 0.5 }))
    expect(drawn.map((one) => one.id)).toEqual(['g'])
  })
})

/** Enough of a 2D context for ``drawAnimated``: jsdom has none. */
function fakeContext(): CanvasRenderingContext2D {
  let alpha = 1
  const kept: number[] = []
  return {
    get globalAlpha() {
      return alpha
    },
    set globalAlpha(value: number) {
      alpha = value
    },
    save: () => kept.push(alpha),
    restore: () => {
      alpha = kept.pop() ?? 1
    },
    translate: () => {},
    rotate: () => {},
    scale: () => {},
    getTransform: () => ({ a: 1, b: 0 }),
  } as unknown as CanvasRenderingContext2D
}

describe('the checkbox "Teile nacheinander"', () => {
  let cleanup: (() => void) | null = null
  afterEach(() => {
    cleanup?.()
    cleanup = null
  })

  const panel = (element: Element) => {
    const changes: (Record<string, unknown> | undefined)[] = []
    const one = page([element])
    const doc: DesignDocument = { schema: 1, format: { key: 'instagram-post', width: 1080, height: 1080, unit: 'px' }, pages: [one] }
    const root = document.createElement('div')
    document.body.append(root)
    const react = createRoot(root)
    act(() =>
      react.render(<AnimatePanel doc={doc} page={one} size={SIZE} element={element} onPage={() => {}} onElement={(next) => changes.push(next)} onDoc={() => {}} onClose={() => {}} />),
    )
    cleanup = () => {
      act(() => react.unmount())
      root.remove()
    }
    return { root, changes }
  }

  it('shows for a moving group, unchecked, and stores parts: true', () => {
    const { root, changes } = panel(group({ kind: 'fade' }))
    const check = root.querySelector('[data-testid="anim-parts"]') as HTMLElement
    expect(check).not.toBeNull()
    expect(root.textContent).toContain('The group moves as a whole.')
    act(() => fireEvent.click(check))
    expect(changes.at(-1)).toMatchObject({ kind: 'fade', parts: true })
  })

  it('is not there for other elements or for a group that does not move', () => {
    expect(panel(box('x', { animation: { kind: 'fade' } })).root.querySelector('[data-testid="anim-parts"]')).toBeNull()
    cleanup?.()
    expect(panel(group({ kind: 'none' })).root.querySelector('[data-testid="anim-parts"]')).toBeNull()
  })

  it('with a text among the members the text styles come; unchecking a text style makes it fade', () => {
    const { root, changes } = panel(group({ kind: 'typewriter', parts: true }, [box('a'), text('t', 'Hallo Welt')]))
    expect(root.querySelector('[data-testid="anim-text-typewriter"]')).not.toBeNull()
    expect(root.querySelector('[data-testid="anim-element-unit"]') ?? root.querySelector('[data-testid^="anim-element-unit"]')).not.toBeNull()
    act(() => fireEvent.click(root.querySelector('[data-testid="anim-parts"]') as HTMLElement))
    expect(changes.at(-1)).toMatchObject({ kind: 'fade' })
    expect(changes.at(-1)?.parts).toBeUndefined()
  })
})
