import { ApiError } from '../../api/client'
import i18n from '../../i18n'

/** What a .nexdesign file holds more of than nexdesign takes: the `reason` of the server's `file_too_large`. */
const REASONS = ['images', 'fonts', 'unpacked', 'entries']

/**
 * The sentence for a .nexdesign file the server would not open or write because of its size or what it holds, with the
 * limit the server sends along; null for any other problem. `file` names the file being opened.
 */
export function fileRefusal(error: unknown, way: 'open' | 'save' | 'saveTemplate', file = ''): string | null {
  if (!(error instanceof ApiError) || error.code !== 'file_too_large') return null
  const reason = typeof error.values.reason === 'string' && REASONS.includes(error.values.reason) ? error.values.reason : null
  const key = keyFor(way, reason)
  return key && i18n.exists(key) ? i18n.t(key, { ...error.values, file }) : null
}

/** A design can lose images or fonts to fit; a template can only be named, there is nothing to take out of it here. */
function keyFor(way: 'open' | 'save' | 'saveTemplate', reason: string | null): string {
  if (!reason) return way === 'open' ? 'gallery.files.tooLarge' : ''
  if (way === 'open') return `gallery.files.cannotOpen.${reason}`
  if (way === 'save') return `gallery.files.cannotSave.${reason}`
  return `gallery.files.cannotSaveTemplate.${reason}`
}
