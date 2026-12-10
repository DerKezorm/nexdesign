/**
 * "Format ändern" with several formats: each tick a copy, made one after another with its own request id and the
 * format in its name; a refused copy does not stop the others, "Abbrechen" stops before the next; the end shows what
 * came of each, the original untouched. With one format ticked the dialog works as before (the copy opens).
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import i18n from '../i18n'
import { FormatDialog } from './FormatDialog'
import { copyRequest, makeCopies, type Target } from './manyFormats'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const target = (id: string): Target => ({ id, title: id, choice: { format_key: id } })

describe('making the copies', () => {
  it('makes one after another, goes on past a refusal and says how far it is', async () => {
    const order: string[] = []
    const progress: number[] = []
    const made = await makeCopies(
      [target('a4'), target('logo'), target('flyer-a5')],
      async (one, index) => {
        order.push(`${one.id}:${index}`)
        if (one.id === 'logo') throw new Error('refused')
        return { id: `copy-${one.id}` }
      },
      { progress: (done) => progress.push(done), describe: (error) => (error as Error).message },
    )
    expect(order).toEqual(['a4:0', 'logo:1', 'flyer-a5:2'])
    expect(progress).toEqual([0, 1, 2, 3])
    expect(made.map((one) => [one.target.id, one.id ?? one.problem])).toEqual([
      ['a4', 'copy-a4'],
      ['logo', 'refused'],
      ['flyer-a5', 'copy-flyer-a5'],
    ])
  })

  it('stops before the next copy once stopped', async () => {
    let stop = false
    const made = await makeCopies([target('a4'), target('logo'), target('flyer-a5')], async (one) => {
      stop = true
      return { id: one.id }
    }, { stopped: () => stop })
    expect(made.map((one) => (one.skipped ? 'skipped' : one.id))).toEqual(['a4', 'skipped', 'skipped'])
  })

  it('gives each copy its own request id', () => {
    expect(copyRequest('abc', 0)).toBe('abc-1')
    expect(copyRequest('abc', 1)).toBe('abc-2')
    expect(copyRequest('a'.repeat(24), 49).length).toBeLessThanOrEqual(64)
  })
})

describe('the dialog "Format ändern"', () => {
  let box: HTMLDivElement
  let root: Root
  let posts: { url: string; body: Record<string, unknown> }[]
  let closed: number

  function Opened() {
    return <p data-testid="opened">{useParams().id}</p>
  }

  beforeEach(async () => {
    posts = []
    closed = 0
    localStorage.clear()
    await i18n.changeLanguage('de')
    vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
      const body = init.body ? JSON.parse(String(init.body)) : {}
      if (init.method === 'POST') posts.push({ url, body })
      if (body.format_key === 'logo') return new Response(JSON.stringify({ detail: { code: 'invalid_format' } }), { status: 422, headers: { 'Content-Type': 'application/json' } })
      return new Response(JSON.stringify({ id: `copy-${body.format_key}`, name: body.name }), { status: 201, headers: { 'Content-Type': 'application/json' } })
    })
    box = document.createElement('div')
    document.body.append(box)
    root = createRoot(box)
    await act(async () =>
      root.render(
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/" element={<FormatDialog mode="reformat" source={{ id: 'src', name: 'Sommerfest' }} current={{ key: 'instagram-post', width: 1080, height: 1080, unit: 'px' }} onInDesign={async () => undefined} onClose={() => closed++} />} />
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

  const q = <T extends HTMLElement = HTMLElement>(testId: string) => document.querySelector<T>(`[data-testid="${testId}"]`)
  const click = (testId: string) => act(async () => q(testId)!.click())
  const settle = () => act(async () => await new Promise((done) => setTimeout(done, 0)))

  it('ticks several formats and makes one copy each, named after its format', async () => {
    await click('format-a4')
    await click('format-flyer-a5')
    await click('format-presentation-16-9')
    await click('format-presentation-16-9')
    expect(q('format-a4')!.getAttribute('aria-pressed')).toBe('true')
    expect(q('format-presentation-16-9')!.getAttribute('aria-pressed')).toBe('false')
    expect(q('format-summary')!.textContent).toBe('2 Formate: A4, Flyer A5')
    expect(q('format-create')!.textContent).toBe('2 Kopien anlegen')
    expect(q<HTMLButtonElement>('format-in-design')!.disabled).toBe(true)
    await click('format-create')
    await settle()
    expect(posts.map((post) => [post.url, post.body.format_key, post.body.name])).toEqual([
      ['/api/designs/src/reformat', 'a4', 'Sommerfest (A4)'],
      ['/api/designs/src/reformat', 'flyer-a5', 'Sommerfest (Flyer A5)'],
    ])
    expect(new Set(posts.map((post) => post.body.request_id)).size).toBe(2)
    expect(q('format-results-line')!.textContent).toBe('2 Kopien angelegt.')
    expect([...document.querySelectorAll('[data-testid="format-result"]')].map((row) => row.textContent)).toEqual(['Sommerfest (A4)Öffnen', 'Sommerfest (Flyer A5)Öffnen'])
    expect(closed).toBe(0)
    await click('format-result-open')
    expect(q('opened')!.textContent).toBe('copy-a4')
    expect(closed).toBe(1)
  })

  it('keeps the ticks with Enter and makes one copy for each, as the button does', async () => {
    await click('format-a4')
    await click('format-flyer-a5')
    const focused = q('format-presentation-16-9')!
    await act(async () => focused.focus())
    await act(async () => focused.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })))
    await settle()
    expect(posts.map((post) => post.body.format_key)).toEqual(['a4', 'flyer-a5'])
    expect(q('format-results-line')!.textContent).toBe('2 Kopien angelegt.')
  })

  it('names a copy the server refused and makes the others', async () => {
    await click('format-a4')
    await click('format-logo')
    await click('format-create')
    await settle()
    expect(q('format-results-line')!.textContent).toBe('1 von 2 Kopien angelegt.')
    const rows = [...document.querySelectorAll('[data-testid="format-result"]')].map((row) => row.textContent)
    expect(rows[1]).toBe('Sommerfest (Logo)Dieses Format gibt es nicht.')
    expect(q('format-results-close')!.textContent).toBe('Fertig')
  })

  it('takes the own size along when ticked', async () => {
    await click('format-a4')
    await act(async () => {
      const field = q<HTMLInputElement>('own-width')!
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
      set.call(field, '800')
      field.dispatchEvent(new Event('input', { bubbles: true }))
      const other = q<HTMLInputElement>('own-height')!
      set.call(other, '600')
      other.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(q('own-tick')!.getAttribute('aria-pressed')).toBe('true')
    await click('format-create')
    await settle()
    expect(posts.map((post) => [post.body.format_key, post.body.width, post.body.height])).toEqual([
      ['a4', undefined, undefined],
      [null, 800, 600],
    ])
  })

  it('with one format ticked makes the copy and opens it, as before', async () => {
    await click('format-a4')
    expect(q('format-create')!.textContent).toBe('Kopie anlegen')
    expect(q<HTMLButtonElement>('format-in-design')!.disabled).toBe(false)
    await click('format-create')
    await settle()
    expect(posts).toHaveLength(1)
    expect(String(posts[0].body.request_id)).not.toContain('-')
    expect(q('opened')!.textContent).toBe('copy-a4')
  })
})
