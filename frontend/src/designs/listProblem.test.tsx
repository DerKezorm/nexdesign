/**
 * A list that could not be loaded says so and offers "Erneut versuchen" instead of placeholders for ever; only a folder
 * the server does not know counts as gone. An answer to an older request (a search typed on meanwhile) is thrown away.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import i18n from '../i18n'
import type { DesignSummary, FolderTree } from './api'
import { DesignsPage } from './DesignsPage'
import { GalleryPage } from './gallery/GalleryPage'
import { PhoneDesigns } from './phone/PhoneHome'
import { SharedPage } from './sharing/SharedPage'
import { refreshTree } from './store'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const TREE: FolderTree = {
  folders: [{ id: 'club', parent_id: null, name: 'Verein', designs: 1, designs_total: 1, icon: '', color: '' }],
  designs: 1,
  trash: 0,
  trash_days: 30,
  shared: 0,
  brands: 0,
}

const design = (id: string, name: string): DesignSummary => ({
  id,
  name,
  folder_id: null,
  folder_name: null,
  format_key: 'instagram-post',
  format_group: 'social',
  width: 1080,
  height: 1080,
  unit: 'px',
  pages: 1,
  source: '',
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
  preview: null,
  shared_with: [],
  guest_link: false,
})

function answer(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
}

let box: HTMLDivElement
let root: Root
// What a list request gets; a function may hold the answer back.
let lists: (url: string) => Promise<Response> | Response
let shared: (url: string) => Promise<Response> | Response = () => answer({ designs: [], folders: [] })

beforeEach(async () => {
  localStorage.clear()
  await i18n.changeLanguage('de')
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.startsWith('/api/folders')) return answer(TREE)
    if (url.startsWith('/api/designs') || url.startsWith('/api/templates')) return lists(url)
    if (url.startsWith('/api/shared')) return shared(url)
    return answer({})
  })
  await refreshTree()
  box = document.createElement('div')
  document.body.append(box)
  root = createRoot(box)
})

afterEach(() => {
  act(() => root.unmount())
  box.remove()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

const settle = () => act(async () => await new Promise((done) => setTimeout(done, 0)))
const wait = (ms: number) => act(async () => await new Promise((done) => setTimeout(done, ms)))
const problem = () => box.querySelector('[data-testid="list-problem"]')

async function show(path: string): Promise<void> {
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={<DesignsPage />} />
          <Route path="/folder/:id" element={<DesignsPage />} />
          <Route path="/templates" element={<GalleryPage />} />
          <Route path="/phone" element={<PhoneDesigns />} />
          <Route path="/shared/folder/:id" element={<SharedPage />} />
        </Routes>
      </MemoryRouter>,
    ),
  )
  await settle()
}

describe('my designs', () => {
  it('offers another try when the server fails, and does not call the folder gone', async () => {
    lists = () => answer({ detail: { code: 'internal' } }, 500)
    await show('/folder/club')
    expect(box.textContent).not.toContain(i18n.t('designs.folderGone'))
    expect(problem()!.textContent).toContain('Die Designs ließen sich nicht laden')
    lists = () => answer({ items: [design('d1', 'Sommerfest')], total: 1 })
    await act(async () => box.querySelector<HTMLButtonElement>('[data-testid="list-retry"]')!.click())
    await settle()
    expect(problem()).toBeNull()
    expect(box.textContent).toContain('Sommerfest')
  })

  it('calls a folder the server does not know gone', async () => {
    lists = () => answer({ detail: { code: 'not_found' } }, 404)
    await show('/folder/club')
    expect(box.textContent).toContain(i18n.t('designs.folderGone'))
    expect(problem()).toBeNull()
  })

  it('throws away the answer to a search typed over', async () => {
    let late: (response: Response) => void = () => undefined
    lists = (url) => (url.includes('q=') ? answer({ items: [design('d2', 'Grillabend')], total: 1 }) : new Promise<Response>((done) => (late = done)))
    await show('/')
    const field = box.querySelector<HTMLInputElement>('[data-testid="designs-search"] input, input[data-testid="designs-search"]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, 'Grill')
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await wait(200)
    expect(box.textContent).toContain('Grillabend')
    await act(async () => late(answer({ items: [design('d1', 'Sommerfest')], total: 1 })))
    await settle()
    expect(box.textContent).toContain('Grillabend')
    expect(box.textContent).not.toContain('Sommerfest')
  })
})

describe('the gallery', () => {
  it('offers another try when the server fails', async () => {
    lists = () => answer({ detail: { code: 'internal' } }, 500)
    await show('/templates')
    expect(problem()!.textContent).toContain('Die Vorlagen ließen sich nicht laden')
    expect(problem()!.textContent).toContain('Erneut versuchen')
  })
})

describe('my designs on a phone', () => {
  it('offers another try when the server fails while the network is there', async () => {
    lists = () => answer({ detail: { code: 'internal' } }, 500)
    await show('/phone')
    expect(problem()!.textContent).toContain('Die Designs ließen sich nicht laden')
    expect(box.querySelector('[data-testid="phone-list"]')!.children).toHaveLength(0)
    lists = () => answer({ items: [design('d1', 'Sommerfest')], total: 1 })
    await act(async () => box.querySelector<HTMLButtonElement>('[data-testid="list-retry"]')!.click())
    await settle()
    expect(problem()).toBeNull()
    expect(box.textContent).toContain('Sommerfest')
  })

  it('loads from the start again when the first page failed, not after what it kept from before', async () => {
    lists = () => answer({ items: [design('d1', 'Altes Plakat')], total: 1 })
    await show('/phone')
    expect(box.textContent).toContain('Altes Plakat')
    act(() => root.render(<p />))
    lists = () => answer({ detail: { code: 'internal' } }, 500)
    await show('/phone')
    expect(problem()).not.toBeNull()
    const asked: string[] = []
    lists = (url) => {
      asked.push(url)
      return answer({ items: [design('d2', 'Neues Plakat')], total: 1 })
    }
    await act(async () => box.querySelector<HTMLButtonElement>('[data-testid="list-retry"]')!.click())
    await settle()
    expect(asked[0]).toContain('offset=0')
    expect(box.textContent).toContain('Neues Plakat')
    expect(box.textContent).not.toContain('Altes Plakat')
  })
})

describe('a shared folder', () => {
  const look = { icon: '', color: '' }
  it('shows neither the head nor the folders of the one before when the next one fails', async () => {
    shared = (url) =>
      url.endsWith('/club')
        ? answer({
            folder: { id: 'club', name: 'Verein', level: 'view', owner: 'Ana', ...look },
            path: [{ id: 'club', name: 'Verein' }],
            folders: [{ id: 'youth', name: 'Jugend', designs_total: 0, ...look }],
            designs: [],
          })
        : answer({ detail: { code: 'internal' } }, 500)
    await show('/shared/folder/club')
    expect(box.querySelector('h1')!.textContent).toBe('Verein')
    await act(async () => box.querySelector<HTMLAnchorElement>('a[href="/shared/folder/youth"]')!.click())
    await settle()
    expect(problem()!.textContent).toContain('Die geteilten Designs ließen sich nicht laden')
    expect(box.querySelector('h1')!.textContent).not.toBe('Verein')
    expect(box.querySelector('[data-testid="shared-folders"]')).toBeNull()
  })
})
