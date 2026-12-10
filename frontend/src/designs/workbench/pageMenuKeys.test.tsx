/**
 * The menu of a page in the strip opens from the keyboard too (Shift+F10, the menu key), hanging at the tile, and the
 * handles of the timeline are 24 px square to take hold of.
 */
import { fireEvent } from '@testing-library/dom'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import '../../i18n'
import type { Page } from '../model'
import { PageStrip } from './Pages'
import { TimeBar } from './TimeBar'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let box: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
})

afterEach(() => {
  act(() => root.unmount())
  box.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const page = (id: string): Page => ({ id, name: '', background: '#ffffff', elements: [] })
const none = () => undefined

describe('the page strip', () => {
  it('opens a page menu from the keyboard, at the tile', () => {
    const onMenu = vi.fn()
    act(() =>
      root.render(
        <PageStrip pages={[page('a'), page('b')]} index={0} size={{ width: 1080, height: 1080 }} overview={false} grid={false} scale={1} formatText="" onPage={none} onAdd={none} onMenu={onMenu} onOverview={none} onGrid={none} onFit={none} />,
      ),
    )
    const tiles = box.querySelectorAll<HTMLElement>('[data-testid="page-tile"]')
    act(() => void fireEvent.keyDown(tiles[1], { key: 'F10', shiftKey: true }))
    expect(onMenu).toHaveBeenCalledWith(1, tiles[1])
    act(() => void fireEvent.keyDown(tiles[0], { key: 'ContextMenu' }))
    expect(onMenu).toHaveBeenLastCalledWith(0, tiles[0])
    act(() => void fireEvent.keyDown(tiles[0], { key: 'F10' }))
    expect(onMenu).toHaveBeenCalledTimes(2)
  })
})

describe('the timeline handles', () => {
  it('are 24 px square to take hold of', () => {
    act(() => root.render(<TimeBar duration={5} from={1} until={null} inSeconds={0} outSeconds={0} onChange={none} />))
    for (const which of ['start', 'end']) expect(box.querySelector(`[data-testid="anim-bar-${which}"]`)!.className).toMatch(/\bh-6 w-6\b/)
  })
})
