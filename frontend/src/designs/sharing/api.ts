/**
 * Sharing: "Mit mir geteilt", the mail switch of My account › Notifications and what the page for guests
 * reads (`backend/app/routers/sharing.py`); the dialog itself talks to the module's routes under `/api/sharing`.
 */
import { api } from '../../api/client'
import type { ShareRequest } from '../../vendor/nexteilen'
import type { DesignSummary, FolderLook, Level, Unit } from '../api'
import type { DesignDocument } from '../model'

export type SharedDesign = DesignSummary & { level: Level; owner: string }
export type SharedFolder = FolderLook & { id: string; name: string; owner: string; level: Level; designs_total: number }
export type SharedFolderPage = {
  folder: FolderLook & { id: string; name: string; level: Level; owner: string }
  path: { id: string; name: string }[]
  folders: (FolderLook & { id: string; name: string; designs_total: number })[]
  designs: SharedDesign[]
}

export type GuestDesign = {
  name: string
  owner: string
  pages: number
  format_key: string
  width: number
  height: number
  unit: Unit
  document: DesignDocument
  revision: number
}

export const sharedApi = {
  list: () => api<{ designs: SharedDesign[]; folders: SharedFolder[] }>('/api/shared'),
  folder: (id: string) => api<SharedFolderPage>(`/api/shared/folders/${encodeURIComponent(id)}`),
  shareMail: () => api<{ on: boolean }>('/api/me/share-mail'),
  setShareMail: (on: boolean) => api<{ on: boolean }>('/api/me/share-mail', { method: 'PUT', body: { on } }),
  /** Leaving a design or folder somebody shared: the module's way, the own person taken out. */
  leave: (kind: 'design' | 'folder' | 'brand', id: string, me: number) => api<void>(`/api/sharing/${kind}/${encodeURIComponent(id)}/people/${me}`, { method: 'DELETE' }),
  guest: (token: string) => api<GuestDesign>(`/api/guest/${encodeURIComponent(token)}`),
}

/** How the module's dialog calls the server: the app's client, with this tab's header and its errors. */
export const shareRequest: ShareRequest = <T,>(path: string, init?: Parameters<ShareRequest>[1]) => api<T>(path, init)
