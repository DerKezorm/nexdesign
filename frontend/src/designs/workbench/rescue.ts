/**
 * Changes the server has not confirmed yet are kept in this browser too (IndexedDB), per account, design and window,
 * until the server has them. When the window goes before that (the tab closed, the app sent away on an iPad and ended
 * there, the connection gone), the next window that edits the same design offers them: taken into the design when
 * nobody changed it meanwhile, otherwise as a copy (never over somebody else's work).
 *
 * Every window writes only its own entry. A window that is still open says so with a beat in `localStorage`; its
 * entry is never offered or deleted by another window, and a window that only looks offers nothing.
 */
import type { DesignDocument } from '../model'

/** ``sent``: fingerprints of the states this window sent on ``base`` without hearing that they landed. When the server
 * holds one of them, a save of this window landed after all and the kept state builds on it. */
export type Kept = { doc: DesignDocument; base: number | undefined; at: number; sent?: string[] }

/** How many sent states an entry remembers. */
const SENT_KEPT = 5

/** Where kept changes lie; the browser's IndexedDB, or a map in tests. */
export type Shelf = {
  get(key: string): Promise<Kept | null>
  put(key: string, kept: Kept): Promise<void>
  delete(key: string): Promise<void>
  /** Every entry whose key starts with `prefix`. */
  list(prefix: string): Promise<Array<{ key: string; kept: Kept }>>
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

/** The keys from `prefix` on up to the last one that starts with it. */
function startingWith(prefix: string): IDBKeyRange {
  return IDBKeyRange.bound(prefix, prefix + '\uffff')
}

/** The browser's shelf; every way fails quietly (then nothing is kept). */
export const browserShelf: Shelf = {
  get: (key) => run<Kept>('readonly', (store) => store.get(key) as IDBRequest<Kept>).then((kept) => (kept && kept.doc ? kept : null)),
  put: (key, kept) => run('readwrite', (store) => store.put(kept, key)).then(() => undefined),
  delete: (key) => run('readwrite', (store) => store.delete(key)).then(() => undefined),
  list: async (prefix) => {
    const keys = (await run<IDBValidKey[]>('readonly', (store) => store.getAllKeys(startingWith(prefix)))) ?? []
    const values = (await run<Kept[]>('readonly', (store) => store.getAll(startingWith(prefix)))) ?? []
    if (keys.length !== values.length) return []
    return keys.flatMap((key, index) => (typeof key === 'string' && values[index]?.doc ? [{ key, kept: values[index] }] : []))
  },
}

/** The entries of one account (`account:`), of one design (`account:design:`), of one window (all three). */
export function keptKey(account: number | string | null, design?: string, window?: string): string {
  return [account ?? 'nobody', design, window].filter((part) => part !== undefined).join(':') + (window === undefined ? ':' : '')
}

/** The window an entry belongs to: the last part of its key. */
export function windowOf(key: string): string {
  return key.slice(key.lastIndexOf(':') + 1)
}

// ---- Which windows are open ------------------------------------------------------------------------------------

const BEAT_PREFIX = 'nexdesign-window:'
/** How often an open window says so, and after how long without a beat it counts as gone. A tab out of sight may be
 * woken only once a minute by the browser, so gone means two minutes of silence (or a page that said goodbye). */
export const BEAT_MS = 20_000
export const GONE_MS = 120_000

export type Beats = { beat(window: string): void; end(window: string): void; alive(window: string): boolean }

/** The beats in `localStorage`, shared by all tabs of the browser; without it every other window counts as gone. */
export const browserBeats: Beats = {
  beat(window) {
    try {
      localStorage.setItem(BEAT_PREFIX + window, String(Date.now()))
    } catch {
      // Storage full or forbidden: the window counts as gone for the others, which only offer its changes earlier.
    }
  },
  end(window) {
    try {
      localStorage.removeItem(BEAT_PREFIX + window)
    } catch {
      // As above.
    }
  },
  alive(window) {
    try {
      const at = Number(localStorage.getItem(BEAT_PREFIX + window))
      return at > 0 && Date.now() - at < GONE_MS
    } catch {
      return false
    }
  },
}

/** Kept changes of a window that is gone, for the window `self` that edits the design now: the newest one. Entries of
 * windows still open are theirs alone. */
export async function offered(shelf: Shelf, account: number | null, design: string, self: string, beats: Beats = browserBeats): Promise<{ key: string; kept: Kept } | null> {
  const found = await shelf.list(keptKey(account, design))
  const gone = found.filter(({ key }) => windowOf(key) !== self && !beats.alive(windowOf(key)))
  gone.sort((a, b) => b.kept.at - a.kept.at)
  return gone[0] ?? null
}

/** The windows of this browser that kept changes of a design and are gone (no sign of life any more). */
export async function goneWindows(shelf: Shelf, account: number | null, design: string, self: string, beats: Beats = browserBeats): Promise<string[]> {
  const found = await shelf.list(keptKey(account, design))
  return [...new Set(found.map(({ key }) => windowOf(key)))].filter((window) => window && window !== self && !beats.alive(window))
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

/** A short mark of a document's content (53 bits of a string hash over its sorted JSON). */
export function fingerprint(doc: DesignDocument): string {
  const text = stable(doc)
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index)
    h1 = Math.imul(h1 ^ code, 2654435761)
    h2 = Math.imul(h2 ^ code, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36) + ':' + text.length
}

/** What to do with what was kept, next to the design as the server has it now: nothing (the server has it), take it
 * into the design (nobody changed it since, or the server holds a state this window sent and the kept one builds on
 * it) or offer it as a copy. A window that only looks offers nothing at all. */
export function rescueChoice(kept: Kept | null, server: { document: DesignDocument; revision: number }): 'none' | 'take' | 'copy' {
  if (!kept) return 'none'
  if (stable(kept.doc) === stable(server.document)) return 'none'
  if (kept.base === server.revision) return 'take'
  return kept.sent?.includes(fingerprint(server.document)) ? 'take' : 'copy'
}

/** Kept changes nobody took for this long go. */
export const KEEP_DAYS = 30

/** Away with the entries of windows that are gone and older than `KEEP_DAYS`, of one account. */
export async function sweep(shelf: Shelf, account: number | null, beats: Beats = browserBeats, now = Date.now()): Promise<void> {
  const oldest = now - KEEP_DAYS * 24 * 60 * 60 * 1000
  const found = await shelf.list(keptKey(account))
  await Promise.all(found.filter(({ key, kept }) => kept.at < oldest && !beats.alive(windowOf(key))).map(({ key }) => shelf.delete(key)))
}

/** Away with every entry of one design (it is not there any more) or of one account (it signed out). */
export async function dropAll(shelf: Shelf, account: number | null, design?: string): Promise<void> {
  const found = await shelf.list(keptKey(account, design))
  await Promise.all(found.map(({ key }) => shelf.delete(key)))
}

const WRITE_PAUSE_MS = 400

/** The kept state of one design in one window (its own entry): written a moment after the last change, dropped once
 * the server has everything. */
export class KeptChanges {
  private timer: number | undefined
  private next: Kept | null = null
  /** The entry as it stands (written or not), and what was sent on its base. */
  private last: Kept | null = null
  private sentOn: { base: number | undefined; prints: string[] } = { base: undefined, prints: [] }
  private readonly key: string
  private readonly shelf: Shelf

  constructor(key: string, shelf: Shelf = browserShelf) {
    this.key = key
    this.shelf = shelf
  }

  keep(doc: DesignDocument, base: number | undefined): void {
    // States sent on an older base landed (the base moved on): they say nothing about the new one.
    if (base !== this.sentOn.base) this.sentOn = { base, prints: [] }
    this.write({ doc, base, at: Date.now(), sent: this.sentOn.prints })
  }

  /** A state goes to the server on the entry's base; written with the entry. */
  sent(doc: DesignDocument): void {
    if (!this.last) return
    const print = fingerprint(doc)
    if (this.sentOn.prints.includes(print)) return
    this.sentOn = { base: this.sentOn.base, prints: [...this.sentOn.prints, print].slice(-SENT_KEPT) }
    this.write({ ...(this.next ?? this.last), sent: this.sentOn.prints })
  }

  private write(kept: Kept): void {
    this.next = kept
    this.last = kept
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
    this.last = null
    this.sentOn = { base: undefined, prints: [] }
    void this.shelf.delete(this.key)
  }
}
