import { afterEach, describe, expect, it } from 'vitest'
import type { Element } from '../model'
import { drawElement } from '../render/draw'
import { dragImage, draggedImage, withDropped } from './dragged'

class FakePath {
  rect() {}
  addPath() {}
}

function recorder() {
  const fills: string[] = []
  const texts: string[] = []
  const gradient = { addColorStop: () => undefined }
  const ctx = new Proxy(
    {
      fill: () => fills.push(String(ctx.fillStyle)),
      fillRect: () => fills.push(String(ctx.fillStyle)),
      fillText: (text: string) => texts.push(text),
      createLinearGradient: () => gradient,
    } as Record<string, unknown>,
    {
      get: (target, key) => (key in target ? target[key as string] : () => undefined),
      set: (target, key, value) => ((target[key as string] = value), true),
    },
  ) as unknown as CanvasRenderingContext2D & { fillStyle: unknown }
  return { ctx, fills, texts }
}

const frame: Element = { id: 'f', type: 'frame', shape: 'rect', x: 0, y: 0, width: 300, height: 200, rotation: 0, name: '', opacity: 1 }

describe('empty picture frames', () => {
  const before = globalThis.Path2D
  afterEach(() => {
    globalThis.Path2D = before
  })

  it('show the sample picture on the workbench, without a hint text', () => {
    globalThis.Path2D = FakePath as unknown as typeof Path2D
    const { ctx, fills, texts } = recorder()
    drawElement(ctx, frame, { quality: 'display', editing: true })
    expect(fills).toEqual(expect.arrayContaining(['#ffd166', '#86c97e', '#3f9a5a']))
    expect(texts).toEqual([])
  })

  it('stay empty in an export', () => {
    globalThis.Path2D = FakePath as unknown as typeof Path2D
    const { ctx, fills } = recorder()
    drawElement(ctx, frame, { quality: 'full', editing: false })
    expect(fills).toEqual([])
  })
})

describe('an image dragged over a frame', () => {
  afterEach(() => dragImage(null))

  it('is known while it is dragged and forgotten after', () => {
    dragImage({ image: 'img1', pixels: [400, 400] })
    expect(draggedImage()).toEqual({ image: 'img1', pixels: [400, 400] })
    dragImage(null)
    expect(draggedImage()).toBeNull()
  })

  it('shows inside the frame, also inside a group, cut to cover it, and nothing else changes', () => {
    const other: Element = { id: 'o', type: 'text', x: 0, y: 0, width: 10, height: 10, rotation: 0, name: '', opacity: 1 }
    const old: Element = { ...frame, image: 'old', erase: [{ mode: 'erase' }] }
    const group: Element = { id: 'g', type: 'group', x: 0, y: 0, width: 300, height: 200, rotation: 0, name: '', opacity: 1, children: [old] }
    const shown = withDropped([other, group], 'f', { image: 'picture:https://example.org/a.jpg', pixels: [400, 400] })
    expect(shown[0]).toBe(other)
    const inside = shown[1].children![0]
    expect(inside.image).toBe('picture:https://example.org/a.jpg')
    expect(inside.pixels).toEqual([400, 400])
    // A square image in a 3:2 frame: full width, the middle two thirds of its height.
    const crop = inside.crop as { x: number; y: number; w: number; h: number }
    expect([crop.x, crop.y, crop.w, crop.h].map((n) => Math.round(n * 1000) / 1000)).toEqual([0, 0.167, 1, 0.667])
    expect(inside.erase).toBeUndefined()
    expect(group.children![0].image).toBe('old')
  })
})
