/**
 * What every place of the designs shares: the folder tree with its numbers (sidebar, folder pages, dialogs) and a
 * counter that goes up whenever designs changed, so that open lists load again.
 */
import type { TFunction } from 'i18next'
import { useSyncExternalStore } from 'react'

import { onAccountChange } from '../state/account'
import { designsApi, type Folder, type FolderTree } from './api'

type State = { tree: FolderTree | null; failed: boolean; version: number }

let state: State = { tree: null, failed: false, version: 0 }
const listeners = new Set<() => void>()
let loading: Promise<void> | null = null

function emit(next: Partial<State>): void {
  state = { ...state, ...next }
  for (const listener of [...listeners]) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

onAccountChange(() => {
  state = { tree: null, failed: false, version: 0 }
  loading = null
})

export function refreshTree(): Promise<void> {
  loading = designsApi
    .tree()
    .then((tree) => emit({ tree, failed: false }))
    .catch(() => emit({ failed: true }))
  return loading
}

/** Designs changed somewhere: the tree counts anew and every open list loads again. */
export function designsChanged(): void {
  emit({ version: state.version + 1 })
  void refreshTree()
}

export function useDesignsState(): State {
  const current = useSyncExternalStore(subscribe, () => state)
  if (!current.tree && !current.failed && !loading) void refreshTree()
  return current
}

export function children(tree: FolderTree | null, parent: string | null): Folder[] {
  return (tree?.folders ?? []).filter((folder) => folder.parent_id === parent)
}

/** The folder and all below it. */
export function subtreeOf(tree: FolderTree | null, root: string): Set<string> {
  const found = new Set([root])
  const stack = [root]
  while (stack.length) {
    const id = stack.pop()!
    for (const child of children(tree, id)) {
      if (!found.has(child.id)) {
        found.add(child.id)
        stack.push(child.id)
      }
    }
  }
  return found
}

/** The way from the top to the folder: "Verein › Sommerfest 2027". */
export function pathOf(tree: FolderTree | null, id: string): Folder[] {
  const byId = new Map((tree?.folders ?? []).map((folder) => [folder.id, folder]))
  const path: Folder[] = []
  let at = byId.get(id)
  while (at && path.length < 200) {
    path.unshift(at)
    at = at.parent_id ? byId.get(at.parent_id) : undefined
  }
  return path
}

/** All folders, each after its parent, with its depth (the move dialog). */
export function flatTree(tree: FolderTree | null): { folder: Folder; depth: number }[] {
  const out: { folder: Folder; depth: number }[] = []
  const walk = (parent: string | null, depth: number) => {
    for (const folder of children(tree, parent)) {
      out.push({ folder, depth })
      walk(folder.id, depth + 1)
    }
  }
  walk(null, 0)
  return out
}

/** How far a row of this depth stands in, as in nexnotes: 14 px a step, after the fifth only 5 more. */
export function indent(depth: number): number {
  return 4 + Math.min(depth, 5) * 14 + Math.max(0, depth - 5) * 5
}

/** The number of a folder, as in nexnotes: its own designs, with subfolders also all designs below in brackets. */
/** The designs right in the folder, and in brackets all of them with its subfolders: only when that says more. */
export function countLabel(folder: Pick<Folder, 'designs' | 'designs_total'>): string {
  return folder.designs_total !== folder.designs ? `${folder.designs} (${folder.designs_total})` : String(folder.designs)
}

/** What the count of a folder says in words, for the folder's title and for a screen reader: "2 Designs", or "2 direkt
 * in diesem Ordner, 5 mit allen Unterordnern" when the subfolders add designs. */
export function countWords(folder: Pick<Folder, 'designs' | 'designs_total'>, t: TFunction): string {
  return folder.designs_total !== folder.designs ? t('designs.folders.countBoth', { here: folder.designs, all: folder.designs_total }) : t('designs.count.designs', { count: folder.designs })
}
