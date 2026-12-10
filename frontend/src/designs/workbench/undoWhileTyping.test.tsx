/**
 * "Rückgängig" and "Wiederholen" by button while a text is typed: the typed text becomes its step first, then the
 * workbench goes back from there, so text and history stay together. Ctrl+Z in the field stays the field's own.
 */
import { act, forwardRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { DesignDocument } from '../model'
import { benchDoc, openBench, type Bench } from './benchHarness'

vi.mock('../../components/SessionDialog', () => ({ SessionDialog: () => null }))
// The real field needs a browser to measure; this one types what the test says.
vi.mock('./TextEditor', () => ({
  TextEditor: forwardRef(function FakeEditor(props: { element: { style?: unknown }; onChange: (fields: { paragraphs: unknown; style: unknown }) => void }, _handle) {
    return (
      <input
        data-testid="fake-editor"
        onChange={(event) => props.onChange({ paragraphs: [{ runs: [{ text: event.target.value }] }], style: props.element.style })}
      />
    )
  }),
}))

let bench: Bench | null = null
afterEach(() => {
  bench?.close()
  bench = null
})

const texts = (doc: DesignDocument) => doc.pages[0].elements.map((element) => ((element as { paragraphs?: Array<{ runs: Array<{ text: string }> }> }).paragraphs ?? []).map((one) => one.runs.map((run) => run.text).join('')).join('\n'))

function type(bench: Bench, text: string) {
  const field = bench.find('fake-editor') as HTMLInputElement
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  return act(async () => {
    setter.call(field, text)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function saved(bench: Bench): Promise<DesignDocument> {
  await bench.wait(1200)
  return (bench.calls.filter((call) => call.url.endsWith('/document')).at(-1)!.body as { document: DesignDocument }).document
}

describe('undo by button while typing', () => {
  it('ends typing, takes the text as its step and goes back from there; redo brings it back', async () => {
    bench = await openBench({ measured: true })
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true })))
    await type(bench, 'Hallo')
    expect(texts(await saved(bench))).toEqual(['Hallo'])
    await bench.click('undo')
    expect(bench.find('fake-editor')).toBeNull()
    expect(texts(await saved(bench))).toEqual([])
    await bench.click('redo')
    expect(texts(await saved(bench))).toEqual(['Hallo'])
    expect(bench.find('fake-editor')).toBeNull()
  })

  it('takes only the new field back when it stayed empty, nothing older', async () => {
    bench = await openBench({ measured: true })
    // An older step: a second page.
    await bench.click('page-add')
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true })))
    await bench.click('undo')
    expect(bench.find('fake-editor')).toBeNull()
    const doc = await saved(bench)
    expect(doc.pages).toHaveLength(2)
    expect(doc.pages.flatMap((page) => page.elements)).toEqual([])
  })

  it('leaves Ctrl+Z in the field to the field: the history stays', async () => {
    bench = await openBench({ measured: true })
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true })))
    await type(bench, 'Hallo')
    await act(async () => bench!.find('fake-editor')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true })))
    expect(bench.find('fake-editor')).not.toBeNull()
    expect(texts(await saved(bench))).toEqual(['Hallo'])
  })

  it('brings the text of a field there before back with one click when it was typed empty; redo takes it away', async () => {
    const doc = benchDoc()
    doc.pages[0].elements = [
      { id: 'e1', type: 'text', name: '', x: 100, y: 100, width: 400, height: 80, rotation: 0, opacity: 1, paragraphs: [{ runs: [{ text: 'Hallo' }] }], style: { font: 'Inter', size: 48, color: '#14141a' } },
    ] as unknown as DesignDocument['pages'][number]['elements']
    bench = await openBench({ measured: true, document: doc })
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', ctrlKey: true, bubbles: true })))
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
    expect(bench.find('fake-editor')).not.toBeNull()
    await type(bench, 'Hal')
    await type(bench, '')
    await bench.click('undo')
    expect(bench.find('fake-editor')).toBeNull()
    expect(texts(await saved(bench))).toEqual(['Hallo'])
    await bench.click('redo')
    expect(texts(await saved(bench))).toEqual([])
    expect((bench.find('redo') as HTMLButtonElement).disabled).toBe(true)
  })
})
