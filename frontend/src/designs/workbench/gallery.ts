/**
 * The sections of "Elemente" that bring their own tiles: shapes, frames, graphics … A section registers itself here
 * with its groups; the side part shows every section with a row and "Alle anzeigen", a section with its groups, and a
 * group with all its tiles. Picking a tile puts what ``make`` gives on the page (several elements as a group), so a
 * section needs nothing in the workbench. Plain data and functions: the side part, the workbench and the tests share
 * them.
 */
import type { ReactNode } from 'react'

import { newId, type Element } from '../model'
import type { ShapeChoice } from './elements'

export type Named = { de: string; en: string }
export type Size = { width: number; height: number }

export type GalleryItem = {
  /** Unique over every section, like ``form/star-5``. */
  id: string
  name: Named
  /** Search words, in lower case, German and English. */
  words: string[]
  /** The tile's picture; it must show in the light and the dark look. */
  picture: () => ReactNode
  /** What the tile puts on the page, in the page's size (``x``/``y`` do not matter, the workbench places it). Several
   * elements become a group. A promise for what loads first (the workbench places it when it comes). */
  make?: (page: Size) => Element | Element[] | Promise<Element | Element[]>
  /** A choice of the workbench of its own instead of ``make`` (lines, letters, the basic shapes). */
  choice?: ShapeChoice
  /** Whether the tile can be another outline of a shape ("Form tauschen"). */
  swap?: boolean
}

export type GalleryGroup = {
  id: string
  name: Named
  items: GalleryItem[] | null
  /** A line under the group, like the licence of a set ("Phosphor Icons, MIT"). */
  credit?: Named
  /** Wide tiles, two in a row instead of four (waves, bands, dividers). */
  wide?: boolean
}

export type GallerySection = {
  id: string
  name: Named
  /** The groups as they are now; ``items: null`` while a group still loads. */
  groups: () => GalleryGroup[]
  /** Loads what the section does not hold from the start; called when the side part opens. */
  load?: () => Promise<void>
  /** Tells the side part when the groups changed (after loading). Gives back the function that stops it. */
  onChange?: (listener: () => void) => () => void
  /** Item ids the row of the overview shows first. */
  featured?: string[]
}

const sections: { section: GallerySection; order: number }[] = []
const items = new Map<string, GalleryItem>()
const listeners = new Set<() => void>()

function index(section: GallerySection): void {
  for (const group of section.groups()) for (const item of group.items ?? []) items.set(item.id, item)
}

/** Adds a section to "Elemente" at its place: forms 10, frames 20, graphics 30, icons 40 … (a section of the same id
 * is replaced). */
export function registerSection(section: GallerySection, order: number): void {
  const at = sections.findIndex((one) => one.section.id === section.id)
  if (at >= 0) sections.splice(at, 1)
  sections.push({ section, order })
  sections.sort((a, b) => a.order - b.order)
  index(section)
  section.onChange?.(() => {
    index(section)
    for (const listener of listeners) listener()
  })
  for (const listener of listeners) listener()
}

/** The registered sections with their places, in order. */
export function gallerySections(): { section: GallerySection; order: number }[] {
  return [...sections]
}

/** A tile of a registered section by its id (after its section has loaded it). */
export function galleryItem(id: string): GalleryItem | undefined {
  return items.get(id)
}

export function onGallery(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function itemName(item: { name: Named }, language: string): string {
  return language.startsWith('de') ? item.name.de : item.name.en
}

/** Whether an item answers a search: its name in either language or one of its words. */
export function itemMatches(item: { name: Named; words: readonly string[] }, needle: string): boolean {
  if (!needle) return true
  return item.name.de.toLocaleLowerCase().includes(needle) || item.name.en.toLocaleLowerCase().includes(needle) || item.words.some((word) => word.includes(needle))
}

// ---- Recently used ------------------------------------------------------------------------------------------------------

const RECENT_KEY = 'nexdesign.elements.recent'
export const RECENT_MAX = 12

/** The tiles used last, newest first (their keys in the side part). Empty without storage. */
let memory: string[] = []

export function recentKeys(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as unknown
    return Array.isArray(raw) ? raw.filter((one): one is string => typeof one === 'string').slice(0, RECENT_MAX) : memory
  } catch {
    return memory
  }
}

/** Remembers a used tile at the front; the oldest fall out after ``RECENT_MAX``. */
export function rememberRecent(key: string): string[] {
  const next = [key, ...recentKeys().filter((one) => one !== key)].slice(0, RECENT_MAX)
  memory = next
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next))
  } catch {
    // Without storage the list lives as long as the page.
  }
  return next
}

// ---- Putting a tile on the page -------------------------------------------------------------------------------------------

/**
 * What a tile with ``make`` puts on the page: one element, or several as a group, named ``name`` where it has no name of
 * its own, with its middle at ``at`` (the middle of the page without it). Null when the tile has nothing to make; a
 * promise when the tile makes its element only after loading.
 */
export function madeElement(item: GalleryItem, page: Size, name: string, at?: { x: number; y: number }): Element | null | Promise<Element | null> {
  if (!item.make) return null
  const made = item.make(page)
  return made instanceof Promise ? made.then((ready) => arranged(ready, page, name, at)) : arranged(made, page, name, at)
}

function arranged(made: Element | Element[], page: Size, name: string, at?: { x: number; y: number }): Element | null {
  const list = (Array.isArray(made) ? made : [made]).filter(Boolean)
  if (!list.length) return null
  let element: Element
  if (list.length === 1) element = { ...list[0] }
  else {
    const x0 = Math.min(...list.map((one) => one.x))
    const y0 = Math.min(...list.map((one) => one.y))
    const width = Math.max(...list.map((one) => one.x + one.width)) - x0
    const height = Math.max(...list.map((one) => one.y + one.height)) - y0
    element = { id: newId('e'), type: 'group', name: '', x: 0, y: 0, width, height, rotation: 0, opacity: 1, children: list.map((one) => ({ ...one, x: one.x - x0, y: one.y - y0 })) }
  }
  if (!element.name) element.name = name
  const cx = at?.x ?? page.width / 2
  const cy = at?.y ?? page.height / 2
  return { ...element, x: cx - element.width / 2, y: cy - element.height / 2 }
}

/** The first tiles of ``list`` that fit into ``slots`` places of a row; a wide tile takes two. */
export function fitRow<T extends { wide?: boolean }>(list: T[], slots: number): T[] {
  const out: T[] = []
  let used = 0
  for (const tile of list) {
    const width = tile.wide ? 2 : 1
    if (used + width > slots) break
    out.push(tile)
    used += width
  }
  return out
}

/** The tiles of a row in the overview: the featured ones first, in their order, then the rest in theirs. */
export function rowOf<T extends { key: string; wide?: boolean }>(groups: { tiles: T[] | null }[], featured: string[], size: number): T[] {
  const all = groups.flatMap((group) => group.tiles ?? [])
  const rank = (tile: T) => {
    const at = featured.indexOf(tile.key)
    return at < 0 ? featured.length : at
  }
  return fitRow([...all].sort((a, b) => rank(a) - rank(b)), size)
}
