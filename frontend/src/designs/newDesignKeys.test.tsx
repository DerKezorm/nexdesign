/**
 * "Neues Design": a double click or Enter on a format makes the design at once; a single click or the space bar only
 * chooses it.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import i18n from '../i18n'
import { FormatDialog } from './FormatDialog'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let box: HTMLDivElement
let root: Root
let posts: { url: string; body: Record<string, unknown> }[]

function Opened() {
  return <p data-testid="opened">{useParams().id}</p>
}

beforeEach(async () => {
  posts = []
  localStorage.clear()
  await i18n.changeLanguage('de')
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const body = init.body ? JSON.parse(String(init.body)) : {}
    if (init.method === 'POST') posts.push({ url, body })
    return new Response(JSON.stringify({ id: 'new-1', name: 'x' }), { status: 201, headers: { 'Content-Type': 'application/json' } })
  })
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<FormatDialog mode="new" onClose={() => undefined} />} />
          <Route path="/design/:id" element={<Opened />} />
        </Routes>
      </MemoryRouter>,
    ),
  )
})

afterEach(() => {
  act(() => root.unmount())
  box.remove()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

const q = (testId: string) => document.querySelector<HTMLElement>(`[data-testid="${testId}"]`)
const key = (testId: string, name: string) => act(async () => q(testId)!.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true })))
const settle = () => act(async () => await new Promise((done) => setTimeout(done, 0)))

describe('a format in "Neues Design"', () => {
  it('makes the design at once with Enter', async () => {
    await key('format-a4', 'Enter')
    await settle()
    expect(posts.map((post) => post.body.format_key)).toEqual(['a4'])
    expect(q('opened')!.textContent).toBe('new-1')
  })

  it('makes the design at once with a double click', async () => {
    await act(async () => q('format-flyer-a5')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })))
    await settle()
    expect(posts.map((post) => post.body.format_key)).toEqual(['flyer-a5'])
  })

  it('only chooses it with a single click or another key', async () => {
    await act(async () => q('format-a4')!.click())
    await key('format-a4', ' ')
    await settle()
    expect(posts).toEqual([])
    expect(q('format-a4')!.getAttribute('aria-pressed')).toBe('true')
  })
})
