/**
 * The freely licensed sets of "Elemente" (G5–G7): Phosphor icons filled and duotone (MIT), Microsoft's Fluent Emoji
 * in their flat look (MIT), Open Peeps (CC0) and Humaaans (CC BY 4.0, see licenses/humaaans.txt). ``scripts/graphic-sets.py`` turned their SVGs into paths;
 * each set is two files of its own beside the app: a small index (names and words, German and English) that loads
 * when "Elemente" opens, and its paths, which load when a tile of the set is first shown. Nothing of them is in the
 * main bundle, and a graphic put on a page is copied into the design.
 */
import humaaansData from './data/humaaans.json?url'
import humaaansIndex from './data/humaaans.index.json?url'
import emojiActivities from './data/emoji-activities.json?url'
import emojiActivitiesIndex from './data/emoji-activities.index.json?url'
import emojiFlags from './data/emoji-flags.json?url'
import emojiFlagsIndex from './data/emoji-flags.index.json?url'
import emojiFood from './data/emoji-food.json?url'
import emojiFoodIndex from './data/emoji-food.index.json?url'
import emojiNature from './data/emoji-nature.json?url'
import emojiNatureIndex from './data/emoji-nature.index.json?url'
import emojiObjects from './data/emoji-objects.json?url'
import emojiObjectsIndex from './data/emoji-objects.index.json?url'
import emojiPeople from './data/emoji-people.json?url'
import emojiPeopleIndex from './data/emoji-people.index.json?url'
import emojiSmileys from './data/emoji-smileys.json?url'
import emojiSmileysIndex from './data/emoji-smileys.index.json?url'
import emojiSymbols from './data/emoji-symbols.json?url'
import emojiSymbolsIndex from './data/emoji-symbols.index.json?url'
import emojiTravel from './data/emoji-travel.json?url'
import emojiTravelIndex from './data/emoji-travel.index.json?url'
import peepsData from './data/open-peeps.json?url'
import peepsIndex from './data/open-peeps.index.json?url'
import phosphorDuotone from './data/phosphor-duotone.json?url'
import phosphorFill from './data/phosphor-fill.json?url'
import phosphorIndex from './data/phosphor.index.json?url'
import type { GraphicData, Named } from './types'

/** One graphic of a set as its index names it. */
export type SetEntry = { id: string; name: Named; words: string[] }

export type SetDef = {
  /** The key in ``graphic.set`` of an element: ``emoji-smileys``, ``phosphor-fill`` … */
  id: string
  name: Named
  /** Words every graphic of the set answers to (the set's own kind: "emoji", "icon" …). */
  words: string[]
  index: string
  data: string
  /** How large a graphic starts, as part of the page's shorter side. */
  part: number
  credit: Named
  /** Version and source, for ``THIRD-PARTY.md`` and the tests. */
  source: string
}

const PHOSPHOR_CREDIT: Named = { de: 'Icons: Phosphor Icons (MIT)', en: 'Icons: Phosphor Icons (MIT)' }
const FLUENT_CREDIT: Named = { de: 'Emoji: Microsoft Fluent Emoji (MIT)', en: 'Emoji: Microsoft Fluent Emoji (MIT)' }
const EMOJI_WORDS = ['emoji', 'sticker', 'smiley']

const emoji = (id: string, de: string, en: string, index: string, data: string, words: string[] = []): SetDef => ({
  id: `emoji-${id}`,
  name: { de, en },
  words: [...EMOJI_WORDS, ...words],
  index,
  data,
  part: 0.25,
  credit: FLUENT_CREDIT,
  source: 'microsoft/fluentui-emoji 1ffb34c (24.08.2026), Flat',
})

export const SETS: SetDef[] = [
  emoji('smileys', 'Smileys und Gefühle', 'Smileys and emotions', emojiSmileysIndex, emojiSmileys, ['gesicht', 'face', 'gefühl', 'emotion']),
  emoji('people', 'Menschen und Hände', 'People and hands', emojiPeopleIndex, emojiPeople, ['mensch', 'person', 'hand']),
  emoji('nature', 'Tiere und Natur', 'Animals and nature', emojiNatureIndex, emojiNature, ['tier', 'animal', 'natur', 'nature', 'pflanze', 'plant']),
  emoji('food', 'Essen und Trinken', 'Food and drink', emojiFoodIndex, emojiFood, ['essen', 'food', 'trinken', 'drink']),
  emoji('travel', 'Reisen und Orte', 'Travel and places', emojiTravelIndex, emojiTravel, ['reise', 'travel', 'ort', 'place', 'wetter', 'weather']),
  emoji('activities', 'Aktivitäten', 'Activities', emojiActivitiesIndex, emojiActivities, ['sport', 'spiel', 'game', 'feier', 'party']),
  emoji('objects', 'Gegenstände', 'Objects', emojiObjectsIndex, emojiObjects, ['gegenstand', 'object', 'ding', 'thing']),
  emoji('symbols', 'Symbole', 'Symbols', emojiSymbolsIndex, emojiSymbols, ['symbol', 'zeichen', 'sign']),
  emoji('flags', 'Fahnen', 'Flags', emojiFlagsIndex, emojiFlags, ['fahne', 'flagge', 'flag']),
  {
    id: 'phosphor-fill',
    name: { de: 'Gefüllt', en: 'Filled' },
    words: ['icon', 'symbol', 'gefüllt', 'filled', 'fill'],
    index: phosphorIndex,
    data: phosphorFill,
    part: 0.2,
    credit: PHOSPHOR_CREDIT,
    source: '@phosphor-icons/core 2.1.1, without the category "brands"',
  },
  {
    id: 'phosphor-duotone',
    name: { de: 'Duoton', en: 'Duotone' },
    words: ['icon', 'symbol', 'duoton', 'duotone', 'zweifarbig'],
    index: phosphorIndex,
    data: phosphorDuotone,
    part: 0.2,
    credit: PHOSPHOR_CREDIT,
    source: '@phosphor-icons/core 2.1.1, without the category "brands"',
  },
  {
    id: 'open-peeps',
    name: { de: 'Open Peeps (Skizze)', en: 'Open Peeps (sketch)' },
    words: ['open peeps', 'menschen', 'people', 'illustration'],
    index: peepsIndex,
    data: peepsData,
    part: 0.5,
    credit: { de: 'Menschen: Open Peeps von Pablo Stanley (CC0)', en: 'People: Open Peeps by Pablo Stanley (CC0)' },
    source: 'openpeeps.com, the assembled peeps of the page (08.12.2026)',
  },
  {
    id: 'humaaans',
    name: { de: 'Humaaans (flach)', en: 'Humaaans (flat)' },
    words: ['humaaans', 'menschen', 'people', 'illustration'],
    index: humaaansIndex,
    data: humaaansData,
    part: 0.5,
    credit: { de: 'Menschen: Humaaans von Pablo Stanley (CC BY 4.0)', en: 'People: Humaaans by Pablo Stanley (CC BY 4.0)' },
    source: 'humaaans.com via github.com/Calinou/humaaans 818f184, Flat Assets',
  },
]

type IndexRow = [string, string, string, string]
type DataRow = [[number, number], [string, string, 1?][]]

const indexes = new Map<string, SetEntry[]>()
const datas = new Map<string, GraphicData[]>()
const pending = new Map<string, Promise<unknown>>()
const listeners = new Set<() => void>()

/** How the files are fetched; the tests read them from the disk instead. */
let fetchJson: (url: string) => Promise<unknown> = async (url) => {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: ${response.status}`)
  return response.json()
}

export function setFetcher(fetcher: (url: string) => Promise<unknown>): void {
  fetchJson = fetcher
}

export function onSets(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function changed(): void {
  for (const listener of listeners) listener()
}

function once<T>(key: string, load: () => Promise<T>): Promise<T> {
  let run = pending.get(key) as Promise<T> | undefined
  if (!run) {
    run = load().catch((error: unknown) => {
      pending.delete(key)
      throw error
    })
    pending.set(key, run)
  }
  return run
}

export function setDef(id: string): SetDef | undefined {
  return SETS.find((one) => one.id === id)
}

/** The index of a set (names and words), once loaded. */
export function setIndex(id: string): SetEntry[] | null {
  return indexes.get(id) ?? null
}

/** The paths of a set, once loaded. */
export function setData(id: string): GraphicData[] | null {
  return datas.get(id) ?? null
}

export function loadIndex(set: SetDef): Promise<SetEntry[]> {
  return once(`index:${set.id}`, async () => {
    const rows = (await fetchJson(set.index)) as IndexRow[]
    const entries = rows.map(([id, de, en, words]) => ({ id, name: { de, en }, words: [...words.split(' ').filter(Boolean), ...set.words] }))
    indexes.set(set.id, entries)
    changed()
    return entries
  })
}

export function loadData(set: SetDef): Promise<GraphicData[]> {
  return once(`data:${set.id}`, async () => {
    const rows = (await fetchJson(set.data)) as DataRow[]
    const list = rows.map(([view, paths]) => ({ view, paths: paths.map(([d, fill, rule]) => (rule ? { d, fill, rule: 'evenodd' as const } : { d, fill })) }))
    datas.set(set.id, list)
    changed()
    return list
  })
}

/** Every index; called when "Elemente" opens, so the search finds the sets' graphics. */
export function loadIndexes(): Promise<void> {
  return Promise.all(SETS.map((set) => loadIndex(set))).then(() => undefined)
}

/** The graphic of a set by its id, loading the set's paths when needed. */
export async function setGraphic(setId: string, id: string): Promise<{ entry: SetEntry; data: GraphicData } | null> {
  const set = setDef(setId)
  if (!set) return null
  const [entries, list] = await Promise.all([loadIndex(set), loadData(set)])
  const at = entries.findIndex((one) => one.id === id)
  return at >= 0 && list[at] ? { entry: entries[at], data: list[at] } : null
}
