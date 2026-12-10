/**
 * The focus stays in a dialog: Tab after the last control goes to the first (the close button too), Shift+Tab back
 * from the first to the last, and a focus that slipped out comes back. A dialog opened over another one keeps it.
 */
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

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

  it('leaves the focus to a dialog opened over it', () => {
    show(
      <>
        <Dialog title="Under" onClose={() => {}}>
          <button type="button">under</button>
        </Dialog>
        <Dialog title="Over" onClose={() => {}}>
          <button type="button">over</button>
        </Dialog>
      </>,
    )
    button('over').focus()
    tab()
    expect(document.querySelector('[aria-label="Over"]')!.contains(document.activeElement)).toBe(true)
  })
})
