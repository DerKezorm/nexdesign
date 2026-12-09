/**
 * The looks of an image ("Foto bearbeiten"): a ready filter with its strength, the
 * adjustments (light, colour, white balance, structure), a duotone and "Schwarzweiß". Worked out pixel by pixel on a
 * copy, the same in every browser and in the export; the original image never changes. Lengths (blur, sharpening,
 * clarity) are parts of the image's long side, so the small picture of the workbench and the full one of the export
 * look alike. The last results are kept, up to a budget of pixels.
 */

/** The three plain filters (kept for older documents) and the looks. */
export const LEGACY_FILTERS = ['warm', 'cool', 'bw'] as const
export const LOOK_FILTERS = ['fresh', 'sunny', 'golden', 'frost', 'night', 'faded', 'retro', 'film', 'vivid', 'drama', 'noir', 'pastel', 'mint', 'rose'] as const
export const FILTERS = ['original', ...LEGACY_FILTERS, ...LOOK_FILTERS] as const
export type FilterName = (typeof FILTERS)[number]

/** The adjustments beyond brightness, contrast and saturation; each from −100 to +100 (blur, sharpness from 0). */
export type Adjust = {
  temperature: number
  tint: number
  highlights: number
  shadows: number
  vibrance: number
  sharpness: number
  clarity: number
  blur: number
  vignette: number
}
export const ADJUST_KEYS = ['temperature', 'tint', 'highlights', 'shadows', 'vibrance', 'sharpness', 'clarity', 'blur', 'vignette'] as const
/** Which adjustments start at 0 and only go up. */
export const ONLY_UP: ReadonlySet<keyof Adjust> = new Set(['sharpness', 'blur'])
export const NO_ADJUST: Adjust = { temperature: 0, tint: 0, highlights: 0, shadows: 0, vibrance: 0, sharpness: 0, clarity: 0, blur: 0, vignette: 0 }

/** Two colours for the dark and the light parts of the image. */
export type Duotone = { dark: string; light: string }

export type ImageLook = {
  filter: FilterName
  /** How strong the filter is, 0 to 100. */
  strength: number
  brightness: number
  contrast: number
  saturation: number
  grayscale: boolean
  adjust: Adjust
  duotone: Duotone | null
}

export const PLAIN: ImageLook = { filter: 'original', strength: 100, brightness: 0, contrast: 0, saturation: 0, grayscale: false, adjust: NO_ADJUST, duotone: null }

/** A look: adjustments at full strength, and a colour laid over the image (``[r, g, b, part]``). */
type Preset = Partial<Adjust> & { brightness?: number; contrast?: number; saturation?: number; gray?: boolean; wash?: [number, number, number, number] }

const PRESETS: Record<(typeof LOOK_FILTERS)[number], Preset> = {
  fresh: { brightness: 4, contrast: 12, saturation: 12, vibrance: 22 },
  sunny: { temperature: 32, brightness: 8, highlights: 10, saturation: 10 },
  golden: { temperature: 45, tint: 8, contrast: 8, shadows: 12, wash: [255, 170, 70, 0.08] },
  frost: { temperature: -42, saturation: -15, brightness: 6, highlights: 8 },
  night: { temperature: -25, brightness: -12, contrast: 18, shadows: -15, wash: [30, 58, 138, 0.14] },
  faded: { contrast: -30, saturation: -25, shadows: 35, brightness: 6 },
  retro: { temperature: 20, saturation: -30, contrast: -10, vignette: 35, wash: [217, 160, 102, 0.12] },
  film: { contrast: 15, saturation: -10, highlights: -15, shadows: 12, vignette: 25, tint: 6 },
  vivid: { saturation: 40, contrast: 22, clarity: 20 },
  drama: { contrast: 40, clarity: 45, saturation: -20, vignette: 45, highlights: -20 },
  noir: { gray: true, contrast: 35, vignette: 30, clarity: 15 },
  pastel: { brightness: 14, contrast: -25, saturation: -10, wash: [255, 214, 232, 0.14] },
  mint: { tint: -22, temperature: -10, wash: [167, 243, 208, 0.1] },
  rose: { tint: 24, temperature: 10, wash: [253, 164, 175, 0.08] },
}

/** Ready duotones (dark, light). */
export const DUOTONES: Duotone[] = [
  { dark: '#1e1b4b', light: '#f472b6' },
  { dark: '#14141a', light: '#84cc16' },
  { dark: '#7c2d12', light: '#fde68a' },
  { dark: '#134e4a', light: '#a7f3d0' },
  { dark: '#312e81', light: '#fbbf24' },
  { dark: '#3f0d12', light: '#fecdd3' },
]

export function isPlain(look: ImageLook): boolean {
  return (
    (look.filter === 'original' || look.strength <= 0) &&
    !look.brightness &&
    !look.contrast &&
    !look.saturation &&
    !look.grayscale &&
    !look.duotone &&
    ADJUST_KEYS.every((key) => !look.adjust[key])
  )
}

type Source = CanvasImageSource & { width: number; height: number }

const cache = new Map<string, HTMLCanvasElement>()
const MAX = 48
/** About 160 MB of pixels at most; one result always stays, however large. */
const BUDGET = 40_000_000

function clamp(value: number): number {
  return value < 0 ? 0 : value > 255 ? 255 : value
}

function within(value: number, low = -100, high = 100): number {
  return Math.min(high, Math.max(low, value))
}

function smooth(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function rgbOf(hex: string): [number, number, number] {
  const clean = /^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : '000000'
  const n = parseInt(clean, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** The values the pixels are worked with: the person's own, plus the filter's at its strength. */
export function effective(look: ImageLook): { brightness: number; contrast: number; saturation: number; gray: boolean; adjust: Adjust; wash: [number, number, number, number] | null } {
  const preset = look.filter in PRESETS ? PRESETS[look.filter as keyof typeof PRESETS] : null
  const part = preset ? Math.min(100, Math.max(0, look.strength)) / 100 : 0
  const add = (own: number, extra: number | undefined, low = -100) => within(own + (extra ?? 0) * part, low)
  const adjust = {} as Adjust
  for (const key of ADJUST_KEYS) adjust[key] = add(look.adjust[key], preset?.[key], ONLY_UP.has(key) ? 0 : -100)
  return {
    brightness: add(look.brightness, preset?.brightness),
    contrast: add(look.contrast, preset?.contrast),
    saturation: add(look.saturation, preset?.saturation),
    gray: look.grayscale || (!!preset?.gray && part >= 0.5),
    adjust,
    wash: preset?.wash ? [preset.wash[0], preset.wash[1], preset.wash[2], preset.wash[3] * part] : null,
  }
}

/** Works the colour part of the look into the pixels of ``data`` (RGBA): everything but blur, sharpness, clarity,
 * vignette and duotone, which need the neighbours or the place of a pixel (``process``). */
export function apply(data: Uint8ClampedArray, look: ImageLook): void {
  const values = effective(look)
  const legacy = (LEGACY_FILTERS as readonly string[]).includes(look.filter) ? look.filter : null
  const part = Math.min(100, Math.max(0, look.strength)) / 100
  const bright = values.brightness * 1.28
  const contrast = 1 + values.contrast / 100
  const saturation = 1 + values.saturation / 100
  const { temperature, tint, highlights, shadows, vibrance } = values.adjust
  const warm = temperature * 0.3
  const magenta = tint * 0.25
  const wash = values.wash
  for (let i = 0; i < data.length; i += 4) {
    let r = data[i]
    let g = data[i + 1]
    let b = data[i + 2]
    if (legacy && part > 0) {
      const gray = (0.2126 * r + 0.7152 * g + 0.0722 * b - 128) * 1.1 + 128
      const fr = legacy === 'warm' ? r * 1.08 + 8 : legacy === 'cool' ? r * 0.9 : gray
      const fg = legacy === 'warm' ? g * 1.02 : legacy === 'cool' ? g : gray
      const fb = legacy === 'warm' ? b * 0.88 : legacy === 'cool' ? b * 1.08 + 8 : gray
      r += (fr - r) * part
      g += (fg - g) * part
      b += (fb - b) * part
    }
    if (warm || magenta) {
      r += warm + magenta * 0.5
      g += warm * 0.1 - magenta
      b += -warm + magenta * 0.5
    }
    r += bright
    g += bright
    b += bright
    r = (r - 128) * contrast + 128
    g = (g - 128) * contrast + 128
    b = (b - 128) * contrast + 128
    if (highlights || shadows) {
      const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
      const lift = highlights * 0.6 * smooth(0.45, 1, lum) + shadows * 0.6 * (1 - smooth(0, 0.55, lum))
      r += lift
      g += lift
      b += lift
    }
    const gray = 0.2126 * r + 0.7152 * g + 0.0722 * b
    if (values.gray) {
      r = g = b = gray
    } else {
      let amount = saturation
      if (vibrance) {
        // Vibrance: more for the dull colours, little for those already strong.
        const strong = (Math.max(r, g, b) - Math.min(r, g, b)) / 255
        amount *= 1 + (vibrance / 100) * (1 - Math.min(1, strong))
      }
      if (amount !== 1) {
        r = gray + (r - gray) * amount
        g = gray + (g - gray) * amount
        b = gray + (b - gray) * amount
      }
    }
    if (wash && wash[3] > 0) {
      r += (wash[0] - r) * wash[3]
      g += (wash[1] - g) * wash[3]
      b += (wash[2] - b) * wash[3]
    }
    data[i] = clamp(r)
    data[i + 1] = clamp(g)
    data[i + 2] = clamp(b)
  }
}

/** A box blur along rows (``horizontal``) or columns of RGBA pixels, ``radius`` pixels to each side, edges repeated. */
function boxPass(src: Uint8ClampedArray, out: Uint8ClampedArray, width: number, height: number, radius: number, horizontal: boolean): void {
  const lines = horizontal ? height : width
  const length = horizontal ? width : height
  const step = horizontal ? 4 : width * 4
  const span = radius * 2 + 1
  for (let line = 0; line < lines; line++) {
    const start = horizontal ? line * width * 4 : line * 4
    for (let c = 0; c < 4; c++) {
      let sum = 0
      for (let k = -radius; k <= radius; k++) sum += src[start + Math.min(length - 1, Math.max(0, k)) * step + c]
      for (let at = 0; at < length; at++) {
        out[start + at * step + c] = sum / span
        const leave = Math.max(0, at - radius)
        const enter = Math.min(length - 1, at + radius + 1)
        sum += src[start + enter * step + c] - src[start + leave * step + c]
      }
    }
  }
}

/** A soft copy of the pixels, close to a Gaussian blur of about ``radius`` (three box passes each way). */
export function blurred(data: Uint8ClampedArray, width: number, height: number, radius: number): Uint8ClampedArray {
  const r = Math.max(1, Math.round(radius / 2))
  let a = new Uint8ClampedArray(data)
  let b = new Uint8ClampedArray(data.length)
  for (let pass = 0; pass < 3; pass++) {
    boxPass(a, b, width, height, r, true)
    ;[a, b] = [b, a]
    boxPass(a, b, width, height, r, false)
    ;[a, b] = [b, a]
  }
  return a
}

/** Adds ``amount`` times the detail (pixels minus their blurred copy); a negative amount softens. */
function unsharp(data: Uint8ClampedArray, width: number, height: number, radius: number, amount: number): void {
  const soft = blurred(data, width, height, radius)
  for (let i = 0; i < data.length; i += 4) {
    for (let c = 0; c < 3; c++) data[i + c] = clamp(data[i + c] + (data[i + c] - soft[i + c]) * amount)
  }
}

/** The whole look on ``image`` (RGBA pixels with their size): colours, structure, duotone, vignette. */
export function process(image: { data: Uint8ClampedArray; width: number; height: number }, look: ImageLook): void {
  const { data, width, height } = image
  apply(data, look)
  const values = effective(look)
  const long = Math.max(width, height)
  const { sharpness, clarity, blur, vignette } = values.adjust
  if (clarity) unsharp(data, width, height, Math.max(2, long * 0.02), (clarity / 100) * (clarity > 0 ? 0.5 : 0.9))
  if (sharpness > 0) unsharp(data, width, height, Math.max(1, long * 0.0025), (sharpness / 100) * 1.6)
  if (blur > 0) {
    const soft = blurred(data, width, height, Math.max(1, (long * 0.025 * blur) / 100))
    data.set(soft)
  }
  if (look.duotone) {
    const dark = rgbOf(look.duotone.dark)
    const light = rgbOf(look.duotone.light)
    for (let i = 0; i < data.length; i += 4) {
      const lum = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255
      for (let c = 0; c < 3; c++) data[i + c] = clamp(dark[c] + (light[c] - dark[c]) * lum)
    }
  }
  if (vignette) {
    const strength = vignette / 100
    const cx = width / 2
    const cy = height / 2
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        // 0 in the middle, 1 in the corners.
        const d = Math.hypot((x + 0.5 - cx) / cx, (y + 0.5 - cy) / cy) / Math.SQRT2
        const w = smooth(0.35, 1, d) * Math.abs(strength) * 0.85
        if (!w) continue
        const i = (y * width + x) * 4
        for (let c = 0; c < 3; c++) data[i + c] = strength > 0 ? clamp(data[i + c] * (1 - w)) : clamp(data[i + c] + (255 - data[i + c]) * w)
      }
    }
  }
}

function lookKey(look: ImageLook): string {
  return JSON.stringify([look.filter, look.strength, look.brightness, look.contrast, look.saturation, look.grayscale, ADJUST_KEYS.map((key) => look.adjust[key]), look.duotone])
}

function pixelsOf(canvas: HTMLCanvasElement): number {
  return canvas.width * canvas.height
}

/** The image with its look, or the image itself when it has none. */
export function filtered(image: Source, key: string, look: ImageLook): Source {
  if (isPlain(look) || typeof document === 'undefined') return image
  const id = `${key}|${lookKey(look)}`
  const hit = cache.get(id)
  if (hit) {
    cache.delete(id)
    cache.set(id, hit)
    return hit
  }
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, image.width)
  canvas.height = Math.max(1, image.height)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return image
  ctx.drawImage(image, 0, 0)
  try {
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
    process(pixels, look)
    ctx.putImageData(pixels, 0, 0)
  } catch {
    return image
  }
  cache.set(id, canvas)
  let total = 0
  for (const one of cache.values()) total += pixelsOf(one)
  while (cache.size > 1 && (cache.size > MAX || total > BUDGET)) {
    const oldest = cache.keys().next().value as string
    total -= pixelsOf(cache.get(oldest)!)
    cache.delete(oldest)
  }
  return canvas
}
