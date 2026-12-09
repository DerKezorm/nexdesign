/**
 * The ground a tile of "Elemente › Grafiken" lies on (``Picture.tsx``): light for dark and colourful graphics, dark for
 * very light ones, so every graphic shows in the light and the dark look.
 */
import { baseColor } from './element'

export const LIGHT_GROUND = '#f3f3f6'
export const DARK_GROUND = '#2b2b33'

/** Relative luminance of a colour (0 black … 1 white). */
export function luminance(color: string): number {
  const c = baseColor(color)
  const channel = (i: number) => {
    const v = parseInt(c.slice(1 + i * 2, 3 + i * 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2)
}

/** The ground of a tile for these colours: dark only when every colour is very light. */
export function groundFor(colors: string[]): string {
  const seen = colors.filter((one) => /^#[0-9a-f]{3,8}$/i.test(one))
  return seen.length && seen.every((one) => luminance(one) > 0.75) ? DARK_GROUND : LIGHT_GROUND
}
