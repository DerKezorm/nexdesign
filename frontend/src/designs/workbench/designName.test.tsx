/**
 * The design's name in the head of the workbench: a click makes it a field. Enter takes the new name (the tab follows),
 * Escape keeps the old one, an empty name keeps the old one; without the right to edit it stays text.
 */
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import * as store from '../store'
import * as toasts from '../toastStore'
import { benchDoc, json, openBench, type Bench } from './benchHarness'

vi.mock('../../components/SessionDialog', () => ({ SessionDialog: () => null }))

let bench: Bench | null = null
afterEach(() => {
  bench?.close()
  bench = null
  vi.restoreAllMocks()
})

async function type(field: HTMLInputElement, text: string, key: string) {
  await act(async () => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    set.call(field, text)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => field.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })))
  await bench!.wait()
}

const renames = () => bench!.calls.filter((call) => call.url === '/api/designs/d1' && call.method === 'PATCH')

describe('renaming the design in the head of the workbench', () => {
  it('takes the new name with Enter, and the tab follows', async () => {
    bench = await openBench({ answer: (call) => (call.method === 'PATCH' ? json({ id: 'd1', name: (call.body as { name: string }).name }) : undefined) })
    expect(document.title).toBe('Fest · nexdesign')
    await bench.click('design-name')
    const field = bench.find('design-name-field') as HTMLInputElement
    expect(document.activeElement).toBe(field)
    await type(field, '  Sommerfest  ', 'Enter')
    expect(renames().map((call) => call.body)).toEqual([{ name: 'Sommerfest' }])
    expect(bench.find('design-name')!.textContent).toBe('Sommerfest')
    expect(document.title).toBe('Sommerfest · nexdesign')
  })

  it('keeps the old name on Escape and when the field is left empty', async () => {
    bench = await openBench()
    await bench.click('design-name')
    await type(bench.find('design-name-field') as HTMLInputElement, 'Anders', 'Escape')
    expect(bench.find('design-name')!.textContent).toBe('Fest')
    await bench.click('design-name')
    await type(bench.find('design-name-field') as HTMLInputElement, '   ', 'Enter')
    expect(bench.find('design-name')!.textContent).toBe('Fest')
    expect(renames()).toEqual([])
  })

  it('puts the old name back when the server refuses, and says so', async () => {
    const toast = vi.spyOn(toasts, 'showToast')
    bench = await openBench({ answer: (call) => (call.method === 'PATCH' ? json({ detail: { code: 'nope', message: 'no' } }, 500) : undefined) })
    await bench.click('design-name')
    await type(bench.find('design-name-field') as HTMLInputElement, 'Neu', 'Enter')
    await bench.wait(20)
    expect(bench.find('design-name')!.textContent).toBe('Fest')
    expect(toast.mock.calls.map(([text]) => text)).toEqual(['Der Name ließ sich nicht ändern. Versuch es noch einmal.'])
  })

  it('keeps the last of two quick renamings when the first answer comes late, and tells the lists', async () => {
    const changed = vi.spyOn(store, 'designsChanged')
    const late: (() => void)[] = []
    bench = await openBench({
      answer: (call) => {
        if (call.method !== 'PATCH') return undefined
        const name = (call.body as { name: string }).name
        const answer = json({ id: 'd1', name })
        // The first answer waits until the second is there.
        return name === 'Erst' ? new Promise<Response>((done) => late.push(() => done(answer))) : answer
      },
    })
    await bench.click('design-name')
    await type(bench.find('design-name-field') as HTMLInputElement, 'Erst', 'Enter')
    await bench.click('design-name')
    await type(bench.find('design-name-field') as HTMLInputElement, 'Zweit', 'Enter')
    await bench.wait(20)
    late.forEach((go) => go())
    await bench.wait(20)
    expect(bench.find('design-name')!.textContent).toBe('Zweit')
    expect(document.title).toBe('Zweit · nexdesign')
    expect(changed).toHaveBeenCalledTimes(2)
  })

  it('is only text for an account that may only look', async () => {
    bench = await openBench({
      answer: (call) =>
        call.url === '/api/designs/d1' && call.method === 'GET'
          ? json({ id: 'd1', name: 'Fest', level: 'read', revision: 3, document: benchDoc(), format_key: 'custom', format_group: 'custom', width: 1080, height: 1080, unit: 'px', pages: 1 })
          : undefined,
    })
    expect(bench.find('design-name')!.tagName).toBe('SPAN')
  })
})
