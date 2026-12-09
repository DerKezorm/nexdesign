/**
 * The side part "Elemente" with a section that registers itself: wide tiles take two places of a row, a group's
 * credit stands under it, and a tile hands its gallery choice to the workbench.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import i18n from '../../../i18n'
import { ShapesSide } from '../ElementsSide'
import { registerSection, type GalleryItem } from '../gallery'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const item = (id: string): GalleryItem => ({ id: `probe/${id}`, name: { de: `Probe ${id}`, en: `Probe ${id}` }, words: ['probe'], picture: () => <svg /> })

registerSection(
  {
    id: 'probe',
    name: { de: 'Probe', en: 'Probe' },
    groups: () => [
      { id: 'probe-waves', name: { de: 'Wellen', en: 'Waves' }, items: ['w1', 'w2', 'w3', 'w4', 'w5'].map(item), wide: true, credit: { de: 'Wellen, eigene Zeichnung', en: 'Waves, own drawing' } },
      { id: 'probe-dots', name: { de: 'Punkte', en: 'Dots' }, items: ['d1', 'd2', 'd3'].map(item) },
    ],
  },
  5,
)

let root: Root
let host: HTMLDivElement
const pick = vi.fn()
const all = (selector: string) => Array.from(host.querySelectorAll<HTMLElement>(selector))
const click = async (testId: string) => act(async () => host.querySelector<HTMLElement>(`[data-testid="${testId}"]`)!.click())

beforeEach(async () => {
  await i18n.changeLanguage('de')
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))))
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root.render(<ShapesSide onPick={pick} look="smooth" onLook={() => undefined} />))
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
  pick.mockReset()
})

describe('a section of its own in "Elemente"', () => {
  it('shows two wide tiles in the row of the overview, each across two places', () => {
    const row = all('[data-testid="elements-probe"] [data-testid^="probe-"]')
    expect(row.map((tile) => tile.dataset.testid)).toEqual(['probe-w1', 'probe-w2'])
    expect(row.every((tile) => tile.className.includes('col-span-2'))).toBe(true)
  })

  it('shows a group with its credit, wide tiles two in a row and the rest behind "Alle anzeigen"', async () => {
    await click('elements-all-probe')
    expect(all('[data-testid="elements-group-probe-waves"] [data-testid^="probe-w"]')).toHaveLength(2)
    expect(host.querySelector('[data-testid="elements-credit-probe-waves"]')?.textContent).toBe('Wellen, eigene Zeichnung')
    expect(all('[data-testid="elements-group-probe-dots"] [data-testid^="probe-d"]')).toHaveLength(3)
    expect(host.querySelector('[data-testid="elements-group-all-probe-dots"]')).toBeNull()
    expect(host.querySelector('[data-testid="elements-credit-probe-dots"]')).toBeNull()

    await click('elements-group-all-probe-waves')
    expect(all('[data-testid^="probe-w"]')).toHaveLength(5)
    expect(host.querySelector('[data-testid="elements-credit-probe-waves"]')).not.toBeNull()
  })

  it('hands the gallery choice of a tile to the workbench', async () => {
    await click('probe-w2')
    expect(pick).toHaveBeenCalledWith({ kind: 'gallery', id: 'probe/w2' })
  })
})
