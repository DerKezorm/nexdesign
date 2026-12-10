/**
 * Presenting: only the main button turns the page (a right or middle click does nothing), and the presentation is a
 * dialog that takes the focus and gives it back when it ends.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import i18n from '../../i18n'
import type { DesignDocument } from '../model'
import { Present } from '../Present'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let box: HTMLDivElement
let root: Root
let ended: number[]

const page = (id: string) => ({ id, background: '#ffffff', elements: [] })
const doc = { schema: 1, format: { key: 'custom', width: 1080, height: 1080, unit: 'px' }, pages: [page('a'), page('b'), page('c')] } as unknown as DesignDocument

beforeEach(async () => {
  ended = []
  await i18n.changeLanguage('de')
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
})

afterEach(() => {
  act(() => root.unmount())
  box.remove()
  document.body.innerHTML = ''
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const shown = () => document.querySelector('[data-testid="present-page"]')!.getAttribute('data-page')
async function press(button: number) {
  const area = document.querySelector('[data-testid="present"]')!
  await act(async () => {
    area.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button, clientX: 400, clientY: 300, pointerType: 'mouse' }))
    area.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button, clientX: 400, clientY: 300, pointerType: 'mouse' }))
  })
}

describe('presenting', () => {
  it('turns the page with the left button only', async () => {
    await act(async () => root.render(<Present doc={doc} start={0} onEnd={(last) => ended.push(last)} />))
    await press(2)
    await press(1)
    expect(shown()).toBe('0')
    await press(0)
    expect(shown()).toBe('1')
  })

  it('is a dialog with the focus, and gives the focus back when it ends', async () => {
    const before = document.createElement('button')
    document.body.append(before)
    before.focus()
    await act(async () => root.render(<Present doc={doc} start={0} onEnd={(last) => ended.push(last)} />))
    const area = document.querySelector('[data-testid="present"]')!
    expect(area.getAttribute('role')).toBe('dialog')
    expect(area.getAttribute('aria-modal')).toBe('true')
    expect(area.getAttribute('aria-label')).toBe('Präsentieren')
    expect(document.activeElement).toBe(area)
    await act(async () => root.render(<></>))
    expect(document.activeElement).toBe(before)
  })
})
