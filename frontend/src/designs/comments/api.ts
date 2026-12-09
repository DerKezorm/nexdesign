/** Comments on a design (Werkzeugleisten): threads on an element or a page, with answers. */
import { api } from '../../api/client'
import type { Element } from '../model'
import { plainText, textOf } from '../render/text'
import { kindKey } from '../workbench/ops'

export type CommentPerson = { id: number; name: string; avatar: string | null }

export type CommentItem = {
  id: string
  page_id: string
  element_id: string | null
  /** None for a deleted account. */
  author: CommentPerson | null
  text: string
  created_at: string
  edited: boolean
  mine: boolean
  can_delete: boolean
}

export type CommentThread = CommentItem & { resolved: boolean; answers: CommentItem[] }

type Listing = { comments: CommentThread[] }

export const commentsApi = {
  list: (design: string) => api<Listing>(`/api/designs/${design}/comments`),
  add: (design: string, body: { page_id?: string; element_id?: string | null; parent_id?: string; text: string }) =>
    api<Listing>(`/api/designs/${design}/comments`, { method: 'POST', body }),
  change: (design: string, comment: string, body: { text?: string; resolved?: boolean }) =>
    api<Listing>(`/api/designs/${design}/comments/${comment}`, { method: 'PATCH', body }),
  remove: (design: string, comment: string) => api<Listing>(`/api/designs/${design}/comments/${comment}`, { method: 'DELETE' }),
}

/** Open threads per element, for the count on the floating bar. */
export function openCounts(threads: readonly CommentThread[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const thread of threads) {
    if (thread.resolved || !thread.element_id) continue
    counts.set(thread.element_id, (counts.get(thread.element_id) ?? 0) + 1)
  }
  return counts
}

/** The threads in the order of the side part: the shown page first, open before done, oldest first within. */
export function ordered(threads: readonly CommentThread[], pageIds: readonly string[], shownPage: string, withDone: boolean): CommentThread[] {
  const place = (thread: CommentThread) => (thread.page_id === shownPage ? -1 : Math.max(0, pageIds.indexOf(thread.page_id)))
  return threads
    .filter((thread) => withDone || !thread.resolved)
    .map((thread, index) => ({ thread, index }))
    .sort((a, b) => place(a.thread) - place(b.thread) || Number(a.thread.resolved) - Number(b.thread.resolved) || a.index - b.index)
    .map(({ thread }) => thread)
}

export const COMMENT_MOST = 2000

/** The name of an element as the layers show it: kind and the start of its text or its name. */
export function elementLabel(element: Element, t: (key: string) => string): string {
  const name = element.type === 'text' ? plainText(textOf(element).paragraphs).replace(/\s+/g, ' ').trim().slice(0, 40) : element.name?.trim()
  return name ? `${t(kindKey(element.type))} · ${name}` : t(kindKey(element.type))
}
