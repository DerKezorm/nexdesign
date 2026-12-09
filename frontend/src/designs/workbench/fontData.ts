/**
 * What every font list asks the server once: the catalogue with "Zuletzt benutzt", and the name of a font
 * written in it as a small face of its own. The font picker of the workbench and the page of a brand set
 * share it.
 */
import { fontsApi, type FontListing } from '../api'
import { loadFamily } from '../render/assets'

let listing: Promise<FontListing> | null = null
let families: Set<string> | null = null
export function fontListing(fresh = false): Promise<FontListing> {
  if (!listing || fresh) {
    listing = fontsApi.listing()
    listing.then(
      (found) => {
        families = new Set(found.fonts.map((font) => font[0]))
      },
      () => {
        listing = null
      },
    )
  }
  return listing
}

/** The families of the catalogue once the list has come, else null (pasting from Canva while typing). */
export function loadedFamilies(): ReadonlySet<string> | null {
  return families
}

const previews = new Map<string, Promise<boolean>>()
/** The name of a font written in it, as a small face of its own (grey until it is there). */
export function previewFace(family: string): Promise<boolean> {
  let found = previews.get(family)
  if (!found && uploaded(family)) {
    // A font of a brand set shows in itself, with all its letters.
    found = loadFamily(family)
    previews.set(family, found)
  }
  if (!found) {
    const face = new FontFace(`nd-preview ${family.replace(/["\\]/g, '')}`, `url(/api/fonts/preview?family=${encodeURIComponent(family)})`)
    found = face.load().then(
      (loaded) => {
        document.fonts.add(loaded)
        return true
      },
      () => false,
    )
    previews.set(family, found)
  }
  return found
}


/** A font uploaded into a brand set: ``nd-<id>``. */
export function uploaded(family: string): boolean {
  return /^nd-[0-9a-f]{32}$/.test(family)
}

/** The CSS family a font's name is shown in, once ``previewFace`` said yes. */
export function previewFamily(family: string): string {
  const clean = family.replace(/["\\]/g, '')
  return uploaded(family) ? `"${clean}", system-ui` : `"nd-preview ${clean}", system-ui`
}
