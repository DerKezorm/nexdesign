/**
 * The gallery and designs as files: `backend/app/routers/templates.py`.
 */
import { api, ApiError, clientFetch, upload } from '../../api/client'
import type { DesignSummary, Preview, Unit } from '../api'
import type { DesignDocument, DesignFormat } from '../model'

export const OCCASIONS = ['club', 'birthday', 'family', 'wedding', 'holiday', 'travel', 'sale', 'gastro', 'business', 'sport', 'event'] as const
export type Occasion = (typeof OCCASIONS)[number]

export type TemplateSummary = {
  id: string
  builtin: boolean
  name: string
  occasion: Occasion
  tags: string[]
  description: string
  format_key: string
  format_group: string
  width: number
  height: number
  unit: Unit
  pages: number
  source: string
  preview: Preview | null
  /** Who offered it (the operator after the account was deleted); null for a built-in one. */
  owner_name: string | null
  own: boolean
  may_withdraw: boolean
  created_at: string | null
  /** Only for the operator while the choice of the built-in drafts is pending. */
  picked?: boolean
  /** Marked with a star by the account. */
  favorite?: boolean
  /** It moves (animations, page durations): the filter "Bewegt", the play mark, the tile plays it. */
  animated?: boolean
}

export type TemplateFull = TemplateSummary & { document: DesignDocument }
export type Gallery = { items: TemplateSummary[]; total: number; selection?: { picked: number; of: number } }
export type GalleryQuery = { q?: string; group?: string; occasion?: string; offset?: number; limit?: number; favorites?: 'true'; animated?: 'true' }
export type OfferFacts = { own_photos: number; brand_fonts: number; source: string }

export const templatesApi = {
  gallery: (query: GalleryQuery) => api<Gallery>('/api/templates', { query: query as Record<string, string | number | undefined> }),
  view: (id: string) => api<TemplateFull>(`/api/templates/${id}`),
  offerFacts: (designId: string) => api<OfferFacts>(`/api/designs/${designId}/offer`),
  offer: (body: { design_id: string; name: string; occasion: Occasion; tags: string[]; description: string; request_id: string }) =>
    api<TemplateSummary>('/api/templates', { method: 'POST', body }),
  withdraw: (id: string) => api<void>(`/api/templates/${id}/withdraw`, { method: 'POST' }),
  restore: (id: string) => api<TemplateSummary>(`/api/templates/${id}/restore`, { method: 'POST' }),
  use: (id: string, request_id: string) => api<DesignSummary>(`/api/templates/${id}/use`, { method: 'POST', body: { request_id } }),
  /** Pages of a template for an open design, fitted to its format, images copied into the account. */
  pages: (id: string, design_id: string, pages?: number[]) =>
    api<{ format: DesignDocument['format']; pages: DesignDocument['pages'] }>(`/api/templates/${id}/pages`, { method: 'POST', body: { design_id, pages: pages ?? null } }),
  pick: (id: string, picked: boolean) => api<{ picked: boolean; count: number }>(`/api/templates/${id}/pick`, { method: 'PUT', body: { picked } }),
}

/** The same format: the same key, or the same size in the same unit (an own size). */
export function sameFormat(template: Pick<TemplateSummary, 'format_key' | 'width' | 'height' | 'unit'>, format: DesignFormat): boolean {
  if (template.format_key && template.format_key === format.key) return true
  return template.unit === format.unit && template.width === format.width && template.height === format.height
}

export type Opened = { kind: 'design'; design: DesignSummary } | { kind: 'template'; template: TemplateSummary }

export const filesApi = {
  open: (file: Blob, query: { mode: 'design' | 'template'; folder_id?: string; request_id: string }, onProgress?: (part: number) => void) =>
    upload<Opened>('/api/files/open', query, file, onProgress, { 'Content-Type': 'application/octet-stream' }),
  /** The file of a design or a template, as the browser downloads it. */
  async fetch(path: string): Promise<{ blob: Blob; name: string }> {
    const answer = await clientFetch(path, {})
    if (!answer.ok) {
      let code = 'internal_error'
      let detail: Record<string, unknown> = {}
      try {
        const body = (await answer.json()) as { detail?: Record<string, unknown> }
        detail = body.detail ?? {}
        if (typeof detail.code === 'string') code = detail.code
      } catch {
        // no JSON
      }
      throw new ApiError(answer.status, code, detail)
    }
    const header = answer.headers.get('content-disposition') ?? ''
    const star = /filename\*=UTF-8''([^;]+)/i.exec(header)
    const plain = /filename="([^"]+)"/i.exec(header)
    const name = star ? decodeURIComponent(star[1]) : plain ? plain[1] : 'design.nexdesign'
    return { blob: await answer.blob(), name }
  },
}

/** Words typed with commas, cleaned like the server does. */
export function splitTags(text: string): string[] {
  const found: string[] = []
  for (const part of text.split(',')) {
    const tag = part.trim()
    if (tag && !found.some((other) => other.toLocaleLowerCase() === tag.toLocaleLowerCase())) found.push(tag)
  }
  return found
}
