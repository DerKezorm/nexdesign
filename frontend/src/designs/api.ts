/**
 * The server's designs, folders and trash: `backend/app/routers/designs.py`.
 */
import { api, clientFetch, send, upload } from '../api/client'
import type { DesignDocument, Element } from './model'

/** A save that stands still this long while it sends is given up (and tried again by the saver). */
export const SAVE_STALL_MS = 30_000
/** How long the server may take to answer once the whole document is there. */
export const SAVE_ANSWER_MS = 60_000
type SaveAnswer = { revision: number; updated_at: string; pages: number; source: string }
/** Browsers let a request outlive the page only up to 64 KB, counted in bytes of the body (headers aside). */
export const KEEPALIVE_MAX_BYTES = 60_000

export type Unit = 'px' | 'mm' | 'in'

export type PreviewElement = {
  id: string
  type: string
  x: number
  y: number
  width: number
  height: number
  rotation?: number
  opacity?: number
  fill?: unknown
  children?: PreviewElement[]
  [key: string]: unknown
}

/** The first page as a tile draws it; ``animation`` and ``duration`` of the page when it moves (a tile plays it). */
export type Preview = { width: number; height: number; background: string; fill?: unknown; elements: PreviewElement[]; animation?: unknown; duration?: number }

export type DesignSummary = {
  id: string
  name: string
  folder_id: string | null
  folder_name: string | null
  format_key: string
  format_group: string
  width: number
  height: number
  unit: Unit
  pages: number
  source: string
  created_at: string
  updated_at: string
  preview: Preview | null
  shared_with: string[]
  guest_link: boolean
  /** What the account may do with it: "owner", or the level of a share; given in "Mit mir geteilt"
   * and by the workbench. */
  level?: Level
  /** Whose it is, in "Mit mir geteilt". */
  owner?: string
  /** Marked with a star by the account (in "Meine Designs", a folder, "Mit mir geteilt"). */
  favorite?: boolean
}

export type FavoriteKind = 'design' | 'template'

export const favoritesApi = {
  mark: (kind: FavoriteKind, id: string, favorite: boolean) =>
    api<{ favorite: boolean }>(`/api/favorites/${kind}/${encodeURIComponent(id)}`, { method: 'PUT', body: { favorite } }),
}

/** The account's level at a design or folder: its own, or what a share gives. */
export type Level = 'owner' | 'manage' | 'edit' | 'read'

export function mayEdit(level: Level | undefined): boolean {
  return level === undefined || level !== 'read'
}

export function mayShare(level: Level | undefined): boolean {
  return level === undefined || level === 'owner' || level === 'manage'
}

export function isOwn(level: Level | undefined): boolean {
  return level === undefined || level === 'owner'
}

export type DesignFull = DesignSummary & { document: DesignDocument; revision: number }

/** What a folder carries besides its name: a symbol of the kit's catalogue and a colour (a key of `FOLDER_COLORS` or
 *  `#rrggbb`); empty is the folder symbol and no colour. */
export type FolderLook = { icon: string; color: string }
export type Folder = FolderLook & { id: string; parent_id: string | null; name: string; designs: number; designs_total: number }
export type FolderTree = { folders: Folder[]; designs: number; trash: number; trash_days: number; shared: number; brands?: number }
export type Impact = { folders: number; designs: number; trash_days: number }

export type Origin = { name: string | null; gone: boolean }
export type TrashEntry =
  | (DesignSummary & { kind: 'design'; trashed_at: string; days_left: number; origin: Origin })
  | (FolderLook & { kind: 'folder'; id: string; name: string; designs: number; trashed_at: string; days_left: number; origin: Origin })
  /** A brand set: the same trash with the same period. */
  | { kind: 'brand'; id: string; name: string; colors: string[]; trashed_at: string; days_left: number; origin: Origin }

export type Sort = 'updated' | 'created' | 'name'
export type View = 'tiles' | 'list'
/** `single_keys`: the workbench's shortcuts of one letter; on unless switched off (missing from an older server: on). */
export type Prefs = { sort: Sort; view: View; tool: string; single_keys?: boolean }

/** A format by its key or an own size. */
export type FormatChoice = { format_key: string | null; width?: number; height?: number; unit?: Unit }

export type ListQuery = { folder?: string; q?: string; group?: string; sort?: Sort; offset?: number; limit?: number; favorites?: 'true' }

export const designsApi = {
  tree: () => api<FolderTree>('/api/folders'),
  createFolder: (name: string, parent_id: string | null) =>
    api<Folder>('/api/folders', { method: 'POST', body: { name, parent_id } }),
  renameFolder: (id: string, name: string) => api<Folder>(`/api/folders/${id}`, { method: 'PATCH', body: { name } }),
  styleFolder: (id: string, look: Partial<FolderLook>) => api<Folder>(`/api/folders/${id}`, { method: 'PATCH', body: look }),
  moveFolder: (id: string, folder_id: string | null) =>
    api<Folder>(`/api/folders/${id}/move`, { method: 'POST', body: { folder_id } }),
  impact: (id: string) => api<Impact>(`/api/folders/${id}/impact`),
  trashFolder: (id: string) => api<{ folders: number; designs: number }>(`/api/folders/${id}/trash`, { method: 'POST' }),

  list: (query: ListQuery) =>
    api<{ items: DesignSummary[]; total: number }>('/api/designs', { query: query as Record<string, string | number | undefined> }),
  create: (body: FormatChoice & { name: string; folder_id: string | null; request_id: string; elements?: Element[] }) =>
    api<DesignSummary>('/api/designs', { method: 'POST', body }),
  read: (id: string) => api<DesignFull>(`/api/designs/${id}`),
  rename: (id: string, name: string) => api<DesignSummary>(`/api/designs/${id}`, { method: 'PATCH', body: { name } }),
  move: (id: string, folder_id: string | null) =>
    api<DesignSummary>(`/api/designs/${id}/move`, { method: 'POST', body: { folder_id } }),
  copy: (id: string, name: string, request_id: string, document?: DesignDocument) =>
    api<DesignSummary>(`/api/designs/${id}/copy`, { method: 'POST', body: { name, request_id, ...(document ? { document } : {}) } }),
  /** The workbench's document adapted to another format ("Im Design ändern"); nothing is stored. */
  adapt: (id: string, body: FormatChoice & { document: DesignDocument }) =>
    api<{ document: DesignDocument }>(`/api/designs/${id}/adapt`, { method: 'POST', body }),
  reformat: (id: string, body: FormatChoice & { name: string; request_id: string }) =>
    api<DesignSummary>(`/api/designs/${id}/reformat`, { method: 'POST', body }),
  /** Saving the document. It is given up only when it stands still (no byte goes out for a while, or no answer once
   * all is there), never for being long: a large design over a slow line takes its time. The saver tries again. A
   * last save while the window goes (``leaving``) may outlive the page (fetch's keepalive) when the browser lets it,
   * that is when its body is small enough. */
  save: (id: string, document: DesignDocument, session?: string, base_revision?: number, source?: 'canva', leaving = false) => {
    const body = { document, session, base_revision, ...(source ? { source } : {}) }
    const text = JSON.stringify(body)
    const path = `/api/designs/${id}/document`
    if (leaving && new TextEncoder().encode(text).length < KEEPALIVE_MAX_BYTES) return api<SaveAnswer>(path, { method: 'PUT', body, keepalive: true })
    return send<SaveAnswer>('PUT', path, text, { stallMs: SAVE_STALL_MS, answerMs: SAVE_ANSWER_MS })
  },
  trash: (id: string) => api<{ id: string }>(`/api/designs/${id}/trash`, { method: 'POST' }),

  trashList: () => api<{ entries: TrashEntry[]; trash_days: number }>('/api/trash'),
  restore: (kind: TrashEntry['kind'], id: string) =>
    api<{ kind: string; id: string; folder_id: string | null; name?: string }>(`/api/trash/${kind}/${id}/restore`, { method: 'POST' }),
  purge: (kind: TrashEntry['kind'], id: string) => api<void>(`/api/trash/${kind}/${id}`, { method: 'DELETE' }),
  emptyTrash: () => api<{ removed: number }>('/api/trash', { method: 'DELETE' }),

  prefs: () => api<Prefs>('/api/design-prefs'),
  savePrefs: (changes: Partial<Prefs>) => api<Prefs>('/api/design-prefs', { method: 'PUT', body: changes }),
}

/** One id for one click: a second request with it gets the first answer. */
export function requestId(): string {
  const bytes = new Uint8Array(12)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

// ---- Fonts -------------------------------------------------------------------------------------------------

/** A font of the catalogue: family, kind, the weights of the upright and the italic faces. */
export type FontKind = 'serif' | 'sans' | 'hand' | 'display' | 'mono'
export type FontEntry = [string, FontKind, number[], number[]]
export type FontListing = { fonts: FontEntry[]; online: boolean; recent: string[]; uploaded?: { family: string; name: string; file_name: string }[] }

export const fontsApi = {
  listing: () => api<FontListing>('/api/fonts'),
  use: (family: string) => api<{ recent: string[] }>('/api/fonts/recent', { method: 'PUT', body: { family } }),
}

// ---- Images ------------------------------------------------------------------------------------------------

/** Where a stock photo comes from: service, author, licence and the addresses to them (http(s) only). */
export type StockOrigin = { service: 'openverse' | 'pexels' | 'pixabay' | 'unsplash'; author?: string; author_url?: string; license?: string; license_url?: string; page_url?: string }

export type ImageInfo = { id: string; name: string; kind: string; width: number; height: number; source: string; credit: string; created_at: string; origin?: StockOrigin | null; kept?: boolean }

export const imagesApi = {
  list: (offset = 0, limit = 60) => api<{ items: ImageInfo[]; total: number }>('/api/images', { query: { offset, limit } }),
  info: (id: string) => api<ImageInfo>(`/api/images/${id}`),
  upload: (file: Blob, name: string, onProgress?: (part: number) => void) =>
    upload<ImageInfo>('/api/images', {}, file, onProgress, { 'X-File-Name': encodeURIComponent(name), 'Content-Type': 'application/octet-stream' }),
  /** The cut-out of a photo: drawn in designs, not in "Meine Bilder". */
  uploadHidden: (file: Blob, name: string) => upload<ImageInfo>('/api/images', { hidden: 'true' }, file, undefined, { 'X-File-Name': encodeURIComponent(name), 'Content-Type': 'application/octet-stream' }),
  remove: (id: string) => api<void>(`/api/images/${id}`, { method: 'DELETE' }),
  restore: (id: string) => api<ImageInfo>(`/api/images/${id}/restore`, { method: 'POST' }),
}

// ---- Stock photos ----------------------------------------------------------------------------------------

export type StockService = StockOrigin['service']
export type StockKeyed = Exclude<StockService, 'openverse'>
export type StockHit = {
  id: string
  source: StockService
  width: number
  height: number
  thumb: string
  author: string
  author_url: string
  license: string
  license_url: string
  page_url: string
  title: string
}
export type StockFound = { items: StockHit[]; failed: StockService[]; more: boolean; sources: StockService[] }
export type StockKeyState = { set: boolean; last4: string; state: 'ok' | 'refused' | 'pending' | null }

export const stockApi = {
  sources: () => api<{ sources: StockService[]; online: boolean }>('/api/stock/sources'),
  search: (q: string, sources: StockService[], page = 1) => api<StockFound>('/api/stock/search', { query: { q, page, sources: sources.join(',') } }),
  take: (hit: StockHit, design: string) => api<ImageInfo>('/api/stock/take', { method: 'POST', body: { source: hit.source, id: hit.id, design } }),
  card: () => api<{ services: Record<StockKeyed, StockKeyState> }>('/api/server/stock'),
  recheck: (service: StockKeyed) => api<{ services: Record<StockKeyed, StockKeyState> }>(`/api/server/stock/${service}/check`, { method: 'POST' }),
  setKey: (service: StockKeyed, key: string) =>
    api<{ services: Record<StockKeyed, StockKeyState> }>(`/api/server/stock/${service}`, { method: 'PUT', body: { key } }),
}

// ---- Versions and the editing lock ------------------------------------------------------------------------

export type Holder = { name: string; account_id: number; same: boolean }
export type LockState = { mode: 'edit' | 'view'; holder: Holder | null; trashed_by: string | null; revision: number; level?: Level }
export type VersionItem = { id: string; created_at: string; author: string; preview: Preview | null }

export const versionsApi = {
  open: (id: string, session: string) => api<LockState>(`/api/designs/${id}/open`, { method: 'POST', body: { session } }),
  beat: (id: string, session: string, input: boolean) => api<LockState>(`/api/designs/${id}/beat`, { method: 'POST', body: { session, input } }),
  take: (id: string, session: string) => api<LockState>(`/api/designs/${id}/take`, { method: 'POST', body: { session } }),
  /** The window leaves (also while the page goes away): the lock ends at once, the request outlives the page. */
  release: (id: string, session: string) =>
    clientFetch(`/api/designs/${id}/release`, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ session }) }).catch(() => undefined),
  list: (id: string, offset = 0, limit = 50) => api<{ items: VersionItem[]; total: number; now: { author: string } }>(`/api/designs/${id}/versions`, { query: { offset, limit } }),
  read: (id: string, version: string) => api<VersionItem & { document: DesignDocument }>(`/api/designs/${id}/versions/${version}`),
  restore: (id: string, version: string, session: string) => api<DesignFull>(`/api/designs/${id}/versions/${version}/restore`, { method: 'POST', body: { session } }),
  copy: (id: string, version: string, name: string, request_id: string) =>
    api<DesignSummary>(`/api/designs/${id}/versions/${version}/copy`, { method: 'POST', body: { name, request_id } }),
}
