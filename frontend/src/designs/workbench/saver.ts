/**
 * Saving without a button and waiting when the server is away: every change counts as one that waits; a short pause
 * after the last one the whole document goes to the server. Without a connection (or with a full disk, or a session that ran out) the changes keep waiting and go by
 * themselves once the server answers again; "Erneut versuchen" tries at once.
 *
 * Every save names the window (its session) and the revision it started from: when somebody else
 * edits now or has changed the design meanwhile, the waiting changes go into a copy instead (`onLost`).
 */
import { ApiError } from '../../api/client'
import { designsApi } from '../api'
import type { DesignDocument } from '../model'

export type SaveProblem = null | 'offline' | 'full' | 'session' | 'refused'
export type SaveState = { waiting: number; sending: boolean; problem: SaveProblem; error: unknown }

const PAUSE_MS = 700
const RETRY_MS = [3000, 6000, 15000, 30000]

/** Where waiting changes are kept besides the memory of the page (``rescue.ts``). */
export type Keeper = { keep(doc: DesignDocument, base: number | undefined): void; now(): void; drop(): void; sent?(doc: DesignDocument): void }

export class Saver {
  private latest: DesignDocument | null = null
  private waiting = 0
  private sending = false
  private problem: SaveProblem = null
  private error: unknown = null
  private timer: number | undefined
  private tries = 0
  private flushes: Array<() => void> = []
  private readonly listeners = new Set<(state: SaveState) => void>()
  private readonly id: string
  private readonly session: string
  private revision: number | undefined
  private readonly onLost: (doc: DesignDocument, name: string) => void
  private paused = false
  private stopped = false
  /** The workbench went: nothing is planned any more, only the one last save goes out. */
  private closed = false
  /** The revision the last answer "a newer state of this window's own" named: named twice, nothing moves on. */
  private ownSeen: number | null = null
  /** The save on its way, settled or not. */
  private asking: Promise<unknown> = Promise.resolve()
  /** Set once something from Canva was pasted: every later save marks the design. */
  private source: 'canva' | undefined
  private readonly keeper: Keeper | null

  constructor(id: string, session: string, revision?: number, onLost: (doc: DesignDocument, name: string) => void = () => undefined, keeper: Keeper | null = null) {
    this.id = id
    this.session = session
    this.revision = revision
    this.onLost = onLost
    this.keeper = keeper
    window.addEventListener('online', this.retry)
  }

  /** A new starting point: after restoring a version or getting the design back from somebody else. */
  rebase(revision: number): void {
    this.revision = revision
  }

  /** A version was brought back on the server: that is the state now, nothing waits any more (and nothing kept in
   * this browser stands for this window). */
  restored(revision: number): void {
    window.clearTimeout(this.timer)
    this.revision = revision
    this.latest = null
    this.waiting = 0
    this.problem = null
    this.error = null
    this.tries = 0
    this.ownSeen = null
    this.keeper?.drop()
    this.settle()
    this.emit()
  }

  /** Something from Canva came in: the design gets the mark with its next save. */
  markCanva(): void {
    this.source = 'canva'
  }

  /** The revision this window's state rests on. */
  base(): number | undefined {
    return this.revision
  }

  /** While the window only looks, nothing goes out (the changes keep waiting for the copy). */
  pause(paused: boolean): void {
    this.paused = paused
    if (!paused && this.waiting) this.schedule(0)
  }

  /** The workbench is there: also after it was taken down and set up again with the same saver, as a development
   * build does once with every effect. What waits goes out as before. */
  open(): void {
    if (!this.closed) return
    this.closed = false
    window.addEventListener('online', this.retry)
    if (this.waiting && !this.sending) this.schedule(this.problem ? this.retryDelay() : PAUSE_MS)
  }

  /** The workbench goes; resolves once the last save has its answer (or none comes). */
  dispose(): Promise<void> {
    this.closed = true
    window.removeEventListener('online', this.retry)
    window.clearTimeout(this.timer)
    return this.last()
  }

  /** The workbench could draw no more: what waits is kept in the browser (offered at the next opening, where it can
   * be thrown away) and nothing goes to the server any more, the state may be what broke it. */
  crashed(): void {
    this.stopped = true
    window.removeEventListener('online', this.retry)
    window.clearTimeout(this.timer)
    if (this.waiting) this.keeper?.now()
  }

  /** The window goes out of sight (another app, another tab): what waits is kept and goes out now. */
  hidden(): void {
    if (!this.waiting) return
    this.keeper?.now()
    void this.flush()
  }

  /** The page goes away: what waits is kept in the browser and goes out once more, as far as the browser lets it. */
  last(): Promise<void> {
    const settled = () => this.asking.then(() => undefined, () => undefined)
    if (!this.waiting || !this.latest || this.stopped) return settled()
    this.keeper?.now()
    if (this.paused) return settled()
    // A save on its way answers first (it may name a newer revision of this window's own); then the last one goes.
    if (this.sending) return settled().then(() => this.finalSave())
    return this.finalSave()
  }

  /** The one save that goes as the window goes, with what still waits; nobody hears its answer (the page may be gone),
   * the kept copy covers a save that does not arrive (a document too large to outlive the page, say). */
  private finalSave(): Promise<void> {
    if (!this.waiting || !this.latest || this.stopped) return Promise.resolve()
    this.keeper?.sent?.(this.latest)
    this.keeper?.now()
    this.asking = designsApi.save(this.id, this.latest, this.session, this.revision, this.source, true)
    return this.asking.then(() => undefined, () => undefined)
  }

  state(): SaveState {
    return { waiting: this.waiting, sending: this.sending, problem: this.problem, error: this.error }
  }

  subscribe(listener: (state: SaveState) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** How many changes wait for the server (the head, the question before leaving, signing out). */
  pending(): number {
    return this.waiting
  }

  change(doc: DesignDocument): void {
    this.latest = doc
    this.waiting += 1
    this.keeper?.keep(doc, this.revision)
    this.schedule(this.problem ? this.retryDelay() : PAUSE_MS)
    this.emit()
  }

  /** Everything out now; resolves once nothing waits or the server cannot be reached. */
  flush(): Promise<void> {
    if (!this.waiting || this.closed) return Promise.resolve()
    return new Promise((resolve) => {
      this.flushes.push(resolve)
      window.clearTimeout(this.timer)
      if (!this.sending) void this.send()
    })
  }

  readonly retry = (): void => {
    if (!this.waiting || this.closed) return
    this.tries = 0
    window.clearTimeout(this.timer)
    if (!this.sending) void this.send()
  }

  private retryDelay(): number {
    return RETRY_MS[Math.min(this.tries, RETRY_MS.length - 1)]
  }

  private schedule(delay: number): void {
    window.clearTimeout(this.timer)
    if (this.closed) return
    this.timer = window.setTimeout(() => {
      if (!this.sending) void this.send()
    }, delay)
  }

  private emit(): void {
    const state = this.state()
    for (const listener of [...this.listeners]) listener(state)
  }

  private settle(): void {
    const waiting = this.flushes
    this.flushes = []
    for (const resolve of waiting) resolve()
  }

  private async send(): Promise<void> {
    const doc = this.latest
    const count = this.waiting
    if (!doc || !count || this.paused || this.stopped) {
      this.settle()
      return
    }
    this.sending = true
    this.emit()
    try {
      this.keeper?.sent?.(doc)
      const asking = designsApi.save(this.id, doc, this.session, this.revision, this.source)
      this.asking = asking
      const saved = await asking
      this.revision = saved.revision
      this.waiting = Math.max(0, this.waiting - count)
      this.problem = null
      this.error = null
      this.tries = 0
      this.ownSeen = null
      // The server has everything, or what came meanwhile now rests on the new revision.
      if (!this.waiting) this.keeper?.drop()
      else if (this.latest) this.keeper?.keep(this.latest, this.revision)
    } catch (error) {
      this.error = error
      const own = error instanceof ApiError && error.code === 'design_changed' && error.values.mine === true && typeof error.values.revision === 'number'
      // Every such answer names a newer revision (a save of this window landed meanwhile); the same one twice would
      // mean going round without getting anywhere, and the changes become a copy.
      if (own && error.values.revision !== this.ownSeen) {
        // A save of this window landed although it seemed to fail (given up while it stood still, or its answer
        // lost): the server holds a state this window sent, and the newest state goes on top of it.
        this.ownSeen = error.values.revision as number
        this.revision = error.values.revision as number
        this.problem = null
        this.error = null
        if (this.latest) this.keeper?.keep(this.latest, this.revision)
      } else if (error instanceof ApiError && (error.code === 'design_changed' || error.code === 'design_locked')) {
        // Somebody else edits now or changed it meanwhile: the changes become a copy, nothing is lost; also not
        // what was changed while this save was on its way.
        const newest = this.latest ?? doc
        this.waiting = 0
        this.problem = null
        this.error = null
        this.sending = false
        this.settle()
        this.emit()
        this.onLost(newest, String(error.values.name ?? ''))
        return
      } else {
        if (error instanceof ApiError) {
          if (error.status === 507) this.problem = 'full'
          else if (error.status === 401) this.problem = 'session'
          else if (error.status >= 500 || error.status === 0) this.problem = 'offline'
          else this.problem = 'refused'
        } else {
          this.problem = 'offline'
        }
        this.tries += 1
      }
    } finally {
      this.sending = false
    }
    if (this.waiting && this.problem && this.problem !== 'refused') this.schedule(this.retryDelay())
    else if (this.waiting && !this.problem) this.schedule(0)
    if (!this.waiting || this.problem) this.settle()
    this.emit()
  }
}
