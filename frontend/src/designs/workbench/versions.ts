/**
 * Times of versions: "Heute, 10:42", "Gestern, 18:03", "5. Dez., 14:20", and with the year for
 * an earlier one ("5. Dez. 2025, 14:20"). "Heute" and "Gestern" count in the device's time zone, by calendar day, so
 * midnight and a change of summer time land on the right day.
 */
type T = (key: string, values?: Record<string, unknown>) => string

function dayNumber(at: Date): number {
  // Calendar days in the device's zone: a local date at noon, so a 23- or 25-hour day still counts as one.
  return Math.round(new Date(at.getFullYear(), at.getMonth(), at.getDate(), 12).getTime() / 86_400_000)
}

export function clock(at: Date, language: string): string {
  return new Intl.DateTimeFormat(language, { hour: '2-digit', minute: '2-digit', hourCycle: language.startsWith('de') ? 'h23' : undefined }).format(at)
}

/** The date alone: "5. Dez." this year, "5. Dez. 2025" for an earlier one. */
export function shortDate(at: Date, now: Date, language: string): string {
  const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }
  if (at.getFullYear() !== now.getFullYear()) options.year = 'numeric'
  return new Intl.DateTimeFormat(language, options).format(at)
}

/** The time of a version as the list shows it; ``inline`` for the middle of a sentence ("von heute, 10:42"). */
export function versionTime(at: Date, now: Date, language: string, t: T, inline = false): string {
  const time = clock(at, language)
  const days = dayNumber(now) - dayNumber(at)
  if (days === 0) return t(inline ? 'workbench.history.todayLower' : 'workbench.history.today', { time })
  if (days === 1) return t(inline ? 'workbench.history.yesterdayLower' : 'workbench.history.yesterday', { time })
  return t('workbench.history.day', { date: shortDate(at, now, language), time })
}
