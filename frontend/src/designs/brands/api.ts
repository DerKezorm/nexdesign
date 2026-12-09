/**
 * Brand sets: `backend/app/routers/brands.py`. Sharing goes through the module's routes
 * (`/api/sharing/brand/…`), like designs and folders.
 */
import { api } from '../../api/client'
import type { Level } from '../api'

export type BrandLevel = Extract<Level, 'owner' | 'edit' | 'read'>
export type Role = 'heading' | 'subheading' | 'body' | ''
export type BrandFont = { id: string; family: string; role: Role; source: 'google' | 'upload'; name: string; file_name: string; cuts: number }
export type BrandSet = {
  id: string
  name: string
  level: BrandLevel
  own: boolean
  /** Whose it is, for a shared set ("von {Name}"). */
  owner: string
  /** With whom the owner shares it ("geteilt mit Anna (Bearbeiten)"). */
  shared_with: { name: string; level: 'read' | 'edit' }[]
  logos: { id: string; image: string }[]
  colors: { id: string; value: string }[]
  fonts: BrandFont[]
  updated_at: string
  used_at: string | null
}

const base = (id: string) => `/api/brands/${encodeURIComponent(id)}`

export const brandsApi = {
  list: () => api<{ sets: BrandSet[] }>('/api/brands'),
  get: (id: string) => api<BrandSet>(base(id)),
  create: (name: string) => api<BrandSet>('/api/brands', { method: 'POST', body: { name } }),
  rename: (id: string, name: string) => api<BrandSet>(`${base(id)}/name`, { method: 'PUT', body: { name } }),
  add: (id: string, kind: 'logo' | 'color' | 'font', value: string) => api<BrandSet>(`${base(id)}/items`, { method: 'POST', body: { kind, value } }),
  remove: (id: string, item: string) => api<BrandSet>(`${base(id)}/items/${encodeURIComponent(item)}`, { method: 'DELETE' }),
  role: (id: string, item: string, role: Role) => api<BrandSet>(`${base(id)}/items/${encodeURIComponent(item)}/role`, { method: 'PUT', body: { role } }),
  renameFont: (id: string, item: string, name: string) => api<BrandSet>(`${base(id)}/items/${encodeURIComponent(item)}/name`, { method: 'PUT', body: { name } }),
  uploadFont: (id: string, file: Blob, name: string) =>
    api<BrandSet>(`${base(id)}/fonts`, { method: 'POST', raw: file, headers: { 'X-File-Name': encodeURIComponent(name), 'Content-Type': 'application/octet-stream' } }),
  use: (id: string) => api<void>(`${base(id)}/use`, { method: 'POST' }),
  trash: (id: string) => api<{ id: string; name: string }>(`${base(id)}/trash`, { method: 'POST' }),
  restore: (id: string) => api<{ id: string }>(`/api/trash/brand/${encodeURIComponent(id)}/restore`, { method: 'POST' }),
}
