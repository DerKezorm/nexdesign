/**
 * "Auswahl herunterladen" tells what happens like the normal download: while the picture is made, when it fails (with
 * the way on), when the selection is hidden; a second click while one runs does nothing.
 */
import { describe, expect, it, vi } from 'vitest'

import type { Element } from '../model'
import { selectionDownloader, type SelectionState } from './selectionPicture'

const box = (id: string, more: Partial<Element> = {}): Element => ({ id, type: 'shape', name: id, x: 0, y: 0, width: 10, height: 10, rotation: 0, opacity: 1, ...more })

function setUp(make: (elements: Element[]) => Promise<Blob | null>) {
  const said: SelectionState[] = []
  const give = vi.fn(async () => undefined)
  const run = selectionDownloader((state) => said.push(state), make, give)
  return { said, give, run }
}

describe('downloading the selection', () => {
  it('says it is being made and hands the picture over', async () => {
    const picture = new Blob(['png'])
    const { said, give, run } = setUp(async () => picture)
    await run([box('a')], 'Auswahl.png')
    expect(said).toEqual(['making', 'done'])
    expect(give).toHaveBeenCalledWith(picture, 'Auswahl.png', false)
  })

  it('says so when drawing fails or gives nothing', async () => {
    const broken = setUp(async () => {
      throw new Error('canvas')
    })
    await broken.run([box('a')], 'x.png')
    expect(broken.said).toEqual(['making', 'failed'])
    const empty = setUp(async () => null)
    await empty.run([box('a')], 'x.png')
    expect(empty.said).toEqual(['making', 'failed'])
    expect(empty.give).not.toHaveBeenCalled()
  })

  it('says a hidden selection cannot be drawn', async () => {
    const make = vi.fn(async () => new Blob(['png']))
    const { said, run } = setUp(make)
    await run([box('a', { hidden: true })], 'x.png')
    expect(said).toEqual(['hidden'])
    expect(make).not.toHaveBeenCalled()
  })

  it('runs one at a time', async () => {
    let finish: (blob: Blob) => void = () => undefined
    const make = vi.fn(() => new Promise<Blob>((done) => (finish = done)))
    const { said, run } = setUp(make)
    const first = run([box('a')], 'x.png')
    await run([box('a')], 'x.png')
    expect(make).toHaveBeenCalledTimes(1)
    finish(new Blob(['png']))
    await first
    expect(said).toEqual(['making', 'done'])
  })
})
