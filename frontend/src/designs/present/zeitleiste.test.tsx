// The timeline with handles in "Animieren" and the transition "Gleiten".
import { fireEvent } from '@testing-library/dom'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

import '../../i18n'
import { copyPage, type Element, type Page } from '../model'
import { duplicatePage } from '../workbench/ops'
import { barKey, barValues } from '../workbench/barTimes'
import { TimeBar } from '../workbench/TimeBar'
import { autoClock, lookAt, momentAt, SHOWN, showOf, timeline, transitionAt } from './animation'
import { drawGlide } from './frames'
import { glided, glidePairs, glidingPages, mixColor } from './glide'

const drawn: { id: string; x: number; alpha: number }[] = []
vi.mock('../render/draw', async (original) => ({
  ...(await original<typeof import('../render/draw')>()),
  drawElement: (ctx: CanvasRenderingContext2D, element: Element) => drawn.push({ id: element.id, x: element.x, alpha: ctx.globalAlpha }),
}))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const box = (id: string, more: Partial<Element> = {}): Element => ({ id, type: 'shape', name: id, x: 0, y: 0, width: 100, height: 50, rotation: 0, opacity: 1, ...more })
const text = (id: string, words: string, more: Partial<Element> = {}): Element => ({ ...box(id, more), type: 'text', paragraphs: [{ runs: [{ text: words }] }], style: { size: 20 } })
const page = (elements: Element[], more: Partial<Page> = {}): Page => ({ id: 'p1', name: '', background: '#ffffff', elements, ...more })

describe('timeline numbers', () => {
  it('snaps to tenths; a start at 0 and an end at the page end store nothing', () => {
    expect(barValues(0, 5, 5)).toEqual({ from: null, until: null })
    expect(barValues(1.04, 3.26, 5)).toEqual({ from: 1, until: 3.3 })
    // The end never comes before the start, nor beyond the page.
    expect(barValues(2, 1, 5)).toEqual({ from: 2, until: 2.1 })
    expect(barValues(7, 9, 5)).toEqual({ from: 4.9, until: null })
    expect(barValues(0.1 + 0.2, 4.9, 5)).toEqual({ from: 0.3, until: 4.9 })
  })

  it('arrow keys move by 0.1 s, with Shift by a second, Home and End to the edges, inside the limits', () => {
    expect(barKey('ArrowRight', false, 1, 0, 4)).toBe(1.1)
    expect(barKey('ArrowLeft', true, 1, 0, 4)).toBe(0)
    expect(barKey('ArrowUp', true, 3.5, 0, 4)).toBe(4)
    expect(barKey('End', false, 1, 0, 4)).toBe(4)
    expect(barKey('Home', false, 1, 0.5, 4)).toBe(0.5)
    expect(barKey('PageUp', false, 1, 0, 4)).toBe(2)
    expect(barKey('a', false, 1, 0, 4)).toBeNull()
  })
})

describe('timeline handles', () => {
  let cleanup: (() => void) | null = null
  afterEach(() => {
    cleanup?.()
    cleanup = null
  })
  const show = (props: Parameters<typeof TimeBar>[0]) => {
    const root = document.createElement('div')
    document.body.append(root)
    const react = createRoot(root)
    act(() => react.render(<TimeBar {...props} />))
    cleanup = () => {
      act(() => react.unmount())
      root.remove()
    }
    return root
  }

  it('are sliders with their values; the keyboard moves them like the number fields', () => {
    const onChange = vi.fn()
    const root = show({ duration: 5, from: 1, until: null, inSeconds: 0.6, outSeconds: 0, onChange })
    const start = root.querySelector<HTMLElement>('[data-testid="anim-bar-start"]')!
    const end = root.querySelector<HTMLElement>('[data-testid="anim-bar-end"]')!
    expect(start.getAttribute('role')).toBe('slider')
    expect(start.getAttribute('aria-valuenow')).toBe('1')
    expect(end.getAttribute('aria-valuenow')).toBe('5')
    expect(start.style.left).toBe('20%')
    // The workbench's arrow keys (moving the element) do not get the key as well.
    const workbench = vi.fn()
    window.addEventListener('keydown', workbench)
    act(() => {
      fireEvent.keyDown(start, { key: 'ArrowRight' })
    })
    window.removeEventListener('keydown', workbench)
    expect(workbench).not.toHaveBeenCalled()
    expect(onChange).toHaveBeenLastCalledWith({ from: 1.1, until: null })
    act(() => {
      fireEvent.keyDown(end, { key: 'ArrowLeft', shiftKey: true })
    })
    expect(onChange).toHaveBeenLastCalledWith({ from: 1, until: 4 })
    act(() => {
      fireEvent.keyDown(start, { key: 'Home' })
    })
    expect(onChange).toHaveBeenLastCalledWith({ from: null, until: null })
  })

  it('a handle dragged along the bar stores its place once, when it is let go', () => {
    const onChange = vi.fn()
    const root = show({ duration: 10, from: null, until: null, inSeconds: 0, outSeconds: 0, onChange })
    const bar = root.querySelector<HTMLElement>('[data-testid="anim-bar"] > div')!
    bar.getBoundingClientRect = () => ({ left: 0, width: 200, top: 0, height: 24, right: 200, bottom: 24, x: 0, y: 0, toJSON: () => null })
    const start = root.querySelector<HTMLElement>('[data-testid="anim-bar-start"]')!
    act(() => {
      fireEvent.pointerDown(start, { clientX: 0, pointerId: 1 })
    })
    act(() => {
      fireEvent.pointerMove(start, { clientX: 51, pointerId: 1 })
    })
    expect(onChange).not.toHaveBeenCalled()
    expect(root.querySelector('[data-testid="anim-bar-times"]')!.textContent).toMatch(/2[.,]6/)
    act(() => {
      fireEvent.pointerUp(start, { clientX: 51, pointerId: 1 })
    })
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenLastCalledWith({ from: 2.6, until: null })
  })

  it('a handle taken beside its middle does not jump: it moves as far as the pointer', () => {
    const onChange = vi.fn()
    const root = show({ duration: 10, from: 2, until: null, inSeconds: 0, outSeconds: 0, onChange })
    const bar = root.querySelector<HTMLElement>('[data-testid="anim-bar"] > div')!
    bar.getBoundingClientRect = () => ({ left: 0, width: 200, top: 0, height: 24, right: 200, bottom: 24, x: 0, y: 0, toJSON: () => null })
    const start = root.querySelector<HTMLElement>('[data-testid="anim-bar-start"]')!
    // The handle's middle is at 40 px (2 s); it is taken 8 px to the right of it and moved by 2 px (0.1 s).
    act(() => {
      fireEvent.pointerDown(start, { clientX: 48, pointerId: 1 })
    })
    act(() => {
      fireEvent.pointerMove(start, { clientX: 50, pointerId: 1 })
    })
    act(() => {
      fireEvent.pointerUp(start, { clientX: 50, pointerId: 1 })
    })
    expect(onChange).toHaveBeenLastCalledWith({ from: 2.1, until: null })
  })
})

describe('"Gleiten"', () => {
  it('finds partners by id, by the element a copy came from, else by kind and content, each once', () => {
    const before = [box('a'), text('t', 'Hallo'), box('pic', { type: 'image', image: 'i1' }), box('other', { shape: 'ellipse' })]
    const after = [box('a'), text('t2', 'Hallo'), box('pic2', { type: 'image', image: 'i1' }), box('copy', { twin: 'other' }), text('new', 'Neu'), box('pic3', { type: 'image', image: 'i1' })]
    const pairs = glidePairs(before, after)
    expect(Object.fromEntries([...pairs].map(([id, partner]) => [id, partner.id]))).toEqual({ a: 'a', t2: 't', pic2: 'pic', copy: 'other' })
    // Another kind with the same id is no partner.
    expect(glidePairs([box('x')], [text('x', 'x')]).size).toBe(0)
  })

  it('a duplicated page remembers what it was copied from, also over a copy of the copy', () => {
    const first = page([box('a'), text('t', 'Titel')])
    const second = copyPage(first)
    const third = copyPage(second)
    expect(second.elements.map((element) => element.twin)).toEqual(['a', 't'])
    expect(third.elements.map((element) => element.twin)).toEqual(['a', 't'])
    expect(glidePairs(second.elements, third.elements).size).toBe(2)
    const doc = { schema: 1, format: { key: 'post', width: 1000, height: 1000, unit: 'px' as const }, pages: [first] }
    expect(duplicatePage(doc, 0).doc.pages[1].elements[0].twin).toBe('a')
  })

  it('on its way the element goes from its old place, size, turn and colour to the new ones', () => {
    const from = box('a', { x: 0, y: 0, width: 100, height: 100, rotation: 350, fill: '#000000', opacity: 0.5 })
    const to = box('b', { x: 200, y: 100, width: 300, height: 50, rotation: 10, fill: '#ffffff', opacity: 1 })
    const half = glided(from, to, 0.5)
    expect(half).toMatchObject({ id: 'b', x: 100, y: 50, width: 200, height: 75, opacity: 0.75, fill: '#808080' })
    // The short way round: from 350° over 0° to 10°.
    expect(half.rotation).toBeCloseTo(0)
    expect(glided(from, to, 1)).toMatchObject({ x: 200, fill: '#ffffff', rotation: 10 })
    const big = glided({ ...text('t', 'x'), style: { size: 20, color: '#ff0000' } }, { ...text('t', 'x'), style: { size: 60, color: '#0000ff' } }, 0.5)
    expect(big.style).toMatchObject({ size: 40, color: '#800080' })
    expect(mixColor('#000000', { kind: 'linear' }, 0.4)).toBe('#000000')
  })

  it('what glides in does not also play its own way in; the rest keeps its animation', () => {
    const before = page([box('a'), box('gone')])
    const after = page([box('a', { animation: { kind: 'slide', click: true } }), text('new', 'Neu', { animation: { kind: 'zoom' } })], { transition: { kind: 'glide' } })
    const [, moved] = glidingPages([before, after], ['none', 'glide'])
    expect(moved.elements[0].animation).toEqual({ kind: 'none', click: true })
    expect(moved.elements[1].animation).toEqual({ kind: 'zoom' })
    const show = showOf([before, after])
    expect(show.lines[1].items.get('a')!.enters).toBe(false)
    expect(show.lines[1].items.get('new')!.enters).toBe(true)
    // Without "Gleiten" nothing changes.
    expect(showOf([before, { ...after, transition: { kind: 'fade' } }]).lines[1].items.get('a')!.motion).toBe('slide')
    // Less motion: it dissolves like "Überblenden", the elements keep their own way in.
    expect(showOf([before, after], true).lines[1].items.get('a')!.motion).toBe('fade')
    expect(transitionAt('glide', 0.5, false).to.alpha).toBeGreaterThan(0)
  })

  it('plays in the show like every transition, also in videos', () => {
    const show = showOf([page([box('a')], { duration: 3 }), page([box('a', { x: 500 })], { duration: 3, transition: { kind: 'glide', speed: 'slow' } })])
    const during = momentAt(show, 3300)
    expect(during.before).toMatchObject({ index: 0, transition: { kind: 'glide' } })
    const line = show.lines[1]
    expect(lookAt(line, 'a', 300, autoClock(line), { width: 1000, height: 1000 })).toEqual(SHOWN)
    expect(timeline(page([box('a')])).items.get('a')!.enters).toBe(false)
  })
})

describe('"Gleiten" drawn', () => {
  /** A context that does nothing but keep what is set on it. */
  const fakeContext = () =>
    new Proxy({ globalAlpha: 1, filter: 'none' } as Record<string | symbol, unknown>, {
      get: (target, key) => (key in target ? target[key] : () => undefined),
      set: (target, key, value) => {
        target[key] = value
        return true
      },
    }) as unknown as CanvasRenderingContext2D

  it('the partner glides, the rest dissolves; a partner not there yet lets the one before dissolve', () => {
    const size = { width: 1000, height: 1000 }
    const before = page([box('dot', { x: 0 }), box('old', { type: 'line' })])
    const after = page(
      [box('dot2', { twin: 'dot', x: 500 }), box('late', { twin: 'old', type: 'line', x: 800, animation: { kind: 'none', from: 1 } })],
      { transition: { kind: 'glide' } },
    )
    const show = showOf([before, after])
    const line = show.lines[1]
    drawn.length = 0
    drawGlide(
      fakeContext(),
      { page: before, elements: before.elements, look: () => SHOWN },
      { page: after, elements: after.elements, look: (id) => lookAt(line, id, 300, autoClock(line), size) },
      1,
      size,
      { quality: 'display', editing: false, background: false },
    )
    // At the end the line before is gone, the late one is not there yet, the circle stands in its new place.
    expect(drawn).toEqual([{ id: 'dot2', x: 500, alpha: 1 }])
    drawn.length = 0
    drawGlide(
      fakeContext(),
      { page: before, elements: before.elements, look: () => SHOWN },
      { page: after, elements: after.elements, look: (id) => lookAt(line, id, 300, autoClock(line), size) },
      0.5,
      size,
      { quality: 'display', editing: false, background: false },
    )
    // On its way the circle stands between both places; the line before is fading, the late one not there yet.
    expect(drawn.map((one) => one.id)).toEqual(['old', 'dot2'])
    expect(drawn[1].x).toBeGreaterThan(250)
    expect(drawn[1].x).toBeLessThan(500)
    expect(drawn[0].alpha).toBeGreaterThan(0)
    expect(drawn[0].alpha).toBeLessThan(1)
  })
})
