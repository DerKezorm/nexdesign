/**
 * The workbench's keys without Ctrl, ⌘ or Alt act only from the surface or from nothing one can work with: a focused
 * button, link or menu keeps them. The letters T, R, C and L can be switched off for the account.
 */
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { DesignDocument } from '../model'
import { json, openBench, type Bench } from './benchHarness'
import { plainKeysFree } from './shortcuts'

vi.mock('../../components/SessionDialog', () => ({ SessionDialog: () => null }))

let bench: Bench | null = null
afterEach(() => {
  bench?.close()
  bench = null
})

const press = (key: string, on: EventTarget = window) => act(async () => on.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })))
const saved = () => (bench!.calls.filter((call) => call.url.endsWith('/document')).at(-1)?.body as { document: DesignDocument } | undefined)?.document.pages[0].elements ?? []

describe('where a key of its own acts', () => {
  it('is free on the surface and on nothing to work with, not on a control', () => {
    const surface = document.createElement('div')
    surface.setAttribute('data-surface', '')
    const inside = document.createElement('span')
    surface.append(inside)
    expect(plainKeysFree(null)).toBe(true)
    expect(plainKeysFree(document.body)).toBe(true)
    expect(plainKeysFree(inside)).toBe(true)
    expect(plainKeysFree(document.createElement('p'))).toBe(true)
    expect(plainKeysFree(document.createElement('button'))).toBe(false)
    const link = document.createElement('a')
    link.href = '/'
    expect(plainKeysFree(link)).toBe(false)
    const menu = document.createElement('div')
    menu.setAttribute('role', 'menu')
    const item = document.createElement('span')
    menu.append(item)
    expect(plainKeysFree(item)).toBe(false)
  })
})

describe('the keys of the workbench', () => {
  it('add nothing while a button has the focus, and do from the surface', async () => {
    bench = await openBench()
    const name = bench.find('design-name')!
    await act(async () => name.focus())
    await press('t', name)
    await bench.wait(1200)
    expect(saved()).toHaveLength(0)
    const surface = bench.find('canvas')!
    await act(async () => surface.focus())
    await press('r', surface)
    await bench.wait(1200)
    expect(saved().map((element) => element.type)).toEqual(['shape'])
  })

  it('leave out the letters when the account switched them off', async () => {
    bench = await openBench({ answer: (call) => (call.url === '/api/design-prefs' ? json({ sort: 'updated', view: 'tiles', tool: 'text', single_keys: false }) : undefined) })
    await press('t')
    await press('r')
    await bench.wait(1200)
    expect(saved()).toHaveLength(0)
  })
})
