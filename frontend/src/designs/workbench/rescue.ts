/**
 * Changes the server has not confirmed yet are kept in this browser too (IndexedDB), per account and design, until
 * the server has them. When the window goes before that (the tab closed, the app sent away on an iPad and ended
 * there, the connection gone), the next opening of the same design offers them again: taken into the design when
 * nobody changed it meanwhile, otherwise as a copy (never over somebody else's work).
 */
import type { DesignDocument } from '../model'

export type Kept = { doc: DesignDocument; base: number | undefined; at: number }

/** Where kept changes lie; the browser's IndexedDB, or a map in tests. */
export type Shelf = {
  get(key: string): Promise<Kept | null>
  put(key: string, kept: Kept): Promise<void>
  delete(key: string): Promise<void>
}

const DB_NAME = 'nexdesign-unsaved'
const STORE = 'designs'

let opening: Promise<IDBDatabase | null> | null = null

function database(): Promise<IDBDatabase | null> {
  if (opening) return opening
  opening = new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null)
      const request = indexedDB.open(DB_NAME, 1)
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE)
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => resolve(null)
      request.onblocked = () => resolve(null)
    } catch {
      // A private window or a browser without IndexedDB: nothing is kept, the rest works as before.
      resolve(null)
    }
  })
  return opening
}

function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  return database().then(
    (db) =>
      new Promise<T | null>((resolve) => {
        if (!db) return resolve(null)
        try {
          const request = work(db.transaction(STORE, mode).objectStore(STORE))
          request.onsuccess = () => resolve(request.result ?? null)
          request.onerror = () => resolve(null)
        } catch {
          resolve(null)
        }
      }),
  )
}

/** The browser's shelf; every way fails quietly (then nothing is kept). */
export const browserShelf: Shelf = {
  get: (key) => run<Kept>('readonly', (store) => store.get(key) as IDBRequest<Kept>).then((kept) => (kept && kept.doc ? kept : null)),
  put: (key, kept) => run('readwrite', (store) => store.put(kept, key)).then(() => undefined),
  delete: (key) => run('readwrite', (store) => store.delete(key)).then(() => undefined),
}

export function keptKey(account: number | string | null, design: string): string {
  return `${account ?? 'nobody'}:${design}`
}

/** JSON with sorted keys: two documents with the same content in another order are the same. */
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stable(item)}`).join(',')}}`
  }
  return JSON.stringify(value)
}

/** What to do with what was kept, next to the design as the server has it now: nothing (the server has it), take it
 * into the design (nobody changed it since, and this window edits) or offer it as a copy. */
export function rescueChoice(kept: Kept | null, server: { document: DesignDocument; revision: number }, editing: boolean): 'none' | 'take' | 'copy' {
  if (!kept) return 'none'
  if (stable(kept.doc) === stable(server.document)) return 'none'
  return editing && kept.base === server.revision ? 'take' : 'copy'
}

const WRITE_PAUSE_MS = 400

/** The kept state of one design in one window: written a moment after the last change, dropped once the server has
 * everything. */
export class KeptChanges {
  private timer: number | undefined
  private next: Kept | null = null
  private readonly key: string
  private readonly shelf: Shelf

  constructor(key: string, shelf: Shelf = browserShelf) {
    this.key = key
    this.shelf = shelf
  }

  keep(doc: DesignDocument, base: number | undefined): void {
    this.next = { doc, base, at: Date.now() }
    window.clearTimeout(this.timer)
    this.timer = window.setTimeout(() => this.now(), WRITE_PAUSE_MS)
  }

  /** What waits to be written goes onto the shelf at once (the window is going away). */
  now(): void {
    window.clearTimeout(this.timer)
    const kept = this.next
    this.next = null
    if (kept) void this.shelf.put(this.key, kept)
  }

  drop(): void {
    window.clearTimeout(this.timer)
    this.next = null
    void this.shelf.delete(this.key)
  }
}
