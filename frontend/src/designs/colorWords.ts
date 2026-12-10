/**
 * A colour by its word: a swatch is named "Hellblau, #93C5FD" rather than by its code alone. A few dozen plain names:
 * the greys and the blue greys (slate), brown, beige and olive (the dark yellows and limes), and each hue plain, light
 * and dark; a very light red is "Rosa". The code stays behind the word.
 */
import { useTranslation } from 'react-i18next'

const HUES: [number, string][] = [
  [12, 'red'],
  [40, 'orange'],
  [65, 'yellow'],
  [95, 'lime'],
  [160, 'green'],
  [195, 'teal'],
  [250, 'blue'],
  [290, 'violet'],
  [340, 'pink'],
  [360, 'red'],
]

function hsl(hex: string): { h: number; s: number; l: number } | null {
  const found = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!found) return null
  const [r, g, b] = [0, 2, 4].map((at) => parseInt(found[1].slice(at, at + 2), 16) / 255)
  const most = Math.max(r, g, b)
  const least = Math.min(r, g, b)
  const l = (most + least) / 2
  const d = most - least
  if (d === 0) return { h: 0, s: 0, l }
  const s = d / (1 - Math.abs(2 * l - 1))
  const h = most === r ? ((g - b) / d + 6) % 6 : most === g ? (b - r) / d + 2 : (r - g) / d + 4
  return { h: h * 60, s, l }
}

/** The key of the word for a colour (``lightBlue``), or null for what is no plain colour code. */
export function colorWord(hex: string): string | null {
  const found = hsl(hex)
  if (!found) return null
  const { h, s, l } = found
  if (s < 0.12 || l < 0.12 || l > 0.97) return l < 0.12 ? 'black' : l < 0.35 ? 'darkGray' : l < 0.65 ? 'gray' : l < 0.93 ? 'lightGray' : 'white'
  // A blue hardly coloured is a grey with a tinge of blue (slate).
  if (s < 0.3 && h >= 190 && h < 260) return l < 0.35 ? 'darkBlueGray' : l > 0.72 ? 'lightBlueGray' : 'blueGray'
  if (h >= 10 && h < 45 && l < 0.4) return 'brown'
  if (h >= 25 && h < 65 && l > 0.65 && s < 0.6) return 'beige'
  if (h >= 45 && h < 95 && l < 0.35) return 'olive'
  const hue = HUES.find(([until]) => h < until)?.[1] ?? 'red'
  if (hue === 'red' && l > 0.8) return 'lightPink'
  const up = hue[0].toUpperCase() + hue.slice(1)
  return l < 0.35 ? `dark${up}` : l > 0.72 ? `light${up}` : hue
}

/** The name of a swatch: its word and its code ("Hellblau, #93C5FD"); a code without a word stays the code. */
export function useSwatchName(): (hex: string) => string {
  const { t } = useTranslation()
  return (hex) => {
    const word = colorWord(hex)
    const code = hex.toUpperCase()
    return word ? `${t(`workbench.paint.words.${word}`)}, ${code}` : code
  }
}
