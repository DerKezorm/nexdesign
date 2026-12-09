/** The numbers of the timeline in "Animieren" (``TimeBar.tsx``): steps of 0.1 s, the stored values, the keys. */

export const BAR_STEP = 0.1

/** Seconds to tenths, without the float noise of 0.1 + 0.2. */
export const tenth = (seconds: number) => Math.round(seconds * 10) / 10

/** The values stored for a start and an end: ``from`` 0 and an end at the page's end are no own times (null). */
export function barValues(start: number, end: number, duration: number): { from: number | null; until: number | null } {
  const page = tenth(duration)
  const s = Math.min(Math.max(0, tenth(start)), tenth(page - BAR_STEP))
  const e = Math.min(Math.max(tenth(s + BAR_STEP), tenth(end)), page)
  return { from: s > 0 ? s : null, until: e < page ? e : null }
}

/** One handle moved by a key, or null for keys the bar leaves alone. */
export function barKey(key: string, shift: boolean, value: number, low: number, high: number): number | null {
  const step = shift ? 1 : BAR_STEP
  const next =
    key === 'ArrowLeft' || key === 'ArrowDown' ? value - step : key === 'ArrowRight' || key === 'ArrowUp' ? value + step : key === 'PageDown' ? value - 1 : key === 'PageUp' ? value + 1 : key === 'Home' ? low : key === 'End' ? high : null
  if (next === null) return null
  return Math.min(high, Math.max(low, tenth(next)))
}
