/**
 * The folders in the sidebar, built like nexnotes': each with its symbol in its color (the folder symbol without one),
 * the arrow only where there are subfolders, the number „n (m)“ with subfolders, and "…" or the right mouse button for
 * the menu with "Symbol und Farbe …", which opens the kit's dialog and stores only what changed.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import i18n from '../i18n'
import type { Folder, FolderTree } from './api'
import { colorOf, FOLDER_COLORS } from './palette'
import { SidebarPlaces } from './SidebarPlaces'
import { countLabel, indent, refreshTree } from './store'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const folder = (id: string, name: string, parent: string | null, own: number, total: number, icon = '', color = ''): Folder => ({
  id,
  parent_id: parent,
  name,
  designs: own,
  designs_total: total,
  icon,
  color,
})

const TREE: FolderTree = {
  folders: [
    folder('club', 'Verein', null, 2, 5, 'trophy', 'berry'),
    folder('summer', 'Sommerfest', 'club', 3, 3, 'sun', '#1a2b3c'),
    folder('plain', 'Einladungen', null, 0, 0),
  ],
  designs: 5,
  trash: 0,
  trash_days: 30,
  shared: 0,
  brands: 0,
}

let box: HTMLDivElement
let root: Root
let calls: { url: string; method: string; body: unknown }[]

function answer(data: unknown): Response {
  return new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } })
}

beforeEach(async () => {
  calls = []
  localStorage.clear()
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    calls.push({ url, method: init.method ?? 'GET', body: init.body ? JSON.parse(String(init.body)) : undefined })
    if (url.startsWith('/api/folders/') && init.method === 'PATCH') return answer({ ...TREE.folders[0], ...JSON.parse(String(init.body)) })
    return answer(TREE)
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

async function show(path = '/'): Promise<void> {
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <SidebarPlaces />
      </MemoryRouter>,
    ),
  )
}

const rows = () => [...box.querySelectorAll<HTMLElement>('[data-testid="sidebar-folder-row"]')]
const rowOf = (name: string) => rows().find((row) => row.textContent?.includes(name))!
const mark = (row: HTMLElement) => row.querySelector<SVGElement>('[data-symbol]')!

describe('a folder in the sidebar', () => {
  it('shows its symbol in its color, the folder symbol without one', async () => {
    await show()
    expect(mark(rowOf('Verein')).dataset.symbol).toBe('trophy')
    expect(mark(rowOf('Verein')).dataset.color).toBe('#e36fd8')
    expect(mark(rowOf('Einladungen')).dataset.symbol).toBe('folder')
    expect(mark(rowOf('Einladungen')).dataset.color).toBe('var(--color-mist-500)')
  })

  it('has the arrow only with subfolders and opens and closes them', async () => {
    await show()
    expect(rowOf('Verein').querySelector('[data-testid="sidebar-folder-toggle"]')).not.toBeNull()
    expect(rowOf('Einladungen').querySelector('[data-testid="sidebar-folder-toggle"]')).toBeNull()
    expect(rows().map((row) => row.textContent)).not.toContainEqual(expect.stringContaining('Sommerfest'))
    await act(async () => rowOf('Verein').querySelector<HTMLButtonElement>('[data-testid="sidebar-folder-toggle"]')!.click())
    const summer = rowOf('Sommerfest')
    expect(mark(summer).dataset.symbol).toBe('sun')
    // As in nexnotes: 4 px at the top, 14 px a step.
    expect(summer.style.paddingLeft).toBe('18px')
    expect(rowOf('Verein').style.paddingLeft).toBe('4px')
    expect(indent(7)).toBe(84)
  })

  it('counts its own designs and, with subfolders, all below in brackets', async () => {
    await show()
    const count = (name: string) => rowOf(name).querySelector('[data-testid="sidebar-folder-count"]')!.textContent
    expect(count('Verein')).toBe('2 (5)')
    expect(count('Einladungen')).toBe('0')
    expect(countLabel(TREE.folders[1])).toBe('3')
  })

  it('names the second number only when the subfolders add designs, and says what the two mean', async () => {
    expect(countLabel({ designs: 2, designs_total: 5 })).toBe('2 (5)')
    // "Einladungen" gets an empty subfolder: its count stays "0", not "0 (0)".
    const withEmpty = { ...TREE, folders: [...TREE.folders, folder('cards', 'Karten', 'plain', 0, 0)] }
    vi.stubGlobal('fetch', async () => answer(withEmpty))
    await refreshTree()
    await i18n.changeLanguage('de')
    await show()
    const count = (name: string) => rowOf(name).querySelector('[data-testid="sidebar-folder-count"]')!
    expect(count('Einladungen').textContent).toBe('0')
    // The meaning reaches the pointer through the link's title (the number hides while hovered) and a screen reader
    // through words of its own (the number itself is hidden from it).
    const link = (name: string) => rowOf(name).querySelector<HTMLAnchorElement>('[data-testid="sidebar-folder"]')!
    expect(link('Einladungen').title).toBe('Einladungen\n0 Designs')
    expect(link('Verein').title).toBe('Verein\n2 direkt in diesem Ordner, 5 mit allen Unterordnern')
    expect(count('Verein').getAttribute('aria-hidden')).toBe('true')
    expect(link('Verein').textContent).toContain('2 direkt in diesem Ordner, 5 mit allen Unterordnern')
  })

  it('opens its menu from "…", with "Symbol und Farbe …" after "Umbenennen"', async () => {
    await i18n.changeLanguage('de')
    expect(i18n.t('designs.folders.style')).toBe('Symbol und Farbe …')
    expect(i18n.t('designs.folders.styleTitle')).toBe('Symbol und Farbe')
    await i18n.changeLanguage('en')
    await show()
    await act(async () => rowOf('Verein').querySelector<HTMLButtonElement>('[data-testid="sidebar-folder-more"]')!.click())
    const menu = document.querySelector('[data-testid="folder-menu"]')!
    const style = i18n.t('designs.folders.style')
    expect(menu.textContent).toContain(style)
    const labels = [...menu.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent)
    expect(labels.indexOf(style)).toBe(labels.indexOf(i18n.t('designs.menu.rename')) + 1)
  })

  it('opens its menu from the right mouse button too', async () => {
    await show()
    await act(async () => rowOf('Einladungen').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 10, clientY: 10 })))
    expect(document.querySelector('[data-testid="folder-menu"]')?.getAttribute('aria-label')).toContain('Einladungen')
  })

  it('"Symbol und Farbe" stores only what changed and shows the folder as it is', async () => {
    await show()
    await act(async () => rowOf('Verein').querySelector<HTMLButtonElement>('[data-testid="sidebar-folder-more"]')!.click())
    await act(async () => document.querySelector<HTMLButtonElement>('[data-testid="folder-style-open"]')!.click())
    const dialog = document.querySelector<HTMLElement>('[data-testid="folder-style"]')!
    expect(dialog.textContent).toContain(i18n.t('designs.folders.styleTitle'))
    expect(dialog.querySelector<SVGElement>('[data-testid="look-preview"] [data-symbol]')!.dataset.symbol).toBe('trophy')
    const teal = dialog.querySelector<HTMLButtonElement>(`[role="radio"][aria-label="${i18n.t('designs.folders.colors.teal')}"]`)!
    await act(async () => teal.click())
    const save = [...dialog.querySelectorAll<HTMLButtonElement>('button[type="submit"]')][0]
    await act(async () => save.click())
    const patch = calls.find((call) => call.method === 'PATCH')!
    expect(patch.url).toBe('/api/folders/club')
    expect(patch.body).toEqual({ color: 'teal' })
    expect(document.querySelector('[data-testid="folder-style"]')).toBeNull()
  })

  it('without a symbol of its own, saving the dialog unchanged stores nothing', async () => {
    await show()
    await act(async () => rowOf('Einladungen').querySelector<HTMLButtonElement>('[data-testid="sidebar-folder-more"]')!.click())
    await act(async () => document.querySelector<HTMLButtonElement>('[data-testid="folder-style-open"]')!.click())
    const dialog = document.querySelector<HTMLElement>('[data-testid="folder-style"]')!
    await act(async () => dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.click())
    expect(calls.filter((call) => call.method === 'PATCH')).toEqual([])
  })
})

describe('the colors of the folders', () => {
  it('are the twelve of nexnotes, an own one readable, none the fallback', () => {
    expect(FOLDER_COLORS.map((color) => color.key)).toEqual(['honey', 'orange', 'red', 'berry', 'violet', 'blue', 'sky', 'teal', 'green', 'lime', 'gray', 'silver'])
    expect(colorOf('lime')).toBe('#a3e635')
    expect(colorOf('')).toBe('var(--color-mist-500)')
    expect(colorOf('', 'var(--color-accent-400)')).toBe('var(--color-accent-400)')
    expect(colorOf('#1A2B3C')).toMatch(/^#[0-9a-f]{6}$/)
    for (const color of FOLDER_COLORS) expect(i18n.t(`designs.folders.colors.${color.key}`)).not.toContain('designs.folders')
  })
})
