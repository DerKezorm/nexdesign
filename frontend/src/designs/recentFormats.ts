/**
 * "Zuletzt benutzt" in the dialog "Neues Design": the last formats this browser made a design in, newest first, kept in
 * localStorage (nothing for the server to know). Only predefined formats; an own size is not remembered.
 */
import { FORMATS, formatOf, type Format } from './formats'

const KEY = 'nexdesign.recentFormats'
const MOST = 4

/** What "Beliebt" shows: the formats most designs start in. */
export const POPULAR = ['instagram-post', 'instagram-story', 'a4', 'flyer-a5', 'presentation-16-9', 'postcard-a6', 'folded-card-a5', 'youtube-thumbnail']

export function recentFormats(): Format[] {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown
    if (!Array.isArray(kept)) return []
    return kept.flatMap((key) => (typeof key === 'string' && formatOf(key) ? [formatOf(key)!] : [])).slice(0, MOST)
  } catch {
    return []
  }
}

export function rememberFormat(key: string): void {
  if (!formatOf(key)) return
  try {
    const next = [key, ...recentFormats().map((format) => format.key).filter((other) => other !== key)].slice(0, MOST)
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // storage full or switched off: nothing to remember
  }
}

export function popularFormats(): Format[] {
  return POPULAR.flatMap((key) => FORMATS.filter((format) => format.key === key))
}
