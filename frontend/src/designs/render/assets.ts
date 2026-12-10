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

/** Whether a font can be drawn with (the export asks before it draws): false when the server cannot give it or the
 * browser could not read it; then the stand-ins draw its texts. */
export async function fontWorks(one: { family: string; bold: boolean; italic: boolean; text: string }): Promise<boolean> {
  if (!one.family) return true
  if (!(await loadFamily(one.family))) return false
  if (typeof document === 'undefined' || !document.fonts) return true
  try {
    const faces = await document.fonts.load(fontString(one.family, 16, one.bold, one.italic), one.text || 'Aa')
    if (faces.length > 0) return true
    // No letter of the text lies in the font's ranges (only emoji, say): nothing had to load, which does not make
    // the font missing. Whether one of its faces comes decides.
    const own = [...document.fonts].filter((face) => face.family.replace(/^["']|["']$/g, '') === one.family)
    for (const face of own) {
      try {
        await face.load()
        return true
      } catch {
        // The next face.
      }
    }
    return false
  } catch {
    return false
  }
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

type Loaded = { image: HTMLImageElement | null; promise: Promise<HTMLImageElement | null>; used: number }
const images = new Map<string, Loaded>()
/** Images that did not come, and when: kept apart from the images, so making room never forgets them. */
const failures = new Map<string, number>()
/** An image that did not come is asked for again after this long, not with every drawing of the surface. */
export const IMAGE_RETRY_MS = 30_000
/** How many images stay in memory; the ones used longest ago go first (and come again when asked for). */
export const IMAGES_KEPT = 300
/** An image drawn this recently counts as on screen and never makes room, however many there are. */
export const IMAGE_IN_USE_MS = 5_000
const FAILURES_KEPT = 2_000
const NOTHING: Loaded = { image: null, promise: Promise.resolve(null), used: 0 }

function remember(url: string, entry: Loaded): void {
  const now = Date.now()
  entry.used = now
  images.delete(url)
  images.set(url, entry)
  if (images.size <= IMAGES_KEPT) return
  for (const [key, one] of images) {
    if (images.size <= IMAGES_KEPT) break
    // One on its way stays (its callers wait for it), and so does one drawn just now (the picture on screen needs it).
    if (one.image && now - one.used >= IMAGE_IN_USE_MS) images.delete(key)
  }
}

function rememberFailure(url: string): void {
  failures.delete(url)
  failures.set(url, Date.now())
  if (failures.size > FAILURES_KEPT) failures.delete(failures.keys().next().value!)
}

export function imageUrl(id: string, quality: Quality): string {
  return `${base}/images/${encodeURIComponent(id)}/${quality}`
}

/** The image of ``url``, loading it when it is not there; one that failed comes again after ``IMAGE_RETRY_MS`` or at
 * once with ``again`` (the export asks once more). */
function load(url: string, shared = false, again = false): Loaded {
  const failedAt = failures.get(url)
  if (failedAt !== undefined && !again && Date.now() - failedAt < IMAGE_RETRY_MS) return NOTHING
  let found = images.get(url)
  if (found && !found.image && failedAt !== undefined) found = undefined
  if (found) {
    remember(url, found)
    return found
  }
  const entry: Loaded = { image: null, promise: Promise.resolve(null), used: 0 }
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
      failures.delete(url)
      changed()
      resolve(image)
    }
    image.onerror = () => {
      rememberFailure(url)
      images.delete(url)
      resolve(null)
    }
    image.src = url
  })
  remember(url, entry)
  return entry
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

/** Waits for an image; one that failed before is asked for once more. Null when it does not come. */
export function imageLoaded(id: string, quality: Quality): Promise<HTMLImageElement | null> {
  return load(imageUrl(id, quality), false, true).promise
}
