/**
 * What drawing a design waits for: fonts and images. Both come from this server only; nothing
 * asks Google or another address (privacy). Whoever draws asks for what it needs and draws again on
 * ``onAssets`` once more of it is there; a text whose fonts still load is left out until they are there (the surface
 * never jumps from a stand-in font to the real one).
 */
import { api } from '../../api/client'

const changes = new EventTarget()
let version = 0

/** Grows with every font or image that arrived, for caches of measurements. */
export function assetsVersion(): number {
  return version
}

function changed(): void {
  version += 1
  changes.dispatchEvent(new Event('change'))
}

export function onAssets(listener: () => void): () => void {
  changes.addEventListener('change', listener)
  return () => changes.removeEventListener('change', listener)
}

// ---- Fonts ------------------------------------------------------------------------------------------------------------

/** The stack a text is drawn with: its font first; letters it has not (Japanese, emoji) come from the system's fonts
 * instead of boxes. */
export function fontStack(family: string): string {
  return `"${family.replace(/["\\]/g, '')}", "Noto Sans", "Noto Color Emoji", system-ui, sans-serif`
}

export function fontString(family: string, size: number, bold: boolean, italic: boolean): string {
  return `${italic ? 'italic ' : ''}${bold ? 700 : 400} ${Math.max(0.5, size)}px ${fontStack(family)}`
}

/** Where fonts and images come from: the account's ways, or a guest's through the link, who sees
 * only the fonts and images of that one design. */
let base = '/api'

/** The page for guests reads through its link; null goes back to the account's ways. */
export function setGuestAssets(token: string | null): void {
  base = token ? `/api/guest/${encodeURIComponent(token)}` : '/api'
}

/** The names of fonts uploaded into brand sets: documents carry ``nd-<id>``, people see the name. */
const names = new Map<string, string>()

export function setFontName(family: string, name: string): void {
  names.set(family, name)
}

/** What a font is called on the screen: its family, or the name of an uploaded one. */
export function fontName(family: string): string {
  return names.get(family) ?? family
}

const families = new Map<string, Promise<boolean>>()
const ready = new Set<string>()
const failed = new Set<string>()
const pending = new Set<string>()

/** Registers the files of a family with the browser (once); false when the server cannot give them (no internet and
 * not fetched before). */
export function loadFamily(family: string): Promise<boolean> {
  let found = families.get(family)
  if (!found) {
    found = api<{ faces: { id: number; style: string; weight: number; range: string; url?: string; name?: string }[] }>(`${base}/fonts/faces`, { query: { family } }).then(
      (answer) => {
        for (const face of answer.faces) {
          // An uploaded font has an address of its own and a name.
          if (face.name) setFontName(family, face.name)
          const font = new FontFace(family, `url(${face.url ?? `/api/fonts/file/${face.id}`})`, {
            style: face.style,
            weight: String(face.weight),
            ...(face.range ? { unicodeRange: face.range } : {}),
          })
          document.fonts.add(font)
        }
        return true
      },
      () => {
        families.delete(family)
        return false
      },
    )
    families.set(family, found)
  }
  return found
}

/** Whether a text in a font can be drawn now; when not, loading starts and ``onAssets`` tells when it can. A font the
 * server cannot give is drawn with the stand-ins at once. */
export function fontReady(family: string, bold: boolean, italic: boolean, text: string): boolean {
  if (!family) return true
  const key = `${family}|${bold}|${italic}`
  if (ready.has(key) || failed.has(family)) return true
  if (typeof document === 'undefined' || !document.fonts) return true
  const spec = fontString(family, 16, bold, italic)
  if (pending.has(key)) return false
  pending.add(key)
  void loadFamily(family).then(async (ok) => {
    if (!ok) {
      failed.add(family)
      window.setTimeout(() => failed.delete(family), 60_000)
    } else {
      try {
        await document.fonts.load(spec, text || 'Aa')
      } catch {
        // The stand-ins draw it.
      }
      ready.add(key)
    }
    pending.delete(key)
    changed()
  })
  return false
}

/** Waits until every font of a list is there (the export). */
export async function fontsLoaded(wanted: { family: string; bold: boolean; italic: boolean; text: string }[]): Promise<void> {
  await Promise.all(
    wanted.map(async (one) => {
      if (!one.family || !(await loadFamily(one.family))) return
      try {
        await document.fonts.load(fontString(one.family, 16, one.bold, one.italic), one.text || 'Aa')
      } catch {
        // The stand-ins draw it.
      }
      ready.add(`${one.family}|${one.bold}|${one.italic}`)
    }),
  )
}

// ---- Images -----------------------------------------------------------------------------------------------------------

export type Quality = 'display' | 'full' | 'thumb'

type Loaded = { image: HTMLImageElement | null; failed: boolean; promise: Promise<HTMLImageElement | null> }
const images = new Map<string, Loaded>()

export function imageUrl(id: string, quality: Quality): string {
  return `${base}/images/${encodeURIComponent(id)}/${quality}`
}

function load(url: string, shared = false): Loaded {
  let found = images.get(url)
  if (!found) {
    const entry: Loaded = { image: null, failed: false, promise: Promise.resolve(null) }
    entry.promise = new Promise((resolve) => {
      const image = new Image()
      image.decoding = 'async'
      // A picture from elsewhere must not taint the canvas the filters read back.
      if (shared) {
        image.crossOrigin = 'anonymous'
        image.referrerPolicy = 'no-referrer'
      }
      image.onload = () => {
        entry.image = image
        changed()
        resolve(image)
      }
      image.onerror = () => {
        entry.failed = true
        images.delete(url)
        resolve(null)
      }
      image.src = url
    })
    images.set(url, entry)
    found = entry
  }
  return found
}

/** The image if it is there; starts loading it otherwise. */
export function imageNow(id: string, quality: Quality): HTMLImageElement | null {
  // A stock photo dragged over a frame shows from its preview before it is fetched (see workbench/dragged.ts).
  if (id.startsWith('picture:')) {
    const url = id.slice('picture:'.length)
    return load(url, /^https?:/.test(url) && !url.startsWith(location.origin)).image
  }
  return load(imageUrl(id, quality)).image
}

export function imageLoaded(id: string, quality: Quality): Promise<HTMLImageElement | null> {
  return load(imageUrl(id, quality)).promise
}
