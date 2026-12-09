/**
 * The brand sets the account sees, once for every place that shows them (the page "Marken-Sets", the workbench's tool
 * "Marke", the font picker and the colour fields). The workbench lists the set used last first;
 * the page sorts by name.
 */
import { useSyncExternalStore } from 'react'

import { onAccountChange } from '../../state/account'
import { setFontName } from '../render/assets'
import { designsChanged } from '../store'
import { brandsApi, type BrandSet } from './api'

type State = { sets: BrandSet[] | null; failed: boolean }

let state: State = { sets: null, failed: false }
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()

function emit(next: Partial<State>): void {
  state = { ...state, ...next }
  for (const set of state.sets ?? []) for (const font of set.fonts) if (font.source === 'upload') setFontName(font.family, font.name)
  for (const listener of [...listeners]) listener()
}

onAccountChange(() => {
  state = { sets: null, failed: false }
  loading = null
})

export function refreshBrands(): Promise<void> {
  loading = brandsApi
    .list()
    .then((found) => emit({ sets: found.sets, failed: false }))
    .catch(() => emit({ failed: true }))
  return loading
}

/** A set changed here: the lists load again, and the sidebar's number. */
export function brandsChanged(): void {
  void refreshBrands()
  designsChanged()
}

/** One set as the server answered after a change, without another round trip. */
export function putBrand(set: BrandSet): void {
  if (!state.sets) return
  emit({ sets: state.sets.some((one) => one.id === set.id) ? state.sets.map((one) => (one.id === set.id ? set : one)) : [...state.sets, set] })
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useBrandSets(): State {
  const current = useSyncExternalStore(subscribe, () => state)
  if (!current.sets && !current.failed && !loading) void refreshBrands()
  return current
}

/** The set used last first, then the others by name. */
export function byUse(sets: BrandSet[]): BrandSet[] {
  return [...sets].sort((a, b) => (b.used_at ?? '').localeCompare(a.used_at ?? '') || a.name.localeCompare(b.name))
}

/** The workbench took something from a set: it moves to the front. */
export function markUsed(id: string): void {
  if (state.sets) emit({ sets: state.sets.map((one) => (one.id === id ? { ...one, used_at: new Date().toISOString() } : one)) })
  void brandsApi.use(id).catch(() => undefined)
}
