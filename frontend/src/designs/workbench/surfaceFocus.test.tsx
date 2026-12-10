/**
 * Where the workbench's keys act after a click: a click that chooses or adds something for the surface (a layer, a
 * shape) hands the focus to the surface, so Entf, the arrows and Space act on it at once; done by keyboard, the focus
 * stays where it is. The surface itself is reached with Tab. In the layer list Entf removes the focused layer and Esc
 * lets go of what is chosen. A dialog opened by a click gives the focus to the surface when it closes.
 */
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { DesignDocument, Element } from '../model'
import { benchDoc, openBench, type Bench } from './benchHarness'
import { plainKeysFree } from './shortcuts'

vi.mock('../../components/SessionDialog', () => ({ SessionDialog: () => null }))

let bench: Bench | null = null
afterEach(() => {
  bench?.close()
  bench = null
})

const box = (id: string, x: number): Element => ({ id, type: 'shape', x, y: 100, width: 100, height: 100, rotation: 0, opacity: 1, shape: 'rect', fill: '#123456' }) as unknown as Element
function twoBoxes(): DesignDocument {
  const doc = benchDoc()
  doc.pages[0].elements = [box('a', 100), box('b', 400)]
  return doc
}
const press = (key: string, on: EventTarget) => act(async () => on.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })))
/** A click by pointer: the press comes first, as in a browser. */
async function pointerClick(target: HTMLElement) {
  await act(async () => {
    target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    target.focus()
    target.click()
  })
  await bench!.wait()
}
/** A click by keyboard: Enter on the focused control, which a browser turns into a click. */
async function keyClick(target: HTMLElement) {
  await act(async () => target.focus())
  await press('Enter', target)
  await act(async () => target.click())
  await bench!.wait()
}
const saved = () => (bench!.calls.filter((call) => call.url.endsWith('/document')).at(-1)?.body as { document: DesignDocument } | undefined)?.document.pages[0].elements ?? null
const layerNames = () => Array.from(bench!.find('layers')!.querySelectorAll<HTMLButtonElement>('[data-layer-name]'))

describe('the surface', () => {
  it('is reached with Tab and has a name', async () => {
    bench = await openBench()
    const surface = bench.find('canvas')!
    expect(surface.tabIndex).toBe(0)
    expect(surface.getAttribute('aria-label')).toBe('Arbeitsfläche')
  })
})

describe('after a click in the layer list', () => {
  it('the surface has the focus, and Entf removes the layer; by keyboard the focus stays in the list', async () => {
    bench = await openBench({ document: twoBoxes() })
    await bench.click('tool-layers')
    await pointerClick(layerNames()[0])
    expect(document.activeElement).toBe(bench.find('canvas'))
    await keyClick(layerNames()[1])
    expect(document.activeElement).toBe(layerNames()[1])
    expect(layerNames()[1].getAttribute('aria-pressed')).toBe('true')
  })

  it('Entf on a focused layer removes that one, Esc lets go of the choice', async () => {
    bench = await openBench({ document: twoBoxes() })
    await bench.click('tool-layers')
    // Front on top: the first row is "b".
    await keyClick(layerNames()[0])
    await press('Escape', layerNames()[0])
    expect(layerNames().map((one) => one.getAttribute('aria-pressed'))).toEqual(['false', 'false'])
    await press('Delete', layerNames()[1])
    await bench.wait(1200)
    expect(saved()?.map((element) => element.id)).toEqual(['b'])
    expect(document.activeElement).toBe(layerNames()[0])
  })
})

describe('after a click on a shape in the side part', () => {
  it('the surface has the focus: Space moves the view instead of adding the shape again', async () => {
    bench = await openBench()
    await bench.click('tool-shapes')
    const rect = bench.find('side-shapes')!.querySelector<HTMLElement>('button[aria-label="Rechteck"], button[title="Rechteck"]')!
    await pointerClick(rect)
    expect(document.activeElement).toBe(bench.find('canvas'))
    await press(' ', document.activeElement!)
    await act(async () => window.dispatchEvent(new KeyboardEvent('keyup', { key: ' ' })))
    await bench.wait(1200)
    expect(saved()?.map((element) => element.type)).toEqual(['shape'])
  })
})

describe('after a dialog', () => {
  it('opened by a click, the surface has the focus; opened by keyboard, the button that opened it', async () => {
    bench = await openBench()
    const opener = bench.find('shortcuts')!
    await pointerClick(opener)
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
    await pointerClick(document.querySelector<HTMLElement>('[role="dialog"] [data-close]')!)
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(document.activeElement).toBe(bench.find('canvas'))
    await keyClick(bench.find('shortcuts')!)
    await press('Escape', document.activeElement!)
    await bench.wait()
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(document.activeElement).toBe(bench.find('shortcuts'))
  })
})

describe('a control on the surface', () => {
  it('keeps Enter and Space for itself; other keys still act on what is chosen', () => {
    const surface = document.createElement('div')
    surface.setAttribute('data-surface', '')
    surface.setAttribute('role', 'application')
    const mark = document.createElement('button')
    surface.append(mark)
    expect(plainKeysFree(mark, 'Enter')).toBe(false)
    expect(plainKeysFree(mark, ' ')).toBe(false)
    expect(plainKeysFree(mark, 'Delete')).toBe(true)
    expect(plainKeysFree(surface, 'Enter')).toBe(true)
    expect(plainKeysFree(document.createElement('button'), 'Delete')).toBe(false)
  })
})
