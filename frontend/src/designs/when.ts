/**
 * The last change on a tile: "vor 5 Min.", "gestern", "28. Nov.", from an earlier year
 * "28. Nov. 2025"; in the browser's time zone, worded by the browser for the page's language.
 */
export function changedWhen(value: string, lang: string, now: Date = new Date()): string {
  const at = new Date(value)
  if (Number.isNaN(at.getTime())) return value
  const relative = new Intl.RelativeTimeFormat(lang, { numeric: 'auto', style: 'short' })
  const minutes = Math.round((now.getTime() - at.getTime()) / 60000)
  const sameDay = at.toDateString() === now.toDateString()
  if (sameDay && minutes < 60) return relative.format(-Math.max(minutes, 0), 'minute')
  if (sameDay) return relative.format(-Math.floor(minutes / 60), 'hour')
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  if (at.toDateString() === yesterday.toDateString()) return relative.format(-1, 'day')
  const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }
  if (at.getFullYear() !== now.getFullYear()) options.year = 'numeric'
  return at.toLocaleDateString(lang, options)
}
