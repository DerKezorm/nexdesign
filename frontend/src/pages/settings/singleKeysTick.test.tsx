/**
 * The tick "Tastenkürzel mit einer Taste": clicked twice quickly, the tick shows the last click even when the answer
 * to the first comes later.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import i18n from '../../i18n'
import { KeysCard } from './AppearanceArea'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let box: HTMLDivElement
let root: Root
const waiting: { body: { single_keys: boolean }; go: () => void }[] = []

const json = (data: unknown) => new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } })

beforeEach(async () => {
  await i18n.changeLanguage('de')
  waiting.length = 0
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit = {}) => {
    if (init.method !== 'PUT') return json({ sort: 'updated', view: 'tiles', tool: 'text', single_keys: true })
    const body = JSON.parse(String(init.body)) as { single_keys: boolean }
    return new Promise<Response>((done) => waiting.push({ body, go: () => done(json({ sort: 'updated', view: 'tiles', tool: 'text', ...body })) }))
  })
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
})

afterEach(() => {
  act(() => root.unmount())
  box.remove()
  vi.unstubAllGlobals()
})

const settle = () => act(async () => await new Promise((done) => setTimeout(done, 0)))

describe('the tick for shortcuts with a single key', () => {
  it('shows the last click when the first answer comes late', async () => {
    await act(async () => root.render(<KeysCard />))
    await settle()
    const tick = () => box.querySelector<HTMLInputElement>('[data-testid="single-keys"]')!
    expect(tick().checked).toBe(true)
    await act(async () => tick().click())
    await act(async () => tick().click())
    expect(waiting.map((one) => one.body.single_keys)).toEqual([false, true])
    // The second answer first, then the first one.
    await act(async () => waiting[1].go())
    await settle()
    await act(async () => waiting[0].go())
    await settle()
    expect(tick().checked).toBe(true)
  })
})
