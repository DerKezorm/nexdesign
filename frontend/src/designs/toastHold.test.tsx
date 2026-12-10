/**
 * The message at the bottom stays while the pointer or the focus is on it, and goes its 10 seconds after they left.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import '../i18n'
import { ToastHost } from './Toast'
import { hideToast, showToast, TOAST_MS } from './toastStore'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let box: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.useFakeTimers()
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
  act(() => root.render(<ToastHost />))
})

afterEach(() => {
  act(() => hideToast())
  act(() => root.unmount())
  box.remove()
  vi.useRealTimers()
})

const toast = () => document.querySelector<HTMLElement>('[data-testid="toast"]')
const later = (ms: number) => act(() => vi.advanceTimersByTime(ms))

describe('the message at the bottom', () => {
  it('stays while the focus is on its button', () => {
    act(() => showToast('Gelöscht', () => {}))
    act(() => toast()!.querySelector('button')!.focus())
    later(TOAST_MS * 3)
    expect(toast()).not.toBeNull()
    act(() => toast()!.querySelector('button')!.blur())
    later(TOAST_MS - 100)
    expect(toast()).not.toBeNull()
    later(200)
    expect(toast()).toBeNull()
  })

  it('stays while the pointer is on it', () => {
    act(() => showToast('Gelöscht', () => {}))
    act(() => toast()!.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })))
    later(TOAST_MS * 2)
    expect(toast()).not.toBeNull()
    act(() => toast()!.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: document.body })))
    later(TOAST_MS + 10)
    expect(toast()).toBeNull()
  })
})
