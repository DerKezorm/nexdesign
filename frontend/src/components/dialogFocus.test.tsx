/**
 * The focus stays in a dialog: Tab after the last control goes to the first (the close button too), Shift+Tab back
 * from the first to the last, and a focus that slipped out comes back. A dialog opened over another one keeps it.
 */
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import i18n from '../i18n'
import { Dialog } from './Dialog'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let box: HTMLDivElement
let root: Root

beforeEach(async () => {
  await i18n.changeLanguage('de')
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
})

afterEach(() => {
  act(() => root.unmount())
  box.remove()
  vi.restoreAllMocks()
})

const show = (node: ReactNode) => act(() => root.render(node))
const button = (name: string) => Array.from(document.querySelectorAll('button')).find((one) => one.textContent === name || one.getAttribute('aria-label') === name)!
function tab(shift = false) {
  const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: shift, bubbles: true, cancelable: true })
  ;(document.activeElement ?? document.body).dispatchEvent(event)
}

describe('dialog focus', () => {
  it('goes round inside the dialog', () => {
    show(
      <>
        <button type="button">outside</button>
        <Dialog title="Box" onClose={() => {}}>
          <input aria-label="name" />
          <button type="button">done</button>
        </Dialog>
      </>,
    )
    const close = button(i18n.t('common.close'))
    expect(document.activeElement?.getAttribute('aria-label')).toBe('name')
    button('done').focus()
    tab()
    expect(document.activeElement).toBe(close)
    tab(true)
    expect(document.activeElement).toBe(button('done'))
    button('outside').focus()
    tab()
    expect(document.activeElement).toBe(close)
  })

  it('brings a Tab back that went past a hidden last control', () => {
    show(
      <>
        <Dialog title="Box" onClose={() => {}}>
          <button type="button">done</button>
          <button type="button" style={{ display: 'none' }}>
            hidden
          </button>
        </Dialog>
        <button type="button">after</button>
      </>,
    )
    button('done').focus()
    tab()
    button('after').focus() // where the browser's own Tab goes on
    expect(document.activeElement).toBe(button(i18n.t('common.close')))
  })

  it('goes back from the first to the last control that is shown', () => {
    // The browser knows what is shown; jsdom does not, so it is told here.
    Object.defineProperty(HTMLElement.prototype, 'checkVisibility', { configurable: true, value(this: HTMLElement) { return this.style.display !== 'none' } })
    try {
      show(
        <Dialog title="Box" onClose={() => {}}>
          <button type="button">done</button>
          <button type="button" style={{ display: 'none' }}>
            hidden
          </button>
        </Dialog>,
      )
      button(i18n.t('common.close')).focus()
      tab(true)
      expect(document.activeElement).toBe(button('done'))
    } finally {
      delete (HTMLElement.prototype as { checkVisibility?: unknown }).checkVisibility
    }
  })

  it('leaves the focus to a dialog opened over it', () => {
    const under = (
      <Dialog title="Under" onClose={() => {}}>
        <button type="button">under</button>
      </Dialog>
    )
    show(
      <>
        {under}
        <button type="button">outside</button>
      </>,
    )
    // Opened later, over the first one.
    show(
      <>
        {under}
        <button type="button">outside</button>
        <Dialog title="Over" onClose={() => {}}>
          <button type="button">over</button>
          <button type="button">over too</button>
        </Dialog>
      </>,
    )
    // A focus outside both comes back to the one on top.
    button('outside').focus()
    tab()
    expect(document.querySelector('[aria-label="Over"]')!.contains(document.activeElement)).toBe(true)
    // Not the last one: the browser's own Tab goes on from here, the dialog under it takes nothing.
    button('over').focus()
    tab()
    expect(document.activeElement).toBe(button('over'))
  })

  it('leaves the focus to a dialog of the kit opened over it', () => {
    show(
      <>
        <Dialog title="Under" onClose={() => {}}>
          <button type="button">under</button>
        </Dialog>
        <div role="dialog" aria-modal="true" aria-label="Kit">
          <button type="button">kit</button>
        </div>
      </>,
    )
    button('kit').focus()
    tab()
    expect(document.activeElement).toBe(button('kit'))
  })
})
